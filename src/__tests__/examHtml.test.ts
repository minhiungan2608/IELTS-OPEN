import { describe, expect, it } from 'vitest';
import { prepareExamHtml, questionRangeLabel } from '../core/gaps';
import { adaptExamPayload } from '../core/schemaAdapter';
import { rewriteHtmlMediaSources } from '../core/sanitizer';
import type { ExamQuestion } from '../types/exam';

const q = (n: number, key = String(n)) => ({ key, displayNumber: key, kind: 'fill_blank' }) as ExamQuestion;
const run = (html: string, questions: ExamQuestion[]) => {
  const out = prepareExamHtml(html, questions);
  const dom = new DOMParser().parseFromString(out.html, 'text/html').body;
  return { ...out, dom, text: dom.textContent!.replace(/\s+/g, ' ').trim() };
};

describe('prepareExamHtml', () => {
  it('puts a box where the source had a typing field, without repeating the number', () => {
    const r = run('<table><tr><td><span><span>1</span><input type="text"/></span> on Saturdays</td><td><input type="text" placeholder="2"/></td></tr></table>', [q(1), q(2)]);
    expect(r.keys).toEqual(['1', '2']);
    expect(r.dom.querySelectorAll('td [data-gap]')).toHaveLength(2);
    expect(r.text).toBe('on Saturdays');
  });

  it('never shows the answer key bundled under a table', () => {
    const r = run('<p>Notes</p><ul><li><b>1</b>Answer:<span>Yaris</span><div>Listen from hereExplain</div></li><li><b>2-3</b>Answer: <span>B</span></li></ul><table><tr><td>Example Answer: Robbery</td></tr></table>', [q(1)]);
    expect(r.text).toBe('NotesExample Answer: Robbery');
    expect(r.dom.querySelector('ul')).toBeNull();
  });

  it('removes a choice answer and its explanation but keeps worked examples', () => {
    const r = run('<p>Q22</p><div><span>Answer:<span>C</span></span><div><div>Listen from hereExplain</div><div>because</div></div></div><div>Answer: Double room</div>', []);
    expect(r.text).toBe('Q22Answer: Double room');
  });

  it('handles numbered markers and blanks', () => {
    const r = run('<p>from<b>3</b><span></span><br/><i></i>Listen from here</p><ul><li>inside a <strong>(4) _____</strong></li><li>the 5 ...... of</li></ul>', [q(3), q(4), q(5)]);
    expect(r.keys).toEqual(['3', '4', '5']);
    expect(r.text).toBe('frominside a the of');
  });

  it('matches database-id numbering through the field name', () => {
    const r = run('<table><tr><td><input name="number_219700" placeholder="26" type="text"/></td></tr></table>', [q(26, '219700')]);
    expect(r.keys).toEqual(['219700']);
  });

  it('keeps unmatched blanks visible and drops dropdown option lists', () => {
    const r = run('<table><tr><td>a<input type="text" placeholder="9"/></td><td><select><option>A</option><option>B</option></select></td></tr></table>', [q(1)]);
    expect(r.keys).toEqual([]);
    expect(r.text).toBe('a___');
  });

  it('keeps letter and number labels apart from their text', () => {
    const r = run('<div><span>A</span><span>B</span><span>C</span></div> <div><span>15</span><span>New car park</span></div> <div><span>D</span><input type="radio"/><span>one</span></div> <div><span>16</span>Pitch</div>', []);
    expect(r.text).toBe('A B C 15 New car park D one 16 Pitch');
  });

  it('removes a copied answer sheet', () => {
    const r = run('<p>Keep</p><section><h2>Answer sheet</h2><ol><li>1.<input type="text"/></li></ol></section>', [q(1)]);
    expect(r.text).toBe('Keep');
    expect(r.keys).toEqual([]);
  });
});

describe('missing pictures', () => {
  it('says so instead of showing a broken or empty image', () => {
    const html = rewriteHtmlMediaSources('<img src="media/map.png"><img alt="x"><img src="data:image/png;base64,AA==">', () => null);
    expect(html.match(/Gói đề thiếu ảnh/g)).toHaveLength(2);
    expect(html).toContain('data:image/png');
  });
});

describe('import then display', () => {
  it('keeps boxes and drops the answer key through the whole round trip', () => {
    const test = adaptExamPayload({
      id: 't', skill: 'listening', title: 't',
      sections: [{
        passage_html: '<table><tr><td>Time <span><span>1</span><input type="text"/></span></td></tr></table><ul><li><b>1</b>Answer:<span>noon</span></li></ul>',
        questions: [{ number: 1, question_type: 'fill_in_blank', prompt: 'Time 1 ___' }],
      }],
      answers: { 1: 'noon' },
    }, { fallbackId: 't' });
    const stored = test.sections[0].passageHtml;
    expect(stored).not.toContain('noon');
    expect(prepareExamHtml(stored, test.sections[0].questions).keys).toEqual(['1']);
  });
});

describe('source markup left in packs', () => {
  it('drops answer-location marks, including on tests already stored', () => {
    const r = run('<p>Hi. {[In 1998 it fell.][1-6]} {[<b>Then</b> {[nested][7]}][36.]} [A] {x}</p>', []);
    expect(r.text).toBe('Hi. In 1998 it fell. Then nested [A] {x}');
    const test = adaptExamPayload({
      id: 'm', skill: 'reading', title: 'm',
      sections: [{ passage_text: '{[One.][1]}', instructions: '{[Two.][2]}', transcript: '{[Three.][3]}', questions: [{ number: 1, prompt: 'p' }] }],
    }, { fallbackId: 'm' });
    expect(JSON.stringify(test.sections)).not.toContain('{[');
  });

  it('restores the spaces around highlighted words only', () => {
    const r = run('<p>The<strong>belief</strong>that day,<em>Mary Rose</em>sank; 13<sup>th</sup> the 13th<em>s</em>, <b>Rose</b>s.</p>', []);
    expect(r.text).toBe('The belief that day, Mary Rose sank; 13th the 13ths, Roses.');
  });
});

describe('export defects in packs', () => {
  const options = ['A. a', 'B. b', 'C. c', 'D. d', 'E. e'];
  const adapt = (questions: unknown[], answers: Record<string, string>) =>
    adaptExamPayload({ id: 'r', skill: 'reading', title: 'r', sections: [{ questions }], answers }, { fallbackId: 'r' });

  it('gives "Choose TWO" both answers and both marks', () => {
    const t = adapt(
      [{ number: 23, question_type: 'MULTIPLE_CHOICE_MANY', prompt: 'Which TWO?', options }, { number: 25, question_type: 'FILL_BLANK', prompt: 'x ___' }],
      { 23: 'C', 24: 'D', 25: 'word' },
    );
    const [two, other] = t.sections[0].questions;
    expect([two.displayNumber, two.kind, two.marks, two.maxSelections]).toEqual(['23-24', 'mcq_multi', 2, 2]);
    expect(t.answers[two.key]).toEqual(['C', 'D']);
    expect(other.displayNumber).toBe('25');
  });

  it('drops the empty twin of a number listed twice', () => {
    const t = adapt([{ number: 1, prompt: '', options: [] }, { number: 1, prompt: 'Real', options }], { 1: 'A' });
    expect(t.sections[0].questions.map((q) => [q.key, q.prompt])).toEqual([['1', 'Real']]);
  });

  it('keeps one copy of a sheet listed twice, with its choices', () => {
    const t = adapt(
      [{ number: 1, prompt: 'Q1', options }, { number: 2, prompt: '' }, { number: 1, prompt: 'Q1' }, { number: 2, prompt: '' }],
      { 1: 'A', 2: 'word' },
    );
    expect(t.sections[0].questions.map((q) => [q.key, q.options.length])).toEqual([['1', 5], ['2', 0]]);
  });

  it('cleans damaged locator marks and stray bold from explanations', () => {
    const t = adapt(
      [{ number: 1, prompt: 'p', explanation: '<p>Bước 1</p><p>: **đọc**</p><p>[[one][3]] {[two][12}} three][1]}</p>' }],
      { 1: 'x' },
    );
    expect(t.sections[0].questions[0].explanation).toBe('Bước 1: đọc\none two three');
  });

  it('joins punctuation and quotes stranded on their own lines', () => {
    const explanation = 'thế kỷ 18\n?\nlà\n"\nđiều kiện,\nđã có\n".\nBước 2:\nĐọc "\nBia\n".';
    const t = adapt([{ number: 1, prompt: 'p', explanation }], { 1: 'x' });
    expect(t.sections[0].questions[0].explanation).toBe('thế kỷ 18?\nlà "điều kiện, đã có".\nBước 2:\nĐọc "Bia".');
  });
});

describe('questionRangeLabel', () => {
  it('uses the outer ends of ranged question numbers', () => {
    expect(questionRangeLabel([{ displayNumber: '14' }, { displayNumber: '25-26' }])).toBe('Questions 14–26');
    expect(questionRangeLabel([{ displayNumber: '23-24' }, { displayNumber: 26 }])).toBe('Questions 23–26');
  });
});
