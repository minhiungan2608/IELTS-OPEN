import { describe, expect, it } from 'vitest';
import { resolvePaintSegments } from '../core/highlightEngine';
import type { TextHighlight } from '../types/exam';

function makeHl(
  id: string,
  startOffset: number,
  endOffset: number,
  color: 'yellow' | 'green' | 'pink',
  createdAt: string,
  note?: string,
): TextHighlight {
  return {
    id,
    paneId: 'reading-passage-1',
    quote: 'sample',
    startOffset,
    endOffset,
    color,
    note,
    createdAt,
  };
}

describe('highlightEngine.resolvePaintSegments', () => {
  it('keeps disjoint highlights cleanly ordered', () => {
    const segs = resolvePaintSegments([
      makeHl('h2', 40, 55, 'green', '2026-01-01T00:00:02Z'),
      makeHl('h1', 10, 25, 'yellow', '2026-01-01T00:00:01Z'),
    ]);

    expect(segs).toEqual([
      { startOffset: 10, endOffset: 25, highlightId: 'h1', color: 'yellow', note: undefined },
      { startOffset: 40, endOffset: 55, highlightId: 'h2', color: 'green', note: undefined },
    ]);
  });

  it('flattens partially overlapping highlights so newest wins cleanly with zero nesting', () => {
    const segs = resolvePaintSegments([
      makeHl('h1', 10, 30, 'yellow', '2026-01-01T00:00:01Z'),
      makeHl('h2', 20, 45, 'pink', '2026-01-01T00:00:02Z', 'key clue'),
    ]);

    expect(segs).toEqual([
      { startOffset: 10, endOffset: 20, highlightId: 'h1', color: 'yellow', note: undefined },
      { startOffset: 20, endOffset: 45, highlightId: 'h2', color: 'pink', note: 'key clue' },
    ]);
  });

  it('splits an outer highlight cleanly around an inner nested highlight', () => {
    const segs = resolvePaintSegments([
      makeHl('outer', 5, 50, 'yellow', '2026-01-01T00:00:01Z'),
      makeHl('inner', 15, 25, 'green', '2026-01-01T00:00:02Z'),
    ]);

    expect(segs).toEqual([
      { startOffset: 5, endOffset: 15, highlightId: 'outer', color: 'yellow', note: undefined },
      { startOffset: 15, endOffset: 25, highlightId: 'inner', color: 'green', note: undefined },
      { startOffset: 25, endOffset: 50, highlightId: 'outer', color: 'yellow', note: undefined },
    ]);
  });
});
