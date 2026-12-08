import type { CanonicalAnswerValue, ExamMode, ExamQuestion } from '../../types/exam';
import { placePromptGaps } from '../../core/gaps';
import { HighlightablePane, type HighlightHandlers } from './HighlightablePane';
import { QuestionRenderer } from './QuestionRenderer';

interface QuestionListProps {
  questions: ExamQuestion[];
  /** Keys whose answer box already sits inside the notes / table above the list. */
  inlineKeys?: string[];
  answerKey: Record<string, CanonicalAnswerValue>;
  answers: Record<string, CanonicalAnswerValue>;
  mode: ExamMode;
  readOnly: boolean;
  flaggedKeys: Set<string>;
  activeQuestionKey: string | null;
  highlights: HighlightHandlers;
  onAnswerChange: (key: string, val: CanonicalAnswerValue) => void;
  onToggleFlag: (key: string) => void;
  onFocusQuestion: (key: string) => void;
}

/** Consecutive questions that share one prompt (summary completion) are shown as one block. */
function groupBySharedPrompt(questions: ExamQuestion[]): ExamQuestion[][] {
  const groups: ExamQuestion[][] = [];
  for (const q of questions) {
    const last = groups[groups.length - 1];
    if (last && q.prompt && last[0].prompt === q.prompt) last.push(q);
    else groups.push([q]);
  }
  return groups;
}

export function QuestionList({
  questions,
  inlineKeys = [],
  answerKey,
  answers,
  mode,
  readOnly,
  flaggedKeys,
  activeQuestionKey,
  highlights,
  onAnswerChange,
  onToggleFlag,
  onFocusQuestion,
}: QuestionListProps) {
  const gapProps = (keys: string[]) => ({
    keys,
    questions,
    answers,
    disabled: readOnly,
    onChange: onAnswerChange,
    onFocus: onFocusQuestion,
  });

  return (
    <div>
      {groupBySharedPrompt(questions).map((group) => {
        const shared = group.length > 1;
        const isFill = group.every((q) => q.kind === 'fill_blank');
        const prompt = group[0].prompt;
        const placed = isFill ? placePromptGaps(prompt, group) : null;
        const sharedPlaced = shared ? (placed ?? placePromptGaps(prompt, [])) : null;

        return (
          <div key={group[0].key}>
            {sharedPlaced && (
              <HighlightablePane
                {...highlights}
                paneId={`q-prompt-${group[0].key}`}
                html={sharedPlaced.html}
                gaps={gapProps(sharedPlaced.keys)}
                baseClass="exam-question-text"
                className="pt-5"
              />
            )}
            {group.map((q) => {
              const inNotes = inlineKeys.includes(q.key);
              const inShared = sharedPlaced?.keys.includes(q.key) ?? false;
              const own = !shared && !inNotes ? placePromptGaps(q.prompt, [q]) : null;
              const inOwnPrompt = q.kind === 'fill_blank' && (own?.keys.length ?? 0) > 0;
              return (
                <QuestionRenderer
                  key={q.key}
                  question={q}
                  prompt={
                    own ? (
                      <HighlightablePane
                        {...highlights}
                        paneId={`q-prompt-${q.key}`}
                        html={own.html}
                        gaps={q.kind === 'fill_blank' ? gapProps(own.keys) : undefined}
                        baseClass="exam-question-text"
                      />
                    ) : null
                  }
                  hasInlineInput={inNotes || inShared || inOwnPrompt}
                  value={answers[q.key]}
                  expectedAnswer={answerKey[q.key]}
                  mode={mode}
                  readOnly={readOnly}
                  isFlagged={flaggedKeys.has(q.key)}
                  isActive={activeQuestionKey === q.key}
                  onChange={(val) => onAnswerChange(q.key, val)}
                  onToggleFlag={() => onToggleFlag(q.key)}
                  onFocusQuestion={() => onFocusQuestion(q.key)}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
