drop policy if exists "Requester cancels own pending friend requests" on public.friend_requests;

create policy "Requester cancels own pending friend requests"
on public.friend_requests
for delete
to authenticated
using (
  requester_id = (select auth.uid())
  and status = 'pending'
  and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
);
