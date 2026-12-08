import { useMemo, useState } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { FileText, GripVertical } from 'lucide-react';
import type {
  AudioPosition,
  CanonicalAnswerValue,
  ExamMode,
  ExamSection,
  OpenIeltsTest,
  TextHighlight,
} from '../../types/exam';
import { rewriteHtmlMediaSources, sanitizeExamHtml } from '../../core/sanitizer';
import { AudioPlayer } from './AudioPlayer';
import { escapeHtml, prepareExamHtml } from '../../core/gaps';
import { HighlightablePane } from './HighlightablePane';
import { QuestionList } from './QuestionList';
import { SpeechPlayer } from './SpeechPlayer';

interface ListeningWorkspaceProps {
  test: OpenIeltsTest;
  section: ExamSection;
  mode: ExamMode;
  readOnly?: boolean;
  /** Exam Mode only: where to pick the recording up, and where it has got to. */
  initialAudio?: AudioPosition;
  onAudioProgress?: (position: AudioPosition) => void;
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

function resolveSectionAudioUrl(
  section: ExamSection,
  test: OpenIeltsTest,
  mediaUrls: Map<string, string>,
): string | null {
  const candidates: string[] = [];
  if (section.audioPath) candidates.push(section.audioPath);
  for (const mf of test.mediaFiles) {
    if (mf.mediaType === 'audio') candidates.push(mf.relativePath);
  }

  for (const raw of candidates) {
    const clean = raw.replace(/\\/g, '/').replace(/^\.\//, '');
    if (mediaUrls.has(clean)) return mediaUrls.get(clean)!;
    const base = clean.split('/').pop() ?? '';
    if (base && mediaUrls.has(base)) return mediaUrls.get(base)!;
    if (raw.startsWith('data:')) {
      return raw;
    }
  }

  // Fallback: first audio blob URL if test only bundled one continuous audio track
  for (const [k, url] of mediaUrls.entries()) {
    if (/\.(mp3|m4a|ogg|wav|aac|webm)$/i.test(k)) {
      return url;
    }
  }
  return null;
}

export function ListeningWorkspace({
  test,
  section,
  mode,
  readOnly = false,
  initialAudio,
  onAudioProgress,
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
}: ListeningWorkspaceProps) {
  const [showTranscript, setShowTranscript] = useState(readOnly);

  // Exam Mode: the recording runs on through the parts, whichever part is on screen
  const continuous = mode === 'exam' && !readOnly;
  const [resumeFrom] = useState(() => (continuous ? initialAudio : undefined));
  const [playingIndex, setPlayingIndex] = useState(resumeFrom?.part ?? 0);
  const audioSection = continuous ? (test.sections[playingIndex] ?? section) : section;

  const audioUrl = useMemo(
    () => resolveSectionAudioUrl(audioSection, test, mediaUrls),
    [audioSection, test, mediaUrls],
  );

  const playNextPart = () => {
    const next = test.sections[playingIndex + 1];
    if (!continuous || !next) return false;
    if (resolveSectionAudioUrl(next, test, mediaUrls) === audioUrl) return false;
    setPlayingIndex(playingIndex + 1);
    onAudioProgress?.({ part: playingIndex + 1, time: 0 });
    return true;
  };

  const transcriptHtml = useMemo(() => {
    if (!section.transcript) return '';
    const raw = section.transcript.trim();
    const htmlReady = /<(p|div|br|h[1-6]|ul|ol)\b/i.test(raw)
      ? raw
      : raw
          .split(/\n{2,}/)
          .map((para) => `<p>${para.replace(/\n/g, '<br />')}</p>`)
          .join('');
    return sanitizeExamHtml(htmlReady);
  }, [section.transcript]);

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

  const canShowTranscript = (mode === 'practice' || readOnly) && Boolean(transcriptHtml);

  const qRangeLabel =
    section.questions.length > 0
      ? `Questions ${section.questions[0].displayNumber}–${
          section.questions[section.questions.length - 1].displayNumber
        }`
      : '';

  const questionSheet = (
    <div
      key={`sheet-${section.sectionNumber}`}
      className="exam-scroll h-full overflow-y-auto px-5 py-6 sm:px-9"
      style={{ backgroundColor: 'var(--exam-surface)' }}
    >
      <div className={`mx-auto ${notes.html.includes('<table') ? 'max-w-[110ch]' : 'max-w-[70ch]'}`}>
        <div
          className="mb-4 border-b pb-3.5"
          style={{ borderColor: 'var(--exam-border)' }}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold" style={{ color: 'var(--exam-text)' }}>
              {section.title || `Part ${section.sectionNumber}`}
            </h2>
            {qRangeLabel && (
              <span
                className="tabular-nums text-xs font-medium"
                style={{ color: 'var(--exam-text-muted)' }}
              >
                {qRangeLabel}
              </span>
            )}
          </div>
          {section.instructions && (
            <div
              className="mt-1.5 text-sm leading-relaxed"
              style={{ color: 'var(--exam-text-muted)' }}
            >
              {section.instructions && (
                <HighlightablePane
                  {...highlightProps}
                  key={`listening-instructions-${section.sectionNumber}`}
                  paneId={`listening-instructions-${section.sectionNumber}`}
                  html={escapeHtml(section.instructions)}
                  baseClass="whitespace-pre-line"
                />
              )}
            </div>
          )}
        </div>

        {sectionImageUrls.length > 0 && (
          <div className="mb-5 space-y-3">
            {sectionImageUrls.map((url, idx) => (
              <img
                key={idx}
                src={url}
                alt={`Listening Part ${section.sectionNumber} map or diagram ${idx + 1}`}
                className="max-h-96 rounded-lg border object-contain"
                style={{ borderColor: 'var(--exam-border)' }}
              />
            ))}
          </div>
        )}

        {notes.html && (
          <div
            className="exam-scroll mb-5 overflow-x-auto rounded-lg border px-5 py-4"
            style={{
              borderColor: 'var(--exam-border)',
              backgroundColor: 'var(--exam-surface-muted)',
            }}
          >
            <HighlightablePane
              key={`listening-context-${section.sectionNumber}`}
              paneId={`listening-context-${section.sectionNumber}`}
              html={notes.html}
              className="whitespace-pre-line"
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
              onAddHighlight={onAddHighlight}
              onUpdateHighlight={onUpdateHighlight}
              onDeleteHighlight={onDeleteHighlight}
            />
          </div>
        )}

        {section.questions.length === 0 ? (
          <p className="py-8 text-sm" style={{ color: 'var(--exam-text-muted)' }}>
            No structured questions found for this part.
          </p>
        ) : (
          <QuestionList
            questions={section.questions}
            inlineKeys={notes.keys}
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
  );

  // The built-in demo ships no recording (its WAV is only chimes): read the script aloud instead
  const speak = test.isDemo && 'speechSynthesis' in window && Boolean(audioSection.transcript);

  const transcriptToggle = canShowTranscript ? (
    <button
      type="button"
      onClick={() => setShowTranscript((v) => !v)}
      className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition cursor-pointer"
      style={{
        borderColor: showTranscript ? 'var(--exam-accent)' : 'var(--exam-border)',
        backgroundColor: showTranscript ? 'var(--exam-accent-soft)' : 'var(--exam-surface)',
        color: showTranscript ? 'var(--exam-accent)' : 'var(--exam-text)',
      }}
    >
      <FileText className="h-3.5 w-3.5" />
      <span>{showTranscript ? 'Hide Transcript' : 'Transcript'}</span>
    </button>
  ) : undefined;

  const trackProgress = continuous
    ? (time: number) => onAudioProgress?.({ part: playingIndex, time })
    : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Integrated Top Audio Ribbon */}
      {speak ? (
        <SpeechPlayer
          transcript={audioSection.transcript!}
          label={`Part ${audioSection.sectionNumber} Audio`}
          startAt={resumeFrom?.part === playingIndex ? resumeFrom.time : 0}
          onProgress={trackProgress}
          onEnded={playNextPart}
          rightSlot={transcriptToggle}
        />
      ) : (
        <AudioPlayer
          src={audioUrl}
          mode={mode}
          allowSeeking={readOnly}
          label={`Part ${audioSection.sectionNumber} Audio`}
          onEnded={playNextPart}
          startAt={resumeFrom?.time}
          onProgress={trackProgress}
          rightSlot={transcriptToggle}
        />
      )}

      {/* Question Sheet (or Split with Transcript in Practice/Review Mode) */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {canShowTranscript && showTranscript ? (
          <PanelGroup direction="horizontal" className="h-full min-h-0">
            <Panel defaultSize={42} minSize={26} className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
              <div
                className="flex items-center justify-between border-b px-5 py-2.5"
                style={{
                  backgroundColor: 'var(--exam-surface-muted)',
                  borderColor: 'var(--exam-border)',
                }}
              >
                <span className="text-xs font-semibold" style={{ color: 'var(--exam-text)' }}>
                  Audio Transcript · Part {section.sectionNumber}
                </span>
                <span className="text-[11px]" style={{ color: 'var(--exam-text-muted)' }}>
                  Select text to highlight
                </span>
              </div>
              <div
                className="exam-scroll flex-1 overflow-y-auto px-6 py-6 sm:px-8"
                style={{ backgroundColor: 'var(--exam-surface)' }}
              >
                <div className="mx-auto max-w-[64ch]">
                  <HighlightablePane
                    key={`listening-transcript-${section.sectionNumber}`}
                    paneId={`listening-transcript-${section.sectionNumber}`}
                    html={transcriptHtml}
                    highlights={highlights}
                    readOnly={readOnly}
                    onAddHighlight={onAddHighlight}
                    onUpdateHighlight={onUpdateHighlight}
                    onDeleteHighlight={onDeleteHighlight}
                  />
                </div>
              </div>
            </Panel>

            <PanelResizeHandle className="resize-handle" aria-label="Resize transcript and questions">
              <GripVertical
                className="h-4 w-4 opacity-50"
                style={{ color: 'var(--exam-text-muted)' }}
              />
            </PanelResizeHandle>

            <Panel defaultSize={58} minSize={34} className="h-full min-h-0 min-w-0 overflow-hidden">
              {questionSheet}
            </Panel>
          </PanelGroup>
        ) : (
          questionSheet
        )}
      </div>
    </div>
  );
}
