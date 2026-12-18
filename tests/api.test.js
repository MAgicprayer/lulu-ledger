import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {createDB} from './d1-adapter.js';
import {balance} from '../static/domain.js';

const envFor=()=>({DB:createDB(),AUTH_MODE:'email',AUTH_SECRET:'test-secret-at-least-32-characters-long',APP_ORIGIN:'http://localhost:8787',LOCAL_DEV:'true',ALLOWED_EMAILS:'alice@test.invalid,bob@test.invalid',ASSETS:{fetch:()=>new Response('static')}});
function client(env){let cookie='';return async(path,method='GET',body,origin='http://localhost:8787')=>{const req=new Request('http://localhost:8787/api/'+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});const res=await worker.fetch(req,env);const c=res.headers.get('set-cookie');if(c)cookie=c.split(';')[0];let data;try{data=await res.json();}catch{}return {status:res.status,data,headers:res.headers};};}
async function login(c,email){const code=await c('auth/code','POST',{email});assert.equal(code.status,200);const r=await c('auth/verify','POST',{email,code:code.data.devCode,name:email.split('@')[0]});assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/HttpOnly/);return (await c('state')).data.user;}
const expense=(u,w,extra={})=>({title:'晚饭',amount:'100.01',date:'2026-12-12',category:'吃饭',payer:u.id,wallet_id:w.id,split:'equal',kind:'expense',note:'一起吃饭',...extra});
test('完整双人流程、分账、部分结算、并发编辑、评论及图片',async()=>{
  const env=envFor(),a=client(env),b=client(env);
  try{
    const alice=await login(a,'alice@test.invalid'),bob=await login(b,'bob@test.invalid');
    assert.equal((await a('book','POST',{name:'我们的日常'})).status,200);
    let state=(await a('state')).data;assert.equal(state.members.length,1);
    assert.equal((await a('entries','POST',expense(alice,state.wallets[0]))).status,400);
    const inv=await a('invite','POST',{email:'bob@test.invalid'});assert.equal(inv.status,200);
    const token=new URL(inv.data.url).hash.slice(8);
    assert.equal((await b('join','POST',{token:'wrong'})).status,400);
    assert.equal((await b('join','POST',{token})).status,200);
    state=(await b('state')).data;assert.equal(state.members.length,2);
    assert.equal((await a('invite','POST',{email:'bob@test.invalid'})).status,409);
    const wa=state.wallets.find(w=>w.user_id===alice.id),wb=state.wallets.find(w=>w.user_id===bob.id);
    assert.equal((await a('entries','POST',expense(alice,wb))).status,400);
    assert.equal((await a('entries','POST',expense(alice,wa))).status,200);
    state=(await b('state')).data;const entry=state.entries[0];assert.equal(entry.cents,10001);assert.equal(balance(state.entries,[] ,alice.id),5000);
    assert.equal((await b('entries/'+entry.id+'/comments','POST',{body:'<script>alert(1)</script> 好吃'})).status,200);
    assert.equal((await a('entries/'+entry.id,'PUT',expense(alice,wa,{revision:1,amount:'120.01'}))).status,200);
    assert.equal((await b('entries/'+entry.id,'PUT',expense(alice,wa,{revision:1}))).status,409);
    assert.equal((await b('entries/'+entry.id,'DELETE',{revision:1})).status,409);
    assert.equal((await b('settlements','POST',{amount:'30',date:'2026-12-12',note:'PayNow'})).status,200);
    state=(await a('state')).data;const s=state.settlements[0];assert.equal(balance(state.entries,state.settlements,alice.id),6000);
    assert.equal((await b('settlements/'+s.id,'PUT',{action:'confirm'})).status,403);
    assert.equal((await a('settlements/'+s.id,'PUT',{action:'confirm'})).status,200);
    assert.equal((await a('settlements/'+s.id,'PUT',{action:'confirm'})).status,409);
    state=(await b('state')).data;assert.equal(balance(state.entries,state.settlements,alice.id),3000);
    assert.equal((await a('budgets','PUT',{period:'month',category:'全部',amount:'1500'})).status,200);
    assert.equal((await b('state')).data.budgets[0].cents,150000);
    assert.equal((await a('budgets','PUT',{period:'month',category:'全部',amount:'0'})).status,200);
    assert.equal((await b('state')).data.budgets.length,0);
    const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
    assert.equal((await a('entries/'+entry.id,'PUT',expense(alice,wa,{revision:2,image}))).status,200);
    state=(await b('state')).data;assert.equal(state.entries[0].has_image,1);assert.equal(state.entries[0].image,undefined);
    // Image endpoint requires an authenticated member, and omits image payload from list.
    const stranger=client(env);assert.equal((await stranger('entries/'+entry.id+'/image')).status,401);
    assert.equal((await a('entries/'+entry.id,'DELETE',{revision:3})).status,200);
    assert.equal((await b('state')).data.comments.length,0);
  }finally{env.DB.close();}
});
test('未登录、跨站、未授权邮箱、验证码次数限制及一次性验证',async()=>{
  const env=envFor(),a=client(env);
  try{
    assert.equal((await a('state')).status,401);
    assert.equal((await a('auth/code','POST',{email:'third@test.invalid'})).status,403);
    assert.equal((await a('auth/code','POST',{email:'alice@test.invalid'},'https://evil.invalid')).status,403);
    const r=await a('auth/code','POST',{email:'alice@test.invalid'});
    assert.equal((await a('auth/code','POST',{email:'alice@test.invalid'})).status,429);
    for(let i=0;i<5;i++)assert.equal((await a('auth/verify','POST',{email:'alice@test.invalid',code:'not-code'})).status,400);
    assert.equal((await a('auth/verify','POST',{email:'alice@test.invalid',code:r.data.devCode})).status,200);
    assert.equal((await a('auth/verify','POST',{email:'alice@test.invalid',code:r.data.devCode})).status,400);
    await a('auth/logout','POST',{});assert.equal((await a('state')).status,401);
    const b=client(env),r2=await b('auth/code','POST',{email:'bob@test.invalid'});
    for(let i=0;i<5;i++)await b('auth/verify','POST',{email:'bob@test.invalid',code:r2.data.devCode==='00000000'?'00000001':'00000000'});
    assert.equal((await b('auth/verify','POST',{email:'bob@test.invalid',code:r2.data.devCode})).status,400);
  }finally{env.DB.close();}
});
test('不同账本隔离：禁止读取附件、评论、更新及删除对方账本',async()=>{
  const env=envFor(),a=client(env),b=client(env);
  try{
    const alice=await login(a,'alice@test.invalid');await login(b,'bob@test.invalid');
    await a('book','POST',{name:'A'});await b('book','POST',{name:'B'});
    const sa=(await a('state')).data;
    await a('entries','POST',expense(alice,sa.wallets[0],{split:'payer'}));
    const e=(await a('state')).data.entries[0];
    assert.equal((await b('state')).data.entries.length,0);
    for(const [path,method,data] of [['entries/'+e.id+'/image','GET'],['entries/'+e.id+'/comments','POST',{body:'x'}],['entries/'+e.id,'DELETE',{revision:1}],['entries/'+e.id,'PUT',{}]])assert.equal((await b(path,method,data)).status,404);
  }finally{env.DB.close();}
});
test('生产模式绝不返回开发验证码，缺少邮箱配置时明确失败',async()=>{
  const env=envFor();env.LOCAL_DEV='false';env.APP_ORIGIN='https://ledger.test.invalid';
  try{
    const r=await worker.fetch(new Request('https://ledger.test.invalid/api/auth/code',{method:'POST',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify({email:'alice@test.invalid'})}),env);
    assert.equal(r.status,503);const body=await r.json();assert.equal(body.devCode,undefined);
    assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  }finally{env.DB.close();}
});
test('本人钱包转账不计入消费与欠款，收款钱包必须同属一人',async()=>{
  const env=envFor(),a=client(env);
  try{
    const alice=await login(a,'alice@test.invalid');await a('book','POST',{});await a('wallets','POST',{name:'DBS'});
    const state=(await a('state')).data,[wa,wb]=state.wallets;
    const data=expense(alice,wa,{kind:'transfer',to_wallet_id:wb.id,split:'payer'});
    assert.equal((await a('entries','POST',data)).status,200);
    const updated=(await a('state')).data;assert.equal(balance(updated.entries,[],alice.id),0);
    assert.equal((await a('entries','POST',{...data,to_wallet_id:wa.id})).status,400);
  }finally{env.DB.close();}
});
