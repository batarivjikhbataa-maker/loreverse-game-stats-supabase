# Import readiness status

**Prepared for:** isolated GitHub feature branch / staging review
**Not prepared for:** production merge, production migration, or live activation

## Verified in preparation environment

- Local Node.js version: v22.16.0
- Unit tests: **26 passed, 0 failed** using `node --experimental-strip-types --test tests/*.test.ts`
- Source archive contains the application, static assets, config, documentation, SQL source, and local regression tests.
- `.gitignore` excludes `.env*` except `.env.example`, `.data`, databases, build output, and key files.
- No real credential value is intentionally included in `.env.example`; fill secrets only in a secret manager or local ignored `.env`.

## Not verified / blocking before staging release

1. `npm install --ignore-scripts --no-audit --no-fund` timed out in the preparation environment. A later offline check showed required packages were not cached.
2. `npm run lint` (`tsc --noEmit`) has not passed/been run to completion.
3. `npm run build` (`vite build`) has not passed/been run to completion.
4. The WebSocket Origin and server handler changes have unit-level coverage but no live browser handshake integration test.
5. No end-to-end Supabase Auth, RLS, room/member, message, DM, upload, voice/TURN, or multi-instance staging test has been completed.
6. Production schema evidence is partial. Complete columns, constraints, policies, grants, indexes, and function/trigger definitions are required before schema mapping.
7. The imported domain model has features not yet mapped to confirmed production tables/columns; UUID mapping is not complete.
8. Uploads, JSON persistence, revocation state, and rate limiting remain local/instance-scoped. Durable shared storage, shared rate limiting, backup/restore, and deployment topology must be designed before multi-instance operation.

## Before adding this package to the live LOREVERSE site

- Upload this package to a dedicated feature branch, not `main`.
- Run CI in a network-enabled environment: dependency install, tests, lint, build, secret scan, dependency audit.
- Review the exact source diff and remove/resolve any unused AI Studio/Gemini integration if it is not part of the intended product.
- Use a separate Supabase staging project and complete read-only schema inventory.
- Implement explicit field/UUID mapping and RLS tests; keep `primaryPostgresWritesEnabled: false` until approved.
- Decide shared object storage, rate-limit backend, session persistence, backups, and rollback strategy.
- Configure exact allowed browser origins and server-side secrets in the staging secret manager.
- Test browser WebSocket handshake, cookie auth, private channel access, DM participant checks, uploads, and voice/TURN.
- Obtain explicit owner approval before merge or deployment.

## Non-negotiable production guardrails

- Do not run `20261124_loreverse_community_rls_search.sql` on production.
- Do not enable primary Supabase writes before schema/RLS validation.
- Do not commit service-role keys, session secrets, TURN tokens, or `.env` files.
- Do not deploy this package directly to the WordPress theme root; it is a separate React/Node application and needs an intentional hosting/routing design.
