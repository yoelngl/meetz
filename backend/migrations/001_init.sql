-- Enterprise Meeting App — initial schema
-- Run against Supabase Postgres (or any Postgres 14+).

create extension if not exists "pgcrypto";

-- Users
create table if not exists users (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  email         text unique not null,
  password_hash text not null,
  role          text not null default 'member',       -- admin | organizer | member
  department    text,
  avatar_url    text,
  created_at    timestamptz not null default now()
);

-- Rooms
create table if not exists rooms (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  location   text,
  capacity   int,
  equipment  text[],
  is_virtual boolean not null default false,
  created_at timestamptz not null default now()
);

-- Meetings
create table if not exists meetings (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  description  text,
  organizer_id uuid not null references users(id) on delete restrict,
  room_id      uuid references rooms(id) on delete set null,
  start_time   timestamptz not null,
  end_time     timestamptz not null,
  status       text not null default 'scheduled',     -- scheduled | live | completed | cancelled
  created_at   timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists idx_meetings_organizer on meetings(organizer_id);
create index if not exists idx_meetings_room      on meetings(room_id);
create index if not exists idx_meetings_start     on meetings(start_time);

-- Participants
create table if not exists participants (
  id          uuid primary key default gen_random_uuid(),
  meeting_id  uuid not null references meetings(id) on delete cascade,
  user_id     uuid not null references users(id) on delete cascade,
  rsvp_status text not null default 'pending',        -- pending | accepted | declined
  attended    boolean not null default false,
  unique (meeting_id, user_id)
);
create index if not exists idx_participants_meeting on participants(meeting_id);
create index if not exists idx_participants_user    on participants(user_id);

-- Agendas
create table if not exists agendas (
  id               uuid primary key default gen_random_uuid(),
  meeting_id       uuid not null references meetings(id) on delete cascade,
  item             text not null,
  order_index      int not null default 0,
  duration_minutes int
);
create index if not exists idx_agendas_meeting on agendas(meeting_id, order_index);

-- Notes
create table if not exists notes (
  id         uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  content    text,
  created_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index if not exists idx_notes_meeting on notes(meeting_id);

-- Action Items
create table if not exists action_items (
  id          uuid primary key default gen_random_uuid(),
  meeting_id  uuid not null references meetings(id) on delete cascade,
  assignee_id uuid references users(id) on delete set null,
  description text not null,
  due_date    date,
  status      text not null default 'open'            -- open | in_progress | done
);
create index if not exists idx_action_items_meeting  on action_items(meeting_id);
create index if not exists idx_action_items_assignee on action_items(assignee_id);
