import { describe, expect, it } from 'vitest';
import { adaptExamPayload, UnsupportedSkillError } from '../core/schemaAdapter';

describe('schemaAdapter', () => {
  it('adapts snake_case exam JSON with mixed question types and sanitizes passage HTML', () => {
    const payload = {
      id: 'sample-reading-01',
      skill: 'reading',
      title: 'Coastal Wind Patterns',
      sections: [
        {
          section_number: 1,
          title: 'Passage 1',
          instructions: 'Questions 1-3',
          passage_html: '<p>Wind speeds rose steadily.<script>evil()</script></p>',
          image_paths: ['media/wind-map.png'],
          questions: [
            {
              number: 1,
              question_type: 'TRUE_FALSE_NOT_GIVEN',
              prompt: 'Wind speeds remained flat.',
              options: [],
              metadata: { explanation: 'The text states speeds rose steadily.' },
            },
            {
              number: 2,
              question_type: 'FILL_IN_THE_BLANK',
              prompt: 'Coastal gusts peaked in ___.',
              options: [],
            },
            {
              number: 3,
              question_type: 'MULTIPLE_CHOICE_MANY',
              prompt: 'Select TWO contributing factors.',
              options: ['A. Pressure', 'B. Salinity', 'C. Temperature'],
            },
          ],
        },
      ],
      answers: {
        '1': 'FALSE',
        '2': 'autumn',
        '3': ['A', 'C'],
      },
      media_files: [
        {
          local_path: 'media/wind-map.png',
          media_type: 'image',
        },
      ],
    };

    const adapted = adaptExamPayload(payload);
    expect(adapted.id).toBe('sample-reading-01');
    expect(adapted.skill).toBe('reading');
    expect(adapted.durationMinutes).toBe(60);
    expect(adapted.sections).toHaveLength(1);
    expect(adapted.sections[0].passageHtml).not.toContain('<script>');
    expect(adapted.sections[0].questions[0].kind).toBe('tfng');
    expect(adapted.sections[0].questions[0].options).toEqual(['TRUE', 'FALSE', 'NOT GIVEN']);
    expect(adapted.sections[0].questions[0].explanation).toContain('rose steadily');
    expect(adapted.sections[0].questions[1].kind).toBe('fill_blank');
    expect(adapted.sections[0].questions[2].kind).toBe('mcq_multi');
    expect(adapted.sections[0].questions[2].maxSelections).toBe(2);
    expect(adapted.mediaFiles).toHaveLength(1);
    expect(adapted.contentHash).toMatch(/^[a-f0-9]{16}$/);
  });

  it('rejects unsupported skills (Writing/Speaking) with UnsupportedSkillError and malformed payloads', () => {
    expect(() =>
      adaptExamPayload({
        skill: 'writing',
        title: 'Task 2 Essay',
        sections: [{ sectionNumber: 1, title: 'Task 2', questions: [] }],
      }),
    ).toThrow(UnsupportedSkillError);

    expect(() => adaptExamPayload({ skill: 'reading', sections: [] })).toThrow(/title/i);
    expect(() => adaptExamPayload({ title: 'Empty', sections: [] })).toThrow(/sections/i);
  });
});
