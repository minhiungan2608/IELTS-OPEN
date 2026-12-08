import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
  'p',
  'div',
  'span',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'sub',
  'sup',
  'mark',
  'blockquote',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'img',
  'figure',
  'figcaption',
  'dl',
  'dt',
  'dd',
  'code',
  'pre',
];

const ALLOWED_ATTR = [
  'src',
  'alt',
  'title',
  'colspan',
  'rowspan',
  'width',
  'height',
  'align',
  'start',
  'type',
];

/**
 * Sanitize untrusted exam HTML fragments using DOMPurify to strictly prevent XSS.
 * Permits local `blob:` and `data:image/` image sources while blocking scripts, iframes,
 * inline event handlers, and `javascript:` URLs.
 */
export function sanitizeExamHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  return DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    // Imported HTML must not forge the app's own data-hl-* / data-gap hooks
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
    // No remote URLs: an imported exam must not make the offline app call out
    ALLOWED_URI_REGEXP: /^(?:blob:|data:image\/(?:png|jpeg|jpg|gif|webp|avif|svg\+xml);|[^a-z/]|\/(?!\/)|[a-z+.-]+(?:[^a-z+.:-]|$))/i,
  });
}

/**
 * Plain text that keeps line structure (explanations, instructions). Entities are decoded:
 * the result is rendered as text, so "R&D" must not become "R&amp;D".
 */
export function htmlToLines(rawHtml: string): string {
  if (!rawHtml) return '';
  const spaced = rawHtml
    .replace(/<(?:\/(?:p|div|li|h[1-6]|tr|blockquote|section|article)|br\s*\/?)>/gi, '$&\n')
    .replace(/<\/(?:td|th)>/gi, '$& ');
  const safe = DOMPurify.sanitize(spaced, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
  const text = new DOMParser().parseFromString(safe, 'text/html').body.textContent ?? '';
  return text
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Single-line plain text for search, hashing, and prompts.
 */
export function stripHtmlToText(rawHtml: string): string {
  return htmlToLines(rawHtml).replace(/\s+/g, ' ').trim();
}

/**
 * Rewrite relative `<img src="...">` paths inside sanitized HTML to live `blob:` URLs.
 */
export function rewriteHtmlMediaSources(
  sanitizedHtml: string,
  urlLookup: (src: string) => string | null,
): string {
  if (!sanitizedHtml || !sanitizedHtml.includes('<img')) return sanitizedHtml;
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitizedHtml, 'text/html');
  doc.querySelectorAll('img').forEach((img) => {
    const orig = img.getAttribute('src') ?? '';
    const resolved = orig && urlLookup(orig);
    if (resolved) {
      img.setAttribute('src', resolved);
    } else if (!/^(data:|blob:)/i.test(orig)) {
      // A web address (blocked offline) or a file the pack never shipped
      const note = doc.createElement('p');
      note.textContent = '⚠ Gói đề thiếu ảnh này.';
      img.replaceWith(note);
    }
  });
  return doc.body.innerHTML;
}
