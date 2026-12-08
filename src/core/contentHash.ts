/**
 * Deterministic lightweight FNV-1a 64-bit hex digest (browser & jsdom safe, synchronous).
 * Used to detect duplicate exam uploads even when file names or IDs differ.
 */
export function computeContentHash(parts: string[]): string {
  const normalized = parts
    .join('\n')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i * 31) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${hex1}${hex2}`;
}
