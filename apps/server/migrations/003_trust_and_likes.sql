-- Beğenenler ----------------------------------------------------------------
-- Tek sütunda birikme: geçen her 6 saat bir hak. Hak harcanınca saat 6 saat ileri alınır.
alter table users
  add column reveal_from timestamptz not null default now() - interval '6 hours',
  -- Ücretli paket kendiliğinden yenilenmez, bu tarihte biter.
  add column plus_until timestamptz;
-- İstemciye kişinin kimliği yerine bu gider; kilitli beğeninin kimden geldiği adresten anlaşılmaz.
alter table swipes add column ref uuid not null default gen_random_uuid() unique;
create table reveals (
  viewer_id uuid not null references users on delete cascade,
  liker_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (viewer_id, liker_id)
);

-- Kanıt ---------------------------------------------------------------------
-- Biten eşleşme 30 gün daha şikâyet edilebilsin diye hemen silinmez.
alter table matches
  add column ended_at timestamptz,
  add column farewell_by uuid references users on delete cascade,
  add column farewell_at timestamptz;
alter table matches drop constraint matches_a_b_key;
create unique index matches_one_open on matches (a, b) where ended_at is null;
create index matches_ended on matches (ended_at) where ended_at is not null;
alter table reports
  add column evidence jsonb not null default '[]',
  add column outcome text check (outcome in ('dismissed', 'closed'));
create index reports_waiting on reports (created_at) where resolved_at is null;

-- Kapatılan hesap ve itiraz ---------------------------------------------------
alter table users
  add column closed_at timestamptz,
  add column closed_reason text;
create table appeals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  accepted boolean
);
create unique index appeals_one_waiting on appeals (user_id) where decided_at is null;

-- İstenmeyen kodlar -----------------------------------------------------------
alter table login_codes
  add column stop_token text not null default replace(gen_random_uuid()::text, '-', '') unique,
  add column stopped_at timestamptz;

-- İki kişilik masa ------------------------------------------------------------
alter table rooms
  add column match_id uuid references matches on delete cascade,
  -- İkisi de oturunca süre başlar.
  add column started_at timestamptz,
  -- "Devam edelim" diyenler. İkisi de derse süre uzar.
  add column wants uuid[] not null default '{}',
  -- Kim oturabilir: herkes, yalnızca kadınlar, dengeli.
  add column crowd text not null default 'all' check (crowd in ('all', 'women', 'balanced'));
drop index rooms_one_open_per_owner;
create unique index rooms_one_open_per_owner on rooms (owner_id) where closed_at is null and match_id is null;
create unique index rooms_one_open_per_match on rooms (match_id) where closed_at is null;

-- Selfie doğrulama ve "bu benim fotoğrafım" -------------------------------------
alter table users add column verified_at timestamptz;
create table selfies (
  user_id uuid primary key references users on delete cascade,
  file text not null,
  pose text not null,
  created_at timestamptz not null default now(),
  rejected_at timestamptz
);
-- Fotoğrafın parmak izi: aynı görsel yeniden kaydedilse de çok az değişir.
alter table photos add column fingerprint bit(64);
create table photo_claims (
  id uuid primary key default gen_random_uuid(),
  contact text not null,
  detail text not null default '',
  file text not null,
  fingerprint bit(64),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- Görünürlük ------------------------------------------------------------------
-- Kapatılan hesap, engellenmiş gibi her yerden kaybolur.
create or replace function is_blocked(x uuid, y uuid) returns boolean language sql stable as $$
  select exists (select 1 from blocks
    where (blocker_id = x and blocked_id = y) or (blocker_id = y and blocked_id = x))
    or exists (select 1 from users where id in (x, y) and closed_at is not null)
$$;
-- Bir beğeninin sahibi ya tek tek açılır ya da ücretli pakette görünür.
create function sees_liker(viewer uuid, liker uuid) returns boolean language sql stable as $$
  select exists (select 1 from users where id = viewer and plus_until > now())
    or exists (select 1 from reveals where viewer_id = viewer and liker_id = liker)
$$;
