-- 020: Privacy & Push Fixes
-- 1. Restrict prayer update notifications to active circle members only.
-- 2. Add claim_push_subscription RPC so shared browsers/devices safely reassign
--    an existing push endpoint to the currently signed-in user without RLS conflicts.

create or replace function public.notify_on_prayer_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prayer record;
  v_actor_name text;
  v_title text;
  v_body text;
  v_href text;
begin
  select pr.id, pr.circle_id, pr.user_id, pr.content
  into v_prayer
  from public.prayer_requests pr
  where pr.id = NEW.prayer_id;

  if not found then
    return NEW;
  end if;

  select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'A friend')
  into v_actor_name
  from public.profiles p
  where p.id = NEW.user_id;

  if NEW.kind = 'answered' then
    v_title := v_actor_name || ' shared an answered prayer';
  else
    v_title := v_actor_name || ' posted a prayer update';
  end if;

  v_body := nullif(left(trim(coalesce(NEW.content, '')), 80), '');
  v_href := '/circles/' || v_prayer.circle_id::text;

  insert into public.notifications (
    user_id, actor_id, kind, circle_id, source_id, title, body, href
  )
  select distinct
    resp.user_id,
    NEW.user_id,
    'prayer_update',
    v_prayer.circle_id,
    NEW.prayer_id,
    v_title,
    v_body,
    v_href
  from public.prayer_responses resp
  inner join public.circle_members cm
    on cm.circle_id = v_prayer.circle_id
   and cm.user_id = resp.user_id
  where resp.prayer_id = NEW.prayer_id
    and resp.user_id <> NEW.user_id;

  return NEW;
end;
$$;

create or replace function public.claim_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Unauthorized: You must be signed in to register push notifications.';
  end if;

  if p_endpoint is null or char_length(trim(p_endpoint)) = 0
     or p_p256dh is null or char_length(trim(p_p256dh)) = 0
     or p_auth is null or char_length(trim(p_auth)) = 0 then
    raise exception 'Invalid push subscription payload.';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_user_id, trim(p_endpoint), trim(p_p256dh), trim(p_auth))
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        created_at = now();
end;
$$;

grant execute on function public.claim_push_subscription(text, text, text) to authenticated;
