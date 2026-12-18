import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
test('增量迁移保留旧账单、附件、评论、预算和金额；旧记录明确保留共同属性',()=>{
 const db=new DatabaseSync(':memory:');try{
  db.exec(readFileSync(new URL('../migrations/0001_init.sql',import.meta.url),'utf8'));
  db.exec(`INSERT INTO users VALUES('a','a@test.invalid','A');INSERT INTO books VALUES('b','旧账本','2026-12-12');INSERT INTO wallets VALUES('w','b','a','现金');
   INSERT INTO entries(id,book_id,kind,title,cents,date,category,payer,wallet_id,split,note,image,created_by,created) VALUES('e','b','expense','旧消费',10001,'2026-12-12','吃饭','a','w','payer','保留备注','image-data','a','2026-12-12');
   INSERT INTO comments VALUES('c','e','a','保留评论','2026-12-12');INSERT INTO budgets VALUES('b','month','全部',150000);`);
  db.exec(readFileSync(new URL('../migrations/0002_personal_shared.sql',import.meta.url),'utf8'));
  db.exec("INSERT INTO entries(id,book_id,scope,kind,title,cents,date,category,payer,wallet_id,split,note,image,created_by,created) VALUES('drink','b','personal','expense','旧奶茶',650,'2026-12-12','奶茶','a','w','payer','','','a','2026-12-12');INSERT INTO budgets(book_id,owner_key,period,category,cents) VALUES('b','a','month','奶茶',5000)");
  db.exec(readFileSync(new URL('../migrations/0003_categories.sql',import.meta.url),'utf8'));
  assert.equal(db.prepare("SELECT category FROM entries WHERE id='drink'").get().category,'饮品');
  assert.equal(db.prepare("SELECT cents FROM budgets WHERE owner_key='a' AND category='饮品'").get().cents,5000);
  assert.equal(db.prepare('SELECT count(*) AS n FROM categories').get().n,0);
  db.exec(readFileSync(new URL('../migrations/0004_category_archive_usage.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../migrations/0005_wallet_archive.sql',import.meta.url),'utf8'));
  assert.equal(db.prepare("SELECT archived FROM wallets WHERE id='w'").get().archived,0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM category_usage').get().n,2);
  assert.equal(db.prepare("SELECT user_id FROM category_usage WHERE name='饮品'").get().user_id,'a');
  const e=db.prepare('SELECT * FROM entries').get();assert.equal(e.scope,'shared');assert.equal(e.cents,10001);assert.equal(e.image,'image-data');assert.equal(e.note,'保留备注');
  assert.equal(db.prepare('SELECT body FROM comments').get().body,'保留评论');
  const b=db.prepare("SELECT * FROM budgets WHERE owner_key='shared'").get();assert.equal(b.owner_key,'shared');assert.equal(b.cents,150000);
 }finally{db.close();}
});
