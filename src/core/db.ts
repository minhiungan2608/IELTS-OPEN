import Dexie, { type Table } from 'dexie';
import { collectReferencedMediaPaths, normalizePath } from './mediaPaths';
import type {
  ExamAttempt,
  OpenIeltsTest,
  StoredMediaBlob,
} from '../types/exam';

export class OpenIeltsDatabase extends Dexie {
  tests!: Table<OpenIeltsTest, string>;
  mediaBlobs!: Table<StoredMediaBlob, string>;
  attempts!: Table<ExamAttempt, string>;

  constructor(name = 'OpenIeltsRunnerDB') {
    super(name);
    this.version(1).stores({
      tests: '&id, skill, title, contentHash, importedAt',
      mediaBlobs: '&key, testId, relativePath',
      attempts: '&id, testId, mode, status, startedAt, submittedAt',
    });
  }
}

export const db = new OpenIeltsDatabase();

export function makeMediaKey(testId: string, relativePath: string): string {
  const norm = relativePath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  return `${testId}::${norm}`;
}

export async function saveTestWithMedia(
  test: OpenIeltsTest,
  blobs: Array<{ relativePath: string; mediaType: 'audio' | 'image'; blob: Blob }>,
  database: OpenIeltsDatabase = db,
): Promise<void> {
  await database.transaction('rw', database.tests, database.mediaBlobs, async () => {
    await database.tests.put(test);
    if (blobs.length > 0) {
      // An update may carry only some of the files: keep stored ones the test still uses.
      const incoming = new Set(blobs.map((item) => normalizePath(item.relativePath.trim())));
      const kinds = new Set(blobs.map((item) => item.mediaType));
      const used = new Set(collectReferencedMediaPaths(test).map((ref) => ref.path));
      await database.mediaBlobs
        .where('testId')
        .equals(test.id)
        .filter(
          (row) =>
            incoming.has(row.relativePath) ||
            (kinds.has(row.mediaType) && !used.has(row.relativePath)),
        )
        .delete();
      const records: StoredMediaBlob[] = blobs.map((item) => {
        const norm = normalizePath(item.relativePath.trim());
        return {
          key: makeMediaKey(test.id, norm),
          testId: test.id,
          relativePath: norm,
          mediaType: item.mediaType,
          contentType: item.blob.type || undefined,
          blob: item.blob,
          sizeBytes: item.blob.size,
        };
      });
      await database.mediaBlobs.bulkPut(records);
    }
  });
}

export async function deleteTestCascade(
  testId: string,
  database: OpenIeltsDatabase = db,
): Promise<void> {
  await database.transaction(
    'rw',
    database.tests,
    database.mediaBlobs,
    database.attempts,
    async () => {
      await database.tests.delete(testId);
      await database.mediaBlobs.where('testId').equals(testId).delete();
      await database.attempts.where('testId').equals(testId).delete();
    },
  );
}

export async function clearAllLocalData(
  database: OpenIeltsDatabase = db,
): Promise<void> {
  await database.transaction(
    'rw',
    database.tests,
    database.mediaBlobs,
    database.attempts,
    async () => {
      await database.tests.clear();
      await database.mediaBlobs.clear();
      await database.attempts.clear();
    },
  );
}

export async function getTestMediaBlobs(
  testId: string,
  database: OpenIeltsDatabase = db,
): Promise<StoredMediaBlob[]> {
  return database.mediaBlobs.where('testId').equals(testId).toArray();
}

export interface StorageUsageSummary {
  testCount: number;
  mediaCount: number;
  attemptCount: number;
  mediaBytes: number;
  browserUsageBytes: number | null;
  browserQuotaBytes: number | null;
}

export async function getStorageUsageSummary(
  database: OpenIeltsDatabase = db,
): Promise<StorageUsageSummary> {
  const [testCount, allMedia, attemptCount] = await Promise.all([
    database.tests.count(),
    database.mediaBlobs.toArray(),
    database.attempts.where('status').equals('submitted').count(),
  ]);
  const mediaBytes = allMedia.reduce(
    (sum, item) => sum + (item.sizeBytes || item.blob.size || 0),
    0,
  );

  let browserUsageBytes: number | null = null;
  let browserQuotaBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      browserUsageBytes = est.usage ?? null;
      browserQuotaBytes = est.quota ?? null;
    } catch {
      // Ignore storage estimate errors in restricted contexts
    }
  }

  return {
    testCount,
    mediaCount: allMedia.length,
    attemptCount,
    mediaBytes,
    browserUsageBytes,
    browserQuotaBytes,
  };
}
