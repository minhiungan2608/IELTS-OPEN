import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Pause,
  Play,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  ExamFontSize,
  ExamMode,
  ExamTheme,
  IeltsSkill,
} from '../../types/exam';

interface ExamTopBarProps {
  title: string;
  skill: IeltsSkill;
  mode: ExamMode;
  remainingSeconds: number;
  timerPaused: boolean;
  onTogglePause?: () => void;
  theme: ExamTheme;
  onThemeChange: (t: ExamTheme) => void;
  fontSize: ExamFontSize;
  onFontSizeChange: (f: ExamFontSize) => void;
  serifPassage: boolean;
  onSerifPassageChange: (serif: boolean) => void;
  answeredCount: number;
  totalCount: number;
  onExit: () => void;
  onSubmit: () => void;
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const THEME_OPTIONS: Array<{
  id: ExamTheme;
  label: string;
  bg: string;
  fg: string;
  border: string;
}> = [
  { id: 'light', label: 'Light', bg: '#FCFCFD', fg: '#1C2733', border: '#C9D3DF' },
  { id: 'sepia', label: 'Soft Sepia', bg: '#F8F4EA', fg: '#2A241B', border: '#D4C7AD' },
  { id: 'dark', label: 'Dark', bg: '#161D26', fg: '#E6EDF5', border: '#384658' },
  { id: 'yellow-black', label: 'High Contrast', bg: '#000000', fg: '#FFE600', border: '#FFE600' },
];

const FONT_OPTIONS: Array<{ id: ExamFontSize; label: string }> = [
  { id: 'standard', label: 'Normal' },
  { id: 'large', label: 'Large' },
  { id: 'xlarge', label: 'Extra Large' },
];

export function ExamTopBar({
  title,
  skill,
  mode,
  remainingSeconds,
  timerPaused,
  onTogglePause,
  theme,
  onThemeChange,
  fontSize,
  onFontSizeChange,
  serifPassage,
  onSerifPassageChange,
  answeredCount,
  totalCount,
  onExit,
  onSubmit,
}: ExamTopBarProps) {
  const [displayOpen, setDisplayOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const isLowTime = remainingSeconds > 0 && remainingSeconds <= 300;
  const isTimeUp = remainingSeconds === 0;

  useEffect(() => {
    if (!displayOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setDisplayOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDisplayOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [displayOpen]);

  return (
    <header
      className="relative z-30 flex h-13 shrink-0 items-center justify-between gap-3 border-b px-3 sm:px-5"
      style={{
        backgroundColor: 'var(--exam-topbar-bg)',
        color: 'var(--exam-topbar-fg)',
        borderColor: 'var(--exam-topbar-border)',
      }}
    >
      {/* Left: Back + Exam Title */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition hover:opacity-80 cursor-pointer"
          style={{ borderColor: 'var(--exam-border)' }}
          title="Return to Library"
          aria-label="Return to Library"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <div className="flex min-w-0 items-center gap-2">
          <span
            className="hidden shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide sm:inline-block"
            style={{
              backgroundColor: 'var(--exam-accent-soft)',
              color: 'var(--exam-accent)',
            }}
          >
            {skill}
          </span>
          <h1 className="truncate text-sm font-semibold">{title}</h1>
          {mode === 'practice' && (
            <span
              className="hidden shrink-0 rounded px-2 py-0.5 text-[11px] font-medium md:inline-block"
              style={{
                backgroundColor: 'var(--exam-correct-soft)',
                color: 'var(--exam-correct)',
              }}
            >
              Practice
            </span>
          )}
        </div>
      </div>

      {/* Center: Official Countdown Clock */}
      <div className="flex shrink-0 items-center gap-2">
        <div
          className="flex items-center gap-2 rounded-md border px-3 py-1 tabular-nums text-sm font-semibold"
          style={{
            borderColor:
              isLowTime || isTimeUp ? 'var(--exam-flag)' : 'var(--exam-border)',
            backgroundColor:
              isLowTime || isTimeUp ? 'var(--exam-flag-soft)' : 'var(--exam-surface-muted)',
            color: isLowTime || isTimeUp ? 'var(--exam-flag)' : 'var(--exam-text)',
          }}
          aria-live="off"
        >
          <Clock className="h-3.5 w-3.5 shrink-0 opacity-80" />
          <span>{formatClock(remainingSeconds)}</span>
          <span className="hidden text-xs font-normal opacity-75 sm:inline">left</span>
        </div>

        {mode === 'practice' && onTogglePause && (
          <button
            type="button"
            onClick={onTogglePause}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border transition hover:opacity-80 cursor-pointer"
            style={{ borderColor: 'var(--exam-border)' }}
            title={timerPaused ? 'Resume timer' : 'Pause timer'}
            aria-label={timerPaused ? 'Resume timer' : 'Pause timer'}
          >
            {timerPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {/* Right: Display Settings Popover + Submit */}
      <div className="flex flex-1 items-center justify-end gap-2">
        <span
          className="hidden tabular-nums text-xs lg:inline"
          style={{ color: 'var(--exam-text-muted)' }}
        >
          {answeredCount}/{totalCount} answered
        </span>

        {/* Display Settings Trigger + Popover */}
        <div ref={popoverRef} className="relative">
          <button
            type="button"
            onClick={() => setDisplayOpen((o) => !o)}
            aria-expanded={displayOpen}
            className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition hover:opacity-85 cursor-pointer"
            style={{
              borderColor: displayOpen ? 'var(--exam-accent)' : 'var(--exam-border)',
              backgroundColor: displayOpen
                ? 'var(--exam-accent-soft)'
                : 'var(--exam-surface-muted)',
              color: displayOpen ? 'var(--exam-accent)' : 'var(--exam-text)',
            }}
            title="Theme & Reading Typography"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Display</span>
          </button>

          {displayOpen && (
            <div
              className="absolute right-0 top-10 z-50 w-72 rounded-xl border p-4 shadow-xl"
              style={{
                backgroundColor: 'var(--exam-surface)',
                borderColor: 'var(--exam-border)',
                color: 'var(--exam-text)',
              }}
            >
              {/* Theme Swatches */}
              <div>
                <p
                  className="mb-2 text-xs font-semibold"
                  style={{ color: 'var(--exam-text-muted)' }}
                >
                  Eye-Comfort Theme
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {THEME_OPTIONS.map((opt) => {
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onThemeChange(opt.id)}
                        className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition cursor-pointer"
                        style={{
                          backgroundColor: opt.bg,
                          color: opt.fg,
                          borderColor: active ? 'var(--exam-accent)' : opt.border,
                          boxShadow: active ? '0 0 0 1px var(--exam-accent)' : 'none',
                        }}
                      >
                        <span>{opt.label}</span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Font Size */}
              <div
                className="mt-3.5 border-t pt-3.5"
                style={{ borderColor: 'var(--exam-border)' }}
              >
                <p
                  className="mb-2 text-xs font-semibold"
                  style={{ color: 'var(--exam-text-muted)' }}
                >
                  Text Size
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {FONT_OPTIONS.map((opt) => {
                    const active = fontSize === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onFontSizeChange(opt.id)}
                        className="rounded-md border px-2 py-1.5 text-center text-xs font-medium transition cursor-pointer"
                        style={{
                          borderColor: active ? 'var(--exam-accent)' : 'var(--exam-border)',
                          backgroundColor: active
                            ? 'var(--exam-accent)'
                            : 'var(--exam-surface-muted)',
                          color: active ? 'var(--exam-accent-fg)' : 'var(--exam-text)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Passage Typeface */}
              {skill === 'reading' && (
                <div
                  className="mt-3.5 border-t pt-3.5"
                  style={{ borderColor: 'var(--exam-border)' }}
                >
                  <p
                    className="mb-2 text-xs font-semibold"
                    style={{ color: 'var(--exam-text-muted)' }}
                  >
                    Passage Typeface
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { serif: false, label: 'Clean Sans' },
                      { serif: true, label: 'Book Serif' },
                    ].map((opt) => {
                      const active = serifPassage === opt.serif;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => onSerifPassageChange(opt.serif)}
                          className="rounded-md border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer"
                          style={{
                            borderColor: active ? 'var(--exam-accent)' : 'var(--exam-border)',
                            backgroundColor: active
                              ? 'var(--exam-accent-soft)'
                              : 'var(--exam-surface-muted)',
                            color: active ? 'var(--exam-accent)' : 'var(--exam-text)',
                            fontFamily: opt.serif
                              ? 'var(--font-serif-opt)'
                              : 'var(--font-reading)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onSubmit}
          className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition hover:opacity-90 cursor-pointer"
          style={{
            backgroundColor: 'var(--exam-accent)',
            color: 'var(--exam-accent-fg)',
          }}
        >
          <Send className="h-3.5 w-3.5" />
          <span>Submit</span>
        </button>
      </div>
    </header>
  );
}
