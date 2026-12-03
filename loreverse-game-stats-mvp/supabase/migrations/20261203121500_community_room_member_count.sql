alter table public.community_rooms add column if not exists member_count integer not null default 1 check (member_count between 0 and 20);
update public.community_rooms r
set member_count = (select count(*)::integer from public.community_room_members m where m.room_id=r.id);
create or replace function public.refresh_community_room_member_count()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare v_room_id uuid;
begin
  v_room_id := coalesce(new.room_id,old.room_id);
  update public.community_rooms
  set member_count=(select count(*)::integer from public.community_room_members where room_id=v_room_id),
      updated_at=now()
  where id=v_room_id;
  return coalesce(new,old);
end;
$$;
drop trigger if exists community_room_member_count_after_change on public.community_room_members;
create trigger community_room_member_count_after_change
after insert or delete on public.community_room_members
for each row execute function public.refresh_community_room_member_count();
