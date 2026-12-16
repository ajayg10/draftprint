import { describe, it, expect } from 'vitest';
import { computeReplaySnapshot, ReplayViewer } from '../src/replay';
import { buildSimulatedSampleReceipt } from '../src/sample-receipt';
import { verifyReceiptChain } from '../src/chain';
import type { DraftEvent } from '../src/types';

describe('replay viewer and simulated sample receipt', () => {
  it('computes replay snapshots at any point in the timeline', () => {
    const events: DraftEvent[] = [
      { i: 0, t: 100, kind: 'typed', pos: 0, del: '', ins: 'Hello ' },
      { i: 1, t: 300, kind: 'pasted', pos: 6, del: '', ins: 'world' },
      { i: 2, t: 500, kind: 'deleted', pos: 5, del: ' world', ins: '' },
    ];

    const s0 = computeReplaySnapshot(events, 0);
    expect(s0.text).toBe('');
    expect(s0.spans).toEqual([]);

    const s2 = computeReplaySnapshot(events, 2);
    expect(s2.text).toBe('Hello world');
    expect(s2.spans).toEqual([
      { text: 'Hello ', origin: 'typed' },
      { text: 'world', origin: 'pasted' },
    ]);

    const s3 = computeReplaySnapshot(events, 3);
    expect(s3.text).toBe('Hello');
    expect(s3.spans).toEqual([{ text: 'Hello', origin: 'typed' }]);
  });

  it('renders ReplayViewer DOM and updates on scrubber change', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const events: DraftEvent[] = [
      { i: 0, t: 100, kind: 'typed', pos: 0, del: '', ins: 'Abc' },
      { i: 1, t: 200, kind: 'pasted', pos: 3, del: '', ins: 'XYZ' },
    ];
    const viewer = new ReplayViewer(container, events);
    const stage = container.querySelector('.dp-replay-stage') as HTMLElement;
    expect(stage.textContent).toBe('AbcXYZ');

    viewer.renderAt(1);
    expect(stage.textContent).toBe('Abc');
    viewer.destroy();
    container.remove();
  });

  it('generates a valid SIMULATED sample receipt that passes chain verification', async () => {
    const sample = await buildSimulatedSampleReceipt();
    expect(sample.meta.simulated).toBe(true);
    expect(sample.finalText).toContain('SIMULATED sample');
    const check = await verifyReceiptChain(sample);
    expect(check.valid).toBe(true);
  });
});
