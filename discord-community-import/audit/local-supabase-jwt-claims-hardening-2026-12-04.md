# Supabase JWT Claim Validation Hardening — 2026-12-04

## Scope
Local-only change in the extracted Community archive. No production Supabase project, database, WordPress site, Render service, or deployment was changed.

## Finding addressed
The asymmetric JWKS verification path previously accepted tokens when `iss`, `aud`, or `exp` claims were absent. Signature verification alone is not sufficient: required access-token claims must also be present and valid.

## Local change
- Added `validateSupabaseJwtClaims()` to validate claims after successful asymmetric signature verification.
- Requires exact expected Supabase issuer (`<SUPABASE_URL>/auth/v1`, allowing only trailing-slash normalization).
- Requires audience to include `authenticated`.
- Requires finite, future `exp`.
- Validates optional `nbf` when present, including type and clock-skew allowance.
- Requires non-empty `sub` and `email`.
- Existing JWKS signature verification and the alternate live `/auth/v1/user` verification path remain in place.

## Verification
Ran `node --experimental-strip-types --test tests/*.test.ts` with Node v22.16.0: **25 passed, 0 failed**. Six focused claim-validation tests cover valid claims and missing/mismatched issuer, audience, expiration, not-before, subject, and email.

## Limitations
- These are unit tests of claim validation, not end-to-end Supabase token verification against a live project.
- Build and TypeScript typecheck remain unverified because dependency installation previously timed out.
- The source patch and tests remain local in `/mnt/data/discord-audit`; this audit note alone is committed to the draft PR.
- Confirm compatibility against the actual project's current Supabase JWT configuration in staging before enabling this code.

## Safety status
PR remains draft. No merge, deployment, production data write, schema change, or migration execution occurred.
