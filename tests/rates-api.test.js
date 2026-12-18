import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {createDB} from './d1-adapter.js';

const day='2026-12-13';
function client(env){let cookie='';return async(path,method='GET',body)=>{
 const response=await worker.fetch(new Request(new URL('/api/'+path,env.APP_ORIGIN),{method,headers:{Origin:env.APP_ORIGIN,Cookie:cookie,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);
 if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];
 return {status:response.status,data:await response.json()};
};}
async function setup(){
 const env={DB:createDB(),AUTH_MODE:'email',AUTH_SECRET:'rates-api-test-secret-at-least-32-characters',LOCAL_DEV:'true',APP_ORIGIN:'http://localhost:8787',ALLOWED_EMAILS:'alice@test.invalid,bob@test.invalid'};
 const a=client(env),b=client(env),anonymous=client(env);
 for(const [c,email] of [[a,'alice@test.invalid'],[b,'bob@test.invalid']]){const code=(await c('auth/code','POST',{email})).data.devCode;assert.equal((await c('auth/verify','POST',{email,code})).status,200);}
 const sgd=(await a('book','POST',{name:'日常',currency:'SGD'})).data.bookId;
 const jpy=(await a('book','POST',{name:'日元旅行',currency:'JPY'})).data.bookId;
 const privateBook=(await b('book','POST',{name:'另一人的账本',currency:'JPY'})).data.bookId;
 return {env,a,anonymous,sgd,jpy,privateBook};
}
function rates(book,from='SGD',date=day){return 'rates?'+new URLSearchParams({book,from,date});}

test('参考汇率API按所选账本确定本位币，同币种返回完整元数据且不联网',async t=>{
 const {env,a,sgd,jpy}=await setup();try{
  let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;assert.fail('同币种不应调用外部汇率服务');});
  for(const [book,currency] of [[sgd,'SGD'],[jpy,'JPY']]){
   const result=await a(rates(book,currency.toLowerCase()));assert.equal(result.status,200);
   assert.deepEqual(result.data,{from:currency,to:currency,rate:'1',date:day,source:'Frankfurter'});
  }
  const legacy=await a('rates?'+new URLSearchParams({from:'SGD',date:day}));assert.equal(legacy.status,200);assert.equal(legacy.data.to,'SGD');assert.equal(legacy.data.rate,'1');
  assert.equal(calls,0);
 }finally{env.DB.close();}
});

test('参考汇率API要求登录和账本权限，拒绝重复账本选择器',async t=>{
 const {env,a,anonymous,sgd,jpy,privateBook}=await setup();try{
  let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;assert.fail('权限校验失败前不应联网');});
  assert.equal((await anonymous(rates(sgd))).status,401);
  assert.equal((await a(rates(privateBook,'JPY'))).status,404);
  assert.equal((await a(rates('missing-book'))).status,404);
  assert.equal((await a(rates(''))).status,404);
  assert.equal((await a(rates(sgd)+'&book='+encodeURIComponent(jpy))).status,400);
  assert.equal(calls,0);
 }finally{env.DB.close();}
});

test('参考汇率API在联网前验证币种、日期及未来日期',async t=>{
 const {env,a,sgd}=await setup();try{
  let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;assert.fail('无效参数不应发送到外部服务');});
  for(const query of [
   {date:day},{from:'SGD'},{from:'BTC',date:day},{from:'SGD',date:'2026-02-30'},{from:'SGD',date:'2026-2-01'},{from:'SGD',date:'2100-12-31'},{from:'SGD',date:day+'&amount=100'}
  ])assert.equal((await a('rates?'+new URLSearchParams({book:sgd,...query}))).status,400,JSON.stringify(query));
  assert.equal(calls,0);
 }finally{env.DB.close();}
});
