-- Dream City: Safely add missing avatar_icon column to public.player_profiles
-- Idempotent & non-destructive: preserves all existing player profiles, columns, and tables.
-- Execute this script in your Supabase SQL Editor.

alter table public.player_profiles
  add column if not exists avatar_icon text not null default 'city';

-- Backfill any pre-existing null or non-matching rows safely before applying check constraint
update public.player_profiles
set avatar_icon = 'city'
where avatar_icon is null
   or avatar_icon not in ('city', 'crown', 'trees', 'tractor', 'building', 'compass');

-- Guard check constraint creation so repeated runs never fail or duplicate
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.player_profiles'::regclass
      and conname = 'player_profiles_avatar_icon_check'
  ) then
    alter table public.player_profiles
      add constraint player_profiles_avatar_icon_check
      check (avatar_icon in ('city', 'crown', 'trees', 'tractor', 'building', 'compass'));
  end if;
end $$;

-- Reload PostgREST schema cache so the Supabase API sees avatar_icon immediately
notify pgrst, 'reload schema';
