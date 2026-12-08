import { useMemo } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { GripVertical, Highlighter } from 'lucide-react';
import type {
  CanonicalAnswerValue,
  ExamMode,
  ExamSection,
  OpenIeltsTest,
  TextHighlight,
} from '../../types/exam';
import { rewriteHtmlMediaSources } from '../../core/sanitizer';
import { escapeHtml, prepareExamHtml } from '../../core/gaps';
import { HighlightablePane } from './HighlightablePane';
import { QuestionList } from './QuestionList';

interface ReadingWorkspaceProps {
  test: OpenIeltsTest;
  section: ExamSection;
  mode: ExamMode;
  readOnly?: boolean;
  serifPassage?: boolean;
  answers: Record<string, CanonicalAnswerValue>;
  flaggedKeys: Set<string>;
  activeQuestionKey: string | null;
  highlights: TextHighlight[];
  mediaUrls: Map<string, string>;
  onAnswerChange: (key: string, val: CanonicalAnswerValue) => void;
  onToggleFlag: (key: string) => void;
  onFocusQuestion: (key: string) => void;
  onAddHighlight: (hl: Omit<TextHighlight, 'id' | 'createdAt'>) => void;
  onUpdateHighlight: (id: string, patch: Partial<Pick<TextHighlight, 'color' | 'note'>>) => void;
  onDeleteHighlight: (id: string) => void;
}

export function ReadingWorkspace({
  test,
  section,
  mode,
  readOnly = false,
  serifPassage = false,
  answers,
  flaggedKeys,
  activeQuestionKey,
  highlights,
  mediaUrls,
  onAnswerChange,
  onToggleFlag,
  onFocusQuestion,
  onAddHighlight,
  onUpdateHighlight,
  onDeleteHighlight,
}: ReadingWorkspaceProps) {
  const notes = useMemo(() => {
    const prepared = prepareExamHtml(section.passageHtml, section.questions);
    return {
      keys: prepared.keys,
      html: rewriteHtmlMediaSources(prepared.html, (src) => {
        const norm = src.replace(/\\/g, '/').replace(/^\.\//, '');
        return mediaUrls.get(norm) ?? mediaUrls.get(norm.split('/').pop() ?? '') ?? null;
      }),
    };
  }, [section.passageHtml, section.questions, mediaUrls]);

  const qRangeLabel =
    section.questions.length > 0
      ? `Questions ${section.questions[0].displayNumber}–${
          section.questions[section.questions.length - 1].displayNumber
        }`
      : '';

  const highlightProps = {
    highlights,
    readOnly,
    onAddHighlight,
    onUpdateHighlight,
    onDeleteHighlight,
  };

  const sectionImageUrls = useMemo(() => {
    const urls: string[] = [];
    for (const rel of section.imagePaths) {
      const clean = rel.replace(/^\.\//, '');
      const found =
        mediaUrls.get(clean) ??
        mediaUrls.get(clean.split('/').pop() ?? '') ??
        (rel.startsWith('data:') ? rel : undefined);
      if (found && !notes.html.includes(found)) urls.push(found);
    }
    return urls;
  }, [section.imagePaths, mediaUrls, notes.html]);

  return (
    <div className="min-h-0 flex-1 overflow-hidden">
      <PanelGroup direction="horizontal" className="h-full min-h-0">
        {/* Left Pane: Calm Academic Reading Passage */}
        <Panel defaultSize={52} minSize={30} className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
          <div
            className="flex items-center justify-between gap-3 border-b px-5 py-2.5"
            style={{
              backgroundColor: 'var(--exam-surface-muted)',
              borderColor: 'var(--exam-border)',
            }}
          >
            <div className="min-w-0">
              <span className="text-xs font-semibold" style={{ color: 'var(--exam-text)' }}>
                {section.title || `Part ${section.sectionNumber}`}
              </span>
              {qRangeLabel && (
                <span
                  className="ml-2 tabular-nums text-xs"
                  style={{ color: 'var(--exam-text-muted)' }}
                >
                  · {qRangeLabel}
                </span>
              )}
            </div>
            {!readOnly && (
              <span
                className="hidden shrink-0 items-center gap-1 text-[11px] sm:inline-flex"
                style={{ color: 'var(--exam-text-muted)' }}
              >
                <Highlighter className="h-3 w-3" />
                Select text to highlight
              </span>
            )}
          </div>

          <div
            key={`passage-${section.sectionNumber}`}
            className="exam-scroll flex-1 overflow-y-auto px-6 py-7 sm:px-10"
            style={{ backgroundColor: 'var(--exam-surface)' }}
          >
            <article className="mx-auto max-w-[68ch]">
              {notes.html ? (
                <HighlightablePane
                  key={`reading-passage-${section.sectionNumber}`}
                  paneId={`reading-passage-${section.sectionNumber}`}
                  html={notes.html}
                  gaps={{
                    keys: notes.keys,
                    questions: section.questions,
                    answers,
                    disabled: readOnly,
                    onChange: onAnswerChange,
                    onFocus: onFocusQuestion,
                  }}
                  highlights={highlights}
                  readOnly={readOnly}
                  serif={serifPassage}
                  onAddHighlight={onAddHighlight}
                  onUpdateHighlight={onUpdateHighlight}
                  onDeleteHighlight={onDeleteHighlight}
                />
              ) : (
                <p className="text-sm" style={{ color: 'var(--exam-text-muted)' }}>
                  No reading passage text is attached to this section.
                </p>
              )}
            </article>
          </div>
        </Panel>

        {/* Smooth Split-Screen Divider */}
        <PanelResizeHandle className="resize-handle" aria-label="Resize reading passage and questions">
          <GripVertical className="h-4 w-4 opacity-50" style={{ color: 'var(--exam-text-muted)' }} />
        </PanelResizeHandle>

        {/* Right Pane: Un-boxed Flowing CD-IELTS Question Sheet */}
        <Panel defaultSize={48} minSize={30} className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
          <div
            className="flex items-center justify-between gap-2 border-b px-5 py-2.5"
            style={{
              backgroundColor: 'var(--exam-surface-muted)',
              borderColor: 'var(--exam-border)',
            }}
          >
            <span className="text-xs font-semibold" style={{ color: 'var(--exam-text)' }}>
              {qRangeLabel || 'Questions'}
            </span>
            <span className="text-[11px]" style={{ color: 'var(--exam-text-muted)' }}>
              Part {section.sectionNumber} of {test.sections.length}
            </span>
          </div>

          <div
            key={`questions-${section.sectionNumber}`}
            className="exam-scroll flex-1 overflow-y-auto px-5 py-5 sm:px-8"
            style={{ backgroundColor: 'var(--exam-surface)' }}
          >
            <div className="mx-auto max-w-[64ch]">
              {section.instructions && (
                <div
                  className="mb-3 rounded-lg border px-4 py-3 text-sm leading-relaxed"
                  style={{
                    borderColor: 'var(--exam-border)',
                    backgroundColor: 'var(--exam-surface-muted)',
                    color: 'var(--exam-text)',
                  }}
                >
                  <HighlightablePane
                    {...highlightProps}
                    key={`reading-instructions-${section.sectionNumber}`}
                    paneId={`reading-instructions-${section.sectionNumber}`}
                    html={escapeHtml(section.instructions)}
                    baseClass="whitespace-pre-line"
                  />
                </div>
              )}

              {sectionImageUrls.length > 0 && (
                <div className="mb-4 space-y-3">
                  {sectionImageUrls.map((url, idx) => (
                    <img
                      key={idx}
                      src={url}
                      alt={`Section ${section.sectionNumber} reference diagram ${idx + 1}`}
                      className="max-h-80 rounded-lg border object-contain"
                      style={{ borderColor: 'var(--exam-border)' }}
                    />
                  ))}
                </div>
              )}

              {section.questions.length === 0 ? (
                <p className="py-8 text-sm" style={{ color: 'var(--exam-text-muted)' }}>
                  No structured questions found for this section.
                </p>
              ) : (
                <QuestionList
                  questions={section.questions}
                  answerKey={test.answers}
                  answers={answers}
                  mode={mode}
                  readOnly={readOnly}
                  flaggedKeys={flaggedKeys}
                  activeQuestionKey={activeQuestionKey}
                  highlights={highlightProps}
                  onAnswerChange={onAnswerChange}
                  onToggleFlag={onToggleFlag}
                  onFocusQuestion={onFocusQuestion}
                />
              )}
            </div>
          </div>
        </Panel>
      </PanelGroup>
    </div>
  );
}
