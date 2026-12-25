create table users (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  onboarded boolean not null default false,
  name text not null default '',
  birthdate date,
  gender text not null default 'woman' check (gender in ('woman', 'man', 'nonbinary')),
  interested_in text[] not null default '{woman,man,nonbinary}',
  intent text not null default 'open',
  bio text not null default '',
  prompts jsonb not null default '[]',
  interests text[] not null default '{}',
  district text not null default 'kadikoy',
  -- Semt merkezinin koordinatları. Kişinin kendi konumu alınmaz.
  lat double precision not null default 40.9903,
  lng double precision not null default 29.0275,
  min_age int not null default 18,
  max_age int not null default 99,
  max_km int not null default 30
);
create index users_discovery on users (gender, last_active_at desc) where onboarded;

create table login_codes (
  phone text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  sent_at timestamptz not null default now(),
  window_started_at timestamptz not null default now(),
  sent_in_window int not null default 1
);

create table sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sessions_user on sessions (user_id);

create table photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  file text not null,
  position int not null,
  created_at timestamptz not null default now()
);
create index photos_user on photos (user_id, position);

create table rooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users on delete cascade,
  title text not null,
  topic text not null,
  district text not null,
  lat double precision not null,
  lng double precision not null,
  entry text not null check (entry in ('open', 'approval')),
  capacity int not null check (capacity between 2 and 50),
  created_at timestamptz not null default now(),
  closes_at timestamptz not null,
  closed_at timestamptz
);
-- Aynı anda kişi başı bir açık oda.
create unique index rooms_one_open_per_owner on rooms (owner_id) where closed_at is null;
create index rooms_open on rooms (closes_at) where closed_at is null;

create table room_members (
  room_id uuid not null references rooms on delete cascade,
  user_id uuid not null references users on delete cascade,
  status text not null check (status in ('pending', 'approved', 'in', 'left', 'removed', 'denied')),
  -- Onaylı odada bir kez kabul edilen kişi yeniden onay beklemez.
  approved boolean not null default false,
  muted boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
-- Kişi aynı anda tek masada oturur.
create unique index room_members_one_seat on room_members (user_id) where status = 'in';

create table room_messages (
  id bigserial primary key,
  room_id uuid not null references rooms on delete cascade,
  sender_id uuid references users on delete set null,
  sender_name text not null default '',
  body text not null,
  created_at timestamptz not null default now()
);
create index room_messages_room on room_messages (room_id, id desc);

create table swipes (
  from_id uuid not null references users on delete cascade,
  to_id uuid not null references users on delete cascade,
  kind text not null check (kind in ('like', 'pass', 'super')),
  source text not null check (source in ('swipe', 'room')),
  room_id uuid references rooms on delete set null,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index swipes_to on swipes (to_id, kind);
create index swipes_recent on swipes (from_id, created_at desc);

create table matches (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references users on delete cascade,
  b uuid not null references users on delete cascade,
  source text not null check (source in ('swipe', 'room')),
  room_id uuid references rooms on delete set null,
  created_at timestamptz not null default now(),
  unique (a, b),
  check (a < b)
);
create index matches_b on matches (b);

create table messages (
  id bigserial primary key,
  match_id uuid not null references matches on delete cascade,
  sender_id uuid not null references users on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index messages_match on messages (match_id, id desc);

create table blocks (
  blocker_id uuid not null references users on delete cascade,
  blocked_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
create index blocks_blocked on blocks (blocked_id);

-- Hesap silinse de şikâyet kaydı kalır, kişi bağlantısı kopar.
create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references users on delete set null,
  reported_id uuid references users on delete set null,
  room_id uuid references rooms on delete set null,
  reason text not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create function km_between(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable parallel safe as $$
  select 12742 * asin(least(1, sqrt(
    sin(radians(lat2 - lat1) / 2) ^ 2
    + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2)))
$$;

create function is_blocked(x uuid, y uuid) returns boolean language sql stable as $$
  select exists (select 1 from blocks
    where (blocker_id = x and blocked_id = y) or (blocker_id = y and blocked_id = x))
$$;
