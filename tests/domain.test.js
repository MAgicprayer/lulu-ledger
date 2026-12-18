import test from 'node:test';
import assert from 'node:assert/strict';
import {toCents,balance,report,periodRange,validDate} from '../static/domain.js';
test('金额使用整数分，拒绝负数、指数及三位小数',()=>{
  assert.equal(toCents('0.29'),29);assert.equal(toCents('100.1'),10010);
  for(const x of ['0','-1','1.001','1e3','NaN','1000000.01'])assert.throws(()=>toCents(x));
});
test('平分、单人承担、奇数分、钱包转账与还款',()=>{
  const expenses=[{kind:'expense',cents:10001,payer:'a',split:'equal'}];
  assert.equal(balance(expenses,[],'a'),5000);assert.equal(balance(expenses,[],'b'),-5000);
  expenses.push({kind:'expense',cents:2000,payer:'b',split:'partner'});
  expenses.push({kind:'expense',cents:20000,payer:'b',split:'payer'});
  expenses.push({kind:'transfer',cents:99999,payer:'a',split:'equal'});
  const settlements=[{payer:'b',payee:'a',cents:1000,status:'pending'}];
  assert.equal(balance(expenses,settlements,'a'),3000);
  settlements[0].status='confirmed';assert.equal(balance(expenses,settlements,'a'),2000);assert.equal(balance(expenses,settlements,'b'),-2000);
  expenses[0].cents=20001;assert.equal(balance(expenses,settlements,'a'),7000);
});
test('跨年、闰月、季度边界以及周一开始',()=>{
  assert.deepEqual(periodRange('week','2026-12-12'),{start:'2026-12-07',end:'2026-12-14',last:'2026-12-13'});
  assert.equal(periodRange('month','2024-02-15').last,'2024-02-29');
  assert.equal(periodRange('month','2026-01-31',-1).start,'2025-12-01');
  assert.equal(periodRange('quarter','2026-12-12',1).start,'2027-01-01');
  assert.equal(periodRange('year','2026-12-12',-1).end,'2026-01-01');
  assert.equal(validDate('2026-02-30'),false);assert.equal(validDate('2026-99-99'),false);assert.equal(validDate('2024-02-29'),true);
});
test('报表不包含转账或周期外账单',()=>{
  const rows=[{kind:'expense',date:'2026-12-01',cents:100,category:'奶茶',payer:'a'},{kind:'transfer',date:'2026-12-02',cents:9999},{kind:'expense',date:'2027-01-01',cents:5000}];
  const r=report(rows,'month','2026-12-12');assert.equal(r.total,100);assert.equal(r.rows.length,1);assert.equal(r.byCategory['奶茶'],100);
});
