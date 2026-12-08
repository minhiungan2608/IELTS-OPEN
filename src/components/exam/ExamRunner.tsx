import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Clock,
  GraduationCap,
  Headphones,
  Play,
  ShieldCheck,
} from 'lucide-react';
import type {
  CanonicalAnswerValue,
  ExamAttempt,
  ExamFontSize,
  ExamMode,
  ExamTheme,
  OpenIeltsTest,
  TextHighlight,
} from '../../types/exam';
import { db, getTestMediaBlobs } from '../../core/db';
import { gradeExamAttempt } from '../../core/grading';
import { ExamTopBar } from './ExamTopBar';
import { ExamBottomNav } from './ExamBottomNav';
import { ReadingWorkspace } from './ReadingWorkspace';
import { ListeningWorkspace } from './ListeningWorkspace';

interface ExamRunnerProps {
  test: OpenIeltsTest;
  onExit: () => void;
  onSubmitted: (attempt: ExamAttempt) => void;
}

const DISPLAY_PREFS_KEY = 'open-ielts-display-prefs-v2';

interface DisplayPrefs {
  theme: ExamTheme;
  fontSize: ExamFontSize;
  serifPassage: boolean;
}

function loadDisplayPrefs(): DisplayPrefs {
  try {
    const raw = localStorage.getItem(DISPLAY_PREFS_KEY);
    if (!raw) return { theme: 'light', fontSize: 'standard', serifPassage: false };
    const parsed = JSON.parse(raw) as Partial<DisplayPrefs>;
    const validThemes: ExamTheme[] = ['light', 'sepia', 'dark', 'yellow-black'];
    const validSizes: ExamFontSize[] = ['standard', 'large', 'xlarge'];
    return {
      theme: validThemes.includes(parsed.theme as ExamTheme)
        ? (parsed.theme as ExamTheme)
        : 'light',
      fontSize: validSizes.includes(parsed.fontSize as ExamFontSize)
        ? (parsed.fontSize as ExamFontSize)
        : 'standard',
      serifPassage: Boolean(parsed.serifPassage),
    };
  } catch {
    return { theme: 'light', fontSize: 'standard', serifPassage: false };
  }
}

export function ExamRunner({ test, onExit, onSubmitted }: ExamRunnerProps) {
  const [prefs, setPrefs] = useState<DisplayPrefs>(() => loadDisplayPrefs());
  const [stage, setStage] = useState<'briefing' | 'active'>('briefing');
  const [mode, setMode] = useState<ExamMode>('exam');
  const [activeSectionIndex, setActiveSectionIndex] = useState(0);
  const [activeQuestionKey, setActiveQuestionKey] = useState<string | null>(
    test.sections[0]?.questions[0]?.key ?? null,
  );

  const [answers, setAnswers] = useState<Record<string, CanonicalAnswerValue>>({});
  const [flaggedKeys, setFlaggedKeys] = useState<Set<string>>(new Set());
  const [highlights, setHighlights] = useState<TextHighlight[]>([]);

  const totalDurationSeconds = Math.max(60, test.durationMinutes * 60);
  const [remainingSeconds, setRemainingSeconds] = useState(totalDurationSeconds);
  const [timerPaused, setTimerPaused] = useState(false);
  const [startedAt, setStartedAt] = useState<string>(() => new Date().toISOString());

  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [mediaUrls, setMediaUrls] = useState<Map<string, string>>(new Map());

  // Unfinished attempt, one per test. `undefined` while IndexedDB is still being read.
  const draftId = `draft-${test.id}`;
  const [draft, setDraft] = useState<ExamAttempt | null | undefined>(undefined);
  const submittedRef = useRef(false);
  // A ref, not state: the recording moves several times a second, the 1s clock tick saves it
  const audioPositionRef = useRef({ part: 0, time: 0 });

  useEffect(() => {
    db.attempts.get(draftId).then(
      (found) => setDraft(found ?? null),
      () => setDraft(null),
    );
  }, [draftId]);

  // Save on every change (the clock ticks included): one small record, no debounce needed.
  // Time spent with the test closed is not counted against the candidate.
  useEffect(() => {
    if (stage !== 'active' || submittedRef.current) return;
    db.attempts
      .put({
        id: draftId,
        testId: test.id,
        skill: test.skill,
        mode,
        status: 'in_progress',
        answers,
        flaggedKeys: Array.from(flaggedKeys),
        highlights,
        elapsedSeconds: totalDurationSeconds - remainingSeconds,
        activeSectionIndex,
        audio: audioPositionRef.current,
        score: null,
        gradableCount: 0,
        bandScore: null,
        isScaledPartial: false,
        startedAt,
      })
      .catch((err) => console.warn('Could not autosave this attempt', err));
  }, [stage, mode, answers, flaggedKeys, highlights, remainingSeconds, activeSectionIndex, startedAt, draftId, test.id, test.skill, totalDurationSeconds]);

  // Persist display preferences locally
  useEffect(() => {
    try {
      localStorage.setItem(DISPLAY_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }, [prefs]);

  // Load IndexedDB media Blobs and strictly revoke Object URLs on unmount/change
  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    getTestMediaBlobs(test.id).then((blobs) => {
      if (!active) return;
      const map = new Map<string, string>();
      for (const item of blobs) {
        const normalizedBlob =
          item.contentType && !item.blob.type
            ? new Blob([item.blob], { type: item.contentType })
            : item.blob;
        const url = URL.createObjectURL(normalizedBlob);
        createdUrls.push(url);
        const normPath = item.relativePath.replace(/\\/g, '/').replace(/^\.\//, '');
        map.set(normPath, url);
        const base = normPath.split('/').pop();
        if (base && !map.has(base)) {
          map.set(base, url);
        }
      }
      setMediaUrls(map);
    });

    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [test.id]);

  // Lock outer document scrolling during active exam so inner panes scroll cleanly
  useEffect(() => {
    if (stage !== 'active') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [stage]);

  // Countdown Timer
  useEffect(() => {
    if (stage !== 'active' || timerPaused) return;
    // Count wall-clock time: background tabs throttle intervals
    let last = Date.now();
    const id = window.setInterval(() => {
      const passed = Math.floor((Date.now() - last) / 1000);
      if (passed < 1) return;
      last += passed * 1000;
      setRemainingSeconds((prev) => Math.max(0, prev - passed));
    }, 250);
    return () => window.clearInterval(id);
  }, [stage, timerPaused]);

  const totalQuestions = useMemo(
    () => test.sections.reduce((acc, s) => acc + s.questions.length, 0),
    [test.sections],
  );

  const answeredCount = useMemo(() => {
    let count = 0;
    for (const sec of test.sections) {
      for (const q of sec.questions) {
        const val = answers[q.key];
        if (Array.isArray(val) ? val.length > 0 : Boolean(val?.trim())) {
          count += 1;
        }
      }
    }
    return count;
  }, [test.sections, answers]);

  const handleAnswerChange = useCallback((key: string, val: CanonicalAnswerValue) => {
    setAnswers((prev) => ({ ...prev, [key]: val }));
  }, []);

  const handleToggleFlag = useCallback((key: string) => {
    setFlaggedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const handleJumpToQuestion = useCallback((sectionIndex: number, questionKey: string) => {
    setActiveSectionIndex(sectionIndex);
    setActiveQuestionKey(questionKey);
    window.setTimeout(() => {
      const gap = document.querySelector<HTMLInputElement>(
        `[data-gap="${CSS.escape(questionKey)}"] > input`,
      );
      const el = gap ?? document.getElementById(`question-item-${questionKey}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      gap?.focus({ preventScroll: true });
    }, 50);
  }, []);

  const handleAddHighlight = useCallback((hl: Omit<TextHighlight, 'id' | 'createdAt'>) => {
    setHighlights((prev) => [
      ...prev,
      {
        ...hl,
        id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
      },
    ]);
  }, []);

  const handleUpdateHighlight = useCallback(
    (id: string, patch: Partial<Pick<TextHighlight, 'color' | 'note'>>) => {
      setHighlights((prev) => prev.map((h) => (h.id === id ? { ...h, ...patch } : h)));
    },
    [],
  );

  const handleDeleteHighlight = useCallback((id: string) => {
    setHighlights((prev) => prev.filter((h) => h.id !== id));
  }, []);

  const handleResume = () => {
    if (!draft) return;
    setMode(draft.mode);
    setAnswers(draft.answers);
    setFlaggedKeys(new Set(draft.flaggedKeys));
    setHighlights(draft.highlights);
    setStartedAt(draft.startedAt);
    audioPositionRef.current = draft.audio ?? { part: 0, time: 0 };
    setRemainingSeconds(Math.max(0, totalDurationSeconds - draft.elapsedSeconds));
    const index = test.sections[draft.activeSectionIndex ?? 0] ? (draft.activeSectionIndex ?? 0) : 0;
    setActiveSectionIndex(index);
    setActiveQuestionKey(test.sections[index]?.questions[0]?.key ?? null);
    setStage('active');
  };

  const handleBeginExam = () => {
    // Two clicks instead of window.confirm, which leaves desktop inputs unfocusable on Windows.
    if (draft && !confirmRestart) {
      setConfirmRestart(true);
      return;
    }
    setStartedAt(new Date().toISOString());
    setRemainingSeconds(totalDurationSeconds);
    setTimerPaused(false);
    setStage('active');
  };

  const handleConfirmSubmit = async () => {
    const grading = gradeExamAttempt(test, answers);
    const attempt: ExamAttempt = {
      id: `attempt-${test.id}-${Date.now()}`,
      testId: test.id,
      skill: test.skill,
      mode,
      status: 'submitted',
      answers,
      flaggedKeys: Array.from(flaggedKeys),
      highlights,
      elapsedSeconds: Math.max(0, totalDurationSeconds - remainingSeconds),
      score: grading.gradableCount > 0 ? grading.correctCount : null,
      gradableCount: grading.gradableCount,
      bandScore: grading.bandScore,
      isScaledPartial: grading.isScaledPartial,
      startedAt,
      submittedAt: new Date().toISOString(),
    };
    submittedRef.current = true;
    try {
      await db.attempts.put(attempt);
      await db.attempts.delete(draftId);
    } catch {
      window.alert('Could not save this attempt (browser storage may be full). Your score is still shown.');
    }
    setShowSubmitConfirm(false);
    onSubmitted(attempt);
  };

  const autoSubmittedRef = useRef(false);
  useEffect(() => {
    if (stage !== 'active' || mode !== 'exam' || remainingSeconds > 0) return;
    if (autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    void handleConfirmSubmit();
  });

  const activeSection = test.sections[activeSectionIndex] ?? test.sections[0];
  const isReading = test.skill === 'reading';

  // ==================== BRIEFING SCREEN ====================
  if (stage === 'briefing') {
    return (
      <div className="flex min-h-screen flex-col bg-[#F3F5F8] text-[#1A2433]">
        <header className="border-b border-[#DBE2EA] bg-white">
          <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 sm:px-6">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#526173] transition hover:text-[#1A2433] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Library
            </button>
            <span className="text-xs font-medium text-[#526173]">
              CD-IELTS Candidate Briefing
            </span>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-3xl flex-1 items-center px-4 py-8 sm:px-6">
          <div className="w-full rounded-xl border border-[#DBE2EA] bg-white p-6 shadow-xs sm:p-8">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold ${
                  isReading
                    ? 'bg-[#EDF4FC] text-[#1A4E8A]'
                    : 'bg-[#EAF6EF] text-[#1C6B43]'
                }`}
              >
                {isReading ? (
                  <BookOpen className="h-3.5 w-3.5" />
                ) : (
                  <Headphones className="h-3.5 w-3.5" />
                )}
                Academic {isReading ? 'Reading' : 'Listening'}
              </span>
              <span className="text-xs text-[#526173]">
                {test.sections.length} {test.sections.length === 1 ? 'part' : 'parts'} ·{' '}
                {totalQuestions} questions · {test.durationMinutes} min
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#1A2433]">
              {test.title}
            </h1>
            {test.description && (
              <p className="mt-1.5 text-sm leading-relaxed text-[#526173]">
                {test.description}
              </p>
            )}

            {/* Mode Selection */}
            <div className="mt-6">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[#526173]">
                1. Choose Test Mode
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode('exam')}
                  className={`rounded-lg border p-4 text-left transition cursor-pointer ${
                    mode === 'exam'
                      ? 'border-[#1A4E8A] bg-[#EDF4FC]/60 ring-1 ring-[#1A4E8A]'
                      : 'border-[#DBE2EA] bg-white hover:border-[#9EB3C9]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-[#1A2433]">
                    <ShieldCheck className="h-4 w-4 text-[#1A4E8A]" />
                    <span className="text-sm">Exam Mode (CD-IELTS)</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#526173]">
                    Strict {test.durationMinutes}-minute countdown, no instant answers
                    {!isReading ? ', audio track plays straight through without seeking' : ''}.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('practice')}
                  className={`rounded-lg border p-4 text-left transition cursor-pointer ${
                    mode === 'practice'
                      ? 'border-[#1C6B43] bg-[#EAF6EF]/70 ring-1 ring-[#1C6B43]'
                      : 'border-[#DBE2EA] bg-white hover:border-[#9EB3C9]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-[#1A2433]">
                    <GraduationCap className="h-4 w-4 text-[#1C6B43]" />
                    <span className="text-sm">Practice Mode</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#526173]">
                    Pause timer anytime, reveal individual answer keys &amp; explanations
                    {!isReading ? ', ±5s audio scrub & split-screen Transcript' : ''}.
                  </p>
                </button>
              </div>
            </div>

            {/* Eye-Comfort Theme Quick Selector */}
            <div className="mt-5">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[#526173]">
                2. Eye-Comfort Display (Adjustable Anytime Inside Exam)
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'light', label: 'Light Paper', bg: '#FCFCFD', fg: '#1C2733', border: '#C9D3DF' },
                    { id: 'sepia', label: 'Soft Sepia', bg: '#F8F4EA', fg: '#2A241B', border: '#D4C7AD' },
                    { id: 'dark', label: 'Slate Dark', bg: '#161D26', fg: '#E6EDF5', border: '#384658' },
                    { id: 'yellow-black', label: 'Yellow / Black', bg: '#000000', fg: '#FFE600', border: '#FFE600' },
                  ] as const
                ).map((opt) => {
                  const active = prefs.theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, theme: opt.id }))}
                      className="rounded-lg border px-3 py-2 text-center text-xs font-medium transition cursor-pointer"
                      style={{
                        backgroundColor: opt.bg,
                        color: opt.fg,
                        borderColor: active ? '#1A4E8A' : opt.border,
                        boxShadow: active ? '0 0 0 2px #1A4E8A' : 'none',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[#EDF1F5] pt-5">
              <span className="inline-flex items-center gap-1.5 text-xs text-[#526173]">
                <Clock className="h-3.5 w-3.5" />
                {isReading
                  ? 'Select any text in the passage or questions to highlight or add a note.'
                  : 'Put on headphones before pressing Begin Test.'}
              </span>
              {draft && (
                <button
                  type="button"
                  onClick={handleResume}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1C6B43] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  Resume ({Math.max(0, Math.ceil((totalDurationSeconds - draft.elapsedSeconds) / 60))} min left)
                </button>
              )}
              <button
                type="button"
                disabled={draft === undefined}
                onClick={handleBeginExam}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1A4E8A] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#133C6D] cursor-pointer"
              >
                <Play className="h-4 w-4" />
                {draft ? (confirmRestart ? 'Click again to erase saved answers' : 'Start over') : `Begin ${isReading ? 'Reading' : 'Listening'} Test`}
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ==================== ACTIVE CD-IELTS EXAM ROOM ====================
  return (
    <div
      className={`exam-theme-${prefs.theme} exam-font-${prefs.fontSize} fixed inset-0 flex flex-col overflow-hidden`}
      style={{
        backgroundColor: 'var(--exam-bg)',
        color: 'var(--exam-text)',
      }}
    >
      <ExamTopBar
        title={test.title}
        skill={test.skill}
        mode={mode}
        remainingSeconds={remainingSeconds}
        timerPaused={timerPaused}
        onTogglePause={mode === 'practice' ? () => setTimerPaused((p) => !p) : undefined}
        theme={prefs.theme}
        onThemeChange={(theme) => setPrefs((p) => ({ ...p, theme }))}
        fontSize={prefs.fontSize}
        onFontSizeChange={(fontSize) => setPrefs((p) => ({ ...p, fontSize }))}
        serifPassage={prefs.serifPassage}
        onSerifPassageChange={(serifPassage) => setPrefs((p) => ({ ...p, serifPassage }))}
        answeredCount={answeredCount}
        totalCount={totalQuestions}
        onExit={onExit}
        onSubmit={() => setShowSubmitConfirm(true)}
      />

      {activeSection && isReading && (
        <ReadingWorkspace
          test={test}
          section={activeSection}
          mode={mode}
          serifPassage={prefs.serifPassage}
          answers={answers}
          flaggedKeys={flaggedKeys}
          activeQuestionKey={activeQuestionKey}
          highlights={highlights}
          mediaUrls={mediaUrls}
          onAnswerChange={handleAnswerChange}
          onToggleFlag={handleToggleFlag}
          onFocusQuestion={setActiveQuestionKey}
          onAddHighlight={handleAddHighlight}
          onUpdateHighlight={handleUpdateHighlight}
          onDeleteHighlight={handleDeleteHighlight}
        />
      )}

      {activeSection && !isReading && (
        <ListeningWorkspace
          test={test}
          section={activeSection}
          mode={mode}
          initialAudio={audioPositionRef.current}
          onAudioProgress={(position) => {
            audioPositionRef.current = position;
          }}
          answers={answers}
          flaggedKeys={flaggedKeys}
          activeQuestionKey={activeQuestionKey}
          highlights={highlights}
          mediaUrls={mediaUrls}
          onAnswerChange={handleAnswerChange}
          onToggleFlag={handleToggleFlag}
          onFocusQuestion={setActiveQuestionKey}
          onAddHighlight={handleAddHighlight}
          onUpdateHighlight={handleUpdateHighlight}
          onDeleteHighlight={handleDeleteHighlight}
        />
      )}

      <ExamBottomNav
        sections={test.sections}
        activeSectionIndex={activeSectionIndex}
        onSelectSection={(idx) => {
          setActiveSectionIndex(idx);
          const firstQ = test.sections[idx]?.questions[0]?.key ?? null;
          setActiveQuestionKey(firstQ);
        }}
        answers={answers}
        flaggedKeys={flaggedKeys}
        activeQuestionKey={activeQuestionKey}
        onJumpToQuestion={handleJumpToQuestion}
      />

      {/* Submit Confirmation Modal */}
      {showSubmitConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Exam Submission"
        >
          <div className="w-full max-w-md rounded-xl border border-[#DBE2EA] bg-white p-6 text-[#1A2433] shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EDF4FC] text-[#1A4E8A]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">Submit {isReading ? 'Reading' : 'Listening'} Test?</h3>
                <p className="mt-1 text-sm text-[#526173]">
                  Answered <strong className="text-[#1A2433]">{answeredCount}</strong> of{' '}
                  <strong className="text-[#1A2433]">{totalQuestions}</strong> questions
                  {flaggedKeys.size > 0
                    ? ` · ${flaggedKeys.size} flagged for review`
                    : ''}
                  .
                </p>
              </div>
            </div>

            {answeredCount < totalQuestions && (
              <p className="mt-3 rounded-lg border border-[#F0C8C4] bg-[#FDF1F0] px-3.5 py-2.5 text-xs text-[#8C2B22]">
                You still have <strong>{totalQuestions - answeredCount}</strong> unanswered
                question(s). You can return to finish or submit now to view your Band score and answer key.
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(false)}
                className="rounded-lg border border-[#C2CDD9] bg-white px-4 py-2 text-sm font-medium text-[#1A2433] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Keep Working
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                className="rounded-lg bg-[#1A4E8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#133C6D] cursor-pointer"
              >
                Submit &amp; Grade
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
