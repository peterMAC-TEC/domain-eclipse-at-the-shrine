-- DOMAIN leaderboard. Paste into the Supabase SQL editor and run. Safe to run more than once.
-- The table is locked (RLS on, no policies): the only way in or out is the two functions below.

create extension if not exists pgcrypto;

create table if not exists public.scores (
  id          bigint generated always as identity primary key,
  player      uuid not null,
  name        text not null check (char_length(name) between 1 and 16),
  score       int  not null check (score between 0 and 200000),
  seconds     int  not null check (seconds between 0 and 7200),
  difficulty  text not null default 'mid' check (difficulty in ('peace','mid','lapse')),
  ending      text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists scores_player_key on public.scores (player);
create index if not exists scores_rank on public.scores (score desc, created_at asc);

alter table public.scores enable row level security;
revoke all on public.scores from anon, authenticated;
-- (no policies on purpose: direct reads and writes are denied)

create or replace function public.submit_score(
  p_player uuid, p_name text, p_score int, p_seconds int, p_difficulty text, p_ending text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_best int;
  v_updated timestamptz;
  v_rank int;
begin
  if p_player is null then return jsonb_build_object('ok', false, 'error', 'bad player'); end if;
  if p_score is null or p_score < 0 or p_score > 200000 then return jsonb_build_object('ok', false, 'error', 'bad score'); end if;
  if p_seconds is null or p_seconds < 0 or p_seconds > 7200 then return jsonb_build_object('ok', false, 'error', 'bad time'); end if;
  if p_difficulty is null or p_difficulty not in ('peace','mid','lapse') then p_difficulty := 'mid'; end if;

  -- plain letters, digits, spaces and a few marks only; 1 to 16 characters
  v_name := left(btrim(regexp_replace(coalesce(p_name, ''), '[^A-Za-z0-9 _.''-]', '', 'g')), 16);
  if v_name = '' then v_name := 'Pilgrim'; end if;

  select score, updated_at into v_best, v_updated from scores where player = p_player;
  -- rate limit: one write per player per 5 seconds
  if v_updated is not null and v_updated > now() - interval '5 seconds' then
    return jsonb_build_object('ok', false, 'error', 'slow down');
  end if;

  if v_best is null then
    insert into scores (player, name, score, seconds, difficulty, ending)
    values (p_player, v_name, p_score, p_seconds, p_difficulty, left(coalesce(p_ending, ''), 24));
  elsif p_score > v_best then
    update scores set name = v_name, score = p_score, seconds = p_seconds, difficulty = p_difficulty,
      ending = left(coalesce(p_ending, ''), 24), created_at = now(), updated_at = now() where player = p_player;
  else
    -- not a new best: only the display name may change
    update scores set name = v_name, updated_at = now() where player = p_player;
  end if;

  select count(*) + 1 into v_rank from scores where score > (select score from scores where player = p_player);
  return jsonb_build_object('ok', true, 'rank', v_rank, 'best', greatest(coalesce(v_best, 0), p_score));
end $$;

create or replace function public.top_scores(p_limit int default 20)
returns table (name text, score int, difficulty text, ending text, created_at timestamptz)
language sql security definer set search_path = public stable as $$
  select s.name, s.score, s.difficulty, s.ending, s.created_at
  from scores s order by s.score desc, s.created_at asc limit least(greatest(coalesce(p_limit, 20), 1), 20);
$$;

revoke all on function public.submit_score(uuid, text, int, int, text, text) from public;
revoke all on function public.top_scores(int) from public;
-- the server uses the key in SUPABASE_KEY (service_role, or anon if that is what you set there)
grant execute on function public.submit_score(uuid, text, int, int, text, text) to service_role, anon;
grant execute on function public.top_scores(int) to service_role, anon;
