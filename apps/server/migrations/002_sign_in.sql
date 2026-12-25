-- Apple ya da Google ile girenlerin telefonu olmayabilir.
alter table users alter column phone drop not null;

create table identities (
  provider text not null check (provider in ('apple', 'google')),
  subject text not null,
  user_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (provider, subject)
);
create index identities_user on identities (user_id);

create table passkeys (
  id text primary key,
  user_id uuid not null references users on delete cascade,
  public_key bytea not null,
  counter bigint not null,
  transports text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index passkeys_user on passkeys (user_id);

create table passkey_challenges (
  challenge text primary key,
  -- Kurulumda dolu, girişte boş.
  user_id uuid references users on delete cascade,
  expires_at timestamptz not null
);
