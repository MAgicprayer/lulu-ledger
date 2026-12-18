import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {createDB} from './d1-adapter.js';
async function setup(){
 const env={DB:createDB(),AUTH_MODE:'email',AUTH_SECRET:'wallet-test-secret-at-least-32-characters',LOCAL_DEV:'true',APP_ORIGIN:'http://localhost:8787',ALLOWED_EMAILS:'alice@test.invalid,bob@test.invalid'};
 const client=()=>{let cookie='';return async(path,method='GET',body)=>{const r=await worker.fetch(new Request(env.APP_ORIGIN+'/api/'+path,{method,headers:{Origin:env.APP_ORIGIN,Cookie:cookie,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,data:await r.json()};};};
 const a=client(),b=client();for(const [c,email]of [[a,'alice@test.invalid'],[b,'bob@test.invalid']]){const code=(await c('auth/code','POST',{email})).data.devCode;await c('auth/verify','POST',{email,code});}
 await a('book','POST',{});const inv=await a('invite','POST',{email:'bob@test.invalid'});await b('join','POST',{token:new URL(inv.data.url).hash.slice(8)});
 return {env,a,b};
}
const expense=(s,w,extra={})=>({kind:'expense',scope:'personal',title:'钱包测试',category:'饮品',amount:'5',date:'2026-12-12',payer:s.user.id,wallet_id:w,split:'payer',...extra});
test('默认钱包可改名；删除保留旧账及金额、可编辑旧账、禁止新使用，恢复后可用',async()=>{
 const {env,a,b}=await setup();try{
  let s=(await a('state')).data;const w=s.wallets.find(w=>w.user_id===s.user.id);await a('entries','POST',expense(s,w.id));
  assert.equal((await a('wallets/'+w.id,'PUT',{name:'现金零钱'})).status,200);
  s=(await a('state')).data;assert.equal(s.wallets.find(x=>x.id===w.id).name,'现金零钱');assert.equal(s.entries[0].cents,500);
  for(const method of ['PUT','DELETE','PATCH'])assert.equal((await b('wallets/'+w.id,method,{name:'不允许'})).status,404);
  assert.equal((await a('wallets/'+w.id,'DELETE',{})).status,200);
  s=(await a('state')).data;assert.equal(s.wallets.find(x=>x.id===w.id).archived,1);assert.equal(s.entries[0].wallet_id,w.id);
  assert.equal((await a('entries','POST',expense(s,w.id))).status,400);
  assert.equal((await a('entries/'+s.entries[0].id,'PUT',{...expense(s,w.id),revision:s.entries[0].revision,amount:'6'})).status,200);
  assert.equal((await a('wallets/'+w.id,'PATCH',{})).status,200);assert.equal((await a('entries','POST',expense(s,w.id))).status,200);
  for(const name of ['', 'x'.repeat(41)])assert.equal((await a('wallets/'+w.id,'PUT',{name})).status,400);
 }finally{env.DB.close();}
});
test('已删除的钱包不能作为新转账来源或目标；旧转账保留且可编辑',async()=>{
 const {env,a}=await setup();try{
  let s=(await a('state')).data;const from=s.wallets.find(w=>w.user_id===s.user.id).id;await a('wallets','POST',{name:'银行卡'});
  s=(await a('state')).data;const to=s.wallets.find(w=>w.user_id===s.user.id&&w.id!==from).id;
  const transfer=expense(s,from,{kind:'transfer',to_wallet_id:to});assert.equal((await a('entries','POST',transfer)).status,200);
  await a('wallets/'+to,'DELETE',{});assert.equal((await a('entries','POST',transfer)).status,400);
  s=(await a('state')).data;assert.equal((await a('entries/'+s.entries[0].id,'PUT',{...transfer,revision:s.entries[0].revision})).status,200);
  await a('wallets/'+from,'DELETE',{});assert.equal((await a('entries','POST',transfer)).status,400);
  s=(await a('state')).data;assert.equal(s.wallets.filter(w=>w.user_id===s.user.id&&!w.archived).length,0);
  assert.equal((await a('entries/'+s.entries[0].id,'PUT',{...transfer,revision:s.entries[0].revision})).status,200);
  await a('wallets','POST',{name:'新的现金钱包'});s=(await a('state')).data;assert.equal(s.wallets.filter(w=>w.user_id===s.user.id&&!w.archived).length,1);
 }finally{env.DB.close();}
});
test('预算只接受月预算；拒绝其他周期且不改动已有月预算',async()=>{
 const {env,a}=await setup();try{
  assert.equal((await a('budgets','PUT',{scope:'personal',period:'month',category:'全部',amount:'1000'})).status,200);
  for(const period of ['week','quarter','year'])assert.equal((await a('budgets','PUT',{scope:'personal',period,category:'全部',amount:'100'})).status,400);
  const budgets=(await a('state')).data.budgets;assert.equal(budgets.length,1);assert.equal(budgets[0].cents,100000);
 }finally{env.DB.close();}
});
