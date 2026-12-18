// Amounts stay integers in the currency's smallest unit; FX uses decimal strings.
export const supportedCurrencies=Object.freeze([
  {code:'SGD',name:'新加坡元',digits:2},
  {code:'CNY',name:'人民币',digits:2},
  {code:'JPY',name:'日元',digits:0},
  {code:'USD',name:'美元',digits:2},
  {code:'EUR',name:'欧元',digits:2},
  {code:'GBP',name:'英镑',digits:2},
  {code:'MYR',name:'马来西亚林吉特',digits:2},
  {code:'THB',name:'泰铢',digits:2},
  {code:'HKD',name:'港元',digits:2},
  {code:'TWD',name:'新台币',digits:2},
  {code:'KRW',name:'韩元',digits:0},
  {code:'AUD',name:'澳元',digits:2},
  {code:'CAD',name:'加拿大元',digits:2},
  {code:'IDR',name:'印尼盾',digits:2},
  {code:'VND',name:'越南盾',digits:0}
].map(currency=>Object.freeze(currency)));
const currencies=Object.freeze(Object.fromEntries(supportedCurrencies.map(currency=>[currency.code,currency])));
const maxMajorAmount=1000000;

export function currencyInfo(code='SGD'){
  if(typeof code!=='string'||!Object.hasOwn(currencies,code.toUpperCase()))throw new Error('请选择支持的币种');
  return currencies[code.toUpperCase()];
}
function integerParts(minor,code){
  const currency=currencyInfo(code);
  if(!Number.isSafeInteger(minor))throw new Error('金额必须为安全整数（最小货币单位）');
  const digits=String(Math.abs(minor)).padStart(currency.digits+1,'0');
  const whole=currency.digits?digits.slice(0,-currency.digits):digits;
  const fraction=currency.digits?digits.slice(-currency.digits):'';
  return {currency,negative:minor<0,whole,fraction};
}
export function amountInput(minor,code='SGD'){
  const {negative,whole,fraction}=integerParts(minor,code);
  return (negative?'-':'')+whole+(fraction?'.'+fraction:'');
}
export function formatMoney(minor,code='SGD'){
  const {currency,negative,whole,fraction}=integerParts(minor,code);
  const prefix=currency.code==='SGD'?'S$':currency.code+' ';
  // Group strings directly, avoiding loss of cents from floating-point division.
  return (negative?'-':'')+prefix+whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(fraction?'.'+fraction:'');
}
export function parseAmount(value,code='SGD'){
  const currency=currencyInfo(code),factor=10**currency.digits;
  const pattern=currency.digits?/^\d+(?:\.\d{1,2})?$/:/^\d+$/;
  if(typeof value!=='string'||value.length>64||!pattern.test(value))throw new Error(currency.digits?`${currency.code} 金额需为正数，最多两位小数`:`${currency.code} 金额需为正整数`);
  const [wholeText,fractionText='']=value.split('.');
  const whole=Number(wholeText),minor=whole*factor+Number(fractionText.padEnd(currency.digits,'0'));
  if(!Number.isSafeInteger(whole)||!Number.isSafeInteger(minor)||minor<=0||minor>maxMajorAmount*factor)throw new Error(`金额需在 ${currency.digits?'0.01':'1'} 至 1,000,000 ${currency.code} 之间`);
  return minor;
}
// Rates are decimal strings: round once, in the target currency's smallest unit.
export function convertMinor(minor,from,to,rate){
 const source=currencyInfo(from),target=currencyInfo(to);
 if(!Number.isSafeInteger(minor)||minor<=0)throw new Error('请输入有效原币金额');
 if(typeof rate!=='string'||rate.length>40||!/^\d+(?:\.\d{1,18})?$/.test(rate))throw new Error('汇率需为正数，最多18位小数');
 const [whole,fraction='']=rate.split('.'),numerator=BigInt(whole+fraction),scale=10n**BigInt(fraction.length);
 if(numerator<=0n||numerator>1000000000n*scale)throw new Error('汇率需大于0且不超过1,000,000,000');
 const top=BigInt(minor)*numerator*10n**BigInt(target.digits),bottom=scale*10n**BigInt(source.digits),rounded=(top+bottom/2n)/bottom;
 if(rounded<=0n||rounded>1000000n*10n**BigInt(target.digits))throw new Error('换算金额需大于0且不超过1,000,000');
 return Number(rounded);
}
