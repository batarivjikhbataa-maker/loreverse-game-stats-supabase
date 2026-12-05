# Community persistence and runtime deployment review

**Status:** Static review only  
**Date:** 2026-12-04  
**Source:** Imported archive `server.ts`, `src/utils/storePersistence.ts`, `src/utils/storeIsolation.ts`, `package.json`, and `.env.example`.

## Executive finding

The imported Community server currently treats a local JSON file as its primary application store. It has useful local-file safeguards (atomic replacement, restrictive file mode, lock file, revision conflict detection), but those safeguards do not make local JSON storage a suitable shared database for horizontally scaled, ephemeral, or serverless deployment.

Until the actual hosting runtime and persistent-volume configuration are confirmed, this app must not be treated as production-ready for durable Community data. Supabase integration in the archive is not yet a complete replacement persistence adapter.

## Confirmed implementation details

### Local store

- `server.ts` sets `DATA_DIR` to a `.data` directory beside the server module.
- The live store path is resolved through `resolveStoreEnvironment(DATA_DIR)`; the store is loaded at process startup.
- The store contains users, servers, channels, messages, direct threads, website accounts, revoked session IDs, cosmetic collections/notifications, and uploaded-file metadata.
- If an existing store cannot be read or does not pass the basic shape check, `loadStore()` falls back to seed data and writes a new JSON store. This behavior requires careful operational review: an unreadable or malformed existing file must not be mistaken for an empty/new installation in production.
- The app schedules writes and uses `persistStoreAtomicWithLock()` for persistence.

### File-write safeguards

`src/utils/storePersistence.ts` implements:
- temporary-file write followed by fsync and atomic rename;
- file mode `0600` for newly created files;
- an advisory lock file created with exclusive-create semantics;
- stale-lock cleanup after a fixed age;
- revision comparison that fails closed when disk revision is newer than the process's known revision.

These are positive protections against partial writes and some concurrent-process overwrite scenarios. They do not provide database transactions, row-level concurrency, cross-host locking, backups, point-in-time recovery, or a shared storage layer.

### Upload storage

- Uploaded file metadata is stored in the JSON store.
- The server writes uploaded bytes to a local uploads directory derived from the store path.
- This means both the metadata file and upload directory need durable storage and coordinated backup/restore.
- A local filesystem path is not automatically shared between multiple service instances.

### Session state

- Revoked session IDs are stored in the JSON store and loaded into an in-memory set at process startup.
- If instances do not share the same durable store, revocation state can diverge between instances.
- The deployment design must establish whether session signing keys and revocation state are stable and shared across instances.

### Runtime configuration

- The package declares `dev: tsx server.ts`, `build: vite build`, `start: node server.ts`, and `lint: tsc --noEmit`.
- No successful build or lint run has been verified in this review.
- `.env.example` contains placeholders and identifies server-only Supabase secret and TURN credentials. Those secrets must remain server-side and must not be exposed through `VITE_` variables.
- The exact production runtime, persistent disk attachment, instance count, autoscaling policy, and backup policy have not been established from the archive.

## Risks and required decisions

| Area | Finding | Required decision before production |
|---|---|---|
| Durable data | JSON file is primary local store | Confirm durable persistent volume, backup schedule, restore test, and data-loss objective; otherwise replace primary persistence with Supabase/Postgres. |
| Multiple instances | File lock is local filesystem coordination | Do not scale horizontally on independent local disks. Use a shared transactional database or prove a supported shared-volume design with tested locking semantics. |
| Malformed store | Loader falls back to seed and writes a new store after read/shape failure | Change production behavior to fail startup and preserve the original file; require an explicit recovery command for repair/reseed. |
| Uploads | Local upload directory plus JSON metadata | Move to object storage with authenticated upload/download policies and durable metadata; test orphan cleanup and backup/restore. |
| Session revocation | Revocations stored locally and cached in memory | Use shared durable revocation/session state or short-lived access tokens plus a verified centralized strategy. |
| Concurrency | Revision conflict aborts writes rather than merging domain records | Define retry and conflict handling; test simultaneous requests and process restarts. |
| Operational recovery | No backup/restore evidence in the archive | Document backup cadence, retention, restore drill, and incident procedure. |
| Supabase adapter | Schema probe and guarded repository code exist, but no complete domain adapter was verified | Keep writes disabled; implement and test read-only mapping against verified schema first. |

## Required changes before any production use

1. **Fail-safe startup:** distinguish first boot from unreadable/corrupt existing store. Never overwrite an existing unreadable store with seed data automatically.
2. **Persistence decision:** choose one authoritative production store. Preferred direction is Supabase/Postgres for relational Community state, with object storage for uploads. Do not run JSON and Postgres as competing primaries.
3. **Multi-instance safety:** document deployment topology and prove the persistence model works under restart, concurrent requests, and multiple instances.
4. **Upload migration:** store binary files in object storage; keep only validated metadata and object keys in Postgres.
5. **Session consistency:** centralize session/revocation semantics and keep secrets out of browser bundles.
6. **Recovery:** test backups and restores before importing real user data.
7. **Verification:** run build, type-check, and automated tests in CI; inspect startup and health-check behavior in staging.

## Current decision

- No production data writes.
- No production migration.
- No deployment or scale-out.
- Keep Supabase write guard disabled.
- Keep PR #7 in draft.

This review is static. It does not establish whether the current Render/WordPress deployment has a persistent disk attached, whether the server runs as one instance, or whether a production backup exists. Those facts must be checked in the actual hosting configuration.
