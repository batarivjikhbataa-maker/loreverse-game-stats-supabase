-- LOREVERSE Community: read-only production schema inventory
-- Run manually in Supabase Dashboard > SQL Editor using a read-only review workflow.
-- This file contains SELECT statements only. It does not create, alter, grant, revoke,
-- insert, update, delete, or execute application RPC functions.
--
-- Scope: current production tables reported by the import audit.
-- Review/export the result before designing any migration. Do not run the bundled
-- legacy migration (servers/server_members/channels/messages) against production.

-- 1) Exact columns, types, nullability, defaults, identity/generated metadata.
SELECT
  c.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.udt_schema,
  c.udt_name,
  c.is_nullable,
  c.column_default,
  c.is_identity,
  c.identity_generation,
  c.is_generated,
  c.generation_expression
FROM information_schema.columns AS c
WHERE c.table_schema = 'public'
  AND c.table_name IN (
    'profiles',
    'community_servers',
    'community_server_members',
    'community_channels',
    'community_messages',
    'community_invites',
    'direct_messages'
  )
ORDER BY c.table_name, c.ordinal_position;

-- 2) Primary keys, foreign keys, unique constraints, check constraints.
SELECT
  tc.table_name,
  tc.constraint_name,
  tc.constraint_type,
  kcu.column_name,
  ccu.table_name AS foreign_table_name,
  ccu.column_name AS foreign_column_name,
  rc.update_rule,
  rc.delete_rule,
  cc.check_clause
FROM information_schema.table_constraints AS tc
LEFT JOIN information_schema.key_column_usage AS kcu
  ON tc.constraint_schema = kcu.constraint_schema
 AND tc.constraint_name = kcu.constraint_name
 AND tc.table_name = kcu.table_name
LEFT JOIN information_schema.constraint_column_usage AS ccu
  ON tc.constraint_schema = ccu.constraint_schema
 AND tc.constraint_name = ccu.constraint_name
LEFT JOIN information_schema.referential_constraints AS rc
  ON tc.constraint_schema = rc.constraint_schema
 AND tc.constraint_name = rc.constraint_name
LEFT JOIN information_schema.check_constraints AS cc
  ON tc.constraint_schema = cc.constraint_schema
 AND tc.constraint_name = cc.constraint_name
WHERE tc.table_schema = 'public'
  AND tc.table_name IN (
    'profiles',
    'community_servers',
    'community_server_members',
    'community_channels',
    'community_messages',
    'community_invites',
    'direct_messages'
  )
ORDER BY tc.table_name, tc.constraint_type, tc.constraint_name, kcu.ordinal_position;

-- 3) RLS enabled/forced state for the scoped tables.
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
  AND c.relname IN (
    'profiles',
    'community_servers',
    'community_server_members',
    'community_channels',
    'community_messages',
    'community_invites',
    'direct_messages'
  )
ORDER BY c.relname;

-- 4) RLS policies: command, role scope, USING, WITH CHECK.
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual AS using_expression,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles',
    'community_servers',
    'community_server_members',
    'community_channels',
    'community_messages',
    'community_invites',
    'direct_messages'
  )
ORDER BY tablename, policyname;

-- 5) Index definitions (including partial/unique indexes).
SELECT
  schemaname,
  tablename,
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles',
    'community_servers',
    'community_server_members',
    'community_channels',
    'community_messages',
    'community_invites',
    'direct_messages'
  )
ORDER BY tablename, indexname;

-- 6) Triggers attached to scoped tables.
SELECT
  event_object_table AS table_name,
  trigger_name,
  event_manipulation,
  action_timing,
  action_orientation,
  action_statement
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND event_object_table IN (
    'profiles',
    'community_servers',
    'community_server_members',
    'community_channels',
    'community_messages',
    'community_invites',
    'direct_messages'
  )
ORDER BY event_object_table, trigger_name, event_manipulation;

-- 7) Table-level grants (does not reveal secret values).
SELECT
  grantee,
  table_name,
  privilege_type,
  is_grantable
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles',
    'community_servers',
    'community_server_members',
    'community_channels',
    'community_messages',
    'community_invites',
    'direct_messages'
  )
ORDER BY table_name, grantee, privilege_type;

-- 8) Foreign-key relationships only, as a compact cross-check.
SELECT
  conrelid::regclass AS source_table,
  conname AS constraint_name,
  pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE contype = 'f'
  AND connamespace = 'public'::regnamespace
  AND conrelid::regclass::text IN (
    'profiles',
    'community_servers',
    'community_server_members',
    'community_channels',
    'community_messages',
    'community_invites',
    'direct_messages'
  )
ORDER BY source_table::text, constraint_name;
