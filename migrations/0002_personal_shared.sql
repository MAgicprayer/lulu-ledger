-- Existing entries remain shared: do not silently reinterpret historical data.
ALTER TABLE entries ADD COLUMN scope TEXT NOT NULL DEFAULT 'shared' CHECK(scope IN ('personal','shared'));
CREATE INDEX entries_visibility ON entries(book_id,scope,created_by,date);

ALTER TABLE budgets RENAME TO budgets_v1;
CREATE TABLE budgets (
  book_id TEXT NOT NULL REFERENCES books(id),
  owner_key TEXT NOT NULL DEFAULT 'shared',
  period TEXT NOT NULL CHECK(period IN ('week','month','quarter','year')),
  category TEXT NOT NULL,
  cents INTEGER NOT NULL CHECK(cents > 0 AND cents <= 100000000),
  PRIMARY KEY(book_id,owner_key,period,category)
);
INSERT INTO budgets(book_id,owner_key,period,category,cents)
  SELECT book_id,'shared',period,category,cents FROM budgets_v1;
DROP TABLE budgets_v1;
