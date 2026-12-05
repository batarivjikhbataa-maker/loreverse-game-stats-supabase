# LOREVERSE Community: feature-to-production-schema mapping (draft)

**Status:** Draft / evidence-limited  
**Date:** 2026-12-04  
**Scope:** Map the imported Discord-style Community app to the existing production schema without changing production.

## Safety boundary

- This document is a planning artifact only.
- No production SQL migration or data write is authorized by this work.
- Do not execute the archive migration `supabase/migrations/20261124_loreverse_community_rls_search.sql` against production. It creates legacy table names that do not match the observed production model.
- Keep the repository's fail-closed Supabase write guard intact. Do not enable `primaryPostgresWritesEnabled` or bypass UUID/JWT/RLS checks.
- Any unverified field is marked **VERIFY**. Do not infer column names or types from frontend TypeScript models.

## Evidence quality

The current inventory is partial. Existing observations include the core Community tables and some columns shown in user-provided Supabase screenshots/exports. Full definitions, all policies, grants, and every schema object have not yet been independently verified from complete exports. This mapping is not a substitute for a complete read-only schema inventory.

## Feature mapping

| Imported app concept | Observed production object | Confirmed fields / facts | Status and next check |
|---|---|---|---|
| User profile | `profiles` | Profile is linked to the auth user; exact full column list is not established here. | **PARTIAL** — export all columns, defaults, constraints, RLS policies, and profile sync trigger behavior. |
| Server / community | `community_servers` | Table exists; owner relationship was visible in the partial FK inventory. | **PARTIAL** — verify every column, owner FK, uniqueness, slug/invite assumptions, and delete behavior. |
| Server membership | `community_server_members` | `server_id`, `user_id`, `role`, `joined_at` observed; IDs are UUIDs; `role` is text. | **PARTIAL** — verify PK/unique constraints, allowed role values, member status/bans, and RLS. Imported custom role assignment is not equivalent to this single text role. |
| Channel | `community_channels` | `id`, `server_id`, `name`, `description`, `channel_type`, `is_private`, `position`, `created_by`, `created_at` observed in prior schema inspection. | **PARTIAL** — verify types, allowed `channel_type` values, category support, channel permission model, and RLS. |
| Channel message | `community_messages` | Table exists; exact complete column list is not confirmed in this document. Insert triggers were observed. | **PARTIAL** — export all columns, FK/unique/index definitions, trigger bodies, edit/delete semantics, attachment support, and RLS. |
| Invite | `community_invites` | `id`, `server_id`, `token`, `created_by`, `max_uses`, `uses`, `expires_at`, `created_at` observed. | **PARTIAL** — verify token uniqueness, use-count concurrency safety, revocation support, and RLS. |
| Direct-message conversation | `direct_conversations` | `id uuid`, `user_one uuid`, `user_two uuid`, `created_at timestamptz` observed. | **PARTIAL** — verify pair uniqueness/order normalization, FKs, and participant-only RLS. |
| Direct-message message | `direct_messages` | `conversation_id`, `sender_id`, `body`, `read_at` observed. | **PARTIAL** — verify primary key, created timestamp, attachments, edit/delete fields, and RLS. |
| Custom server roles and permission JSON | No matching table confirmed in the observed inventory | Imported app has richer custom roles and permissions; production membership currently exposes a text `role`. | **GAP / VERIFY** — inspect the complete schema before proposing a new normalized role table. Do not serialize permissions into an unverified column. |
| Role-to-channel permission overwrites | No matching table confirmed | Imported app supports per-role/channel permission behavior. | **GAP / VERIFY** — determine whether any existing policy or table implements this. |
| Reactions | No matching table confirmed | Imported app has message reactions. | **GAP / VERIFY** — inspect complete table inventory; if absent, design a separate table with unique message/user/emoji semantics and RLS. |
| Custom emojis | No matching table confirmed | Imported app stores custom emoji concepts. | **GAP / VERIFY** — inspect schema and storage buckets/policies; define upload authorization and ownership. |
| Audit/moderation logs | No matching table confirmed | Imported app includes audit logs, bans, moderation actions. Existing triggers/functions suggest moderation behavior but do not prove a complete audit-log table. | **GAP / VERIFY** — inspect all tables, functions, triggers, and grants. Define append-only access and retention before implementation. |
| Threads / replies | No matching table confirmed | Imported app includes thread concepts. | **GAP / VERIFY** — inspect whether parent-message/thread fields exist in `community_messages`; do not assume. |
| Channel categories | No matching table confirmed | Imported app has categories and category colors. | **GAP / VERIFY** — inspect `community_channels` and all related tables for category fields or ordering support. |
| Voice channels / calls | `community_channels.channel_type` exists; no voice-session/signaling schema confirmed | A channel type alone does not establish working voice infrastructure. | **GAP / VERIFY** — separately design signaling, participant presence, TURN credentials, rate limits, and lifecycle. Do not store TURN secrets in client-visible config. |
| Attachments / uploaded files | No complete mapping confirmed | Imported app has uploaded-file concepts and local JSON persistence. | **GAP / VERIFY** — inventory Supabase Storage buckets, object policies, metadata tables, size/type limits, and orphan cleanup. |
| Presence / online status | No durable production mapping confirmed | Imported app has online status concepts. | **GAP / VERIFY** — define ephemeral presence transport and TTL; do not treat stale DB rows as live presence. |
| DMs notifications | Trigger `trg_notify_direct_message` observed on `direct_messages` INSERT | Trigger exists; full body and payload exposure must be verified from source. | **PARTIAL** — inspect function definition, notification table/provider, and preview privacy. |

## Identifier compatibility

The imported archive seed data uses readable IDs such as `srv-tech`, `user-temuulen`, and `msg-welcome-1`. The observed production schema uses UUID identifiers. These are not interchangeable.

Required approach:
1. Generate new UUIDs for new production records.
2. Maintain an explicit import mapping from source IDs to UUIDs if seed data is ever migrated.
3. Resolve every foreign key through that mapping.
4. Reject unknown or unmapped references.
5. Never weaken the UUID guard to make seed data fit.

## Integration recommendation

Implement a read-only schema adapter first. It should:
- expose typed read methods only;
- use the authenticated user's Supabase JWT so existing RLS remains authoritative;
- fail closed when required columns or policies are absent;
- report schema capability flags based on verified metadata, not assumptions;
- keep the JSON backup path separate from the production database;
- contain no automatic schema mutation or production write path at this stage.

Only after complete schema exports and explicit design approval should a separate migration proposal be drafted. That proposal must include forward migration, rollback/restore plan, RLS policy review, test data, and a staging validation report.

## Exit criteria before any production write is considered

- [ ] Complete read-only export for all relevant tables, columns, constraints, indexes, grants, RLS policies, triggers, and function definitions.
- [ ] Feature-to-schema mapping updated from verified exports.
- [ ] UUID import mapping and duplicate/idempotency strategy specified.
- [ ] RLS tests cover anonymous, member, non-member, owner, moderator, and cross-user DM access.
- [ ] Attachment/storage authorization and voice infrastructure reviewed.
- [ ] Build, lint, and automated tests pass in CI.
- [ ] Staging migration and rollback tested.
- [ ] Explicit user approval for production migration and deployment.

**Current decision: no production writes, no production migration, no merge, and no deployment.**
