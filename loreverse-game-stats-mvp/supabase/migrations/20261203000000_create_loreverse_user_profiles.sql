create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text not null default '',
  avatar_url text not null default '',
  bio text not null default '',
  country text not null default '',
  player_type text not null default 'casual',
  favorite_game_ids text[] not null default '{}',
  platforms text[] not null default '{}',
  social_links jsonb not null default '{}'::jsonb,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_profiles_username_format check (username is null or username ~ '^[a-z0-9_]{3,24}$'),
  constraint user_profiles_display_name_length check (char_length(display_name) <= 60),
  constraint user_profiles_bio_length check (char_length(bio) <= 400),
  constraint user_profiles_country_length check (char_length(country) <= 80),
  constraint user_profiles_player_type check (player_type in ('casual','competitive','collector','creator'))
);
alter table public.user_profiles enable row level security;
grant select, insert, update on public.user_profiles to authenticated;
grant select on public.user_profiles to anon;
create policy "Users can read own user profile" on public.user_profiles
 for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert own user profile" on public.user_profiles
 for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update own user profile" on public.user_profiles
 for update to authenticated using ((select auth.uid()) = user_id)
 with check ((select auth.uid()) = user_id);
create policy "Public can view public user profiles" on public.user_profiles
 for select to anon, authenticated using (is_public = true);
create index if not exists user_profiles_public_username_idx on public.user_profiles (username) where is_public = true;
