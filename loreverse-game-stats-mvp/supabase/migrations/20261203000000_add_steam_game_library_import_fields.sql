alter table public.game_library
  add column if not exists steam_app_id bigint,
  add column if not exists playtime_minutes integer not null default 0,
  add column if not exists playtime_2weeks_minutes integer not null default 0,
  add column if not exists image_url text not null default '',
  add column if not exists source_type text not null default 'manual';

alter table public.game_library
  add constraint game_library_playtime_minutes_check check (playtime_minutes >= 0),
  add constraint game_library_playtime_2weeks_minutes_check check (playtime_2weeks_minutes >= 0),
  add constraint game_library_source_type_check check (source_type in ('manual','steam'));

create unique index if not exists game_library_user_steam_app_unique
  on public.game_library (user_id, steam_app_id);
