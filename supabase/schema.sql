create extension if not exists "uuid-ossp";

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  avatar_url text,
  provider text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.watchlist (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  anime_id text not null,
  title text not null,
  poster text,
  status text not null default 'plan' check (status in ('watching', 'plan', 'completed')),
  user_rating smallint check (user_rating between 1 and 10),
  notes text,
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, anime_id)
);

create table public.history (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  episode_id text not null,
  anime_id text not null,
  anime_title text not null,
  episode_title text,
  poster text,
  progress_seconds integer not null default 0,
  duration_seconds integer,
  watched_at timestamptz not null default now(),
  unique (user_id, episode_id)
);

create table public.subscriptions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  anime_id text not null,
  anime_title text not null,
  subscribed_at timestamptz not null default now(),
  unique (user_id, anime_id)
);

create table public.push_subscriptions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  created_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key default uuid_generate_v4(),
  code text not null unique,
  name text not null default 'Nobar Bareng',
  host_id uuid not null references auth.users(id) on delete cascade,
  episode_id text not null,
  anime_id text not null,
  anime_title text not null,
  episode_title text,
  poster text,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  max_members smallint not null default 20 check (max_members between 2 and 100),
  is_playing boolean not null default false,
  playback_seconds numeric not null default 0,
  playback_rate numeric not null default 1,
  last_synced_at timestamptz not null default now(),
  last_action text not null default 'created' check (last_action in ('created', 'play', 'pause', 'seek', 'change_episode', 'ended')),
  is_active boolean not null default true,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.room_members (
  id uuid primary key default uuid_generate_v4(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'guest' check (role in ('host', 'co_host', 'guest')),
  is_online boolean not null default true,
  is_muted boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at timestamptz,
  unique (room_id, user_id)
);

create table public.room_bans (
  id uuid primary key default uuid_generate_v4(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  banned_by uuid not null references auth.users(id) on delete cascade,
  reason text,
  banned_at timestamptz not null default now(),
  unique (room_id, user_id)
);

create table public.room_messages (
  id uuid primary key default uuid_generate_v4(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reply_to_id uuid references public.room_messages(id) on delete set null,
  content text not null,
  is_pinned boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.room_reactions (
  id uuid primary key default uuid_generate_v4(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null,
  playback_seconds numeric,
  created_at timestamptz not null default now()
);

create table public.room_events (
  id uuid primary key default uuid_generate_v4(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('join', 'leave', 'kick', 'ban', 'play', 'pause', 'seek', 'change_episode', 'promote', 'demote')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.episode_comments (
  id uuid primary key default uuid_generate_v4(),
  episode_id text not null,
  anime_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  parent_id uuid references public.episode_comments(id) on delete cascade,
  content text not null,
  is_edited boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.comment_likes (
  id uuid primary key default uuid_generate_v4(),
  comment_id uuid not null references public.episode_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (comment_id, user_id)
);

create index idx_watchlist_user on public.watchlist(user_id);
create index idx_history_user on public.history(user_id);
create index idx_subscriptions_user on public.subscriptions(user_id);
create index idx_subscriptions_anime on public.subscriptions(anime_id);
create index idx_push_subscriptions_user on public.push_subscriptions(user_id);
create index idx_rooms_code on public.rooms(code);
create index idx_rooms_host on public.rooms(host_id);
create index idx_rooms_visibility_active on public.rooms(visibility, is_active);
create index idx_room_members_room on public.room_members(room_id);
create index idx_room_members_user on public.room_members(user_id);
create index idx_room_bans_room on public.room_bans(room_id);
create index idx_room_messages_room on public.room_messages(room_id, created_at);
create index idx_room_messages_pinned on public.room_messages(room_id) where is_pinned = true;
create index idx_room_reactions_room on public.room_reactions(room_id, created_at);
create index idx_room_events_room on public.room_events(room_id, created_at);
create index idx_episode_comments_episode on public.episode_comments(episode_id, created_at);
create index idx_episode_comments_parent on public.episode_comments(parent_id);
create index idx_episode_comments_user on public.episode_comments(user_id);
create index idx_comment_likes_comment on public.comment_likes(comment_id);
create index idx_comment_likes_user on public.comment_likes(user_id);

alter table public.profiles enable row level security;
alter table public.watchlist enable row level security;
alter table public.history enable row level security;
alter table public.subscriptions enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.room_bans enable row level security;
alter table public.room_messages enable row level security;
alter table public.room_reactions enable row level security;
alter table public.room_events enable row level security;
alter table public.episode_comments enable row level security;
alter table public.comment_likes enable row level security;

create or replace function public.is_room_member(target_room_id uuid, target_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.room_members
    where room_id = target_room_id
      and user_id = target_user_id
      and left_at is null
  );
$$;

create or replace function public.find_room_by_code(target_code text)
returns public.rooms
language sql
security definer
stable
set search_path = public
as $$
  select *
  from public.rooms
  where code = upper(trim(target_code))
    and is_active = true
  limit 1;
$$;

grant execute on function public.find_room_by_code(text) to authenticated;

create policy "profiles_select_all" on public.profiles
  for select using (true);

create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

create policy "watchlist_owner_select" on public.watchlist
  for select using (auth.uid() = user_id);

create policy "watchlist_owner_insert" on public.watchlist
  for insert with check (auth.uid() = user_id);

create policy "watchlist_owner_update" on public.watchlist
  for update using (auth.uid() = user_id);

create policy "watchlist_owner_delete" on public.watchlist
  for delete using (auth.uid() = user_id);

create policy "history_owner_select" on public.history
  for select using (auth.uid() = user_id);

create policy "history_owner_insert" on public.history
  for insert with check (auth.uid() = user_id);

create policy "history_owner_update" on public.history
  for update using (auth.uid() = user_id);

create policy "history_owner_delete" on public.history
  for delete using (auth.uid() = user_id);

create policy "subscriptions_owner_select" on public.subscriptions
  for select using (auth.uid() = user_id);

create policy "subscriptions_owner_insert" on public.subscriptions
  for insert with check (auth.uid() = user_id);

create policy "subscriptions_owner_delete" on public.subscriptions
  for delete using (auth.uid() = user_id);

create policy "push_owner_select" on public.push_subscriptions
  for select using (auth.uid() = user_id);

create policy "push_owner_insert" on public.push_subscriptions
  for insert with check (auth.uid() = user_id);

create policy "push_owner_delete" on public.push_subscriptions
  for delete using (auth.uid() = user_id);

create policy "rooms_visible_select" on public.rooms
  for select
  to authenticated
  using (
    visibility = 'public'
    or auth.uid() = host_id
    or public.is_room_member(id, auth.uid())
  );

create policy "rooms_host_insert" on public.rooms
  for insert with check (auth.uid() = host_id);

create policy "rooms_host_or_cohost_update" on public.rooms
  for update using (
    auth.uid() = host_id
    or exists (
      select 1 from public.room_members m
      where m.room_id = rooms.id and m.user_id = auth.uid() and m.role in ('host', 'co_host') and m.left_at is null
    )
  );

create policy "rooms_host_delete" on public.rooms
  for delete using (auth.uid() = host_id);

create policy "room_members_visible_select" on public.room_members
  for select
  to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.rooms r
      where r.id = room_members.room_id
        and (
          r.visibility = 'public'
          or r.host_id = auth.uid()
          or public.is_room_member(r.id, auth.uid())
        )
    )
  );

create policy "room_members_self_insert" on public.room_members
  for insert with check (
    auth.uid() = user_id
    and not exists (
      select 1 from public.room_bans b
      where b.room_id = room_members.room_id and b.user_id = auth.uid()
    )
  );

create policy "room_members_self_or_host_update" on public.room_members
  for update using (
    auth.uid() = user_id
    or exists (
      select 1 from public.rooms r
      where r.id = room_members.room_id and r.host_id = auth.uid()
    )
  );

create policy "room_members_self_or_host_delete" on public.room_members
  for delete using (
    auth.uid() = user_id
    or exists (
      select 1 from public.rooms r
      where r.id = room_members.room_id and r.host_id = auth.uid()
    )
  );

create policy "room_bans_host_select" on public.room_bans
  for select using (
    exists (
      select 1 from public.rooms r
      where r.id = room_bans.room_id and r.host_id = auth.uid()
    )
  );

create policy "room_bans_host_insert" on public.room_bans
  for insert with check (
    exists (
      select 1 from public.rooms r
      where r.id = room_bans.room_id and r.host_id = auth.uid()
    )
  );

create policy "room_bans_host_delete" on public.room_bans
  for delete using (
    exists (
      select 1 from public.rooms r
      where r.id = room_bans.room_id and r.host_id = auth.uid()
    )
  );

create policy "room_messages_member_select" on public.room_messages
  for select
  to authenticated
  using ( public.is_room_member(room_id, auth.uid()) );

create policy "room_messages_member_insert" on public.room_messages
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.room_members m
      where m.room_id = room_messages.room_id and m.user_id = auth.uid() and m.left_at is null and m.is_muted = false
    )
  );

create policy "room_messages_owner_or_host_update" on public.room_messages
  for update using (
    auth.uid() = user_id
    or exists (
      select 1 from public.rooms r
      where r.id = room_messages.room_id and r.host_id = auth.uid()
    )
  );

create policy "room_reactions_member_select" on public.room_reactions
  for select
  to authenticated
  using ( public.is_room_member(room_id, auth.uid()) );

create policy "room_reactions_member_insert" on public.room_reactions
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.room_members m
      where m.room_id = room_reactions.room_id and m.user_id = auth.uid() and m.left_at is null
    )
  );

create policy "room_events_member_select" on public.room_events
  for select
  to authenticated
  using ( public.is_room_member(room_id, auth.uid()) );

create policy "room_events_member_insert" on public.room_events
  for insert with check (
    exists (
      select 1 from public.room_members m
      where m.room_id = room_events.room_id and m.user_id = auth.uid() and m.left_at is null
    )
  );

create policy "episode_comments_select_all" on public.episode_comments
  for select using (true);

create policy "episode_comments_insert_own" on public.episode_comments
  for insert with check (auth.uid() = user_id);

create policy "episode_comments_update_own" on public.episode_comments
  for update using (auth.uid() = user_id);

create policy "episode_comments_delete_own" on public.episode_comments
  for delete using (auth.uid() = user_id);

create policy "comment_likes_select_all" on public.comment_likes
  for select using (true);

create policy "comment_likes_insert_own" on public.comment_likes
  for insert with check (auth.uid() = user_id);

create policy "comment_likes_delete_own" on public.comment_likes
  for delete using (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, username, display_name, avatar_url, provider)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'user_name', new.raw_user_meta_data->>'preferred_username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'avatar_url',
    new.raw_app_meta_data->>'provider'
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger set_watchlist_updated_at
  before update on public.watchlist
  for each row execute function public.touch_updated_at();

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

create trigger set_episode_comments_updated_at
  before update on public.episode_comments
  for each row execute function public.touch_updated_at();

create or replace function public.handle_new_room()
returns trigger as $$
begin
  insert into public.room_members (room_id, user_id, role)
  values (new.id, new.host_id, 'host');
  return new;
end;
$$ language plpgsql security definer;

create trigger on_room_created
  after insert on public.rooms
  for each row execute function public.handle_new_room();

alter publication supabase_realtime add table public.rooms;
alter publication supabase_realtime add table public.room_members;
alter publication supabase_realtime add table public.room_messages;
alter publication supabase_realtime add table public.room_reactions;
alter publication supabase_realtime add table public.room_events;
alter publication supabase_realtime add table public.episode_comments;
alter publication supabase_realtime add table public.comment_likes;

update public.room_members m
set role = 'host'
from public.rooms r
where m.room_id = r.id
  and m.user_id = r.host_id
  and m.role <> 'host';
