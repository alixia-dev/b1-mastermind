-- ============================================================
-- B1 Mastermind — Supabase schema
-- Run this whole file once in Supabase Dashboard > SQL Editor.
-- Idempotent: safe to re-run. Every table is keyed by user_id
-- referencing auth.users; RLS ensures each user sees ONLY own rows.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- day_progress ----------
create table if not exists public.day_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  day int not null check (day between 1 and 80),
  status text not null default 'in_progress' check (status in ('in_progress','completed')),
  arena_score numeric(5,1),
  arena_total int,
  arena_detail jsonb,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- ---------- attempts ----------
create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day int check (day between 1 and 80),
  exercise_id text,
  concept text,
  correct boolean not null,
  answer text,
  created_at timestamptz not null default now()
);
create index if not exists attempts_user_day_idx on public.attempts (user_id, day, created_at desc);

-- ---------- error_list ----------
create table if not exists public.error_list (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day int check (day between 1 and 80),
  concept text not null,
  prompt text,
  wrong_answer text,
  correct_answer text,
  explanation text,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists error_list_user_idx on public.error_list (user_id, resolved, created_at desc);

-- ---------- vocab_marks (Leitner spaced repetition) ----------
create table if not exists public.vocab_marks (
  user_id uuid not null references auth.users (id) on delete cascade,
  day int not null check (day between 1 and 80),
  word text not null,
  known boolean not null default false,
  box int not null default 1 check (box between 1 and 5),
  due_at date not null default current_date,
  updated_at timestamptz not null default now(),
  primary key (user_id, day, word)
);

-- ---------- resume_state ----------
create table if not exists public.resume_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  view text not null default 'home',
  day int check (day between 1 and 80),
  scroll_y int not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------- arena_progress (mid-arena resume/lock) ----------
-- One row per user+day: state jsonb holds idx, marks, answers, hint/tries
-- state and per-type marks, saved after every answered question so an
-- interrupted arena resumes exactly at the next unanswered question with
-- prior marks locked. Cleared when the day completes. The app works
-- before this migration via a localStorage backup keyed user+day.
create table if not exists public.arena_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  day int not null check (day between 1 and 80),
  idx int not null default 0 check (idx between 0 and 16),
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- ---------- activity_days (streak) ----------
create table if not exists public.activity_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  activity_date date not null default current_date,
  primary key (user_id, activity_date)
);

-- ---------- profile auto-create on signup ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Row Level Security ----------
alter table public.profiles      enable row level security;
alter table public.day_progress  enable row level security;
alter table public.attempts      enable row level security;
alter table public.error_list    enable row level security;
alter table public.vocab_marks   enable row level security;
alter table public.resume_state  enable row level security;
alter table public.activity_days enable row level security;
alter table public.arena_progress enable row level security;

-- profiles: own row only (id = auth.uid())
drop policy if exists "profiles own" on public.profiles;
create policy "profiles own" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

-- generic own-rows policies for user_id tables
do $$
declare t text;
begin
  foreach t in array array['day_progress','attempts','error_list','vocab_marks','resume_state','activity_days','arena_progress']
  loop
    execute format('drop policy if exists "%s own" on public.%I', t, t);
    execute format(
      'create policy "%s own" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t, t);
  end loop;
end $$;

-- Done. Verify: select tablename, rowsecurity from pg_tables where schemaname='public';

-- ---------- Grants (REQUIRED: RLS alone is not enough) ----------
-- Without these, PostgREST returns "permission denied for table ..."
-- for logged-in users even though RLS policies exist.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.day_progress, public.attempts, public.error_list,
  public.vocab_marks, public.resume_state, public.activity_days,
  public.arena_progress
  to authenticated;

-- ---------- Migration for existing databases (marks card detail) ----------
alter table public.day_progress
  alter column arena_score type numeric(5,1);
alter table public.day_progress
  add column if not exists arena_detail jsonb;
