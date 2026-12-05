# Integration Readiness Gate — 2026-12-04

## Current decision
**NOT READY to merge, deploy, or enable Community in production.** Continue only in the isolated branch and local archive until the blocking evidence and verification steps below are complete.

## Completed locally
- Store isolation regression tests.
- Upload file-signature/content checks for supported formats.
- Strict WebSocket Origin allowlist with default-deny for missing Origin.
- WebSocket inbound payload cap: 1 MiB.
- WebSocket identity immutability after successful identify.
- Mandatory claims validation on the asymmetric Supabase JWKS path.
- Mutation Origin regression tests.
- Local Node test suite: 26 passed, 0 failed (Node v22.16.0, experimental TypeScript stripping).

## Still blocking
1. **Dependency installation / build / typecheck:** `npm install --ignore-scripts --no-audit --no-fund` timed out again. Offline install confirms the npm cache lacks `@google/genai`. Therefore Vite build and TypeScript typecheck are not verified.
2. **Full source upload:** the runnable 52-file archive and local security patches/tests are not committed as app source in this PR. The PR currently contains audit documents and read-only SQL inventory scripts only.
3. **Production schema evidence:** complete read-only exports are still required for columns, constraints, RLS policies, indexes, grants, triggers, and function definitions. Current screenshots/observations are partial.
4. **Schema reconciliation:** imported app features and legacy migration do not map directly to observed `community_*` and DM tables. The bundled migration must not be run on production.
5. **Staging integration:** no live browser handshake, Supabase auth, membership/permissions, message/DM, upload, voice/TURN, or multi-instance test has been completed.
6. **Operations:** durable shared upload storage, shared rate limiting, backup/restore, and deployment topology must be confirmed before scaling.

## Explicitly unchanged
- PR #7 remains Draft; `main` is unchanged.
- Supabase primary PostgreSQL writes remain disabled.
- No production migration or data write was run.
- No WordPress.com or Render deployment was started.

## Next required inputs / actions
- Run dependency install and CI in a network-enabled runner (GitHub Actions or local environment with npm registry access); attach passing lint/build logs.
- Provide the complete read-only Supabase schema exports listed in `02_read_only_extended_schema_inventory.sql`.
- Upload/commit the full archive source and local patches to the feature branch, then run CI and review the exact diff.
- Implement and test the deliberate field/UUID mapping against staging, not production.
