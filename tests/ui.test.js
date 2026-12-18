import test from 'node:test';
import assert from 'node:assert/strict';
import {luluPools} from '../static/lulu.js';
const assertPool=(html,key)=>assert.ok(luluPools[key].some(name=>html.includes('/assets/lulu-'+name+'.png')),key+' image missing');

test('页面启动后示例可交互：我的/共同切换、个人承担额和不同页面角色素材',async()=>{
 const listeners=new Map(),nodes=new Map(),stash={};
 for(const key of ['document','window','location','history','sessionStorage','fetch','setInterval','setTimeout'])stash[key]=globalThis[key];
 const node=()=>({innerHTML:'',textContent:'',open:false,classList:{add(){},remove(){}},addEventListener(){},close(){}});
 for(const key of ['#app','#modal','#toast','#auth-error'])nodes.set(key,node());
 globalThis.document={querySelector:s=>nodes.get(s),addEventListener:(event,callback)=>listeners.set(event,callback),hidden:false};
 globalThis.window={addEventListener(){},scrollTo(){}};globalThis.location={hash:'',pathname:'/'};globalThis.history={replaceState(){}};
 globalThis.sessionStorage={getItem(){return null;},setItem(){},removeItem(){}};
 globalThis.fetch=async()=>Response.json({error:'请先登录'},{status:401});globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;
 async function click(type,value){const attribute={'action':'data-action','view':'data-view','page':'data-page'}[type],target={dataset:{[type]:value},disabled:false};await listeners.get('click')({target:{closest:s=>s===`[${attribute}]`?target:null}});}
 try{
  await import('../static/app.js');assert.match(nodes.get('#app').innerHTML,/噜噜等你好久啦/);assert.ok(listeners.has('submit'));
  await click('action','demo');let html=nodes.get('#app').innerHTML;
  assert.match(html,/本期我的总开销/);assert.match(html,/\$150\.80/);assert.match(html,/\$40\.00/);assert.match(html,/\$110\.80/);assertPool(html,'home-personal');
  await click('view','shared');html=nodes.get('#app').innerHTML;assert.match(html,/本期共同开销/);assert.match(html,/\$221\.60/);assert.doesNotMatch(html,/午后的抹茶拿铁/);assertPool(html,'home-shared');
  await click('page','entries');assertPool(nodes.get('#app').innerHTML,'entries');
  await click('page','budgets');assertPool(nodes.get('#app').innerHTML,'budgets');
  assert.match(nodes.get('#app').innerHTML,/data-action="budget"/);
  for(const value of ['week','quarter','year']){listeners.get('change')({target:{id:'period',value}});html=nodes.get('#app').innerHTML;assert.match(html,/花钱的节奏/);assert.match(html,/小日常的组成/);assert.doesNotMatch(html,/data-action="budget"/);}
  await click('page','home');assert.doesNotMatch(nodes.get('#app').innerHTML,/class="card budget-overview"/);
  listeners.get('change')({target:{id:'period',value:'month'}});assert.match(nodes.get('#app').innerHTML,/class="card budget-overview"/);
  await click('page','settings');assert.match(nodes.get('#app').innerHTML,/2\.0 计划中/);assert.match(nodes.get('#app').innerHTML,/当前尚未连接邮箱/);
  await click('action','demo-user');await click('view','personal');await click('page','entries');html=nodes.get('#app').innerHTML;assert.doesNotMatch(html,/午后的抹茶拿铁/);assert.match(html,/自己的午饭/);
 }finally{for(const [key,value]of Object.entries(stash))globalThis[key]=value;}
});
