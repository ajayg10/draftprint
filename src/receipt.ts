import { buildHashChain } from './chain';
import { computeStats, formatDuration, type DraftStats } from './stats';
import { DEFAULT_IDLE_THRESHOLD_MS, RECEIPT_VERSION } from './thresholds';
import type { DraftEvent, SessionMeta } from './types';

export const LIMITATIONS_TEXT: readonly string[] = [
  'Evidence of process, not proof of authorship: someone can retype AI-generated text by hand into this editor.',
  'No AI detection: Draftprint never claims to detect AI or output an "AI-generated" verdict. It reports observable editor events only.',
  'Hash chain scope: the SHA-256 hash chain verifies internal consistency (detecting casual edits to a receipt), but does not prove a receipt was not fabricated from scratch. Share the 12-character Receipt ID with your instructor at submission time as an external anchor.',
  'Declared external drafts: text inserted via "Declare external draft" is self-reported by the writer and not independently verified.',
];

export interface ReceiptPayload {
  version: string;
  meta: SessionMeta;
  h0: string;
  headHash: string;
  receiptId: string;
  finalText: string;
  events: DraftEvent[];
  stats: DraftStats;
  limitations: string[];
  exportedAtIso: string;
}

export async function createReceiptPayload(params: {
  meta: SessionMeta;
  events: readonly DraftEvent[];
  finalText: string;
  idleThresholdMs?: number;
}): Promise<ReceiptPayload> {
  const idleThresholdMs = params.idleThresholdMs ?? DEFAULT_IDLE_THRESHOLD_MS;
  const eventsCopy = params.events.map((e) => ({ ...e }));
  const chain = await buildHashChain(params.meta, eventsCopy);
  const stats = computeStats(eventsCopy, params.finalText, idleThresholdMs);

  return {
    version: RECEIPT_VERSION,
    meta: { ...params.meta },
    h0: chain.h0,
    headHash: chain.headHash,
    receiptId: chain.receiptId,
    finalText: params.finalText,
    events: eventsCopy,
    stats,
    limitations: [...LIMITATIONS_TEXT],
    exportedAtIso: new Date().toISOString(),
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsonForScript(json: string): string {
  return json.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
}

export function extractReceiptFromInput(raw: string): ReceiptPayload {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Empty input. Paste receipt JSON or drop a Draftprint HTML receipt file.');
  }

  let jsonText = trimmed;
  if (trimmed.startsWith('<')) {
    const match = trimmed.match(
      /<script[^>]*id=["']draftprint-receipt-data["'][^>]*>([\s\S]*?)<\/script>/i
    );
    if (!match) {
      throw new Error('Could not find embedded receipt data in this HTML file.');
    }
    jsonText = match[1].replace(/<\\\/script/gi, '</script').replace(/<\\!--/g, '<!--');
  }

  const parsed = JSON.parse(jsonText) as ReceiptPayload;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !parsed.meta ||
    !Array.isArray(parsed.events) ||
    typeof parsed.headHash !== 'string' ||
    typeof parsed.finalText !== 'string'
  ) {
    throw new Error('Invalid Draftprint receipt structure.');
  }
  return parsed;
}

export function exportReceiptHtml(payload: ReceiptPayload): string {
  const embeddedJson = escapeJsonForScript(JSON.stringify(payload));
  const simBanner = payload.meta.simulated
    ? `<div class="sim-banner" role="alert">SIMULATED SAMPLE RECEIPT — Generated from synthetic typing events for demonstration.</div>`
    : '';

  const p = payload.stats.provenance.byOrigin;
  const limitationsList = payload.limitations.map((l) => `<li>${escapeHtml(l)}</li>`).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline';" />
<title>Draftprint Receipt — ${escapeHtml(payload.receiptId)}</title>
<style>
  :root {
    --bg: #f7f5f0;
    --surface: #ffffff;
    --border: #ddd7cc;
    --text: #232624;
    --muted: #5b615d;
    --sage: #4a6b57;
    --sage-bg: #e4ede7;
    --clay: #a85c40;
    --clay-bg: #f5e5de;
    --slate: #4f6272;
    --slate-bg: #e5ebf0;
    --amber: #8a6d3b;
    --amber-bg: #f5eedb;
    --undo: #6b5b73;
    --undo-bg: #ede8f0;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 24px 16px 48px;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    line-height: 1.55;
  }
  .wrap { max-width: 900px; margin: 0 auto; display: grid; gap: 18px; }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 18px 20px;
  }
  .sim-banner {
    background: var(--amber-bg);
    border: 2px solid var(--amber);
    color: #4f3d1e;
    padding: 12px 16px;
    border-radius: 8px;
    font-weight: 600;
  }
  h1, h2, h3 { margin: 0 0 10px; font-weight: 650; }
  h1 { font-size: 1.4rem; }
  h2 { font-size: 1.08rem; }
  .meta-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 10px;
    font-size: 0.9rem;
  }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; word-break: break-all; }
  .btn {
    background: var(--sage);
    color: #fff;
    border: none;
    border-radius: 6px;
    padding: 8px 14px;
    font-size: 0.92rem;
    font-weight: 600;
    cursor: pointer;
  }
  .btn:focus-visible, input:focus-visible, select:focus-visible {
    outline: 3px solid #2f5e44;
    outline-offset: 2px;
  }
  .btn-secondary {
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
  }
  .verify-box {
    margin-top: 12px;
    padding: 10px 14px;
    border-radius: 8px;
    font-size: 0.92rem;
    display: none;
  }
  .verify-pass { display: block; background: var(--sage-bg); border: 1px solid var(--sage); color: #1f3a29; }
  .verify-fail { display: block; background: var(--clay-bg); border: 1px solid var(--clay); color: #5c2514; }
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 10px;
    margin-top: 10px;
  }
  .stat {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 12px;
  }
  .stat-label { font-size: 0.8rem; color: var(--muted); }
  .stat-val { font-size: 1.15rem; font-weight: 650; margin-top: 2px; }
  .legend { display: flex; flex-wrap: wrap; gap: 10px; margin: 10px 0; font-size: 0.85rem; }
  .badge { padding: 2px 8px; border-radius: 5px; display: inline-block; }
  .prov-typed { background: var(--sage-bg); border-bottom: 2px solid var(--sage); }
  .prov-pasted { background: var(--clay-bg); border-bottom: 2px dashed var(--clay); }
  .prov-dropped { background: var(--clay-bg); border-bottom: 2px dotted var(--clay); }
  .prov-assisted { background: var(--slate-bg); border-bottom: 2px dotted var(--slate); }
  .prov-restored-by-undo { background: var(--undo-bg); border-bottom: 2px double var(--undo); }
  .prov-declared-external { background: var(--amber-bg); border-bottom: 2px dashed var(--amber); }
  .replay-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 10px; }
  .replay-controls input[type="range"] { flex: 1 1 220px; }
  .replay-stage {
    min-height: 150px;
    max-height: 360px;
    overflow-y: auto;
    white-space: pre-wrap;
    word-break: break-word;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 14px;
    font-size: 0.96rem;
  }
  .limits { font-size: 0.9rem; color: var(--muted); padding-left: 20px; margin: 6px 0 0; }
  @media (prefers-reduced-motion: reduce) {
    * { transition: none !important; animation: none !important; }
  }
</style>
</head>
<body>
<main class="wrap">
  ${simBanner}
  <section class="card">
    <h1>Draftprint Writing Process Receipt</h1>
    <p>${escapeHtml(payload.stats.neutralSummary)}</p>
    <div class="meta-grid">
      <div><strong>Receipt ID:</strong> <span class="mono">${escapeHtml(payload.receiptId)}</span></div>
      <div><strong>Session ID:</strong> <span class="mono">${escapeHtml(payload.meta.sessionId)}</span></div>
      <div><strong>Started:</strong> ${escapeHtml(payload.meta.startTimeIso)}</div>
      <div><strong>Exported:</strong> ${escapeHtml(payload.exportedAtIso)}</div>
    </div>
    <p style="font-size:0.82rem;color:var(--muted);margin:10px 0 12px;">
      <strong>Head hash:</strong> <span class="mono">${escapeHtml(payload.headHash)}</span>
    </p>
    <button id="verify-btn" class="btn" type="button">Verify Integrity (SHA-256)</button>
    <div id="verify-result" class="verify-box" role="status" aria-live="polite"></div>
  </section>

  <section class="card">
    <h2>Process Statistics</h2>
    <div class="stats-grid">
      <div class="stat"><div class="stat-label">Active writing time</div><div class="stat-val">${escapeHtml(formatDuration(payload.stats.activeWritingTimeMs))}</div></div>
      <div class="stat"><div class="stat-label">Session span</div><div class="stat-val">${escapeHtml(formatDuration(payload.stats.sessionSpanMs))}</div></div>
      <div class="stat"><div class="stat-label">Final words / chars</div><div class="stat-val">${payload.stats.finalWordCount} / ${payload.stats.finalCharCount}</div></div>
      <div class="stat"><div class="stat-label">Typed (survived)</div><div class="stat-val">${p.typed.percent}% (${p.typed.chars})</div></div>
      <div class="stat"><div class="stat-label">Pasted (survived)</div><div class="stat-val">${p.pasted.percent}% (${p.pasted.chars})</div></div>
      <div class="stat"><div class="stat-label">Declared external</div><div class="stat-val">${p['declared-external'].percent}% (${p['declared-external'].chars})</div></div>
      <div class="stat"><div class="stat-label">Paste events / largest</div><div class="stat-val">${payload.stats.pasteCount} / ${payload.stats.largestPasteChars} ch</div></div>
      <div class="stat"><div class="stat-label">Revision ratio (del/ins)</div><div class="stat-val">${payload.stats.revisionRatio}</div></div>
      <div class="stat"><div class="stat-label">Pauses (&gt;${Math.round(payload.stats.idleThresholdMs / 1000)}s)</div><div class="stat-val">${payload.stats.pauseCount}</div></div>
      <div class="stat"><div class="stat-label">Median keystroke gap</div><div class="stat-val">${payload.stats.medianInterKeystrokeMs !== null ? payload.stats.medianInterKeystrokeMs + ' ms' : 'n/a'}</div></div>
    </div>
  </section>

  <section class="card">
    <h2>Process Replay</h2>
    <div class="legend" aria-label="Provenance legend">
      <span class="badge prov-typed">Typed (solid underline)</span>
      <span class="badge prov-pasted">Pasted (dashed underline)</span>
      <span class="badge prov-assisted">Assisted (dotted underline)</span>
      <span class="badge prov-restored-by-undo">Restored by undo (double underline)</span>
      <span class="badge prov-declared-external">Declared external, unverified (amber dashed)</span>
    </div>
    <div class="replay-controls">
      <button id="play-btn" class="btn btn-secondary" type="button">Play</button>
      <label for="speed-sel">Speed</label>
      <select id="speed-sel">
        <option value="0.5">0.5x</option>
        <option value="1" selected>1x</option>
        <option value="2">2x</option>
        <option value="4">4x</option>
        <option value="8">8x</option>
      </select>
      <input id="scrubber" type="range" min="0" max="0" value="0" aria-label="Replay event scrubber" />
      <span id="replay-time" class="mono" style="font-size:0.85rem;">0 / 0</span>
    </div>
    <div id="replay-stage" class="replay-stage" aria-live="off"></div>
  </section>

  <section class="card">
    <h2>Limitations &amp; Honest Scope</h2>
    <ul class="limits">${limitationsList}</ul>
  </section>
</main>
<script type="application/json" id="draftprint-receipt-data">${embeddedJson}</script>
<script>
(function () {
  const raw = document.getElementById('draftprint-receipt-data').textContent;
  const receipt = JSON.parse(raw);

  function canonicalJSON(value) {
    if (value === null) return 'null';
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    if (typeof value === 'number') return Number.isFinite(value) ? JSON.stringify(value) : 'null';
    if (typeof value === 'string') return JSON.stringify(value.normalize('NFC'));
    if (Array.isArray(value)) return '[' + value.map(canonicalJSON).join(',') + ']';
    if (typeof value === 'object') {
      const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
      return '{' + keys.map((k) => JSON.stringify(k.normalize('NFC')) + ':' + canonicalJSON(value[k])).join(',') + '}';
    }
    return 'null';
  }

  async function sha256Hex(str) {
    const bytes = new TextEncoder().encode(str);
    const buf = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function applyOp(text, op) {
    if (!op.del.length && !op.ins.length) return text;
    return text.slice(0, op.pos) + op.ins + text.slice(op.pos + op.del.length);
  }

  function mapOrigin(kind) {
    if (kind === 'typed') return 'typed';
    if (kind === 'pasted') return 'pasted';
    if (kind === 'dropped') return 'dropped';
    if (kind === 'assisted') return 'assisted';
    if (kind === 'undo' || kind === 'redo') return 'restored-by-undo';
    if (kind === 'external-declared') return 'declared-external';
    return null;
  }

  function applyProv(segments, op) {
    if (op.kind === 'session-resumed' || (!op.del.length && !op.ins.length)) return segments.slice();
    const next = [];
    let cursor = 0;
    const delStart = op.pos;
    const delEnd = op.pos + op.del.length;
    let inserted = false;
    const origin = op.ins.length ? (mapOrigin(op.kind) || 'typed') : null;
    for (const seg of segments) {
      const s = cursor;
      const e = cursor + seg.length;
      cursor = e;
      if (e <= delStart) { next.push({ origin: seg.origin, length: seg.length }); continue; }
      if (s >= delEnd) {
        if (!inserted && origin) { next.push({ origin, length: op.ins.length }); inserted = true; }
        next.push({ origin: seg.origin, length: seg.length });
        continue;
      }
      const before = Math.max(0, delStart - s);
      if (before > 0) next.push({ origin: seg.origin, length: before });
      if (!inserted && origin) { next.push({ origin, length: op.ins.length }); inserted = true; }
      const after = Math.max(0, e - delEnd);
      if (after > 0) next.push({ origin: seg.origin, length: after });
    }
    if (!inserted && origin) next.push({ origin, length: op.ins.length });
    return next;
  }

  const verifyBtn = document.getElementById('verify-btn');
  const verifyBox = document.getElementById('verify-result');
  verifyBtn.addEventListener('click', async () => {
    verifyBox.className = 'verify-box';
    verifyBox.textContent = 'Verifying SHA-256 chain...';
    verifyBox.style.display = 'block';
    try {
      const m = receipt.meta;
      let h = await sha256Hex(m.sessionId.normalize('NFC') + m.startTimeIso.normalize('NFC') + m.version.normalize('NFC'));
      let text = '';
      let prevT = -1;
      const errs = [];
      for (let i = 0; i < receipt.events.length; i++) {
        const ev = receipt.events[i];
        if (ev.i !== i) errs.push('Index mismatch at ' + i);
        if (ev.t < prevT) errs.push('Non-monotonic timestamp at ' + i);
        prevT = ev.t;
        h = await sha256Hex(h + canonicalJSON(ev));
        text = applyOp(text, ev);
      }
      if (h !== receipt.headHash) errs.push('Head hash mismatch.');
      if (text.normalize('NFC') !== receipt.finalText.normalize('NFC')) errs.push('Reconstructed text does not match finalText.');
      if (errs.length === 0) {
        verifyBox.className = 'verify-box verify-pass';
        verifyBox.textContent = 'PASS — Hash chain and final text verified. Receipt ID: ' + h.slice(0, 12);
      } else {
        verifyBox.className = 'verify-box verify-fail';
        verifyBox.textContent = 'FAIL — ' + errs.join(' ');
      }
    } catch (err) {
      verifyBox.className = 'verify-box verify-fail';
      verifyBox.textContent = 'FAIL — ' + (err && err.message ? err.message : String(err));
    }
  });

  const scrubber = document.getElementById('scrubber');
  const playBtn = document.getElementById('play-btn');
  const speedSel = document.getElementById('speed-sel');
  const stage = document.getElementById('replay-stage');
  const timeLabel = document.getElementById('replay-time');
  const total = receipt.events.length;
  scrubber.max = String(total);
  scrubber.value = String(total);

  function renderAt(count) {
    let text = '';
    let segs = [];
    for (let i = 0; i < count; i++) {
      const ev = receipt.events[i];
      text = applyOp(text, ev);
      segs = applyProv(segs, ev);
    }
    stage.innerHTML = '';
    let offset = 0;
    for (const seg of segs) {
      const slice = text.slice(offset, offset + seg.length);
      if (!slice) continue;
      const span = document.createElement('span');
      span.className = 'prov-' + seg.origin;
      span.title = seg.origin;
      span.textContent = slice;
      stage.appendChild(span);
      offset += slice.length;
    }
    const tMs = count > 0 ? receipt.events[count - 1].t : 0;
    timeLabel.textContent = count + ' / ' + total + ' (' + (tMs / 1000).toFixed(1) + 's)';
  }

  let timer = null;
  function stopPlay() {
    if (timer) { clearTimeout(timer); timer = null; }
    playBtn.textContent = 'Play';
  }
  function stepPlay() {
    const cur = Number(scrubber.value);
    if (cur >= total) { stopPlay(); return; }
    const next = cur + 1;
    scrubber.value = String(next);
    renderAt(next);
    if (next >= total) { stopPlay(); return; }
    const dt = Math.max(16, Math.min(800, receipt.events[next].t - receipt.events[cur].t));
    const speed = Number(speedSel.value) || 1;
    timer = setTimeout(stepPlay, Math.max(16, dt / speed));
  }

  playBtn.addEventListener('click', () => {
    if (timer) { stopPlay(); return; }
    if (Number(scrubber.value) >= total) { scrubber.value = '0'; renderAt(0); }
    playBtn.textContent = 'Pause';
    stepPlay();
  });
  scrubber.addEventListener('input', () => {
    stopPlay();
    renderAt(Number(scrubber.value));
  });
  renderAt(total);
})();
</script>
</body>
</html>`;
}
