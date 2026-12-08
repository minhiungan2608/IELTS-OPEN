import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OpenIeltsDatabase, getTestMediaBlobs } from '../core/db';
import { gradeExamAttempt } from '../core/grading';
import {
  DEMO_LISTENING_ID,
  DEMO_READING_ID,
  createDemoListeningTest,
  createDemoReadingTest,
  ensureDemoTestsSeeded,
} from '../data/demoTests';

describe('built-in demo exams', () => {
  let testDb: OpenIeltsDatabase;

  beforeEach(() => {
    testDb = new OpenIeltsDatabase(`DemoSeedDB_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('seeds both original demo exams (Reading + Listening with playable offline WAV Blobs)', async () => {
    await ensureDemoTestsSeeded(testDb);
    const reading = await testDb.tests.get(DEMO_READING_ID);
    const listening = await testDb.tests.get(DEMO_LISTENING_ID);

    expect(reading).toBeDefined();
    expect(reading?.skill).toBe('reading');
    expect(reading?.sections[0].questions).toHaveLength(12);

    expect(listening).toBeDefined();
    expect(listening?.skill).toBe('listening');
    expect(listening?.sections).toHaveLength(2);
    expect(listening?.sections[0].transcript).toContain('Caldwell');

    const listeningBlobs = await getTestMediaBlobs(DEMO_LISTENING_ID, testDb);
    expect(listeningBlobs).toHaveLength(2);
    expect(listeningBlobs[0].mediaType).toBe('audio');
    expect(listeningBlobs[0].contentType).toContain('wav');
    expect(listeningBlobs[0].sizeBytes).toBeGreaterThan(10000);
  });

  it('grades perfect answers on the Demo Reading exam to Band 9.0', () => {
    const demo = createDemoReadingTest();
    const result = gradeExamAttempt(demo, {
      '1': 'FALSE',
      '2': 'TRUE',
      '3': 'NOT GIVEN',
      '4': 'TRUE',
      '5': 'oak pilings',
      '6': 'head',
      '7': '4-5',
      '8': 'pine tar',
      '9': 'C',
      '10': 'B',
      '11': 'B',
      '12': ['B', 'A'],
    });

    expect(result.correctCount).toBe(12);
    expect(result.gradableCount).toBe(12);
    expect(result.bandScore).toBe(9.0);
    expect(result.isScaledPartial).toBe(true);
  });

  it('grades perfect answers on the Demo Listening exam to Band 9.0', () => {
    const { test } = createDemoListeningTest();
    const result = gradeExamAttempt(test, {
      '1': 'caldwell',
      '2': '18',
      '3': '10:15',
      '4': 'north',
      '5': 'pavilion',
      '6': 'B',
      '7': 'A',
      '8': 'B',
      '9': 'C',
      '10': ['C', 'A'],
    });

    expect(result.correctCount).toBe(10);
    expect(result.gradableCount).toBe(10);
    expect(result.bandScore).toBe(9.0);
    expect(result.isScaledPartial).toBe(true);
  });
});
