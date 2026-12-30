import { useState } from 'react';
import {
  Bookmark,
  Check,
  CheckCircle2,
  Eye,
  XCircle,
} from 'lucide-react';
import type {
  CanonicalAnswerValue,
  ExamMode,
  ExamQuestion,
} from '../../types/exam';
import { isAnswerCorrect } from '../../core/grading';

interface QuestionRendererProps {
  question: ExamQuestion;
  /** Highlightable prompt; null when the text is shown elsewhere (notes, shared summary). */
  prompt: React.ReactNode;
  hasInlineInput: boolean;
  value: CanonicalAnswerValue | undefined;
  expectedAnswer?: CanonicalAnswerValue;
  mode: ExamMode;
  readOnly?: boolean;
  isFlagged: boolean;
  isActive: boolean;
  onChange: (val: CanonicalAnswerValue) => void;
  onToggleFlag: () => void;
  onFocusQuestion: () => void;
}

const TFNG_OPTIONS = ['TRUE', 'FALSE', 'NOT GIVEN'];
const YNNG_OPTIONS = ['YES', 'NO', 'NOT GIVEN'];

const LETTER_PREFIX_RE = /^([A-Z]|[ivxIVX]+)[.)]\s+/;

export function extractOptionValue(option: string, index: number, all: string[]): string {
  const m = option.trim().match(LETTER_PREFIX_RE);
  if (m) return m[1];
  // One option lost its "B." prefix in the source: infer the letter from its position
  const lettered = all.filter((o) => /^[A-Z][.)]\s+/.test(o.trim())).length;
  return lettered * 2 > all.length ? String.fromCharCode(65 + index) : option.trim();
}

function formatExpectedAnswer(
  expected: CanonicalAnswerValue | undefined,
  isMultiSelect: boolean,
): string {
  if (!expected) return 'Not provided';
  return Array.isArray(expected) ? expected.join(isMultiSelect ? ', ' : ' / ') : expected;
}

function isValueFilled(val: CanonicalAnswerValue | undefined): boolean {
  if (!val) return false;
  if (Array.isArray(val)) return val.length > 0;
  return val.trim().length > 0;
}

export function QuestionRenderer({
  question,
  prompt,
  hasInlineInput,
  value,
  expectedAnswer,
  mode,
  readOnly = false,
  isFlagged,
  isActive,
  onChange,
  onToggleFlag,
  onFocusQuestion,
}: QuestionRendererProps) {
  const [revealed, setRevealed] = useState(false);

  const strValue = typeof value === 'string' ? value : '';
  const arrValue = Array.isArray(value) ? value : [];
  const answered = isValueFilled(value);

  const canRevealKey = (mode === 'practice' || readOnly) && expectedAnswer !== undefined;
  const showFeedback = readOnly || revealed;
  const checkCorrect =
    showFeedback && expectedAnswer !== undefined
      ? isAnswerCorrect(value, expectedAnswer, question.kind === 'mcq_multi')
      : null;

  const toggleMultiOption = (optVal: string) => {
    if (readOnly) return;
    onFocusQuestion();
    const limit = question.maxSelections ?? 2;
    if (arrValue.includes(optVal)) {
      onChange(arrValue.filter((v) => v !== optVal));
    } else if (arrValue.length < limit) {
      onChange([...arrValue, optVal]);
    } else {
      onChange([...arrValue.slice(1), optVal]);
    }
  };

  const renderSegmentedRadio = (choices: string[]) => (
    <div className="mt-2.5 flex flex-wrap gap-2" role="radiogroup" aria-label={`Question ${question.displayNumber}`}>
      {choices.map((opt) => {
        const selected = strValue.toUpperCase() === opt;
        return (
          <button
            key={opt}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={readOnly}
            onClick={() => {
              onFocusQuestion();
              onChange(opt);
            }}
            className="inline-flex items-center gap-2 rounded-md border px-3.5 py-1.5 text-xs font-semibold tracking-wide transition cursor-pointer disabled:cursor-default"
            style={{
              borderColor: selected ? 'var(--exam-accent)' : 'var(--exam-border)',
              backgroundColor: selected ? 'var(--exam-accent)' : 'var(--exam-input-bg)',
              color: selected ? 'var(--exam-accent-fg)' : 'var(--exam-text)',
            }}
          >
            <span
              className="flex h-3.5 w-3.5 items-center justify-center rounded-full border"
              style={{
                borderColor: selected ? 'var(--exam-accent-fg)' : 'var(--exam-input-border)',
              }}
            >
              {selected && (
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--exam-accent-fg)' }}
                />
              )}
            </span>
            {opt}
          </button>
        );
      })}
    </div>
  );

  // Option rows must stay `relative`: the hidden radio / checkbox is absolutely positioned, and
  // without an anchor in its own row, focusing it scrolls the whole exam off the screen.
  const renderSingleChoiceRows = () => {
    const opts = question.options.length > 0 ? question.options : [];
    if (opts.length === 0) {
      return renderStandaloneTextInput();
    }

    // Compact horizontal tiles for short letter / Roman-numeral matching options (e.g. A-H, i-ix)
    const isCompactMatching =
      question.kind === 'matching' &&
      opts.length <= 12 &&
      opts.every((opt) => opt.trim().length <= 14);

    if (isCompactMatching) {
      return (
        <div
          className="mt-2.5 flex flex-wrap gap-1.5"
          role="radiogroup"
          aria-label={`Question ${question.displayNumber}`}
        >
          {opts.map((opt, idx) => {
            const optVal = extractOptionValue(opt, idx, opts);
            const selected =
              strValue.toLowerCase() === optVal.toLowerCase() ||
              strValue.toLowerCase() === opt.toLowerCase();
            return (
              <button
                key={`${opt}-${idx}`}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={readOnly}
                onClick={() => {
                  onFocusQuestion();
                  onChange(optVal);
                }}
                className="min-w-10 rounded-md border px-3 py-1.5 text-center text-xs font-semibold transition cursor-pointer disabled:cursor-default"
                style={{
                  borderColor: selected ? 'var(--exam-accent)' : 'var(--exam-border)',
                  backgroundColor: selected ? 'var(--exam-accent)' : 'var(--exam-input-bg)',
                  color: selected ? 'var(--exam-accent-fg)' : 'var(--exam-text)',
                }}
              >
                {opt}
              </button>
            );
          })}
        </div>
      );
    }

    return (
      <div className="mt-2.5 space-y-1.5" role="radiogroup" aria-label={`Question ${question.displayNumber}`}>
        {opts.map((opt, idx) => {
          const optVal = extractOptionValue(opt, idx, opts);
          const selected =
            strValue.toLowerCase() === optVal.toLowerCase() ||
            strValue.toLowerCase() === opt.toLowerCase();
          return (
            <label
              key={`${opt}-${idx}`}
              onClick={onFocusQuestion}
              className="relative flex items-start gap-3 rounded-lg border px-3.5 py-2.5 transition cursor-pointer has-focus-visible:outline-2"
              style={{
                fontSize: 'var(--exam-ui-size)',
                borderColor: selected ? 'var(--exam-accent)' : 'var(--exam-border)',
                backgroundColor: selected
                  ? 'var(--exam-accent-soft)'
                  : 'transparent',
                color: 'var(--exam-text)',
              }}
            >
              <input
                type="radio"
                name={`q-${question.key}`}
                disabled={readOnly}
                checked={selected}
                onChange={() => onChange(optVal)}
                className="sr-only"
              />
              <span
                className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition"
                style={{
                  borderColor: selected ? 'var(--exam-accent)' : 'var(--exam-input-border)',
                  backgroundColor: selected ? 'var(--exam-accent)' : 'var(--exam-input-bg)',
                }}
              >
                {selected && (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: 'var(--exam-accent-fg)' }}
                  />
                )}
              </span>
              <span className="leading-relaxed">{opt}</span>
            </label>
          );
        })}
      </div>
    );
  };

  const renderMultiChoiceRows = () => (
    <div className="mt-2.5 space-y-1.5">
      <p className="text-xs font-medium" style={{ color: 'var(--exam-text-muted)' }}>
        Select {question.maxSelections ?? 2} answers ({arrValue.length}/
        {question.maxSelections ?? 2} selected)
      </p>
      {question.options.map((opt, idx) => {
        const optVal = extractOptionValue(opt, idx, question.options);
        const checked = arrValue.includes(optVal);
        return (
          <label
            key={`${opt}-${idx}`}
            className="relative flex items-start gap-3 rounded-lg border px-3.5 py-2.5 transition cursor-pointer has-focus-visible:outline-2"
            style={{
              fontSize: 'var(--exam-ui-size)',
              borderColor: checked ? 'var(--exam-accent)' : 'var(--exam-border)',
              backgroundColor: checked ? 'var(--exam-accent-soft)' : 'transparent',
              color: 'var(--exam-text)',
            }}
          >
            <input
              type="checkbox"
              checked={checked}
              disabled={readOnly}
              onChange={() => toggleMultiOption(optVal)}
              className="sr-only"
            />
            <span
              className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition"
              style={{
                borderColor: checked ? 'var(--exam-accent)' : 'var(--exam-input-border)',
                backgroundColor: checked ? 'var(--exam-accent)' : 'var(--exam-input-bg)',
                color: 'var(--exam-accent-fg)',
              }}
            >
              {checked && <Check className="h-3 w-3 stroke-[3]" />}
            </span>
            <span className="leading-relaxed">{opt}</span>
          </label>
        );
      })}
    </div>
  );

  const renderStandaloneTextInput = () => (
    <div className="mt-2.5">
      <input
        type="text"
        value={strValue}
        disabled={readOnly}
        onFocus={onFocusQuestion}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Type your answer..."
        aria-label={`Answer for Question ${question.displayNumber}`}
        autoComplete="off"
        spellCheck={false}
        className="w-full max-w-sm rounded-md border px-3 py-2 font-medium transition focus:outline-none"
        style={{
          fontSize: 'var(--exam-ui-size)',
          backgroundColor: 'var(--exam-input-bg)',
          color: 'var(--exam-text)',
          borderColor: isActive ? 'var(--exam-accent)' : 'var(--exam-input-border)',
          boxShadow: isActive ? '0 0 0 1px var(--exam-accent)' : 'none',
        }}
      />
    </div>
  );

  return (
    <div
      id={`question-item-${question.key}`}
      onClick={onFocusQuestion}
      className="border-b py-5 transition-colors last:border-b-0"
      style={{
        borderColor: 'var(--exam-border)',
      }}
    >
      <div className="flex items-start gap-3.5">
        {/* Authentic Square Question Number Badge */}
        <div
          className="mt-0.5 flex h-7 min-w-7 shrink-0 items-center justify-center rounded border px-1.5 tabular-nums text-xs font-bold transition"
          style={{
            backgroundColor: answered
              ? 'var(--exam-accent)'
              : isActive
                ? 'var(--exam-accent-soft)'
                : 'var(--exam-surface-muted)',
            color: answered
              ? 'var(--exam-accent-fg)'
              : isActive
                ? 'var(--exam-accent)'
                : 'var(--exam-text)',
            borderColor:
              answered || isActive ? 'var(--exam-accent)' : 'var(--exam-border)',
          }}
        >
          {question.displayNumber}
        </div>

        {/* Question Body */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              {prompt ?? (
                <p className="text-xs leading-7" style={{ color: 'var(--exam-text-muted)' }}>
                  {hasInlineInput ? 'Answer in the text above' : ''}
                </p>
              )}
            </div>

            {/* Quiet Flag + Practice Key Actions */}
            <div className="flex shrink-0 items-center gap-1">
              {canRevealKey && !readOnly && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRevealed((r) => !r);
                  }}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition hover:opacity-80 cursor-pointer"
                  style={{
                    color: revealed ? 'var(--exam-accent)' : 'var(--exam-text-muted)',
                    backgroundColor: revealed ? 'var(--exam-accent-soft)' : 'transparent',
                  }}
                  title="Reveal answer key"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{revealed ? 'Hide' : 'Key'}</span>
                </button>
              )}

              {!readOnly && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFlag();
                  }}
                  className="rounded p-1.5 transition hover:opacity-80 cursor-pointer"
                  style={{
                    color: isFlagged ? 'var(--exam-flag)' : 'var(--exam-text-muted)',
                    backgroundColor: isFlagged ? 'var(--exam-flag-soft)' : 'transparent',
                  }}
                  title={isFlagged ? 'Remove review flag' : 'Flag question for review'}
                  aria-label={isFlagged ? 'Remove review flag' : 'Flag question for review'}
                >
                  <Bookmark
                    className="h-4 w-4"
                    fill={isFlagged ? 'currentColor' : 'none'}
                  />
                </button>
              )}
            </div>
          </div>

          {/* Interactive Controls (when not already rendered inline) */}
          {!hasInlineInput && (
            <>
              {question.kind === 'tfng' && renderSegmentedRadio(TFNG_OPTIONS)}
              {question.kind === 'ynng' && renderSegmentedRadio(YNNG_OPTIONS)}
              {(question.kind === 'mcq_single' || question.kind === 'matching') &&
                renderSingleChoiceRows()}
              {question.kind === 'mcq_multi' && renderMultiChoiceRows()}
              {question.kind === 'fill_blank' && renderStandaloneTextInput()}
            </>
          )}

          {/* Practice / Review Answer Feedback Strip */}
          {showFeedback && expectedAnswer !== undefined && (
            <div
              className="mt-3 rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed"
              style={{
                borderColor: checkCorrect ? 'var(--exam-correct)' : 'var(--exam-flag)',
                backgroundColor: checkCorrect
                  ? 'var(--exam-correct-soft)'
                  : 'var(--exam-flag-soft)',
                color: 'var(--exam-text)',
              }}
            >
              <div className="flex flex-wrap items-center gap-2 font-semibold">
                {checkCorrect ? (
                  <span
                    className="inline-flex items-center gap-1"
                    style={{ color: 'var(--exam-correct)' }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                  </span>
                ) : (
                  <span
                    className="inline-flex items-center gap-1"
                    style={{ color: 'var(--exam-flag)' }}
                  >
                    <XCircle className="h-3.5 w-3.5" /> Official Key:{' '}
                    {formatExpectedAnswer(expectedAnswer, question.kind === 'mcq_multi')}
                  </span>
                )}
              </div>
              {question.explanation && (
                <p className="mt-1 max-h-64 overflow-y-auto whitespace-pre-line" style={{ color: 'var(--exam-text-muted)' }}>
                  {question.explanation}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
