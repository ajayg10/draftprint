import { describe, it, expect } from 'vitest';
import {
  createReceiptPayload,
  exportReceiptHtml,
  extractReceiptFromInput,
} from '../src/receipt';
import { verifyReceiptChain } from '../src/chain';
import type { DraftEvent, SessionMeta } from '../src/types';

describe('receipt export and round-trip verification', () => {
  it('exports a self-contained HTML receipt and round-trips cleanly', async () => {
    const meta: SessionMeta = {
      version: '1.0.0',
      sessionId: 'sess-roundtrip',
      startTimeIso: '2026-12-16T11:00:00.000Z',
    };
    const events: DraftEvent[] = [
      { i: 0, t: 50, kind: 'typed', pos: 0, del: '', ins: 'Drafting </script> safely.' },
    ];
    const finalText = 'Drafting </script> safely.';

    const payload = await createReceiptPayload({ meta, events, finalText });
    const html = exportReceiptHtml(payload);

    expect(html).toContain('Draftprint Writing Process Receipt');
    expect(html).toContain('Evidence of process, not proof of authorship');
    expect(html).not.toMatch(/https?:\/\//i);

    const extracted = extractReceiptFromInput(html);
    expect(extracted.finalText).toBe(finalText);
    expect(extracted.headHash).toBe(payload.headHash);

    const verify = await verifyReceiptChain(extracted);
    expect(verify.valid).toBe(true);
  });

  it('detects tampering inside an exported HTML receipt', async () => {
    const meta: SessionMeta = {
      version: '1.0.0',
      sessionId: 'sess-tamper',
      startTimeIso: '2026-12-16T11:05:00.000Z',
    };
    const events: DraftEvent[] = [
      { i: 0, t: 50, kind: 'typed', pos: 0, del: '', ins: 'Original text' },
    ];
    const payload = await createReceiptPayload({
      meta,
      events,
      finalText: 'Original text',
    });
    const html = exportReceiptHtml(payload).replace('Original text', 'Tampered text');
    const extracted = extractReceiptFromInput(html);
    const verify = await verifyReceiptChain(extracted);
    expect(verify.valid).toBe(false);
  });
});
