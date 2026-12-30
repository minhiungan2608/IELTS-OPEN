import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { QuestionRenderer } from '../components/exam/QuestionRenderer';
import type { ExamQuestion } from '../types/exam';

afterEach(cleanup);

describe('multiple-choice rows', () => {
  it.each(['mcq_single', 'mcq_multi'] as const)('anchor the hidden %s input inside its own row', (kind) => {
    const question = {
      key: '1',
      number: 1,
      displayNumber: '1',
      kind,
      prompt: 'Pick',
      options: ['A. one answer', 'B. another answer', 'C. a third answer'],
    } as unknown as ExamQuestion;
    const { container } = render(
      <QuestionRenderer
        question={question}
        prompt={null}
        hasInlineInput={false}
        value={undefined as never}
        expectedAnswer="A"
        mode="exam"
        isFlagged={false}
        isActive={false}
        onChange={() => {}}
        onToggleFlag={() => {}}
        onFocusQuestion={() => {}}
      />,
    );
    const inputs = [...container.querySelectorAll('input.sr-only')];
    expect(inputs).toHaveLength(3);
    for (const input of inputs) expect(input.closest('label')?.classList.contains('relative')).toBe(true);
  });
});
