create table if not exists public.riot_oauth_states (
  nonce text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists riot_oauth_states_expiry_idx on public.riot_oauth_states(expires_at);
alter table public.riot_oauth_states enable row level security;

create table if not exists public.riot_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  puuid text not null unique,
  game_name text not null default '',
  tag_line text not null default '',
  platform_id text not null,
  regional_route text not null,
  summoner_id text not null,
  summoner_level bigint not null default 0,
  profile_icon_id integer not null default 0,
  access_token_encrypted text not null,
  refresh_token_encrypted text,
  token_expires_at timestamptz,
  verified_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint riot_accounts_platform_check check (platform_id in ('br1','eun1','euw1','jp1','kr','la1','la2','na1','oc1','tr1','ru','sg2','tw2','vn2')),
  constraint riot_accounts_route_check check (regional_route in ('americas','europe','asia','sea'))
);
alter table public.riot_accounts enable row level security;
