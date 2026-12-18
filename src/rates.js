import {currencyInfo} from '../static/currency.js';

const provider='https://api.frankfurter.dev';
const timeoutMs=6000,cacheTtlMs=24*60*60*1000,cacheLimit=256;
const cache=new Map();
const unavailable='暂时无法获取这一天的参考汇率，请稍后重试或手动填写';

function validDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const parsed=new Date(value+'T00:00:00.000Z');
  return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
}

// Expand scientific notation, then round at the conversion helper's 18-place limit.
function decimalRate(value){
  const [mantissa,exponent='0']=String(value).toLowerCase().split('e');
  const [integer,fraction='']=mantissa.split('.'),digits=integer+fraction;
  const point=integer.length+Number(exponent);
  const expanded=point<=0?'0.'+'0'.repeat(-point)+digits:point>=digits.length?digits+'0'.repeat(point-digits.length):digits.slice(0,point)+'.'+digits.slice(point);
  let [whole,places='']=expanded.split('.');
  if(places.length>18){
    const rounded=(BigInt(whole+places.slice(0,18))+(places[18]>='5'?1n:0n)).toString().padStart(19,'0');
    whole=rounded.slice(0,-18);places=rounded.slice(-18);
  }
  places=places.replace(/0+$/,'');
  return whole+(places?'.'+places:'');
}

export async function getReferenceRate(from,to,date,options={}){
  if(typeof from!=='string'||typeof to!=='string')throw new Error('请选择支持的币种');
  from=currencyInfo(from).code;to=currencyInfo(to).code;
  if(!validDate(date))throw new Error('汇率日期需为有效的 YYYY-MM-DD 日期');
  if(from===to)return {from,to,rate:'1',date,source:'Frankfurter'};
  const {fetcher=globalThis.fetch}=options,cacheable=!Object.hasOwn(options,'fetcher');
  const key=from+'/'+to+'/'+date,cached=cacheable?cache.get(key):null;
  if(cached&&cached.expires>Date.now())return {...cached.value};
  if(cached)cache.delete(key);
  const controller=new AbortController();let timer;
  try{
    const request=(async()=>{
      const url=new URL('/v2/rate/'+from.toLowerCase()+'/'+to.toLowerCase(),provider);
      url.searchParams.set('date',date);
      const response=await fetcher(url.toString(),{headers:{Accept:'application/json'},signal:controller.signal,redirect:'error'});
      if(!response.ok)throw new Error(unavailable);
      const value=await response.json();
      if(!value||Array.isArray(value)||typeof value.base!=='string'||value.base.toUpperCase()!==from||typeof value.quote!=='string'||value.quote.toUpperCase()!==to||!validDate(value.date)||value.date>date||typeof value.rate!=='number'||!Number.isFinite(value.rate)||value.rate<1e-9||value.rate>1e9)throw new Error(unavailable);
      return {from,to,rate:decimalRate(value.rate),date:value.date,source:'Frankfurter'};
    })();
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error(unavailable));},timeoutMs);});
    const value=await Promise.race([request,timeout]);
    if(cacheable){
      if(cache.size>=cacheLimit)cache.delete(cache.keys().next().value);
      cache.set(key,{value:Object.freeze({...value}),expires:Date.now()+cacheTtlMs});
    }
    return value;
  }catch{throw new Error(unavailable);}
  finally{clearTimeout(timer);}
}
