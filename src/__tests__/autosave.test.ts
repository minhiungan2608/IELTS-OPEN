import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ExamRunner } from '../components/exam/ExamRunner';
import { db } from '../core/db';
import { adaptExamPayload } from '../core/schemaAdapter';

afterEach(cleanup);

const test = adaptExamPayload({
  id: 'autosave-sample',
  title: 'Reading sample',
  skill: 'reading',
  sections: [{ questions: [{ number: 1, question_type: 'short_answer', prompt: 'Colour?' }] }],
  answers: { '1': 'blue' },
});

const open = () => render(createElement(ExamRunner, { test, onExit: () => {}, onSubmitted: () => {} }));
const box = () => screen.getByLabelText('Answer for Question 1') as HTMLInputElement;

describe('autosave', () => {
  it('restores answers after a remount and drops the draft on submit', async () => {
    open();
    const begin = await screen.findByText('Begin Reading Test');
    await waitFor(() => expect(begin.closest('button')!.disabled).toBe(false));
    fireEvent.click(begin);
    fireEvent.change(box(), { target: { value: 'blue' } });
    await waitFor(async () =>
      expect((await db.attempts.get('draft-autosave-sample'))?.answers).toEqual({ '1': 'blue' }),
    );
    cleanup();

    open();
    fireEvent.click(await screen.findByText(/^Resume/));
    expect(box().value).toBe('blue');

    fireEvent.click(screen.getByText('Submit'));
    fireEvent.click(screen.getByText('Submit & Grade'));
    await waitFor(async () => expect(await db.attempts.get('draft-autosave-sample')).toBeUndefined());
    expect(await db.attempts.count()).toBe(1);
  });

  it('resumes the Exam Mode recording at the saved part and second', async () => {
    const listening = adaptExamPayload({
      id: 'audio-sample',
      title: 'Listening sample',
      skill: 'listening',
      sections: [
        { audio_path: 'data:audio/wav;base64,AA==', questions: [] },
        { audio_path: 'data:audio/wav;base64,AQ==', questions: [] },
      ],
    });
    await db.attempts.put({
      id: 'draft-audio-sample', testId: 'audio-sample', skill: 'listening', mode: 'exam',
      status: 'in_progress', answers: {}, flaggedKeys: [], highlights: [], elapsedSeconds: 60,
      audio: { part: 1, time: 42 }, score: null, gradableCount: 0, bandScore: null,
      isScaledPartial: false, startedAt: new Date().toISOString(),
    });
    render(createElement(ExamRunner, { test: listening, onExit: () => {}, onSubmitted: () => {} }));
    fireEvent.click(await screen.findByText(/^Resume/));
    const audio = document.querySelector('audio')!;
    expect(audio.getAttribute('src')).toBe('data:audio/wav;base64,AQ==');
    fireEvent.loadedMetadata(audio);
    expect(audio.currentTime).toBe(42);
  });
});
