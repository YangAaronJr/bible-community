-- 012: Allow circle leaders (in addition to creators) to remove members

create or replace function public.is_circle_leader(target_circle_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.circle_members
    where circle_id = target_circle_id
      and user_id = auth.uid()
      and role = 'leader'
  );
$$;

drop policy if exists "Members can leave or creator can remove" on public.circle_members;

create policy "Members can leave or creator/leader can remove"
  on public.circle_members for delete
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1
      from public.circles
      where id = circle_id
        and created_by = auth.uid()
    )
    or public.is_circle_leader(circle_id)
  );
