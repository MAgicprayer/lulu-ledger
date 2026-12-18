import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {createDB} from './d1-adapter.js';
import {balance} from '../static/domain.js';

const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
async function setup({shared=true}={}){
 const env={DB:createDB(),AUTH_MODE:'email',AUTH_SECRET:'books-test-secret-at-least-32-characters',LOCAL_DEV:'true',APP_ORIGIN:'http://localhost:8787',ALLOWED_EMAILS:'alice@test.invalid,bob@test.invalid'};
 function client(){let cookie='';return async(path,method='GET',body,book)=>{
  const url=new URL('/api/'+path,env.APP_ORIGIN);if(book!==undefined)url.searchParams.set('book',book);
  const res=await worker.fetch(new Request(url,{method,headers:{Origin:env.APP_ORIGIN,Cookie:cookie,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);
  if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
  return {status:res.status,data:(res.headers.get('content-type')||'').startsWith('application/json')?await res.json():null};
 };}
 const a=client(),b=client();
 for(const [c,email] of [[a,'alice@test.invalid'],[b,'bob@test.invalid']]){const code=(await c('auth/code','POST',{email})).data.devCode;assert.equal((await c('auth/verify','POST',{email,code})).status,200);}
 const alice=(await a('state')).data.user,bob=(await b('state')).data.user;
 const made=await a('book','POST',{name:'日常账本'});assert.equal(made.status,200);const daily=made.data.bookId;assert.ok(daily);
 if(shared){const invite=await a('invite','POST',{email:bob.email},daily);assert.equal((await b('join','POST',{token:new URL(invite.data.url).hash.slice(8)})).status,200);}
 return {env,a,b,alice,bob,daily};
}
function expense(state,extra={}){return {kind:'expense',scope:'shared',title:'日常消费',amount:'100.01',date:'2026-12-18',category:'吃饭',payer:state.user.id,wallet_id:state.wallets.find(w=>w.user_id===state.user.id&&!w.archived).id,split:'equal',...extra};}

test('同一用户可创建独立旅行账本并连接已有另一半；列表不显示对方私有账本，旧客户端仍选原账本',async()=>{
 const {env,a,b,bob,daily}=await setup();try{
  const old=(await a('state')).data;assert.equal(old.book.book_id,daily);assert.equal(old.book.currency,'SGD');assert.equal(old.companions[0].id,bob.id);
  const trip=await a('book','POST',{name:'旅行账本',currency:'SGD',partner_id:bob.id},daily);assert.equal(trip.status,200);
  const id=trip.data.bookId;const sa=(await a('state','GET',undefined,id)).data,sb=(await b('state','GET',undefined,id)).data;
  assert.equal(sa.book.name,'旅行账本');assert.equal(sa.members.length,2);assert.equal(sb.book.book_id,id);assert.equal(sa.wallets.length,2);
  assert.equal((await a('state')).data.book.book_id,daily);
  const privateBook=await b('book','POST',{name:'对方自己的空间'});assert.equal(privateBook.status,200);
  assert.ok(!(await a('state')).data.books.some(x=>x.book_id===privateBook.data.bookId));
  assert.equal((await a('state','GET',undefined,privateBook.data.bookId)).status,404);
  assert.equal((await a('book','POST',{name:'伪造成员',partner_id:'not-an-existing-companion'})).status,400);
  assert.equal((await a('book','PUT',{name:'冬日旅行'},id)).status,200);assert.equal((await b('book','PUT',{name:'不能改'},id)).status,403);
  assert.equal((await a('state','GET',undefined,id)).data.book.name,'冬日旅行');assert.equal((await a('state','GET',undefined,daily)).data.book.name,'日常账本');
 }finally{env.DB.close();}
});

test('同为两个账本成员也不能跨账本读写附件、评论、钱包、预算、分类和还款',async()=>{
 const {env,a,b,bob,daily}=await setup();try{
  let s=(await a('state','GET',undefined,daily)).data;const dailyWallet=s.wallets.find(w=>w.user_id===s.user.id).id;
  await a('entries','POST',expense(s,{image}),daily);await a('entries','POST',expense(s,{scope:'personal',split:'payer',title:'私人消费',amount:'20'}),daily);
  s=(await a('state','GET',undefined,daily)).data;const sharedEntry=s.entries.find(e=>e.scope==='shared'),privateEntry=s.entries.find(e=>e.scope==='personal');
  await a('entries/'+sharedEntry.id+'/comments','POST',{body:'日常备注'},daily);
  await a('budgets','PUT',{scope:'shared',period:'month',category:'全部',amount:'1000'},daily);
  await a('categories','POST',{scope:'shared',name:'仅日常可用',emoji:'⭐'},daily);
  await b('settlements','POST',{amount:'10',date:'2026-12-18'},daily);
  s=(await a('state','GET',undefined,daily)).data;const settlement=s.settlements[0];await a('settlements/'+settlement.id,'PUT',{action:'confirm'},daily);
  assert.equal(balance((await a('state','GET',undefined,daily)).data.entries,(await a('state','GET',undefined,daily)).data.settlements,s.user.id),4000);
  const trip=(await a('book','POST',{name:'单独旅行',partner_id:bob.id})).data.bookId;
  const travel=(await a('state','GET',undefined,trip)).data;
  for(const key of ['entries','comments','budgets','settlements','categories','categoryUsage'])assert.deepEqual(travel[key],[],key);
  assert.ok(!travel.wallets.some(w=>w.id===dailyWallet));assert.equal(balance(travel.entries,travel.settlements,travel.user.id),0);
  assert.equal((await a('entries','POST',expense(travel,{wallet_id:dailyWallet}),trip)).status,400);
  assert.equal((await a('entries','POST',expense(travel,{category:'仅日常可用'}),trip)).status,400);
  for(const [path,method,body] of [
   ['entries/'+sharedEntry.id+'/image','GET'],['entries/'+sharedEntry.id+'/comments','POST',{body:'不能跨本'}],['entries/'+sharedEntry.id,'PUT',expense(s,{revision:1})],['entries/'+sharedEntry.id,'DELETE',{revision:1}],
   ['wallets/'+dailyWallet,'PUT',{name:'不能跨本改名'}],['wallets/'+dailyWallet,'DELETE',{}],['wallets/'+dailyWallet,'PATCH',{}],['settlements/'+settlement.id,'PUT',{action:'cancel'}]
  ])assert.equal((await a(path,method,body,trip)).status,404,path);
  assert.equal((await b('entries/'+privateEntry.id+'/image','GET',undefined,daily)).status,404);
  await a('budgets','PUT',{scope:'shared',period:'month',category:'全部',amount:'200'},trip);
  assert.equal((await a('state','GET',undefined,trip)).data.budgets[0].cents,20000);assert.equal((await a('state','GET',undefined,daily)).data.budgets[0].cents,100000);
 }finally{env.DB.close();}
});

test('显式无权限或不存在的账本返回404，绝不退回可用账本；重复选择器被拒绝',async()=>{
 const {env,a,b,daily}=await setup({shared:false});try{
  const solo=(await b('book','POST',{name:'独立账本'})).data.bookId;
  for(const id of [solo,'missing-book',''])for(const [path,method,body] of [
   ['state','GET'],['entries','POST',{}],['wallets','POST',{name:'不能写入'}],['categories','POST',{name:'不能写入',emoji:'⭐'}],['budgets','PUT',{period:'month',category:'全部',amount:'100'}],['invite','POST',{email:'bob@test.invalid'}],['book','PUT',{name:'不应重命名'}]
  ])assert.equal((await a(path,method,body,id)).status,404,path);
  assert.equal((await a('state?book='+daily+'&book='+daily)).status,400);
  const normal=(await a('state')).data;assert.equal(normal.book.book_id,daily);assert.equal(normal.entries.length,0);assert.equal(normal.budgets.length,0);assert.equal(normal.wallets.length,1);assert.equal(normal.book.name,'日常账本');
 }finally{env.DB.close();}
});

test('同一登录同时向两个账本保存，各自保留正确的钱包、分类、近期使用和分账',async()=>{
 const {env,a,bob,daily}=await setup();try{
  const trip=(await a('book','POST',{name:'并行旅行',partner_id:bob.id})).data.bookId;
  const first=(await a('state','GET',undefined,daily)).data,second=(await a('state','GET',undefined,trip)).data;
  await a('categories','POST',{scope:'personal',name:'日常私有',emoji:'🌱'},daily);await a('categories','POST',{scope:'shared',name:'旅行门票',emoji:'🎬'},trip);
  const result=await Promise.all([a('entries','POST',expense(first,{title:'日常私有消费',scope:'personal',split:'payer',category:'日常私有',amount:'12'}),daily),a('entries','POST',expense(second,{title:'旅行门票',category:'旅行门票',amount:'80'}),trip)]);
  assert.ok(result.every(r=>r.status===200));
  const one=(await a('state','GET',undefined,daily)).data,two=(await a('state','GET',undefined,trip)).data;
  assert.deepEqual(one.entries.map(e=>e.title),['日常私有消费']);assert.deepEqual(two.entries.map(e=>e.title),['旅行门票']);
  assert.deepEqual(one.categoryUsage.map(c=>c.name),['日常私有']);assert.deepEqual(two.categoryUsage.map(c=>c.name),['旅行门票']);
  assert.ok(!two.categories.some(c=>c.name==='日常私有'));assert.equal(balance(one.entries,[],one.user.id),0);assert.equal(balance(two.entries,[],two.user.id),4000);
 }finally{env.DB.close();}
});

test('已有关联成员之外不能直接被加入新账本；邀请加入保留已有个人账本与原始数据',async()=>{
 const {env,a,b,bob,daily}=await setup({shared:false});try{
  assert.equal((await a('book','POST',{name:'未经连接',partner_id:bob.id})).status,400);
  const own=(await b('book','POST',{name:'自己的日常'})).data.bookId;const original=(await b('state','GET',undefined,own)).data;
  await b('entries','POST',expense(original,{scope:'personal',split:'payer',title:'原来的私人账单',amount:'18'}),own);await b('budgets','PUT',{scope:'personal',period:'month',category:'全部',amount:'500'},own);
  const invite=await a('invite','POST',{email:bob.email},daily);const token=new URL(invite.data.url).hash.slice(8);
  const joined=await b('join','POST',{token});assert.equal(joined.status,200);assert.equal(joined.data.bookId,daily);
  assert.equal((await b('join','POST',{token})).status,200);
  const after=(await b('state','GET',undefined,own)).data,shared=(await b('state','GET',undefined,daily)).data;
  assert.equal(after.entries[0].title,'原来的私人账单');assert.equal(after.entries[0].cents,1800);assert.equal(after.budgets[0].cents,50000);assert.equal(after.wallets[0].id,original.wallets[0].id);
  assert.equal(shared.members.length,2);assert.deepEqual(shared.entries,[]);assert.deepEqual(shared.budgets,[]);assert.equal(shared.books.length,2);assert.notEqual(shared.wallets.find(w=>w.user_id===bob.id).id,original.wallets[0].id);
  assert.equal((await a('state','GET',undefined,own)).status,404);
 }finally{env.DB.close();}
});
