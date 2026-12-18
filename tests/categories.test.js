import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {createDB} from './d1-adapter.js';
import {categoryItems} from '../static/categories.js';
import {report,today} from '../static/domain.js';
async function setup({joined=true}={}){
 const env={DB:createDB(),AUTH_MODE:'email',AUTH_SECRET:'category-test-secret-at-least-32-characters',LOCAL_DEV:'true',APP_ORIGIN:'http://localhost:8787',ALLOWED_EMAILS:'alice@test.invalid,bob@test.invalid'};
 const client=()=>{let cookie='';return async(path,method='GET',body)=>{const r=await worker.fetch(new Request(env.APP_ORIGIN+'/api/'+path,{method,headers:{Origin:env.APP_ORIGIN,Cookie:cookie,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,data:await r.json()};};};
 const a=client(),b=client();
 for(const [c,email]of [[a,'alice@test.invalid'],[b,'bob@test.invalid']]){const code=(await c('auth/code','POST',{email})).data.devCode;assert.equal((await c('auth/verify','POST',{email,code})).status,200);}
 await a('book','POST',{});
 if(joined){const inv=await a('invite','POST',{email:'bob@test.invalid'});await b('join','POST',{token:new URL(inv.data.url).hash.slice(8)});}
 return {env,a,b};
}
const expense=(s,category,scope='personal')=>({kind:'expense',scope,title:'自定义分类消费',category,amount:'20',date:today(),payer:s.user.id,wallet_id:s.wallets.find(w=>w.user_id===s.user.id).id,split:'payer'});
test('添加共同分类与更换默认emoji可同步；个人分类和图标覆盖仅本人可见',async()=>{
 const {env,a,b}=await setup();try{
  assert.equal((await a('categories','POST',{scope:'shared',name:'宠物',emoji:'🐱'})).status,200);
  assert.equal((await b('state')).data.categories.find(c=>c.name==='宠物').emoji,'🐱');
  assert.equal((await b('categories','PUT',{scope:'shared',name:'宠物',emoji:'🐶'})).status,200);
  assert.equal((await a('state')).data.categories.find(c=>c.name==='宠物').emoji,'🐶');
  await a('categories','POST',{scope:'personal',name:'私密项目',emoji:'💊',owner_key:'shared'});
  await a('categories','PUT',{scope:'personal',name:'吃饭',emoji:'🍣'});
  const sa=(await a('state')).data,sb=(await b('state')).data;
  assert.ok(sa.categories.some(c=>c.name==='私密项目'));assert.ok(!sb.categories.some(c=>c.name==='私密项目'));
  assert.equal(categoryItems(sa.categories,sa.user.id,'personal').find(c=>c.name==='吃饭').emoji,'🍣');
  assert.equal(categoryItems(sa.categories,sa.user.id,'shared').find(c=>c.name==='吃饭').emoji,'🍜');
  assert.equal((await b('categories','PUT',{scope:'personal',name:'私密项目',emoji:'💊'})).status,400);
  assert.equal((await a('entries','POST',expense(sa,'私密项目','shared'))).status,400);
  assert.equal((await a('budgets','PUT',{scope:'shared',period:'month',category:'私密项目',amount:'10'})).status,400);
 }finally{env.DB.close();}
});
test('自定义分类可记账/编辑/设预算/统计；饮品购物内置可用；改emoji保留旧账分类金额',async()=>{
 const {env,a,b}=await setup();try{
  await a('categories','POST',{scope:'shared',name:'订阅',emoji:'🔁'});const s=(await a('state')).data;
  for(const c of ['订阅','饮品','购物'])assert.equal((await a('entries','POST',expense(s,c,'shared'))).status,200);
  assert.equal((await a('budgets','PUT',{scope:'shared',period:'month',category:'订阅',amount:'100'})).status,200);
  assert.equal((await a('budgets','PUT',{scope:'personal',period:'month',category:'订阅',amount:'50'})).status,200);
  let state=(await a('state')).data;const e=state.entries.find(e=>e.category==='订阅');
  await b('categories','PUT',{scope:'shared',name:'订阅',emoji:'📱'});
  assert.equal((await a('entries/'+e.id,'PUT',{...expense(s,'订阅','shared'),revision:e.revision,amount:'22'})).status,200);
  state=(await a('state')).data;assert.equal(state.entries.find(row=>row.id===e.id)?.category,'订阅');
  assert.equal(report(state.entries,'month',today()).byCategory['订阅'],2200);
  assert.equal(state.budgets.find(b=>b.category==='订阅'&&b.owner_key==='shared').cents,10000);
 }finally{env.DB.close();}
});
test('拒绝空/保留/超长分类、重复分类和无效emoji；同名分类不能跨账本串用',async()=>{
 const {env,a,b}=await setup({joined:false});try{
  for(const name of ['','全部','钱包转账','x'.repeat(21),'a\u202eb'])assert.equal((await a('categories','POST',{name,emoji:'🐱'})).status,400);
  assert.equal((await a('categories','POST',{name:'运动',emoji:'<script>'})).status,400);
  assert.equal((await a('categories','POST',{name:'饮品',emoji:'🥤'})).status,409);
  assert.equal((await a('categories','POST',{name:'Gym',emoji:'🏋️'})).status,200);
  assert.equal((await a('categories','POST',{name:'gym',emoji:'🏃'})).status,409);
  await b('book','POST',{});const sb=(await b('state')).data;assert.deepEqual(sb.categories,[]);
  assert.equal((await b('entries','POST',expense(sb,'Gym'))).status,400);
  assert.equal((await b('categories','PUT',{scope:'shared',name:'Gym',emoji:'🏃'})).status,400);
 }finally{env.DB.close();}
});
test('加入新共同账本不搬动原分类、图标与使用顺序；原个人账本仍可私密使用',async()=>{
 const {env,a,b}=await setup({joined:false});try{
  await b('book','POST',{});await b('categories','POST',{scope:'personal',name:'运动',emoji:'🏃'});await b('categories','POST',{scope:'shared',name:'咖啡',emoji:'☕'});
  const before=(await b('state')).data;await b('entries','POST',expense(before,'运动'));await b('categories','DELETE',{scope:'personal',name:'运动'});
  const inv=await a('invite','POST',{email:'bob@test.invalid'});const joined=await b('join','POST',{token:new URL(inv.data.url).hash.slice(8)});assert.equal(joined.status,200);
  const ownId=before.book.book_id,own=(await b('state?book='+ownId)).data,shared=(await b('state?book='+joined.data.bookId)).data,sa=(await a('state')).data;
  assert.ok(own.categories.some(c=>c.name==='运动'));assert.ok(own.categories.some(c=>c.name==='咖啡'));assert.ok(own.categoryUsage.some(c=>c.name==='运动'));
  assert.ok(!categoryItems(own.categories,own.user.id).some(c=>c.name==='运动'));assert.equal(own.entries[0].category,'运动');
  assert.deepEqual(shared.categories,[]);assert.deepEqual(shared.entries,[]);assert.deepEqual(shared.categoryUsage,[]);assert.ok(!sa.categories.some(c=>c.name==='运动'||c.name==='咖啡'));
  assert.equal((await b('entries/'+own.entries[0].id+'?book='+ownId,'PUT',{...expense(own,'运动'),revision:1})).status,200);
  assert.equal((await a('state?book='+ownId)).status,404);
 }finally{env.DB.close();}
});

test('分类列表按归属合并默认/自定义图标，不泄露其他用户个人分类',()=>{
 const records=[{name:'宠物',emoji:'🐱',owner_key:'shared'},{name:'吃饭',emoji:'🍣',owner_key:'a'},{name:'运动',emoji:'🏃',owner_key:'a'},{name:'私密',emoji:'💊',owner_key:'b'}];
 const mine=categoryItems(records,'a','personal'),shared=categoryItems(records,'a','shared');
 assert.equal(mine.find(c=>c.name==='吃饭').emoji,'🍣');assert.ok(mine.some(c=>c.name==='运动'));assert.ok(!mine.some(c=>c.name==='私密'));
 assert.equal(shared.find(c=>c.name==='吃饭').emoji,'🍜');assert.ok(!shared.some(c=>c.name==='运动'));assert.ok(shared.some(c=>c.name==='饮品'));assert.ok(shared.some(c=>c.name==='购物'));assert.ok(!shared.some(c=>c.name==='奶茶'));
});

test('旧版页面发送奶茶分类时保存为饮品，避免升级时出现重复分类',async()=>{
 const {env,a}=await setup();try{const s=(await a('state')).data;assert.equal((await a('entries','POST',expense(s,'奶茶'))).status,200);assert.equal((await a('state')).data.entries[0].category,'饮品');
 assert.equal((await a('budgets','PUT',{scope:'personal',period:'month',category:'奶茶',amount:'40'})).status,200);assert.equal((await a('state')).data.budgets[0].category,'饮品');}finally{env.DB.close();}
});

test('删除共同默认分类可恢复；历史账单和预算保留且可编辑，新账/新预算禁止使用',async()=>{
 const {env,a,b}=await setup();try{
  const s=(await a('state')).data;await a('entries','POST',expense(s,'住房','shared'));await a('budgets','PUT',{scope:'shared',period:'month',category:'住房',amount:'100'});
  await b('categories','PUT',{scope:'personal',name:'住房',emoji:'🏨'});
  assert.equal((await a('categories','DELETE',{scope:'shared',name:'住房'})).status,200);
  const mine=(await a('state')).data,other=(await b('state')).data;
  assert.ok(!categoryItems(mine.categories,mine.user.id,'shared').some(c=>c.name==='住房'));
  assert.ok(!categoryItems(other.categories,other.user.id,'personal').some(c=>c.name==='住房'));
  const old=mine.entries[0];assert.equal(old.category,'住房');assert.equal(old.cents,2000);assert.equal(mine.budgets[0].cents,10000);
  assert.equal((await a('entries','POST',expense(s,'住房','shared'))).status,400);
  assert.equal((await a('entries/'+old.id,'PUT',{...expense(s,'住房','shared'),revision:old.revision,amount:'21'})).status,200);
  assert.equal((await a('budgets','PUT',{scope:'shared',period:'month',category:'住房',amount:'120'})).status,200);
  assert.equal((await a('budgets','PUT',{scope:'personal',period:'month',category:'住房',amount:'120'})).status,400);
  assert.equal((await b('categories','PATCH',{scope:'shared',name:'住房'})).status,200);
  assert.equal((await a('entries','POST',expense(s,'住房','shared'))).status,200);
 }finally{env.DB.close();}
});
test('删除个人分类仅影响自己；已删除分类不会被换图标或重复添加意外恢复',async()=>{
 const {env,a,b}=await setup();try{
  await a('categories','POST',{scope:'personal',name:'私密宠物',emoji:'🐱'});
  assert.equal((await b('categories','DELETE',{scope:'personal',name:'私密宠物'})).status,400);
  await a('categories','DELETE',{scope:'personal',name:'私密宠物'});await a('categories','PUT',{scope:'personal',name:'私密宠物',emoji:'🐶'});
  const mine=(await a('state')).data;assert.ok(!categoryItems(mine.categories,mine.user.id).some(c=>c.name==='私密宠物'));
  assert.equal((await a('categories','POST',{scope:'personal',name:'私密宠物',emoji:'🐶'})).status,409);
  await a('categories','DELETE',{scope:'personal',name:'饮品'});const other=(await b('state')).data;
  assert.ok(categoryItems(other.categories,other.user.id).some(c=>c.name==='饮品'));
  assert.equal((await a('categories','PATCH',{scope:'personal',name:'私密宠物'})).status,200);
  assert.ok(categoryItems((await a('state')).data.categories,mine.user.id).some(c=>c.name==='私密宠物'));
 }finally{env.DB.close();}
});
test('全部默认分类删除后仍能添加新分类并记账',async()=>{
 const {env,a}=await setup();try{
  let s=(await a('state')).data;
  for(const c of categoryItems(s.categories,s.user.id))assert.equal((await a('categories','DELETE',{scope:'personal',name:c.name})).status,200);
  s=(await a('state')).data;assert.equal(categoryItems(s.categories,s.user.id).length,0);
  assert.equal((await a('categories','POST',{scope:'personal',name:'新的日常',emoji:'⭐'})).status,200);
  s=(await a('state')).data;assert.deepEqual(categoryItems(s.categories,s.user.id).map(c=>c.name),['新的日常']);
  assert.equal((await a('entries','POST',expense(s,'新的日常'))).status,200);
 }finally{env.DB.close();}
});
test('最近使用按保存顺序而非账单日期；编辑也更新；冲突/失败不更新，对方记录不影响自己排序',async()=>{
 const {env,a,b}=await setup();try{
  const s=(await a('state')).data;
  await a('entries','POST',expense(s,'饮品','shared'));await a('entries','POST',{...expense(s,'购物','shared'),date:'2000-01-01'});
  let mine=(await a('state')).data;assert.equal(categoryItems(mine.categories,mine.user.id,'personal',{usage:mine.categoryUsage})[0].name,'购物');
  assert.deepEqual((await b('state')).data.categoryUsage,[]);
  const drink=mine.entries.find(e=>e.category==='饮品');
  await a('entries/'+drink.id,'PUT',{...expense(s,'饮品','shared'),revision:drink.revision});
  mine=(await a('state')).data;assert.equal(categoryItems(mine.categories,mine.user.id,'personal',{usage:mine.categoryUsage})[0].name,'饮品');
  const before=mine.categoryUsage;
  assert.equal((await a('entries/'+drink.id,'PUT',{...expense(s,'住房','shared'),revision:drink.revision})).status,409);
  assert.deepEqual((await a('state')).data.categoryUsage,before);
  const sb=(await b('state')).data;await b('entries','POST',expense(sb,'交通','shared'));
  assert.ok(!(await a('state')).data.categoryUsage.some(c=>c.name==='交通'));
  assert.equal(categoryItems(sb.categories,sb.user.id,'personal',{usage:(await b('state')).data.categoryUsage})[0].name,'交通');
 }finally{env.DB.close();}
});
