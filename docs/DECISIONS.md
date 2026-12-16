# Architecture & Design Decisions

## M0: Tooling, CSP, and Build Configuration

1. **Zero runtime dependencies**: Draftprint uses vanilla TypeScript + DOM APIs and Web Crypto (`crypto.subtle.digest('SHA-256', ...)`). This keeps the bundle small, avoids supply-chain/network risks, and makes the single-file HTML receipt export self-contained without bundling a framework.
2. **Strict Content-Security-Policy**: `index.html` enforces `default-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none';` so no runtime network calls can succeed. `style-src 'self' 'unsafe-inline'` is included so Vite's CSS injection in dev mode and inline style attributes work without external requests.
3. **Configurable Vite base path**: `vite.config.ts` uses `process.env.VITE_BASE_PATH || './'` so the static `dist/` build works out of the box on Netlify root, GitHub Pages project subpaths, or local static servers.
4. **Vitest + jsdom**: Chosen for fast TypeScript unit testing of pure logic (`ops`, `provenance`, `stats`, `chain`) and DOM event capture (`editor`).
5. **No git commits by assistant**: Per project rules, all git history is managed by the developer.

## M1–M5: Implementation Decisions

6. **Surrogate-pair-safe UTF-16 diffing (`src/ops.ts`)**: `computeDiff` adjusts prefix/suffix boundaries if they would split a UTF-16 surrogate pair, ensuring emojis and supplementary characters are never corrupted during `applyOp` or `reconstructText`.
7. **NFC normalization at hashing time (`src/chain.ts`)**: `canonicalJSON` and `computeGenesisHash` normalize strings to Unicode NFC before SHA-256 hashing, while `ops.ts` preserves exact `<textarea>.value` UTF-16 indices so `pos`/`del.length` always match `String.prototype.slice`.
8. **Surviving-character provenance (`src/provenance.ts`)**: Run-length segments `{ origin, length }` are updated on every edit so statistics reflect what survived into the final text rather than raw keystroke counts. Undo/redo insertions are tagged `restored-by-undo`.
9. **Monotonic timestamps across page refreshes (`src/ui/app.ts`)**: When resuming an autosaved `localStorage` session, `baseOffsetMs` is anchored to `lastEvent.t + 1` and a `session-resumed` event is appended, keeping `t` strictly monotonic and the hash chain continuous.
10. **Non-color provenance cues (`src/styles.css`, `src/receipt.ts`)**: Every provenance origin pairs a low-saturation background tint with a distinct underline style (solid, dashed, dotted, double) so color-vision-deficient readers can distinguish origins.
11. **Safe HTML embedding (`src/receipt.ts`)**: Exported receipts escape `</script` as `<\/script` inside the `<script type="application/json" id="draftprint-receipt-data">` block so user text containing HTML/script tags cannot break the self-contained receipt.
