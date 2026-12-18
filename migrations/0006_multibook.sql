-- A user may belong to several independent two-person books.
-- Existing book IDs, membership slots and accounting rows remain unchanged.
ALTER TABLE books ADD COLUMN currency TEXT NOT NULL DEFAULT 'SGD' CHECK(length(currency)=3);
CREATE TABLE members_multibook (
  book_id TEXT NOT NULL REFERENCES books(id),
  slot INTEGER NOT NULL CHECK(slot IN (0,1)),
  user_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY(book_id,slot),
  UNIQUE(book_id,user_id)
);
INSERT INTO members_multibook(book_id,slot,user_id) SELECT book_id,slot,user_id FROM members;
DROP TABLE members;
ALTER TABLE members_multibook RENAME TO members;
CREATE INDEX members_user ON members(user_id,book_id);
