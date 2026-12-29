-- Rangmanch on Supabase Free Tier. Run once in the SQL editor (or `supabase db push`).
-- The app also creates these on first use, so this file is safe to run at any time.
-- Row Level Security is on with NO policies: the anon/public key can read nothing.
-- Only the app server (DATABASE_URL) touches these tables.

create table if not exists rm_sessions (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists rm_cache (
  hash text primary key,
  kind text not null,
  value jsonb not null,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists rm_usage (
  day text not null,
  scope text not null,
  stories integer not null default 0,
  credits double precision not null default 0,
  primary key (day, scope)
);
create table if not exists rm_rooms (
  code text primary key,
  data jsonb not null,
  version integer not null default 0,
  expires_at timestamptz not null
);
create table if not exists rm_room_clips (
  id text primary key,
  room_code text not null references rm_rooms(code) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists rm_room_clips_room on rm_room_clips (room_code);
create index if not exists rm_rooms_expiry on rm_rooms (expires_at);

alter table rm_sessions enable row level security;
alter table rm_cache enable row level security;
alter table rm_usage enable row level security;
alter table rm_rooms enable row level security;
alter table rm_room_clips enable row level security;
