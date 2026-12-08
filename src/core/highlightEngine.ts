import type { HighlightColor, TextHighlight } from '../types/exam';

export interface PaintSegment {
  startOffset: number;
  endOffset: number;
  highlightId: string;
  color: HighlightColor;
  note?: string;
}

/**
 * Flatten an arbitrary list of possibly overlapping `TextHighlight` ranges into
 * strictly disjoint, sorted `PaintSegment` intervals so `<mark>` tags never nest
 * or produce muddy double-opacity overlaps.
 *
 * When two highlights overlap, the more recently created highlight wins cleanly
 * over the shared character interval while preserving non-overlapping portions
 * of earlier highlights.
 */
export function resolvePaintSegments(highlights: TextHighlight[]): PaintSegment[] {
  const valid = highlights
    .filter((h) => h.endOffset > h.startOffset && h.startOffset >= 0)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  if (valid.length === 0) return [];

  const pointsSet = new Set<number>();
  for (const h of valid) {
    pointsSet.add(h.startOffset);
    pointsSet.add(h.endOffset);
  }
  const points = Array.from(pointsSet).sort((a, b) => a - b);

  const rawSegments: PaintSegment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const segStart = points[i];
    const segEnd = points[i + 1];
    if (segEnd <= segStart) continue;

    // Pick the newest highlight covering [segStart, segEnd)
    let winner: TextHighlight | null = null;
    for (let j = valid.length - 1; j >= 0; j--) {
      const h = valid[j];
      if (h.startOffset <= segStart && h.endOffset >= segEnd) {
        winner = h;
        break;
      }
    }

    if (winner) {
      const prev = rawSegments[rawSegments.length - 1];
      if (
        prev &&
        prev.endOffset === segStart &&
        prev.highlightId === winner.id
      ) {
        prev.endOffset = segEnd;
      } else {
        rawSegments.push({
          startOffset: segStart,
          endOffset: segEnd,
          highlightId: winner.id,
          color: winner.color,
          note: winner.note,
        });
      }
    }
  }

  return rawSegments;
}
