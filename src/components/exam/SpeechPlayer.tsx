import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

interface SpeechPlayerProps {
  transcript: string;
  label: string;
  /** Sentence to start from (resumed attempt). */
  startAt?: number;
  onProgress?: (sentence: number) => void;
  /** Return true when the next part was queued, so reading carries on. */
  onEnded?: () => boolean;
  rightSlot?: React.ReactNode;
}

/** "GUIDE: Welcome. Please..." becomes sentences, without the speaker label read aloud. */
export function toSpokenLines(transcript: string): Array<{ speaker: number; text: string }> {
  const speakers: string[] = [];
  return transcript.split(/\n+/).flatMap((paragraph) => {
    const [, name = '', body] = paragraph.match(/^(?:([A-Z][A-Z ]+):\s*)?(.*)$/) ?? [];
    if (!body) return [];
    if (!speakers.includes(name)) speakers.push(name);
    // Short utterances: Chrome silently cuts off long ones
    return (body.match(/.+?(?:[.?!](?=\s|$)|$)/g) ?? []).map((text) => ({
      speaker: speakers.indexOf(name),
      text: text.trim(),
    }));
  });
}

// Clearest voices shipped by macOS and Windows, alternating male / female for two speakers
const GOOD_VOICES = [
  'Daniel', 'Samantha', 'Karen', 'Moira', 'Tessa', 'Rishi',
  'Microsoft George', 'Microsoft Hazel', 'Microsoft David', 'Microsoft Zira',
];

/**
 * Best installed English voices first. Never an arbitrary one: many system voices
 * (Eddy, Flo, the novelty set) sound buzzy and robotic.
 */
export function pickVoices<V extends { name: string; lang: string; localService: boolean }>(all: V[]): V[] {
  const english = all.filter((v) => v.localService && v.lang.startsWith('en'));
  const rank = (v: V) => {
    if (/\((Premium|Enhanced)\)/.test(v.name)) return 0;
    const at = GOOD_VOICES.findIndex((name) => v.name === name || v.name.startsWith(`${name} `));
    return at < 0 ? Infinity : at + 1;
  };
  return english.filter((v) => rank(v) < Infinity).sort((a, b) => rank(a) - rank(b));
}

/**
 * The built-in demo has no recording, so the browser's own voice reads its transcript.
 * No files, no network: only voices installed on the device are picked.
 */
export function SpeechPlayer({
  transcript,
  label,
  startAt = 0,
  onProgress,
  onEnded,
  rightSlot,
}: SpeechPlayerProps) {
  const lines = useMemo(() => toSpokenLines(transcript), [transcript]);
  const [playing, setPlaying] = useState(false);
  const [line, setLine] = useState(startAt);
  const runRef = useRef(0);
  const resumeRef = useRef(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speakRef = useRef<(index: number) => void>(() => {});

  speakRef.current = (index) => {
    const run = ++runRef.current;
    window.speechSynthesis.cancel();
    if (index >= lines.length) {
      setPlaying(false);
      setLine(0);
      resumeRef.current = onEnded?.() ?? false;
      return;
    }
    setPlaying(true);
    setLine(index);
    onProgress?.(index);

    const utterance = new SpeechSynthesisUtterance(lines[index].text);
    const voices = pickVoices(window.speechSynthesis.getVoices());
    utterance.lang = 'en-GB';
    // None of the known voices installed: leave the system default
    if (voices.length > 0) utterance.voice = voices[lines[index].speaker % voices.length];
    utterance.onend = () => {
      if (run === runRef.current) speakRef.current(index + 1);
    };
    utterance.onerror = () => {
      if (run === runRef.current) setPlaying(false);
    };
    utteranceRef.current = utterance; // Chrome drops events of garbage-collected utterances
    window.speechSynthesis.speak(utterance);
  };

  // A new part replaces the transcript: carry on if the previous one just finished
  const firstRef = useRef(transcript);
  useEffect(() => {
    if (firstRef.current === transcript) return;
    firstRef.current = transcript;
    runRef.current++;
    window.speechSynthesis.cancel();
    setLine(0);
    setPlaying(false);
    if (resumeRef.current) {
      resumeRef.current = false;
      speakRef.current(0);
    }
  }, [transcript]);

  useEffect(
    () => () => {
      runRef.current++;
      window.speechSynthesis.cancel();
    },
    [],
  );

  const toggle = () => {
    if (!playing) return speakRef.current(line < lines.length ? line : 0);
    runRef.current++;
    window.speechSynthesis.cancel();
    setPlaying(false);
  };

  return (
    <div
      className="flex flex-wrap items-center gap-3 border-b px-4 py-2.5 sm:px-6"
      style={{
        borderColor: 'var(--exam-border)',
        backgroundColor: 'var(--exam-surface-muted)',
        color: 'var(--exam-text)',
      }}
    >
      <button
        type="button"
        onClick={toggle}
        className="flex h-8 w-8 items-center justify-center rounded-full transition hover:opacity-90 cursor-pointer"
        style={{ backgroundColor: 'var(--exam-accent)', color: 'var(--exam-accent-fg)' }}
        aria-label={playing ? 'Pause audio' : 'Play audio'}
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
      </button>
      <span className="text-xs font-medium">{label}</span>
      <progress
        value={line}
        max={lines.length}
        aria-label={`${label} progress`}
        className="h-1.5 min-w-40 flex-1"
        style={{ accentColor: 'var(--exam-accent)' }}
      />
      <span className="text-xs" style={{ color: 'var(--exam-text-muted)' }}>
        Demo voice (your browser reads the script)
      </span>
      {rightSlot}
    </div>
  );
}
