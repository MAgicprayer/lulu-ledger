import test from 'node:test';
import assert from 'node:assert/strict';
import {getReferenceRate} from '../src/rates.js';

const day='2026-12-13';
const record=(extra={})=>({date:'2026-12-11',base:'JPY',quote:'SGD',rate:0.008,...extra});
const response=value=>({ok:true,json:async()=>value});

test('按指定历史日期请求固定官方地址，只发送币种与日期',async()=>{
  let calls=0;
  const result=await getReferenceRate('jpy','SGD',day,{fetcher:async(url,options)=>{
    calls++;const target=new URL(url);
    assert.equal(target.origin,'https://api.frankfurter.dev');assert.equal(target.pathname,'/v2/rate/jpy/sgd');
    assert.deepEqual([...target.searchParams],[['date',day]]);assert.equal(target.username,'');assert.equal(target.password,'');
    assert.deepEqual(options.headers,{Accept:'application/json'});assert.equal(options.redirect,'error');assert.ok(options.signal instanceof AbortSignal);
    return response(record());
  }});
  assert.equal(calls,1);
  assert.deepEqual(result,{from:'JPY',to:'SGD',rate:'0.008',date:'2026-12-11',source:'Frankfurter'});
});

test('科学计数汇率展开为最多18位小数，不产生二进制尾数',async()=>{
  for(const [rate,expected] of [[0.1,'0.1'],[1e-9,'0.000000001'],[1.2345678901234567e-9,'0.00000000123456789'],[0.00012345678901234567,'0.000123456789012346'],[1e9,'1000000000']]){
    const result=await getReferenceRate('JPY','SGD',day,{fetcher:async()=>response(record({rate}))});
    assert.equal(result.rate,expected);assert.match(result.rate,/^\d+(?:\.\d{1,18})?$/);
  }
});

test('同币种返回1且不联网；无效币种和无效日期在请求前被拒绝',async()=>{
  const fetcher=async()=>{assert.fail('不应请求网络');};
  assert.deepEqual(await getReferenceRate('sgd','SGD',day,{fetcher}),{from:'SGD',to:'SGD',rate:'1',date:day,source:'Frankfurter'});
  for(const [from,to,date] of [[undefined,'SGD',day],['JPY',undefined,day],['BTC','SGD',day],['JPY','https://other.invalid',day],['JPY','SGD','2026-02-30'],['JPY','SGD','2026-2-01'],['JPY','SGD',null],['JPY','SGD','2026-12-13&amount=100']])await assert.rejects(getReferenceRate(from,to,date,{fetcher}));
});

test('拒绝错误币对、未来/无效日期、异常金额和非对象响应',async()=>{
  const malformed=[null,[],{},record({base:'USD'}),record({quote:'CNY'}),record({date:'2026-12-14'}),record({date:'2026-02-30'}),record({date:'2026-12-11T00:00:00Z'})];
  for(const rate of [0,-1,NaN,Infinity,1e-10,1e9+1,'0.008',true,null])malformed.push(record({rate}));
  for(const value of malformed)await assert.rejects(getReferenceRate('JPY','SGD',day,{fetcher:async()=>response(value)}),/参考汇率/);
});

test('历史查询失败只报错，不回退到今天，也不缓存失败或注入的fetcher',async()=>{
  for(const failure of [async()=>{throw new Error('offline');},async()=>({ok:false,status:404}),async()=>({ok:true,json:async()=>{throw new SyntaxError('bad JSON');}})]){
    let calls=0;
    await assert.rejects(getReferenceRate('JPY','SGD','2001-01-01',{fetcher:async(url)=>{calls++;assert.equal(new URL(url).searchParams.get('date'),'2001-01-01');return failure();}}),/参考汇率/);
    assert.equal(calls,1);
  }
  const first=await getReferenceRate('JPY','SGD',day,{fetcher:async()=>response(record({rate:0.008}))});
  const second=await getReferenceRate('JPY','SGD',day,{fetcher:async()=>response(record({rate:0.009}))});
  assert.equal(first.rate,'0.008');assert.equal(second.rate,'0.009');
});

for(const stage of ['fetch','json'])test(`${stage}阶段阻塞最多等待6秒，并中止请求`,async t=>{
  t.mock.timers.enable({apis:['setTimeout']});let signal;
  const pending=getReferenceRate('JPY','SGD',day,{fetcher:async(_url,options)=>{
    signal=options.signal;
    if(stage==='fetch')return new Promise(()=>{});
    return {ok:true,json:()=>new Promise(()=>{})};
  }});
  const rejection=assert.rejects(pending,/参考汇率/);
  t.mock.timers.tick(6000);await rejection;assert.equal(signal.aborted,true);
});

test('默认fetch按币对和日期缓存24小时，返回副本，最多保留256项',async t=>{
  let clock=Date.now(),calls=0;
  t.mock.method(Date,'now',()=>clock);
  t.mock.method(globalThis,'fetch',async url=>{
    calls++;const target=new URL(url),[,base,quote]=target.pathname.split('/').slice(2);
    return response({base:base.toUpperCase(),quote:quote.toUpperCase(),date:target.searchParams.get('date'),rate:0.008});
  });
  const first=await getReferenceRate('JPY','SGD',day);first.rate='changed';
  assert.equal((await getReferenceRate('JPY','SGD',day)).rate,'0.008');assert.equal(calls,1);
  await getReferenceRate('SGD','JPY',day);assert.equal(calls,2);
  clock+=24*60*60*1000+1;await getReferenceRate('JPY','SGD',day);assert.equal(calls,3);
  for(let index=0;index<256;index++)await getReferenceRate('JPY','SGD',new Date(Date.UTC(2020,0,index+1)).toISOString().slice(0,10));
  const before=calls;await getReferenceRate('JPY','SGD',day);assert.equal(calls,before+1);
});
