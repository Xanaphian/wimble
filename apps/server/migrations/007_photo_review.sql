-- Fotoğraf onayı ---------------------------------------------------------------
-- Var olan fotoğraflar görünmeye devam eder ama incelenmedikleri için sıraya girer.
alter table photos
  -- Başkaları yalnızca bunu görür.
  add column shown boolean not null default true,
  add column reviewed_at timestamptz,
  -- Doluysa fotoğraf kaldırılmıştır; sahibi nedenini görür, dosya bir süre sonra silinir.
  add column rejected_for text;
alter table photos alter column shown set default false;
create index photos_waiting on photos (created_at) where reviewed_at is null;

-- Görünen fotoğrafı olmayan kişi Keşfet'e ve Beğenenler'e çıkmaz.
create function has_photo(person uuid) returns boolean language sql stable as $$
  select exists (select 1 from photos where user_id = person and shown)
$$;
