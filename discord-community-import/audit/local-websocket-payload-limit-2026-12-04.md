# WebSocket Payload Limit — 2026-12-04

## Scope
Local-only hardening of the imported Community archive. No production service or data was changed.

## Change
- Set the WebSocket server `maxPayload` to **1 MiB**.
- File bytes are uploaded through the separate authenticated `POST /api/uploads` HTTP route, not through WebSocket event frames.
- Added a shared constant and a regression test to prevent accidental removal or drift of the limit.

## Verification
Full local suite: **26 passed, 0 failed** using Node v22.16.0 with experimental TypeScript stripping.

## Rationale and limits
The `ws` library's default maximum payload is much larger than the event protocol needs. A 1 MiB cap reduces memory/CPU exposure from oversized frames. This does not replace per-event rate limits, connection limits, or distributed rate limiting. The WebSocket integration/build has not been typechecked or exercised end-to-end because dependency installation previously timed out.

## Repository and production status
Only this audit note is committed to draft PR #7. The application source change and test remain local. No merge, deployment, migration, production write, or schema change occurred.
