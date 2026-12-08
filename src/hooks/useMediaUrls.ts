import { useCallback, useEffect, useState } from 'react';
import { getTestMediaBlobs } from '../core/db';

function normalizePath(p: string): string {
  return p.trim().replace(/\\/g, '/').replace(/^\.\//, '');
}

function basename(p: string): string {
  const idx = p.lastIndexOf('/');
  return idx >= 0 ? p.slice(idx + 1) : p;
}

/**
 * Loads all IndexedDB media Blobs for `testId`, creates live `blob:` URLs,
 * and strictly revokes every object URL on unmount or test switch to prevent memory leaks.
 */
export function useMediaUrls(testId: string | null) {
  const [urlMap, setUrlMap] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!testId) {
      setUrlMap(new Map());
      return;
    }

    let cancelled = false;
    const createdUrls: string[] = [];

    setLoading(true);
    getTestMediaBlobs(testId)
      .then((records) => {
        if (cancelled) return;
        const map = new Map<string, string>();
        for (const rec of records) {
          const objUrl = URL.createObjectURL(rec.blob);
          createdUrls.push(objUrl);
          const norm = normalizePath(rec.relativePath);
          map.set(norm, objUrl);
          map.set(norm.toLowerCase(), objUrl);
          // Also index by basename as a convenient fallback when unique
          const base = basename(norm).toLowerCase();
          if (!map.has(`__base__:${base}`)) {
            map.set(`__base__:${base}`, objUrl);
          }
        }
        setUrlMap(map);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      for (const u of createdUrls) {
        URL.revokeObjectURL(u);
      }
    };
  }, [testId]);

  const resolveUrl = useCallback(
    (src: string | null | undefined): string | null => {
      if (!src) return null;
      const trimmed = src.trim();
      if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
        return trimmed;
      }
      const norm = normalizePath(trimmed);
      const exact = urlMap.get(norm) ?? urlMap.get(norm.toLowerCase());
      if (exact) return exact;

      const base = basename(norm).toLowerCase();
      const byBase = urlMap.get(`__base__:${base}`);
      if (byBase) return byBase;

      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
      }
      return null;
    },
    [urlMap],
  );

  return { resolveUrl, loading, mediaCount: urlMap.size };
}
