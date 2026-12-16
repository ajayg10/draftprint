import type { DraftEvent, OpKind, ProvenanceOrigin } from './types';

export interface ProvenanceSegment {
  origin: ProvenanceOrigin;
  length: number;
}

export interface AnnotatedSpan {
  text: string;
  origin: ProvenanceOrigin;
}

export interface ProvenanceBreakdown {
  totalChars: number;
  byOrigin: Record<ProvenanceOrigin, { chars: number; percent: number }>;
}

const ALL_ORIGINS: readonly ProvenanceOrigin[] = [
  'typed',
  'pasted',
  'dropped',
  'assisted',
  'restored-by-undo',
  'declared-external',
];

export function mapOpKindToOrigin(kind: OpKind): ProvenanceOrigin | null {
  switch (kind) {
    case 'typed':
      return 'typed';
    case 'pasted':
      return 'pasted';
    case 'dropped':
      return 'dropped';
    case 'assisted':
      return 'assisted';
    case 'undo':
    case 'redo':
      return 'restored-by-undo';
    case 'external-declared':
      return 'declared-external';
    case 'deleted':
    case 'cut':
    case 'session-resumed':
      return null;
  }
}

function mergeSegments(segments: ProvenanceSegment[]): ProvenanceSegment[] {
  const merged: ProvenanceSegment[] = [];
  for (const seg of segments) {
    if (seg.length <= 0) continue;
    const last = merged[merged.length - 1];
    if (last && last.origin === seg.origin) {
      last.length += seg.length;
    } else {
      merged.push({ origin: seg.origin, length: seg.length });
    }
  }
  return merged;
}

/**
 * Applies a single DraftEvent to a run-length provenance segment list.
 * Returns a new merged segment array.
 */
export function applyProvenanceOp(
  segments: readonly ProvenanceSegment[],
  op: Pick<DraftEvent, 'kind' | 'pos' | 'del' | 'ins'>
): ProvenanceSegment[] {
  if (op.kind === 'session-resumed' || (op.del.length === 0 && op.ins.length === 0)) {
    return segments.map((s) => ({ ...s }));
  }

  const next: ProvenanceSegment[] = [];
  let cursor = 0;
  const delStart = op.pos;
  const delEnd = op.pos + op.del.length;
  let inserted = false;

  const insertOrigin = op.ins.length > 0 ? mapOpKindToOrigin(op.kind) ?? 'typed' : null;

  for (const seg of segments) {
    const segStart = cursor;
    const segEnd = cursor + seg.length;
    cursor = segEnd;

    if (segEnd <= delStart) {
      // Completely before edit
      next.push({ ...seg });
      continue;
    }

    if (segStart >= delEnd) {
      // Completely after edit; insert new text right before first post-edit segment
      if (!inserted && insertOrigin && op.ins.length > 0) {
        next.push({ origin: insertOrigin, length: op.ins.length });
        inserted = true;
      }
      next.push({ ...seg });
      continue;
    }

    // Overlaps [delStart, delEnd)
    const keepBefore = Math.max(0, delStart - segStart);
    if (keepBefore > 0) {
      next.push({ origin: seg.origin, length: keepBefore });
    }

    if (!inserted && insertOrigin && op.ins.length > 0) {
      next.push({ origin: insertOrigin, length: op.ins.length });
      inserted = true;
    }

    const keepAfter = Math.max(0, segEnd - delEnd);
    if (keepAfter > 0) {
      next.push({ origin: seg.origin, length: keepAfter });
    }
  }

  if (!inserted && insertOrigin && op.ins.length > 0) {
    next.push({ origin: insertOrigin, length: op.ins.length });
  }

  return mergeSegments(next);
}

export function computeProvenanceSegments(events: readonly DraftEvent[]): ProvenanceSegment[] {
  let segments: ProvenanceSegment[] = [];
  for (const ev of events) {
    segments = applyProvenanceOp(segments, ev);
  }
  return segments;
}

export function computeProvenanceBreakdown(
  segments: readonly ProvenanceSegment[]
): ProvenanceBreakdown {
  const counts: Record<ProvenanceOrigin, number> = {
    typed: 0,
    pasted: 0,
    dropped: 0,
    assisted: 0,
    'restored-by-undo': 0,
    'declared-external': 0,
  };

  let totalChars = 0;
  for (const seg of segments) {
    counts[seg.origin] += seg.length;
    totalChars += seg.length;
  }

  const byOrigin = {} as Record<ProvenanceOrigin, { chars: number; percent: number }>;
  for (const origin of ALL_ORIGINS) {
    const chars = counts[origin];
    const percent = totalChars > 0 ? Math.round((chars / totalChars) * 1000) / 10 : 0;
    byOrigin[origin] = { chars, percent };
  }

  return { totalChars, byOrigin };
}

export function buildAnnotatedSpans(
  text: string,
  segments: readonly ProvenanceSegment[]
): AnnotatedSpan[] {
  const spans: AnnotatedSpan[] = [];
  let offset = 0;
  for (const seg of segments) {
    if (offset >= text.length) break;
    const slice = text.slice(offset, offset + seg.length);
    if (slice.length > 0) {
      spans.push({ text: slice, origin: seg.origin });
      offset += slice.length;
    }
  }
  if (offset < text.length) {
    spans.push({ text: text.slice(offset), origin: 'typed' });
  }
  return spans;
}
