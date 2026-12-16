import { applyOp } from './ops';
import {
  applyProvenanceOp,
  buildAnnotatedSpans,
  type AnnotatedSpan,
  type ProvenanceSegment,
} from './provenance';
import { REPLAY_SPEEDS } from './thresholds';
import type { DraftEvent, ProvenanceOrigin } from './types';

export interface ReplaySnapshot {
  eventCount: number;
  totalEvents: number;
  timestampMs: number;
  text: string;
  spans: AnnotatedSpan[];
  currentEvent: DraftEvent | null;
}

export function computeReplaySnapshot(
  events: readonly DraftEvent[],
  count: number
): ReplaySnapshot {
  const clamped = Math.max(0, Math.min(count, events.length));
  let text = '';
  let segments: ProvenanceSegment[] = [];

  for (let i = 0; i < clamped; i++) {
    const ev = events[i];
    text = applyOp(text, ev);
    segments = applyProvenanceOp(segments, ev);
  }

  return {
    eventCount: clamped,
    totalEvents: events.length,
    timestampMs: clamped > 0 ? events[clamped - 1].t : 0,
    text,
    spans: buildAnnotatedSpans(text, segments),
    currentEvent: clamped > 0 ? events[clamped - 1] : null,
  };
}

const ORIGIN_LABELS: Record<ProvenanceOrigin, string> = {
  typed: 'Typed',
  pasted: 'Pasted',
  dropped: 'Dropped',
  assisted: 'Assisted/Autocorrect',
  'restored-by-undo': 'Restored by undo',
  'declared-external': 'Declared external (unverified)',
};

export class ReplayViewer {
  private readonly root: HTMLElement;
  private events: readonly DraftEvent[];
  private currentCount = 0;
  private timer: number | null = null;
  private speed = 1;

  private scrubber!: HTMLInputElement;
  private playBtn!: HTMLButtonElement;
  private prevBtn!: HTMLButtonElement;
  private nextBtn!: HTMLButtonElement;
  private speedSel!: HTMLSelectElement;
  private statusEl!: HTMLElement;
  private stageEl!: HTMLElement;

  constructor(root: HTMLElement, events: readonly DraftEvent[] = []) {
    this.root = root;
    this.events = events;
    this.buildDom();
    this.setEvents(events);
  }

  private buildDom(): void {
    this.root.innerHTML = '';

    const legend = document.createElement('div');
    legend.className = 'dp-legend';
    legend.setAttribute('aria-label', 'Provenance color and underline legend');
    legend.innerHTML = `
      <span class="dp-badge prov-typed">Typed (solid underline)</span>
      <span class="dp-badge prov-pasted">Pasted (dashed underline)</span>
      <span class="dp-badge prov-assisted">Assisted (dotted underline)</span>
      <span class="dp-badge prov-restored-by-undo">Restored by undo (double underline)</span>
      <span class="dp-badge prov-declared-external">Declared external, unverified (amber dashed)</span>
    `;

    const controls = document.createElement('div');
    controls.className = 'dp-replay-controls';

    this.playBtn = document.createElement('button');
    this.playBtn.type = 'button';
    this.playBtn.className = 'dp-btn dp-btn-secondary';
    this.playBtn.textContent = 'Play';

    this.prevBtn = document.createElement('button');
    this.prevBtn.type = 'button';
    this.prevBtn.className = 'dp-btn dp-btn-secondary';
    this.prevBtn.textContent = 'Prev';
    this.prevBtn.setAttribute('aria-label', 'Previous event');

    this.nextBtn = document.createElement('button');
    this.nextBtn.type = 'button';
    this.nextBtn.className = 'dp-btn dp-btn-secondary';
    this.nextBtn.textContent = 'Next';
    this.nextBtn.setAttribute('aria-label', 'Next event');

    const speedLabel = document.createElement('label');
    speedLabel.textContent = 'Speed ';
    this.speedSel = document.createElement('select');
    this.speedSel.className = 'dp-select';
    this.speedSel.setAttribute('aria-label', 'Playback speed');
    for (const s of REPLAY_SPEEDS) {
      const opt = document.createElement('option');
      opt.value = String(s);
      opt.textContent = `${s}x`;
      if (s === 1) opt.selected = true;
      this.speedSel.appendChild(opt);
    }
    speedLabel.appendChild(this.speedSel);

    this.scrubber = document.createElement('input');
    this.scrubber.type = 'range';
    this.scrubber.min = '0';
    this.scrubber.max = '0';
    this.scrubber.value = '0';
    this.scrubber.className = 'dp-scrubber';
    this.scrubber.setAttribute('aria-label', 'Replay timeline scrubber');

    this.statusEl = document.createElement('span');
    this.statusEl.className = 'dp-mono dp-replay-status';

    controls.append(
      this.playBtn,
      this.prevBtn,
      this.nextBtn,
      speedLabel,
      this.scrubber,
      this.statusEl
    );

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'dp-replay-stage';
    this.stageEl.setAttribute('tabindex', '0');
    this.stageEl.setAttribute('aria-label', 'Replayed text with provenance highlights');

    this.root.append(legend, controls, this.stageEl);

    this.playBtn.addEventListener('click', () => this.togglePlay());
    this.prevBtn.addEventListener('click', () => {
      this.stop();
      this.renderAt(this.currentCount - 1);
    });
    this.nextBtn.addEventListener('click', () => {
      this.stop();
      this.renderAt(this.currentCount + 1);
    });
    this.speedSel.addEventListener('change', () => {
      this.speed = Number(this.speedSel.value) || 1;
    });
    this.scrubber.addEventListener('input', () => {
      this.stop();
      this.renderAt(Number(this.scrubber.value));
    });
  }

  public setEvents(events: readonly DraftEvent[]): void {
    this.stop();
    this.events = events;
    this.scrubber.max = String(events.length);
    this.renderAt(events.length);
  }

  public renderAt(count: number): void {
    const snap = computeReplaySnapshot(this.events, count);
    this.currentCount = snap.eventCount;
    this.scrubber.value = String(snap.eventCount);
    this.scrubber.setAttribute(
      'aria-valuetext',
      `Event ${snap.eventCount} of ${snap.totalEvents} at ${(snap.timestampMs / 1000).toFixed(1)} seconds`
    );

    this.stageEl.innerHTML = '';
    if (snap.totalEvents === 0) {
      const empty = document.createElement('span');
      empty.className = 'dp-muted';
      empty.textContent = 'No editing events recorded yet.';
      this.stageEl.appendChild(empty);
    } else if (snap.spans.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'dp-muted';
      empty.textContent = '(Document is empty at this point in the timeline)';
      this.stageEl.appendChild(empty);
    } else {
      for (const span of snap.spans) {
        const el = document.createElement('span');
        el.className = `prov-${span.origin}`;
        el.title = ORIGIN_LABELS[span.origin];
        el.textContent = span.text;
        this.stageEl.appendChild(el);
      }
    }

    const kindText = snap.currentEvent ? ` · ${snap.currentEvent.kind}` : '';
    this.statusEl.textContent = `${snap.eventCount} / ${snap.totalEvents} (${(
      snap.timestampMs / 1000
    ).toFixed(1)}s${kindText})`;

    this.prevBtn.disabled = snap.eventCount <= 0;
    this.nextBtn.disabled = snap.eventCount >= snap.totalEvents;
    this.playBtn.disabled = snap.totalEvents === 0;
  }

  public togglePlay(): void {
    if (this.timer !== null) {
      this.stop();
      return;
    }
    if (this.events.length === 0) return;
    if (this.currentCount >= this.events.length) {
      this.renderAt(0);
    }
    this.playBtn.textContent = 'Pause';
    this.step();
  }

  private step(): void {
    if (this.currentCount >= this.events.length) {
      this.stop();
      return;
    }
    const prevIdx = this.currentCount;
    const nextIdx = prevIdx + 1;
    this.renderAt(nextIdx);
    if (nextIdx >= this.events.length) {
      this.stop();
      return;
    }

    const rawDt = this.events[nextIdx].t - this.events[prevIdx].t;
    const dt = Math.max(20, Math.min(800, rawDt));
    const delay = Math.max(16, Math.round(dt / this.speed));
    this.timer = window.setTimeout(() => this.step(), delay);
  }

  public stop(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.playBtn.textContent = 'Play';
  }

  public destroy(): void {
    this.stop();
  }
}
