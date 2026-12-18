import test from 'node:test';
import assert from 'node:assert/strict';
import {createLuluPicker,luluPools} from '../static/lulu.js';
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};};
test('打开随机选图，同次访问反复渲染和同步不变',()=>{
 let calls=0;const p=createLuluPicker({storage:memory(),random:n=>{calls++;return n-1;}});
 const first=p.pick('home-personal');for(let i=0;i<30;i++)assert.equal(p.pick('home-personal'),first);assert.equal(calls,1);
});
test('重开页面或刷新时避免立即重复，且各页面使用自己的候选池',()=>{
 const storage=memory();
 for(const context of Object.keys(luluPools)){
  const a=createLuluPicker({storage,random:()=>0}),first=a.pick(context);assert.ok(luluPools[context].includes(first));
  a.reset(context);const second=a.pick(context);assert.notEqual(second,first);
  const b=createLuluPicker({storage,random:()=>0});assert.notEqual(b.pick(context),second);
 }
});
test('存储不可用时仍能打开，不保存任何账单信息',()=>{
 const writes=[],p=createLuluPicker({storage:{getItem(){throw Error('blocked');},setItem(k,v){writes.push([k,v]);throw Error('blocked');}},random:()=>0});
 assert.ok(luluPools['home-shared'].includes(p.pick('home-shared')));assert.equal(writes.length,1);assert.equal(writes[0][0],'lulu-mascot-v1:home-shared');assert.equal(typeof writes[0][1],'string');
 const first=p.pick('home-shared');p.reset('home');assert.notEqual(p.pick('home-shared'),first);
});
