import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import worker from '../src/worker.js';
import {createDB} from './d1-adapter.js';
import {parseAmount} from '../static/currency.js';
import {balance,personalShare,report} from '../static/domain.js';

const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
function environment(DB=createDB()){
 return {DB,AUTH_MODE:'email',AUTH_SECRET:'mixed-currency-test-secret-at-least-32-characters',LOCAL_DEV:'true',APP_ORIGIN:'http://localhost:8787',ALLOWED_EMAILS:'alice@test.invalid,bob@test.invalid'};
}
function client(env){let cookie='';return async(path,method='GET',body,book)=>{
 const url=new URL('/api/'+path,env.APP_ORIGIN);if(book!==undefined)url.searchParams.set('book',book);
 const response=await worker.fetch(new Request(url,{method,headers:{Origin:env.APP_ORIGIN,Cookie:cookie,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);
 if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];
 return {status:response.status,data:(response.headers.get('content-type')||'').startsWith('application/json')?await response.json():null};
};}
async function login(c,email){const code=(await c('auth/code','POST',{email})).data.devCode;assert.equal((await c('auth/verify','POST',{email,code})).status,200);}
async function setup(){
 const env=environment(),a=client(env),b=client(env);await login(a,'alice@test.invalid');await login(b,'bob@test.invalid');
 const book=(await a('book','POST',{name:'两个人的旅行',currency:'SGD'})).data.bookId,bob=(await b('state')).data.user;
 const invitation=await a('invite','POST',{email:bob.email},book);assert.equal((await b('join','POST',{token:new URL(invitation.data.url).hash.slice(8)})).status,200);
 return {env,a,b,bob,book};
}
async function state(c,book){const response=await c('state','GET',undefined,book);assert.equal(response.status,200);return response.data;}
function expense(s,extra={}){
 return {book_currency:s.book.currency,currency:'JPY',kind:'expense',scope:'shared',title:'日本旅行餐费',amount:'1500',converted_amount:'13.20',date:'2026-12-18',category:'吃饭',payer:s.user.id,wallet_id:s.wallets.find(w=>w.user_id===s.user.id&&!w.archived).id,split:'equal',rate_source:'manual',...extra};
}

test('同一账本混合原币，记录保留汇率快照，报表与分账只加换算后的金额',async()=>{
 const {env,a,b,bob,book}=await setup();try{
  const initial=await state(a,book);
  assert.equal((await a('entries','POST',expense(initial,{rate_source:'reference',rate_date:'2026-12-17',exchange_rate:'999'}),book)).status,200);
  let s=await state(a,book),entry=s.entries[0];
  assert.equal(entry.cents,parseAmount('13.20','SGD'));assert.equal(entry.original_currency,'JPY');assert.equal(entry.original_cents,parseAmount('1500','JPY'));
  assert.equal(Number(entry.exchange_rate),0.0088);assert.equal(entry.rate_source,'reference');assert.equal(entry.rate_date,'2026-12-17');
  assert.equal(report(s.entries,'month','2026-12-18').total,1320);assert.equal(balance(s.entries,[],s.user.id),660);
  assert.equal(personalShare(entry,s.user.id)+personalShare(entry,bob.id),1320);
  assert.equal((await a('entries','POST',expense(initial,{title:'新元饮品',currency:'SGD',amount:'2.80',converted_amount:undefined,category:'饮品'}),book)).status,200);
  s=await state(a,book);entry=s.entries.find(e=>e.original_currency==='SGD');assert.equal(entry.cents,280);assert.equal(entry.original_cents,280);assert.equal(entry.exchange_rate,null);assert.equal(entry.rate_source,null);assert.equal(entry.rate_date,null);
  assert.equal(s.entries.length,2);assert.equal(report(s.entries,'month','2026-12-18').total,1600);assert.equal(balance(s.entries,[],s.user.id),800);
  assert.equal((await a('budgets','PUT',{book_currency:'SGD',scope:'shared',period:'month',category:'全部',amount:'100'},book)).status,200);
  assert.equal((await b('settlements','POST',{book_currency:'SGD',amount:'8',date:'2026-12-18'},book)).status,200);
  s=await state(a,book);assert.equal(s.budgets[0].cents,10000);assert.equal(s.settlements[0].cents,800);
  assert.equal((await a('settlements/'+s.settlements[0].id,'PUT',{action:'confirm'},book)).status,200);
  s=await state(a,book);assert.equal(balance(s.entries,s.settlements,s.user.id),0);assert.equal(report(s.entries,'month','2026-12-18').total,1600);
  const reread=await state(a,book);assert.deepEqual(reread.entries,s.entries,'saved reference snapshots do not change on a later read');
 }finally{env.DB.close();}
});

test('编辑外币账单更新原币和换算快照，改回本位币时清除旧汇率',async()=>{
 const {env,a,book}=await setup();try{
  const initial=await state(a,book);assert.equal((await a('entries','POST',expense(initial,{rate_source:'reference',rate_date:'2026-12-17'}),book)).status,200);
  let s=await state(a,book),entry=s.entries[0],entryId=entry.id;
  assert.equal((await a('entries/'+entryId,'PUT',expense(initial,{revision:entry.revision,amount:'1800',converted_amount:'15.85',rate_source:'manual'}),book)).status,200);
  s=await state(a,book);entry=s.entries[0];assert.equal(s.entries.length,1);assert.equal(entry.id,entryId);assert.equal(entry.original_cents,1800);assert.equal(entry.cents,1585);assert.equal(entry.rate_source,'manual');assert.equal(entry.rate_date,'2026-12-18');assert.ok(Math.abs(Number(entry.exchange_rate)-15.85/1800)<1e-16);
  assert.equal((await a('entries/'+entryId,'PUT',expense(initial,{revision:entry.revision,currency:'CNY',amount:'90',converted_amount:'16.10'}),book)).status,200);
  s=await state(a,book);entry=s.entries[0];assert.equal(entry.original_currency,'CNY');assert.equal(entry.original_cents,9000);assert.equal(entry.cents,1610);assert.ok(Math.abs(Number(entry.exchange_rate)-16.10/90)<1e-16);
  assert.equal((await a('entries/'+entryId,'PUT',expense(initial,{revision:entry.revision,currency:'SGD',amount:'17.25',converted_amount:undefined}),book)).status,200);
  s=await state(a,book);entry=s.entries[0];assert.equal(s.entries.length,1);assert.equal(entry.cents,1725);assert.equal(entry.original_currency,'SGD');assert.equal(entry.original_cents,1725);assert.equal(entry.exchange_rate,null);assert.equal(entry.rate_source,null);assert.equal(entry.rate_date,null);
 }finally{env.DB.close();}
});

test('旧客户端缺少原币字段时不能把外币旧账覆盖为本位币',async()=>{
 const {env,a,book}=await setup();try{
  const initial=await state(a,book);assert.equal((await a('entries','POST',expense(initial),book)).status,200);
  const before=await state(a,book),entry=before.entries[0];
  const {book_currency:expected,currency:original,converted_amount:converted,rate_source:source,...legacy}=expense(initial,{amount:'13.20',revision:entry.revision,title:'旧页面修改'});
  assert.equal((await a('entries/'+entry.id,'PUT',legacy,book)).status,409);
  const after=await state(a,book);assert.deepEqual(after.entries,before.entries);assert.deepEqual(after.categoryUsage,before.categoryUsage);
 }finally{env.DB.close();}
});

test('外币私人账单、原金额、换算快照和附件评论继续仅本人可见',async()=>{
 const {env,a,b,book}=await setup();try{
  const initial=await state(a,book);
  assert.equal((await a('entries','POST',expense(initial,{scope:'personal',split:'payer',title:'秘密购买',amount:'3000',converted_amount:'26.40',note:'私密原币备注',image}),book)).status,200);
  let own=await state(a,book),privateEntry=own.entries[0];
  assert.equal((await a('entries/'+privateEntry.id+'/comments','POST',{body:'私密汇率备注'},book)).status,200);
  assert.equal((await a('entries','POST',expense(initial),book)).status,200);
  const partner=await state(b,book);assert.equal(partner.entries.length,1);assert.equal(partner.entries[0].original_cents,1500);assert.deepEqual(partner.comments,[]);
  assert.ok(!JSON.stringify(partner).includes('秘密购买'));assert.ok(!JSON.stringify(partner).includes('私密原币备注'));assert.equal(report(partner.entries,'month','2026-12-18').total,1320);
  for(const [path,method,body] of [
   ['entries/'+privateEntry.id+'/image','GET'],['entries/'+privateEntry.id+'/comments','POST',{body:'不可读写'}],['entries/'+privateEntry.id,'PUT',expense(initial,{revision:1})],['entries/'+privateEntry.id,'DELETE',{revision:1}]
  ])assert.equal((await b(path,method,body,book)).status,404,path);
  own=await state(a,book);privateEntry=own.entries.find(e=>e.scope==='personal');assert.equal(privateEntry.original_cents,3000);assert.equal(privateEntry.cents,2640);assert.equal(own.comments[0].body,'私密汇率备注');
 }finally{env.DB.close();}
});

test('相同原币可换算到不同账本本位币，各账本保留独立的金额与汇率',async()=>{
 const {env,a,bob,book}=await setup();try{
  const created=await a('book','POST',{name:'中国旅行',currency:'CNY',partner_id:bob.id});assert.equal(created.status,200);const other=created.data.bookId;
  const sgd=await state(a,book),cny=await state(a,other);
  const results=await Promise.all([a('entries','POST',expense(sgd,{currency:'USD',amount:'2',converted_amount:'2.70'}),book),a('entries','POST',expense(cny,{currency:'USD',amount:'2',converted_amount:'14.50'}),other)]);
  assert.ok(results.every(result=>result.status===200));
  const one=await state(a,book),two=await state(a,other);assert.equal(one.entries.length,1);assert.equal(two.entries.length,1);
  assert.equal(one.entries[0].original_cents,200);assert.equal(two.entries[0].original_cents,200);assert.equal(one.entries[0].cents,270);assert.equal(two.entries[0].cents,1450);assert.equal(Number(one.entries[0].exchange_rate),1.35);assert.equal(Number(two.entries[0].exchange_rate),7.25);
  assert.equal(report(one.entries,'month','2026-12-18').total,270);assert.equal(report(two.entries,'month','2026-12-18').total,1450);assert.equal(balance(one.entries,[],one.user.id),135);assert.equal(balance(two.entries,[],two.user.id),725);
 }finally{env.DB.close();}
});

test('拒绝未知原币、日元小数、缺失或无效换算金额及无效汇率元数据',async()=>{
 const {env,a,book}=await setup();try{
  const initial=await state(a,book);
  const invalid=[
   {currency:'XYZ'},{amount:'1500.5'},{converted_amount:undefined},{converted_amount:'0'},{converted_amount:'-1'},{converted_amount:'13.201'},{rate_source:'live'},{rate_date:'2026-02-30'}
  ];
  for(const values of invalid)assert.equal((await a('entries','POST',expense(initial,values),book)).status,400,JSON.stringify(values));
  const after=await state(a,book);assert.deepEqual(after.entries,[]);assert.deepEqual(after.categoryUsage,[]);
 }finally{env.DB.close();}
});

test('日元本位币的外币换算只能保存整日元，奇数换算结果按最小单位平分',async()=>{
 const {env,a,bob}=await setup();try{
  const created=await a('book','POST',{name:'日元汇总',currency:'JPY',partner_id:bob.id});assert.equal(created.status,200);const book=created.data.bookId,initial=await state(a,book);
  assert.equal((await a('entries','POST',expense(initial,{currency:'SGD',amount:'13.20',converted_amount:'1500.1'}),book)).status,400);
  assert.equal((await a('entries','POST',expense(initial,{currency:'SGD',amount:'13.20',converted_amount:'1501'}),book)).status,200);
  const s=await state(a,book),entry=s.entries[0];assert.equal(s.entries.length,1);assert.equal(entry.original_currency,'SGD');assert.equal(entry.original_cents,1320);assert.equal(entry.cents,1501);assert.equal(personalShare(entry,s.user.id),751);assert.equal(personalShare(entry,bob.id),750);assert.equal(balance(s.entries,[],s.user.id),750);assert.equal(report(s.entries,'month','2026-12-18').total,1501);
 }finally{env.DB.close();}
});

test('外币钱包转账可保留原币和换算金额，但不计入消费和分账',async()=>{
 const {env,a,book}=await setup();try{
  assert.equal((await a('wallets','POST',{name:'另一个钱包'},book)).status,200);
  const initial=await state(a,book),target=initial.wallets.find(w=>w.name==='另一个钱包');
  const source=initial.wallets.find(w=>w.user_id===initial.user.id&&w.id!==target.id);
  assert.equal((await a('entries','POST',expense(initial,{kind:'transfer',scope:'personal',split:'payer',currency:'USD',amount:'10',converted_amount:'13.50',wallet_id:source.id,to_wallet_id:target.id}),book)).status,200);
  const s=await state(a,book),entry=s.entries[0];assert.equal(entry.original_currency,'USD');assert.equal(entry.original_cents,1000);assert.equal(entry.cents,1350);assert.equal(entry.category,'钱包转账');assert.equal(report(s.entries,'month','2026-12-18').total,0);assert.equal(balance(s.entries,[],s.user.id),0);assert.deepEqual(s.categoryUsage,[]);
 }finally{env.DB.close();}
});

test('0007升级保留已有人民币整数，旧记录按本位币补齐原币显示，编辑后金额仍不变',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'lulu-mixed-migration-')),file=join(folder,'legacy.sqlite');let env;
 try{
  const old=new DatabaseSync(file);
  try{
   for(const migration of ['0001_init.sql','0002_personal_shared.sql','0003_categories.sql','0004_category_archive_usage.sql','0005_wallet_archive.sql','0006_multibook.sql'])old.exec(readFileSync(new URL('../migrations/'+migration,import.meta.url),'utf8'));
   old.exec(`
    INSERT INTO users(id,email,name) VALUES('alice','alice@test.invalid','Alice'),('bob','bob@test.invalid','Bob');
    INSERT INTO books(id,name,created,currency) VALUES('legacy','原有人民币账本','2026-01-01T00:00:00Z','CNY');
    INSERT INTO members(book_id,slot,user_id) VALUES('legacy',0,'alice'),('legacy',1,'bob');
    INSERT INTO wallets(id,book_id,user_id,name) VALUES('wallet-a','legacy','alice','旧银行卡'),('wallet-b','legacy','bob','现金');
    INSERT INTO entries(id,book_id,scope,kind,title,cents,date,category,payer,wallet_id,split,created_by,created) VALUES('legacy-entry','legacy','shared','expense','原有餐费',12345,'2026-12-18','吃饭','alice','wallet-a','equal','alice','2026-12-18T00:00:00Z');
    INSERT INTO budgets(book_id,owner_key,period,category,cents) VALUES('legacy','shared','month','全部',50000);
    INSERT INTO settlements(id,book_id,payer,payee,cents,date,status,created,confirmed) VALUES('legacy-settlement','legacy','bob','alice',123,'2026-12-18','confirmed','2026-12-18T01:00:00Z','2026-12-18T02:00:00Z');
   `);
  }finally{old.close();}
  env=environment(createDB(file));const a=client(env);await login(a,'alice@test.invalid');
  const before=await state(a,'legacy'),entry=before.entries[0];assert.equal(before.book.currency,'CNY');assert.equal(entry.cents,12345);assert.equal(entry.original_currency,'CNY');assert.equal(entry.original_cents,12345);assert.equal(entry.exchange_rate,null);assert.equal(before.budgets[0].cents,50000);assert.equal(before.settlements[0].cents,123);assert.equal(balance(before.entries,before.settlements,before.user.id),6049);
  assert.equal((await a('entries/'+entry.id,'PUT',expense(before,{currency:'CNY',amount:'123.45',converted_amount:undefined,title:'更新名称',revision:entry.revision}), 'legacy')).status,200);
  const after=await state(a,'legacy');assert.equal(after.entries[0].cents,12345);assert.equal(after.entries[0].original_cents,12345);assert.equal(after.entries[0].original_currency,'CNY');assert.equal(after.entries[0].exchange_rate,null);assert.deepEqual(after.budgets,before.budgets);assert.deepEqual(after.settlements,before.settlements);
 }finally{env?.DB.close();rmSync(folder,{recursive:true,force:true});}
});
