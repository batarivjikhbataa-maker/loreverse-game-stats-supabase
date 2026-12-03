drop policy if exists community_rooms_read on public.community_rooms;
drop policy if exists community_room_members_read on public.community_room_members;
drop policy if exists community_room_messages_read on public.community_room_messages;
drop policy if exists community_room_messages_insert on public.community_room_messages;
drop function if exists public.is_community_room_member(uuid,uuid);
create or replace function public.is_community_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select exists(
    select 1 from public.community_room_members m
    where m.room_id=p_room_id and m.user_id=auth.uid()
  );
$$;
create policy community_rooms_read on public.community_rooms
for select to authenticated
using ((visibility='public' and status='open') or created_by=auth.uid() or public.is_community_room_member(id));
create policy community_room_members_read on public.community_room_members
for select to authenticated
using (user_id=auth.uid() or public.is_community_room_member(room_id) or exists(select 1 from public.community_rooms r where r.id=room_id and r.created_by=auth.uid()));
create policy community_room_messages_read on public.community_room_messages
for select to authenticated
using (public.is_community_room_member(room_id));
create policy community_room_messages_insert on public.community_room_messages
for insert to authenticated
with check (author_id=auth.uid() and public.is_community_room_member(room_id));
revoke all on function public.is_community_room_member(uuid) from public,anon;
grant execute on function public.is_community_room_member(uuid) to authenticated;
create or replace function public.refresh_community_room_member_count()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare v_room_id uuid;
begin
  if tg_op='DELETE' then v_room_id:=old.room_id; else v_room_id:=new.room_id; end if;
  update public.community_rooms
  set member_count=(select count(*)::integer from public.community_room_members where room_id=v_room_id),
      updated_at=now()
  where id=v_room_id;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.refresh_community_room_member_count() from public,anon,authenticated;
revoke all on function public.add_community_room_owner() from public,anon,authenticated;
