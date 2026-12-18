-- NULL means inherit availability (e.g. a personal emoji override of a shared category).
ALTER TABLE categories ADD COLUMN archived INTEGER CHECK(archived IS NULL OR archived IN (0,1));
CREATE TABLE category_usage (
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL COLLATE NOCASE,
  last_used INTEGER NOT NULL,
  PRIMARY KEY(book_id,user_id,name)
);
INSERT INTO category_usage(book_id,user_id,name,last_used)
SELECT book_id,created_by,category,COALESCE(CAST((julianday(MAX(created))-2440587.5)*86400000 AS INTEGER),0)
FROM entries WHERE kind='expense' GROUP BY book_id,created_by,category;
