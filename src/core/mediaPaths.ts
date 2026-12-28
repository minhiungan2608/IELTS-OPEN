import type { OpenIeltsTest } from '../types/exam';

export function normalizePath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

/**
 * Collect all relative media paths referenced anywhere inside an OpenIeltsTest
 * (audioPath, imagePaths, mediaFiles, and inline `<img src="...">` tags).
 */
export function collectReferencedMediaPaths(test: OpenIeltsTest): Array<{ path: string; mediaType: 'audio' | 'image' }> {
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
