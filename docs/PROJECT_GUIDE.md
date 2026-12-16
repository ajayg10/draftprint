# Draftprint — Complete Project & Teammate Onboarding Guide

> **One-line summary:** Draftprint is a 100% local-first browser writing editor that records *how* text came to exist and exports a single-file, self-verifying `.html` "writing receipt" with a replay timeline, plain-language process stats, and a SHA-256 hash-chained event log.

---

## 1. The Problem & Why Draftprint Exists

- **The problem:** Students are frequently accused of using AI based on unreliable AI detectors that only guess from surface writing style. When falsely accused, students have no practical way to show *how* they actually wrote their work.
- **Why existing tools fail:** Classroom surveillance tools invade privacy and treat students as suspects. AI detectors produce false positives (especially against non-native English writers or structured prose).
- **Draftprint's approach:**
  - **Student-owned:** Everything runs locally in the browser with zero backend, zero accounts, and zero network calls. The student owns their draft and chooses when to export and share a receipt.
  - **Process evidence, not surveillance:** It records observable editor operations (typing, pasting, deleting, cutting, undo/redo, pauses, and self-declared external drafts) so a teacher or reviewer can inspect the *writing process*.

---

## 2. Honest Boundaries (Important Design Constraints)

Draftprint is built around strict honesty rules (stated in the app UI, exported receipts, and docs):

1. **Evidence of process, not proof of authorship:** Someone could still retype AI-generated text by hand into the editor. Draftprint never claims to prove who thought of the words.
2. **No AI detection:** Draftprint **never** outputs an "AI-generated" score or verdict. It reports observable editor signals only (e.g., *"62% of the final text arrived by paste in 3 events"*).
3. **Hash chain scope:** The SHA-256 hash chain verifies *internal consistency* (if someone edits a character or timestamp inside an exported receipt, verification fails). It does **not** prove a receipt wasn't fabricated from scratch. To anchor a receipt externally, students can share the 12-character **Receipt ID** (head hash prefix) with their instructor at submission time.
4. **Declared external drafts:** Writers often outline in a notes app first. Draftprint provides a **Declare external draft** button so those notes can be inserted into a separate bucket labelled *"declared by the writer, not verified"* instead of triggering confusing paste metrics.

---

## 3. Architecture & Data Flow

```mermaid
flowchart TD
  TA["Plain Textarea (Write Mode)"] -->|"beforeinput, input, compositionend"| ED["EditorRecorder (src/editor.ts)"]
  EXT["Declare External Draft Panel"] -->|"insertDeclaredExternal"| ED
  ED -->|"computeDiff + mapInputType"| OPS["DraftEvent Log (src/ops.ts)"]
  OPS -->|"autosave (try/catch)"| LS["localStorage"]
  OPS -->|"run-length segments"| PROV["Provenance Tracker (src/provenance.ts)"]
  OPS -->|"active time, pauses, bursts"| STATS["Statistics Engine (src/stats.ts)"]
  PROV --> STATS
  OPS -->|"canonicalJSON + SHA-256"| CHAIN["Hash Chain (src/chain.ts)"]
  CHAIN -->|"h0, headHash, receiptId"| REC["HTML Receipt Exporter (src/receipt.ts)"]
  STATS --> REC
  REC -->|"Drop .html / Paste JSON / Simulated Sample"| VER["Verify & Replay Mode (src/ui/app.ts)"]
  VER -->|"verifyReceiptChain"| CHAIN
  VER -->|"computeReplaySnapshot"| REP["ReplayViewer (src/replay.ts)"]
```

### How Each Layer Works

1. **Event Capture (`src/editor.ts`, `src/ops.ts`):**
   - Listens to `beforeinput` (for `inputType`), `input`, `compositionstart`, and `compositionend` (ignores intermediate IME composition events and commits at `compositionend`).
   - `computeDiff(prev, next)` uses common prefix/suffix matching (respecting UTF-16 surrogate pairs so emojis don't split) to produce `{ pos, del, ins }`.
   - `mapInputType` classifies each operation as `typed`, `pasted`, `dropped`, `deleted`, `cut`, `undo`, `redo`, `assisted`, `external-declared`, or `session-resumed`.
   - Each event is `{ i, t, kind, pos, del, ins }` where `t` is monotonic milliseconds since session start (`performance.now()`).

2. **Surviving-Character Provenance (`src/provenance.ts`):**
   - Maintains a run-length list of `{ origin, length }` segments updated on every operation (`applyProvenanceOp`).
   - Instead of only counting raw events, this measures what characters **survived into the final text** (`typed`, `pasted`, `dropped`, `assisted`, `restored-by-undo`, `declared-external`).

3. **Plain-Language Statistics (`src/stats.ts`, `src/thresholds.ts`):**
   - All thresholds live in `src/thresholds.ts` (`DEFAULT_IDLE_THRESHOLD_MS = 5000`, `BURST_GAP_MS = 2000`, `HIGH_PASTE_SHARE_PERCENT = 50`, `REPLAY_SPEEDS`).
   - Computes active writing time (excluding gaps `> 5s`), session span, word/char counts, paste count & largest paste, revision ratio (`deleted / inserted`), pause count, median inter-keystroke interval, burst count, and a neutral summary sentence.

4. **Tamper-Evident Hash Chain (`src/chain.ts`):**
   - Genesis hash: `h0 = SHA256(sessionId + startTimeIso + version)`
   - Per-event hash: `h_i = SHA256(h_{i-1} + canonicalJSON(event_i))`
   - `canonicalJSON` recursively sorts object keys and normalizes strings to Unicode NFC so hashing is deterministic across browsers.
   - `receiptId` is the first 12 hex characters of `headHash`.

5. **Single-File Self-Verifying Receipt (`src/receipt.ts`):**
   - `exportReceiptHtml` produces one offline `.html` file with inline CSS, inline JS, embedded JSON (`<script type="application/json" id="draftprint-receipt-data">`, with `</script` safely escaped), a **Verify Integrity (SHA-256)** button, a full **Process Replay** viewer, stats, and the limitations list.
   - `extractReceiptFromInput` accepts either raw JSON or an exported `.html` receipt file.

6. **Replay Viewer & Accessibility (`src/replay.ts`, `src/styles.css`):**
   - Scrubber, Play/Pause, Prev/Next event stepping, and `0.5x`–`8x` speed selector.
   - Uses a calm, low-saturation palette (warm neutral, sage, clay, muted slate, amber) paired with distinct underline styles (`solid`, `dashed`, `dotted`, `double`) so it never relies on color alone.
   - Keyboard accessible with visible focus rings and `prefers-reduced-motion` support.

7. **Persistence & Sample Data (`src/storage.ts`, `src/sample-receipt.ts`):**
   - `localStorage` autosave wrapped in `try/catch`; refreshing the page resumes the same session and hash chain with a `session-resumed` marker and monotonic timestamps.
   - `buildSimulatedSampleReceipt()` generates a deterministic receipt clearly labelled `SIMULATED sample` so reviewers can test Verify & Replay in one click.

---

## 4. Tech Stack & Why

| Choice | Reason |
| --- | --- |
| **Vite + TypeScript (Vanilla DOM)** | Zero runtime dependencies, tiny bundle (~46 kB JS, ~5.4 kB CSS), fast builds, and easy embedding into a single-file offline HTML receipt. |
| **Web Crypto API (`SHA-256`)** | Built into modern browsers; no external crypto library or server needed. |
| **Strict Content-Security-Policy** | `index.html` sets `default-src 'self'; connect-src 'none';` so runtime network calls are blocked at the browser level. |
| **Vitest + jsdom** | Fast unit and DOM event testing (`tests/`). |

---

## 5. Repository Layout

```text
draftprint/
├── index.html                  # App shell + strict CSP meta tag
├── package.json                # Scripts: dev, build, preview, test, typecheck
├── vite.config.ts              # Configurable base path (VITE_BASE_PATH || './')
├── vitest.config.ts            # Vitest + jsdom configuration
├── LICENSE                     # MIT License
├── CREDITS.md                  # Dev dependency & asset credits
├── src/
│   ├── main.ts                 # Entry point
│   ├── styles.css              # Calm neutral/sage/clay palette + accessibility
│   ├── types.ts                # Core TypeScript types
│   ├── thresholds.ts           # Documented constants/thresholds
│   ├── ops.ts                  # Diffing, inputType mapping, applyOp, reconstructText
│   ├── editor.ts               # EditorRecorder (beforeinput/input/IME/external-declared)
│   ├── provenance.ts           # Surviving-character run-length provenance
│   ├── stats.ts                # Process statistics & neutral summary
│   ├── chain.ts                # canonicalJSON, SHA-256 chain, verifyReceiptChain
│   ├── receipt.ts              # Single-file HTML exporter & HTML/JSON parser
│   ├── replay.ts               # ReplayViewer & timeline snapshot reconstruction
│   ├── storage.ts              # localStorage autosave (try/catch)
│   ├── sample-receipt.ts       # SIMULATED sample receipt generator
│   └── ui/app.ts               # Write mode & Verify/Replay mode UI
├── scripts/
│   └── make-sample-receipt.ts  # CLI script to generate sample-receipt.html
├── tests/                      # 7 test files (25 unit/DOM/build tests)
└── docs/
    ├── DECISIONS.md            # Running log of architecture decisions
    ├── ARCHITECTURE.md         # Module overview + Mermaid diagram
    ├── TEST_PROTOCOL.md        # 8 real-browser test scenarios (M6)
    ├── TEST_LOG.md             # Template for real test results (M6/M7)
    └── PROJECT_GUIDE.md        # This guide
```

---

## 6. Commands: Run, Test, Build, Deploy

```powershell
# Install dependencies
npm install

# Start local dev server
npm run dev

# Run all 25 unit & DOM tests
npm test

# Typecheck + production static build (outputs to dist/)
npm run build

# Preview production build locally
npm run preview
```

### Static Deployment (GitHub Pages / Netlify)
- **Netlify:** Build command `npm run build`, publish directory `dist`.
- **GitHub Pages (project subpath):** Set `VITE_BASE_PATH=/draftprint/` when building, or use the default `./` base path and serve `dist/`.

---

## 7. Current Status & Next Steps

- **Completed (M0–M6):** Core editor, provenance tracking, stats, SHA-256 hash chain, single-file HTML receipt export, Verify & Replay mode, simulated sample receipt, accessibility/reduced-motion pass, and test protocol.
- **Verified:** `npm run build` (`tsc --noEmit && vite build`) and `npm test` (25/25 tests across 7 files) pass.
- **Next (M6 → M7):** Run the 8 scenarios in `docs/TEST_PROTOCOL.md` in a real browser, record actual numbers and user feedback in `docs/TEST_LOG.md`, apply any fixes discovered during testing, and finalize `README.md`, `DEMO_SCRIPT.md`, and `DEVPOST_SUBMISSION.md`.
