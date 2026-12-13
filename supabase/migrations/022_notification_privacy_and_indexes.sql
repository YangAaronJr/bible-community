-- 022: Notification Privacy, Push RPC Hardening & Hot-Path Indexes

-- ----------------------------------------------------------------------------
-- 4. NOTIFICATION TRIGGERS: ACTIVE MEMBERSHIP & SAME-CIRCLE PARENT CHECKS
-- ----------------------------------------------------------------------------

create or replace function public.notify_on_message_prayer_response()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg record;
  v_actor_name text;
  v_href text;
begin
  select m.id, m.sender_id, m.circle_id, m.friendship_id, m.content
  into v_msg
  from public.messages m
  where m.id = NEW.message_id;

  if not found or v_msg.sender_id is null or v_msg.sender_id = NEW.user_id then
    return NEW;
  end if;

  if v_msg.circle_id is not null then
    if not exists (
      select 1 from public.circle_members cm
      where cm.circle_id = v_msg.circle_id
        and cm.user_id = v_msg.sender_id
    ) then
      return NEW;
    end if;
  elsif v_msg.friendship_id is not null then
    if not exists (
      select 1 from public.friendships f
      where f.id = v_msg.friendship_id
        and f.status = 'accepted'
        and v_msg.sender_id in (f.requester_id, f.addressee_id)
    ) then
      return NEW;
    end if;
  end if;

  select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'A friend')
  into v_actor_name
  from public.profiles p
  where p.id = NEW.user_id;

  v_href := case
    when v_msg.friendship_id is not null then '/dm/' || v_msg.friendship_id::text
    when v_msg.circle_id is not null then '/circles/' || v_msg.circle_id::text
    else '/social'
  end;

  insert into public.notifications (
    user_id, actor_id, kind, circle_id, friendship_id, source_id, title, body, href
  ) values (
    v_msg.sender_id,
    NEW.user_id,
    'prayer_tap',
    v_msg.circle_id,
    v_msg.friendship_id,
    v_msg.id,
    v_actor_name || ' prayed for you',
    nullif(left(trim(coalesce(v_msg.content, '')), 80), ''),
    v_href
  );

  return NEW;
end;
$$;

create or replace function public.notify_on_prayer_response()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req record;
  v_actor_name text;
begin
  select pr.id, pr.user_id, pr.circle_id, pr.content
  into v_req
  from public.prayer_requests pr
  where pr.id = NEW.prayer_id;

  if not found or v_req.user_id is null or v_req.user_id = NEW.user_id then
    return NEW;
  end if;

  if not exists (
    select 1 from public.circle_members cm
    where cm.circle_id = v_req.circle_id
      and cm.user_id = v_req.user_id
  ) then
    return NEW;
  end if;

  select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'A friend')
  into v_actor_name
  from public.profiles p
  where p.id = NEW.user_id;

  insert into public.notifications (
    user_id, actor_id, kind, circle_id, source_id, title, body, href
  ) values (
    v_req.user_id,
    NEW.user_id,
    'prayer_tap',
    v_req.circle_id,
    v_req.id,
    v_actor_name || ' prayed for your request',
    nullif(left(trim(coalesce(v_req.content, '')), 80), ''),
    '/circles/' || v_req.circle_id::text
  );

  return NEW;
end;
$$;

create or replace function public.notify_on_circle_message_events()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_name text;
  v_circle_name text;
  v_parent_sender_id uuid;
  v_href text;
  v_snippet text;
  v_member record;
  v_first_name text;
  v_full_name text;
begin
  if NEW.circle_id is null or NEW.recipient_id is not null or NEW.friendship_id is not null then
    return NEW;
  end if;

  select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'Someone')
  into v_actor_name
  from public.profiles p
  where p.id = NEW.sender_id;

  select coalesce(c.name, 'your Circle')
  into v_circle_name
  from public.circles c
  where c.id = NEW.circle_id;

  v_href := '/circles/' || NEW.circle_id::text;
  v_snippet := nullif(left(trim(coalesce(NEW.content, '')), 80), '');

  if NEW.parent_id is not null then
    select m.sender_id
    into v_parent_sender_id
    from public.messages m
    inner join public.circle_members cm
      on cm.circle_id = NEW.circle_id
     and cm.user_id = m.sender_id
    where m.id = NEW.parent_id
      and m.circle_id = NEW.circle_id;

    if v_parent_sender_id is not null and v_parent_sender_id <> NEW.sender_id then
      insert into public.notifications (
        user_id, actor_id, kind, circle_id, source_id, title, body, href
      ) values (
        v_parent_sender_id,
        NEW.sender_id,
        'thread_reply',
        NEW.circle_id,
        NEW.id,
        v_actor_name || ' replied in ' || v_circle_name,
        v_snippet,
        v_href
      );
    end if;
  end if;

  if position('@' in coalesce(NEW.content, '')) > 0 then
    for v_member in
      select cm.user_id, p.display_name
      from public.circle_members cm
      join public.profiles p on p.id = cm.user_id
      where cm.circle_id = NEW.circle_id
        and cm.user_id <> NEW.sender_id
        and (v_parent_sender_id is null or cm.user_id <> v_parent_sender_id)
    loop
      v_full_name := trim(coalesce(v_member.display_name, ''));
      v_first_name := split_part(v_full_name, ' ', 1);

      if (
        (length(v_first_name) >= 2 and lower(NEW.content) ~ ('(^|[^a-z0-9_])@' || regexp_replace(lower(v_first_name), '([.^$*+?()\[\]{}|\\])', '\\\1', 'g') || '([^a-z0-9_]|$)'))
        or (length(v_full_name) >= 2 and lower(NEW.content) ~ ('(^|[^a-z0-9_])@' || regexp_replace(lower(v_full_name), '([.^$*+?()\[\]{}|\\])', '\\\1', 'g') || '([^a-z0-9_]|$)'))
      ) then
        insert into public.notifications (
          user_id, actor_id, kind, circle_id, source_id, title, body, href
        ) values (
          v_member.user_id,
          NEW.sender_id,
          'mention',
          NEW.circle_id,
          NEW.id,
          v_actor_name || ' mentioned you in ' || v_circle_name,
          v_snippet,
          v_href
        );
      end if;
    end loop;
  end if;

  return NEW;
end;
$$;

create or replace function public.notify_on_verse_note_shared()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_name text;
  v_ref text;
  v_href text;
begin
  if NEW.visibility = 'private' then
    return NEW;
  end if;

  select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'A friend')
  into v_actor_name
  from public.profiles p
  where p.id = NEW.user_id;

  v_ref := NEW.book || ' ' || NEW.chapter::text || ':' || NEW.verse_start::text ||
    case when NEW.verse_end > NEW.verse_start then '-' || NEW.verse_end::text else '' end;
  v_href := '/reader?book=' || replace(NEW.book, ' ', '+') || '&chapter=' || NEW.chapter::text || '&verse=' || NEW.verse_start::text;

  if NEW.visibility in ('circles', 'friends_and_circles') and cardinality(NEW.target_circle_ids) > 0 then
    insert into public.notifications (
      user_id, actor_id, kind, circle_id, source_id, title, body, href
    )
    select distinct on (cm.user_id)
      cm.user_id,
      NEW.user_id,
      'verse_note',
      cm.circle_id,
      NEW.id,
      v_actor_name || ' shared a note on ' || v_ref,
      nullif(left(trim(coalesce(NEW.content, '')), 80), ''),
      v_href
    from public.circle_members cm
    inner join public.circle_members author_cm
      on author_cm.circle_id = cm.circle_id
     and author_cm.user_id = NEW.user_id
    where cm.circle_id = any(NEW.target_circle_ids)
      and cm.user_id <> NEW.user_id;
  end if;

  if NEW.visibility in ('friends', 'friends_and_circles') then
    insert into public.notifications (
      user_id, actor_id, kind, friendship_id, source_id, title, body, href
    )
    select
      case when f.requester_id = NEW.user_id then f.addressee_id else f.requester_id end as recipient_id,
      NEW.user_id,
      'verse_note',
      f.id,
      NEW.id,
      v_actor_name || ' shared a note on ' || v_ref,
      nullif(left(trim(coalesce(NEW.content, '')), 80), ''),
      v_href
    from public.friendships f
    where f.status = 'accepted'
      and NEW.user_id in (f.requester_id, f.addressee_id)
      and not exists (
        select 1
        from public.notifications n
        where n.source_id = NEW.id
          and n.kind = 'verse_note'
          and n.user_id = case when f.requester_id = NEW.user_id then f.addressee_id else f.requester_id end
      );
  end if;

  return NEW;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. PUSH RPC HARDENING & HOT-PATH INDEXES
-- ----------------------------------------------------------------------------

create or replace function public.get_ring_push_subscriptions(
  p_circle_id uuid,
  p_recipient_id uuid
)
returns table (
  endpoint text,
  p256dh text,
  auth text
)
language sql
security definer
set search_path = public
stable
as $$
  select ps.endpoint, ps.p256dh, ps.auth
  from public.push_subscriptions ps
  where ps.user_id = p_recipient_id
    and auth.uid() is not null
    and ps.user_id <> auth.uid()
    and (
      (
        p_circle_id is not null
        and public.is_circle_member(p_circle_id)
        and exists (
          select 1
          from public.circle_members cm
          where cm.circle_id = p_circle_id
            and cm.user_id = p_recipient_id
        )
      )
      or (
        p_circle_id is null
        and public.are_friends(p_recipient_id)
      )
    );
$$;

revoke execute on function public.claim_push_subscription(text, text, text) from public;
grant execute on function public.claim_push_subscription(text, text, text) to authenticated;

create index if not exists idx_circle_members_user_id
  on public.circle_members (user_id);

create index if not exists idx_messages_circle_created
  on public.messages (circle_id, created_at desc);

create index if not exists idx_messages_parent_id
  on public.messages (parent_id)
  where parent_id is not null;

create index if not exists idx_push_subscriptions_user_id
  on public.push_subscriptions (user_id);

create index if not exists idx_friendships_addressee_id
  on public.friendships (addressee_id);

create index if not exists idx_rings_sender_recipient_created
  on public.rings (sender_id, recipient_id, created_at desc);
