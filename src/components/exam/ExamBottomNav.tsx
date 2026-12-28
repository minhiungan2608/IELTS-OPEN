import { ChevronLeft, ChevronRight } from 'lucide-react';
import { countAnswered, countQuestions } from '../../core/grading';
import type { CanonicalAnswerValue, ExamSection } from '../../types/exam';

interface ExamBottomNavProps {
  sections: ExamSection[];
  activeSectionIndex: number;
  onSelectSection: (idx: number) => void;
  answers: Record<string, CanonicalAnswerValue>;
  flaggedKeys: Set<string>;
  activeQuestionKey: string | null;
  onJumpToQuestion: (sectionIndex: number, questionKey: string) => void;
}

function isAnswered(val: CanonicalAnswerValue | undefined): boolean {
  if (!val) return false;
  if (Array.isArray(val)) return val.length > 0;
  return val.trim().length > 0;
}

export function ExamBottomNav({
  sections,
  activeSectionIndex,
  onSelectSection,
  answers,
  flaggedKeys,
  activeQuestionKey,
  onJumpToQuestion,
}: ExamBottomNavProps) {
  const flatQuestions: Array<{ sectionIndex: number; key: string }> = [];
  sections.forEach((sec, sIdx) => {
    sec.questions.forEach((q) => {
      flatQuestions.push({ sectionIndex: sIdx, key: q.key });
    });
  });

  const currentFlatIndex = activeQuestionKey
    ? flatQuestions.findIndex((item) => item.key === activeQuestionKey)
    : -1;

  const canGoPrev = currentFlatIndex > 0;
  const canGoNext =
    flatQuestions.length > 0 &&
    (currentFlatIndex === -1 ? flatQuestions.length > 1 : currentFlatIndex < flatQuestions.length - 1);

  const handleStep = (delta: -1 | 1) => {
    if (flatQuestions.length === 0) return;
    const base = currentFlatIndex === -1 ? 0 : currentFlatIndex;
    const nextIdx = Math.max(0, Math.min(flatQuestions.length - 1, base + delta));
    const target = flatQuestions[nextIdx];
    if (target) {
      onJumpToQuestion(target.sectionIndex, target.key);
    }
  };

  return (
    <footer
      className="z-20 shrink-0 border-t px-3 py-2 sm:px-5"
      style={{
        backgroundColor: 'var(--exam-topbar-bg)',
        borderColor: 'var(--exam-topbar-border)',
        color: 'var(--exam-text)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Part Tabs + Active Part Question Tiles (Inspera CD-IELTS Style) */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {sections.map((section, sIdx) => {
            const isActivePart = sIdx === activeSectionIndex;
            const partTotal = countQuestions(section.questions);
            const partAnswered = countAnswered(section.questions, answers);

            return (
              <div key={section.sectionNumber} className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectSection(sIdx)}
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition cursor-pointer"
                  style={{
                    borderColor: isActivePart ? 'var(--exam-accent)' : 'var(--exam-border)',
                    backgroundColor: isActivePart
                      ? 'var(--exam-accent-soft)'
                      : 'var(--exam-surface-muted)',
                    color: isActivePart ? 'var(--exam-accent)' : 'var(--exam-text-muted)',
                  }}
                >
                  <span>Part {section.sectionNumber}</span>
                  <span className="tabular-nums text-[11px] font-medium opacity-80">
                    {partAnswered}/{partTotal}
                  </span>
                </button>

                {isActivePart && section.questions.length > 0 && (
                  <div
                    className="flex flex-wrap items-center gap-1 pr-1.5"
                    role="navigation"
                    aria-label={`Part ${section.sectionNumber} questions`}
                  >
                    {section.questions.map((q) => {
                      const answered = isAnswered(answers[q.key]);
                      const flagged = flaggedKeys.has(q.key);
                      const isCurrent = activeQuestionKey === q.key;

                      return (
                        <button
                          key={q.key}
                          type="button"
                          onClick={() => onJumpToQuestion(sIdx, q.key)}
                          title={`Question ${q.displayNumber}${answered ? ' (Answered)' : ''}${flagged ? ' (Flagged)' : ''}`}
                          className="relative flex h-7 min-w-7 items-center justify-center rounded border px-1 tabular-nums text-xs font-semibold transition cursor-pointer"
                          style={{
                            backgroundColor: answered
                              ? 'var(--exam-accent)'
                              : 'var(--exam-surface)',
                            color: answered ? 'var(--exam-accent-fg)' : 'var(--exam-text)',
                            borderColor: isCurrent
                              ? 'var(--exam-accent)'
                              : answered
                                ? 'var(--exam-accent)'
                                : 'var(--exam-border)',
                            boxShadow: isCurrent
                              ? 'inset 0 -2px 0 0 var(--exam-accent), 0 0 0 1px var(--exam-accent)'
                              : 'none',
                          }}
                        >
                          {q.displayNumber}
                          {flagged && (
                            <span
                              className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full"
                              style={{ backgroundColor: 'var(--exam-flag)' }}
                              aria-label="Flagged"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Authentic Prev / Next Question Stepper */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={!canGoPrev}
            onClick={() => handleStep(-1)}
            className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition hover:opacity-85 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            style={{
              borderColor: 'var(--exam-border)',
              backgroundColor: 'var(--exam-surface)',
              color: 'var(--exam-text)',
            }}
            aria-label="Previous question"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Prev</span>
          </button>

          <button
            type="button"
            disabled={!canGoNext}
            onClick={() => handleStep(1)}
            className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition hover:opacity-85 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            style={{
              borderColor: 'var(--exam-border)',
              backgroundColor: 'var(--exam-surface)',
              color: 'var(--exam-text)',
            }}
            aria-label="Next question"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </footer>
  );
}
