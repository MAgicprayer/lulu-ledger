// A real SQLite-backed D1 adapter for dependency-free API tests and local preview.
// Wrangler remains the supported Cloudflare runtime for deployment validation.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function createDB(path=':memory:') {
  const db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON');
  if(!db.prepare("SELECT name FROM sqlite_master WHERE name='users'").get())db.exec(readFileSync(new URL('../migrations/0001_init.sql',import.meta.url),'utf8'));
  if(!db.prepare('PRAGMA table_info(entries)').all().some(c=>c.name==='scope'))db.exec(readFileSync(new URL('../migrations/0002_personal_shared.sql',import.meta.url),'utf8'));
  if(!db.prepare("SELECT name FROM sqlite_master WHERE name='categories'").get())db.exec(readFileSync(new URL('../migrations/0003_categories.sql',import.meta.url),'utf8'));
  if(!db.prepare('PRAGMA table_info(categories)').all().some(c=>c.name==='archived'))db.exec(readFileSync(new URL('../migrations/0004_category_archive_usage.sql',import.meta.url),'utf8'));
  if(!db.prepare('PRAGMA table_info(wallets)').all().some(c=>c.name==='archived'))db.exec(readFileSync(new URL('../migrations/0005_wallet_archive.sql',import.meta.url),'utf8'));
  if(!db.prepare('PRAGMA table_info(books)').all().some(c=>c.name==='currency'))db.exec(readFileSync(new URL('../migrations/0006_multibook.sql',import.meta.url),'utf8'));
  if(!db.prepare('PRAGMA table_info(entries)').all().some(c=>c.name==='original_currency'))db.exec(readFileSync(new URL('../migrations/0007_entry_currency.sql',import.meta.url),'utf8'));
  function prepare(query){let args=[];return {bind(...a){args=a;return this;},async first(){return db.prepare(query).get(...args)||null;},async all(){return {results:db.prepare(query).all(...args)};},async run(){const result=db.prepare(query).run(...args);return {success:true,meta:{changes:Number(result.changes)}};}};}
  return {prepare,async batch(statements){db.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}},close(){db.close();},raw:db};
}
