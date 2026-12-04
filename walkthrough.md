# Security Summary

**Reviewed Files:** 13 modified application files (`server.ts`, `src/utils/securityGuards.ts`, `src/hooks/useDirectCall.ts`, `src/hooks/useVoiceChannel.ts`, `src/components/ChatArea.tsx`, `src/components/DirectCallModal.tsx`, `src/components/ChannelSidebar.tsx`, `src/components/Modals.tsx`, `src/components/WebsiteAuthGate.tsx`, `src/services/supabaseClient.ts`, `src/services/rtcIceConfig.ts`, `src/App.tsx`, `src/types.ts`) plus `src/utils/authSession.ts`, `src/utils/serverRbac.ts`, and `.env.example`.

## Issues Resolved

| Severity | Finding | Resolution | File |
|---|---|---|---|
| High | Any authenticated user could reference another user's private `/api/uploads/:fileId` asset in `user:update` (`avatarUrl`) or `message:send` (`attachments`), bypassing download authorization checks | Added `isAllowedUploadReferenceForUser(userId, url)` and enforced it on both `user:update` (`avatarUrl`) and `message:send` (`attachments`) before saving or broadcasting | `server.ts` |
| Medium | `sanitizeIncomingAttachments` blocked signed URLs returned by `uploadAttachmentSecure()` when Supabase Storage uploaded successfully (`https://<project>.supabase.co/storage/v1/object/sign/...`), and needed strict encoded traversal rejection (`%2e%2e`) | Updated `sanitizeIncomingAttachments` to accept verified HTTPS Supabase Storage signed URLs matching the configured `SUPABASE_URL` origin while rejecting unverified external URLs, blocked extensions, and raw/percent-encoded `..` dot segments | `src/utils/securityGuards.ts`, `server.ts` |
| Medium | Cosmetics admin collection create/update endpoints did not validate `coverImageUrl`, allowing `javascript:` or malformed URLs | Enforced `validateSafeExternalOrAssetUrl` on `coverImageUrl` in `POST /api/cosmetics/admin/collections` and `PATCH /api/cosmetics/admin/collections/:id` | `server.ts` |
| Medium | Direct call `call:invite` lacked per-user rate limiting and accepted unverified `threadId` values | Added `callInviteLimiter` (10 invites/min per user) and verified `threadId` against `store.directThreads` membership for both participants | `server.ts` |
| Medium | Rapid hangup/reject/channel-switch during async `getUserMedia` or ICE fetch could leak active camera/microphone `MediaStreamTrack`s or leave duplicate `RTCPeerConnection` state; `replaceTrack(null)` on video disable broke subsequent camera/screen re-enable lookups | Added epoch cancellation guards (`callEpochRef` / `voiceEpochRef`), `pcInitPromiseRef` deduplication, and `pc.getTransceivers()`-based sender lookup across `useDirectCall` and `useVoiceChannel` | `src/hooks/useDirectCall.ts`, `src/hooks/useVoiceChannel.ts` |
| Low | Channel typing debounce and message-highlight timers in `ChatArea` were not cleared on target switch / unmount | Added cleanup in `useEffect` on `activeTargetId` change and component unmount | `src/components/ChatArea.tsx` |

## Safeguards Verified

- **Authentication & Session Revocation:** Protected HTTP endpoints (`/api/website/auth/session`, `/api/rtc/ice-servers`, `/api/cosmetics`, `/api/search`, `/api/uploads`, `/api/servers/:serverId`) require a valid HMAC-SHA256 session cookie or Bearer token and check `revokedSessions` on every request (`server.ts`, `src/utils/authSession.ts`). Unauthenticated WebSocket connections receive `auth:rejected` and close with `4001`.
- **Role-Based Access Control:** Admin cosmetic routes enforce `isAppModeratorOrAdmin`, server deletion enforces `srv.ownerId === actorId` plus exact server name confirmation, and server/channel/role mutations validate hierarchy and permissions server-side (`server.ts`, `src/utils/serverRbac.ts`).
- **Signaling Isolation:** Direct call (`call:invite`, `call:accept`, `call:reject`, `call:end`, `call:signal`) and voice mesh (`rtc:signal`) events are routed strictly to verified call participants or same-channel voice participants; non-participants receive errors or are dropped.
- **Data & Secret Hygiene:** Existing Supabase migrations and production store `.data/huree-store.json` were preserved untouched (SHA-256 verified). Client production bundle `dist/` contains no `SESSION_SECRET`, `TURN_CREDENTIAL`, or Supabase `service_role` keys.

---

## PoC Verification

All checks below were executed against an isolated test runtime (`HUREE_DATA_ENV=test`, `HUREE_STORE_PATH=/tmp/audit-e2e-store.json`) and TypeScript unit imports so production `.data/huree-store.json` was untouched:

1. **Protected Routes & WebSocket Auth Rejection**
   - Unauthenticated `GET /api/website/auth/session`, `GET /api/rtc/ice-servers`, `GET /api/cosmetics`, `GET /api/search?q=test`, `POST /api/uploads`, `DELETE /api/servers/srv-tech`, and `POST /api/cosmetics/admin/collections` all returned `401`.
   - Unauthenticated WebSocket `auth:identify` without a token returned `{ type: "auth:rejected", code: "UNAUTHENTICATED" }`.
2. **Session Logout Revocation**
   - `POST /api/website/auth/logout` with `Authorization: Bearer <token>` returned `200`; subsequent `GET /api/website/auth/session` with the same token returned `401`.
3. **Upload ACL & Cross-User Reference Blocking**
   - Uploading an `.exe` payload to `POST /api/uploads` returned `400`.
   - Uploading a valid PNG returned `201` with `/api/uploads/<id>`; fetching that URL unauthenticated returned `401`, fetching as another user returned `403`, and attempting to attach or set it as `avatarUrl` via WebSocket as another user returned `{ type: "error" }`.
4. **Supabase Signed Storage URL Allowlist & Traversal Guard**
   - Verified `sanitizeIncomingAttachments` accepts `https://projdemo.supabase.co/storage/v1/object/sign/community-uploads/...` when `allowedSupabaseOrigin` matches, and rejects untrusted HTTPS hosts, raw `..`, and encoded `%2e%2e` traversal segments.
5. **RBAC & Call/Voice Signaling Isolation + Rate Limit**
   - Verified non-admin `POST /api/cosmetics/admin/collections` and non-owner `DELETE /api/servers/:serverId` both return `403`.
   - Verified a third WebSocket user (`eve_mn`) receives zero `call:*` events during an active call between `alice_mn` and `bob_mn`, cannot spoof `call:accept`/`call:signal`/`call:end` or `rtc:signal`, socket disconnect removes voice participation immediately, and >10 `call:invite` attempts within 60s trigger rate-limit rejection.
6. **ICE Server Config (`STUN` vs `TURN`)**
   - Verified `/api/rtc/ice-servers` returns STUN-only (`turnConfigured: false`) when `TURN_*` env vars are unset and returns STUN + TURN credentials (`turnConfigured: true`) when `TURN_URL`, `TURN_USERNAME`, and `TURN_CREDENTIAL` are set.
