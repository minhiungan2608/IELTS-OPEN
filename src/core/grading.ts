import type {
  CanonicalAnswerValue,
  ExamQuestion,
  GradingSummary,
  IeltsSkill,
  OpenIeltsTest,
  QuestionGradeResult,
} from '../types/exam';

/**
 * Normalize a single answer token: lowercase, trim, collapse internal spaces,
 * strip leading/trailing punctuation such as periods, commas, or quotes.
 */
export function normalizeAnswerToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\s.,;:!?"'()[\]-]+|[\s.,;:!?"'()[\]-]+$/g, '')
    .trim();
}

/**
 * Expand optional parenthetical words in official IELTS answer keys:
 *   "(the) ground crew" -> ["ground crew", "the ground crew"]
 *   "color / colour"    -> ["color", "colour"]
 *   "29(th)"            -> ["29", "29th"]
 */
export function expandAcceptedAnswers(expected: CanonicalAnswerValue): string[] {
  const rawList = Array.isArray(expected) ? expected : [expected];
  const variants = new Set<string>();

  const add = (text: string) => {
    const norm = normalizeAnswerToken(text);
    if (norm) variants.add(norm);
  };

  for (const item of rawList.flatMap((raw) => raw.split('|'))) {
    // The key as written also counts: "23/07/1970", "10 or more"
    add(item);

    // Split alternative answers separated by "/", ";" or "or"; dates and "10 or more" stay whole
    const isDate = /^\s*\d{1,4}\/\d{1,2}\/\d{1,4}\s*$/.test(item);
    const parts = isDate ? [item] : item.split(/\s*(?:\/|;|\bor\b(?!\s+(?:more|less)\b))\s*/i);
    for (const part of parts) {
      add(part.replace(/[()]/g, ' '));

      if (/\([^)]+\)/.test(part)) {
        // Optional words left out: "(the) crew", "colo(u)r"
        add(part.replace(/(\p{L})\([^)\s]*\)(?=\p{L})/gu, '$1').replace(/\([^)]*\)/g, ' '));
        // An ending in brackets joins its word: "animal(s)", "29(th)"
        add(part.replace(/(\S)\(([^)\s]+)\)/g, '$1$2').replace(/[()]/g, ' '));
      }
    }
  }

  return Array.from(variants);
}

/** Question count as printed on the paper: a combined "19-20" entry counts as two. */
export function countQuestions(questions: ExamQuestion[]): number {
  return questions.reduce((sum, q) => sum + (q.marks ?? 1), 0);
}

export function countAnswered(
  questions: ExamQuestion[],
  answers: Record<string, CanonicalAnswerValue>,
): number {
  return questions.reduce((sum, q) => {
    const value = answers[q.key];
    const given = Array.isArray(value) ? value.length : value?.trim() ? 1 : 0;
    return sum + Math.min(given, q.marks ?? 1);
  }, 0);
}

/**
 * Compare a candidate answer against an official answer key value.
 */
export function isAnswerCorrect(
  userAnswer: CanonicalAnswerValue | undefined,
  expectedAnswer: CanonicalAnswerValue | undefined,
  isMultiSelect = false,
): boolean {
  if (expectedAnswer === undefined || expectedAnswer === null) return false;
  if (userAnswer === undefined || userAnswer === null) return false;

  // Multi-select question (e.g., choose TWO letters: ["A", "C"])
  if (isMultiSelect || (Array.isArray(expectedAnswer) && Array.isArray(userAnswer))) {
    const expSet = new Set(
      (Array.isArray(expectedAnswer)
        ? expectedAnswer
        : expectedAnswer.split(/[,/\s]+/)
      )
        .map(normalizeAnswerToken)
        .filter(Boolean),
    );
    const usrSet = new Set(
      (Array.isArray(userAnswer) ? userAnswer : userAnswer.split(/[,/\s]+/))
        .map(normalizeAnswerToken)
        .filter(Boolean),
    );
    if (expSet.size === 0 || expSet.size !== usrSet.size) return false;
    for (const token of expSet) {
      if (!usrSet.has(token)) return false;
    }
    return true;
  }

  const userStr = Array.isArray(userAnswer) ? userAnswer.join(' ') : userAnswer;
  const userNorm = normalizeAnswerToken(userStr);
  if (!userNorm) return false;

  // Allow matching leading option letter (e.g., user chose "B. Solar power", key is "B")
  const userLeadLetter = userNorm.match(/^([a-z]|[ivx]+)\.\s+/)?.[1] ?? null;

  const accepted = expandAcceptedAnswers(expectedAnswer);
  return accepted.some((acc) => {
    if (acc === userNorm) return true;
    if (userLeadLetter && acc === userLeadLetter) return true;
    // Common TFNG/YNNG shorthand tolerance
    if ((acc === 'true' && userNorm === 't') || (acc === 't' && userNorm === 'true')) return true;
    if ((acc === 'false' && userNorm === 'f') || (acc === 'f' && userNorm === 'false')) return true;
    if ((acc === 'not given' && userNorm === 'ng') || (acc === 'ng' && userNorm === 'not given')) return true;
    if ((acc === 'yes' && userNorm === 'y') || (acc === 'y' && userNorm === 'yes')) return true;
    if ((acc === 'no' && userNorm === 'n') || (acc === 'n' && userNorm === 'no')) return true;
    return false;
  });
}

/**
 * Official IELTS Academic Reading & Listening 40-question raw-score -> Band Score conversion.
 */
const ACADEMIC_READING_BAND_TABLE: ReadonlyArray<[number, number]> = [
  [39, 9.0],
  [37, 8.5],
  [35, 8.0],
  [33, 7.5],
  [30, 7.0],
  [27, 6.5],
  [23, 6.0],
  [19, 5.5],
  [15, 5.0],
  [13, 4.5],
  [10, 4.0],
  [8, 3.5],
  [6, 3.0],
  [4, 2.5],
  [2, 2.0],
  [1, 1.0],
];

const LISTENING_BAND_TABLE: ReadonlyArray<[number, number]> = [
  [39, 9.0],
  [37, 8.5],
  [35, 8.0],
  [32, 7.5],
  [30, 7.0],
  [26, 6.5],
  [23, 6.0],
  [18, 5.5],
  [16, 5.0],
  [13, 4.5],
  [11, 4.0],
  [8, 3.5],
  [6, 3.0],
  [4, 2.5],
  [2, 2.0],
  [1, 1.0],
];

/**
 * Convert raw score to IELTS Band Score (0.0 - 9.0).
 * If `totalGradable < 40` (e.g. a single 13-question Reading passage), scales proportionally
 * to an equivalent 40-question score and flags `isScaledPartial = true`.
 */
export function calculateBandScore(
  correctCount: number,
  totalGradable: number,
  skill: IeltsSkill,
): { bandScore: number | null; isScaledPartial: boolean } {
  if ((skill !== 'reading' && skill !== 'listening') || totalGradable <= 0) {
    return { bandScore: null, isScaledPartial: false };
  }

  const isScaledPartial = totalGradable !== 40;
  const equivalent40 = isScaledPartial
    ? Math.round((correctCount / totalGradable) * 40)
    : correctCount;

  const table = skill === 'reading' ? ACADEMIC_READING_BAND_TABLE : LISTENING_BAND_TABLE;
  for (const [minRaw, band] of table) {
    if (equivalent40 >= minRaw) {
      return { bandScore: band, isScaledPartial };
    }
  }
  return { bandScore: 0.0, isScaledPartial };
}

/**
 * Grade all gradable questions in an `OpenIeltsTest` against user responses.
 */
export function gradeExamAttempt(
  test: OpenIeltsTest,
  userAnswers: Record<string, CanonicalAnswerValue>,
): GradingSummary {
  const results: QuestionGradeResult[] = [];
  let correctCount = 0;
  let gradableCount = 0;
  let unansweredCount = 0;

  for (const section of test.sections) {
    for (const q of section.questions) {
      const userVal = userAnswers[q.key] ?? '';
      const expected = test.answers[q.key];
      const hasExpected =
        expected !== undefined &&
        (Array.isArray(expected) ? expected.length > 0 : expected.trim().length > 0);

      unansweredCount += (q.marks ?? 1) - countAnswered([q], userAnswers);

      let correct: boolean | null = null;
      if (hasExpected) {
        const marks = q.marks ?? 1;
        gradableCount += marks;
        correct = isAnswerCorrect(userVal, expected, q.kind === 'mcq_multi');
        if (marks > 1) {
          // One mark per right letter
          const right = (Array.isArray(expected) ? expected : expected.split(/[,/\s]+/)).map(normalizeAnswerToken);
          correctCount += [userVal].flat().filter((v) => right.includes(normalizeAnswerToken(v))).length;
        } else if (correct) {
          correctCount += 1;
        }
      }

      results.push({
        key: q.key,
        displayNumber: q.displayNumber,
        sectionNumber: section.sectionNumber,
        userAnswer: userVal,
        correctAnswer: hasExpected ? expected : null,
        isCorrect: correct,
        explanation: q.explanation,
      });
    }
  }

  const { bandScore, isScaledPartial } = calculateBandScore(
    correctCount,
    gradableCount,
    test.skill,
  );

  return {
    correctCount,
    gradableCount,
    unansweredCount,
    bandScore,
    isScaledPartial,
    results,
  };
}
