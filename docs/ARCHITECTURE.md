# Draftprint Architecture

Draftprint is a 100% client-side, local-first web application with zero runtime dependencies and zero network calls.

```mermaid
flowchart TD
  TA["Plain HTML Textarea (Write Mode)"] -->|"beforeinput + input + compositionend"| ED["EditorRecorder (src/editor.ts)"]
  EXT["Declare External Draft Panel"] -->|"insertDeclaredExternal"| ED
  ED -->|"computeDiff + mapInputType"| OPS["DraftEvent Log (src/ops.ts)"]
  OPS -->|"autosave (try/catch)"| LS["localStorage"]
  OPS -->|"run-length segments"| PROV["Provenance Tracker (src/provenance.ts)"]
  OPS -->|"time, pauses, bursts"| STATS["Process Stats (src/stats.ts)"]
  PROV --> STATS
  OPS -->|"canonicalJSON + SHA-256"| CHAIN["Hash Chain (src/chain.ts)"]
  CHAIN -->|"h0, headHash, receiptId"| REC["Self-Contained HTML Receipt (src/receipt.ts)"]
  STATS --> REC
  REC -->|"Drop .html / Paste JSON / Simulated Sample"| VER["Verify & Replay Mode (src/ui/app.ts)"]
  VER -->|"verifyReceiptChain"| CHAIN
  VER -->|"computeReplaySnapshot"| REP["ReplayViewer (src/replay.ts)"]
```

## Module Responsibilities

- `src/types.ts`: Core types (`OpKind`, `ProvenanceOrigin`, `DraftEvent`, `SessionMeta`).
- `src/thresholds.ts`: Documented constants (`DEFAULT_IDLE_THRESHOLD_MS`, `BURST_GAP_MS`, `HIGH_PASTE_SHARE_PERCENT`, `REPLAY_SPEEDS`).
- `src/ops.ts`: Surrogate-safe prefix/suffix diffing (`computeDiff`), `inputType` mapping, `applyOp`, and `reconstructText`.
- `src/editor.ts`: `EditorRecorder` listening to `beforeinput`, `input`, `compositionstart`, `compositionend`, plus `insertDeclaredExternal`.
- `src/provenance.ts`: Run-length segment tracking for surviving characters and annotated span generation.
- `src/stats.ts`: Active writing time, session span, pause count, median inter-keystroke interval, burstiness, revision ratio, and neutral summary.
- `src/chain.ts`: Deterministic `canonicalJSON` (sorted keys, NFC-normalized strings) and Web Crypto SHA-256 hash chain + verification.
- `src/receipt.ts`: Single-file HTML receipt exporter (with embedded verifier & replay viewer) and HTML/JSON extractor.
- `src/replay.ts`: Interactive timeline scrubber, play/pause, speed control, and color + underline provenance rendering.
- `src/storage.ts`: `localStorage` persistence wrapped in `try/catch`.
- `src/sample-receipt.ts`: Deterministic `SIMULATED sample` receipt generator.
