import JSZip from 'jszip';
import type {
  DuplicateConflict,
  ImportErrorItem,
  ImportScanResult,
  OpenIeltsTest,
  ParsedBundleItem,
} from '../types/exam';
import { type CatalogRow, parseCatalog, pickLibraryFields } from './classify';
import { db, type OpenIeltsDatabase, saveTestWithMedia } from './db';
import { adaptExamCollection, UnsupportedSkillError } from './schemaAdapter';

const AUDIO_EXT_RE = /\.(mp3|m4a|ogg|wav|aac|flac|webm)$/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|avif|gif|svg)$/i;
const ARCHIVE_EXT_RE = /\.(zip|ielts)$/i;
const JSON_EXT_RE = /\.json$/i;
const CATALOG_RE = /(\.csv|(^|\/)(catalog|library)\.json)$/i;

type Catalog = Map<string, CatalogRow>;

function readCatalog(path: string, text: string, catalog: Catalog, errors: ImportErrorItem[]) {
  try {
    for (const [id, row] of parseCatalog(path, text)) catalog.set(id, row);
  } catch {
    errors.push({ fileName: path, reason: 'Không đọc được file catalog.' });
  }
}

function tagSource(test: OpenIeltsTest, folder: string, pack?: string): OpenIeltsTest {
  return { ...test, metadata: { ...test.metadata, ...(folder && { folder }), ...(pack && { pack }) } };
}

function applyCatalog(test: OpenIeltsTest, catalog: Catalog): OpenIeltsTest {
  const row = catalog.get(test.id);
  if (!row) return test;
  return {
    ...test,
    title: row.clean_title || row.title || test.title,
    metadata: { ...test.metadata, ...pickLibraryFields(row) },
  };
}

export interface ImportProgress {
  phase: 'scanning' | 'extracting' | 'saving';
  current: number;
  total: number;
  label: string;
}

interface MediaEntry {
  normalizedPath: string;
  basename: string;
  mediaType: 'audio' | 'image';
  loadBlob: () => Promise<Blob>;
}

function normalizePath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file.'));
    reader.readAsText(file);
  });
}

function getBasename(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(idx + 1) : path;
}

function getDirname(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(0, idx) : '';
}

function inferMimeType(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    ogg: 'audio/ogg',
    wav: 'audio/wav',
    aac: 'audio/aac',
    webm: 'audio/webm',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    avif: 'image/avif',
    gif: 'image/gif',
    svg: 'image/svg+xml',
  };
  return map[ext] ?? 'application/octet-stream';
}

function isIgnoredSystemFile(path: string): boolean {
  const norm = normalizePath(path);
  return (
    norm.startsWith('__MACOSX/') ||
    norm.includes('/__MACOSX/') ||
    getBasename(norm).startsWith('._') ||
    getBasename(norm) === '.DS_Store' ||
    getBasename(norm) === 'Thumbs.db'
  );
}

/**
 * Collect all relative media paths referenced anywhere inside an OpenIeltsTest
 * (audioPath, imagePaths, mediaFiles, and inline `<img src="...">` tags).
 */
function collectReferencedMediaPaths(test: OpenIeltsTest): Array<{ path: string; mediaType: 'audio' | 'image' }> {
  const found = new Map<string, 'audio' | 'image'>();

  for (const ref of test.mediaFiles) {
    found.set(normalizePath(ref.relativePath), ref.mediaType);
  }
  for (const sec of test.sections) {
    if (sec.audioPath && !sec.audioPath.startsWith('http') && !sec.audioPath.startsWith('data:')) {
      found.set(normalizePath(sec.audioPath), 'audio');
    }
    for (const img of sec.imagePaths) {
      if (img && !img.startsWith('http') && !img.startsWith('data:')) {
        found.set(normalizePath(img), 'image');
      }
    }
    if (sec.passageHtml && sec.passageHtml.includes('<img')) {
      const imgSrcRe = /<img[^>]+src=["']([^"']+)["']/gi;
      let match: RegExpExecArray | null;
      while ((match = imgSrcRe.exec(sec.passageHtml)) !== null) {
        const src = match[1];
        if (src && !src.startsWith('http') && !src.startsWith('data:') && !src.startsWith('blob:')) {
          found.set(normalizePath(src), 'image');
        }
      }
    }
  }

  return Array.from(found.entries()).map(([path, mediaType]) => ({ path, mediaType }));
}

/**
 * Match a test's referenced media path against available archive/folder media entries
 * using a clean, deterministic fallback cascade (exact -> relative to JSON dir -> testId suffix -> unique basename).
 */
function findMatchingMediaEntry(
  refPath: string,
  jsonDir: string,
  testId: string,
  mediaEntries: MediaEntry[],
): MediaEntry | null {
  const normRef = normalizePath(refPath);
  const lowerRef = normRef.toLowerCase();
  const refBase = getBasename(normRef).toLowerCase();

  // 1. Exact path match
  const exact = mediaEntries.find((e) => e.normalizedPath.toLowerCase() === lowerRef);
  if (exact) return exact;

  // 2. Relative to the JSON file's parent directory (e.g. `pack/test1/media/a.mp3`)
  if (jsonDir) {
    const joined = `${jsonDir}/${normRef}`.toLowerCase();
    const rel = mediaEntries.find((e) => e.normalizedPath.toLowerCase() === joined);
    if (rel) return rel;
  }

  // 3. Suffix match (e.g. archive has `bundle/output/media/.../file.mp3` and ref is `output/media/.../file.mp3`)
  const suffix = mediaEntries.find((e) => e.normalizedPath.toLowerCase().endsWith(`/${lowerRef}`));
  if (suffix) return suffix;

  // 4. Same testId folder + basename match (critical for bulk packs!)
  const lowerTestId = testId.toLowerCase();
  const byTestId = mediaEntries.find(
    (e) =>
      e.basename.toLowerCase() === refBase &&
      e.normalizedPath.toLowerCase().includes(lowerTestId),
  );
  if (byTestId) return byTestId;

  // 5. Same directory subtree + basename match
  if (jsonDir) {
    const dirPrefix = `${jsonDir.toLowerCase()}/`;
    const inSubtree = mediaEntries.filter(
      (e) =>
        e.normalizedPath.toLowerCase().startsWith(dirPrefix) &&
        e.basename.toLowerCase() === refBase,
    );
    if (inSubtree.length === 1) return inSubtree[0];
  }

  // 6. Unique global basename match (single-test archive convenience)
  const globalMatches = mediaEntries.filter((e) => e.basename.toLowerCase() === refBase);
  if (globalMatches.length === 1) return globalMatches[0];

  return null;
}

async function resolveTestMedia(
  test: OpenIeltsTest,
  jsonDir: string,
  mediaEntries: MediaEntry[],
): Promise<ParsedBundleItem['mediaBlobs']> {
  if (mediaEntries.length === 0) return [];
  const refs = collectReferencedMediaPaths(test);
  const blobs: ParsedBundleItem['mediaBlobs'] = [];
  const addedPaths = new Set<string>();

  for (const ref of refs) {
    const matched = findMatchingMediaEntry(ref.path, jsonDir, test.id, mediaEntries);
    if (matched && !addedPaths.has(ref.path)) {
      addedPaths.add(ref.path);
      const rawBlob = await matched.loadBlob();
      const typedBlob =
        rawBlob.type && rawBlob.type !== 'application/octet-stream'
          ? rawBlob
          : new Blob([rawBlob], { type: inferMimeType(matched.normalizedPath) });
      blobs.push({
        relativePath: ref.path,
        mediaType: ref.mediaType,
        blob: typedBlob,
      });
    }
  }

  // If a single-test archive contains media inside `media/` not explicitly referenced by path,
  // still attach audio/images inside the JSON's local media folder so nothing is silently lost.
  if (blobs.length === 0 && test.skill === 'listening') {
    const localMedia = mediaEntries.filter((e) => {
      if (!jsonDir) return true;
      return e.normalizedPath.toLowerCase().startsWith(`${jsonDir.toLowerCase()}/`);
    });
    if (localMedia.length > 0 && localMedia.length <= 12) {
      for (const entry of localMedia) {
        const rel = jsonDir
          ? entry.normalizedPath.slice(jsonDir.length + 1)
          : entry.normalizedPath;
        if (addedPaths.has(rel)) continue;
        addedPaths.add(rel);
        const rawBlob = await entry.loadBlob();
        const typedBlob =
          rawBlob.type && rawBlob.type !== 'application/octet-stream'
            ? rawBlob
            : new Blob([rawBlob], { type: inferMimeType(entry.normalizedPath) });
        blobs.push({
          relativePath: rel,
          mediaType: entry.mediaType,
          blob: typedBlob,
        });
      }
    }
  }

  return blobs;
}

async function parseZipArchive(
  file: File,
  catalog: Catalog,
  onProgress?: (p: ImportProgress) => void,
  nested = false,
): Promise<{
  items: ParsedBundleItem[];
  errors: ImportErrorItem[];
  skippedUnsupportedSkills: number;
}> {
  const items: ParsedBundleItem[] = [];
  const errors: ImportErrorItem[] = [];
  let skippedUnsupportedSkills = 0;

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    errors.push({
      fileName: file.name,
      reason:
        'Cannot open archive. Ensure this is a valid .zip or .ielts package. / Không thể giải nén tệp — hãy kiểm tra định dạng .zip hoặc .ielts hợp lệ.',
    });
    return { items, errors, skippedUnsupportedSkills };
  }

  const jsonEntries: Array<{ path: string; entry: JSZip.JSZipObject }> = [];
  const mediaEntries: MediaEntry[] = [];
  const catalogEntries: Array<{ path: string; entry: JSZip.JSZipObject }> = [];
  const innerArchives: Array<{ path: string; entry: JSZip.JSZipObject }> = [];

  zip.forEach((relativePath, entry) => {
    if (entry.dir || isIgnoredSystemFile(relativePath)) return;
    const norm = normalizePath(relativePath);
    if (CATALOG_RE.test(norm)) {
      catalogEntries.push({ path: norm, entry });
    } else if (ARCHIVE_EXT_RE.test(norm)) {
      innerArchives.push({ path: norm, entry });
    } else if (JSON_EXT_RE.test(norm)) {
      const base = getBasename(norm).toLowerCase();
      // Skip manifest/meta index files commonly bundled alongside exam JSONs
      if (base === 'manifest.json' || base === 'qa_summary.json' || base === 'package.json') {
        return;
      }
      jsonEntries.push({ path: norm, entry });
    } else if (AUDIO_EXT_RE.test(norm)) {
      mediaEntries.push({
        normalizedPath: norm,
        basename: getBasename(norm),
        mediaType: 'audio',
        loadBlob: () => entry.async('blob'),
      });
    } else if (IMAGE_EXT_RE.test(norm)) {
      mediaEntries.push({
        normalizedPath: norm,
        basename: getBasename(norm),
        mediaType: 'image',
        loadBlob: () => entry.async('blob'),
      });
    }
  });

  for (const { path, entry } of catalogEntries) {
    readCatalog(path, await entry.async('string'), catalog, errors);
  }

  // A pack of packs: open one level of inner .zip / .ielts files.
  // shortcut: deeper nesting is ignored, add recursion if packs ever ship that way.
  if (!nested) {
    for (const { path, entry } of innerArchives) {
      const inner = new File([await entry.async('arraybuffer')], getBasename(path));
      const res = await parseZipArchive(inner, catalog, onProgress, true);
      items.push(...res.items);
      errors.push(...res.errors);
      skippedUnsupportedSkills += res.skippedUnsupportedSkills;
    }
  }

  if (jsonEntries.length === 0) {
    if (!nested && innerArchives.length > 0) return { items, errors, skippedUnsupportedSkills };
    errors.push({
      fileName: file.name,
      reason:
        'No exam .json files found inside this archive. / Không tìm thấy tệp đề .json nào bên trong gói nén.',
    });
    return { items, errors, skippedUnsupportedSkills };
  }

  for (let i = 0; i < jsonEntries.length; i++) {
    const { path, entry } = jsonEntries[i];
    onProgress?.({
      phase: 'extracting',
      current: i + 1,
      total: jsonEntries.length,
      label: `Extracting ${getBasename(path)} (${i + 1}/${jsonEntries.length})`,
    });

    try {
      const text = await entry.async('string');
      const parsed = JSON.parse(text);
      const adapted = adaptExamCollection(parsed, getBasename(path).replace(JSON_EXT_RE, ''));
      skippedUnsupportedSkills += adapted.skippedUnsupportedSkills;
      const jsonDir = getDirname(path);

      for (const test of adapted.tests) {
        const blobs = await resolveTestMedia(test, jsonDir, mediaEntries);
        items.push({
          test: tagSource(test, jsonDir, file.name.replace(ARCHIVE_EXT_RE, '')),
          mediaBlobs: blobs,
          sourceFileName: `${file.name} → ${path}`,
        });
      }
    } catch (err) {
      if (err instanceof UnsupportedSkillError) {
        skippedUnsupportedSkills += 1;
        // Inside multi-file archives, silently skip Writing/Speaking exams and report the count
        if (jsonEntries.length === 1) {
          errors.push({ fileName: `${file.name} → ${path}`, reason: err.message });
        }
      } else {
        errors.push({
          fileName: `${file.name} → ${path}`,
          reason: err instanceof Error ? err.message : 'Malformed exam JSON file.',
        });
      }
    }
  }

  return { items, errors, skippedUnsupportedSkills };
}

/**
 * Scan any combination of dropped/selected `.json`, `.zip`, `.ielts`, or unzipped folder files
 * (via `webkitRelativePath`) and categorize into new exams, duplicate conflicts, and errors.
 */
export async function scanImportedFiles(
  files: File[],
  options?: {
    database?: OpenIeltsDatabase;
    onProgress?: (p: ImportProgress) => void;
  },
): Promise<ImportScanResult> {
  const database = options?.database ?? db;
  const onProgress = options?.onProgress;

  const parsedItems: ParsedBundleItem[] = [];
  const errors: ImportErrorItem[] = [];
  let skippedUnsupportedSkills = 0;

  const filteredFiles = files.filter((f) => {
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    return !isIgnoredSystemFile(rel);
  });

  // Detect whether this batch includes folder-level media alongside standalone JSON files
  const folderMediaEntries: MediaEntry[] = [];
  const standaloneJsonFiles: Array<{ file: File; relPath: string }> = [];
  const archiveFiles: File[] = [];
  const catalog: Catalog = new Map();

  for (const file of filteredFiles) {
    const relPath = normalizePath(
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
    );
    if (CATALOG_RE.test(relPath)) {
      readCatalog(relPath, await readFileAsText(file), catalog, errors);
    } else if (ARCHIVE_EXT_RE.test(relPath)) {
      archiveFiles.push(file);
    } else if (JSON_EXT_RE.test(relPath)) {
      const base = getBasename(relPath).toLowerCase();
      if (base !== 'manifest.json' && base !== 'qa_summary.json' && base !== 'package.json') {
        standaloneJsonFiles.push({ file, relPath });
      }
    } else if (AUDIO_EXT_RE.test(relPath)) {
      folderMediaEntries.push({
        normalizedPath: relPath,
        basename: getBasename(relPath),
        mediaType: 'audio',
        loadBlob: async () => file,
      });
    } else if (IMAGE_EXT_RE.test(relPath)) {
      folderMediaEntries.push({
        normalizedPath: relPath,
        basename: getBasename(relPath),
        mediaType: 'image',
        loadBlob: async () => file,
      });
    } else if (!relPath.includes('/')) {
      // Top-level unsupported file (e.g., PDF or Word document dropped directly)
      errors.push({
        fileName: file.name,
        reason:
          'Unsupported file type. Please upload .zip, .ielts, .json exam files, or an unzipped test folder. / Định dạng chưa hỗ trợ — hãy chọn file .zip, .ielts, .json hoặc thư mục chứa đề.',
      });
    }
  }

  // If user dropped ONLY standalone image/audio files with no JSON or archive, show friendly guidance
  if (
    archiveFiles.length === 0 &&
    standaloneJsonFiles.length === 0 &&
    folderMediaEntries.length > 0
  ) {
    errors.push({
      fileName: filteredFiles[0]?.name ?? 'Selected media',
      reason:
        'Media files must be paired with an exam .json inside a .zip/.ielts archive or folder. / File ảnh/âm thanh lẻ cần đi kèm tệp đề .json trong gói .zip/.ielts hoặc thư mục.',
    });
  }

  // 1. Process archives (.zip / .ielts)
  for (const archive of archiveFiles) {
    onProgress?.({
      phase: 'scanning',
      current: 0,
      total: archiveFiles.length,
      label: `Opening ${archive.name}...`,
    });
    const res = await parseZipArchive(archive, catalog, onProgress);
    parsedItems.push(...res.items);
    errors.push(...res.errors);
    skippedUnsupportedSkills += res.skippedUnsupportedSkills;
  }

  // 2. Process standalone / folder JSON files
  for (let i = 0; i < standaloneJsonFiles.length; i++) {
    const { file, relPath } = standaloneJsonFiles[i];
    onProgress?.({
      phase: 'extracting',
      current: i + 1,
      total: standaloneJsonFiles.length,
      label: `Reading ${file.name} (${i + 1}/${standaloneJsonFiles.length})`,
    });
    try {
      const text = await readFileAsText(file);
      const parsed = JSON.parse(text);
      const adapted = adaptExamCollection(parsed, getBasename(relPath).replace(JSON_EXT_RE, ''));
      skippedUnsupportedSkills += adapted.skippedUnsupportedSkills;
      const jsonDir = getDirname(relPath);

      for (const test of adapted.tests) {
        const blobs = await resolveTestMedia(test, jsonDir, folderMediaEntries);
        parsedItems.push({
          test: tagSource(test, jsonDir),
          mediaBlobs: blobs,
          sourceFileName: relPath,
        });
      }
    } catch (err) {
      if (err instanceof UnsupportedSkillError) {
        skippedUnsupportedSkills += 1;
        if (standaloneJsonFiles.length === 1 && archiveFiles.length === 0) {
          errors.push({ fileName: relPath, reason: err.message });
        }
      } else {
        errors.push({
          fileName: relPath,
          reason: err instanceof Error ? err.message : 'Invalid JSON structure.',
        });
      }
    }
  }

  // 3. Smart deduplication against existing IndexedDB records + intra-batch duplicates
  const existingTests = await database.tests.toArray();
  const byId = new Map<string, OpenIeltsTest>();
  const byHash = new Map<string, OpenIeltsTest>();
  for (const t of existingTests) {
    byId.set(t.id, t);
    byHash.set(t.contentHash, t);
  }

  const newItems: ParsedBundleItem[] = [];
  const duplicates: DuplicateConflict[] = [];
  const seenInBatchIds = new Set<string>();
  const seenInBatchHashes = new Set<string>();

  // Applied last, so a catalog anywhere in the batch covers every test in it.
  for (const item of parsedItems) item.test = applyCatalog(item.test, catalog);

  for (const item of parsedItems) {
    const existingById = byId.get(item.test.id);
    if (existingById) {
      duplicates.push({
        incoming: item,
        existingTest: existingById,
        matchReason: 'same_id',
      });
      continue;
    }
    const existingByHash = byHash.get(item.test.contentHash);
    if (existingByHash) {
      duplicates.push({
        incoming: item,
        existingTest: existingByHash,
        matchReason: 'same_content_hash',
      });
      continue;
    }

    // Intra-batch deduplication (if the same test appears twice in one upload)
    if (seenInBatchIds.has(item.test.id) || seenInBatchHashes.has(item.test.contentHash)) {
      continue;
    }
    seenInBatchIds.add(item.test.id);
    seenInBatchHashes.add(item.test.contentHash);
    newItems.push(item);
  }

  return { newItems, duplicates, errors, skippedUnsupportedSkills };
}

/**
 * Persist scanned exams & media Blobs into IndexedDB, applying the user's choice
 * for duplicate conflicts (`skip` or `overwrite`).
 */
export async function commitImportScan(
  scan: ImportScanResult,
  duplicateStrategy: 'skip' | 'overwrite',
  options?: {
    database?: OpenIeltsDatabase;
    onProgress?: (p: ImportProgress) => void;
  },
): Promise<{ savedTests: OpenIeltsTest[]; skippedCount: number }> {
  const database = options?.database ?? db;
  const onProgress = options?.onProgress;

  const toWrite: ParsedBundleItem[] = [...scan.newItems];
  let skippedCount = 0;

  if (duplicateStrategy === 'overwrite') {
    for (const conflict of scan.duplicates) {
      // Preserve existing ID when matched by content hash so we cleanly overwrite in place
      const incomingTest: OpenIeltsTest = {
        ...conflict.incoming.test,
        id: conflict.existingTest.id,
      };
      toWrite.push({
        ...conflict.incoming,
        test: incomingTest,
      });
    }
  } else {
    skippedCount = scan.duplicates.length;
  }

  const savedTests: OpenIeltsTest[] = [];
  for (let i = 0; i < toWrite.length; i++) {
    const item = toWrite[i];
    onProgress?.({
      phase: 'saving',
      current: i + 1,
      total: toWrite.length,
      label: `Saving "${item.test.title}" (${i + 1}/${toWrite.length})`,
    });
    await saveTestWithMedia(item.test, item.mediaBlobs, database);
    savedTests.push(item.test);
  }

  return { savedTests, skippedCount };
}
