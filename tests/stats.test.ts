import { describe, it, expect } from 'vitest';
import { computeStats, formatDuration } from '../src/stats';
import { reconstructText } from '../src/ops';
import type { DraftEvent } from '../src/types';

describe('statistics computation', () => {
  it('excludes idle gaps over threshold from active time and counts pauses', () => {
    const events: DraftEvent[] = [
      { i: 0, t: 0, kind: 'typed', pos: 0, del: '', ins: 'A' },
      { i: 1, t: 200, kind: 'typed', pos: 1, del: '', ins: 'B' },
      { i: 2, t: 10200, kind: 'typed', pos: 2, del: '', ins: 'C' }, // 10s gap -> pause
      { i: 3, t: 10500, kind: 'typed', pos: 3, del: '', ins: 'D' },
    ];
    const text = reconstructText(events);
    const stats = computeStats(events, text, 5000);

    expect(stats.activeWritingTimeMs).toBe(500);
    expect(stats.sessionSpanMs).toBe(10500);
    expect(stats.pauseCount).toBe(1);
    expect(stats.medianInterKeystrokeMs).toBe(250);
    expect(stats.burstCount).toBe(2);
    expect(stats.finalWordCount).toBe(1);
    expect(stats.finalCharCount).toBe(4);
  });

  it('computes paste stats, revision ratio, and neutral summary', () => {
    const events: DraftEvent[] = [
      { i: 0, t: 0, kind: 'typed', pos: 0, del: '', ins: 'Hi ' },
      { i: 1, t: 1000, kind: 'pasted', pos: 3, del: '', ins: 'pasted block' },
      { i: 2, t: 2000, kind: 'deleted', pos: 9, del: ' block', ins: '' },
      {
        i: 3,
        t: 3000,
        kind: 'external-declared',
        pos: 9,
        del: '',
        ins: ' extra',
        note: 'Notes',
      },
    ];
    const text = reconstructText(events);
    expect(text).toBe('Hi pasted extra');

    const stats = computeStats(events, text);
    expect(stats.pasteCount).toBe(1);
    expect(stats.totalPastedChars).toBe(12);
    expect(stats.largestPasteChars).toBe(12);
    expect(stats.declaredExternalCount).toBe(1);
    expect(stats.declaredExternalChars).toBe(6);
    expect(stats.totalInsertedChars).toBe(21);
    expect(stats.totalDeletedChars).toBe(6);
    expect(stats.revisionRatio).toBe(0.29);
    expect(stats.neutralSummary).toContain('arrived by paste in 1 event');
    expect(stats.neutralSummary).toContain('declared external draft');
  });

  it('formats durations cleanly', () => {
    expect(formatDuration(450)).toBe('450 ms');
    expect(formatDuration(12000)).toBe('12s');
    expect(formatDuration(125000)).toBe('2m 5s');
  });
});
