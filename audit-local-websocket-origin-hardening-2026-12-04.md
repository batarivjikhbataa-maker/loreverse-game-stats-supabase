# Local WebSocket Origin Hardening — 2026-12-04

## Scope
Local-only hardening of the imported Discord-style Community archive. No production service, database, WordPress site, Render deployment, or production migration was changed.

## Change
- Added `src/utils/websocketOrigin.ts` with exact-origin parsing and validation.
- `/ws` now uses the `ws` server's handshake verification callback and rejects browser connections unless the request Origin exactly matches an entry in `LOREVERSE_ALLOWED_ORIGINS`.
- Rejects `null`, malformed, non-HTTP(S), duplicate Origin headers, unlisted origins, and lookalike subdomains.
- Origin-less clients are denied by default. `LOREVERSE_ALLOW_ORIGINLESS_WS_CLIENTS=true` is an explicit opt-in for trusted non-browser clients.
- Added `.env.example` entries documenting both settings. No real domain or secret was added.

## Verification
Executed `node --experimental-strip-types --test tests/*.test.ts` on Node v22.16.0: **15 passed, 0 failed**. The six WebSocket Origin tests cover exact allowlist match, unlisted/lookalike origins, null/malformed/non-HTTP/duplicate headers, missing Origin default-deny and explicit opt-in, localhost allowlisting, and malformed allowlist entries.

## Limitations
- This verifies the pure Origin decision helper, not a live browser handshake or full WebSocket integration.
- Full dependency installation previously timed out; Vite build and TypeScript typecheck remain unverified.
- The source patch and tests remain local in `/mnt/data/discord-audit`; this audit note alone is committed to the draft PR. The archive's runnable application source has not been uploaded to the repository.
- Production `LOREVERSE_ALLOWED_ORIGINS` has not been configured. Until an approved exact origin is added, browser WebSocket handshakes will be rejected; this is intentionally fail-closed.

## Safety status
PR remains draft. No merge, deployment, production database write, schema change, or migration execution occurred.
