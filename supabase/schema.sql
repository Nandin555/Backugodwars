-- Run this in the Supabase SQL Editor once.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 18),
  rating integer not null default 0,
  highest_rating integer not null default 0,
  ranked_wins integer not null default 0,
  ranked_losses integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.lobbies (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  invite_code text not null unique,
  is_public boolean not null default false,
  mode text not null default 'duel' check (mode in ('duel','teams')),
  status text not null default 'waiting' check (status in ('waiting','playing','closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.lobby_members (
  lobby_id uuid not null references public.lobbies(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  character text not null default 'backu',
  ready boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (lobby_id, profile_id)
);

create index if not exists lobbies_public_waiting_idx on public.lobbies(is_public, status, created_at desc);
create index if not exists lobby_members_profile_idx on public.lobby_members(profile_id);

alter table public.profiles enable row level security;
alter table public.lobbies enable row level security;
alter table public.lobby_members enable row level security;

-- Clients may read public profile/rank data. All writes go through the server.
create policy "profiles are readable" on public.profiles for select using (true);
create policy "public waiting lobbies are readable" on public.lobbies for select using (is_public and status = 'waiting');
create policy "lobby members readable for public lobbies" on public.lobby_members for select using (
  exists (select 1 from public.lobbies l where l.id = lobby_id and l.is_public and l.status = 'waiting')
);
