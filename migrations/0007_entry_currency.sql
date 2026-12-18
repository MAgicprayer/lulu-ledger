-- Keep every existing integer amount in its existing book currency.
-- NULL original fields are interpreted as the entry's book currency and cents.
ALTER TABLE entries ADD COLUMN original_currency TEXT CHECK(original_currency IS NULL OR length(original_currency)=3);
ALTER TABLE entries ADD COLUMN original_cents INTEGER CHECK(original_cents IS NULL OR (original_cents>0 AND original_cents<=100000000));
ALTER TABLE entries ADD COLUMN exchange_rate TEXT;
ALTER TABLE entries ADD COLUMN rate_date TEXT;
ALTER TABLE entries ADD COLUMN rate_source TEXT CHECK(rate_source IS NULL OR rate_source IN ('manual','reference'));
