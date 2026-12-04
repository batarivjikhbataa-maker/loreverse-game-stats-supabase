# LOREVERSE Community UI Integration Plan

## Non-negotiable UI constraint

The supplied React UI is the visual source of truth. Do not redesign, restyle, rearrange, rename visible controls, or change component layout. Preserve the original component markup, Tailwind classes, CSS variables, spacing, colors, typography, responsive behavior, and image assets. Integration belongs in data adapters, API clients, authentication/session handling, and event handlers.

## Existing backend verified on `main`

Backend source root: `loreverse-game-stats-mvp/`

- `src/app.ts` mounts `/api/community` and `/api/community/rooms`.
- `src/routes/community.ts` provides public feed, room-scoped posts, post creation, comments, presence, and online players.
- `src/routes/community-rooms.ts` provides room discovery, user's rooms, create/update/join/leave/close, member listing and role updates, room messages, and custom room emojis.
- `src/supabase.ts` verifies Supabase access tokens and creates user-scoped database clients.
- Existing SQL migrations define room membership, message persistence, role management, and RLS. Do not run or alter migrations as part of the UI import.

## UI-to-backend mapping

| Supplied UI concept | Existing backend mapping | Integration rule |
|---|---|---|
| Server rail / server card | `GET /api/community/rooms`, `GET /api/community/rooms/mine` | Adapt room records to the UI's `Server` view model; do not add a new server table. |
| Text channel / chat view | `GET /api/community/rooms/:roomId/messages` | Treat the room as the conversation container. Any visible channel labels are presentation-only unless a channel API is added later with approval. |
| Message composer | `POST /api/community/rooms/:roomId/messages` | The route selects and inserts a `media` column, but the checked-in room migration does not create that column. Therefore both room-message reads and writes are blocked by the checked-in schema unless the live database has an undocumented/manual column; verify the live schema before wiring message persistence. Do not persist demo-only stickers, polls, or embeds as if the API supports them. |
| Member list | `GET /api/community/rooms/:roomId/members` | Map actual profiles and roles. Do not fabricate online states or member activity. |
| Create server modal | `POST /api/community/rooms` | Map the form to title, description, gameId, gameName, visibility, maxMembers, voiceEnabled. |
| Invite / join | `POST /api/community/rooms/:roomId/join` | Private rooms require the invite code. Never expose stored invite-code hashes. |
| Leave room | `POST /api/community/rooms/:roomId/leave` | Preserve owner restrictions returned by the backend. |
| Room settings / role actions | `PATCH /api/community/rooms/:roomId`, `PATCH /api/community/rooms/:roomId/members/:userId/role` | Backend authorization remains authoritative. |
| Room custom emoji | `GET/POST/DELETE /api/community/rooms/:roomId/emojis` | Use only the room emoji endpoints and their storage rules. |
| Community feed | `GET /api/community/posts`, `POST /api/community/posts` | Keep global posts separate from room chat messages. |
| Post comments | `POST /api/community/posts/:postId/comments` | Use the existing comment endpoint. |
| Online presence | `POST /api/community/presence`, `GET /api/community/players` | Respect the backend's 90-second in-memory presence window; it is not durable presence. |

## Authentication and API contract

1. Load public Supabase configuration from `GET /api/config`.
2. Use the existing Supabase Auth session; attach its access token as `Authorization: Bearer <token>` to protected API calls.
3. Validate the current identity with `GET /api/me` before enabling authenticated room actions.
4. Never place a service-role key in the browser.
5. Keep backend authorization and RLS authoritative. UI role checks are display logic only.

## Known capability gaps — do not fake these

- The supplied demo has localStorage seed data and simulated replies. Production data must come from the existing API instead.
- The UI models multiple channels, direct messages, friends, polls, pinned messages, and rich message features. The current backend does not expose equivalent persistent APIs for all of them. Keep unsupported demo-only interactions disabled or clearly local-only; do not silently present them as saved.
- The room schema has a `voice_enabled` flag and the UI has a voice-stage view, but no WebRTC/voice transport service is present in the inspected backend. A voice-stage screen is not proof of working voice chat.
- The room-message route selects and inserts a `media` database column, but the checked-in `20261203120000_community_rooms.sql` migration creates `community_room_messages` without that column. Therefore both room-message reads and writes are blocked by the checked-in migration unless the live database has an undocumented/manual column. The endpoint does not currently persist polls, message reactions, pins, edits, reply threads, or sticker IDs.

## Safe implementation sequence

1. Import the supplied source files and image assets unchanged into an isolated feature branch.
2. Add a typed API client and view-model adapters in new files; avoid edits to the supplied visual components wherever possible.
3. Replace demo state as the source of truth with authenticated API data; retain purely visual UI state locally. Keep room-message reads and writes unavailable until the `community_room_messages.media` schema mismatch is verified and resolved through an approved additive migration.
4. Add integration tests for auth, room discovery, create/join/leave, member roles, message read/write, and global posts/comments.
5. Compare desktop and mobile screenshots against the supplied original to confirm no visual drift.
6. Do not merge to `main`, deploy, or apply database migrations without explicit approval.

## Current status

This plan is committed only to `feature/loreverse-community-ui-import`. No source UI files have yet been imported, no backend files or database objects have been changed, and no production deployment has been made.
