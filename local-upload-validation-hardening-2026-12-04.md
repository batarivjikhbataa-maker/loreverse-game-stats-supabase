# Local upload validation hardening — 2026-12-04

## Scope

A local-only change was made to the extracted archive at `src/utils/securityGuards.ts`. It adds file-content checks after the existing MIME/extension allowlist:

- PNG, JPEG, GIF, and WEBP signatures are checked.
- PDF files must begin with `%PDF-`.
- ZIP, DOCX, and XLSX payloads must have a ZIP container signature.
- Text-like uploads must be valid UTF-8 and contain no NUL bytes.
- JSON uploads must parse as JSON.

The existing size cap, blocked MIME/extension list, filename sanitization, and allowed-format list remain in place.

## Local tests

Added `tests/securityGuards.test.ts` with four tests:

1. Valid PNG signature accepted; PNG MIME spoofing rejected.
2. PDF MIME declaration without PDF signature rejected.
3. Invalid JSON rejected; valid JSON accepted.
4. Text payload containing a NUL byte rejected.

Command:

```sh
node --experimental-strip-types --test tests/*.test.ts
```

Result: **9 passed, 0 failed** (four new upload-validation tests plus five existing store-isolation tests).

## Limits and follow-up

- This is a lightweight signature/content gate, not full malware scanning or safe document parsing.
- ZIP signatures do not prove that DOCX/XLSX archives are structurally safe; archive expansion limits and deeper Office validation remain necessary before production use.
- Image signature checks do not decode/re-encode images. Add a trusted image decoder/re-encoder before production.
- No dependency install, Vite build, or full TypeScript typecheck was completed; dependency installation previously timed out.
- The modified application source and test file are local to the extracted archive and are **not committed** in PR #7 because the complete 52-file source import is still pending.
- No production data, schema, Supabase settings, or deployment was changed.
