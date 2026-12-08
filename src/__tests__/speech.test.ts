import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickVoices, SpeechPlayer } from '../components/exam/SpeechPlayer';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('demo speech player', () => {
  it('reads sentence by sentence without speaker labels, then reports the end', () => {
    const spoken: Array<{ text: string; onend: () => void }> = [];
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      constructor(public text: string) {}
    });
    vi.stubGlobal('speechSynthesis', {
      speak: (u: (typeof spoken)[number]) => spoken.push(u),
      cancel: () => {},
      getVoices: () => [],
    });
    const onEnded = vi.fn(() => false);
    render(createElement(SpeechPlayer, {
      transcript: 'GUIDE: Enter at 10.15 today. Bring a bag.\n\nCALLER: Fine.',
      label: 'Part 1',
      onEnded,
    }));

    fireEvent.click(screen.getByLabelText('Play audio'));
    for (let i = 0; i < 3; i++) act(() => spoken[i].onend());

    expect(spoken.map((u) => u.text)).toEqual(['Enter at 10.15 today.', 'Bring a bag.', 'Fine.']);
    expect(onEnded).toHaveBeenCalledOnce();
  });
});

describe('voice choice', () => {
  it('skips buzzy voices and keeps the clear ones in order', () => {
    const voice = (name: string) => ({ name, lang: 'en-GB', localService: true });
    const picked = pickVoices([voice('Eddy (English (United Kingdom))'), voice('Samantha'), voice('Daniel')]);
    expect(picked.map((v) => v.name)).toEqual(['Daniel', 'Samantha']);
  });
});
