# Community import static code review — 2026-12-04

## Scope
Reviewed the extracted 52-file Community archive locally, focusing on:
- `src/services/supabaseCommunityRepo.ts`
- `src/types.ts`
- `supabase/migrations/20261124_loreverse_community_rls_search.sql`
- `package.json`

No production database calls, writes, migrations, or deployments were performed.

## Findings

### 1. Fail-closed write guard is present and must remain
`assertPostgresWritePreconditions()` rejects writes when:
- Supabase is not configured;
- actor ID is not a UUID;
- record ID (when supplied) is not a UUID;
- caller JWT is missing;
- the last schema audit has not verified columns and explicitly enabled PostgreSQL primary writes.

The default persistence state is `json_backup_strict_postgres_schema_pending`; `primaryPostgresWritesEnabled` is false. Preserve this behavior until the production schema mapping and tests are complete.

### 2. The bundled migration is incompatible with the observed production model
The migration creates a legacy model using tables such as:
`servers`, `server_roles`, `server_members`, `channels`, `direct_threads`, `messages`, `message_reactions`, `custom_emojis`, and `audit_logs`.

The observed production model instead uses:
`community_servers`, `community_server_members`, `community_channels`, `community_messages`, `community_invites`, `direct_messages`, `profiles`, and additionally `direct_conversations`.

Do not execute the bundled migration on production. It is not a migration for the current production schema.

### 3. Domain model is richer than the observed production schema
The frontend types include custom server roles with permission JSON, channel categories and voice channels, per-role channel overwrites, reactions, custom emojis, audit logs, threads, and other community state. The observed production table list does not establish that all these capabilities have corresponding production tables/columns.

Treat these as feature-to-schema gaps to map deliberately. Do not silently discard data or assume a missing table exists.

### 4. Identifier mismatch
The imported app has human-readable seed identifiers, while observed production primary/foreign key fields use UUIDs. The existing UUID guard is correct and must not be bypassed. Define a stable mapping strategy based on authenticated Supabase user IDs and database-generated UUIDs before importing any seed or live data.

### 5. Build and lint are not verified
The package scripts define `build: vite build` and `lint: tsc --noEmit`. A prior dependency installation attempt timed out, so there is no verified passing build or typecheck. Do not claim the imported app is production-ready until dependencies install and both commands pass in a reproducible environment.

## Recommended next implementation sequence

1. Obtain complete machine-readable exports for production columns, constraints, RLS state/policies, indexes, grants, helper functions, and trigger functions (including `direct_conversations`).
2. Produce an explicit field-by-field mapping matrix from frontend entities to actual production columns.
3. Identify unsupported features and decide whether to implement them using existing tables, add a separately reviewed migration, or defer them.
4. Implement read-only repository adapters first; verify authenticated identity and RLS behavior.
5. Add isolated integration tests for reads, membership, private-channel access, message send/read, DM participants, role changes, and profile economy fields.
6. Only after successful tests, prepare write adapters and migration/rollback scripts for a separate review.
7. Keep production writes and deployment disabled until the owner explicitly approves.

## Status
Static code review is complete for the files listed above. Schema mapping, code modifications, build verification, integration tests, and deployment remain pending.
