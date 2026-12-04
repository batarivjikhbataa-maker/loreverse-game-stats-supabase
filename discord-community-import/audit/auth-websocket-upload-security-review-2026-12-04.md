# Authentication, WebSocket, and Upload Security Review

Date: 2026-12-04  
Scope: Static review of the supplied Discord-style Community archive. No production requests, writes, migrations, or deployments were performed.

## Findings

### 1. WebSocket handshake does not validate Origin — HIGH PRIORITY

`server.ts` creates `new WebSocketServer({ server, path: '/ws' })` and accepts connections without checking the HTTP `Origin` header. The connection handler stores the incoming cookie header and accepts `loreverse_session` from that cookie during `auth:identify`. `authSession.ts` sets this cookie with `SameSite=None; Secure; HttpOnly; Partitioned`.

This combination requires a browser-origin review: a hostile site may be able to initiate a cross-site WebSocket handshake with the user's cookie attached, then attempt the application's cookie-based identify flow. Browser behavior for `Partitioned` cookies and deployment browser matrix must be tested; the code currently has no explicit server-side Origin allowlist to provide defense in depth.

Recommendation: validate `Origin` during the WebSocket upgrade against an explicit configured allowlist of LOREVERSE frontend origins; reject missing or untrusted browser origins. Keep a separate, explicit path for trusted non-browser clients if required. Do not rely only on cookie SameSite behavior.

### 2. Mutation Origin check permits requests with no Origin — MEDIUM PRIORITY

`verifyMutationOrigin()` returns `!origin` when the request has no `Origin` header or expected host. This permits no-Origin requests through this check. Bearer authorization and `X-Requested-With` also bypass the origin comparison. The latter is not by itself proof of exploitability because cross-origin browser requests with custom headers normally require CORS preflight, but the no-Origin allowance should be constrained to explicitly authenticated non-browser routes.

Recommendation: for cookie-authenticated browser mutations, require an exact allowlisted Origin and reject missing Origin. Keep bearer-authenticated API clients on a separately defined policy. Do not use an arbitrary forwarded host as the only trust anchor without confirming reverse-proxy configuration.

### 3. Supabase asymmetric JWT claims are not all mandatory — MEDIUM PRIORITY

In `verifySupabaseAccessToken()`, asymmetric JWT signature verification is performed, but `iss`, `aud`, and `exp` checks are conditional: absent claims are not rejected. `sub` and `email` are required. Supabase-issued tokens should include the expected claims, but the verifier should fail closed if required issuer, audience, and expiration claims are absent or malformed.

Recommendation: require exact expected issuer, `aud` containing `authenticated`, numeric `exp` in the future, and a valid UUID `sub`; reject absent claims. Keep the live `/auth/v1/user` verification fallback for supported symmetric JWTs.

### 4. Upload MIME type is trusted from data URI — MEDIUM PRIORITY

`validateAndSaveUploadedDataUri()` validates declared MIME values and filename extensions against allowlists, but it does not inspect file signatures/magic bytes or decode image content. The server later serves files using the stored MIME type. `X-Content-Type-Options: nosniff` is set, which is useful, but it does not replace content validation.

Recommendation: sniff and validate file signatures; decode and re-encode raster images; validate PDF/Office/ZIP formats; enforce consistent filename extension and detected MIME; consider malware scanning for user-downloadable documents.

### 5. Uploads and rate limits are instance-local — OPERATIONAL RISK

Uploaded file bytes and metadata are written to local disk and JSON store. Upload rate limiting is an in-memory sliding window. This is not shared across multiple instances and does not provide durable shared object storage or globally consistent rate limits.

Recommendation: move uploads to managed object storage with private buckets and signed/authorized retrieval; move rate limiting to a shared store; define retention, backup, and orphan cleanup policies before scaling.

## Positive controls observed

- Upload endpoint requires an authenticated session and applies a per-user in-memory upload limiter.
- Upload payloads are capped at 2.5 MiB per file and attachments are limited to four per message.
- SVG, HTML, scripts, and executable extensions/MIME types are blocked.
- Download route checks uploader ownership or references from accessible profile/server/channel/thread/DM contexts.
- Download route uses path resolution checks, `X-Content-Type-Options: nosniff`, and private cache headers.
- WebSocket messages require an authenticated session after identify and check expiry/revocation on subsequent events.
- Supabase write guard remains disabled by default; no production write path was enabled during this review.

## Verification limits

This is static source review only. No browser CSWSH test, Origin bypass test, JWT mutation/fuzz test, upload polyglot test, multi-instance test, or deployment-proxy test was run. The package install previously timed out, so full build/lint remains unverified. Findings are code-level risks, not confirmation of a live exploit.

## Required before integration

1. Add WebSocket Origin allowlist at handshake/upgrade.
2. Tighten cookie-authenticated mutation Origin policy.
3. Require all mandatory Supabase JWT claims.
4. Add file signature validation and image re-encoding.
5. Move uploads and shared rate limits to durable shared services before multi-instance deployment.
6. Add regression tests for each security boundary.
