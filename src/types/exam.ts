export type IeltsSkill = 'reading' | 'listening';

export type QuestionKind =
  | 'fill_blank'
  | 'tfng'
  | 'ynng'
  | 'mcq_single'
  | 'mcq_multi'
  | 'matching';

export interface MediaAssetRef {
  relativePath: string;
  mediaType: 'audio' | 'image';
  contentType?: string;
  sizeBytes?: number;
}

export interface ExamQuestion {
  /** Stable string identifier used to link answers and navigator tiles (e.g. "1", "14") */
  key: string;
  /** Display number shown on the exam sheet (e.g. "1", "2") */
  displayNumber: string;
  /** Numeric sort index */
  order: number;
  kind: QuestionKind;
  prompt: string;
  options: string[];
  explanation?: string;
  maxSelections?: number;
  /** Marks carried by one entry, e.g. 2 for a combined "20-21" choice. Default 1. */
  marks?: number;
}

export interface ExamSection {
  sectionNumber: number;
  title: string;
  instructions: string;
  passageHtml: string;
  passageText: string;
  audioPath: string | null;
  transcript: string | null;
  imagePaths: string[];
  questions: ExamQuestion[];
}

export type CanonicalAnswerValue = string | string[];

export interface OpenIeltsTest {
  id: string;
  skill: IeltsSkill;
  title: string;
  subtitle?: string;
  description?: string;
  /** Default time limit in minutes (60 Reading, 30 Listening) */
  durationMinutes: number;
  sections: ExamSection[];
  /** Official answer key mapped by question key */
  answers: Record<string, CanonicalAnswerValue>;
  mediaFiles: MediaAssetRef[];
  contentHash: string;
  importedAt: string;
  isDemo?: boolean;
  metadata?: Record<string, unknown>;
}

export interface StoredMediaBlob {
  /** Composite key: `${testId}::${relativePath}` */
  key: string;
  testId: string;
  relativePath: string;
  mediaType: 'audio' | 'image';
  contentType?: string;
  blob: Blob;
  sizeBytes: number;
}

export type ExamMode = 'exam' | 'practice';
export type ExamTheme = 'light' | 'sepia' | 'dark' | 'yellow-black';
export type ExamFontSize = 'standard' | 'large' | 'xlarge';
export type HighlightColor = 'yellow' | 'green' | 'pink';

export interface TextHighlight {
  id: string;
  paneId: string;
  quote: string;
  startOffset: number;
  endOffset: number;
  color: HighlightColor;
  note?: string;
  createdAt: string;
}

export interface QuestionGradeResult {
  key: string;
  displayNumber: string;
  sectionNumber: number;
  userAnswer: CanonicalAnswerValue;
  correctAnswer: CanonicalAnswerValue | null;
  isCorrect: boolean | null;
  explanation?: string;
}

export interface GradingSummary {
  correctCount: number;
  gradableCount: number;
  unansweredCount: number;
  bandScore: number | null;
  isScaledPartial: boolean;
  results: QuestionGradeResult[];
}

export interface AudioPosition {
  part: number;
  time: number;
}

export interface ExamAttempt {
  id: string;
  testId: string;
  skill: IeltsSkill;
  mode: ExamMode;
  status: 'in_progress' | 'submitted';
  answers: Record<string, CanonicalAnswerValue>;
  flaggedKeys: string[];
  highlights: TextHighlight[];
  elapsedSeconds: number;
  score: number | null;
  gradableCount: number;
  bandScore: number | null;
  isScaledPartial: boolean;
  startedAt: string;
  submittedAt?: string;
  /** Part on screen, saved with an unfinished attempt. */
  activeSectionIndex?: number;
  /** Where the Exam Mode recording had got to: track (section index) and seconds. */
  audio?: AudioPosition;
}

export interface ParsedBundleItem {
  test: OpenIeltsTest;
  mediaBlobs: Array<{
    relativePath: string;
    mediaType: 'audio' | 'image';
    blob: Blob;
  }>;
  sourceFileName: string;
}

export interface DuplicateConflict {
  incoming: ParsedBundleItem;
  existingTest: OpenIeltsTest;
  matchReason: 'same_id' | 'same_content_hash';
}

export interface ImportErrorItem {
  fileName: string;
  reason: string;
}

export interface ImportScanResult {
  newItems: ParsedBundleItem[];
  duplicates: DuplicateConflict[];
  errors: ImportErrorItem[];
  skippedUnsupportedSkills: number;
}
