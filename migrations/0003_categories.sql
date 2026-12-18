-- Additive migration: existing expenses and budgets keep their category names.
CREATE TABLE categories (
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  owner_key TEXT NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE CHECK(length(name) BETWEEN 1 AND 20),
  emoji TEXT NOT NULL,
  created TEXT NOT NULL,
  PRIMARY KEY(book_id,owner_key,name)
);

-- Rename the old built-in category without changing amounts or ownership.
UPDATE entries SET category='饮品' WHERE category='奶茶';
UPDATE budgets SET category='饮品' WHERE category='奶茶';
