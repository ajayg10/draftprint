import { describe, it, expect } from 'vitest';
import {
  buildHashChain,
  canonicalJSON,
  verifyReceiptChain,
} from '../src/chain';
import type { DraftEvent, SessionMeta } from '../src/types';

describe('canonicalJSON and SHA-256 hash chain', () => {
  it('produces deterministic canonicalJSON regardless of key order and normalizes Unicode to NFC', () => {
    const a = { z: 1, a: { y: 'e\u0301', x: [true, null, 2] }, undef: undefined };
    const b = { a: { x: [true, null, 2], y: '\u00e9' }, z: 1 };
    expect(canonicalJSON(a)).toBe(canonicalJSON(b));
    expect(canonicalJSON(a)).toBe('{"a":{"x":[true,null,2],"y":"\u00e9"},"z":1}');
  });

  const meta: SessionMeta = {
    version: '1.0.0',
    sessionId: 'sess-test-001',
    startTimeIso: '2026-12-16T10:00:00.000Z',
  };

  const events: DraftEvent[] = [
    { i: 0, t: 100, kind: 'typed', pos: 0, del: '', ins: 'Hello ' },
    { i: 1, t: 250, kind: 'typed', pos: 6, del: '', ins: 'world' },
    { i: 2, t: 400, kind: 'pasted', pos: 11, del: '', ins: '!' },
  ];

  it('verifies an untampered chain', async () => {
    const chain = await buildHashChain(meta, events);
    expect(chain.receiptId).toHaveLength(12);
    expect(chain.headHash).toHaveLength(64);

    const res = await verifyReceiptChain({
      meta,
      h0: chain.h0,
      headHash: chain.headHash,
      receiptId: chain.receiptId,
      finalText: 'Hello world!',
      events,
    });
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it('fails verification when one character in finalText or event is tampered', async () => {
    const chain = await buildHashChain(meta, events);

    const badFinal = await verifyReceiptChain({
      meta,
      h0: chain.h0,
      headHash: chain.headHash,
      finalText: 'Hello world?',
      events,
    });
    expect(badFinal.valid).toBe(false);
    expect(badFinal.textMatches).toBe(false);

    const tamperedEvents = events.map((e, idx) => (idx === 1 ? { ...e, ins: 'wurld' } : e));
    const badEvent = await verifyReceiptChain({
      meta,
      h0: chain.h0,
      headHash: chain.headHash,
      finalText: 'Hello wurld!',
      events: tamperedEvents,
    });
    expect(badEvent.valid).toBe(false);
    expect(badEvent.errors.some((e) => e.includes('Head hash mismatch'))).toBe(true);
  });

  it('fails verification when one timestamp is tampered or two events are reordered', async () => {
    const chain = await buildHashChain(meta, events);

    const tamperedTime = events.map((e, idx) => (idx === 1 ? { ...e, t: 251 } : e));
    const badTime = await verifyReceiptChain({
      meta,
      h0: chain.h0,
      headHash: chain.headHash,
      finalText: 'Hello world!',
      events: tamperedTime,
    });
    expect(badTime.valid).toBe(false);

    const reordered = [events[1], events[0], events[2]];
    const badOrder = await verifyReceiptChain({
      meta,
      h0: chain.h0,
      headHash: chain.headHash,
      finalText: 'Hello world!',
      events: reordered,
    });
    expect(badOrder.valid).toBe(false);
    expect(badOrder.sequenceValid).toBe(false);
  });
});
