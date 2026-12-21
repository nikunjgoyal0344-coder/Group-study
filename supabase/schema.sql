-- =====================================================================
-- StudyForge — Hardened PostgreSQL Schema + Deny-by-Default RLS
-- Run inside Supabase SQL Editor (https://supabase.com)
-- =====================================================================

create extension if not exists "pgcrypto";

-- 1. Profiles (never exposes raw email to other room members)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 50),
  avatar_color text not null default '#38BDF8' check (avatar_color ~ '^#[0-9a-fA-F]{6}$'),
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Study Rooms
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 64),
  description text not null default '' check (char_length(description) <= 240),
  invite_code_hash text not null unique,
  invite_expires_at timestamptz not null,
  enabled_modules text[] not null default array['youtube','chat','goals','compare','leetcode','pomodoro','whiteboard','ai','streaks'],
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

-- 3. Room Membership & RBAC
create table if not exists public.room_members (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- Helper functions (SECURITY DEFINER with locked search_path)
create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.room_members
    where room_id = p_room_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_room_admin(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.room_members
    where room_id = p_room_id and user_id = auth.uid() and role in ('owner', 'admin')
  );
$$;

-- 4. Group Chat Messages & Automated Milestone Events
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'chat' check (kind in ('chat', 'milestone', 'system')),
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists messages_room_created_idx on public.messages (room_id, created_at desc);

-- 5. Shared Goals & Per-Member Progress
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  target_count int not null check (target_count between 1 and 500),
  unit text not null check (unit in ('videos', 'problems', 'hours', 'chapters')),
  due_date date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.goal_progress (
  goal_id uuid not null references public.goals (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  current_count int not null default 0 check (current_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (goal_id, user_id)
);

-- 6. YouTube Playlists & Personal Video Checklists
create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  youtube_playlist_id text not null check (youtube_playlist_id ~ '^[A-Za-z0-9_-]{10,64}$'),
  title text not null check (char_length(title) between 1 and 200),
  channel_title text not null default '',
  added_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (room_id, youtube_playlist_id)
);

create table if not exists public.playlist_items (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.playlists (id) on delete cascade,
  youtube_video_id text not null check (youtube_video_id ~ '^[A-Za-z0-9_-]{8,20}$'),
  position int not null check (position >= 0),
  title text not null check (char_length(title) between 1 and 240),
  duration_sec int not null default 0 check (duration_sec >= 0),
  thumbnail_url text not null default '',
  unique (playlist_id, youtube_video_id)
);
create unique index if not exists playlist_items_unique_vid_idx on public.playlist_items (playlist_id, youtube_video_id);
create index if not exists playlist_items_order_idx on public.playlist_items (playlist_id, position);

create table if not exists public.video_progress (
  playlist_item_id uuid not null references public.playlist_items (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  completed boolean not null default false,
  completed_at timestamptz,
  primary key (playlist_item_id, user_id)
);

-- 7. External Coding Profiles & Cached Snapshots (LeetCode / Codeforces)
create table if not exists public.external_profiles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('leetcode', 'codeforces')),
  handle text not null check (handle ~ '^[A-Za-z0-9_.-]{1,39}$'),
  updated_at timestamptz not null default now(),
  primary key (user_id, platform)
);

create table if not exists public.coding_stats_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('leetcode', 'codeforces')),
  total_solved int not null default 0 check (total_solved >= 0),
  easy_solved int not null default 0 check (easy_solved >= 0),
  medium_solved int not null default 0 check (medium_solved >= 0),
  hard_solved int not null default 0 check (hard_solved >= 0),
  rating int not null default 0,
  streak_days int not null default 0,
  fetched_at timestamptz not null default now()
);

-- 8. Server-Authoritative Focus Sessions (Pomodoro)
create table if not exists public.focus_sessions (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  host_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null default 'focus' check (mode in ('focus', 'short_break', 'long_break')),
  duration_sec int not null default 1500 check (duration_sec between 60 and 7200),
  started_at timestamptz,
  status text not null default 'idle' check (status in ('idle', 'running', 'paused')),
  remaining_sec int not null default 1500 check (remaining_sec >= 0),
  updated_at timestamptz not null default now()
);

-- 9. Collaborative Whiteboard Snapshots (JSON-capped)
create table if not exists public.whiteboards (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  title text not null default 'Shared Scratchpad' check (char_length(title) <= 100),
  scene_json jsonb not null default '{"strokes":[]}'::jsonb check (pg_column_size(scene_json) <= 524288),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- 10. AI Study Buddy Daily Quotas
create table if not exists public.ai_usage_logs (
  user_id uuid not null references public.profiles (id) on delete cascade,
  usage_date date not null default current_date,
  request_count int not null default 0 check (request_count >= 0),
  primary key (user_id, usage_date)
);

-- 11. Streaks & Badges
create table if not exists public.streaks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  current_streak int not null default 0 check (current_streak >= 0),
  longest_streak int not null default 0 check (longest_streak >= 0),
  last_active_date date,
  primary key (user_id, room_id)
);

create table if not exists public.badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  badge_key text not null check (char_length(badge_key) between 2 and 48),
  awarded_at timestamptz not null default now(),
  unique (user_id, room_id, badge_key)
);

-- 12. Append-Only Security Audit Log
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.rooms (id) on delete set null,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (char_length(action) between 2 and 64),
  details text not null default '' check (char_length(details) <= 500),
  created_at timestamptz not null default now()
);

-- =====================================================================
-- Enable Row Level Security (Deny by Default) on ALL Tables
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.messages enable row level security;
alter table public.goals enable row level security;
alter table public.goal_progress enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_items enable row level security;
alter table public.video_progress enable row level security;
alter table public.external_profiles enable row level security;
alter table public.coding_stats_snapshots enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.whiteboards enable row level security;
alter table public.ai_usage_logs enable row level security;
alter table public.streaks enable row level security;
alter table public.badges enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: read self or fellow room members; update only self
drop policy if exists "profiles_select_self_or_peer" on public.profiles;
create policy "profiles_select_self_or_peer" on public.profiles
  for select using (
    id = auth.uid()
    or exists (
      select 1 from public.room_members rm1
      join public.room_members rm2 on rm1.room_id = rm2.room_id
      where rm1.user_id = auth.uid() and rm2.user_id = profiles.id
    )
  );
drop policy if exists "profiles_upsert_self" on public.profiles;
create policy "profiles_upsert_self" on public.profiles
  for insert with check (id = auth.uid());
drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- Rooms: only members can view; only admins/owners can update/delete
drop policy if exists "rooms_select_member" on public.rooms;
create policy "rooms_select_member" on public.rooms
  for select using (public.is_room_member(id));
drop policy if exists "rooms_insert_authenticated" on public.rooms;
create policy "rooms_insert_authenticated" on public.rooms
  for insert with check (created_by = auth.uid());
drop policy if exists "rooms_update_admin" on public.rooms;
create policy "rooms_update_admin" on public.rooms
  for update using (public.is_room_admin(id)) with check (public.is_room_admin(id));
drop policy if exists "rooms_delete_owner" on public.rooms;
create policy "rooms_delete_owner" on public.rooms
  for delete using (
    exists (
      select 1 from public.room_members
      where room_id = rooms.id and user_id = auth.uid() and role = 'owner'
    )
  );

-- Room members
drop policy if exists "members_select_same_room" on public.room_members;
create policy "members_select_same_room" on public.room_members
  for select using (public.is_room_member(room_id));
drop policy if exists "members_delete_self_or_admin" on public.room_members;
create policy "members_delete_self_or_admin" on public.room_members
  for delete using (user_id = auth.uid() or public.is_room_admin(room_id));

-- Messages: room members read/post as themselves only
drop policy if exists "messages_select_member" on public.messages;
create policy "messages_select_member" on public.messages
  for select using (public.is_room_member(room_id));
drop policy if exists "messages_insert_member" on public.messages;
create policy "messages_insert_member" on public.messages
  for insert with check (
    public.is_room_member(room_id)
    and user_id = auth.uid()
    and kind in ('chat', 'milestone')
  );

-- Goals & progress (strictly scoped to rooms the caller belongs to)
drop policy if exists "goals_select_member" on public.goals;
create policy "goals_select_member" on public.goals
  for select using (public.is_room_member(room_id));
drop policy if exists "goals_insert_member" on public.goals;
create policy "goals_insert_member" on public.goals
  for insert with check (public.is_room_member(room_id) and created_by = auth.uid());
drop policy if exists "goals_delete_creator_or_admin" on public.goals;
create policy "goals_delete_creator_or_admin" on public.goals
  for delete using (created_by = auth.uid() or public.is_room_admin(room_id));
drop policy if exists "goal_progress_select_member" on public.goal_progress;
create policy "goal_progress_select_member" on public.goal_progress
  for select using (
    exists (select 1 from public.goals g where g.id = goal_id and public.is_room_member(g.room_id))
  );
drop policy if exists "goal_progress_upsert_self" on public.goal_progress;
create policy "goal_progress_upsert_self" on public.goal_progress
  for all using (
    user_id = auth.uid()
    and exists (select 1 from public.goals g where g.id = goal_id and public.is_room_member(g.room_id))
  )
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.goals g where g.id = goal_id and public.is_room_member(g.room_id))
  );

-- Playlists & video checklists (strictly scoped to rooms the caller belongs to)
drop policy if exists "playlists_select_member" on public.playlists;
create policy "playlists_select_member" on public.playlists
  for select using (public.is_room_member(room_id));
drop policy if exists "playlists_insert_member" on public.playlists;
create policy "playlists_insert_member" on public.playlists
  for insert with check (public.is_room_member(room_id) and added_by = auth.uid());
drop policy if exists "playlists_delete_creator_or_admin" on public.playlists;
create policy "playlists_delete_creator_or_admin" on public.playlists
  for delete using (added_by = auth.uid() or public.is_room_admin(room_id));
drop policy if exists "playlist_items_select_member" on public.playlist_items;
create policy "playlist_items_select_member" on public.playlist_items
  for select using (
    exists (select 1 from public.playlists p where p.id = playlist_id and public.is_room_member(p.room_id))
  );
drop policy if exists "video_progress_select_member" on public.video_progress;
create policy "video_progress_select_member" on public.video_progress
  for select using (
    exists (
      select 1 from public.playlist_items pi
      join public.playlists p on p.id = pi.playlist_id
      where pi.id = playlist_item_id and public.is_room_member(p.room_id)
    )
  );
drop policy if exists "video_progress_write_self" on public.video_progress;
create policy "video_progress_write_self" on public.video_progress
  for all using (
    user_id = auth.uid()
    and exists (
      select 1 from public.playlist_items pi
      join public.playlists p on p.id = pi.playlist_id
      where pi.id = playlist_item_id and public.is_room_member(p.room_id)
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.playlist_items pi
      join public.playlists p on p.id = pi.playlist_id
      where pi.id = playlist_item_id and public.is_room_member(p.room_id)
    )
  );

-- External profiles & coding stats
drop policy if exists "ext_profiles_select_peer" on public.external_profiles;
create policy "ext_profiles_select_peer" on public.external_profiles
  for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.room_members rm1
      join public.room_members rm2 on rm1.room_id = rm2.room_id
      where rm1.user_id = auth.uid() and rm2.user_id = external_profiles.user_id
    )
  );
drop policy if exists "ext_profiles_write_self" on public.external_profiles;
create policy "ext_profiles_write_self" on public.external_profiles
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "coding_stats_select_peer" on public.coding_stats_snapshots;
create policy "coding_stats_select_peer" on public.coding_stats_snapshots
  for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.room_members rm1
      join public.room_members rm2 on rm1.room_id = rm2.room_id
      where rm1.user_id = auth.uid() and rm2.user_id = coding_stats_snapshots.user_id
    )
  );

-- Focus sessions & whiteboards
drop policy if exists "focus_select_member" on public.focus_sessions;
create policy "focus_select_member" on public.focus_sessions
  for select using (public.is_room_member(room_id));
drop policy if exists "focus_write_member" on public.focus_sessions;
create policy "focus_write_member" on public.focus_sessions
  for all using (public.is_room_member(room_id)) with check (public.is_room_member(room_id));

drop policy if exists "whiteboards_select_member" on public.whiteboards;
create policy "whiteboards_select_member" on public.whiteboards
  for select using (public.is_room_member(room_id));
drop policy if exists "whiteboards_write_member" on public.whiteboards;
create policy "whiteboards_write_member" on public.whiteboards
  for all using (public.is_room_member(room_id)) with check (public.is_room_member(room_id));

-- AI usage logs: user sees own quota only; server writes via service role
drop policy if exists "ai_usage_select_self" on public.ai_usage_logs;
create policy "ai_usage_select_self" on public.ai_usage_logs
  for select using (user_id = auth.uid());

-- Streaks & badges: readable inside room
drop policy if exists "streaks_select_member" on public.streaks;
create policy "streaks_select_member" on public.streaks
  for select using (public.is_room_member(room_id));
drop policy if exists "badges_select_member" on public.badges;
create policy "badges_select_member" on public.badges
  for select using (public.is_room_member(room_id));

-- Audit logs: append-only (admins can view; nobody can update or delete)
drop policy if exists "audit_select_admin" on public.audit_logs;
create policy "audit_select_admin" on public.audit_logs
  for select using (room_id is not null and public.is_room_admin(room_id));
drop policy if exists "audit_insert_self" on public.audit_logs;
create policy "audit_insert_self" on public.audit_logs
  for insert with check (
    actor_id = auth.uid()
    and (room_id is null or public.is_room_member(room_id))
  );

-- =====================================================================
-- Explicit Least-Privilege Grants (for "Grant API access" left unchecked)
-- Zero privileges granted to anon; authenticated gets only what RLS allows.
-- =====================================================================
revoke all on all tables in schema public from anon;
revoke execute on function public.is_room_member(uuid), public.is_room_admin(uuid) from public, anon;

grant usage on schema public to authenticated;
grant execute on function public.is_room_member(uuid), public.is_room_admin(uuid) to authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.rooms to authenticated;
grant select, delete on public.room_members to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert, delete on public.goals to authenticated;
grant select, insert, update, delete on public.goal_progress to authenticated;
grant select, insert, delete on public.playlists to authenticated;
grant select on public.playlist_items to authenticated;
grant select, insert, update, delete on public.video_progress to authenticated;
grant select, insert, update, delete on public.external_profiles to authenticated;
grant select on public.coding_stats_snapshots to authenticated;
grant select, insert, update, delete on public.focus_sessions to authenticated;
grant select, insert, update, delete on public.whiteboards to authenticated;
grant select on public.ai_usage_logs to authenticated;
grant select on public.streaks to authenticated;
grant select on public.badges to authenticated;
grant select, insert on public.audit_logs to authenticated;

-- Auto-create profile row on Supabase Auth sign-up (never copies email into public schema)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_name text;
  safe_name text;
begin
  raw_name := coalesce(
    new.raw_user_meta_data ->> 'display_name',
    new.raw_user_meta_data ->> 'full_name',
    split_part(coalesce(new.email, 'student'), '@', 1)
  );
  safe_name := left(regexp_replace(trim(raw_name), '[^a-zA-Z0-9 _.-]', '', 'g'), 50);
  if char_length(safe_name) < 2 then
    safe_name := 'Student';
  end if;
  insert into public.profiles (id, display_name)
  values (new.id, safe_name)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Idempotently enable Supabase Realtime for live chat, focus timer, checklists, and whiteboard
do $$
declare
  t text;
begin
  foreach t in array array['messages', 'focus_sessions', 'video_progress', 'goal_progress', 'whiteboards'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
    end;
  end loop;
end $$;
