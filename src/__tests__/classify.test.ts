import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { OpenIeltsDatabase } from '../core/db';
import { scanImportedFiles } from '../core/zipImporter';
import type { OpenIeltsTest } from '../types/exam';
import { classifyTest, formatExamDate, groupTests, parseCatalog } from '../core/classify';

const c = (title: string, extra: Record<string, unknown> = {}) => classifyTest({ title, ...extra });

describe('classifyTest', () => {
  it('uses explicit data fields first', () => {
    expect(c('Anything', { book_title: 'Cambridge IELTS 18', test_number: '2', part_number: '1' })).toEqual({
      shelf: 'cambridge', collection: 'Cambridge IELTS 18', testNumber: 2, partNumber: 1,
    });
    expect(c('X', { collection: 'IELTS Actual Tests Vol 7' }).shelf).toBe('volume');
    expect(c('X', { collection: 'IELTS Actual Tests 2026-05' })).toMatchObject({ shelf: 'recent', examDate: '2026-05' });
  });

  it('reads Cambridge, Vol and dates from titles', () => {
    expect(c('Reading Cambridge 17_Test 3')).toMatchObject({ shelf: 'cambridge', collection: 'Cambridge IELTS 17', testNumber: 3 });
    expect(c('VOL 7 TEST 2 SECTION 4')).toMatchObject({ shelf: 'volume', collection: 'Vol 7', testNumber: 2, partNumber: 4 });
    // titles are day-month-year
    expect(c('11-07-2026 - Holiday Rentals')).toMatchObject({ shelf: 'recent', examDate: '2026-07-11' });
    expect(c('IELTS Mock Test 2024 October Reading Practice Test 1')).toMatchObject({ shelf: 'recent', examDate: '2024-10', testNumber: 1 });
    expect(c('IELTS Listening Practice Test — April 2026 Test 2')).toMatchObject({ examDate: '2026-04' });
  });

  it('treats a standalone bank as no collection, and never invents a date', () => {
    expect(c('Theatre Studies', { book_title: 'Standalone Listening Bank', exam_date: '2026-06-12' })).toEqual({
      shelf: 'recent', collection: '', examDate: '2026-06-12',
    });
    expect(c('IELTS Listening Full Test (4 Parts · 40 Questions)')).toEqual({ shelf: 'other', collection: '' });
    expect(c('31-13-2026 - nonsense').examDate).toBeUndefined();
  });

  it('falls back to folder names', () => {
    expect(c('Holiday', { folder: 'pack/Cam 15/Test 4' })).toMatchObject({ shelf: 'cambridge', collection: 'Cambridge IELTS 15', testNumber: 4 });
  });

  it('formats dates the Vietnamese way', () => {
    expect(formatExamDate('2026-07-11')).toBe('11/07/2026');
    expect(formatExamDate('2024-10')).toBe('10/2024');
  });
});

describe('parseCatalog', () => {
  it('reads CSV with quoted commas, keyed by original_id', () => {
    const map = parseCatalog('catalog.csv', '﻿original_id,book_title,test_number,exam_date,clean_title\r\nabc,"Cambridge IELTS 9",1,,"Hello, ""World"""\r\n');
    expect(map.get('abc')).toMatchObject({ book_title: 'Cambridge IELTS 9', test_number: '1', clean_title: 'Hello, "World"' });
  });

  it('reads JSON', () => {
    expect(parseCatalog('catalog.json', '{"tests":[{"id":"a","collection":"Vol 2"}]}').get('a')?.collection).toBe('Vol 2');
  });
});

describe('import with a catalog', () => {
  it('sorts tests from a zip of zips using the catalog shipped beside them', async () => {
    const exam = {
      id: 'x1', skill: 'reading', title: '12-06-2026 - Old title',
      sections: [{ title: 'P1', passage_text: 'Text.', questions: [{ id: '1', type: 'fill_blank', question: 'A ___' }] }],
      answers: { '1': 'b' },
    };
    const inner = new JSZip();
    inner.file('test.json', JSON.stringify(exam));
    const outer = new JSZip();
    outer.file('Cam 18/x.ielts', await inner.generateAsync({ type: 'uint8array' }));
    outer.file('catalog.csv', 'original_id,book_title,test_number,exam_date,clean_title,source_url\nx1,Cambridge IELTS 18,3,,Clean title,u\n');
    const database = new OpenIeltsDatabase(`classify-${Math.random()}`);
    const scan = await scanImportedFiles([new File([await outer.generateAsync({ type: 'arraybuffer' })], 'pack-2026-12-08.zip')], { database });

    expect(scan.errors).toEqual([]);
    const [{ test }] = scan.newItems;
    expect(test.title).toBe('Clean title');
    expect(test.metadata).not.toHaveProperty('source_url');
    expect(classifyTest({ ...test.metadata, title: test.title })).toEqual({
      shelf: 'cambridge', collection: 'Cambridge IELTS 18', testNumber: 3,
    });
  });
});

describe('groupTests', () => {
  const t = (id: string, title: string, extra: object = {}) =>
    ({ id, title, skill: 'reading', metadata: {}, ...extra }) as unknown as OpenIeltsTest;

  it('orders shelves, newest book and month first, tests by number, demos last', () => {
    const groups = groupTests([
      t('demo', 'Demo', { isDemo: true }),
      t('a', 'Cambridge 9 Test 1'),
      t('b', 'Cambridge 18 Test 2'),
      t('c', 'Cambridge 18 Test 1'),
      t('d', '02-05-2026 - Old'),
      t('e', '11-07-2026 - New'),
      t('f', '12-07-2026 - Newer'),
      t('g', 'VOL 7 TEST 1'),
    ]);
    expect(groups.map((g) => [g.shelf, g.name, g.items.map((i) => i.test.id).join('')])).toEqual([
      ['cambridge', 'Cambridge IELTS 18', 'cb'],
      ['cambridge', 'Cambridge IELTS 9', 'a'],
      ['volume', 'Vol 7', 'g'],
      ['recent', 'Tháng 07/2026', 'fe'],
      ['recent', 'Tháng 05/2026', 'd'],
      ['other', 'Đề mẫu', 'demo'],
    ]);
  });
});
