-- Dream City Stage 2.5: Main Home Page, Solo & Multiplayer Worlds, Play Time & Secure Deletion
-- Non-destructive additive migration preserving all Stage 2 tables and data.
-- Run this migration after 001_dream_city_stage2.sql in your Supabase SQL Editor.

-- 1. Extend player_profiles with avatar icon preset & lifetime play time
alter table public.player_profiles
  add column if not exists avatar_icon text not null default 'city',
  add column if not exists total_play_time_seconds integer not null default 0;

-- 2. Extend cities with solo/multiplayer game mode, play time, and last played timestamp
alter table public.cities
  add column if not exists game_mode text not null default 'multiplayer',
  add column if not exists play_time_seconds integer not null default 0,
  add column if not exists last_played_at timestamptz not null default now();

do $$
declare
  c_name text;
begin
  -- Add check constraint for game_mode if not already present
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.cities'::regclass
      and conname = 'cities_game_mode_check'
  ) then
    alter table public.cities
      add constraint cities_game_mode_check
      check (game_mode in ('solo', 'multiplayer'));
  end if;

  -- Relax legacy max_players = 3 check constraint to allow 1 (solo) or 3 (multiplayer)
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.cities'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%max_players%'
  loop
    execute format('alter table public.cities drop constraint if exists %I', c_name);
  end loop;

  alter table public.cities
    add constraint cities_max_players_check
    check (max_players in (1, 3));
end $$;

-- Update membership capacity trigger to respect cities.max_players (1 for solo, 3 for multiplayer)
create or replace function public.enforce_max_three_city_members()
returns trigger
language plpgsql
as $$
declare
  member_count integer;
  allowed_max integer;
begin
  select max_players into allowed_max
  from public.cities
  where id = new.city_id
  for update;

  if allowed_max is null then
    raise exception 'Target city does not exist.';
  end if;

  select count(*) into member_count
  from public.city_members
  where city_id = new.city_id;

  if member_count >= allowed_max then
    if allowed_max = 1 then
      raise exception 'Solo worlds only allow 1 player.';
    else
      raise exception 'City is full (maximum 3 players allowed per shared city).';
    end if;
  end if;
  return new;
end;
$$;

-- 3. Solo World Deletion Challenge Codes (Server-only table)
create table if not exists public.solo_delete_challenges (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  code text not null,
  expires_at timestamptz not null,
  verified_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_solo_delete_city on public.solo_delete_challenges(city_id, owner_id);

alter table public.solo_delete_challenges enable row level security;
-- No direct client policies: managed exclusively via verified server endpoints.

-- 4. Multiplayer World Deletion Requests & Member Votes
create table if not exists public.city_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities(id) on delete cascade,
  city_name text not null,
  requested_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled', 'completed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create unique index if not exists idx_city_deletion_one_pending
  on public.city_deletion_requests(city_id)
  where status = 'pending';

create index if not exists idx_city_deletion_city
  on public.city_deletion_requests(city_id, created_at desc);

create table if not exists public.city_deletion_votes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.city_deletion_requests(id) on delete cascade,
  city_id uuid not null references public.cities(id) on delete cascade,
  player_id uuid not null references auth.users(id) on delete cascade,
  decision text not null default 'pending' check (decision in ('pending', 'approved', 'rejected')),
  responded_at timestamptz,
  unique (request_id, player_id)
);

create index if not exists idx_city_deletion_votes_player
  on public.city_deletion_votes(player_id, decision);

-- 5. Persistent Deletion Notices (survives city cascade delete so teammates see outcome)
create table if not exists public.city_deletion_notices (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  city_id uuid not null,
  city_name text not null,
  notice_type text not null check (notice_type in ('approved_deleted', 'rejected', 'cancelled')),
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_city_deletion_notices_recipient
  on public.city_deletion_notices(recipient_id, created_at desc);

-- Enable RLS
alter table public.city_deletion_requests enable row level security;
alter table public.city_deletion_votes enable row level security;
alter table public.city_deletion_notices enable row level security;

drop policy if exists "Deletion requests visible to city members" on public.city_deletion_requests;
create policy "Deletion requests visible to city members"
  on public.city_deletion_requests for select
  using (public.is_city_member(city_id));

drop policy if exists "Deletion votes visible to city members" on public.city_deletion_votes;
create policy "Deletion votes visible to city members"
  on public.city_deletion_votes for select
  using (public.is_city_member(city_id));

drop policy if exists "Deletion notices visible to recipient" on public.city_deletion_notices;
create policy "Deletion notices visible to recipient"
  on public.city_deletion_notices for select
  using (recipient_id = auth.uid());

drop policy if exists "Recipients mark deletion notices read" on public.city_deletion_notices;
create policy "Recipients mark deletion notices read"
  on public.city_deletion_notices for update
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

-- Add new tables to Realtime publication
do $$
begin
  alter publication supabase_realtime add table public.city_deletion_requests;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.city_deletion_votes;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.city_deletion_notices;
exception when duplicate_object then null;
end $$;
