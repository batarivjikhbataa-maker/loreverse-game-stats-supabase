# Discord Community ZIP — Import Audit

Source archive: `discord-dec-2-2026-12-37-40-am.zip`
Audit date: 2026-12-04
Status: source reviewed; full source upload and build verification remain pending.

## Archive inventory

- 52 files; 3,567,992 uncompressed bytes (~3.4 MiB).
- React 19 + TypeScript + Vite frontend, Express/Node server, WebSocket, Supabase client/repository, voice and direct-call hooks, RBAC/security utilities, one SQL migration, four JPEG assets, and supporting documentation.
- Main app files include `server.ts`, `src/App.tsx`, `src/components/*`, `src/hooks/*`, `src/services/*`, and `src/utils/*`.

## Secret hygiene

- `.env.example` contains placeholders and variable names only; no live key values were found in the scanned text files.
- No PEM/private-key block or recognizable GitHub/OpenAI-style literal token was found.
- `.gitignore` excludes `.env*` while explicitly allowing `.env.example`, plus `.data/`, database files, key files, and build output.
- The code references server-only secret variables such as `SUPABASE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, and Cloudflare TURN credentials. These must be configured only as deployment secrets, never committed or exposed with a `VITE_` prefix.
- A string-pattern scan is not a substitute for secret scanning in GitHub or a full manual review.

## Important Supabase compatibility blocker

The bundled audit document reports these existing production tables: `community_servers`, `community_server_members`, `community_channels`, `community_messages`, `community_invites`, `direct_messages`, and `profiles`.

It also reports that the bundled migration targets a different legacy schema (including `servers`, `server_roles`, `server_members`, `channels`, `direct_threads`, `messages`, `message_reactions`, `custom_emojis`, and `audit_logs`). The source audit explicitly says those names returned `404 PGRST205` in the production project. Do not run that migration against production or enable PostgreSQL writes until the live columns, constraints, and RLS policies are confirmed and a deliberate mapping is implemented.

The same source audit notes that the existing schema's column-level details could not be retrieved using the publishable key. Obtain a read-only schema export from the Supabase SQL editor before designing any write migration.

## Build and verification status

- `package.json` scripts: `dev` = `tsx server.ts`; `build` = `vite build`; `lint` = `tsc --noEmit`.
- A dependency installation attempt in the audit environment timed out. Consequently, no successful Vite build or TypeScript check is claimed.
- The README is still the generic Google AI Studio starter README and should be replaced with LOREVERSE-specific setup, environment, deployment, and security instructions before release.

## Required next steps

1. Upload the complete archive contents to this branch, including source and image assets; the current branch only contains import notes, not the full source tree.
2. Run GitHub secret scanning and dependency/security review.
3. Install dependencies in a suitable environment; run `npm run lint` and `npm run build`.
4. Review server authentication, WebSocket authorization, upload ACLs, RBAC, TURN credential issuance, and rate limits against the intended deployment.
5. Reconcile Supabase schema and RLS using a read-only production schema export.
6. Open a pull request only after the source files and CI checks are present. Keep `main` unchanged until review and explicit approval.
