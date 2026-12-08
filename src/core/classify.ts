import type { OpenIeltsTest } from '../types/exam';

/** Which shelf of the library a test belongs to, from the pack's own data. */
export type Shelf = 'cambridge' | 'volume' | 'recent' | 'other';

export interface LibraryInfo {
  shelf: Shelf;
  /** Book / volume name; empty for a loose test. */
  collection: string;
  testNumber?: number;
  partNumber?: number;
  /** `YYYY-MM-DD` or `YYYY-MM` */
  examDate?: string;
}

export type CatalogRow = Record<string, string>;

const LIBRARY_FIELDS = ['collection', 'book_title', 'test_number', 'testNumber', 'part_number', 'partNumber', 'exam_date', 'examDate'];

/** Only the fields the library sorts by; anything else in a catalog or exam file is left behind. */
export function pickLibraryFields(record: object): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(record).filter(([k, v]) => LIBRARY_FIELDS.includes(k) && (typeof v === 'number' || Boolean(v && typeof v === 'string'))),
  );
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH = `(${MONTHS.join('|')})`;

function isoDate(y: string, m: string | number, d?: string): string | undefined {
  const month = Number(m);
  if (month < 1 || month > 12 || (d !== undefined && (Number(d) < 1 || Number(d) > 31))) return undefined;
  const ym = `${y}-${String(month).padStart(2, '0')}`;
  return d === undefined ? ym : `${ym}-${d.padStart(2, '0')}`;
}

function findDate(text: string): string | undefined {
  let m = /\b(20\d\d)-(\d\d)(?:-(\d\d))?\b/.exec(text);
  if (m) return isoDate(m[1], m[2], m[3]);
  // Titles write dates day first: 11-07-2026 is 11 July.
  m = /\b(\d\d?)[-/.](\d\d?)[-/.](20\d\d)\b/.exec(text);
  if (m) return isoDate(m[3], m[2], m[1]);
  m = new RegExp(`\\b${MONTH}\\s+(20\\d\\d)\\b`, 'i').exec(text);
  if (m) return isoDate(m[2], MONTHS.indexOf(m[1].toLowerCase()) + 1);
  m = new RegExp(`\\b(20\\d\\d)\\s+${MONTH}\\b`, 'i').exec(text);
  if (m) return isoDate(m[1], MONTHS.indexOf(m[2].toLowerCase()) + 1);
  return undefined;
}

function findCollection(text: string): string {
  const cam = /(?<![a-z])cam(?:bridge)?(?:\s*ielts)?[\s._-]*(\d{1,2})(?!\d)/i.exec(text);
  if (cam) return `Cambridge IELTS ${Number(cam[1])}`;
  if (/\bplus\b/i.test(text)) return ''; // "Practice Tests Plus Volume 1" is not a Vol
  const vol = /(?<![a-z])vol(?:ume)?[\s._-]*(\d{1,3})(?!\d)/i.exec(text);
  return vol ? `Vol ${Number(vol[1])}` : '';
}

function findNumber(text: string, words: string): number | undefined {
  const m = new RegExp(`(?<![a-z])(?:${words})[\\s._-]*(\\d{1,2})(?!\\d)`, 'i').exec(text);
  return m ? Number(m[1]) : undefined;
}

export function classifyTest(source: Record<string, unknown>): LibraryInfo {
  const field = (...names: string[]) => {
    for (const name of names) {
      const value = source[name];
      if ((typeof value === 'string' && value.trim()) || typeof value === 'number') return String(value).trim();
    }
    return '';
  };
  const title = field('title');
  const folder = field('folder');
  const text = `${title} / ${folder}`;

  // `pack` (the zip's own name) only names a collection: a date in it is when it was zipped.
  let collection =
    field('collection', 'book_title') || findCollection(title) || findCollection(folder) || findCollection(field('pack'));
  if (/^standalone\b/i.test(collection)) collection = '';
  const examDate = findDate(field('exam_date', 'examDate')) ?? findDate(collection) ?? findDate(title) ?? findDate(folder);
  const testNumber = Number(field('test_number', 'testNumber')) || findNumber(text, 'test');
  const partNumber = Number(field('part_number', 'partNumber')) || findNumber(title, 'part|section|passage');

  let shelf: Shelf = examDate ? 'recent' : 'other';
  if (/^cambridge ielts \d/i.test(collection)) shelf = 'cambridge';
  else if (/\bvol(ume)?\b/i.test(collection) && !/\bplus\b/i.test(collection)) shelf = 'volume';

  return {
    shelf,
    collection,
    ...(testNumber ? { testNumber } : {}),
    ...(partNumber ? { partNumber } : {}),
    ...(examDate ? { examDate } : {}),
  };
}

export function formatExamDate(date: string): string {
  return date.split('-').reverse().join('/');
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

/** `catalog.csv` / `catalog.json` shipped with a pack: one row per test id. */
export function parseCatalog(fileName: string, text: string): Map<string, CatalogRow> {
  const body = text.replace(/^﻿/, '');
  let records: unknown[];
  if (/\.csv$/i.test(fileName)) {
    const [header = [], ...rows] = parseCsv(body);
    records = rows.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), r[i] ?? ''])));
  } else {
    const json = JSON.parse(body);
    records = Array.isArray(json) ? json : (json?.tests ?? []);
  }
  const map = new Map<string, CatalogRow>();
  for (const record of records as CatalogRow[]) {
    const id = record?.original_id || record?.id;
    if (id) map.set(String(id), record);
  }
  return map;
}

export interface LibraryGroup {
  key: string;
  shelf: Shelf;
  name: string;
  items: Array<{ test: OpenIeltsTest; info: LibraryInfo }>;
}

const SHELF_ORDER: Shelf[] = ['cambridge', 'volume', 'recent', 'other'];
const naturalOrder = new Intl.Collator('vi', { numeric: true }).compare;

/** Books and volumes group by name, recent tests by month; demos sit at the very end. */
export function groupTests(tests: OpenIeltsTest[]): LibraryGroup[] {
  const groups = new Map<string, LibraryGroup & { sort: string }>();
  for (const test of tests) {
    const info: LibraryInfo = test.isDemo
      ? { shelf: 'other', collection: 'Đề mẫu' }
      : classifyTest({ ...test.metadata, title: test.title });
    const month = info.examDate?.slice(0, 7);
    const name = info.shelf === 'recent' && month ? `Tháng ${formatExamDate(month)}` : info.collection || 'Đề lẻ';
    const key = `${info.shelf}:${name}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, shelf: info.shelf, name, items: [], sort: info.shelf === 'recent' ? (month ?? '') : name };
      groups.set(key, group);
    }
    group.items.push({ test, info });
  }

  const isDemo = (g: LibraryGroup) => Number(Boolean(g.items[0].test.isDemo));
  const result = [...groups.values()].sort(
    (a, b) =>
      isDemo(a) - isDemo(b) ||
      SHELF_ORDER.indexOf(a.shelf) - SHELF_ORDER.indexOf(b.shelf) ||
      (a.shelf === 'other' ? naturalOrder(a.sort, b.sort) : naturalOrder(b.sort, a.sort)),
  );
  for (const group of result) {
    group.items.sort(
      (a, b) =>
        (group.shelf === 'recent' ? naturalOrder(b.info.examDate ?? '', a.info.examDate ?? '') : 0) ||
        (a.info.testNumber ?? 999) - (b.info.testNumber ?? 999) ||
        naturalOrder(a.test.skill, b.test.skill) ||
        (a.info.partNumber ?? 0) - (b.info.partNumber ?? 0) ||
        naturalOrder(a.test.title, b.test.title),
    );
  }
  return result;
}
