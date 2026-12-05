# WebSocket Identity Re-authentication Guard — 2026-12-04

## Scope
Local-only change in the extracted Community archive. No production service or data was changed.

## Change
After a WebSocket connection has successfully authenticated, a second `auth:identify` event on the same socket now closes the connection with code 4008. A user/session identity is therefore immutable for the lifetime of that socket; changing accounts or sessions requires a new WebSocket connection.

## Rationale
The client sends `auth:identify` once on socket open. Allowing later identity replacement on the same connection creates unnecessary state-transition complexity and could leave subscriptions/presence associated with a prior identity. This guard makes the intended one-identity-per-connection lifecycle explicit.

## Verification
The existing local suite remains **26 passed, 0 failed** on Node v22.16.0. This guard is in the server event handler and has not yet received an end-to-end WebSocket integration test.

## Limitations and status
- Build/typecheck remain unverified because dependency installation timed out.
- The source patch and tests remain local; only this audit note is committed to draft PR #7.
- No merge, deployment, production data write, schema change, or migration execution occurred.
