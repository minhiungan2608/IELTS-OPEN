import type { ExamQuestion } from '../types/exam';

export const BLANK_SOURCE = '_{3,}|\\.{4,}|…{2,}';

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const gapSpan = (key: string) => `<span data-gap="${escapeHtml(key)}"></span>`;

/**
 * Notes / table completion: empty `<span></span>` markers in the (already sanitized) HTML become
 * answer boxes, matched in document order. Applied only when the counts agree exactly.
 */
export function placeHtmlGaps(
  html: string,
  questions: ExamQuestion[],
): { html: string; keys: string[] } {
  const fills = questions.filter((q) => q.kind === 'fill_blank');
  const marker = /<span>\s*<\/span>(?:\.{2,}|…+)?/g;
  if (fills.length === 0 || (html.match(marker)?.length ?? 0) !== fills.length) {
    return { html, keys: [] };
  }
  let i = 0;
  return {
    html: html
      .replace(marker, () => gapSpan(fills[i++].key))
      .replace(/(<br\s*\/?>\s*)?(<i>\s*<\/i>\s*)?Listen from here/g, ''),
    keys: fills.map((q) => q.key),
  };
}

/**
 * Plain-text prompt to HTML. Each question's box goes at the blank carrying its own number
 * (summary prompts repeat the same paragraph for several questions); a lone unnumbered blank
 * belongs to the only question.
 */
export function placePromptGaps(
  prompt: string,
  questions: ExamQuestion[],
): { html: string; keys: string[] } {
  const parts = prompt.split(new RegExp(`(${BLANK_SOURCE})`));
  const keys: string[] = [];
  const blankCount = (parts.length - 1) / 2;
  let html = '';
  for (let i = 0; i < parts.length; i += 2) {
    html += escapeHtml(parts[i]);
    if (i + 1 >= parts.length) break;
    const num = parts[i].match(/(\d+)\s*$/)?.[1];
    const owner =
      questions.find((q) => q.displayNumber === num && !keys.includes(q.key)) ??
      (questions.length === 1 && blankCount === 1 ? questions[0] : undefined);
    if (owner) {
      keys.push(owner.key);
      html += gapSpan(owner.key);
    } else {
      html += '___';
    }
  }
  return { html, keys };
}
