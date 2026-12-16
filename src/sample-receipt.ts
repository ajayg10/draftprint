import { reconstructText } from './ops';
import { createReceiptPayload, type ReceiptPayload } from './receipt';
import { RECEIPT_VERSION } from './thresholds';
import type { DraftEvent, SessionMeta } from './types';

/**
 * Builds a deterministic SIMULATED sample receipt from synthetic editing events
 * so reviewers and judges can test Verify + Replay without writing from scratch.
 */
export async function buildSimulatedSampleReceipt(): Promise<ReceiptPayload> {
  const meta: SessionMeta = {
    version: RECEIPT_VERSION,
    sessionId: 'sim-sample-0001',
    startTimeIso: '2026-12-16T09:00:00.000Z',
    simulated: true,
  };

  const events: DraftEvent[] = [];
  let t = 200;
  let i = 0;

  const push = (
    kind: DraftEvent['kind'],
    pos: number,
    del: string,
    ins: string,
    dt: number,
    note?: string
  ) => {
    t += dt;
    events.push({
      i: i++,
      t,
      kind,
      pos,
      del,
      ins,
      ...(note ? { note } : {}),
    });
  };

  const intro = 'Writing process matters because ';
  for (let c = 0; c < intro.length; c++) {
    push('typed', c, '', intro[c], 95 + ((c * 37) % 90));
  }

  // Pause & delete last word, then retype
  push('deleted', intro.length - 8, 'because ', '', 2400);
  const replacement = 'as much as the final draft. ';
  for (let c = 0; c < replacement.length; c++) {
    push('typed', intro.length - 8 + c, '', replacement[c], 110 + ((c * 29) % 80));
  }

  // Declared external draft from notes
  const curLen1 = reconstructText(events).length;
  push(
    'external-declared',
    curLen1,
    '',
    'Earlier notes: detectors only guess from surface fluency.',
    6500,
    'Bullet from personal study notes'
  );

  // Paste a short quote and edit it
  const curLen2 = reconstructText(events).length;
  push('typed', curLen2, '', '\n\nQuote: ', 1200);
  push(
    'pasted',
    curLen2 + 9,
    '',
    '"Process records show observable edits without claiming authorship."',
    1800
  );

  const curLen3 = reconstructText(events).length;
  push('typed', curLen3, '', '\n\nThis receipt is a SIMULATED sample.', 1400);

  const finalText = reconstructText(events);
  return createReceiptPayload({ meta, events, finalText });
}
