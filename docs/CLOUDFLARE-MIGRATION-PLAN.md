# LOREVERSE Cloudflare Migration Plan

## Goal
Move LOREVERSE toward one repository, one application surface, one API layer, and one Supabase PostgreSQL database while preserving the existing production system until the replacement is verified.

## Current baseline (verified from main)
- Repository: `batarivjikhbataa-maker/loreverse-game-stats-supabase`
- Root npm workspace currently contains `loreverse-game-stats-mvp`.
- Backend is Node.js + TypeScript + Express 4.
- Current API routes include profiles, Genshin, library, links, stats, marketplace, community, community rooms, and AI.
- Current frontend is served from the Express app's static public directory; Community UI is built from `community-ui`.
- Supabase JS client is already used for Supabase Auth/PostgreSQL operations.
- Render is the current hosting target. Keep it running during migration.

## Target architecture
- GitHub: one repository and CI.
- Cloudflare Pages: static React/Vite frontend and global asset delivery.
- Cloudflare Workers: API entry point and request orchestration.
- Supabase: single PostgreSQL database, Auth, Storage, and Realtime.
- No Redis at the start. Add cache only after query/latency measurements show a need.

## Important runtime constraints
- Do not port the Express server wholesale without a compatibility audit.
- Workers Free has a 10 ms CPU-time limit per invocation and a daily request quota. Network waiting time is not the same as CPU time, but heavy synchronous work, large transformations, and long-running jobs are unsuitable.
- Use Supabase's HTTPS client/API from Workers initially; avoid assuming a persistent direct PostgreSQL TCP connection is available.
- Move CPU-heavy or long-running tasks (large imports, bulk media processing, scheduled sync) to a separate job/queue design if needed. Do not put them in a normal request handler.
- Validate each Node.js dependency against Workers compatibility before migration. The OpenAI SDK, Steam integration, crypto/state handling, file/path usage, and Express middleware require explicit tests.

## Migration phases
1. **Baseline audit**: inventory all routes, environment variables, dependencies, database tables/RLS policies, scheduled/background work, and frontend API calls. Capture current API latency and error rate.
2. **Compatibility spike**: create a small Worker that validates Supabase JWTs and calls a read-only Supabase endpoint. Test deployment, secrets, CORS, and response latency.
3. **Frontend split**: build the current frontend as a Pages static site without changing the live Render service. Keep the existing API URL configurable.
4. **API migration by module**: port low-risk read endpoints first (health, public config, profiles/read-only), then library/stats, then marketplace/community writes, then Steam/AI integrations after compatibility tests.
5. **Data and security validation**: preserve existing Supabase project and user IDs; verify RLS, server-only secrets, rate limiting, input validation, and audit logs.
6. **Performance testing**: measure p50/p95 latency, cold/first-request behavior, CPU time, DB query time, cache hit rate if cache is added, and concurrent request behavior.
7. **Cutover**: switch API routing/domain only after parity tests pass. Keep Render available as rollback until the new system is stable.

## Acceptance criteria
- Existing users can sign in without account migration or changed user IDs.
- Existing Community rooms, channels, messages, Game Library, profiles, and Marketplace records remain intact.
- All existing API routes have documented replacements and automated tests.
- No service-role key or private API key is exposed in browser code.
- Main user journeys work on mobile and desktop.
- p95 latency and error rate are measured under a representative test load.
- Rollback to the current Render deployment is documented and tested.

## Explicit non-goals for the first migration
- No immediate database replacement.
- No immediate Redis requirement.
- No destructive WordPress content migration.
- No production DNS switch before staging validation.
- No deletion of the current Render service during the migration.
