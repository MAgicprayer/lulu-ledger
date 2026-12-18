import test from 'node:test';
import assert from 'node:assert/strict';
import {supportedCurrencies,currencyInfo,formatMoney,parseAmount,amountInput} from '../static/currency.js';

test('币种定义包含0位/2位小数，未知或异常币种不能被默认为SGD',()=>{
  assert.equal(currencyInfo().code,'SGD');assert.equal(currencyInfo('jpy').code,'JPY');
  for(const code of ['JPY','KRW','VND'])assert.equal(currencyInfo(code).digits,0);
  for(const code of ['SGD','CNY','USD','EUR','GBP','MYR','THB','HKD','TWD','AUD','CAD','IDR'])assert.equal(currencyInfo(code).digits,2);
  for(const code of ['XYZ','',null,123,' SGD ','__proto__','constructor'])assert.throws(()=>currencyInfo(code));
  assert.equal(Object.isFrozen(supportedCurrencies),true);assert.equal(Object.isFrozen(currencyInfo()),true);
});
test('金额解析使用最小货币单位，支持日元整数和新币小数，保持精确往返',()=>{
  assert.equal(parseAmount('0.29'),29);assert.equal(parseAmount('100.1','CNY'),10010);
  assert.equal(parseAmount('12345','JPY'),12345);assert.equal(parseAmount('1000000','VND'),1000000);
  for(const code of ['SGD','CNY','JPY','KRW','VND']){
    const amounts=currencyInfo(code).digits?[1,29,10001,100000000]:[1,29,10001,1000000];
    for(const minor of amounts)assert.equal(parseAmount(amountInput(minor,code),code),minor);
  }
});
test('拒绝非十进制字符串、零负数、超额金额和币种不支持的小数位',()=>{
  for(const input of ['0','0.00','-1','+1','1e3','NaN','Infinity','1.001','1000000.01','1.',' 1','1 ','1,000',1,{},null])assert.throws(()=>parseAmount(input,'SGD'));
  for(const input of ['1.0','1.00','0','1000001','0.01'])assert.throws(()=>parseAmount(input,'JPY'));
  assert.equal(parseAmount('1000000.00','SGD'),100000000);
  assert.equal(parseAmount('1000000','JPY'),1000000);
});
test('显示保留SGD格式，其他币种明确标注代码，汇总大数与负数不会丢失最小单位',()=>{
  assert.equal(formatMoney(10001),'S$100.01');assert.equal(formatMoney(0),'S$0.00');assert.equal(formatMoney(-1),'-S$0.01');
  assert.equal(formatMoney(12345,'JPY'),'JPY 12,345');assert.equal(formatMoney(10001,'CNY'),'CNY 100.01');
  assert.equal(amountInput(10001,'CNY'),'100.01');assert.equal(amountInput(12345,'JPY'),'12345');
  assert.equal(amountInput(-1,'SGD'),'-0.01');assert.equal(amountInput(0,'JPY'),'0');
  assert.equal(amountInput(Number.MAX_SAFE_INTEGER,'SGD'),'90071992547409.91');
  assert.equal(formatMoney(Number.MAX_SAFE_INTEGER,'SGD'),'S$90,071,992,547,409.91');
  for(const minor of [1.1,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,'100']){
    assert.throws(()=>formatMoney(minor,'SGD'));assert.throws(()=>amountInput(minor,'JPY'));
  }
});

test('跨币种以十进制汇率换算，按目标最小单位四舍五入',async()=>{
 const {convertMinor}=await import('../static/currency.js');
 assert.equal(convertMinor(1500,'JPY','SGD','0.0088'),1320);
 assert.equal(convertMinor(100,'SGD','JPY','150'),150);
 assert.equal(convertMinor(1,'JPY','SGD','0.005'),1);
 assert.equal(convertMinor(125,'SGD','USD','0.1'),13);
 for(const rate of ['0','-1','1e-3','NaN','0.1234567890123456789','1000000001',0.1])assert.throws(()=>convertMinor(100,'SGD','USD',rate));
 assert.throws(()=>convertMinor(1,'JPY','SGD','0.000001'));
 assert.throws(()=>convertMinor(100000000,'SGD','USD','2'));
});
