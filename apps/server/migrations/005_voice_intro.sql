-- Profildeki kısa sesli tanıtım. İkisi birlikte dolar, birlikte boşalır.
alter table users
  add column intro_file text,
  add column intro_seconds smallint,
  add constraint users_intro check ((intro_file is null) = (intro_seconds is null));
