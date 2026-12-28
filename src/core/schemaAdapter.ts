import { pickLibraryFields } from './classify';
import { storeExamHtml, stripLocatorMarks } from './gaps';
import type {
  CanonicalAnswerValue,
  ExamQuestion,
  ExamSection,
  IeltsSkill,
  MediaAssetRef,
  OpenIeltsTest,
  QuestionKind,
} from '../types/exam';
import { computeContentHash } from './contentHash';
import { htmlToLines, sanitizeExamHtml, stripHtmlToText } from './sanitizer';

const DEFAULT_DURATION_BY_SKILL: Record<IeltsSkill, number> = {
  reading: 60,
  listening: 30,
};

export class UnsupportedSkillError extends Error {
  readonly detectedSkill: string;
  constructor(detectedSkill: string, title: string) {
    super(
      `Skipped "${title}" (${detectedSkill}): this runner focuses exclusively on Listening and Reading exams.`,
    );
    this.name = 'UnsupportedSkillError';
    this.detectedSkill = detectedSkill;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function normalizeSkill(raw: unknown, titleHint = ''): IeltsSkill {
  const val = asString(raw).toLowerCase();
  if (val === 'reading' || val === 'listening') return val;
  if (val === 'writing' || val === 'speaking') {
    throw new UnsupportedSkillError(val, titleHint || 'Untitled');
  }
  const combo = `${val} ${titleHint}`.toLowerCase();
  if (combo.includes('writing')) throw new UnsupportedSkillError('writing', titleHint || 'Untitled');
  if (combo.includes('speaking')) throw new UnsupportedSkillError('speaking', titleHint || 'Untitled');
  if (combo.includes('listening')) return 'listening';
  return 'reading';
}

export function normalizeQuestionKind(
  rawType: unknown,
  options: string[],
  answerHint?: CanonicalAnswerValue,
): QuestionKind {
  const t = asString(rawType).toLowerCase().replace(/[\s-]+/g, '_');

  if (t.includes('true_false') || t === 'tfng') return 'tfng';
  if (t.includes('yes_no') || t === 'ynng') return 'ynng';

  const upperOpts = new Set(options.map((o) => o.trim().toUpperCase()));
  if (upperOpts.has('TRUE') && upperOpts.has('FALSE') && upperOpts.has('NOT GIVEN')) {
    return 'tfng';
  }
  if (upperOpts.has('YES') && upperOpts.has('NO') && upperOpts.has('NOT GIVEN')) {
    return 'ynng';
  }

  if (
    t.includes('checkbox') ||
    t.includes('multiple_choice_many') ||
    t.includes('mcq_multi') ||
    t === 'multiple_choice' ||
    (Array.isArray(answerHint) && answerHint.length > 1 && options.length > 0)
  ) {
    return 'mcq_multi';
  }

  if (
    t.includes('matching') ||
    t.includes('dropdown') ||
    t.includes('selection') ||
    t === 'select'
  ) {
    return 'matching';
  }

  if (
    t.includes('radio') ||
    t.includes('single_choice') ||
    t.includes('multiple_choice_one') ||
    t.includes('mcq_single') ||
    t === 'mcq'
  ) {
    return options.length > 0 ? 'mcq_single' : 'fill_blank';
  }

  if (
    t.includes('fill') ||
    t.includes('blank') ||
    t.includes('gap') ||
    t === 'text' ||
    t.includes('short_answer') ||
    t.includes('completion')
  ) {
    return 'fill_blank';
  }

  if (options.length >= 2) {
    return options.length > 5 ? 'matching' : 'mcq_single';
  }
  return 'fill_blank';
}

function normalizeAnswerMap(rawAnswers: unknown): Record<string, CanonicalAnswerValue> {
  const result: Record<string, CanonicalAnswerValue> = {};
  if (!rawAnswers) return result;

  if (Array.isArray(rawAnswers)) {
    rawAnswers.forEach((entry, idx) => {
      const rec = asRecord(entry);
      if (rec) {
        const key = asString(rec.number ?? rec.key ?? rec.id ?? idx + 1);
        const val = rec.answer ?? rec.value ?? rec.correctAnswer ?? rec.correct_answer;
        if (key && val !== undefined && val !== null) {
          result[key] = Array.isArray(val)
            ? val.map((v) => asString(v)).filter(Boolean)
            : asString(val);
        }
      } else if (typeof entry === 'string' && entry.trim()) {
        result[String(idx + 1)] = entry.trim();
      }
    });
    return result;
  }

  const obj = asRecord(rawAnswers);
  if (!obj) return result;

  for (const [k, v] of Object.entries(obj)) {
    const key = k.trim();
    if (!key || v === null || v === undefined) continue;
    if (Array.isArray(v)) {
      const cleaned = v.map((item) => asString(item)).filter(Boolean);
      if (cleaned.length > 0) result[key] = cleaned;
    } else {
      const str = asString(v);
      if (str) result[key] = str;
    }
  }
  return result;
}

function normalizeOptions(rawOpts: unknown, kind: QuestionKind): string[] {
  let opts: string[] = [];
  if (Array.isArray(rawOpts)) {
    opts = rawOpts
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        const rec = asRecord(item);
        if (rec) {
          const label = asString(rec.label ?? rec.key ?? rec.value);
          const text = asString(rec.text ?? rec.content ?? rec.title);
          if (label && text && label !== text) return `${label}. ${text}`;
          return text || label;
        }
        return asString(item);
      })
      .filter(Boolean);
  }
  if (opts.length === 0) {
    if (kind === 'tfng') return ['TRUE', 'FALSE', 'NOT GIVEN'];
    if (kind === 'ynng') return ['YES', 'NO', 'NOT GIVEN'];
  }
  return opts;
}

function normalizePath(rawPath: string): string {
  return rawPath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
}

function slugifyId(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 72) || 'ielts-exam'
  );
}

function cleanQuestionPrompt(
  rawPrompt: string,
  displayNumber: string,
  kind: QuestionKind,
): string {
  if (!rawPrompt.trim()) {
    return kind === 'fill_blank'
      ? `Blank ${displayNumber} (complete based on the notes / table above)`
      : '';
  }

  // Deduplicate identical consecutive lines commonly found in exported prompts
  const uniqueLines: string[] = [];
  for (const line of rawPrompt.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (uniqueLines.length === 0 || uniqueLines[uniqueLines.length - 1] !== trimmed) {
      uniqueLines.push(trimmed);
    }
  }

  let cleaned = stripHtmlToText(uniqueLines.join(' '));

  // For selection/TFNG/matching questions, strip redundant leading "14 ___ . " prefixes
  if (kind !== 'fill_blank') {
    cleaned = cleaned.replace(/^\d+\s*_{2,}\s*[.:–-]?\s*/, '').trim();
  }

  return cleaned;
}

/** Drop the repeated headings / blocks that exported instruction text tends to carry. */
function cleanInstructions(raw: string): string {
  const lines = htmlToLines(raw)
    .split('\n')
    .filter((line) => !/^Question \d+$/.test(line))
    .filter((line, i, all) => !line || line !== all[i - 1]);
  const blocks = lines.join('\n').split(/\n{2,}/).map((b) => b.trim());
  return [...new Set(blocks)].filter(Boolean).join('\n\n');
}

/**
 * "Choose TWO" items exported as one "20-21" entry: the prompt carries the lettered options and
 * sometimes the answer itself ("20-21 Answer: A,D ..."), which must never reach the screen.
 */
function splitCombinedChoice(number: string, prompt: string, answer: CanonicalAnswerValue | undefined) {
  const range = number.match(/^(\d+)\s*[-–&]\s*(\d+)$/);
  if (!range) return null;
  const [visible, ...leak] = prompt.split(/\s*\d+\s*[-–&]\s*\d+\s+Answer\s*:/i);
  const letters = [answer ?? []].flat().join(',').toUpperCase().match(/\b[A-Z]\b/g) ?? [];
  const marks = Number(range[2]) - Number(range[1]) + 1;

  const starts: number[] = [];
  let from = visible.lastIndexOf('?') + 1;
  for (let code = 65; from > 0; code++) {
    const at = visible.indexOf(` ${String.fromCharCode(code)} `, from);
    if (at < 0) break;
    starts.push(at);
    from = at + 3;
  }
  const options = starts.map((at, i) =>
    visible.slice(at + 1, starts[i + 1]).trim().replace(/^([A-Z]) /, '$1. '),
  );
  const usable = letters.length === marks && options.length > marks;
  return {
    prompt: usable ? visible.slice(0, starts[0]).trim() : visible.trim(),
    options: usable ? options : [],
    letters: usable ? letters : null,
    marks,
    explanation: leak.join(' ').trim(),
  };
}

/**
 * Two export defects: a number listed twice (an empty shell plus the real question), and
 * "Choose TWO" listed once as 23 while the key still holds 23 and 24, which marked it wrong.
 */
function repairQuestions(list: unknown[], numbers: Set<string>, answers: Record<string, CanonicalAnswerValue>) {
  const items = list.map((q) => asRecord(q) ?? {});
  const filled = (q: Record<string, unknown>) =>
    Boolean(asString(q.prompt ?? q.question ?? q.text ?? q.stem)) || (Array.isArray(q.options) && q.options.length > 0);
  const prompt = (q: Record<string, unknown>) => asString(q.prompt ?? q.question ?? q.text ?? q.stem);
  const choices = (q: Record<string, unknown>) => (Array.isArray(q.options) ? q.options.length : 0);
  const redundant = (q: Record<string, unknown>, i: number) =>
    q.number !== undefined &&
    items.some(
      (o, j) =>
        j !== i &&
        o.number === q.number &&
        ((!filled(q) && filled(o)) ||
          // the whole sheet listed twice: keep the copy that still has its choices
          (prompt(o) === prompt(q) && (choices(o) > choices(q) || (choices(o) === choices(q) && j < i)))),
    );
  return items
    .filter((q, i) => !redundant(q, i))
    .map((q) => {
      const first = asString(q.number);
      if (!/^\d+$/.test(first) || !/multi/i.test(asString(q.question_type ?? q.type ?? q.kind))) return q;
      const word = asString(q.prompt ?? q.question).match(/\b(TWO|THREE)\b/)?.[1];
      const wanted = word ? (word === 'TWO' ? 2 : 3) : 0;
      const letters: string[] = [];
      for (let n = Number(first); letters.length < (wanted || 3); n++) {
        const value = answers[String(n)];
        if ((n > Number(first) && numbers.has(String(n))) || typeof value !== 'string' || !/^[A-Z]$/i.test(value.trim())) break;
        letters.push(value.trim().toUpperCase());
      }
      if (letters.length < 2 || (wanted && letters.length !== wanted) || new Set(letters).size !== letters.length) return q;
      const number = `${first}-${Number(first) + letters.length - 1}`;
      letters.forEach((_, i) => delete answers[String(Number(first) + i)]);
      answers[number] = letters;
      return { ...q, number, marks: letters.length };
    });
}

/** Exported explanations drop punctuation and quotes onto lines of their own. */
function tidyExplanation(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/\n+(?=[?.,;:!)]|["”][.,;])/g, '')
    .replace(/\n+(["“])\n+/g, ' $1')
    .replace(/( ["“])\n+/g, '$1')
    .replace(/,\n+(?=\p{Ll})/gu, ', ');
}

/**
 * Normalize an incoming Reading or Listening exam JSON payload (camelCase or snake_case)
 * into a validated, DOMPurify-sanitized `OpenIeltsTest`.
 */
export function adaptExamPayload(
  rawInput: unknown,
  options?: { fallbackId?: string; isDemo?: boolean },
): OpenIeltsTest {
  const root = asRecord(rawInput);
  if (!root) {
    throw new Error('Invalid exam format: expected a JSON object.');
  }

  const rawTitle = asString(root.title ?? root.name ?? root.exam_title ?? root.examTitle);
  if (!rawTitle) {
    throw new Error('Invalid exam format: missing required "title" field.');
  }

  const skill = normalizeSkill(root.skill ?? root.module ?? root.exam_skill, rawTitle);
  const rawSections = root.sections ?? root.parts ?? root.passages;
  if (!Array.isArray(rawSections) || rawSections.length === 0) {
    throw new Error(`Invalid exam "${rawTitle}": missing non-empty "sections" array.`);
  }

  const answers = normalizeAnswerMap(root.answers ?? root.answer_key ?? root.answerKey);

  const listed = new Set(
    rawSections.flatMap((sec) => {
      const questions = asRecord(sec)?.questions;
      return Array.isArray(questions) ? questions.map((q) => asString(asRecord(q)?.number)) : [];
    }),
  );

  let runningOrder = 1;
  const seenKeys = new Set<string>();

  const sections: ExamSection[] = rawSections.map((rawSec, sIdx) => {
    const sec = asRecord(rawSec) ?? {};
    const sectionNumber =
      Number(sec.sectionNumber ?? sec.section_number ?? sec.part_number ?? sec.number) ||
      sIdx + 1;

    const secTitle =
      asString(sec.title ?? sec.heading ?? sec.name) ||
      (skill === 'reading' ? `Passage ${sectionNumber}` : `Part ${sectionNumber}`);

    const rawInstructions = asString(sec.instructions ?? sec.direction ?? sec.description);
    const instructions = rawInstructions ? cleanInstructions(stripLocatorMarks(rawInstructions)) : '';

    const rawPassageHtml = stripLocatorMarks(asString(
      sec.passageHtml ?? sec.passage_html ?? sec.content_html ?? sec.content,
    ));
    const rawPassageText = stripLocatorMarks(asString(sec.passageText ?? sec.passage_text ?? sec.text));
    const passageHtml = rawPassageHtml
      ? sanitizeExamHtml(rawPassageHtml)
      : rawPassageText
        ? sanitizeExamHtml(
            rawPassageText
              .split(/\n{2,}/)
              .map((p) => `<p>${p.trim()}</p>`)
              .join(''),
          )
        : '';
    const passageText = rawPassageText || stripHtmlToText(passageHtml);

    const rawAudio = asString(sec.audioPath ?? sec.audio_path ?? sec.audio ?? sec.audioUrl);
    const audioPath = rawAudio ? normalizePath(rawAudio) : null;

    const rawTranscript = stripLocatorMarks(asString(sec.transcript ?? sec.audio_script ?? sec.script));
    const transcript = rawTranscript
      ? /<(p|div|br|h[1-6]|ul|ol)\b/i.test(rawTranscript)
        ? sanitizeExamHtml(rawTranscript)
        : rawTranscript.replace(/\r\n/g, '\n').trim()
      : null;

    const rawImages = sec.imagePaths ?? sec.image_paths ?? sec.images;
    const imagePaths = Array.isArray(rawImages)
      ? rawImages.map((img) => normalizePath(asString(img))).filter(Boolean)
      : [];

    const rawQuestions = repairQuestions(Array.isArray(sec.questions) ? sec.questions : [], listed, answers);
    const questions: ExamQuestion[] = rawQuestions.map((rawQ, qIdx) => {
      const q = asRecord(rawQ) ?? {};
      const qMeta = asRecord(q.metadata) ?? {};

      const rawNum = asString(q.number ?? q.num ?? q.key ?? runningOrder);
      let key = rawNum || String(runningOrder);
      if (seenKeys.has(key)) {
        key = `${sectionNumber}-${key}-${qIdx + 1}`;
      }
      seenKeys.add(key);

      const numericMatch = rawNum.match(/\d+/);
      const order = numericMatch ? Number(numericMatch[0]) : runningOrder;
      runningOrder = Math.max(runningOrder + 1, order + 1);

      const initialOptions = Array.isArray(q.options)
        ? q.options
            .map((o) => (typeof o === 'string' ? o.trim() : asString(asRecord(o)?.text ?? o)))
            .filter(Boolean)
        : [];

      const rawQType = q.kind ?? q.question_type ?? q.questionType ?? q.type;
      let kind = normalizeQuestionKind(rawQType, initialOptions, answers[key]);
      let options = normalizeOptions(q.options, kind);

      const rawPrompt = asString(q.prompt ?? q.question ?? q.text ?? q.stem);
      const displayNumber = rawNum || String(order);
      let prompt = cleanQuestionPrompt(rawPrompt, displayNumber, kind);
      // "1. What helped Rob..." repeats the number already shown on the badge
      if (/^\d+$/.test(displayNumber)) {
        prompt = prompt.replace(new RegExp(`^${displayNumber}[.)]\\s+`), '');
      }

      const rawExplanation = stripLocatorMarks(asString(q.explanation ?? qMeta.explanation));
      let explanation = rawExplanation ? tidyExplanation(htmlToLines(rawExplanation)) : undefined;

      const inlineAns = q.answer ?? q.correctAnswer ?? q.correct_answer;
      if (inlineAns !== undefined && inlineAns !== null && !(key in answers)) {
        answers[key] = Array.isArray(inlineAns)
          ? inlineAns.map((v) => asString(v)).filter(Boolean)
          : asString(inlineAns);
      }

      let marks = typeof q.marks === 'number' && q.marks > 1 ? q.marks : undefined;
      const spacedKey = displayNumber.replace(/\s*[-–&]\s*/, ' ');
      if (spacedKey !== displayNumber && !(key in answers) && spacedKey in answers) {
        answers[key] = answers[spacedKey];
        delete answers[spacedKey];
      }
      const combined = splitCombinedChoice(displayNumber, prompt, answers[key]);
      if (combined) {
        prompt = combined.prompt;
        explanation = explanation ?? (combined.explanation || undefined);
        if (combined.letters) {
          kind = 'mcq_multi';
          options = combined.options;
          answers[key] = combined.letters;
          marks = combined.marks;
        }
      }

      // "19-20" with two letters in its key is worth two marks even when the pack does not say so
      const range = displayNumber.match(/^(\d+)\s*[-–]\s*(\d+)$/);
      const span = range ? Number(range[2]) - Number(range[1]) + 1 : 1;
      if (!marks && kind === 'mcq_multi' && span > 1 && [answers[key] ?? []].flat().length === span) {
        marks = span;
      }

      const maxSelections =
        kind === 'mcq_multi'
          ? Number(q.maxSelections ?? q.max_selections) ||
            (Array.isArray(answers[key]) ? (answers[key] as string[]).length : undefined)
          : undefined;

      return {
        key,
        displayNumber,
        order,
        kind,
        prompt,
        options,
        explanation,
        maxSelections,
        marks,
      };
    });

    return {
      sectionNumber,
      title: secTitle,
      instructions,
      // Typing fields must be read before sanitizing removes them
      passageHtml: rawPassageHtml ? storeExamHtml(rawPassageHtml, questions) : passageHtml,
      passageText,
      audioPath,
      transcript,
      imagePaths,
      questions,
    };
  });

  const mediaFiles: MediaAssetRef[] = [];
  const seenMedia = new Set<string>();
  const registerMedia = (
    pathStr: string,
    mediaType: 'audio' | 'image',
    contentType?: string,
    sizeBytes?: number,
  ) => {
    const norm = normalizePath(pathStr);
    if (!norm || norm.startsWith('data:') || seenMedia.has(norm)) return;
    seenMedia.add(norm);
    mediaFiles.push({
      relativePath: norm,
      mediaType,
      contentType,
      sizeBytes,
    });
  };

  const rawMediaFiles = root.mediaFiles ?? root.media_files;
  if (Array.isArray(rawMediaFiles)) {
    for (const item of rawMediaFiles) {
      const m = asRecord(item);
      if (!m) continue;
      const p = asString(m.relativePath ?? m.localPath ?? m.local_path ?? m.path);
      if (!p) continue;
      const mtRaw = asString(m.mediaType ?? m.media_type ?? m.type).toLowerCase();
      const mt: 'audio' | 'image' =
        mtRaw === 'audio' || /\.(mp3|m4a|ogg|wav|aac|webm)$/i.test(p) ? 'audio' : 'image';
      registerMedia(
        p,
        mt,
        asString(m.contentType ?? m.content_type) || undefined,
        typeof m.sizeBytes === 'number'
          ? m.sizeBytes
          : typeof m.size_bytes === 'number'
            ? m.size_bytes
            : undefined,
      );
    }
  }

  for (const sec of sections) {
    if (sec.audioPath) registerMedia(sec.audioPath, 'audio');
    for (const img of sec.imagePaths) registerMedia(img, 'image');
  }

  const rawId = asString(root.id ?? root.testId ?? root.test_id) || options?.fallbackId;
  const contentHash = computeContentHash([
    skill,
    rawTitle,
    ...sections.map((s) => `${s.title}\n${s.passageText.slice(0, 600)}`),
    ...sections.flatMap((s) => s.questions.slice(0, 10).map((q) => q.prompt)),
  ]);
  const id = rawId || `${skill}-${slugifyId(rawTitle)}-${contentHash.slice(0, 6)}`;

  const rawDuration = Number(root.durationMinutes ?? root.duration_minutes ?? root.duration);
  const durationMinutes =
    Number.isFinite(rawDuration) && rawDuration > 0 && rawDuration <= 180
      ? Math.round(rawDuration)
      : DEFAULT_DURATION_BY_SKILL[skill];

  const metaObj = { ...asRecord(root.metadata), ...pickLibraryFields(root) };

  return {
    id,
    skill,
    title: rawTitle,
    subtitle: asString(root.subtitle) || undefined,
    description: asString(root.description) || undefined,
    durationMinutes,
    sections,
    answers,
    mediaFiles,
    contentHash,
    importedAt: new Date().toISOString(),
    isDemo: options?.isDemo ?? false,
    metadata: Object.keys(metaObj).length > 0 ? metaObj : undefined,
  };
}

export function adaptExamCollection(
  rawInput: unknown,
  fallbackIdPrefix?: string,
): { tests: OpenIeltsTest[]; skippedUnsupportedSkills: number } {
  const rawList = Array.isArray(rawInput)
    ? rawInput
    : asRecord(rawInput)?.tests && Array.isArray(asRecord(rawInput)?.tests)
      ? (asRecord(rawInput)!.tests as unknown[])
      : [rawInput];

  const tests: OpenIeltsTest[] = [];
  let skippedUnsupportedSkills = 0;

  rawList.forEach((item, idx) => {
    try {
      tests.push(
        adaptExamPayload(item, {
          fallbackId:
            fallbackIdPrefix && rawList.length > 1
              ? `${fallbackIdPrefix}-${idx + 1}`
              : fallbackIdPrefix,
        }),
      );
    } catch (err) {
      if (err instanceof UnsupportedSkillError) {
        skippedUnsupportedSkills += 1;
        // If user explicitly uploaded a single Writing/Speaking file, rethrow so UI explains clearly
        if (rawList.length === 1) throw err;
      } else {
        throw err;
      }
    }
  });

  return { tests, skippedUnsupportedSkills };
}
