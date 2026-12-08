import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Highlighter, MessageSquarePlus, Trash2, X } from 'lucide-react';
import type {
  CanonicalAnswerValue,
  ExamQuestion,
  HighlightColor,
  TextHighlight,
} from '../../types/exam';
import { resolvePaintSegments } from '../../core/highlightEngine';

export interface HighlightHandlers {
  highlights: TextHighlight[];
  readOnly?: boolean;
  onAddHighlight: (hl: Omit<TextHighlight, 'id' | 'createdAt'>) => void;
  onUpdateHighlight: (id: string, patch: Partial<Pick<TextHighlight, 'color' | 'note'>>) => void;
  onDeleteHighlight: (id: string) => void;
}

/** Answer boxes mounted into `[data-gap="<question key>"]` slots of the painted HTML. */
export interface GapInputs {
  keys: string[];
  questions: ExamQuestion[];
  answers: Record<string, CanonicalAnswerValue>;
  disabled: boolean;
  onChange: (key: string, value: string) => void;
  onFocus: (key: string) => void;
}

interface HighlightablePaneProps extends HighlightHandlers {
  paneId: string;
  html: string;
  serif?: boolean;
  className?: string;
  baseClass?: string;
  gaps?: GapInputs;
}

interface PopoverState {
  mode: 'create' | 'edit';
  x: number;
  anchorTop: number;
  anchorBottom: number;
  placeBelow: boolean;
  startOffset?: number;
  endOffset?: number;
  quote?: string;
  highlightId?: string;
  color: HighlightColor;
  noteDraft: string;
  showNoteInput: boolean;
}

/**
 * Character offsets of a selection inside `container`. A selection that overshoots the pane
 * (triple-click on the last paragraph, drag past the end) is clamped to it. Answer boxes hold
 * no text nodes, so they never shift offsets.
 */
export function getSelectionOffsets(
  container: HTMLElement,
  selection: Range,
): { startOffset: number; endOffset: number; quote: string } | null {
  if (!selection.intersectsNode(container)) return null;
  const range = selection.cloneRange();
  if (!container.contains(range.startContainer)) range.setStart(container, 0);
  if (!container.contains(range.endContainer)) range.setEnd(container, container.childNodes.length);

  const before = document.createRange();
  before.setStart(container, 0);
  before.setEnd(range.startContainer, range.startOffset);

  const quote = range.toString();
  if (!quote.trim()) return null;
  const startOffset = before.toString().length;
  return { startOffset, endOffset: startOffset + quote.length, quote };
}

/**
 * Paint disjoint highlight segments onto the clean passage DOM in reverse order
 * so text-node splits never shift earlier offsets and `<mark>` tags never nest.
 */
function applyHighlightsToDom(container: HTMLElement, highlights: TextHighlight[]) {
  const paintSegments = resolvePaintSegments(highlights);
  if (paintSegments.length === 0) return;

  // Snapshot all text nodes and their character ranges once on the untouched DOM
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const textNodes: Array<{ node: Text; start: number; end: number }> = [];
  let cursor = 0;
  let current = walker.nextNode() as Text | null;
  while (current) {
    const len = current.length;
    textNodes.push({ node: current, start: cursor, end: cursor + len });
    cursor += len;
    current = walker.nextNode() as Text | null;
  }

  // Wrap intersecting slices in strictly descending offset order
  const ops: Array<{
    node: Text;
    sliceStart: number;
    sliceEnd: number;
    seg: (typeof paintSegments)[number];
  }> = [];

  for (const seg of paintSegments) {
    for (const tn of textNodes) {
      if (tn.end <= seg.startOffset) continue;
      if (tn.start >= seg.endOffset) break;
      const sliceStart = Math.max(0, seg.startOffset - tn.start);
      const sliceEnd = Math.min(tn.node.length, seg.endOffset - tn.start);
      if (sliceEnd > sliceStart) {
        ops.push({ node: tn.node, sliceStart, sliceEnd, seg });
      }
    }
  }

  // Sort reverse by (node order, sliceStart) so splitting a text node from right to left keeps left intact
  const nodeIndexMap = new Map<Text, number>();
  textNodes.forEach((tn, idx) => nodeIndexMap.set(tn.node, idx));

  ops.sort((a, b) => {
    const idxDiff = (nodeIndexMap.get(b.node) ?? 0) - (nodeIndexMap.get(a.node) ?? 0);
    if (idxDiff !== 0) return idxDiff;
    return b.sliceStart - a.sliceStart;
  });

  for (const { node, sliceStart, sliceEnd, seg } of ops) {
    // Skip whitespace-only nodes between block tags (like `\n    ` between `</p>` and `<p>`)
    const textSlice = node.nodeValue?.slice(sliceStart, sliceEnd) ?? '';
    if (!textSlice.trim() && textSlice.includes('\n')) continue;

    const range = document.createRange();
    range.setStart(node, sliceStart);
    range.setEnd(node, sliceEnd);

    const mark = document.createElement('mark');
    mark.className = `ielts-hl ielts-hl-${seg.color}${seg.note ? ' ielts-hl-has-note' : ''}`;
    mark.dataset.hlId = seg.highlightId;
    if (seg.note) {
      mark.title = `Note: ${seg.note}`;
    }

    try {
      range.surroundContents(mark);
    } catch {
      // Safe guard for unexpected DOM boundaries
    }
  }
}

const COLOR_BUTTONS: Array<{ color: HighlightColor; label: string; dotClass: string }> = [
  { color: 'yellow', label: 'Yellow', dotClass: 'bg-[#FFF08A]' },
  { color: 'green', label: 'Green', dotClass: 'bg-[#B9F1CE]' },
  { color: 'pink', label: 'Pink', dotClass: 'bg-[#FFD1DF]' },
];

export const HighlightablePane = memo(function HighlightablePane({
  paneId,
  html,
  highlights,
  readOnly = false,
  serif = false,
  className = '',
  onAddHighlight,
  onUpdateHighlight,
  onDeleteHighlight,
  baseClass = 'exam-prose',
  gaps,
}: HighlightablePaneProps) {
  const gapsRef = useRef(gaps);
  gapsRef.current = gaps;
  const contentRef = useRef<HTMLDivElement | null>(null);
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [popover, setPopover] = useState<PopoverState | null>(null);

  const paneHighlights = useMemo(
    () => highlights.filter((h) => h.paneId === paneId),
    [highlights, paneId],
  );

  // Stable value signature: prevents the 1-second exam timer from EVER touching the passage DOM
  const highlightsSignature = useMemo(
    () =>
      paneHighlights
        .map((h) => `${h.id}:${h.startOffset}:${h.endOffset}:${h.color}:${h.note ?? ''}`)
        .join('|'),
    [paneHighlights],
  );

  const lastPaintedRef = useRef<{ html: string; sig: string } | null>(null);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    if (
      lastPaintedRef.current &&
      lastPaintedRef.current.html === html &&
      lastPaintedRef.current.sig === highlightsSignature
    ) {
      return;
    }
    el.innerHTML = html;
    applyHighlightsToDom(el, paneHighlights);
    lastPaintedRef.current = { html, sig: highlightsSignature };

    el.querySelectorAll<HTMLElement>('[data-gap]').forEach((slot) => {
      const key = slot.dataset.gap!;
      if (!gapsRef.current?.keys.includes(key)) return;
      const number = gapsRef.current.questions.find((q) => q.key === key)?.displayNumber ?? key;
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'exam-gap-input';
      input.placeholder = number;
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.setAttribute('aria-label', `Answer for Question ${number}`);
      input.addEventListener('input', () => gapsRef.current?.onChange(key, input.value));
      input.addEventListener('focus', () => gapsRef.current?.onFocus(key));
      slot.appendChild(input);
    });
  }, [html, highlightsSignature, paneHighlights]);

  // Keep answer boxes in step with state without repainting the passage (focus stays put)
  useEffect(() => {
    contentRef.current?.querySelectorAll<HTMLInputElement>('[data-gap] > input').forEach((input) => {
      const value = gaps?.answers[input.parentElement!.dataset.gap!];
      const text = typeof value === 'string' ? value : '';
      if (input.value !== text) input.value = text;
      input.disabled = Boolean(gaps?.disabled);
    });
  });

  // Focus note textarea cleanly when expanded
  useEffect(() => {
    if (popover?.showNoteInput && !readOnly) {
      noteInputRef.current?.focus();
    }
  }, [popover?.showNoteInput, readOnly]);

  // Dismiss popover on outside click or Escape key
  useEffect(() => {
    if (!popover) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-hl-popover="true"]')) return;
      if (target?.closest('mark[data-hl-id]')) return;
      setPopover(null);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPopover(null);
      }
    };
    // The popover is viewport-positioned, so it would detach from its text on scroll/resize
    const handleMove = (e: Event) => {
      const target = e.target;
      if (target instanceof Element && target.closest('[data-hl-popover="true"]')) return;
      setPopover(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    document.addEventListener('scroll', handleMove, true);
    window.addEventListener('resize', handleMove);
    return () => {
      document.removeEventListener('scroll', handleMove, true);
      window.removeEventListener('resize', handleMove);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [popover]);

  const computeAnchor = (rects: DOMRectList | DOMRect[]) => {
    const list = Array.from(rects).filter((r) => r.width > 0 && r.height > 0);
    const first = list[0] ?? rects[0];
    if (!first) return { x: 16, anchorTop: 16, anchorBottom: 40, placeBelow: true };
    const last = list[list.length - 1] ?? first;

    const POPOVER_W = 280;
    const centerX = first.left + first.width / 2 - POPOVER_W / 2;
    const x = Math.max(8, Math.min(window.innerWidth - POPOVER_W - 8, centerX));

    // Flip below when there is no room above (open note box is about 170px tall)
    const placeBelow = first.top < 180;
    return { x, anchorTop: first.top, anchorBottom: last.bottom, placeBelow };
  };

  const openSelectionPopover = () => {
    if (readOnly || !contentRef.current) return false;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
    const range = sel.getRangeAt(0);
    const offsets = getSelectionOffsets(contentRef.current, range);
    if (!offsets) return false;

    const rects = range.getClientRects();
    const anchor = computeAnchor(rects.length > 0 ? rects : [range.getBoundingClientRect()]);
    setPopover({
      mode: 'create',
      ...anchor,
      startOffset: offsets.startOffset,
      endOffset: offsets.endOffset,
      quote: offsets.quote,
      color: 'yellow',
      noteDraft: '',
      showNoteInput: false,
    });
    return true;
  };

  const openMarkPopover = (markEl: HTMLElement) => {
    const hlId = markEl.dataset.hlId;
    if (!hlId) return false;
    const found = paneHighlights.find((h) => h.id === hlId);
    if (!found) return false;

    const rects = markEl.getClientRects();
    const anchor = computeAnchor(rects.length > 0 ? rects : [markEl.getBoundingClientRect()]);
    setPopover({
      mode: 'edit',
      ...anchor,
      highlightId: found.id,
      quote: found.quote,
      color: found.color,
      noteDraft: found.note ?? '',
      showNoteInput: Boolean(found.note),
    });
    return true;
  };

  // Listen on the document so a drag released outside the pane still opens the toolbar
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).tagName === 'INPUT') return;
    document.addEventListener('mouseup', () => openSelectionPopover(), { once: true });
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // Ignore click if user just completed a drag-selection
    if (window.getSelection()?.toString().trim()) return;
    const target = (e.target as HTMLElement | null)?.closest(
      'mark[data-hl-id]',
    ) as HTMLElement | null;
    if (!target) return;
    openMarkPopover(target);
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (readOnly || (e.target as HTMLElement).tagName === 'INPUT') return;
    // Right-click on selected text or existing highlight opens the official-style Highlight toolbar
    if (window.getSelection()?.toString().trim()) {
      e.preventDefault();
      openSelectionPopover();
      return;
    }
    const target = (e.target as HTMLElement | null)?.closest(
      'mark[data-hl-id]',
    ) as HTMLElement | null;
    if (target) {
      e.preventDefault();
      openMarkPopover(target);
    }
  };

  const commitCreate = (color: HighlightColor, note?: string) => {
    if (
      popover?.mode === 'create' &&
      popover.startOffset !== undefined &&
      popover.endOffset !== undefined &&
      popover.quote
    ) {
      onAddHighlight({
        paneId,
        quote: popover.quote,
        startOffset: popover.startOffset,
        endOffset: popover.endOffset,
        color,
        note: note?.trim() || undefined,
      });
    }
    window.getSelection()?.removeAllRanges();
    setPopover(null);
  };

  const commitEdit = (color: HighlightColor, note?: string) => {
    if (popover?.mode === 'edit' && popover.highlightId) {
      onUpdateHighlight(popover.highlightId, {
        color,
        note: note !== undefined ? note.trim() || undefined : undefined,
      });
    }
    setPopover(null);
  };

  const popoverStyle: React.CSSProperties | undefined = popover
    ? popover.placeBelow
      ? { left: `${popover.x}px`, top: `${popover.anchorBottom + 10}px` }
      : {
          left: `${popover.x}px`,
          top: `${Math.max(8, popover.anchorTop - 10)}px`,
          transform: 'translateY(-100%)',
        }
    : undefined;

  return (
    <div>
      <div
        ref={contentRef}
        onMouseDown={handleMouseDown}
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        className={`${baseClass} ${serif ? 'exam-prose-serif' : ''} ${className}`}
      />

      {popover && (
        <div
          data-hl-popover="true"
          style={popoverStyle}
          onMouseDown={(e) => {
            // Keep native browser text selection visible while clicking color/note buttons
            if ((e.target as HTMLElement).tagName !== 'TEXTAREA') {
              e.preventDefault();
            }
          }}
          className="fixed z-40 w-70 select-none rounded-lg border border-[#2A3647] bg-[#161D26] p-2.5 text-[#E6EDF5] shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Highlighter className="h-3.5 w-3.5 text-[#5FA0EB]" />
              {!readOnly &&
                COLOR_BUTTONS.map((btn) => (
                  <button
                    key={btn.color}
                    type="button"
                    title={`Highlight ${btn.label}`}
                    onClick={() => {
                      if (popover.mode === 'create' && !popover.showNoteInput) {
                        commitCreate(btn.color);
                      } else if (popover.mode === 'edit' && !popover.showNoteInput) {
                        commitEdit(btn.color, popover.noteDraft);
                      } else {
                        setPopover({ ...popover, color: btn.color });
                      }
                    }}
                    className={`h-5 w-5 rounded-full border-2 transition cursor-pointer ${btn.dotClass} ${
                      popover.color === btn.color
                        ? 'scale-110 border-white'
                        : 'border-transparent opacity-85 hover:opacity-100'
                    }`}
                  />
                ))}
            </div>

            <div className="flex items-center gap-1">
              {!readOnly && (
                <button
                  type="button"
                  onClick={() =>
                    setPopover({ ...popover, showNoteInput: !popover.showNoteInput })
                  }
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#5FA0EB] hover:bg-white/10 cursor-pointer"
                  title="Add or edit study note"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  <span>Note</span>
                </button>
              )}

              {!readOnly && popover.mode === 'edit' && popover.highlightId && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteHighlight(popover.highlightId!);
                    setPopover(null);
                  }}
                  className="rounded p-1 text-[#EF7467] hover:bg-white/10 cursor-pointer"
                  title="Clear highlight"
                  aria-label="Clear highlight"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setPopover(null)}
                className="rounded p-1 text-[#98A8BC] hover:bg-white/10 cursor-pointer"
                aria-label="Close highlight toolbar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {popover.showNoteInput && (
            <div className="mt-2.5 border-t border-white/10 pt-2">
              {readOnly ? (
                <p className="text-xs leading-relaxed text-[#E6EDF5]">
                  {popover.noteDraft || 'No note attached.'}
                </p>
              ) : (
                <>
                  <textarea
                    ref={noteInputRef}
                    rows={2}
                    value={popover.noteDraft}
                    onChange={(e) => setPopover({ ...popover, noteDraft: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        if (popover.mode === 'create') {
                          commitCreate(popover.color, popover.noteDraft);
                        } else {
                          commitEdit(popover.color, popover.noteDraft);
                        }
                      }
                    }}
                    placeholder="Add a short note (Enter to save)..."
                    className="w-full rounded border border-white/20 bg-[#0F141B] p-1.5 text-xs text-white placeholder:text-[#8495AA] focus:border-[#5FA0EB] focus:outline-none"
                  />
                  <div className="mt-1.5 flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        popover.mode === 'create'
                          ? commitCreate(popover.color, popover.noteDraft)
                          : commitEdit(popover.color, popover.noteDraft)
                      }
                      className="rounded bg-[#5FA0EB] px-2.5 py-1 text-[11px] font-semibold text-[#0B121A] hover:opacity-90 cursor-pointer"
                    >
                      Save Note
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
