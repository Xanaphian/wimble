-- Kişi başına özet. Kaydırmalardan birkaç dakikada bir yeniden hesaplanır, silinirse kaybolan bir şey olmaz.
create table user_stats (
  user_id uuid primary key references users on delete cascade,
  -- Son 60 günde kaç kişinin önüne çıktığı.
  seen int not null default 0,
  -- Beklenenden ne kadar çok beğenildiği (logaritma) ve bu tahminin belirsizliği.
  appeal real not null default 0,
  doubt real not null default 0.58,
  -- Baktıklarının ne kadarını beğendiği.
  like_rate real not null default 0.35,
  -- Son 7 günde kaç kişiye baktığı ve yanıtını bekleyen beğeniler.
  weekly int not null default 0,
  waiting int not null default 0,
  -- Kendisine yazana ne sıklıkla yanıt verdiği.
  reply real not null default 0.6,
  -- Birden çok kişinin şikâyeti incelenirken 1'in altına iner.
  care real not null default 1,
  updated_at timestamptz not null default now()
);

-- Kişinin kendi kaydırmalarından çıkan beğeni eğilimi (packages/rank).
create table tastes (
  user_id uuid primary key references users on delete cascade,
  weights real[] not null,
  -- Hesaplandığı andaki kaydırma sayısı; yeni kaydırma gelince tazelenir.
  swipes int not null,
  fitted_at timestamptz not null default now()
);

-- Herkesin ortak modeli, tek satır. Boşken packages/rank içindeki başlangıç ağırlıkları kullanılır.
create table rank_model (
  one boolean primary key default true check (one),
  weights real[],
  -- Her ilgi alanının enderliği.
  rare real[],
  loss real,
  fitted_at timestamptz not null default now()
);

-- Aynı anda aynı masada oturmuş kişiler.
create table tablemates (
  a uuid not null references users on delete cascade,
  b uuid not null references users on delete cascade,
  room_id uuid references rooms on delete set null,
  met_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index tablemates_b on tablemates (b);

-- Günün eşleşmesi: iki kişi o gün birbirini en üstte görür.
create table daily_pairs (
  day date not null,
  a uuid not null references users on delete cascade,
  b uuid not null references users on delete cascade,
  primary key (day, a),
  unique (day, b),
  check (a < b)
);
create index daily_pairs_a on daily_pairs (a);
create index daily_pairs_b on daily_pairs (b);

-- Bir kez eşleşip ayrılanlar. Eşleşme kaydı 30 gün sonra silinse de birbirlerinin karşısına yeniden çıkmasınlar.
create table parted (
  a uuid not null references users on delete cascade,
  b uuid not null references users on delete cascade,
  primary key (a, b)
);
create index parted_b on parted (b);
insert into parted select distinct a, b from matches where ended_at is not null;
create function remember_parted() returns trigger language plpgsql as $$
begin
  insert into parted values (new.a, new.b) on conflict do nothing;
  return null;
end $$;
create trigger matches_parted after update of ended_at on matches
  for each row when (old.ended_at is null and new.ended_at is not null) execute function remember_parted();

-- Şüpheli hesaplar listesinde bir insanın "sorun yok" dediği an.
alter table users add column checked_at timestamptz;

create index users_recent on users (last_active_at desc) where onboarded and closed_at is null;
create index swipes_created on swipes (created_at);
create index messages_created on messages (created_at);
create index photos_fingerprint on photos (fingerprint);

/* Günün eşleşmesi gece yarısı değil, 04.00'te değişir. */
create function wimble_day() returns date language sql stable as $$
  select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date
$$;
