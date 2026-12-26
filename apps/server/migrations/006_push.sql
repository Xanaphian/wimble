-- Telefon bildirimleri ---------------------------------------------------------
-- Adres oturuma bağlıdır: çıkış yapılınca ya da oturum silinince cihaz da silinir.
create table devices (
  session text primary key references sessions (token_hash) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);
-- Expo'nun kabul ettiği bildirimler. Sonucu bir süre sonra sorulur, uygulaması silinen telefon o zaman anlaşılır.
create table push_tickets (
  id text primary key,
  token text not null,
  created_at timestamptz not null default now(),
  check_at timestamptz not null default now() + interval '15 minutes'
);
create index push_tickets_due on push_tickets (check_at);
alter table users
  -- Kişinin kapattığı bildirim türleri.
  add column push_off text[] not null default '{}',
  -- Mesajın metni kilit ekranında görünsün mü. Kendisi açmadıkça görünmez.
  add column push_text boolean not null default false,
  -- Bu ana kadar gelen beğeniler bildirildi.
  add column likes_told_at timestamptz not null default now() - interval '3 hours';
