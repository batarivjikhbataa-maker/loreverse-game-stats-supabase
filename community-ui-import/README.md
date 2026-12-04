# LOREVERSE Community UI import

This directory stages the Discord-style React + TypeScript + Vite UI supplied on 2026-12-04.

## Non-negotiable constraint

The supplied UI is the visual source of truth. Preserve its layout, markup, Tailwind classes, CSS variables, colors, typography, spacing, icons, images, and responsive behavior. Integration changes must be limited to data adapters, auth/session handoff, API calls, and non-visual event/state logic.

## Current staging contents

- `INTEGRATION-PLAN.md` — verified mapping from existing backend endpoints to UI concepts and known capability gaps.
- `src/integration/loreverseApi.ts` — isolated typed API adapter scaffold. It accepts the existing Supabase access token through a callback; it does not create or replace the user's auth session.

## Source import status

The supplied archive contains 33 files, including `App.tsx`, component files, types, seed data, CSS, Vite configuration, and five image assets. Those original source files have not yet been copied into this repository branch. No source UI component has been modified.

## Verified backend blockers

- The existing room-message route selects and inserts `community_room_messages.media`, but the checked-in room migration does not create that column. The adapter intentionally blocks room-message persistence until the live schema is verified and an additive migration is approved.
- The UI prototype contains simulated DMs, fake replies, localStorage-backed demo servers, polls, reactions, pins, and voice controls. These are not equivalent to persisted LOREVERSE backend features.
- The backend has a `voice_enabled` room flag but no verified WebRTC voice transport.

## Safety

This is an isolated feature branch. Do not merge to `main`, deploy, or alter database objects without explicit approval and passing integration tests.
