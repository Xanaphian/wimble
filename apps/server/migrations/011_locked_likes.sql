-- Kilitli kartın bulanıklığındaki rastgelelik buradan türer. İstemciye hiç gitmez; bilen biri karıştırmayı geri alabilirdi.
alter table swipes add column veil uuid not null default gen_random_uuid();
