import type { ExamQuestion } from '../types/exam';
import { sanitizeExamHtml } from './sanitizer';

export const BLANK_SOURCE = '_{3,}|\\.{4,}|…{2,}';

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const gapSpan = (key: string) => `<span data-gap="${escapeHtml(key)}"></span>`;

const ANSWER_KEY_ITEM = /^\s*\d+(\s*[-–]\s*\d+)?\s*Answer\s*:/i;
const NUMBER_LABEL = /^\s*\(?(\d{1,6})\s*[.)]?\s*$/;
const NUMBERED_BLANK = /(?:\((\d{1,2})\)|(?<![\d.,])(\d{1,2})[.)]?)\s*(?:_{3,}|\.{4,}|…{2,})/g;

/** Some packs mark where each answer sits as `{[the sentence][7]}`: keep only the sentence. */
export function stripLocatorMarks(text: string): string {
  // closers also arrive damaged: `][7}}`, `][7]]`
  const closer = /\]\s*\[[\d\s,.–-]*[\]}]\s*[\]}]/g;
  if (!text.includes('{[') && text.search(closer) < 0) return text;
  return text.replace(/\{\[|\[\[/g, '').replace(closer, '');
}

/**
 * Import-time form: the same cleanup, with each blank stored as `<b>3</b><span></span>`, which
 * survives sanitizing and is read back by `prepareExamHtml` when the sheet is shown.
 */
export function storeExamHtml(rawHtml: string, questions: ExamQuestion[]): string {
  return prepareExamHtml(rawHtml, questions, (key) => {
    const number = questions.find((q) => q.key === key)?.displayNumber ?? key;
    return `<b>${escapeHtml(number)}</b><span></span>`;
  }).html;
}

/**
 * Exam HTML often arrives as a copy of a whole web page. Remove what must not be on the sheet
 * (the answer key, a second answer sheet) and turn every kind of blank into one answer box:
 * typing fields, `3<span></span>` markers and `(4) ____`. Returns sanitized HTML plus the keys
 * of the questions that now have a box.
 */
export function prepareExamHtml(
  rawHtml: string,
  questions: ExamQuestion[],
  box: (key: string) => string = gapSpan,
): { html: string; keys: string[] } {
  if (!rawHtml) return { html: '', keys: [] };
  // DOMParser documents are inert: nothing here runs or loads before sanitizing.
  const doc = new DOMParser().parseFromString(stripLocatorMarks(rawHtml), 'text/html');
  const body = doc.body;

  body.querySelectorAll('li').forEach((li) => {
    if (!ANSWER_KEY_ITEM.test(li.textContent ?? '')) return;
    const list = li.parentElement;
    li.remove();
    if (list && /^(UL|OL)$/.test(list.tagName) && !list.querySelector('li')) list.remove();
  });
  // Choice questions carry theirs as `Answer: C` followed by an "Explain" panel.
  body.querySelectorAll('div').forEach((div) => {
    const text = div.textContent ?? '';
    if (/^\s*Answer\s*:/i.test(text) && /Explain/.test(text)) div.remove();
  });
  body.querySelectorAll('h1,h2,h3').forEach((h) => {
    if (/^\s*answer sheet\s*$/i.test(h.textContent ?? '')) h.closest('section')?.remove();
  });

  // Letter and number labels were spaced by the source page's CSS: keep "15 New car park" apart.
  body.querySelectorAll('span').forEach((span) => {
    if (/^(\d{1,2}|[A-J])$/.test(span.textContent ?? '') && span.nextElementSibling === span.nextSibling && span.nextSibling && span.nextElementSibling?.tagName !== 'BR' && !(span.nextElementSibling?.tagName === 'INPUT' && span.nextElementSibling.getAttribute('type') !== 'radio') && !(span.nextElementSibling?.tagName === 'SPAN' && !span.nextElementSibling.textContent && !span.nextElementSibling.children.length)) {
      span.after(' ');
    } else if (/^\d{1,2}$/.test(span.textContent ?? '') && span.nextSibling?.nodeType === Node.TEXT_NODE && /^[A-Z]/.test(span.nextSibling.textContent ?? '')) {
      span.after(' ');
    }
  });

  // Same for highlighted words: "The<strong>belief</strong>that" needs its two spaces back.
  // shortcut: a word bolded only in part ("<b>read</b>ing") would be split; none seen in packs.
  body.querySelectorAll('strong,em,b,i').forEach((el) => {
    const word = el.textContent ?? '';
    if (el.children.length || !/^\p{L}.+\p{L}$/u.test(word)) return;
    const { previousSibling: prev, nextSibling: next } = el;
    if (prev?.nodeType === Node.TEXT_NODE && /[\p{L},;:]$/u.test(prev.textContent ?? '')) el.before(' ');
    if (next?.nodeType === Node.TEXT_NODE && /^\p{L}{2}/u.test(next.textContent ?? '')) el.after(' ');
  });

  const fills = questions.filter((q) => q.kind === 'fill_blank');
  const keys: string[] = [];
  const take = (...ids: Array<string | undefined>) => {
    for (const id of ids) {
      const owner = id && fills.find((q) => !keys.includes(q.key) && (q.displayNumber === id || q.key === id));
      if (owner) return `[[gap:${keys.push(owner.key) - 1}]]`;
    }
    return null;
  };
  /** The "3" printed just before a blank; the box shows the number itself. */
  const labelBefore = (el: Element) => {
    let prev: ChildNode | null = el.previousSibling;
    while (prev && !prev.textContent?.trim()) prev = prev.previousSibling;
    const num = prev?.textContent?.match(NUMBER_LABEL)?.[1];
    return num ? { node: prev as ChildNode, num } : null;
  };
  const place = (el: Element, ...extra: Array<string | undefined>) => {
    const label = labelBefore(el);
    const token = take(...[extra[0], label?.num, extra[1]]);
    if (!token) return false;
    if (label && fills.some((q) => q.key === keys[keys.length - 1] && q.displayNumber === label.num)) label.node.remove();
    el.replaceWith(token);
    return true;
  };

  body.querySelectorAll('select').forEach((el) => el.remove());
  body.querySelectorAll('input').forEach((el) => {
    if (!['', 'text'].includes(el.getAttribute('type') ?? '')) return;
    const placeholder = el.getAttribute('placeholder')?.trim();
    const id = el.getAttribute('name')?.match(/(\d+)$/)?.[1];
    if (!place(el, placeholder, id)) el.replaceWith('___');
  });
  body.querySelectorAll('span:empty').forEach((el) => {
    if (labelBefore(el)) place(el);
  });

  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const node of texts) {
    node.data = node.data.replace(NUMBERED_BLANK, (all, a, b) => take(a ?? b) ?? all);
  }

  let html = sanitizeExamHtml(body.innerHTML);
  // Packs whose blanks are bare empty spans, matched in order when the counts agree.
  if (keys.length === 0 && fills.length > 0) {
    const marker = /<span>\s*<\/span>(?:\.{2,}|…+)?/g;
    if ((html.match(marker)?.length ?? 0) === fills.length) {
      html = html.replace(marker, () => take(fills[keys.length].key)!);
    }
  }
  if (keys.length > 0) {
    html = html.replace(/(<br\s*\/?>\s*)?(<i>\s*<\/i>\s*)?Listen from here/g, '');
  }
  return {
    html: html.replace(/\[\[gap:(\d+)\]\]/g, (all, i) => (keys[Number(i)] !== undefined ? box(keys[Number(i)]) : all)),
    keys,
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

/** Heading for a part; a question may itself be a range such as "25-26". */
export function questionRangeLabel(questions: { displayNumber: string | number }[]): string {
  if (questions.length === 0) return '';
  const ends = (q: { displayNumber: string | number }) => String(q.displayNumber).split(/[-–\s]+/);
  return `Questions ${ends(questions[0])[0]}–${ends(questions[questions.length - 1]).pop()}`;
}
