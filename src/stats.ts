import { BURST_GAP_MS, DEFAULT_IDLE_THRESHOLD_MS } from './thresholds';
import {
  computeProvenanceBreakdown,
  computeProvenanceSegments,
  type ProvenanceBreakdown,
} from './provenance';
import type { DraftEvent } from './types';

export interface DraftStats {
  eventCount: number;
  activeWritingTimeMs: number;
  sessionSpanMs: number;
  idleThresholdMs: number;
  finalWordCount: number;
  finalCharCount: number;
  provenance: ProvenanceBreakdown;
  pasteCount: number;
  totalPastedChars: number;
  largestPasteChars: number;
  declaredExternalCount: number;
  declaredExternalChars: number;
  totalInsertedChars: number;
  totalDeletedChars: number;
  revisionRatio: number;
  pauseCount: number;
  medianInterKeystrokeMs: number | null;
  burstCount: number;
  meanBurstChars: number;
  neutralSummary: string;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs === 0) return `${mins}m ${secs}s`;
  return `${hrs}h ${remMins}m`;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
  return Math.round(sorted[mid]);
}

export function computeStats(
  events: readonly DraftEvent[],
  finalText: string,
  idleThresholdMs = DEFAULT_IDLE_THRESHOLD_MS
): DraftStats {
  const segments = computeProvenanceSegments(events);
  const provenance = computeProvenanceBreakdown(segments);

  const finalCharCount = finalText.length;
  const trimmed = finalText.trim();
  const finalWordCount = trimmed ? trimmed.split(/\s+/).length : 0;

  let activeWritingTimeMs = 0;
  let pauseCount = 0;
  let pasteCount = 0;
  let totalPastedChars = 0;
  let largestPasteChars = 0;
  let declaredExternalCount = 0;
  let declaredExternalChars = 0;
  let totalInsertedChars = 0;
  let totalDeletedChars = 0;

  const typedIntervals: number[] = [];
  let lastTypedTime: number | null = null;
  let burstCount = 0;
  let currentBurstChars = 0;
  const burstSizes: number[] = [];

  let prevEventTime: number | null = null;

  for (const ev of events) {
    if (ev.kind === 'session-resumed') {
      prevEventTime = ev.t;
      continue;
    }

    if (prevEventTime !== null) {
      const delta = Math.max(0, ev.t - prevEventTime);
      if (delta <= idleThresholdMs) {
        activeWritingTimeMs += delta;
      } else {
        pauseCount++;
      }
    }
    prevEventTime = ev.t;

    totalInsertedChars += ev.ins.length;
    totalDeletedChars += ev.del.length;

    if (ev.kind === 'pasted') {
      pasteCount++;
      totalPastedChars += ev.ins.length;
      if (ev.ins.length > largestPasteChars) {
        largestPasteChars = ev.ins.length;
      }
    } else if (ev.kind === 'external-declared') {
      declaredExternalCount++;
      declaredExternalChars += ev.ins.length;
    }

    if (ev.kind === 'typed') {
      if (lastTypedTime === null) {
        burstCount = 1;
        currentBurstChars = ev.ins.length;
      } else {
        const typedDelta = Math.max(0, ev.t - lastTypedTime);
        if (typedDelta <= idleThresholdMs && typedDelta > 0) {
          typedIntervals.push(typedDelta);
        }
        if (typedDelta >= BURST_GAP_MS) {
          burstSizes.push(currentBurstChars);
          burstCount++;
          currentBurstChars = ev.ins.length;
        } else {
          currentBurstChars += ev.ins.length;
        }
      }
      lastTypedTime = ev.t;
    }
  }

  if (burstCount > 0) {
    burstSizes.push(currentBurstChars);
  }

  const sessionSpanMs =
    events.length > 0 ? Math.max(0, events[events.length - 1].t - events[0].t) : 0;

  const revisionRatio =
    totalInsertedChars > 0
      ? Math.round((totalDeletedChars / totalInsertedChars) * 100) / 100
      : 0;

  const medianInterKeystrokeMs = median(typedIntervals);
  const meanBurstChars =
    burstSizes.length > 0
      ? Math.round(burstSizes.reduce((a, b) => a + b, 0) / burstSizes.length)
      : 0;

  const neutralSummary = buildNeutralSummary({
    finalCharCount,
    provenance,
    pasteCount,
    largestPasteChars,
    declaredExternalCount,
    activeWritingTimeMs,
  });

  return {
    eventCount: events.length,
    activeWritingTimeMs,
    sessionSpanMs,
    idleThresholdMs,
    finalWordCount,
    finalCharCount,
    provenance,
    pasteCount,
    totalPastedChars,
    largestPasteChars,
    declaredExternalCount,
    declaredExternalChars,
    totalInsertedChars,
    totalDeletedChars,
    revisionRatio,
    pauseCount,
    medianInterKeystrokeMs,
    burstCount,
    meanBurstChars,
    neutralSummary,
  };
}

function buildNeutralSummary(params: {
  finalCharCount: number;
  provenance: ProvenanceBreakdown;
  pasteCount: number;
  largestPasteChars: number;
  declaredExternalCount: number;
  activeWritingTimeMs: number;
}): string {
  const {
    finalCharCount,
    provenance,
    pasteCount,
    largestPasteChars,
    declaredExternalCount,
    activeWritingTimeMs,
  } = params;

  if (finalCharCount === 0) {
    return 'No surviving text recorded in this session yet.';
  }

  const pastedPct = Math.round(provenance.byOrigin.pasted.percent);
  const declaredPct = Math.round(provenance.byOrigin['declared-external'].percent);
  const typedPct = Math.round(provenance.byOrigin.typed.percent);

  const parts: string[] = [];
  if (pasteCount > 0) {
    parts.push(
      `${pastedPct}% of the final text arrived by paste in ${pasteCount} event${
        pasteCount === 1 ? '' : 's'
      } (largest paste: ${largestPasteChars} chars).`
    );
  } else {
    parts.push(
      `${typedPct}% of the final text was typed directly in the editor across ${formatDuration(
        activeWritingTimeMs
      )} of active writing time.`
    );
  }

  if (declaredExternalCount > 0) {
    parts.push(
      `${declaredPct}% was inserted via declared external draft (${declaredExternalCount} event${
        declaredExternalCount === 1 ? '' : 's'
      }, declared by writer).`
    );
  }

  return parts.join(' ');
}
