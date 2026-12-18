import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {createDB} from './d1-adapter.js';
import {balance,personalShare,personalTotals,scopedEntries,report} from '../static/domain.js';

async function setup(bobSolo=false){
 const env={DB:createDB(),AUTH_MODE:'email',AUTH_SECRET:'privacy-test-secret-more-than-32-characters',LOCAL_DEV:'true',APP_ORIGIN:'http://localhost:8787',ALLOWED_EMAILS:'alice@test.invalid,bob@test.invalid'};
 function client(){let cookie='';return async(path,method='GET',body)=>{const res=await worker.fetch(new Request('http://localhost:8787/api/'+path,{method,headers:{Origin:env.APP_ORIGIN,Cookie:cookie,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];return {status:res.status,data:(res.headers.get('content-type')||'').startsWith('application/json')?await res.json():null};};}
 const a=client(),b=client();
 for(const [c,email] of [[a,'alice@test.invalid'],[b,'bob@test.invalid']]){const code=(await c('auth/code','POST',{email})).data.devCode;assert.equal((await c('auth/verify','POST',{email,code})).status,200);}
 await a('book','POST',{name:'噜噜的小账本'});const inv=(await a('invite','POST',{email:'bob@test.invalid'})).data.url;
 let soloBookId='';
 if(bobSolo){
  await b('book','POST',{name:'先开始个人记账'});const own=(await b('state')).data;soloBookId=own.book.book_id;
  await b('entries','POST',expense(own.user,own.wallets[0],'personal',{title:'加入前的私人记录',amount:'33'}));
  await b('budgets','PUT',{scope:'personal',period:'month',category:'全部',amount:'400'});
 }
 assert.equal((await b('join','POST',{token:new URL(inv).hash.slice(8)})).status,200);
 const s=(await a('state')).data,alice=s.user,bob=s.members.find(m=>m.id!==alice.id),wa=s.wallets.find(w=>w.user_id===alice.id),wb=s.wallets.find(w=>w.user_id===bob.id);
 return {env,a,b,alice,bob,wa,wb,soloBookId,sharedBookId:s.book.book_id};
}
const expense=(u,w,scope,extra={})=>({scope,title:'个人午饭',amount:'20.00',date:'2026-12-12',category:'吃饭',payer:u.id,wallet_id:w.id,split:'payer',kind:'expense',note:'不应被另一位成员读取',...extra});
test('同一本账本：私人账单/图片/评论/修改/删除均仅本人可访问',async()=>{
 const {env,a,b,alice,wa}=await setup();try{
  const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
  assert.equal((await a('entries','POST',expense(alice,wa,'personal',{image}))).status,200);
  const sa=(await a('state')).data,e=sa.entries[0];assert.equal(e.scope,'personal');
  assert.equal((await a('entries/'+e.id+'/comments','POST',{body:'我的私人备注'})).status,200);
  const sb=(await b('state')).data;assert.deepEqual(sb.entries,[]);assert.deepEqual(sb.comments,[]);assert.equal(balance(sa.entries,[],alice.id),0);
  for(const [path,method,data] of [[`entries/${e.id}/image`,'GET'],[`entries/${e.id}/comments`,'POST',{body:'窥视'}],[`entries/${e.id}`,'PUT',expense(alice,wa,'personal',{revision:1})],[`entries/${e.id}`,'DELETE',{revision:1}]])assert.equal((await b(path,method,data)).status,404);
  assert.equal((await a('entries/'+e.id+'/image')).status,200);
  assert.equal((await a('entries/'+e.id,'PUT',expense(alice,wa,'shared',{revision:1}))).status,400);
  assert.equal((await a('entries/'+e.id,'PUT',expense(alice,wa,'personal',{revision:1,amount:'25'}))).status,200);
  assert.equal((await a('entries/'+e.id,'DELETE',{revision:2})).status,200);
 }finally{env.DB.close();}
});
test('已有个人账本再接受共同邀请，旧记录/钱包/预算留在原账本且继续私密',async()=>{
 const {env,a,b,bob,soloBookId,sharedBookId}=await setup(true);try{
  const own=(await b('state?book='+soloBookId)).data,shared=(await b('state?book='+sharedBookId)).data,sa=(await a('state?book='+sharedBookId)).data;
  assert.equal(own.members.length,1);assert.equal(own.entries[0].title,'加入前的私人记录');assert.equal(own.entries[0].cents,3300);
  assert.equal(own.entries[0].scope,'personal');assert.equal(own.budgets.find(x=>x.owner_key===bob.id).cents,40000);
  assert.equal(own.wallets.filter(w=>w.user_id===bob.id).length,1);assert.equal(shared.members.length,2);assert.deepEqual(shared.entries,[]);assert.deepEqual(shared.budgets,[]);
  assert.equal(shared.books.length,2);assert.equal(sa.entries.length,0);assert.equal(sa.budgets.length,0);assert.equal((await a('state?book='+soloBookId)).status,404);
 }finally{env.DB.close();}
});
test('个人预算隔离；无法指定别人的付款人或写入别人的个人预算',async()=>{
 const {env,a,b,alice,bob,wa,wb}=await setup();try{
  assert.equal((await a('entries','POST',expense(bob,wb,'personal'))).status,403);
  await a('budgets','PUT',{scope:'personal',period:'month',category:'全部',amount:'500'});
  await a('budgets','PUT',{scope:'shared',period:'month',category:'全部',amount:'1000'});
  let sb=(await b('state')).data;assert.equal(sb.budgets.length,1);assert.equal(sb.budgets[0].owner_key,'shared');
  await b('budgets','PUT',{scope:'personal',owner_key:alice.id,period:'month',category:'全部',amount:'999'});
  const sa=(await a('state')).data;assert.equal(sa.budgets.find(x=>x.owner_key===alice.id).cents,50000);
  await b('budgets','PUT',{scope:'personal',period:'month',category:'全部',amount:'0'});
  assert.equal((await a('state')).data.budgets.find(x=>x.owner_key===alice.id).cents,50000);
 }finally{env.DB.close();}
});
test('个人消费与共同份额只计一次，代付不等于个人开销，另一位私人消费不进入统计',()=>{
 const rows=[{id:'1',kind:'expense',scope:'personal',created_by:'a',payer:'a',cents:2000,split:'payer'},
 {id:'2',kind:'expense',scope:'personal',created_by:'b',payer:'b',cents:99999,split:'payer'},
 {id:'3',kind:'expense',scope:'shared',payer:'b',cents:10001,split:'equal'},
 {id:'4',kind:'expense',scope:'shared',payer:'a',cents:800,split:'partner'},
 {id:'5',kind:'expense',scope:'shared',payer:'b',cents:600,split:'partner'},
 {id:'6',kind:'transfer',scope:'personal',created_by:'a',payer:'a',cents:100000,split:'payer'}].map(e=>({...e,date:'2026-12-12',category:'吃饭'}));
 assert.equal(personalShare(rows[2],'a'),5000);assert.equal(personalShare(rows[2],'b'),5001);
 assert.deepEqual(personalTotals(rows,'a'),{own:2000,shared:5600,total:7600});
 const r=report(scopedEntries(rows,'a','personal'),'month','2026-12-12');assert.equal(r.total,7600);assert.equal(r.rows.length,3);
 const shared=report(scopedEntries(rows,'a','shared'),'month','2026-12-12');assert.equal(shared.total,11401);
 assert.equal(personalTotals(rows,'a').shared+personalTotals(rows,'b').shared,shared.total);
});
