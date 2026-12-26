-- Kişinin fotoğrafı onaylanıp başkalarına görünmeye başladığı an. Onay beklerken gönderdiği beğeniler
-- karşı tarafa bu anda ulaşmış sayılır; yoksa toplu beğeni bildirimi onları atlardı.
alter table users add column seen_from timestamptz;
