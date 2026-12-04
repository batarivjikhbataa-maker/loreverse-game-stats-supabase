-- Only a server owner or server admin may create or delete channels.
-- UI visibility is backed by RLS so direct Supabase requests are also rejected.
create or replace function public.can_manage_community_server(p_server_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.community_servers s
    where s.id = p_server_id
      and s.owner_id = p_user_id
  )
  or exists (
    select 1
    from public.community_server_members m
    where m.server_id = p_server_id
      and m.user_id = p_user_id
      and m.role in ('owner', 'admin')
  );
$$;

revoke all on function public.can_manage_community_server(uuid, uuid) from public, anon;
grant execute on function public.can_manage_community_server(uuid, uuid) to authenticated;

do $$
declare policy_row record;
begin
  for policy_row in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'community_channels'
      and cmd in ('INSERT', 'DELETE', 'ALL')
  loop
    execute format('drop policy if exists %I on public.community_channels', policy_row.policyname);
  end loop;
end $$;

create policy community_channels_admin_insert
on public.community_channels
for insert to authenticated
with check (public.can_manage_community_server(server_id, auth.uid()));

create policy community_channels_admin_delete
on public.community_channels
for delete to authenticated
using (public.can_manage_community_server(server_id, auth.uid()));
