import { describe, it, expect } from 'vitest';
import {
  applyProvenanceOp,
  computeProvenanceBreakdown,
  computeProvenanceSegments,
  buildAnnotatedSpans,
} from '../src/provenance';
import { reconstructText } from '../src/ops';
import type { DraftEvent } from '../src/types';

describe('provenance tracking', () => {
  it('handles paste then partial deletion of pasted text', () => {
    const events: DraftEvent[] = [
      { i: 0, t: 100, kind: 'typed', pos: 0, del: '', ins: 'Intro: ' },
      { i: 1, t: 200, kind: 'pasted', pos: 7, del: '', ins: 'alpha beta gamma' },
      { i: 2, t: 300, kind: 'deleted', pos: 13, del: 'beta ', ins: '' },
    ];

    const text = reconstructText(events);
    expect(text).toBe('Intro: alpha gamma');

    const segments = computeProvenanceSegments(events);
    expect(segments).toEqual([
      { origin: 'typed', length: 7 },
      { origin: 'pasted', length: 11 },
    ]);

    const breakdown = computeProvenanceBreakdown(segments);
    expect(breakdown.totalChars).toBe(18);
    expect(breakdown.byOrigin.typed.chars).toBe(7);
    expect(breakdown.byOrigin.pasted.chars).toBe(11);
  });

  it('handles pasting into the middle of typed text', () => {
    const events: DraftEvent[] = [
      { i: 0, t: 100, kind: 'typed', pos: 0, del: '', ins: 'Hello world' },
      { i: 1, t: 200, kind: 'pasted', pos: 6, del: '', ins: 'brave new ' },
    ];

    const text = reconstructText(events);
    expect(text).toBe('Hello brave new world');

    const segments = computeProvenanceSegments(events);
    expect(segments).toEqual([
      { origin: 'typed', length: 6 },
      { origin: 'pasted', length: 10 },
      { origin: 'typed', length: 5 },
    ]);

    const spans = buildAnnotatedSpans(text, segments);
    expect(spans).toEqual([
      { text: 'Hello ', origin: 'typed' },
      { text: 'brave new ', origin: 'pasted' },
      { text: 'world', origin: 'typed' },
    ]);
  });

  it('tracks undo of a deletion as restored-by-undo', () => {
    const events: DraftEvent[] = [
      { i: 0, t: 100, kind: 'typed', pos: 0, del: '', ins: 'Keep me' },
      { i: 1, t: 200, kind: 'deleted', pos: 4, del: ' me', ins: '' },
      { i: 2, t: 300, kind: 'undo', pos: 4, del: '', ins: ' me' },
    ];

    const text = reconstructText(events);
    expect(text).toBe('Keep me');

    const segments = computeProvenanceSegments(events);
    expect(segments).toEqual([
      { origin: 'typed', length: 4 },
      { origin: 'restored-by-undo', length: 3 },
    ]);
  });

  it('tracks large paste followed by heavy rewriting', () => {
    const events: DraftEvent[] = [
      { i: 0, t: 100, kind: 'pasted', pos: 0, del: '', ins: 'The quick brown fox jumps.' },
      { i: 1, t: 200, kind: 'deleted', pos: 4, del: 'quick brown ', ins: '' },
      { i: 2, t: 300, kind: 'typed', pos: 4, del: '', ins: 'red ' },
      { i: 3, t: 400, kind: 'assisted', pos: 12, del: 'jumps', ins: 'leaps' },
      { i: 4, t: 500, kind: 'external-declared', pos: 18, del: '', ins: ' Notes.', note: 'Outline' },
    ];

    const text = reconstructText(events);
    expect(text).toBe('The red fox leaps. Notes.');

    const segments = computeProvenanceSegments(events);
    const spans = buildAnnotatedSpans(text, segments);
    expect(spans).toEqual([
      { text: 'The ', origin: 'pasted' },
      { text: 'red ', origin: 'typed' },
      { text: 'fox ', origin: 'pasted' },
      { text: 'leaps', origin: 'assisted' },
      { text: '.', origin: 'pasted' },
      { text: ' Notes.', origin: 'declared-external' },
    ]);

    const breakdown = computeProvenanceBreakdown(segments);
    expect(breakdown.totalChars).toBe(text.length);
    expect(breakdown.byOrigin.pasted.chars).toBe(9);
    expect(breakdown.byOrigin.typed.chars).toBe(4);
    expect(breakdown.byOrigin.assisted.chars).toBe(5);
    expect(breakdown.byOrigin['declared-external'].chars).toBe(7);
  });

  it('ignores session-resumed events without mutating segments', () => {
    const initial = [{ origin: 'typed' as const, length: 5 }];
    const next = applyProvenanceOp(initial, {
      kind: 'session-resumed',
      pos: 0,
      del: '',
      ins: '',
    });
    expect(next).toEqual(initial);
  });
});
