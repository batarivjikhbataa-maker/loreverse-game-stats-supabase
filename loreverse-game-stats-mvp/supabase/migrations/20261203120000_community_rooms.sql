create table if not exists public.community_rooms (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 60),
  description text not null default '' check (char_length(description) <= 500),
  game_id text not null check (char_length(btrim(game_id)) between 1 and 60),
  game_name text not null check (char_length(btrim(game_name)) between 1 and 80),
  visibility text not null default 'public' check (visibility in ('public','private')),
  invite_code_hash text,
  max_members integer not null default 4 check (max_members between 2 and 20),
  status text not null default 'open' check (status in ('open','closed')),
  voice_enabled boolean not null default true,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((visibility = 'private' and invite_code_hash is not null) or visibility = 'public')
);

create table if not exists public.community_room_members (
  room_id uuid not null references public.community_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','moderator','member')),
  joined_at timestamptz not null default now(),
  primary key (room_id,user_id)
);

create table if not exists public.community_room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.community_rooms(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1500),
  created_at timestamptz not null default now()
);

create index if not exists community_rooms_discovery_idx
  on public.community_rooms(status,visibility,game_id,created_at desc);
create index if not exists community_room_members_user_idx
  on public.community_room_members(user_id,joined_at desc);
create index if not exists community_room_messages_room_idx
  on public.community_room_messages(room_id,created_at desc);

create or replace function public.is_community_room_member(p_room_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.community_room_members m
    where m.room_id = p_room_id and m.user_id = p_user_id
  );
$$;

create or replace function public.add_community_room_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.community_room_members(room_id,user_id,role)
  values (new.id,new.created_by,'owner')
  on conflict (room_id,user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists community_room_owner_after_insert on public.community_rooms;
create trigger community_room_owner_after_insert
after insert on public.community_rooms
for each row execute function public.add_community_room_owner();

create or replace function public.join_community_room(p_room_id uuid, p_invite_code_hash text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.community_rooms%rowtype;
  v_count integer;
begin
  if auth.uid() is null then raise exception 'Нэвтрэх шаардлагатай.'; end if;
  select * into v_room from public.community_rooms where id = p_room_id for update;
  if not found or v_room.status <> 'open' then raise exception 'Өрөө олдсонгүй эсвэл хаагдсан байна.'; end if;
  if exists (select 1 from public.community_room_members where room_id=p_room_id and user_id=auth.uid()) then
    select count(*) into v_count from public.community_room_members where room_id=p_room_id;
    return jsonb_build_object('joined',true,'memberCount',v_count);
  end if;
  if v_room.visibility = 'private' and (p_invite_code_hash is null or p_invite_code_hash <> v_room.invite_code_hash) then
    raise exception 'Хувийн өрөөний урилгын код буруу байна.';
  end if;
  select count(*) into v_count from public.community_room_members where room_id=p_room_id;
  if v_count >= v_room.max_members then raise exception 'Өрөө дүүрсэн байна.'; end if;
  insert into public.community_room_members(room_id,user_id,role) values(p_room_id,auth.uid(),'member');
  return jsonb_build_object('joined',true,'memberCount',v_count+1);
end;
$$;

alter table public.community_rooms enable row level security;
alter table public.community_room_members enable row level security;
alter table public.community_room_messages enable row level security;

drop policy if exists community_rooms_read on public.community_rooms;
create policy community_rooms_read on public.community_rooms
for select to authenticated
using (
  (visibility='public' and status='open')
  or created_by=auth.uid()
  or public.is_community_room_member(id,auth.uid())
);

drop policy if exists community_rooms_insert on public.community_rooms;
create policy community_rooms_insert on public.community_rooms
for insert to authenticated
with check (created_by=auth.uid());

drop policy if exists community_rooms_owner_update on public.community_rooms;
create policy community_rooms_owner_update on public.community_rooms
for update to authenticated
using (created_by=auth.uid())
with check (created_by=auth.uid());

drop policy if exists community_room_members_read on public.community_room_members;
create policy community_room_members_read on public.community_room_members
for select to authenticated
using (
  user_id=auth.uid()
  or public.is_community_room_member(room_id,auth.uid())
  or exists(select 1 from public.community_rooms r where r.id=room_id and r.created_by=auth.uid())
);

drop policy if exists community_room_members_leave on public.community_room_members;
create policy community_room_members_leave on public.community_room_members
for delete to authenticated
using (user_id=auth.uid() and role <> 'owner');

drop policy if exists community_room_messages_read on public.community_room_messages;
create policy community_room_messages_read on public.community_room_messages
for select to authenticated
using (public.is_community_room_member(room_id,auth.uid()));

drop policy if exists community_room_messages_insert on public.community_room_messages;
create policy community_room_messages_insert on public.community_room_messages
for insert to authenticated
with check (author_id=auth.uid() and public.is_community_room_member(room_id,auth.uid()));

revoke all on public.community_rooms from anon;
revoke all on public.community_room_members from anon;
revoke all on public.community_room_messages from anon;
grant select,insert,update on public.community_rooms to authenticated;
grant select,delete on public.community_room_members to authenticated;
grant select,insert on public.community_room_messages to authenticated;
revoke all on function public.join_community_room(uuid,text) from public, anon;
grant execute on function public.join_community_room(uuid,text) to authenticated;
revoke all on function public.is_community_room_member(uuid,uuid) from public, anon;
grant execute on function public.is_community_room_member(uuid,uuid) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='community_room_messages'
  ) then
    alter publication supabase_realtime add table public.community_room_messages;
  end if;
end $$;
