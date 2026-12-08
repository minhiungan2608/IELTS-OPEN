import { describe, expect, it } from 'vitest';
import {
  calculateBandScore,
  gradeExamAttempt,
  isAnswerCorrect,
  normalizeAnswerToken,
} from '../core/grading';
import { adaptExamPayload } from '../core/schemaAdapter';

describe('grading', () => {
  it('normalizes whitespace, case, and trailing punctuation', () => {
    expect(normalizeAnswerToken('  Ground   Crew. ')).toBe('ground crew');
    expect(isAnswerCorrect('  AUTUMN. ', 'autumn')).toBe(true);
    expect(isAnswerCorrect('colour', 'color / colour')).toBe(true);
    expect(isAnswerCorrect('ground crew', '(the) ground crew')).toBe(true);
    expect(isAnswerCorrect('the ground crew', '(the) ground crew')).toBe(true);
    expect(isAnswerCorrect('B. Renewable energy', 'B')).toBe(true);
  });

  it('grades multi-select answers order-insensitively', () => {
    expect(isAnswerCorrect(['C', 'A'], ['A', 'C'], true)).toBe(true);
    expect(isAnswerCorrect(['A'], ['A', 'C'], true)).toBe(false);
  });

  it('computes Academic Reading & Listening band scores with proportional partial scaling', () => {
    expect(calculateBandScore(39, 40, 'reading')).toEqual({
      bandScore: 9.0,
      isScaledPartial: false,
    });
    expect(calculateBandScore(30, 40, 'reading')).toEqual({
      bandScore: 7.0,
      isScaledPartial: false,
    });
    expect(calculateBandScore(32, 40, 'listening')).toEqual({
      bandScore: 7.5,
      isScaledPartial: false,
    });
    // Single 13-question passage: 11/13 => ~34/40 => Band 7.5 (scaled)
    expect(calculateBandScore(11, 13, 'reading')).toEqual({
      bandScore: 7.5,
      isScaledPartial: true,
    });
    expect(calculateBandScore(0, 0, 'reading')).toEqual({
      bandScore: null,
      isScaledPartial: false,
    });
  });

  it('grades a full attempt and counts unanswered questions accurately', () => {
    const test = adaptExamPayload({
      id: 'grade-unit-test',
      skill: 'reading',
      title: 'Grading Unit Test',
      sections: [
        {
          sectionNumber: 1,
          title: 'Passage 1',
          passageText: 'Sample text',
          questions: [
            { number: 1, kind: 'tfng', prompt: 'Q1' },
            { number: 2, kind: 'fill_blank', prompt: 'Q2' },
            { number: 3, kind: 'mcq_multi', prompt: 'Q3', options: ['A', 'B', 'C'] },
          ],
        },
      ],
      answers: {
        '1': 'TRUE',
        '2': '(the) observatory / dome',
        '3': ['A', 'C'],
      },
    });

    const summary = gradeExamAttempt(test, {
      '1': 'true',
      '2': 'observatory.',
      '3': [],
    });

    expect(summary.correctCount).toBe(2);
    expect(summary.gradableCount).toBe(3);
    expect(summary.unansweredCount).toBe(1);
    expect(summary.isScaledPartial).toBe(true);
    expect(summary.bandScore).toBe(6.5);
  });
});
