import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileSearch,
  ListChecks,
  MinusCircle,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type {
  CanonicalAnswerValue,
  ExamAttempt,
  ExamTheme,
  OpenIeltsTest,
} from '../../types/exam';
import { getTestMediaBlobs } from '../../core/db';
import { gradeExamAttempt } from '../../core/grading';
import { ReadingWorkspace } from '../exam/ReadingWorkspace';
import { ListeningWorkspace } from '../exam/ListeningWorkspace';

interface ReviewViewProps {
  test: OpenIeltsTest;
  attempt: ExamAttempt;
  onBackToLibrary: () => void;
  onRetake: () => void;
}

function formatVal(val: CanonicalAnswerValue | null | undefined): string {
  if (!val) return '—';
  if (Array.isArray(val)) return val.length > 0 ? val.join(', ') : '—';
  return val.trim() ? val : '—';
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function ReviewView({
  test,
  attempt,
  onBackToLibrary,
  onRetake,
}: ReviewViewProps) {
  const [tab, setTab] = useState<'summary' | 'workspace'>('summary');
  const [activeSectionIndex, setActiveSectionIndex] = useState(0);
  const [theme, setTheme] = useState<ExamTheme>('light');
  const [mediaUrls, setMediaUrls] = useState<Map<string, string>>(new Map());

  const grading = useMemo(
    () => gradeExamAttempt(test, attempt.answers),
    [test, attempt.answers],
  );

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

  const noop = () => undefined;
  const activeSection = test.sections[activeSectionIndex] ?? test.sections[0];
  const flaggedSet = useMemo(() => new Set(attempt.flaggedKeys), [attempt.flaggedKeys]);
  const wrongCount = Math.max(
    0,
    grading.gradableCount - grading.correctCount - grading.unansweredCount,
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#F3F5F8] text-[#1A2433]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#DBE2EA] bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onBackToLibrary}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DBE2EA] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#1A2433] transition hover:bg-[#EDF1F5] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Library
            </button>
            <h1 className="truncate text-sm font-semibold text-[#1A2433] sm:text-[15px]">
              {test.title}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-[#F3F5F8] p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setTab('summary')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition cursor-pointer ${
                  tab === 'summary'
                    ? 'bg-white text-[#1A2433] shadow-xs'
                    : 'text-[#526173] hover:text-[#1A2433]'
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" />
                Score &amp; Key
              </button>
              <button
                type="button"
                onClick={() => setTab('workspace')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition cursor-pointer ${
                  tab === 'workspace'
                    ? 'bg-white text-[#1A2433] shadow-xs'
                    : 'text-[#526173] hover:text-[#1A2433]'
                }`}
              >
                <FileSearch className="h-3.5 w-3.5" />
                {test.skill === 'reading' ? 'Passage & Notes' : 'Audio & Transcript'}
              </button>
            </div>

            <button
              type="button"
              onClick={onRetake}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A4E8A] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#133C6D] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retake
            </button>
          </div>
        </div>
      </header>

      {/* TAB 1: SCORE & ANSWER COMPARISON */}
      {tab === 'summary' && (
        <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
          {/* Result Summary Strip */}
          <section className="rounded-xl border border-[#DBE2EA] bg-white p-6">
            <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#526173]">
                  Academic {test.skill === 'reading' ? 'Reading' : 'Listening'} ·{' '}
                  {attempt.mode === 'exam' ? 'Exam Mode' : 'Practice Mode'}
                </p>
                <div className="mt-2 flex flex-wrap items-baseline gap-3">
                  {grading.bandScore !== null ? (
                    <>
                      <span className="tabular-nums text-4xl font-bold tracking-tight text-[#1A4E8A]">
                        Band {grading.bandScore.toFixed(1)}
                      </span>
                      <span className="tabular-nums text-base font-medium text-[#526173]">
                        {grading.correctCount} / {grading.gradableCount} correct
                      </span>
                    </>
                  ) : (
                    <span className="text-2xl font-semibold text-[#1A2433]">
                      Submitted (No answer key bundled)
                    </span>
                  )}
                </div>
                {grading.isScaledPartial && grading.bandScore !== null && (
                  <p className="mt-1.5 text-xs text-[#526173]">
                    Proportional Band estimate scaled from {grading.gradableCount} questions to a 40-question IELTS scale.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:min-w-72">
                <div className="rounded-lg border border-[#BFE2CE] bg-[#EAF6EF] px-3 py-2.5 text-center">
                  <p className="tabular-nums text-lg font-bold text-[#1C6B43]">
                    {grading.correctCount}
                  </p>
                  <p className="text-[11px] font-medium text-[#1C6B43]">Correct</p>
                </div>
                <div className="rounded-lg border border-[#F0C8C4] bg-[#FDF1F0] px-3 py-2.5 text-center">
                  <p className="tabular-nums text-lg font-bold text-[#B9382C]">
                    {wrongCount}
                  </p>
                  <p className="text-[11px] font-medium text-[#B9382C]">Incorrect</p>
                </div>
                <div className="rounded-lg border border-[#DBE2EA] bg-[#F8FAFC] px-3 py-2.5 text-center">
                  <p className="inline-flex items-center justify-center gap-1 tabular-nums text-sm font-semibold text-[#1A2433]">
                    <Clock className="h-3.5 w-3.5 text-[#526173]" />
                    {formatDuration(attempt.elapsedSeconds)}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#526173]">Time Used</p>
                </div>
              </div>
            </div>
          </section>

          {/* Answer Comparison Table */}
          <section className="overflow-hidden rounded-xl border border-[#DBE2EA] bg-white">
            <div className="flex items-center justify-between border-b border-[#EDF1F5] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#1A2433]">
                Answer Key Comparison
              </h2>
              <span className="text-xs text-[#526173]">
                {attempt.highlights.length} highlight{attempt.highlights.length === 1 ? '' : 's'} saved
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#EDF1F5] bg-[#F8FAFC] text-xs font-semibold text-[#526173]">
                  <tr>
                    <th className="w-16 px-4 py-2.5">Q#</th>
                    <th className="w-20 px-4 py-2.5">Part</th>
                    <th className="px-4 py-2.5">Your Answer</th>
                    <th className="px-4 py-2.5">Official Key</th>
                    <th className="w-28 px-4 py-2.5">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1F5]">
                  {grading.results.map((r) => (
                    <tr key={r.key} className="align-top hover:bg-[#FAFBFD]">
                      <td className="px-4 py-3 tabular-nums font-semibold text-[#1A2433]">
                        {r.displayNumber}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-xs text-[#526173]">
                        Part {r.sectionNumber}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#1A2433]">
                        {formatVal(r.userAnswer)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-[#1C6B43]">
                          {formatVal(r.correctAnswer)}
                        </span>
                        {r.explanation && (
                          <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#526173]">
                            {r.explanation}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {r.isCorrect === true && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#EAF6EF] px-2 py-0.5 text-xs font-medium text-[#1C6B43]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                          </span>
                        )}
                        {r.isCorrect === false && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#FDF1F0] px-2 py-0.5 text-xs font-medium text-[#B9382C]">
                            <XCircle className="h-3.5 w-3.5" /> Wrong
                          </span>
                        )}
                        {r.isCorrect === null && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#F3F5F8] px-2 py-0.5 text-xs font-medium text-[#526173]">
                            <MinusCircle className="h-3.5 w-3.5" /> Unkeyed
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      )}

      {/* TAB 2: FULL WORKSPACE REVIEW (PASSAGE / TRANSCRIPT / HIGHLIGHTS) */}
      {tab === 'workspace' && activeSection && (
        <div
          className={`exam-theme-${theme} exam-font-standard flex flex-1 flex-col overflow-hidden`}
          style={{ height: 'calc(100vh - 57px)' }}
        >
          {/* Part Tabs + Theme Strip */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 sm:px-6"
            style={{
              backgroundColor: 'var(--exam-topbar-bg)',
              borderColor: 'var(--exam-topbar-border)',
            }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {test.sections.map((sec, idx) => (
                <button
                  key={sec.sectionNumber}
                  type="button"
                  onClick={() => setActiveSectionIndex(idx)}
                  className="rounded-md border px-3 py-1 text-xs font-medium transition cursor-pointer"
                  style={{
                    borderColor:
                      idx === activeSectionIndex ? 'var(--exam-accent)' : 'var(--exam-border)',
                    backgroundColor:
                      idx === activeSectionIndex
                        ? 'var(--exam-accent)'
                        : 'var(--exam-surface-muted)',
                    color:
                      idx === activeSectionIndex
                        ? 'var(--exam-accent-fg)'
                        : 'var(--exam-text)',
                  }}
                >
                  Part {sec.sectionNumber}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'light', label: 'Light' },
                  { id: 'sepia', label: 'Sepia' },
                  { id: 'dark', label: 'Dark' },
                  { id: 'yellow-black', label: 'HC' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className="rounded border px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                  style={{
                    borderColor: theme === t.id ? 'var(--exam-accent)' : 'var(--exam-border)',
                    backgroundColor:
                      theme === t.id ? 'var(--exam-accent-soft)' : 'transparent',
                    color: theme === t.id ? 'var(--exam-accent)' : 'var(--exam-text-muted)',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {test.skill === 'reading' ? (
            <ReadingWorkspace
              test={test}
              section={activeSection}
              mode="practice"
              readOnly
              answers={attempt.answers}
              flaggedKeys={flaggedSet}
              activeQuestionKey={null}
              highlights={attempt.highlights}
              mediaUrls={mediaUrls}
              onAnswerChange={noop}
              onToggleFlag={noop}
              onFocusQuestion={noop}
              onAddHighlight={noop}
              onUpdateHighlight={noop}
              onDeleteHighlight={noop}
            />
          ) : (
            <ListeningWorkspace
              test={test}
              section={activeSection}
              mode="practice"
              readOnly
              answers={attempt.answers}
              flaggedKeys={flaggedSet}
              activeQuestionKey={null}
              highlights={attempt.highlights}
              mediaUrls={mediaUrls}
              onAnswerChange={noop}
              onToggleFlag={noop}
              onFocusQuestion={noop}
              onAddHighlight={noop}
              onUpdateHighlight={noop}
              onDeleteHighlight={noop}
            />
          )}
        </div>
      )}
    </div>
  );
}
