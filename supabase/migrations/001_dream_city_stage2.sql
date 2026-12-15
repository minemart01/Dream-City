-- Dream City Stage 2: Permanent Save System & 3-Player Cooperative Multiplayer
-- Run this migration in your Supabase SQL Editor (or via Supabase CLI).

create extension if not exists pgcrypto;

-- 1. Player Profiles (1 row per authenticated Supabase user)
create table if not exists public.player_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 40),
  avatar_color text not null default '#38bdf8',
  personal_balance bigint not null default 10000,
  total_actions integer not null default 0,
  is_online boolean not null default false,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Shared Cities (1 city per cooperative group of up to 3 players)
create table if not exists public.cities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 60),
  invite_code text not null unique,
  owner_id uuid not null references auth.users(id) on delete restrict,
  max_players integer not null default 3 check (max_players = 3),
  save_version integer not null default 1,
  schema_version integer not null default 1,
  grid_size integer not null default 40,
  unlocked_radius integer not null default 12,
  tile_size integer not null default 4,
  treasury bigint not null default 48500,
  population integer not null default 0,
  jobs integer not null default 0,
  net_income_per_cycle integer not null default 0,
  time_of_day numeric(5,2) not null default 10.50,
  auto_cycle_time boolean not null default false,
  weather text not null default 'sunny' check (weather in ('sunny', 'cloudy', 'rain')),
  river_columns jsonb not null,
  world_snapshot jsonb not null default '{}'::jsonb,
  last_saved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. City Memberships (Enforces maximum 3 players per city)
create table if not exists public.city_members (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities(id) on delete cascade,
  player_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  unique (city_id, player_id)
);

create index if not exists idx_city_members_city on public.city_members(city_id);
create index if not exists idx_city_members_player on public.city_members(player_id);

-- 4. Placed Structures (Roads, Bridges, Farms, Buildings, Services)
create table if not exists public.city_structures (
  id text primary key,
  city_id uuid not null references public.cities(id) on delete cascade,
  kind text not null,
  gx integer not null,
  gz integer not null,
  rotation smallint not null default 0 check (rotation between 0 and 3),
  width smallint not null default 1,
  depth smallint not null default 1,
  build_cost integer not null default 0,
  level smallint not null default 1,
  placed_by uuid references auth.users(id) on delete set null,
  placed_at timestamptz not null default now()
);

create index if not exists idx_city_structures_city on public.city_structures(city_id);

-- 5. Save & Transaction History Logs (Recovery & Audit Trail)
create table if not exists public.city_save_logs (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities(id) on delete cascade,
  player_id uuid references auth.users(id) on delete set null,
  save_version integer not null,
  action_type text not null,
  summary text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_city_save_logs_city_created on public.city_save_logs(city_id, created_at desc);

-- Triggers: Updated timestamp maintenance
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_player_profiles_updated_at on public.player_profiles;
create trigger trg_player_profiles_updated_at
  before update on public.player_profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_cities_updated_at on public.cities;
create trigger trg_cities_updated_at
  before update on public.cities
  for each row execute function public.touch_updated_at();

-- Trigger: Enforce max 3 players per city atomically
create or replace function public.enforce_max_three_city_members()
returns trigger
language plpgsql
as $$
declare
  member_count integer;
begin
  perform 1 from public.cities where id = new.city_id for update;
  select count(*) into member_count
  from public.city_members
  where city_id = new.city_id;

  if member_count >= 3 then
    raise exception 'City is full (maximum 3 players allowed per shared city).';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_max_three_members on public.city_members;
create trigger trg_enforce_max_three_members
  before insert on public.city_members
  for each row execute function public.enforce_max_three_city_members();

-- Helper function for RLS membership checks
create or replace function public.is_city_member(target_city_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.city_members
    where city_id = target_city_id
      and player_id = auth.uid()
  );
$$;

-- Enable Row Level Security (RLS)
alter table public.player_profiles enable row level security;
alter table public.cities enable row level security;
alter table public.city_members enable row level security;
alter table public.city_structures enable row level security;
alter table public.city_save_logs enable row level security;

-- RLS Policies: player_profiles
drop policy if exists "Profiles readable by self or co-members" on public.player_profiles;
create policy "Profiles readable by self or co-members"
  on public.player_profiles for select
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.city_members m1
      join public.city_members m2 on m1.city_id = m2.city_id
      where m1.player_id = auth.uid()
        and m2.player_id = public.player_profiles.id
    )
  );

drop policy if exists "Players insert own profile" on public.player_profiles;
create policy "Players insert own profile"
  on public.player_profiles for insert
  with check (id = auth.uid());

drop policy if exists "Players update own profile" on public.player_profiles;
create policy "Players update own profile"
  on public.player_profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- RLS Policies: cities
drop policy if exists "Cities visible to members" on public.cities;
create policy "Cities visible to members"
  on public.cities for select
  using (public.is_city_member(id) or owner_id = auth.uid());

drop policy if exists "Authenticated users create cities" on public.cities;
create policy "Authenticated users create cities"
  on public.cities for insert
  with check (owner_id = auth.uid());

drop policy if exists "Members update shared city" on public.cities;
create policy "Members update shared city"
  on public.cities for update
  using (public.is_city_member(id))
  with check (public.is_city_member(id));

-- RLS Policies: city_members
drop policy if exists "Members read city roster" on public.city_members;
create policy "Members read city roster"
  on public.city_members for select
  using (public.is_city_member(city_id));

drop policy if exists "Players manage own membership" on public.city_members;
create policy "Players manage own membership"
  on public.city_members for delete
  using (player_id = auth.uid());

-- RLS Policies: city_structures
drop policy if exists "Structures visible to city members" on public.city_structures;
create policy "Structures visible to city members"
  on public.city_structures for select
  using (public.is_city_member(city_id));

drop policy if exists "Members insert structures" on public.city_structures;
create policy "Members insert structures"
  on public.city_structures for insert
  with check (public.is_city_member(city_id));

drop policy if exists "Members update structures" on public.city_structures;
create policy "Members update structures"
  on public.city_structures for update
  using (public.is_city_member(city_id));

drop policy if exists "Members delete structures" on public.city_structures;
create policy "Members delete structures"
  on public.city_structures for delete
  using (public.is_city_member(city_id));

-- RLS Policies: city_save_logs
drop policy if exists "Logs visible to city members" on public.city_save_logs;
create policy "Logs visible to city members"
  on public.city_save_logs for select
  using (public.is_city_member(city_id));

-- Realtime Publications (ignore error if already added)
do $$
begin
  alter publication supabase_realtime add table public.cities;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.city_structures;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.city_members;
exception when duplicate_object then null;
end $$;
