import {formatMoney,parseAmount} from './currency.js';
export const categories = ['吃饭','饮品','购物','日用品','交通','娱乐','旅行','住房','其他'];
export const periodNames = {week:'每周',month:'每月',quarter:'每季度',year:'每年'};
export function money(minor,currency='SGD'){return formatMoney(minor,currency);}
export function toCents(value,currency='SGD'){return parseAmount(String(value),currency);}
export function today() { return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); }
export function validDate(s) {const d=new Date(s+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(s) && Number(s.slice(0,4))>=2000 && Number(s.slice(0,4))<=2100 && !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10)===s;}
export function periodRange(type, anchor=today(), offset=0) {
  const d=new Date(anchor+'T00:00:00Z');
  if(type==='week') { d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7)+offset*7); }
  else {d.setUTCDate(1); if(type==='month')d.setUTCMonth(d.getUTCMonth()+offset); else if(type==='quarter')d.setUTCMonth(Math.floor(d.getUTCMonth()/3)*3+offset*3);else if(type==='year'){d.setUTCMonth(0);d.setUTCFullYear(d.getUTCFullYear()+offset);}else throw new Error('周期无效');}
  const start=d.toISOString().slice(0,10);
  if(type==='week')d.setUTCDate(d.getUTCDate()+7);else if(type==='month')d.setUTCMonth(d.getUTCMonth()+1);else if(type==='quarter')d.setUTCMonth(d.getUTCMonth()+3);else d.setUTCFullYear(d.getUTCFullYear()+1);
  const end=d.toISOString().slice(0,10); d.setUTCDate(d.getUTCDate()-1);
  return {start,end,last:d.toISOString().slice(0,10)};
}
// Positive balance means partner owes this member. Odd cents stay with payer.
export function balance(entries, settlements, memberId) {
  let cents=0;
  for(const e of entries) {
    if(e.kind!=='expense'||e.scope==='personal')continue;
    const debt=e.split==='equal'?Math.floor(e.cents/2):e.split==='partner'?e.cents:0;
    cents += e.payer===memberId ? debt : -debt;
  }
  for(const s of settlements) if(s.status==='confirmed') cents+=s.payer===memberId?s.cents:-s.cents;
  return cents;
}
export function report(entries,period,anchor=today(),offset=0) {
  const range=periodRange(period,anchor,offset);
  const rows=entries.filter(e=>e.kind==='expense'&&e.date>=range.start&&e.date<range.end);
  const total=rows.reduce((n,e)=>n+e.cents,0), byCategory={}, byPayer={}, byDate={};
  for(const e of rows) {byCategory[e.category]=(byCategory[e.category]||0)+e.cents;byPayer[e.payer]=(byPayer[e.payer]||0)+e.cents;byDate[e.date]=(byDate[e.date]||0)+e.cents;}
  return {...range,rows,total,byCategory,byPayer,byDate};
}

// Financial ownership is independent from who paid. Receipts are not duplicated.
export function personalShare(entry,memberId) {
  if(entry.kind!=='expense')return 0;
  if(entry.scope==='personal')return entry.created_by===memberId?entry.cents:0;
  if(entry.split==='equal')return entry.payer===memberId?Math.ceil(entry.cents/2):Math.floor(entry.cents/2);
  if(entry.split==='payer')return entry.payer===memberId?entry.cents:0;
  return entry.payer===memberId?0:entry.cents;
}
export function scopedEntries(entries,memberId,view='personal') {
  if(view==='shared')return entries.filter(e=>e.scope!=='personal');
  return entries.filter(e=>e.scope!=='personal'||e.created_by===memberId).map(e=>({...e,receipt_cents:e.cents,cents:personalShare(e,memberId)})).filter(e=>e.kind==='transfer'||e.cents>0);
}
export function personalTotals(entries,memberId) {
  const own=entries.filter(e=>e.kind==='expense'&&e.scope==='personal'&&e.created_by===memberId).reduce((s,e)=>s+e.cents,0);
  const shared=entries.filter(e=>e.scope!=='personal').reduce((s,e)=>s+personalShare(e,memberId),0);
  return {own,shared,total:own+shared};
}
