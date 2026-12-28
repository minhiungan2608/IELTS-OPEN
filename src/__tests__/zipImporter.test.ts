import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OpenIeltsDatabase, getTestMediaBlobs } from '../core/db';
import { commitImportScan, importFailureReason, scanImportedFiles } from '../core/zipImporter';

function makeJsonFile(name: string, obj: unknown): File {
  return new File([JSON.stringify(obj)], name, { type: 'application/json' });
}

async function makeZipFile(
  name: string,
  entries: Record<string, string | Uint8Array>,
): Promise<File> {
  const zip = new JSZip();
  for (const [path, data] of Object.entries(entries)) {
    zip.file(path, data);
  }
  const u8 = await zip.generateAsync({ type: 'uint8array' });
  const copy = new Uint8Array(u8.byteLength);
  copy.set(u8);
  return new File([copy.buffer], name, { type: 'application/zip' });
}

describe('zipImporter', () => {
  let testDb: OpenIeltsDatabase;

  beforeEach(() => {
    testDb = new OpenIeltsDatabase(`TestRunnerDB_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('imports a single Reading .json cleanly and detects duplicates on re-import', async () => {
    const file = makeJsonFile('reading-01.json', {
      id: 'unit-r-1',
      skill: 'reading',
      title: 'Urban Green Corridors',
      sections: [
        {
          section_number: 1,
          title: 'Passage 1',
          passage_text: 'Cities across temperate regions are planting shaded corridors.',
          questions: [{ number: 1, question_type: 'tfng', prompt: 'Trees reduce heat.' }],
        },
      ],
      answers: { '1': 'TRUE' },
    });

    const scan1 = await scanImportedFiles([file], { database: testDb });
    expect(scan1.errors).toHaveLength(0);
    expect(scan1.newItems).toHaveLength(1);
    expect(scan1.duplicates).toHaveLength(0);

    const saved1 = await commitImportScan(scan1, 'skip', { database: testDb });
    expect(saved1.savedTests).toHaveLength(1);

    // Re-importing the exact same exam should trigger smart duplicate detection
    const scan2 = await scanImportedFiles([file], { database: testDb });
    expect(scan2.newItems).toHaveLength(0);
    expect(scan2.duplicates).toHaveLength(1);
    expect(scan2.duplicates[0].matchReason).toBe('same_id');

    const skipRes = await commitImportScan(scan2, 'skip', { database: testDb });
    expect(skipRes.savedTests).toHaveLength(0);
    expect(skipRes.skippedCount).toBe(1);

    const overwriteRes = await commitImportScan(scan2, 'overwrite', { database: testDb });
    expect(overwriteRes.savedTests).toHaveLength(1);
  });

  it('imports a Listening .ielts archive with MP3 audio and stores media Blobs in IndexedDB', async () => {
    const fakeMp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]);
    const archive = await makeZipFile('listening-pack.ielts', {
      'test.json': JSON.stringify({
        id: 'unit-l-1',
        skill: 'listening',
        title: 'Museum Orientation Audio',
        sections: [
          {
            sectionNumber: 1,
            title: 'Part 1',
            audioPath: 'media/part1.mp3',
            transcript: 'Welcome to the civic gallery.',
            questions: [{ number: 1, kind: 'fill_blank', prompt: 'Opening hour: ___ AM' }],
          },
        ],
        answers: { '1': '9' },
      }),
      'media/part1.mp3': fakeMp3,
    });

    const scan = await scanImportedFiles([archive], { database: testDb });
    expect(scan.errors).toHaveLength(0);
    expect(scan.newItems).toHaveLength(1);
    expect(scan.newItems[0].mediaBlobs).toHaveLength(1);
    expect(scan.newItems[0].mediaBlobs[0].relativePath).toBe('media/part1.mp3');

    await commitImportScan(scan, 'overwrite', { database: testDb });
    const storedBlobs = await getTestMediaBlobs('unit-l-1', testDb);
    expect(storedBlobs).toHaveLength(1);
    expect(storedBlobs[0].mediaType).toBe('audio');
    expect(storedBlobs[0].sizeBytes).toBe(fakeMp3.byteLength);
  });

  it('keeps stored audio when an update brings only the picture, and drops files no longer used', async () => {
    const exam = (extra: object) => JSON.stringify({
      id: 'unit-l-2', skill: 'listening', title: 'Map Test', answers: { '1': 'A' },
      sections: [{ sectionNumber: 1, title: 'Part 1', audioPath: '/media/a.mp3', passageHtml: '<p><img src="media/fig.png"></p>',
        questions: [{ number: 1, kind: 'fill_blank', prompt: 'Room: ___' }], ...extra }],
    });
    const mp3 = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const first = await makeZipFile('a.zip', { 'test.json': exam({ image_paths: ['media/old.png'] }), 'media/a.mp3': mp3, 'media/old.png': png, 'media/fig.png': png });
    await commitImportScan(await scanImportedFiles([first], { database: testDb }), 'overwrite', { database: testDb });
    const second = await makeZipFile('b.zip', { 'test.json': exam({ image_paths: ['media/map.png'] }), 'media/map.png': png });
    await commitImportScan(await scanImportedFiles([second], { database: testDb }), 'overwrite', { database: testDb });
    const paths = (await getTestMediaBlobs('unit-l-2', testDb)).map((b) => b.relativePath).sort();
    expect(paths).toEqual(['media/a.mp3', 'media/fig.png', 'media/map.png']);
  });

  it('explains a full disk in plain words', () => {
    expect(importFailureReason(new DOMException('x', 'QuotaExceededError'))).toMatch(/hết chỗ lưu/);
    expect(importFailureReason(new Error('bad zip'))).toBe('bad zip');
  });

  it('imports a bulk .zip with Reading & Listening while cleanly skipping Writing/Speaking and flagging bad extensions', async () => {
    const fakeMp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]);
    const bulkZip = await makeZipFile('bulk-pack.zip', {
      'read-1/test.json': JSON.stringify({
        id: 'bulk-r-1',
        skill: 'reading',
        title: 'Maritime Cartography',
        sections: [
          {
            sectionNumber: 1,
            title: 'Passage 1',
            passageText: 'Early navigators charted coastlines with magnetic compasses.',
            questions: [{ number: 1, kind: 'tfng', prompt: 'Compasses were used.' }],
          },
        ],
        answers: { '1': 'TRUE' },
      }),
      'lis-1/test.json': JSON.stringify({
        id: 'bulk-l-1',
        skill: 'listening',
        title: 'Campus Library Orientation',
        sections: [
          {
            sectionNumber: 1,
            title: 'Part 1',
            audioPath: 'media/campus.mp3',
            questions: [{ number: 1, kind: 'fill_blank', prompt: 'Desk floor: ___' }],
          },
        ],
        answers: { '1': '2' },
      }),
      'lis-1/media/campus.mp3': fakeMp3,
      'writing-ignored/test.json': JSON.stringify({
        id: 'bulk-w-1',
        skill: 'writing',
        title: 'Skipped Essay',
        sections: [{ sectionNumber: 1, title: 'Task 2', questions: [] }],
      }),
    });

    const badPdf = new File(['%PDF-1.7'], 'notes.pdf', { type: 'application/pdf' });
    const scan = await scanImportedFiles([bulkZip, badPdf], { database: testDb });

    expect(scan.newItems).toHaveLength(2);
    expect(scan.skippedUnsupportedSkills).toBe(1);
    expect(scan.errors).toHaveLength(1);
    expect(scan.errors[0].fileName).toBe('notes.pdf');
    expect(scan.errors[0].reason).toMatch(/unsupported/i);
  });
});
