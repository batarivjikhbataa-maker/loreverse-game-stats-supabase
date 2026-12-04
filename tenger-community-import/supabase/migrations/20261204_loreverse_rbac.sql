-- LOREVERSE Community: Isolated 4-Tier Server RBAC, Channel Permissions, Restrictions & Audit Logs
-- Safe for existing LOREVERSE Game & old community_* tables (zero alterations/drops to existing tables)

create extension if not exists "pgcrypto";

-- 1. Isolated Role Tier Enum
do $$
begin
  if not exists (select 1 from pg_type where typname = 'loreverse_comm_role_tier') then
    create type public.loreverse_comm_role_tier as enum ('owner', 'admin', 'moderator', 'member');
  end if;
end $$;

-- 2. Isolated Servers Table
create table if not exists public.loreverse_community_servers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  description text not null default '',
  short_code text not null default 'LV',
  accent_color text not null default '#5865F2',
  icon_url text,
  invite_code text unique not null,
  owner_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- Server profile media: persistent logo and banner paths
alter table public.loreverse_community_servers
  add column if not exists icon_path text,
  add column if not exists banner_url text,
  add column if not exists banner_path text;

-- 3. Isolated Server Members Table
create table if not exists public.loreverse_community_members (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.loreverse_community_servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url text,
  bio text not null default '',
  role_tier public.loreverse_comm_role_tier not null default 'member',
  restricted_until timestamptz,
  restriction_reason text,
  restricted_by uuid references auth.users(id),
  joined_at timestamptz not null default now(),
  unique (server_id, user_id)
);

-- 4. Isolated Channels Table
create table if not exists public.loreverse_community_channels (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.loreverse_community_servers(id) on delete cascade,
  owner_id uuid references auth.users(id) on delete set null,
  category text not null default 'Харилцаа',
  name text not null check (char_length(name) between 1 and 48),
  channel_type text not null check (channel_type in ('text', 'voice')),
  topic text,
  profile_image_url text,
  profile_image_path text,
  banner_url text,
  banner_path text,
  created_at timestamptz not null default now()
);

alter table public.loreverse_community_channels
  add column if not exists owner_id uuid references auth.users(id) on delete set null,
  add column if not exists profile_image_url text,
  add column if not exists profile_image_path text,
  add column if not exists banner_url text,
  add column if not exists banner_path text;

-- 4b. Isolated Channel Custom Emojis Table
create table if not exists public.loreverse_community_channel_emojis (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.loreverse_community_servers(id) on delete cascade,
  channel_id uuid not null references public.loreverse_community_channels(id) on delete cascade,
  name text not null check (name ~ '^[a-z0-9_]{2,24}$'),
  image_url text not null,
  storage_path text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (channel_id, name)
);

-- 5. Isolated Per-Channel Role Permissions Table
create table if not exists public.loreverse_community_channel_permissions (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.loreverse_community_channels(id) on delete cascade,
  role_tier public.loreverse_comm_role_tier not null,
  can_view boolean not null default true,
  can_send boolean not null default true,
  can_moderate boolean not null default false,
  unique (channel_id, role_tier)
);

-- 6. Isolated Messages Table
create table if not exists public.loreverse_community_messages (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.loreverse_community_servers(id) on delete cascade,
  channel_id uuid not null references public.loreverse_community_channels(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null,
  author_avatar text,
  author_tier public.loreverse_comm_role_tier not null default 'member',
  content text not null default '',
  reply_to_id uuid references public.loreverse_community_messages(id) on delete set null,
  pinned boolean not null default false,
  reactions jsonb not null default '[]'::jsonb,
  attachment jsonb,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);

-- 7. Isolated Immutable Permission & Moderation Audit Log Table
create table if not exists public.loreverse_community_audit_logs (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.loreverse_community_servers(id) on delete cascade,
  actor_id uuid not null references auth.users(id),
  actor_name text not null,
  actor_tier public.loreverse_comm_role_tier not null,
  action_type text not null,
  target_id text,
  target_name text not null,
  detail text not null,
  created_at timestamptz not null default now()
);

-- Indexes for fast queries
create index if not exists idx_lv_comm_members_server_user on public.loreverse_community_members(server_id, user_id);
create index if not exists idx_lv_comm_channels_server on public.loreverse_community_channels(server_id);
create index if not exists idx_lv_comm_emojis_channel on public.loreverse_community_channel_emojis(channel_id);
create index if not exists idx_lv_comm_messages_channel_time on public.loreverse_community_messages(channel_id, created_at);
create index if not exists idx_lv_comm_audit_server_time on public.loreverse_community_audit_logs(server_id, created_at desc);

-- Helper Security Definer Functions
create or replace function public.lv_comm_member_tier(p_server_id uuid, p_user_id uuid)
returns public.loreverse_comm_role_tier
language sql
stable
security definer
set search_path = public
as $$
  select case when auth.uid() = p_user_id then (
    select role_tier
    from public.loreverse_community_members
    where server_id = p_server_id and user_id = p_user_id
    limit 1
  ) else null end;
$$;

create or replace function public.lv_comm_tier_rank(p_tier public.loreverse_comm_role_tier)
returns int
language sql
immutable
as $$
  select case p_tier
    when 'owner' then 4
    when 'admin' then 3
    when 'moderator' then 2
    when 'member' then 1
  end;
$$;

create or replace function public.lv_comm_can_access_channel(
  p_channel_id uuid,
  p_user_id uuid,
  p_need_send boolean default false
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.loreverse_community_channels c
    join public.loreverse_community_members m
      on m.server_id = c.server_id and m.user_id = p_user_id
    left join public.loreverse_community_channel_permissions cp
      on cp.channel_id = c.id and cp.role_tier = m.role_tier
    where c.id = p_channel_id
      and p_user_id = auth.uid()
      and (
        m.role_tier in ('owner', 'admin')
        or (
          coalesce(cp.can_view, true) = true
          and (
            not p_need_send
            or (
              coalesce(cp.can_send, true) = true
              and (m.restricted_until is null or m.restricted_until <= now())
            )
          )
        )
      )
  );
$$;

create or replace function public.lv_comm_can_manage_storage_path(
  p_object_name text,
  p_user_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $
declare
  v_parts text[];
  v_server_id uuid;
  v_channel_id uuid;
  v_tier public.loreverse_comm_role_tier;
begin
  if p_user_id is null or p_user_id <> auth.uid() or p_object_name is null then
    return false;
  end if;

  v_parts := string_to_array(p_object_name, '/');
  if array_length(v_parts, 1) < 4 or v_parts[1] <> 'servers' then
    return false;
  end if;
  if v_parts[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}

-- Trigger: auto-insert creator as Owner when creating a server
create or replace function public.lv_comm_on_server_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.loreverse_community_members (server_id, user_id, display_name, role_tier, bio)
  values (
    new.id,
    new.owner_id,
    coalesce(
      (select raw_user_meta_data->>'full_name' from auth.users where id = new.owner_id),
      (select split_part(email, '@', 1) from auth.users where id = new.owner_id),
      'Owner'
    ),
    'owner',
    'Серверийн эзэмшигч'
  )
  on conflict (server_id, user_id) do update set role_tier = 'owner';
  return new;
end;
$$;

drop trigger if exists trg_lv_comm_server_owner on public.loreverse_community_servers;
create trigger trg_lv_comm_server_owner
after insert on public.loreverse_community_servers
for each row execute function public.lv_comm_on_server_insert();

-- Trigger: enforce strict member role hierarchy & prevent privilege escalation
create or replace function public.lv_comm_guard_member_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_tier public.loreverse_comm_role_tier;
begin
  -- Service role / trigger context
  if v_actor_id is null then
    return new;
  end if;

  v_actor_tier := public.lv_comm_member_tier(old.server_id, v_actor_id);

  if v_actor_tier is null then
    raise exception 'Permission denied: not a server member';
  end if;

  -- Membership identity and server scope are immutable through row updates.
  if new.server_id is distinct from old.server_id
     or new.user_id is distinct from old.user_id then
    raise exception 'Membership identity cannot be changed';
  end if;

  -- Users can update their own display_name/avatar_url only without changing role_tier or restriction
  if old.user_id = v_actor_id and new.role_tier = old.role_tier
     and new.restricted_until is not distinct from old.restricted_until
     and new.restriction_reason is not distinct from old.restriction_reason then
    return new;
  end if;

  -- Cannot modify Owner role directly
  if old.role_tier = 'owner' and new.role_tier <> 'owner' then
    raise exception 'Owner role can only be changed via ownership transfer';
  end if;

  -- Role changes
  if new.role_tier is distinct from old.role_tier then
    if new.role_tier = 'owner' then
      raise exception 'Use lv_comm_transfer_ownership to transfer ownership';
    end if;
    if v_actor_tier = 'owner' then
      -- Owner may assign admin, moderator, member
      null;
    elsif v_actor_tier = 'admin' then
      -- Admin cannot grant or revoke Admin
      if old.role_tier = 'admin' or new.role_tier = 'admin' then
        raise exception 'Only Owner can grant or revoke Admin role';
      end if;
    else
      raise exception 'Only Owner or Admin can change member roles';
    end if;
  end if;

  -- Restriction changes
  if new.restricted_until is distinct from old.restricted_until
     or new.restriction_reason is distinct from old.restriction_reason then
    if public.lv_comm_tier_rank(v_actor_tier) <= public.lv_comm_tier_rank(old.role_tier) then
      raise exception 'Cannot restrict a member with equal or higher role tier';
    end if;
    if public.lv_comm_tier_rank(v_actor_tier) < 2 then
      raise exception 'Moderator or higher required to restrict members';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_lv_comm_guard_member_update on public.loreverse_community_members;
create trigger trg_lv_comm_guard_member_update
before update on public.loreverse_community_members
for each row execute function public.lv_comm_guard_member_update();

-- Atomic Ownership Transfer RPC (Owner only)
create or replace function public.lv_comm_transfer_ownership(p_server_id uuid, p_new_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_current_owner uuid;
begin
  select owner_id into v_current_owner
  from public.loreverse_community_servers
  where id = p_server_id;

  if v_current_owner is null or v_current_owner <> v_actor_id then
    raise exception 'Only the current server Owner can transfer ownership';
  end if;

  if p_new_owner_id = v_actor_id then
    raise exception 'Target user is already the Owner';
  end if;

  if not exists (
    select 1 from public.loreverse_community_members
    where server_id = p_server_id and user_id = p_new_owner_id
  ) then
    raise exception 'Target user must be a member of the server';
  end if;

  update public.loreverse_community_members
  set role_tier = 'admin'
  where server_id = p_server_id and user_id = v_actor_id;

  update public.loreverse_community_members
  set role_tier = 'owner'
  where server_id = p_server_id and user_id = p_new_owner_id;

  update public.loreverse_community_servers
  set owner_id = p_new_owner_id, updated_at = now()
  where id = p_server_id;
end;
$$;

-- Join a server via invite code as 'member' under strict RLS
create or replace function public.lv_comm_join_by_invite(
  p_invite_code text,
  p_display_name text default null,
  p_avatar_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_server_id uuid;
  v_name text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select id into v_server_id
  from public.loreverse_community_servers
  where invite_code = p_invite_code
  limit 1;

  if v_server_id is null then
    raise exception 'Invite code not found';
  end if;

  v_name := coalesce(
    nullif(trim(p_display_name), ''),
    (select raw_user_meta_data->>'full_name' from auth.users where id = v_user_id),
    (select split_part(email, '@', 1) from auth.users where id = v_user_id),
    'Гишүүн'
  );

  insert into public.loreverse_community_members (
    server_id, user_id, display_name, avatar_url, role_tier, bio
  )
  values (
    v_server_id, v_user_id, v_name, p_avatar_url, 'member', 'LOREVERSE гишүүн'
  )
  on conflict (server_id, user_id) do nothing;

  return v_server_id;
end;
$$;

-- Enable Row Level Security (RLS)
alter table public.loreverse_community_servers enable row level security;
alter table public.loreverse_community_members enable row level security;
alter table public.loreverse_community_channels enable row level security;
alter table public.loreverse_community_channel_emojis enable row level security;
alter table public.loreverse_community_channel_permissions enable row level security;
alter table public.loreverse_community_messages enable row level security;
alter table public.loreverse_community_audit_logs enable row level security;

-- RLS Policies: loreverse_community_servers
drop policy if exists "lv_comm_servers_select" on public.loreverse_community_servers;
create policy "lv_comm_servers_select"
on public.loreverse_community_servers for select
using (
  auth.uid() = owner_id
  or public.lv_comm_member_tier(id, auth.uid()) is not null
);

drop policy if exists "lv_comm_servers_insert" on public.loreverse_community_servers;
create policy "lv_comm_servers_insert"
on public.loreverse_community_servers for insert
with check (auth.uid() = owner_id);

drop policy if exists "lv_comm_servers_update" on public.loreverse_community_servers;
create policy "lv_comm_servers_update"
on public.loreverse_community_servers for update
using (public.lv_comm_member_tier(id, auth.uid()) in ('owner', 'admin'))
with check (
  owner_id = (
    select s.owner_id
    from public.loreverse_community_servers as s
    where s.id = public.loreverse_community_servers.id
  )
);

drop policy if exists "lv_comm_servers_delete" on public.loreverse_community_servers;
create policy "lv_comm_servers_delete"
on public.loreverse_community_servers for delete
using (owner_id = auth.uid() and public.lv_comm_member_tier(id, auth.uid()) = 'owner');

-- RLS Policies: loreverse_community_members
drop policy if exists "lv_comm_members_select" on public.loreverse_community_members;
create policy "lv_comm_members_select"
on public.loreverse_community_members for select
using (public.lv_comm_member_tier(server_id, auth.uid()) is not null);

drop policy if exists "lv_comm_members_insert" on public.loreverse_community_members;
create policy "lv_comm_members_insert"
on public.loreverse_community_members for insert
with check (auth.uid() = user_id and role_tier = 'member');

drop policy if exists "lv_comm_members_update" on public.loreverse_community_members;
create policy "lv_comm_members_update"
on public.loreverse_community_members for update
using (
  auth.uid() = user_id
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
)
with check (
  (
    auth.uid() = user_id
    and public.lv_comm_member_tier(server_id, auth.uid()) is not null
  )
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
);

-- RLS Policies: loreverse_community_channels
drop policy if exists "lv_comm_channels_select" on public.loreverse_community_channels;
create policy "lv_comm_channels_select"
on public.loreverse_community_channels for select
using (public.lv_comm_can_access_channel(id, auth.uid(), false));

drop policy if exists "lv_comm_channels_manage" on public.loreverse_community_channels;
create policy "lv_comm_channels_manage"
on public.loreverse_community_channels for all
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'))
with check (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'));

-- RLS Policies: loreverse_community_channel_permissions
drop policy if exists "lv_comm_ch_perms_select" on public.loreverse_community_channel_permissions;
create policy "lv_comm_ch_perms_select"
on public.loreverse_community_channel_permissions for select
using (
  exists (
    select 1 from public.loreverse_community_channels c
    where c.id = channel_id and public.lv_comm_member_tier(c.server_id, auth.uid()) is not null
  )
);

drop policy if exists "lv_comm_ch_perms_manage" on public.loreverse_community_channel_permissions;
create policy "lv_comm_ch_perms_manage"
on public.loreverse_community_channel_permissions for all
using (
  exists (
    select 1 from public.loreverse_community_channels c
    where c.id = channel_id and public.lv_comm_member_tier(c.server_id, auth.uid()) in ('owner', 'admin')
  )
)
with check (
  exists (
    select 1 from public.loreverse_community_channels c
    where c.id = channel_id and public.lv_comm_member_tier(c.server_id, auth.uid()) in ('owner', 'admin')
  )
);

-- RLS Policies: loreverse_community_messages
drop policy if exists "lv_comm_messages_select" on public.loreverse_community_messages;
create policy "lv_comm_messages_select"
on public.loreverse_community_messages for select
using (public.lv_comm_can_access_channel(channel_id, auth.uid(), false));

drop policy if exists "lv_comm_messages_insert" on public.loreverse_community_messages;
create policy "lv_comm_messages_insert"
on public.loreverse_community_messages for insert
with check (
  auth.uid() = author_id
  and public.lv_comm_can_access_channel(channel_id, auth.uid(), true)
);

drop policy if exists "lv_comm_messages_update" on public.loreverse_community_messages;
create policy "lv_comm_messages_update"
on public.loreverse_community_messages for update
using (
  (
    auth.uid() = author_id
    and public.lv_comm_can_access_channel(channel_id, auth.uid(), false)
  )
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
)
with check (
  auth.uid() = author_id
  and public.lv_comm_can_access_channel(channel_id, auth.uid(), false)
);

drop policy if exists "lv_comm_messages_delete" on public.loreverse_community_messages;
create policy "lv_comm_messages_delete"
on public.loreverse_community_messages for delete
using (
  auth.uid() = author_id
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
);

-- RLS Policies: loreverse_community_audit_logs (Immutable: SELECT + INSERT only for staff)
drop policy if exists "lv_comm_audit_select" on public.loreverse_community_audit_logs;
create policy "lv_comm_audit_select"
on public.loreverse_community_audit_logs for select
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator'));

drop policy if exists "lv_comm_audit_insert" on public.loreverse_community_audit_logs;
create policy "lv_comm_audit_insert"
on public.loreverse_community_audit_logs for insert
with check (
  actor_id = auth.uid()
  and public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
);

-- RLS Policies: loreverse_community_channel_emojis
drop policy if exists "lv_comm_emojis_select" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_select"
on public.loreverse_community_channel_emojis for select
using (public.lv_comm_can_access_channel(channel_id, auth.uid(), false));

drop policy if exists "lv_comm_emojis_insert" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_insert"
on public.loreverse_community_channel_emojis for insert
with check (
  public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin')
  and created_by = auth.uid()
);

drop policy if exists "lv_comm_emojis_update" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_update"
on public.loreverse_community_channel_emojis for update
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'));

drop policy if exists "lv_comm_emojis_delete" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_delete"
on public.loreverse_community_channel_emojis for delete
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'));

-- Supabase Storage Bucket & RLS Policies for Channel Profile Image, Banner & Custom Emojis
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'loreverse-community-media',
  'loreverse-community-media',
  true,
  4194304,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "lv_comm_storage_select" on storage.objects;
create policy "lv_comm_storage_select"
on storage.objects for select
using (bucket_id = 'loreverse-community-media');

drop policy if exists "lv_comm_storage_insert" on storage.objects;
create policy "lv_comm_storage_insert"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
);

drop policy if exists "lv_comm_storage_update" on storage.objects;
create policy "lv_comm_storage_update"
on storage.objects for update
to authenticated
using (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
)
with check (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
);

drop policy if exists "lv_comm_storage_delete" on storage.objects;
create policy "lv_comm_storage_delete"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
);


-- Restrict helper/RPC execution to authenticated users; never leave SECURITY DEFINER
-- helpers callable by anon/PUBLIC. User-scoped helpers also enforce auth.uid() internally.
revoke all on function public.lv_comm_member_tier(uuid, uuid) from public, anon;
grant execute on function public.lv_comm_member_tier(uuid, uuid) to authenticated;

revoke all on function public.lv_comm_tier_rank(public.loreverse_comm_role_tier) from public, anon, authenticated;
revoke all on function public.lv_comm_can_access_channel(uuid, uuid, boolean) from public, anon;
grant execute on function public.lv_comm_can_access_channel(uuid, uuid, boolean) to authenticated;

revoke all on function public.lv_comm_can_manage_storage_path(text, uuid) from public, anon;
grant execute on function public.lv_comm_can_manage_storage_path(text, uuid) to authenticated;

revoke all on function public.lv_comm_transfer_ownership(uuid, uuid) from public, anon;
grant execute on function public.lv_comm_transfer_ownership(uuid, uuid) to authenticated;

revoke all on function public.lv_comm_join_by_invite(text, text, text) from public, anon;
grant execute on function public.lv_comm_join_by_invite(text, text, text) to authenticated;

revoke all on function public.lv_comm_on_server_insert() from public, anon, authenticated;
revoke all on function public.lv_comm_guard_member_update() from public, anon, authenticated;
 then
    return false;
  end if;

  v_server_id := v_parts[2]::uuid;
  v_tier := public.lv_comm_member_tier(v_server_id, p_user_id);
  if v_tier not in ('owner', 'admin') then
    return false;
  end if;

  -- Server-level logo/banner: servers/{server_id}/{icon|banner}/{file}
  if array_length(v_parts, 1) = 4 and v_parts[3] in ('icon', 'banner') then
    return exists (
      select 1 from public.loreverse_community_servers
      where id = v_server_id
    );
  end if;

  -- Channel media and custom emoji: servers/{server_id}/channels/{channel_id}/{profile|banner|emojis}/{file}
  if array_length(v_parts, 1) < 6 or v_parts[3] <> 'channels' then
    return false;
  end if;
  if v_parts[5] not in ('profile', 'banner', 'emojis') then
    return false;
  end if;
  if v_parts[4] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}

-- Trigger: auto-insert creator as Owner when creating a server
create or replace function public.lv_comm_on_server_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.loreverse_community_members (server_id, user_id, display_name, role_tier, bio)
  values (
    new.id,
    new.owner_id,
    coalesce(
      (select raw_user_meta_data->>'full_name' from auth.users where id = new.owner_id),
      (select split_part(email, '@', 1) from auth.users where id = new.owner_id),
      'Owner'
    ),
    'owner',
    'Серверийн эзэмшигч'
  )
  on conflict (server_id, user_id) do update set role_tier = 'owner';
  return new;
end;
$$;

drop trigger if exists trg_lv_comm_server_owner on public.loreverse_community_servers;
create trigger trg_lv_comm_server_owner
after insert on public.loreverse_community_servers
for each row execute function public.lv_comm_on_server_insert();

-- Trigger: enforce strict member role hierarchy & prevent privilege escalation
create or replace function public.lv_comm_guard_member_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_tier public.loreverse_comm_role_tier;
begin
  -- Service role / trigger context
  if v_actor_id is null then
    return new;
  end if;

  v_actor_tier := public.lv_comm_member_tier(old.server_id, v_actor_id);

  if v_actor_tier is null then
    raise exception 'Permission denied: not a server member';
  end if;

  -- Membership identity and server scope are immutable through row updates.
  if new.server_id is distinct from old.server_id
     or new.user_id is distinct from old.user_id then
    raise exception 'Membership identity cannot be changed';
  end if;

  -- Users can update their own display_name/avatar_url only without changing role_tier or restriction
  if old.user_id = v_actor_id and new.role_tier = old.role_tier
     and new.restricted_until is not distinct from old.restricted_until
     and new.restriction_reason is not distinct from old.restriction_reason then
    return new;
  end if;

  -- Cannot modify Owner role directly
  if old.role_tier = 'owner' and new.role_tier <> 'owner' then
    raise exception 'Owner role can only be changed via ownership transfer';
  end if;

  -- Role changes
  if new.role_tier is distinct from old.role_tier then
    if new.role_tier = 'owner' then
      raise exception 'Use lv_comm_transfer_ownership to transfer ownership';
    end if;
    if v_actor_tier = 'owner' then
      -- Owner may assign admin, moderator, member
      null;
    elsif v_actor_tier = 'admin' then
      -- Admin cannot grant or revoke Admin
      if old.role_tier = 'admin' or new.role_tier = 'admin' then
        raise exception 'Only Owner can grant or revoke Admin role';
      end if;
    else
      raise exception 'Only Owner or Admin can change member roles';
    end if;
  end if;

  -- Restriction changes
  if new.restricted_until is distinct from old.restricted_until
     or new.restriction_reason is distinct from old.restriction_reason then
    if public.lv_comm_tier_rank(v_actor_tier) <= public.lv_comm_tier_rank(old.role_tier) then
      raise exception 'Cannot restrict a member with equal or higher role tier';
    end if;
    if public.lv_comm_tier_rank(v_actor_tier) < 2 then
      raise exception 'Moderator or higher required to restrict members';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_lv_comm_guard_member_update on public.loreverse_community_members;
create trigger trg_lv_comm_guard_member_update
before update on public.loreverse_community_members
for each row execute function public.lv_comm_guard_member_update();

-- Atomic Ownership Transfer RPC (Owner only)
create or replace function public.lv_comm_transfer_ownership(p_server_id uuid, p_new_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_current_owner uuid;
begin
  select owner_id into v_current_owner
  from public.loreverse_community_servers
  where id = p_server_id;

  if v_current_owner is null or v_current_owner <> v_actor_id then
    raise exception 'Only the current server Owner can transfer ownership';
  end if;

  if p_new_owner_id = v_actor_id then
    raise exception 'Target user is already the Owner';
  end if;

  if not exists (
    select 1 from public.loreverse_community_members
    where server_id = p_server_id and user_id = p_new_owner_id
  ) then
    raise exception 'Target user must be a member of the server';
  end if;

  update public.loreverse_community_members
  set role_tier = 'admin'
  where server_id = p_server_id and user_id = v_actor_id;

  update public.loreverse_community_members
  set role_tier = 'owner'
  where server_id = p_server_id and user_id = p_new_owner_id;

  update public.loreverse_community_servers
  set owner_id = p_new_owner_id, updated_at = now()
  where id = p_server_id;
end;
$$;

-- Join a server via invite code as 'member' under strict RLS
create or replace function public.lv_comm_join_by_invite(
  p_invite_code text,
  p_display_name text default null,
  p_avatar_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_server_id uuid;
  v_name text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select id into v_server_id
  from public.loreverse_community_servers
  where invite_code = p_invite_code
  limit 1;

  if v_server_id is null then
    raise exception 'Invite code not found';
  end if;

  v_name := coalesce(
    nullif(trim(p_display_name), ''),
    (select raw_user_meta_data->>'full_name' from auth.users where id = v_user_id),
    (select split_part(email, '@', 1) from auth.users where id = v_user_id),
    'Гишүүн'
  );

  insert into public.loreverse_community_members (
    server_id, user_id, display_name, avatar_url, role_tier, bio
  )
  values (
    v_server_id, v_user_id, v_name, p_avatar_url, 'member', 'LOREVERSE гишүүн'
  )
  on conflict (server_id, user_id) do nothing;

  return v_server_id;
end;
$$;

-- Enable Row Level Security (RLS)
alter table public.loreverse_community_servers enable row level security;
alter table public.loreverse_community_members enable row level security;
alter table public.loreverse_community_channels enable row level security;
alter table public.loreverse_community_channel_emojis enable row level security;
alter table public.loreverse_community_channel_permissions enable row level security;
alter table public.loreverse_community_messages enable row level security;
alter table public.loreverse_community_audit_logs enable row level security;

-- RLS Policies: loreverse_community_servers
drop policy if exists "lv_comm_servers_select" on public.loreverse_community_servers;
create policy "lv_comm_servers_select"
on public.loreverse_community_servers for select
using (
  auth.uid() = owner_id
  or public.lv_comm_member_tier(id, auth.uid()) is not null
);

drop policy if exists "lv_comm_servers_insert" on public.loreverse_community_servers;
create policy "lv_comm_servers_insert"
on public.loreverse_community_servers for insert
with check (auth.uid() = owner_id);

drop policy if exists "lv_comm_servers_update" on public.loreverse_community_servers;
create policy "lv_comm_servers_update"
on public.loreverse_community_servers for update
using (public.lv_comm_member_tier(id, auth.uid()) in ('owner', 'admin'))
with check (
  owner_id = (
    select s.owner_id
    from public.loreverse_community_servers as s
    where s.id = public.loreverse_community_servers.id
  )
);

drop policy if exists "lv_comm_servers_delete" on public.loreverse_community_servers;
create policy "lv_comm_servers_delete"
on public.loreverse_community_servers for delete
using (owner_id = auth.uid() and public.lv_comm_member_tier(id, auth.uid()) = 'owner');

-- RLS Policies: loreverse_community_members
drop policy if exists "lv_comm_members_select" on public.loreverse_community_members;
create policy "lv_comm_members_select"
on public.loreverse_community_members for select
using (public.lv_comm_member_tier(server_id, auth.uid()) is not null);

drop policy if exists "lv_comm_members_insert" on public.loreverse_community_members;
create policy "lv_comm_members_insert"
on public.loreverse_community_members for insert
with check (auth.uid() = user_id and role_tier = 'member');

drop policy if exists "lv_comm_members_update" on public.loreverse_community_members;
create policy "lv_comm_members_update"
on public.loreverse_community_members for update
using (
  auth.uid() = user_id
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
)
with check (
  (
    auth.uid() = user_id
    and public.lv_comm_member_tier(server_id, auth.uid()) is not null
  )
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
);

-- RLS Policies: loreverse_community_channels
drop policy if exists "lv_comm_channels_select" on public.loreverse_community_channels;
create policy "lv_comm_channels_select"
on public.loreverse_community_channels for select
using (public.lv_comm_can_access_channel(id, auth.uid(), false));

drop policy if exists "lv_comm_channels_manage" on public.loreverse_community_channels;
create policy "lv_comm_channels_manage"
on public.loreverse_community_channels for all
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'))
with check (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'));

-- RLS Policies: loreverse_community_channel_permissions
drop policy if exists "lv_comm_ch_perms_select" on public.loreverse_community_channel_permissions;
create policy "lv_comm_ch_perms_select"
on public.loreverse_community_channel_permissions for select
using (
  exists (
    select 1 from public.loreverse_community_channels c
    where c.id = channel_id and public.lv_comm_member_tier(c.server_id, auth.uid()) is not null
  )
);

drop policy if exists "lv_comm_ch_perms_manage" on public.loreverse_community_channel_permissions;
create policy "lv_comm_ch_perms_manage"
on public.loreverse_community_channel_permissions for all
using (
  exists (
    select 1 from public.loreverse_community_channels c
    where c.id = channel_id and public.lv_comm_member_tier(c.server_id, auth.uid()) in ('owner', 'admin')
  )
)
with check (
  exists (
    select 1 from public.loreverse_community_channels c
    where c.id = channel_id and public.lv_comm_member_tier(c.server_id, auth.uid()) in ('owner', 'admin')
  )
);

-- RLS Policies: loreverse_community_messages
drop policy if exists "lv_comm_messages_select" on public.loreverse_community_messages;
create policy "lv_comm_messages_select"
on public.loreverse_community_messages for select
using (public.lv_comm_can_access_channel(channel_id, auth.uid(), false));

drop policy if exists "lv_comm_messages_insert" on public.loreverse_community_messages;
create policy "lv_comm_messages_insert"
on public.loreverse_community_messages for insert
with check (
  auth.uid() = author_id
  and public.lv_comm_can_access_channel(channel_id, auth.uid(), true)
);

drop policy if exists "lv_comm_messages_update" on public.loreverse_community_messages;
create policy "lv_comm_messages_update"
on public.loreverse_community_messages for update
using (
  (
    auth.uid() = author_id
    and public.lv_comm_can_access_channel(channel_id, auth.uid(), false)
  )
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
)
with check (
  auth.uid() = author_id
  and public.lv_comm_can_access_channel(channel_id, auth.uid(), false)
);

drop policy if exists "lv_comm_messages_delete" on public.loreverse_community_messages;
create policy "lv_comm_messages_delete"
on public.loreverse_community_messages for delete
using (
  auth.uid() = author_id
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
);

-- RLS Policies: loreverse_community_audit_logs (Immutable: SELECT + INSERT only for staff)
drop policy if exists "lv_comm_audit_select" on public.loreverse_community_audit_logs;
create policy "lv_comm_audit_select"
on public.loreverse_community_audit_logs for select
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator'));

drop policy if exists "lv_comm_audit_insert" on public.loreverse_community_audit_logs;
create policy "lv_comm_audit_insert"
on public.loreverse_community_audit_logs for insert
with check (
  actor_id = auth.uid()
  and public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
);

-- RLS Policies: loreverse_community_channel_emojis
drop policy if exists "lv_comm_emojis_select" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_select"
on public.loreverse_community_channel_emojis for select
using (public.lv_comm_can_access_channel(channel_id, auth.uid(), false));

drop policy if exists "lv_comm_emojis_insert" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_insert"
on public.loreverse_community_channel_emojis for insert
with check (
  public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin')
  and created_by = auth.uid()
);

drop policy if exists "lv_comm_emojis_update" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_update"
on public.loreverse_community_channel_emojis for update
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'));

drop policy if exists "lv_comm_emojis_delete" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_delete"
on public.loreverse_community_channel_emojis for delete
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'));

-- Supabase Storage Bucket & RLS Policies for Channel Profile Image, Banner & Custom Emojis
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'loreverse-community-media',
  'loreverse-community-media',
  true,
  4194304,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "lv_comm_storage_select" on storage.objects;
create policy "lv_comm_storage_select"
on storage.objects for select
using (bucket_id = 'loreverse-community-media');

drop policy if exists "lv_comm_storage_insert" on storage.objects;
create policy "lv_comm_storage_insert"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
);

drop policy if exists "lv_comm_storage_update" on storage.objects;
create policy "lv_comm_storage_update"
on storage.objects for update
to authenticated
using (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
)
with check (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
);

drop policy if exists "lv_comm_storage_delete" on storage.objects;
create policy "lv_comm_storage_delete"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
);


-- Restrict helper/RPC execution to authenticated users; never leave SECURITY DEFINER
-- helpers callable by anon/PUBLIC. User-scoped helpers also enforce auth.uid() internally.
revoke all on function public.lv_comm_member_tier(uuid, uuid) from public, anon;
grant execute on function public.lv_comm_member_tier(uuid, uuid) to authenticated;

revoke all on function public.lv_comm_tier_rank(public.loreverse_comm_role_tier) from public, anon, authenticated;
revoke all on function public.lv_comm_can_access_channel(uuid, uuid, boolean) from public, anon;
grant execute on function public.lv_comm_can_access_channel(uuid, uuid, boolean) to authenticated;

revoke all on function public.lv_comm_can_manage_storage_path(text, uuid) from public, anon;
grant execute on function public.lv_comm_can_manage_storage_path(text, uuid) to authenticated;

revoke all on function public.lv_comm_transfer_ownership(uuid, uuid) from public, anon;
grant execute on function public.lv_comm_transfer_ownership(uuid, uuid) to authenticated;

revoke all on function public.lv_comm_join_by_invite(text, text, text) from public, anon;
grant execute on function public.lv_comm_join_by_invite(text, text, text) to authenticated;

revoke all on function public.lv_comm_on_server_insert() from public, anon, authenticated;
revoke all on function public.lv_comm_guard_member_update() from public, anon, authenticated;
 then
    return false;
  end if;

  v_channel_id := v_parts[4]::uuid;
  return exists (
    select 1 from public.loreverse_community_channels
    where id = v_channel_id and server_id = v_server_id
  );
end;
$;

-- Trigger: auto-insert creator as Owner when creating a server
create or replace function public.lv_comm_on_server_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.loreverse_community_members (server_id, user_id, display_name, role_tier, bio)
  values (
    new.id,
    new.owner_id,
    coalesce(
      (select raw_user_meta_data->>'full_name' from auth.users where id = new.owner_id),
      (select split_part(email, '@', 1) from auth.users where id = new.owner_id),
      'Owner'
    ),
    'owner',
    'Серверийн эзэмшигч'
  )
  on conflict (server_id, user_id) do update set role_tier = 'owner';
  return new;
end;
$$;

drop trigger if exists trg_lv_comm_server_owner on public.loreverse_community_servers;
create trigger trg_lv_comm_server_owner
after insert on public.loreverse_community_servers
for each row execute function public.lv_comm_on_server_insert();

-- Trigger: enforce strict member role hierarchy & prevent privilege escalation
create or replace function public.lv_comm_guard_member_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_tier public.loreverse_comm_role_tier;
begin
  -- Service role / trigger context
  if v_actor_id is null then
    return new;
  end if;

  v_actor_tier := public.lv_comm_member_tier(old.server_id, v_actor_id);

  if v_actor_tier is null then
    raise exception 'Permission denied: not a server member';
  end if;

  -- Membership identity and server scope are immutable through row updates.
  if new.server_id is distinct from old.server_id
     or new.user_id is distinct from old.user_id then
    raise exception 'Membership identity cannot be changed';
  end if;

  -- Users can update their own display_name/avatar_url only without changing role_tier or restriction
  if old.user_id = v_actor_id and new.role_tier = old.role_tier
     and new.restricted_until is not distinct from old.restricted_until
     and new.restriction_reason is not distinct from old.restriction_reason then
    return new;
  end if;

  -- Cannot modify Owner role directly
  if old.role_tier = 'owner' and new.role_tier <> 'owner' then
    raise exception 'Owner role can only be changed via ownership transfer';
  end if;

  -- Role changes
  if new.role_tier is distinct from old.role_tier then
    if new.role_tier = 'owner' then
      raise exception 'Use lv_comm_transfer_ownership to transfer ownership';
    end if;
    if v_actor_tier = 'owner' then
      -- Owner may assign admin, moderator, member
      null;
    elsif v_actor_tier = 'admin' then
      -- Admin cannot grant or revoke Admin
      if old.role_tier = 'admin' or new.role_tier = 'admin' then
        raise exception 'Only Owner can grant or revoke Admin role';
      end if;
    else
      raise exception 'Only Owner or Admin can change member roles';
    end if;
  end if;

  -- Restriction changes
  if new.restricted_until is distinct from old.restricted_until
     or new.restriction_reason is distinct from old.restriction_reason then
    if public.lv_comm_tier_rank(v_actor_tier) <= public.lv_comm_tier_rank(old.role_tier) then
      raise exception 'Cannot restrict a member with equal or higher role tier';
    end if;
    if public.lv_comm_tier_rank(v_actor_tier) < 2 then
      raise exception 'Moderator or higher required to restrict members';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_lv_comm_guard_member_update on public.loreverse_community_members;
create trigger trg_lv_comm_guard_member_update
before update on public.loreverse_community_members
for each row execute function public.lv_comm_guard_member_update();

-- Atomic Ownership Transfer RPC (Owner only)
create or replace function public.lv_comm_transfer_ownership(p_server_id uuid, p_new_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_current_owner uuid;
begin
  select owner_id into v_current_owner
  from public.loreverse_community_servers
  where id = p_server_id;

  if v_current_owner is null or v_current_owner <> v_actor_id then
    raise exception 'Only the current server Owner can transfer ownership';
  end if;

  if p_new_owner_id = v_actor_id then
    raise exception 'Target user is already the Owner';
  end if;

  if not exists (
    select 1 from public.loreverse_community_members
    where server_id = p_server_id and user_id = p_new_owner_id
  ) then
    raise exception 'Target user must be a member of the server';
  end if;

  update public.loreverse_community_members
  set role_tier = 'admin'
  where server_id = p_server_id and user_id = v_actor_id;

  update public.loreverse_community_members
  set role_tier = 'owner'
  where server_id = p_server_id and user_id = p_new_owner_id;

  update public.loreverse_community_servers
  set owner_id = p_new_owner_id, updated_at = now()
  where id = p_server_id;
end;
$$;

-- Join a server via invite code as 'member' under strict RLS
create or replace function public.lv_comm_join_by_invite(
  p_invite_code text,
  p_display_name text default null,
  p_avatar_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_server_id uuid;
  v_name text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select id into v_server_id
  from public.loreverse_community_servers
  where invite_code = p_invite_code
  limit 1;

  if v_server_id is null then
    raise exception 'Invite code not found';
  end if;

  v_name := coalesce(
    nullif(trim(p_display_name), ''),
    (select raw_user_meta_data->>'full_name' from auth.users where id = v_user_id),
    (select split_part(email, '@', 1) from auth.users where id = v_user_id),
    'Гишүүн'
  );

  insert into public.loreverse_community_members (
    server_id, user_id, display_name, avatar_url, role_tier, bio
  )
  values (
    v_server_id, v_user_id, v_name, p_avatar_url, 'member', 'LOREVERSE гишүүн'
  )
  on conflict (server_id, user_id) do nothing;

  return v_server_id;
end;
$$;

-- Enable Row Level Security (RLS)
alter table public.loreverse_community_servers enable row level security;
alter table public.loreverse_community_members enable row level security;
alter table public.loreverse_community_channels enable row level security;
alter table public.loreverse_community_channel_emojis enable row level security;
alter table public.loreverse_community_channel_permissions enable row level security;
alter table public.loreverse_community_messages enable row level security;
alter table public.loreverse_community_audit_logs enable row level security;

-- RLS Policies: loreverse_community_servers
drop policy if exists "lv_comm_servers_select" on public.loreverse_community_servers;
create policy "lv_comm_servers_select"
on public.loreverse_community_servers for select
using (
  auth.uid() = owner_id
  or public.lv_comm_member_tier(id, auth.uid()) is not null
);

drop policy if exists "lv_comm_servers_insert" on public.loreverse_community_servers;
create policy "lv_comm_servers_insert"
on public.loreverse_community_servers for insert
with check (auth.uid() = owner_id);

drop policy if exists "lv_comm_servers_update" on public.loreverse_community_servers;
create policy "lv_comm_servers_update"
on public.loreverse_community_servers for update
using (public.lv_comm_member_tier(id, auth.uid()) in ('owner', 'admin'))
with check (
  owner_id = (
    select s.owner_id
    from public.loreverse_community_servers as s
    where s.id = public.loreverse_community_servers.id
  )
);

drop policy if exists "lv_comm_servers_delete" on public.loreverse_community_servers;
create policy "lv_comm_servers_delete"
on public.loreverse_community_servers for delete
using (owner_id = auth.uid() and public.lv_comm_member_tier(id, auth.uid()) = 'owner');

-- RLS Policies: loreverse_community_members
drop policy if exists "lv_comm_members_select" on public.loreverse_community_members;
create policy "lv_comm_members_select"
on public.loreverse_community_members for select
using (public.lv_comm_member_tier(server_id, auth.uid()) is not null);

drop policy if exists "lv_comm_members_insert" on public.loreverse_community_members;
create policy "lv_comm_members_insert"
on public.loreverse_community_members for insert
with check (auth.uid() = user_id and role_tier = 'member');

drop policy if exists "lv_comm_members_update" on public.loreverse_community_members;
create policy "lv_comm_members_update"
on public.loreverse_community_members for update
using (
  auth.uid() = user_id
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
)
with check (
  (
    auth.uid() = user_id
    and public.lv_comm_member_tier(server_id, auth.uid()) is not null
  )
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
);

-- RLS Policies: loreverse_community_channels
drop policy if exists "lv_comm_channels_select" on public.loreverse_community_channels;
create policy "lv_comm_channels_select"
on public.loreverse_community_channels for select
using (public.lv_comm_can_access_channel(id, auth.uid(), false));

drop policy if exists "lv_comm_channels_manage" on public.loreverse_community_channels;
create policy "lv_comm_channels_manage"
on public.loreverse_community_channels for all
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'))
with check (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'));

-- RLS Policies: loreverse_community_channel_permissions
drop policy if exists "lv_comm_ch_perms_select" on public.loreverse_community_channel_permissions;
create policy "lv_comm_ch_perms_select"
on public.loreverse_community_channel_permissions for select
using (
  exists (
    select 1 from public.loreverse_community_channels c
    where c.id = channel_id and public.lv_comm_member_tier(c.server_id, auth.uid()) is not null
  )
);

drop policy if exists "lv_comm_ch_perms_manage" on public.loreverse_community_channel_permissions;
create policy "lv_comm_ch_perms_manage"
on public.loreverse_community_channel_permissions for all
using (
  exists (
    select 1 from public.loreverse_community_channels c
    where c.id = channel_id and public.lv_comm_member_tier(c.server_id, auth.uid()) in ('owner', 'admin')
  )
)
with check (
  exists (
    select 1 from public.loreverse_community_channels c
    where c.id = channel_id and public.lv_comm_member_tier(c.server_id, auth.uid()) in ('owner', 'admin')
  )
);

-- RLS Policies: loreverse_community_messages
drop policy if exists "lv_comm_messages_select" on public.loreverse_community_messages;
create policy "lv_comm_messages_select"
on public.loreverse_community_messages for select
using (public.lv_comm_can_access_channel(channel_id, auth.uid(), false));

drop policy if exists "lv_comm_messages_insert" on public.loreverse_community_messages;
create policy "lv_comm_messages_insert"
on public.loreverse_community_messages for insert
with check (
  auth.uid() = author_id
  and public.lv_comm_can_access_channel(channel_id, auth.uid(), true)
);

drop policy if exists "lv_comm_messages_update" on public.loreverse_community_messages;
create policy "lv_comm_messages_update"
on public.loreverse_community_messages for update
using (
  (
    auth.uid() = author_id
    and public.lv_comm_can_access_channel(channel_id, auth.uid(), false)
  )
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
)
with check (
  auth.uid() = author_id
  and public.lv_comm_can_access_channel(channel_id, auth.uid(), false)
);

drop policy if exists "lv_comm_messages_delete" on public.loreverse_community_messages;
create policy "lv_comm_messages_delete"
on public.loreverse_community_messages for delete
using (
  auth.uid() = author_id
  or public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
);

-- RLS Policies: loreverse_community_audit_logs (Immutable: SELECT + INSERT only for staff)
drop policy if exists "lv_comm_audit_select" on public.loreverse_community_audit_logs;
create policy "lv_comm_audit_select"
on public.loreverse_community_audit_logs for select
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator'));

drop policy if exists "lv_comm_audit_insert" on public.loreverse_community_audit_logs;
create policy "lv_comm_audit_insert"
on public.loreverse_community_audit_logs for insert
with check (
  actor_id = auth.uid()
  and public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin', 'moderator')
);

-- RLS Policies: loreverse_community_channel_emojis
drop policy if exists "lv_comm_emojis_select" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_select"
on public.loreverse_community_channel_emojis for select
using (public.lv_comm_can_access_channel(channel_id, auth.uid(), false));

drop policy if exists "lv_comm_emojis_insert" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_insert"
on public.loreverse_community_channel_emojis for insert
with check (
  public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin')
  and created_by = auth.uid()
);

drop policy if exists "lv_comm_emojis_update" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_update"
on public.loreverse_community_channel_emojis for update
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'));

drop policy if exists "lv_comm_emojis_delete" on public.loreverse_community_channel_emojis;
create policy "lv_comm_emojis_delete"
on public.loreverse_community_channel_emojis for delete
using (public.lv_comm_member_tier(server_id, auth.uid()) in ('owner', 'admin'));

-- Supabase Storage Bucket & RLS Policies for Channel Profile Image, Banner & Custom Emojis
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'loreverse-community-media',
  'loreverse-community-media',
  true,
  4194304,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "lv_comm_storage_select" on storage.objects;
create policy "lv_comm_storage_select"
on storage.objects for select
using (bucket_id = 'loreverse-community-media');

drop policy if exists "lv_comm_storage_insert" on storage.objects;
create policy "lv_comm_storage_insert"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
);

drop policy if exists "lv_comm_storage_update" on storage.objects;
create policy "lv_comm_storage_update"
on storage.objects for update
to authenticated
using (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
)
with check (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
);

drop policy if exists "lv_comm_storage_delete" on storage.objects;
create policy "lv_comm_storage_delete"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'loreverse-community-media'
  and public.lv_comm_can_manage_storage_path(name, auth.uid())
);


-- Restrict helper/RPC execution to authenticated users; never leave SECURITY DEFINER
-- helpers callable by anon/PUBLIC. User-scoped helpers also enforce auth.uid() internally.
revoke all on function public.lv_comm_member_tier(uuid, uuid) from public, anon;
grant execute on function public.lv_comm_member_tier(uuid, uuid) to authenticated;

revoke all on function public.lv_comm_tier_rank(public.loreverse_comm_role_tier) from public, anon, authenticated;
revoke all on function public.lv_comm_can_access_channel(uuid, uuid, boolean) from public, anon;
grant execute on function public.lv_comm_can_access_channel(uuid, uuid, boolean) to authenticated;

revoke all on function public.lv_comm_can_manage_storage_path(text, uuid) from public, anon;
grant execute on function public.lv_comm_can_manage_storage_path(text, uuid) to authenticated;

revoke all on function public.lv_comm_transfer_ownership(uuid, uuid) from public, anon;
grant execute on function public.lv_comm_transfer_ownership(uuid, uuid) to authenticated;

revoke all on function public.lv_comm_join_by_invite(text, text, text) from public, anon;
grant execute on function public.lv_comm_join_by_invite(text, text, text) to authenticated;

revoke all on function public.lv_comm_on_server_insert() from public, anon, authenticated;
revoke all on function public.lv_comm_guard_member_update() from public, anon, authenticated;
