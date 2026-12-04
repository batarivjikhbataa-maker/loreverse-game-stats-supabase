# LOREVERSE Community import: safe integration sequence

**Status:** Planning only — production remains disabled  
**Branch:** `feat/discord-community-import`  
**Related PR:** #7 (draft)

## Objective

Integrate the imported Discord-style Community application with the existing LOREVERSE Supabase model without replacing existing data, weakening access controls, or deploying an unverified app.

## Phase 0 — Preserve current state

- Keep PR #7 in draft.
- Do not merge to `main`.
- Do not deploy to WordPress.com or Render.
- Do not run the bundled archive migration on production.
- Keep `primaryPostgresWritesEnabled: false` and all existing fail-closed guards.
- Never commit service-role/secret keys, session secrets, or TURN credentials.

**Exit:** current production behavior remains unchanged.

## Phase 1 — Complete read-only discovery

1. Export the full column/constraint/index/grant/RLS inventory for all Community and profile tables.
2. Include `direct_conversations` and any tables/functions referenced by Community triggers.
3. Retrieve complete definitions for all relevant functions and triggers.
4. Inspect Storage buckets and object policies.
5. Verify whether roles, reactions, threads, audit logs, attachments, and presence already have schema support.
6. Save evidence with timestamps and distinguish confirmed facts from unresolved questions.

**Exit:** no schema object needed by the import remains unclassified.

## Phase 2 — Contract and adapter

- Define a canonical typed domain contract for profiles, servers, memberships, channels, messages, invites, conversations, and DM messages.
- Map each field to a verified production column. Unknown fields remain unavailable rather than silently defaulted.
- Implement read-only repository methods first.
- Keep authenticated JWT/RLS context; do not use service-role access from the browser.
- Add capability checks so unsupported UI features are hidden or explicitly disabled.
- Keep the archive's JSON persistence as a development/backup mechanism only; do not treat it as a multi-instance production database.

**Exit:** read-only integration works against a staging project and cannot mutate production.

## Phase 3 — Security and behavior tests

Required tests:
- anonymous user cannot read private channels or protected messages;
- non-member cannot read server-private resources;
- member can read only channels permitted by policy;
- owner/moderator permissions are checked server-side;
- user A cannot read user B's DM conversation;
- invite expiry, maximum uses, revocation, and concurrent redemption are safe;
- message spam/duplicate guard is race-safe;
- economy fields cannot be changed through client-supplied profile updates;
- upload authorization prevents cross-server and cross-user access;
- WebSocket events validate identity and channel membership;
- voice signaling validates room membership and never exposes TURN secrets.

**Exit:** automated tests pass and the threat model has no unresolved critical/high findings.

## Phase 4 — Migration proposal (not execution)

Only if verified schema gaps require new tables:
- write a separate migration against the actual `community_*` schema;
- include explicit FK and unique constraints;
- define least-privilege RLS policies;
- define indexes from real query patterns;
- provide a rollback plan and backup/restore checkpoint;
- validate migration on a disposable staging database;
- document any data backfill and UUID mapping.

Do not reuse the archive's legacy migration as-is.

## Phase 5 — Controlled activation (requires separate approval)

Activation is a later, separate decision. It requires:
- explicit approval to run a named migration on a named project;
- a verified backup and rollback checkpoint;
- staging test evidence;
- explicit approval to merge;
- explicit approval to deploy;
- post-deploy smoke tests and monitoring.

Until then, the production write flag remains false and no deployment is initiated.

## Current state

| Item | State |
|---|---|
| Static archive review | Done (static only) |
| Partial production schema observations | Done (incomplete evidence) |
| Feature-to-schema mapping | Draft |
| Complete schema/function/RLS review | Pending |
| Read-only adapter implementation | Not started |
| Build/lint verification | Not verified |
| Production migration | Not authorized |
| Merge/deployment | Not authorized |

This plan is deliberately conservative: the imported app is richer than the schema currently evidenced, and the bundled migration targets a different legacy table model.
