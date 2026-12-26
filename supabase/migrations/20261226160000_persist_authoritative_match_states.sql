create table if not exists public.match_states (
  match_id uuid primary key,
  lobby_id uuid not null unique references public.lobbies(id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  updated_at timestamptz not null default now()
);

create index if not exists match_states_updated_at_idx
  on public.match_states (updated_at desc);

alter table public.match_states enable row level security;
revoke all on table public.match_states from anon, authenticated;
grant all on table public.match_states to service_role;
