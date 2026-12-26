-- "Deniz masaya oturdu" gibi satırlar bir ad taşır. Kimin hakkında oldukları bilinsin ki hesap silinince onlar da silinsin.
alter table room_messages add column about_id uuid references users on delete cascade;
create index room_messages_about on room_messages (about_id) where about_id is not null;
