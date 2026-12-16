import { verifyReceiptChain } from '../chain';
import { EditorRecorder } from '../editor';
import {
  createReceiptPayload,
  exportReceiptHtml,
  extractReceiptFromInput,
  LIMITATIONS_TEXT,
  type ReceiptPayload,
} from '../receipt';
import { ReplayViewer } from '../replay';
import { buildSimulatedSampleReceipt } from '../sample-receipt';
import { computeStats, formatDuration } from '../stats';
import { clearSavedSession, loadSavedSession, saveSession } from '../storage';
import { RECEIPT_VERSION } from '../thresholds';
import type { DraftEvent, SessionMeta } from '../types';

function createSessionId(): string {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function mountApp(root: HTMLElement): void {
  const saved = loadSavedSession();
  const mountPerf = performance.now();

  let meta: SessionMeta = saved
    ? saved.meta
    : {
        version: RECEIPT_VERSION,
        sessionId: createSessionId(),
        startTimeIso: new Date().toISOString(),
      };
  let events: DraftEvent[] = saved ? [...saved.events] : [];
  let baseOffsetMs = events.length > 0 ? events[events.length - 1].t + 1 : 0;

  const getNowMs = () => baseOffsetMs + Math.round(performance.now() - mountPerf);

  root.innerHTML = `
    <div class="dp-shell">
      <header class="dp-header">
        <div class="dp-brand">
          <h1>Draftprint</h1>
          <p>Local-first writing process receipt. Evidence of process, not proof of authorship.</p>
        </div>
        <nav class="dp-tabs" role="tablist" aria-label="Application mode">
          <button id="tab-write" class="dp-tab" role="tab" aria-selected="true" aria-controls="panel-write" type="button">Write</button>
          <button id="tab-verify" class="dp-tab" role="tab" aria-selected="false" aria-controls="panel-verify" type="button">Verify &amp; Replay</button>
        </nav>
      </header>

      <main>
        <section id="panel-write" role="tabpanel" aria-labelledby="tab-write">
          <div class="dp-grid">
            <div class="dp-card">
              <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                <h2 style="margin:0;">Writing Editor</h2>
                <span id="write-session-status" class="dp-muted">Local session ready (0 events)</span>
              </div>
              <label for="editor-textarea" class="dp-muted" style="display:block;margin-bottom:6px;">
                Everything stays in your browser. Zero network calls.
              </label>
              <textarea id="editor-textarea" class="dp-textarea" placeholder="Start writing here..."></textarea>

              <div class="dp-toolbar">
                <button id="btn-export" class="dp-btn" type="button">Export Receipt (.html)</button>
                <button id="btn-declare-toggle" class="dp-btn dp-btn-secondary" type="button" aria-expanded="false">Declare external draft</button>
                <button id="btn-clear" class="dp-btn dp-btn-danger" type="button">Clear session</button>
              </div>

              <div id="declare-panel" class="dp-external-panel dp-hidden">
                <div>
                  <strong>Declare external draft</strong>
                  <p class="dp-muted" style="margin:4px 0 0;">
                    Use this if you drafted text elsewhere (e.g., notes app, earlier outline). It is recorded in a separate bucket as <em>declared by the writer, not verified</em>.
                  </p>
                </div>
                <label>
                  <span class="dp-muted">Text from external draft</span>
                  <textarea id="declare-text" class="dp-textarea dp-textarea-small" placeholder="Paste or type your external draft text here..."></textarea>
                </label>
                <label>
                  <span class="dp-muted">Optional note (e.g., "Apple Notes outline")</span>
                  <input id="declare-note" class="dp-input" type="text" maxlength="120" placeholder="Optional source note" />
                </label>
                <div class="dp-toolbar" style="margin-top:0;">
                  <button id="btn-declare-insert" class="dp-btn" type="button">Insert into editor</button>
                  <button id="btn-declare-cancel" class="dp-btn dp-btn-secondary" type="button">Cancel</button>
                </div>
              </div>

              <div id="export-status" class="dp-banner dp-banner-info dp-hidden" role="status" aria-live="polite"></div>
            </div>

            <aside style="display:grid;gap:18px;">
              <div class="dp-card">
                <h2>Live Process Summary</h2>
                <p id="live-summary" class="dp-muted" style="margin-top:0;"></p>
                <div id="live-stats-grid" class="dp-stats-grid"></div>
              </div>

              <div class="dp-card">
                <h2>Limitations &amp; Honest Scope</h2>
                <ul id="write-limits" class="dp-limits-list"></ul>
              </div>
            </aside>
          </div>
        </section>

        <section id="panel-verify" role="tabpanel" aria-labelledby="tab-verify" class="dp-hidden">
          <div style="display:grid;gap:18px;">
            <div class="dp-card">
              <h2>Verify &amp; Replay a Receipt</h2>
              <p class="dp-muted" style="margin-top:0;">
                Drop a Draftprint <code>.html</code> receipt file, paste receipt JSON/HTML, or load the simulated sample.
              </p>
              <div id="verify-dropzone" class="dp-dropzone">
                <p style="margin:0 0 10px;">Drop a <code>.html</code> or <code>.json</code> receipt file here</p>
                <input id="verify-file-input" type="file" accept=".html,.htm,.json,text/html,application/json" aria-label="Choose a receipt file" />
              </div>
              <label for="verify-raw-input" class="dp-muted" style="display:block;margin:12px 0 6px;">Or paste receipt JSON / HTML:</label>
              <textarea id="verify-raw-input" class="dp-textarea dp-textarea-small" placeholder='{"version":"1.0.0", ...}'></textarea>
              <div class="dp-toolbar">
                <button id="btn-verify-run" class="dp-btn" type="button">Verify &amp; Open Replay</button>
                <button id="btn-load-sample" class="dp-btn dp-btn-secondary" type="button">Load sample receipt (SIMULATED)</button>
              </div>
              <div id="verify-sim-banner" class="dp-banner dp-banner-warn dp-hidden" role="alert">
                SIMULATED SAMPLE RECEIPT — Generated from synthetic typing events for demonstration only.
              </div>
              <div id="verify-result" class="dp-banner dp-hidden" role="status" aria-live="polite"></div>
            </div>

            <div id="verify-details" class="dp-hidden" style="display:grid;gap:18px;">
              <div class="dp-card">
                <h2>Receipt Process Statistics</h2>
                <p id="verify-summary" class="dp-muted" style="margin-top:0;"></p>
                <div id="verify-stats-grid" class="dp-stats-grid"></div>
              </div>
              <div class="dp-card">
                <h2>Process Replay</h2>
                <div id="verify-replay-root"></div>
              </div>
            </div>

            <div class="dp-card">
              <h2>Limitations &amp; Honest Scope</h2>
              <ul id="verify-limits" class="dp-limits-list"></ul>
            </div>
          </div>
        </section>
      </main>
    </div>
  `;

  // Populate limitations lists
  const writeLimits = root.querySelector('#write-limits') as HTMLUListElement;
  const verifyLimits = root.querySelector('#verify-limits') as HTMLUListElement;
  for (const line of LIMITATIONS_TEXT) {
    const li1 = document.createElement('li');
    li1.textContent = line;
    writeLimits.appendChild(li1);
    const li2 = document.createElement('li');
    li2.textContent = line;
    verifyLimits.appendChild(li2);
  }

  // Tabs
  const tabWrite = root.querySelector('#tab-write') as HTMLButtonElement;
  const tabVerify = root.querySelector('#tab-verify') as HTMLButtonElement;
  const panelWrite = root.querySelector('#panel-write') as HTMLElement;
  const panelVerify = root.querySelector('#panel-verify') as HTMLElement;

  function switchTab(mode: 'write' | 'verify') {
    const isWrite = mode === 'write';
    tabWrite.setAttribute('aria-selected', String(isWrite));
    tabVerify.setAttribute('aria-selected', String(!isWrite));
    panelWrite.classList.toggle('dp-hidden', !isWrite);
    panelVerify.classList.toggle('dp-hidden', isWrite);
  }
  tabWrite.addEventListener('click', () => switchTab('write'));
  tabVerify.addEventListener('click', () => switchTab('verify'));

  // Write mode elements
  const textarea = root.querySelector('#editor-textarea') as HTMLTextAreaElement;
  const sessionStatus = root.querySelector('#write-session-status') as HTMLElement;
  const liveSummary = root.querySelector('#live-summary') as HTMLElement;
  const liveStatsGrid = root.querySelector('#live-stats-grid') as HTMLElement;
  const exportBtn = root.querySelector('#btn-export') as HTMLButtonElement;
  const exportStatus = root.querySelector('#export-status') as HTMLElement;
  const clearBtn = root.querySelector('#btn-clear') as HTMLButtonElement;

  const declareToggle = root.querySelector('#btn-declare-toggle') as HTMLButtonElement;
  const declarePanel = root.querySelector('#declare-panel') as HTMLElement;
  const declareText = root.querySelector('#declare-text') as HTMLTextAreaElement;
  const declareNote = root.querySelector('#declare-note') as HTMLInputElement;
  const declareInsert = root.querySelector('#btn-declare-insert') as HTMLButtonElement;
  const declareCancel = root.querySelector('#btn-declare-cancel') as HTMLButtonElement;

  if (saved) {
    textarea.value = saved.finalText;
  }

  function renderStatsGrid(
    grid: HTMLElement,
    summaryEl: HTMLElement,
    evs: readonly DraftEvent[],
    text: string
  ) {
    const stats = computeStats(evs, text);
    summaryEl.textContent = stats.neutralSummary;
    const p = stats.provenance.byOrigin;
    const items: Array<[string, string]> = [
      ['Active writing time', formatDuration(stats.activeWritingTimeMs)],
      ['Session span', formatDuration(stats.sessionSpanMs)],
      ['Words / Chars', `${stats.finalWordCount} / ${stats.finalCharCount}`],
      ['Typed (survived)', `${p.typed.percent}% (${p.typed.chars})`],
      ['Pasted (survived)', `${p.pasted.percent}% (${p.pasted.chars})`],
      ['Declared external', `${p['declared-external'].percent}% (${p['declared-external'].chars})`],
      ['Pastes / Largest', `${stats.pasteCount} / ${stats.largestPasteChars} ch`],
      ['Revision ratio', String(stats.revisionRatio)],
      ['Pauses (>5s)', String(stats.pauseCount)],
      [
        'Median keystroke',
        stats.medianInterKeystrokeMs !== null ? `${stats.medianInterKeystrokeMs} ms` : 'n/a',
      ],
    ];
    grid.innerHTML = items
      .map(
        ([label, val]) =>
          `<div class="dp-stat"><div class="dp-stat-label">${label}</div><div class="dp-stat-val">${val}</div></div>`
      )
      .join('');
  }

  function persistAndRefresh() {
    saveSession({
      meta,
      events,
      finalText: textarea.value,
      lastSavedIso: new Date().toISOString(),
    });
    sessionStatus.textContent = `Local session · ${events.length} event${
      events.length === 1 ? '' : 's'
    } (autosaved)`;
    renderStatsGrid(liveStatsGrid, liveSummary, events, textarea.value);
  }

  const recorder = new EditorRecorder({
    textarea,
    getNowMs,
    initialEvents: events,
    onEvent: (ev) => {
      events.push(ev);
      persistAndRefresh();
    },
  });

  if (saved && events.length > 0) {
    recorder.recordSessionResumed();
  } else {
    renderStatsGrid(liveStatsGrid, liveSummary, events, textarea.value);
  }

  declareToggle.addEventListener('click', () => {
    const open = declarePanel.classList.toggle('dp-hidden');
    declareToggle.setAttribute('aria-expanded', String(!open));
    if (!open) declareText.focus();
  });

  declareCancel.addEventListener('click', () => {
    declarePanel.classList.add('dp-hidden');
    declareToggle.setAttribute('aria-expanded', 'false');
    declareText.value = '';
    declareNote.value = '';
  });

  declareInsert.addEventListener('click', () => {
    const txt = declareText.value;
    if (!txt.trim()) return;
    recorder.insertDeclaredExternal(txt, declareNote.value);
    declareText.value = '';
    declareNote.value = '';
    declarePanel.classList.add('dp-hidden');
    declareToggle.setAttribute('aria-expanded', 'false');
    textarea.focus();
  });

  clearBtn.addEventListener('click', () => {
    if (
      (textarea.value.length > 0 || events.length > 0) &&
      !window.confirm('Clear current writing session and start a new one?')
    ) {
      return;
    }
    clearSavedSession();
    meta = {
      version: RECEIPT_VERSION,
      sessionId: createSessionId(),
      startTimeIso: new Date().toISOString(),
    };
    events = [];
    baseOffsetMs = 0;
    textarea.value = '';
    recorder.reset(0);
    exportStatus.classList.add('dp-hidden');
    persistAndRefresh();
  });

  exportBtn.addEventListener('click', async () => {
    if (events.length === 0 && textarea.value.length === 0) {
      exportStatus.className = 'dp-banner dp-banner-error';
      exportStatus.textContent = 'Write or insert some text before exporting a receipt.';
      exportStatus.classList.remove('dp-hidden');
      return;
    }
    exportBtn.disabled = true;
    try {
      const payload = await createReceiptPayload({
        meta,
        events,
        finalText: textarea.value,
      });
      const html = exportReceiptHtml(payload);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `draftprint-receipt-${payload.receiptId}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      exportStatus.className = 'dp-banner dp-banner-info';
      exportStatus.innerHTML = `Exported <strong>draftprint-receipt-${payload.receiptId}.html</strong>. Receipt ID: <span class="dp-mono">${payload.receiptId}</span> (share this ID at submission time as an external anchor).`;
      exportStatus.classList.remove('dp-hidden');
    } catch (err) {
      exportStatus.className = 'dp-banner dp-banner-error';
      exportStatus.textContent = `Export failed: ${err instanceof Error ? err.message : String(err)}`;
      exportStatus.classList.remove('dp-hidden');
    } finally {
      exportBtn.disabled = false;
    }
  });

  // Verify mode elements
  const dropzone = root.querySelector('#verify-dropzone') as HTMLElement;
  const fileInput = root.querySelector('#verify-file-input') as HTMLInputElement;
  const rawInput = root.querySelector('#verify-raw-input') as HTMLTextAreaElement;
  const verifyRunBtn = root.querySelector('#btn-verify-run') as HTMLButtonElement;
  const loadSampleBtn = root.querySelector('#btn-load-sample') as HTMLButtonElement;
  const simBanner = root.querySelector('#verify-sim-banner') as HTMLElement;
  const verifyResult = root.querySelector('#verify-result') as HTMLElement;
  const verifyDetails = root.querySelector('#verify-details') as HTMLElement;
  const verifySummary = root.querySelector('#verify-summary') as HTMLElement;
  const verifyStatsGrid = root.querySelector('#verify-stats-grid') as HTMLElement;
  const replayRoot = root.querySelector('#verify-replay-root') as HTMLElement;
  const replayViewer = new ReplayViewer(replayRoot, []);

  async function runVerification(payload: ReceiptPayload) {
    simBanner.classList.toggle('dp-hidden', !payload.meta.simulated);
    const res = await verifyReceiptChain(payload);

    if (res.valid) {
      verifyResult.className = 'dp-banner dp-banner-info';
      verifyResult.innerHTML = `<strong>PASS</strong> — SHA-256 hash chain and final text verified. Receipt ID: <span class="dp-mono">${res.receiptId}</span>`;
    } else {
      verifyResult.className = 'dp-banner dp-banner-error';
      verifyResult.textContent = `FAIL — ${res.errors.join(' ')}`;
    }
    verifyResult.classList.remove('dp-hidden');

    verifyDetails.classList.remove('dp-hidden');
    renderStatsGrid(verifyStatsGrid, verifySummary, payload.events, payload.finalText);
    replayViewer.setEvents(payload.events);
  }

  async function verifyRawText(raw: string) {
    try {
      const payload = extractReceiptFromInput(raw);
      await runVerification(payload);
    } catch (err) {
      simBanner.classList.add('dp-hidden');
      verifyDetails.classList.add('dp-hidden');
      verifyResult.className = 'dp-banner dp-banner-error';
      verifyResult.textContent = `Could not parse receipt: ${
        err instanceof Error ? err.message : String(err)
      }`;
      verifyResult.classList.remove('dp-hidden');
    }
  }

  verifyRunBtn.addEventListener('click', () => {
    void verifyRawText(rawInput.value);
  });

  loadSampleBtn.addEventListener('click', async () => {
    const sample = await buildSimulatedSampleReceipt();
    rawInput.value = JSON.stringify(sample, null, 2);
    await runVerification(sample);
  });

  async function handleFile(file: File) {
    const text = await file.text();
    rawInput.value = text;
    await verifyRawText(text);
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) void handleFile(file);
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-over');
  });
  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('is-over');
  });
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-over');
    const file = e.dataTransfer?.files?.[0];
    if (file) void handleFile(file);
  });
}
