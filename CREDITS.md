# Credits & Dependencies

Draftprint has **zero runtime dependencies** and makes **zero network calls**. All runtime cryptography uses the browser's built-in Web Crypto API (`crypto.subtle.digest('SHA-256', ...)`).

## Development Dependencies (`package.json`)

| Package | Purpose | License |
| --- | --- | --- |
| `vite` | Static bundler and local dev server | MIT |
| `typescript` | Static type checking | Apache-2.0 |
| `vitest` | Unit test runner | MIT |
| `jsdom` | DOM environment for Vitest editor/replay tests | MIT |
| `@types/node` | TypeScript definitions for Node filesystem tests | MIT |

## Fonts & Visual Assets

- **Fonts**: System font stack only (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif` and `ui-monospace`). No external fonts.
- **Icons / Media**: None.
