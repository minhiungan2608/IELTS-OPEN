import { describe, expect, it } from 'vitest';
import { placeHtmlGaps, placePromptGaps } from '../core/gaps';
import { sanitizeExamHtml, stripHtmlToText } from '../core/sanitizer';
import { adaptExamPayload } from '../core/schemaAdapter';
import { gradeExamAttempt } from '../core/grading';
import { getSelectionOffsets } from '../components/exam/HighlightablePane';
import type { ExamQuestion } from '../types/exam';

const q = (n: string): ExamQuestion => ({
  key: n, displayNumber: n, order: Number(n), kind: 'fill_blank', prompt: '', options: [],
});

describe('answer boxes', () => {
  it('puts each summary question at its own numbered blank', () => {
    const { html, keys } = placePromptGaps('The 19 ___ cells and 20 ___ .', [q('20')]);
    expect(keys).toEqual(['20']);
    expect(html).toBe('The 19 ___ cells and 20 <span data-gap="20"></span> .');
  });

  it('fills note markers in order only when the counts match', () => {
    const html = '<p>a<span></span>.. b<span></span></p>';
    expect(placeHtmlGaps(html, [q('7'), q('8')]).keys).toEqual(['7', '8']);
    expect(placeHtmlGaps(html, [q('7')])).toEqual({ html, keys: [] });
  });
});

describe('import hardening', () => {
  it('blocks remote images and forged data attributes', () => {
    const clean = sanitizeExamHtml(
      '<img src="https://x.invalid/a.png"><img src="//x.invalid/b.png"><span data-gap="1" class="fixed">t</span><img src="media/c.png">',
    );
    expect(clean).not.toMatch(/x\.invalid|data-gap|class=/);
    expect(clean).toContain('media/c.png');
  });

  it('keeps ampersands readable', () => {
    expect(stripHtmlToText('<p>R&amp;D</p><p>&lt; 5</p>')).toBe('R&D < 5');
  });

  it('hides a leaked answer and marks a combined 20-21 choice out of two', () => {
    const test = adaptExamPayload({
      title: 'Reading sample',
      skill: 'reading',
      sections: [{ questions: [{
        number: '20-21',
        question_type: 'div',
        prompt: 'Which TWO are true? A Cats fly. B Fish swim. C Dogs bark. 20-21 Answer: B,C Because.',
      }] }],
      answers: { '20 21': 'B,C' },
    });
    const [question] = test.sections[0].questions;
    expect(question.prompt).toBe('Which TWO are true?');
    expect(question.options).toEqual(['A. Cats fly.', 'B. Fish swim.', 'C. Dogs bark.']);
    expect(question.kind).toBe('mcq_multi');
    const result = gradeExamAttempt(test, { '20-21': ['B', 'A'] });
    expect([result.correctCount, result.gradableCount]).toEqual([1, 2]);
  });
});

describe('selection offsets', () => {
  it('clamps a selection that runs past the pane', () => {
    document.body.innerHTML = '<div id="pane"><p>One <b>two</b></p></div><p>outside</p>';
    const pane = document.getElementById('pane')!;
    const range = document.createRange();
    range.setStart(pane.querySelector('b')!.firstChild!, 0);
    range.setEnd(document.body.lastChild!, 0);
    expect(getSelectionOffsets(pane, range)).toEqual({ startOffset: 4, endOffset: 7, quote: 'two' });
  });
});
