# LOREVERSE Community — production schema observations (2026-12-04)

## Evidence source
Manual screenshots of Supabase SQL Editor results supplied by the project owner. This is a partial visual audit, not a machine-exported schema dump. Values that are clipped or not visible are intentionally not inferred.

## Confirmed from the screenshots

- The production schema contains these Community-related public tables: `community_servers`, `community_server_members`, `community_channels`, `community_messages`, `community_invites`, `direct_messages`, and `profiles`.
- A columns query returned 51 rows across the scoped tables. The visible `community_channels` columns include `id uuid`, `server_id uuid`, `name text`, `description text`, `channel_type text`, `is_private boolean`, `position integer`, `created_by uuid`, and `created_at timestamp with time zone`. The visible `community_invites` columns include `id uuid`, `server_id uuid`, `token text`, `created_by uuid`, `max_uses integer`, `uses integer`, `expires_at timestamp with time zone`, and `created_at timestamp with time zone`. The screenshot shows only part of the 51-row result.
- A constraints query returned 12 rows. Visible foreign-key relationships include channel → server/creator, invite → server/creator, message → channel/author, membership → server/user, server → owner, direct message → conversation/sender, and profile → auth user. Full definitions and delete/update actions are not readable in the screenshots.
- A policy query returned 22 policies across the scoped tables. Visible policy names/descriptions indicate channel read/create/update/delete controls; invite create/revoke/view controls; message read/send/edit controls; membership roster/remove/role controls; server discovery/update/delete controls; direct-message read/send/read-receipt controls; and profile self/staff read controls. The policy expressions and role/command columns are clipped, so policy safety has not yet been verified.
- A trigger query returned 7 rows. Visible triggers include message award XP, message moderation guard, member welcome event, direct-message notification, profile economy-field protection, and public chat profile synchronization (insert and update).
- A helper-function query returned 4 functions: `community_can_read_channel(p_channel_id uuid)`, `community_has_role(p_server_id uuid, p_roles text[])`, `community_is_member(p_server_id uuid)`, and `is_staff(allowed_roles text[])`.
- A separate screenshot shows 8 economy-related functions, including `claim_lore_achievement`, `claim_lore_daily_quest`, `claim_lore_daily_reward`, `grant_lore_reward`, `is_staff`, `protect_profile_economy_fields`, `redeem_lore_coins`, and `review_bug_report`. These are not evidence that the Community client integration is complete.
- A screenshot shows a `direct_conversations` table with columns `id uuid`, `user_one uuid`, `user_two uuid`, and `created_at timestamptz`. This table was not in the original seven-table scoped inventory and must be included in the next schema pass.

## Important limitations / unresolved items

1. The screenshots do not provide the complete 51-column result, complete constraint definitions, complete policy expressions, complete trigger definitions, or complete function bodies.
2. The RLS-enabled/forced output, index inventory, and table grants are not visible in the supplied screenshots.
3. The source import's legacy migration targets a different table model (`servers`, `server_roles`, `server_members`, etc.). It must not be run against production.
4. Existing production identifiers are UUIDs. Seed identifiers in the imported app are human-readable strings (for example `srv-tech`); they cannot be inserted directly into UUID columns.
5. No schema changes or data writes have been performed as part of this audit.

## Implementation decision

Keep the import repository's fail-closed write guard. Do not apply the bundled legacy migration, do not enable client writes, and do not attempt a data migration yet.

## Next verification pass

Export the full SQL result sets (CSV is preferable) for:
- all columns for the seven scoped tables plus `direct_conversations`;
- all constraints, including complete definitions;
- RLS enabled/forced state;
- all policy expressions for the eight tables;
- indexes and grants;
- full definitions for the four Community helper functions and the seven observed triggers' functions.

Then map each imported app entity to the actual production table/column names, confirm UUID/auth ownership semantics, and only then implement a narrow repository adapter and tests.
