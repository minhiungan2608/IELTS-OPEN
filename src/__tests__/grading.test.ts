import { describe, expect, it } from 'vitest';
import {
  calculateBandScore,
  countAnswered,
  countQuestions,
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

  it('reads every way packs write alternative answers', () => {
    expect(isAnswerCorrect('car park', 'parking | car park')).toBe(true);
    expect(isAnswerCorrect('parking', 'parking | car park')).toBe(true);
    expect(isAnswerCorrect('garage', 'parking | car park')).toBe(false);
    expect(isAnswerCorrect('29th', '29(th)')).toBe(true);
    expect(isAnswerCorrect('29', '29(th)')).toBe(true);
    expect(isAnswerCorrect('animals', 'animal(s)')).toBe(true);
    expect(isAnswerCorrect('23/07/1970', '23/07/1970')).toBe(true);
    expect(isAnswerCorrect('10 or more', '10 or more')).toBe(true);
    expect(isAnswerCorrect('more', '10 or more')).toBe(false);
    expect(isAnswerCorrect('23', '23/07/1970')).toBe(false);
    expect(isAnswerCorrect('23/07/1970', '23/07/1970 | 23 July 1970')).toBe(true);
    expect(isAnswerCorrect('color', 'colo(u)r')).toBe(true);
    expect(isAnswerCorrect('colour', 'colo(u)r')).toBe(true);
  });

  it('counts a combined entry as the number of questions it covers', () => {
    const exam = adaptExamPayload({
      id: 'count-unit-test',
      skill: 'listening',
      title: 'Count',
      sections: [
        {
          sectionNumber: 1,
          title: 'Part 1',
          questions: [
            { number: 18, kind: 'fill_blank', prompt: 'Name: ___' },
            { number: '19-20', kind: 'mcq_multi', prompt: 'Choose TWO', options: ['A. a', 'B. b', 'C. c'] },
          ],
        },
      ],
      answers: { '18': 'x', '19-20': ['A', 'C'] },
    });
    const [section] = exam.sections;
    const [single, pair] = section.questions;
    expect(countQuestions(section.questions)).toBe(3);
    expect(countAnswered(section.questions, {})).toBe(0);
    expect(countAnswered(section.questions, { [single.key]: ' ', [pair.key]: ['A'] })).toBe(1);
    expect(countAnswered(section.questions, { [single.key]: 'x', [pair.key]: ['A', 'C'] })).toBe(3);
    const half = gradeExamAttempt(exam, { [single.key]: 'x', [pair.key]: ['A'] });
    expect([half.correctCount, half.gradableCount, half.unansweredCount]).toEqual([2, 3, 1]);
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
