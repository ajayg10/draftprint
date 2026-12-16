# Draftprint

**A local-first writing editor that exports a single-file, self-verifying "writing receipt" — evidence of how text came to exist, without surveillance or AI-detector guesswork.**

---

## Why Draftprint?

Students are increasingly accused of using AI based on unreliable AI detectors that guess from surface writing style. When falsely accused, a writer has no simple way to show *how* a draft was actually written.

Draftprint solves this from the writer's side:
- **100% local-first:** Runs entirely in the browser with **zero backend**, **zero accounts**, and **zero network calls** (enforced by a strict Content-Security-Policy).
- **Student-owned:** You control your draft and choose when to export and share a receipt. It is never classroom surveillance.
- **Process signals, not verdicts:** Reports observable editing history (typing, pasting, deletions, undo/redo, pauses, and self-declared external drafts) rather than claiming to "detect AI."

---

## Honest Limits & Scope

Draftprint is transparent about what it can and cannot prove:

1. **Evidence of process, not proof of authorship:** Someone can still retype AI-generated text by hand into the editor. Draftprint records *editor process*, not who thought of the ideas.
2. **No AI detection:** Draftprint **never** outputs an "AI-generated" score or verdict.
3. **What the SHA-256 hash chain proves:** The hash chain (`h0` -> `h_i` -> `headHash`) detects casual edits to an exported receipt (changing a character, timestamp, or event order causes verification to fail). It does **not** prove a receipt wasn't fabricated from scratch—for stronger assurance, share your 12-character **Receipt ID** with your instructor at submission time as an external anchor.
4. **Declared external drafts:** Text inserted via **Declare external draft** (e.g., from a notes app or outline) is placed in a separate bucket marked *"declared by the writer, not verified."*

---

## Key Features

- **Write Mode:**
  - Plain `<textarea>` capturing `beforeinput` / `input` / IME `compositionend` operations.
  - **Surviving-character provenance:** Tracks what percentage of the *final* text was `typed`, `pasted`, `dropped`, `assisted`, `restored-by-undo`, or `declared-external`.
  - **Plain-language statistics:** Active writing time (excluding idle gaps `> 5s`), session span, word/char counts, paste count & largest paste, revision ratio, pauses, median inter-keystroke interval, and typing bursts.
  - **Autosave & resume:** Saves to `localStorage` inside `try/catch`; refreshing continues the same hash chain with a logged `session-resumed` event.
- **Single-File HTML Receipt Export:**
  - Exports one self-contained `.html` file (inline CSS/JS/JSON, works offline) containing the event log, stats, **Verify Integrity (SHA-256)** button, **Process Replay**, and limitations.
- **Verify & Replay Mode:**
  - Drop an exported `.html` receipt, paste receipt JSON/HTML, or click **Load sample receipt (SIMULATED)**.
  - Interactive timeline scrubber + Play/Pause + `0.5x`–`8x` speed with color **and** non-color underline cues (`solid`, `dashed`, `dotted`, `double`).

---

## Quick Start

```powershell
# 1. Install dev dependencies
npm install

# 2. Start local dev server
npm run dev

# 3. Run unit & DOM tests (25 tests across 7 files)
npm test

# 4. Typecheck and build static bundle to dist/
npm run build
```

---

## How to Use & Verify

1. **Write:** Open the app, write your draft in **Write** mode, and use **Declare external draft** if you bring in notes written elsewhere.
2. **Export:** Click **Export Receipt (.html)** to download `draftprint-receipt-<receiptId>.html`. Share the 12-character **Receipt ID** at submission time if you want an external anchor.
3. **Verify:**
   - Open the exported `.html` file directly in any browser (offline) and click **Verify Integrity (SHA-256)**, **or**
   - Open the **Verify & Replay** tab in Draftprint and drop the `.html` file (or paste its JSON) to verify the hash chain and scrub through the replay.

---

## Build & Deploy (Static Hosting)

Draftprint has **zero runtime dependencies** and builds to a static `dist/` folder:

- **Netlify / Vercel / Cloudflare Pages:**
  - Build command: `npm run build`
  - Output directory: `dist`
- **GitHub Pages (project subpath, e.g. `/draftprint/`):**
  ```powershell
  $env:VITE_BASE_PATH="/draftprint/"; npm run build
  ```
  *(Default `VITE_BASE_PATH` is `./`, which works on both root domains and relative paths.)*

---

## Documentation & Credits

- [Architecture & Module Guide](docs/ARCHITECTURE.md)
- [Complete Teammate Onboarding Guide](docs/PROJECT_GUIDE.md)
- [Design Decisions](docs/DECISIONS.md)
- [Real-World Test Protocol](docs/TEST_PROTOCOL.md) & [Test Log](docs/TEST_LOG.md)
- [Credits & Dependencies](CREDITS.md)
- [MIT License](LICENSE)
