-- Kalabalıkta her satırı gezmek gereken sorgular için dizinler.
-- matches_one_open yalnızca süren eşleşmeleri kapsar; biten eşleşmelere de bakan sorgular bütün tabloyu geziyordu.
create index matches_pair on matches (a, b);
create index messages_unread on messages (match_id, sender_id) where read_at is null;

-- Hesap, oda ya da eşleşme silinince veritabanı bu sütunlarda silineni arar.
create index messages_sender on messages (sender_id);
create index matches_farewell on matches (farewell_by) where farewell_by is not null;
create index room_messages_sender on room_messages (sender_id);
create index rooms_owner on rooms (owner_id);
create index rooms_match on rooms (match_id) where match_id is not null;
create index room_members_user on room_members (user_id);
create index swipes_room on swipes (room_id) where room_id is not null;
create index matches_room on matches (room_id) where room_id is not null;
create index tablemates_room on tablemates (room_id);
create index reports_room on reports (room_id) where room_id is not null;
create index reveals_liker on reveals (liker_id);
create index reports_reporter on reports (reporter_id);
create index reports_reported on reports (reported_id);

-- Gelen beğeniler, yeniden eskiye. Beğenenler ve toplu beğeni bildirimi yalnızca bunlara bakar.
create index swipes_received on swipes (to_id, created_at desc) where kind <> 'pass' and source = 'swipe';
