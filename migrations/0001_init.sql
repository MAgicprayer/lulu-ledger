PRAGMA foreign_keys = ON;
CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL);
CREATE TABLE challenges (email TEXT PRIMARY KEY, digest TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL);
CREATE TABLE sessions (digest TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL);
CREATE TABLE books (id TEXT PRIMARY KEY, name TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE members (
  book_id TEXT NOT NULL REFERENCES books(id),
  slot INTEGER NOT NULL CHECK(slot IN (0,1)),
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
  PRIMARY KEY(book_id,slot)
);
CREATE TABLE invites (digest TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(id), email TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE wallets (id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(id), user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 40));
CREATE TABLE entries (
  id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(id),
  kind TEXT NOT NULL CHECK(kind IN ('expense','transfer')),
  title TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents > 0 AND cents <= 100000000),
  date TEXT NOT NULL, category TEXT NOT NULL,
  payer TEXT NOT NULL REFERENCES users(id), wallet_id TEXT NOT NULL REFERENCES wallets(id),
  to_wallet_id TEXT REFERENCES wallets(id),
  split TEXT NOT NULL CHECK(split IN ('equal','payer','partner')),
  note TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL REFERENCES users(id), created TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX entries_book_date ON entries(book_id,date);
CREATE TABLE comments (id TEXT PRIMARY KEY, entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE settlements (
  id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(id),
  payer TEXT NOT NULL REFERENCES users(id), payee TEXT NOT NULL REFERENCES users(id),
  cents INTEGER NOT NULL CHECK(cents > 0 AND cents <= 100000000),
  date TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled')),
  created TEXT NOT NULL, confirmed TEXT
);
CREATE INDEX settlements_book ON settlements(book_id);
CREATE TABLE budgets (
  book_id TEXT NOT NULL REFERENCES books(id),
  period TEXT NOT NULL CHECK(period IN ('week','month','quarter','year')),
  category TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents > 0 AND cents <= 100000000),
  PRIMARY KEY(book_id,period,category)
);
