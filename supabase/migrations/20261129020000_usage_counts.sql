-- Usage counts (29 Nov plan, section 4): how people use HeyKip, as daily counts only — like "logged 3 times today".
-- Never what anyone wrote, said, spent or photographed. One row per person, day, event (and a short tag such as
-- "slip" or "yearly"); kept 90 days; goes with the account. On unless turned off in Privacy & data
-- (profiles.usage_counts), which also deletes what was counted. Only the app's own database sees it.
alter table public.profiles add column usage_counts boolean not null default true;

create table public.app_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default ((now() at time zone 'Asia/Bangkok')::date),
  event text not null,
  detail text not null default '',
  n integer not null default 1,
  primary key (user_id, day, event, detail)
);
alter table public.app_events enable row level security;
revoke all on public.app_events from anon, authenticated;

-- Count one event for the signed-in person (today, Thai time). Unknown events and odd tags are dropped, nothing is
-- counted when they turned counting off, and anything older than 90 days goes.
create or replace function public.count_event(p_event text, p_detail text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  today date := (now() at time zone 'Asia/Bangkok')::date;
  tag text := coalesce(p_detail, '');
begin
  if me is null then return; end if;
  if p_event not in (
    'app_open', 'setup_done', 'log_saved', 'kip_message', 'kip_do_tapped', 'kip_change_dismissed', 'slip_read',
    'slip_category_changed', 'voice_reply', 'cap_hit', 'over_budget_seen', 'goal_created', 'promise_made',
    'promise_kept', 'paywall_view', 'plus_bought', 'error_shown'
  ) then return; end if;
  if tag !~ '^[a-z0-9_-]{0,24}$' then tag := ''; end if;
  if not coalesce((select p.usage_counts from public.profiles p where p.id = me), false) then return; end if;
  insert into public.app_events as e (user_id, day, event, detail) values (me, today, p_event, tag)
    on conflict (user_id, day, event, detail) do update set n = least(e.n + 1, 10000);
  delete from public.app_events where user_id = me and day < today - 90;
end;
$$;
revoke all on function public.count_event(text, text) from public, anon;
grant execute on function public.count_event(text, text) to authenticated;

-- Turning counting off also forgets what was counted.
create or replace function public.forget_usage_counts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.usage_counts = false and old.usage_counts = true then
    delete from public.app_events where user_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.forget_usage_counts() from public, anon, authenticated;
create trigger usage_counts_off after update of usage_counts on public.profiles
  for each row execute function public.forget_usage_counts();
