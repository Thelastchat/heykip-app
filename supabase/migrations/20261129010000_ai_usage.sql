-- What AI costs, per person per day (29 Nov plan, section 3: measure real use before setting caps and prices).
-- Only counts: tokens per AI function and characters Kip spoke, plus their cost at list price in millionths of a
-- US dollar. Never what anyone said. Written only by the AI functions with the service role; the app can neither read
-- nor change it. Goes with the account (cascade).
create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default ((now() at time zone 'Asia/Bangkok')::date),
  fn text not null check (fn in ('kip', 'kip-do', 'read-slip', 'voice')),
  calls integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  cache_read_tokens bigint not null default 0,
  cache_write_tokens bigint not null default 0,
  voice_chars bigint not null default 0,
  cost_usd_micro numeric(14, 2) not null default 0,
  primary key (user_id, day, fn)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- One call's usage added to today's row. Prices (US$ per million): Claude Haiku 5.5 input 0.10, cache write 0.125,
-- cache read 0.01, output 0.50 (platform.claude.com pricing, 29 Nov 2026); Google Chirp 3 HD speech 30 per million
-- characters (its free first million a month is not subtracted). Tokens × price per million = millionths of a dollar.
create or replace function public.add_ai_usage(
  p_user uuid, p_fn text, p_input integer, p_output integer, p_cache_read integer, p_cache_write integer, p_voice_chars integer
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.ai_usage as u
    (user_id, fn, calls, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, voice_chars, cost_usd_micro)
  values (
    p_user, p_fn, 1,
    greatest(p_input, 0), greatest(p_output, 0), greatest(p_cache_read, 0), greatest(p_cache_write, 0), greatest(p_voice_chars, 0),
    greatest(p_input, 0) * 0.10 + greatest(p_cache_write, 0) * 0.125 + greatest(p_cache_read, 0) * 0.01
      + greatest(p_output, 0) * 0.50 + greatest(p_voice_chars, 0) * 30
  )
  on conflict (user_id, day, fn) do update set
    calls = u.calls + 1,
    input_tokens = u.input_tokens + excluded.input_tokens,
    output_tokens = u.output_tokens + excluded.output_tokens,
    cache_read_tokens = u.cache_read_tokens + excluded.cache_read_tokens,
    cache_write_tokens = u.cache_write_tokens + excluded.cache_write_tokens,
    voice_chars = u.voice_chars + excluded.voice_chars,
    cost_usd_micro = u.cost_usd_micro + excluded.cost_usd_micro;
$$;
revoke all on function public.add_ai_usage(uuid, text, integer, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.add_ai_usage(uuid, text, integer, integer, integer, integer, integer) to service_role;
