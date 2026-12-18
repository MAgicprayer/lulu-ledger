import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import worker from '../src/worker.js';
import {createDB} from './d1-adapter.js';
import {amountInput,formatMoney,parseAmount} from '../static/currency.js';
import {balance,personalShare} from '../static/domain.js';

function environment(DB=createDB()){
 return {DB,AUTH_MODE:'email',AUTH_SECRET:'book-currency-test-secret-at-least-32-characters',LOCAL_DEV:'true',APP_ORIGIN:'http://localhost:8787',ALLOWED_EMAILS:'alice@test.invalid,bob@test.invalid'};
}
function client(env){let cookie='';return async(path,method='GET',body,book)=>{
 const url=new URL('/api/'+path,env.APP_ORIGIN);if(book!==undefined)url.searchParams.set('book',book);
 const response=await worker.fetch(new Request(url,{method,headers:{Origin:env.APP_ORIGIN,Cookie:cookie,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);
 if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];
 return {status:response.status,data:await response.json()};
};}
async function login(c,email){const code=(await c('auth/code','POST',{email})).data.devCode;assert.equal((await c('auth/verify','POST',{email,code})).status,200);}
async function setup(){
 const env=environment(),a=client(env),b=client(env);
 await login(a,'alice@test.invalid');await login(b,'bob@test.invalid');
 const daily=(await a('book','POST',{name:'原来的日常'})).data.bookId;
 const bob=(await b('state')).data.user;
 const invitation=await a('invite','POST',{email:bob.email},daily);
 assert.equal((await b('join','POST',{token:new URL(invitation.data.url).hash.slice(8)})).status,200);
 return {env,a,b,bob,daily};
}
async function newBook(a,bob,currency,name=currency+'旅行'){
 const created=await a('book','POST',{name,currency,partner_id:bob.id});assert.equal(created.status,200);
 return created.data.bookId;
}
function expense(state,amount,extra={}){
 return {kind:'expense',scope:'shared',title:'旅行餐费',amount,book_currency:state.book.currency,date:'2026-12-18',category:'吃饭',payer:state.user.id,wallet_id:state.wallets.find(w=>w.user_id===state.user.id&&!w.archived).id,split:'equal',...extra};
}
async function state(a,book){const result=await a('state','GET',undefined,book);assert.equal(result.status,200);return result.data;}
async function metadata(a,book){const result=await a('book','GET',undefined,book);assert.equal(result.status,200);assert.ok(result.data.book);return result.data.book;}

test('可选择日元和人民币账本，旧客户端默认新元；不支持的币种被拒绝',async()=>{
 const {env,a,bob,daily}=await setup();try{
  assert.equal((await state(a,daily)).book.currency,'SGD');
  for(const currency of ['JPY','CNY']){
   const book=await newBook(a,bob,currency),s=await state(a,book),meta=await metadata(a,book);
   assert.equal(s.book.currency,currency);assert.equal(meta.currency,currency);assert.equal(Boolean(meta.has_records),false);
   assert.equal(s.books.find(item=>item.book_id===book).currency,currency);
  }
  const before=(await state(a,daily)).books;
  for(const currency of ['XYZ','BTC']){
   assert.equal((await a('book','POST',{name:'无效币种',currency})).status,400);
   assert.equal((await a('book','PUT',{name:'无效币种',currency},daily)).status,400);
  }
  assert.deepEqual((await state(a,daily)).books,before);
  assert.equal((await state(a)).book.book_id,daily);assert.equal((await state(a)).book.currency,'SGD');
 }finally{env.DB.close();}
});

test('日元以整数存储，奇数平分不丢钱，预算和已确认还款使用同一单位',async()=>{
 const {env,a,b,bob,daily}=await setup();try{
  const book=await newBook(a,bob,'JPY'),initial=await state(a,book);
  assert.equal((await a('entries','POST',expense(initial,'0.01'),book)).status,400);
  assert.equal((await a('budgets','PUT',{book_currency:'JPY',scope:'shared',period:'month',category:'全部',amount:'100.5'},book)).status,400);
  assert.equal((await b('settlements','POST',{book_currency:'JPY',amount:'0.01',date:'2026-12-18'},book)).status,400);
  const empty=await state(a,book);assert.deepEqual(empty.entries,[]);assert.deepEqual(empty.budgets,[]);assert.deepEqual(empty.settlements,[]);assert.equal(Boolean((await metadata(a,book)).has_records),false);
  assert.equal((await a('entries','POST',expense(initial,'101'),book)).status,200);
  assert.equal((await a('budgets','PUT',{book_currency:'JPY',scope:'shared',period:'month',category:'全部',amount:'1001'},book)).status,200);
  let s=await state(a,book);const entry=s.entries[0];
  assert.equal(entry.cents,parseAmount('101','JPY'));assert.equal(personalShare(entry,s.user.id),51);assert.equal(personalShare(entry,bob.id),50);
  assert.equal(personalShare(entry,s.user.id)+personalShare(entry,bob.id),entry.cents);
  assert.equal(balance(s.entries,s.settlements,s.user.id),50);assert.equal(s.budgets[0].cents,parseAmount('1001','JPY'));
  assert.equal(formatMoney(entry.cents,'JPY'),'JPY 101');assert.equal(amountInput(entry.cents,'JPY'),'101');
  assert.equal((await b('settlements','POST',{book_currency:'JPY',amount:'19',date:'2026-12-18'},book)).status,200);
  s=await state(a,book);assert.equal(s.settlements[0].cents,parseAmount('19','JPY'));assert.equal(balance(s.entries,s.settlements,s.user.id),50);
  assert.equal((await a('settlements/'+s.settlements[0].id,'PUT',{action:'confirm'},book)).status,200);
  s=await state(a,book);assert.equal(balance(s.entries,s.settlements,s.user.id),31);assert.equal(Boolean((await metadata(a,book)).has_records),true);
  const old=await state(a,daily);assert.equal(old.book.currency,'SGD');assert.deepEqual(old.entries,[]);assert.deepEqual(old.budgets,[]);assert.deepEqual(old.settlements,[]);
 }finally{env.DB.close();}
});

test('人民币保留分单位，三分钱平分与一分钱还款精确相抵',async()=>{
 const {env,a,b,bob}=await setup();try{
  const book=await newBook(a,bob,'CNY'),initial=await state(a,book);
  assert.equal((await a('entries','POST',expense(initial,'0.03'),book)).status,200);
  assert.equal((await a('entries','POST',expense(initial,'0.001'),book)).status,400);
  assert.equal((await a('budgets','PUT',{book_currency:'CNY',scope:'shared',period:'month',category:'全部',amount:'250.55'},book)).status,200);
  let s=await state(a,book);assert.equal(s.entries.length,1);assert.equal(s.entries[0].cents,parseAmount('0.03','CNY'));
  assert.equal(personalShare(s.entries[0],s.user.id),2);assert.equal(personalShare(s.entries[0],bob.id),1);assert.equal(balance(s.entries,[],s.user.id),1);
  assert.equal(s.budgets[0].cents,25055);assert.equal(formatMoney(s.budgets[0].cents,'CNY'),'CNY 250.55');assert.equal(amountInput(s.entries[0].cents,'CNY'),'0.03');
  assert.equal((await b('settlements','POST',{book_currency:'CNY',amount:'0.01',date:'2026-12-18'},book)).status,200);
  s=await state(a,book);assert.equal(s.settlements[0].cents,1);
  assert.equal((await a('settlements/'+s.settlements[0].id,'PUT',{action:'confirm'},book)).status,200);
  s=await state(a,book);assert.equal(balance(s.entries,s.settlements,s.user.id),0);
 }finally{env.DB.close();}
});

test('没有金额记录的账本可以换币种，钱包和分类保留',async()=>{
 const {env,a,bob}=await setup();try{
  const book=await newBook(a,bob,'JPY');
  await a('wallets','POST',{name:'旅行银行卡'},book);await a('categories','POST',{scope:'shared',name:'景点门票',emoji:'🎬'},book);
  const before=await state(a,book);assert.equal(Boolean((await metadata(a,book)).has_records),false);
  assert.equal((await a('book','PUT',{name:'中国旅行',currency:'CNY'},book)).status,200);
  const after=await state(a,book);assert.equal(after.book.name,'中国旅行');assert.equal(after.book.currency,'CNY');assert.deepEqual(after.wallets,before.wallets);assert.deepEqual(after.categories,before.categories);
  assert.equal(Boolean((await metadata(a,book)).has_records),false);
  assert.equal((await a('entries','POST',expense(after,'12.34'),book)).status,200);
  assert.equal((await state(a,book)).entries[0].cents,1234);
 }finally{env.DB.close();}
});

for(const source of ['entries','budgets','settlements'])test(`已有${source}金额时禁止更换币种，仍可用原币种改账本名`,async()=>{
 const {env,a,b,bob}=await setup();try{
  const book=await newBook(a,bob,'JPY'),initial=await state(a,book);
  assert.equal(Boolean((await metadata(a,book)).has_records),false);
  if(source==='entries')assert.equal((await a('entries','POST',expense(initial,'123'),book)).status,200);
  if(source==='budgets')assert.equal((await a('budgets','PUT',{book_currency:'JPY',scope:'shared',period:'month',category:'全部',amount:'123'},book)).status,200);
  if(source==='settlements')assert.equal((await b('settlements','POST',{book_currency:'JPY',amount:'123',date:'2026-12-18'},book)).status,200);
  const before=await state(a,book);assert.equal(Boolean((await metadata(a,book)).has_records),true);
  assert.equal((await a('book','PUT',{name:'不可重新标价',currency:'CNY'},book)).status,409);
  const rejected=await state(a,book);assert.equal(rejected.book.currency,'JPY');assert.equal(rejected.book.name,before.book.name);assert.deepEqual(rejected[source],before[source]);
  assert.equal((await a('book','PUT',{name:'改好的账本名称',currency:'JPY'},book)).status,200);
  const renamed=await state(a,book);assert.equal(renamed.book.name,'改好的账本名称');assert.equal(renamed.book.currency,'JPY');assert.deepEqual(renamed[source],before[source]);
 }finally{env.DB.close();}
});

function changeCurrencyAfterBookRead(env,book,currency){
 const original=env.DB.prepare;let changed=false;
 env.DB.prepare=function(query){
  const statement=original.call(this,query),first=statement.first.bind(statement);
  statement.first=async()=>{
   const result=await first();
   if(!changed&&result?.book_id===book&&Object.hasOwn(result,'currency')){
    // Simulate another request committing after this request read the old unit.
    env.DB.raw.prepare('UPDATE books SET currency=? WHERE id=?').run(currency,book);changed=true;
   }
   return result;
  };
  return statement;
 };
 return ()=>{env.DB.prepare=original;assert.equal(changed,true,'the race must occur after a book currency was read');};
}

for(const source of ['entries','budgets','settlements'])test(`读取后币种被另一请求更改，${source}保存返回409且不写入金额`,async()=>{
 const {env,a,b,bob}=await setup();try{
  const book=await newBook(a,bob,'JPY'),initial=await state(a,book);
  const restore=changeCurrencyAfterBookRead(env,book,'CNY');let result;
  try{
   if(source==='entries')result=await a('entries','POST',expense(initial,'123'),book);
   if(source==='budgets')result=await a('budgets','PUT',{book_currency:'JPY',scope:'shared',period:'month',category:'全部',amount:'123'},book);
   if(source==='settlements')result=await b('settlements','POST',{book_currency:'JPY',amount:'123',date:'2026-12-18'},book);
  }finally{restore();}
  assert.equal(result.status,409);
  const after=await state(a,book);assert.equal(after.book.currency,'CNY');assert.deepEqual(after.entries,[]);assert.deepEqual(after.budgets,[]);assert.deepEqual(after.settlements,[]);assert.deepEqual(after.categoryUsage,[]);
 }finally{env.DB.close();}
});

for(const source of ['entries','budgets','settlements'])test(`客户端停留在旧币种页面时，${source}保存返回409且不把旧金额当作新币种`,async()=>{
 const {env,a,b,bob}=await setup();try{
  const book=await newBook(a,bob,'JPY'),initial=await state(a,book);
  assert.equal((await a('book','PUT',{currency:'CNY'},book)).status,200);
  const body=source==='entries'?expense(initial,'123'):source==='budgets'?{book_currency:'JPY',scope:'shared',period:'month',category:'全部',amount:'123'}:{book_currency:'JPY',amount:'123',date:'2026-12-18'};
  const sender=source==='settlements'?b:a,method=source==='budgets'?'PUT':'POST';
  assert.equal((await sender(source,method,body,book)).status,409);
  const {book_currency:omitted,...legacy}=body;
  assert.equal((await sender(source,method,legacy,book)).status,409,'a legacy client without expected base may only write to an SGD book');
  const after=await state(a,book);assert.equal(after.book.currency,'CNY');assert.deepEqual(after.entries,[]);assert.deepEqual(after.budgets,[]);assert.deepEqual(after.settlements,[]);assert.deepEqual(after.categoryUsage,[]);
 }finally{env.DB.close();}
});

test('旧数据库升级默认新元，历史整数、分账、预算和还款金额不变',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'lulu-currency-legacy-')),file=join(folder,'legacy.sqlite');let env;
 try{
  const old=new DatabaseSync(file);
  try{
   for(const migration of ['0001_init.sql','0002_personal_shared.sql','0003_categories.sql','0004_category_archive_usage.sql','0005_wallet_archive.sql'])old.exec(readFileSync(new URL('../migrations/'+migration,import.meta.url),'utf8'));
   old.exec(`
    INSERT INTO users(id,email,name) VALUES('alice','alice@test.invalid','Alice'),('bob','bob@test.invalid','Bob');
    INSERT INTO books(id,name,created) VALUES('legacy','以前的账本','2026-01-01T00:00:00Z');
    INSERT INTO members(book_id,slot,user_id) VALUES('legacy',0,'alice'),('legacy',1,'bob');
    INSERT INTO wallets(id,book_id,user_id,name) VALUES('old-wallet','legacy','alice','原来的银行卡'),('bob-wallet','legacy','bob','现金');
    INSERT INTO entries(id,book_id,scope,kind,title,cents,date,category,payer,wallet_id,split,created_by,created) VALUES('old-entry','legacy','shared','expense','原有开销',10001,'2026-12-18','吃饭','alice','old-wallet','equal','alice','2026-12-18T00:00:00Z');
    INSERT INTO budgets(book_id,owner_key,period,category,cents) VALUES('legacy','shared','month','全部',50000);
    INSERT INTO settlements(id,book_id,payer,payee,cents,date,status,created,confirmed) VALUES('old-settlement','legacy','bob','alice',1234,'2026-12-18','confirmed','2026-12-18T01:00:00Z','2026-12-18T02:00:00Z');
   `);
  }finally{old.close();}
  env=environment(createDB(file));const a=client(env);await login(a,'alice@test.invalid');
  const before=await state(a);assert.equal(before.book.book_id,'legacy');assert.equal(before.book.currency,'SGD');
  assert.equal(before.entries[0].cents,10001);assert.equal(before.budgets[0].cents,50000);assert.equal(before.settlements[0].cents,1234);assert.equal(balance(before.entries,before.settlements,before.user.id),3766);assert.equal(formatMoney(before.entries[0].cents,before.book.currency),'S$100.01');
  const bob=before.members.find(member=>member.id==='bob');await newBook(a,bob,'JPY');
  const after=await state(a);assert.equal(after.book.book_id,'legacy');assert.equal(after.book.currency,'SGD');assert.deepEqual(after.entries,before.entries);assert.deepEqual(after.budgets,before.budgets);assert.deepEqual(after.settlements,before.settlements);assert.deepEqual(after.wallets,before.wallets);
  assert.equal(Boolean((await metadata(a,'legacy')).has_records),true);
  assert.equal((await a('book','PUT',{name:'原有新元账本',currency:'CNY'},'legacy')).status,409);
 }finally{env?.DB.close();rmSync(folder,{recursive:true,force:true});}
});
