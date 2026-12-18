import {getReferenceRate} from './rates.js';
import {currencyInfo} from '../static/currency.js';
import {categoryEmojis,categoryItems} from '../static/categories.js';
import {passwordHash,equalHash,loginAccounts} from './password.js';
import {categories, toCents, validDate, today} from '../static/domain.js';

class HttpError extends Error {constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new HttpError(status,message);};
const id=()=>crypto.randomUUID();
const now=()=>Math.floor(Date.now()/1000);
const stamp=()=>new Date().toISOString();
const secretToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}});
const sql=(env,q,...p)=>env.DB.prepare(q).bind(...p);
const one=(env,q,...p)=>sql(env,q,...p).first();
const rows=async(env,q,...p)=>(await sql(env,q,...p).all()).results;
const run=(env,q,...p)=>sql(env,q,...p).run();
const local=(req,env)=>env.LOCAL_DEV==='true'&&['localhost','127.0.0.1','[::1]'].includes(new URL(req.url).hostname);
const text=(value,label,max=200)=>{if(typeof value!=='string'||!value.trim()||value.trim().length>max)fail(400,`${label}需填写 1–${max} 个字符`);return value.trim();};
const emailOf=value=>{const e=text(value,'邮箱',254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))fail(400,'请填写有效邮箱');return e;};
const dateOf=value=>{if(typeof value!=='string'||!validDate(value))fail(400,'日期无效（范围 2000–2100）');return value;};
function centsOf(value,currency='SGD'){try{return toCents(value,currency);}catch(e){fail(400,e.message);}}
function currencyOf(code){try{return currencyInfo(code).code;}catch(e){fail(400,e.message);}}
function expectedBookCurrency(book,body){
  const expected=currencyOf(body.book_currency===undefined?'SGD':body.book_currency);
  if(expected!==book.currency)fail(409,'账本币种已更新，请刷新后重新填写金额');
}
function effectiveExchangeRate(originalMinor,originalCurrency,baseMinor,baseCurrency){
  // This is display/audit metadata only. The explicitly entered base amount is authoritative.
  const numerator=BigInt(baseMinor)*10n**BigInt(currencyInfo(originalCurrency).digits);
  const denominator=BigInt(originalMinor)*10n**BigInt(currencyInfo(baseCurrency).digits);
  const precision=10n**18n,rounded=(numerator*precision+denominator/2n)/denominator;
  const fractional=String(rounded%precision).padStart(18,'0').replace(/0+$/,'');
  return String(rounded/precision)+(fractional?'.'+fractional:'');
}
function requireAllowed(env,email) {
  const allowed=(env.ALLOWED_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(allowed.length!==2||new Set(allowed).size!==2||allowed.some(x=>x.endsWith('@example.com')))fail(503,'请先配置两位真实使用者的 ALLOWED_EMAILS');
  if(!allowed.includes(email))fail(403,'这个账本仅向已配置的两位邮箱开放');
}
function accountsOf(env){
  try{
    const records=loginAccounts(env.LOGIN_ACCOUNTS);
    for(const a of records)requireAllowed(env,a.email);
    return records;
  }catch{fail(503,'请先完成两个账号的本地密码配置');}
}
async function signIn(req,env,email,name,credential=''){
  let user=await one(env,'SELECT * FROM users WHERE email=?',email);
  if(!user){
    await run(env,'INSERT INTO users(id,email,name) VALUES(?,?,?) ON CONFLICT(email) DO NOTHING',id(),email,text(name||email.split('@')[0],'昵称',30));
    user=await one(env,'SELECT * FROM users WHERE email=?',email);
  }
  const token=secretToken()+(credential?'.'+await hash(env.AUTH_SECRET+credential):'');
  await env.DB.batch([sql(env,'DELETE FROM sessions WHERE expires<?',now()),sql(env,'INSERT INTO sessions(digest,user_id,expires) VALUES(?,?,?)',await hash(token),user.id,now()+2592000)]);
  return json({ok:true},200,{'Set-Cookie':cookie(token,req,env)});
}
function categoryName(value){
  const name=text(value,'分类名称',20).normalize('NFKC').trim();
  if(!name||name.length>20||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(name)||['全部','钱包转账'].includes(name))fail(400,'分类名称需为1–20个可见字符，不能使用「全部」或「钱包转账」');
  return name;
}
async function categoryFor(env,book,userId,scope,value,allowArchived=false){
  let name=categoryName(value);
  const records=await rows(env,"SELECT name,emoji,owner_key,archived FROM categories WHERE book_id=? AND owner_key IN ('shared',?)",book,userId);
  const items=categoryItems(records,userId,scope,{includeArchived:true});
  let item=items.find(c=>c.name.toLowerCase()===name.toLowerCase());
  if(!item&&name==='奶茶')item=items.find(c=>c.name==='饮品');
  if(!item)fail(400,'请先添加这个分类，或选择当前账本可用的分类');
  if(item.archived&&!allowArchived)fail(400,'这个分类已删除，请先恢复或选择其他分类');
  return item.name;
}
async function bodyOf(req) {
  if(!(req.headers.get('content-type')||'').startsWith('application/json'))fail(415,'请使用 JSON 请求');
  const reader=req.body?.getReader();if(!reader)fail(400,'请求为空');
  let size=0;const chunks=[];
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>650000){await reader.cancel();fail(413,'图片太大，请压缩至 400 KB 以下');}chunks.push(value);}
  const bytes=new Uint8Array(size);let p=0;for(const c of chunks){bytes.set(c,p);p+=c.length;}
  try{const b=JSON.parse(new TextDecoder().decode(bytes));if(!b||Array.isArray(b)||typeof b!=='object')throw Error();return b;}catch{fail(400,'请求格式无效');}
}
async function throttle(env,key,max,seconds) {
  const window=Math.floor(now()/seconds);
  const r=await one(env,`INSERT INTO rate_limits(key,window,count) VALUES(?,?,1)
    ON CONFLICT(key) DO UPDATE SET window=excluded.window,count=CASE WHEN rate_limits.window=excluded.window THEN rate_limits.count+1 ELSE 1 END RETURNING count`,key,window);
  if(r.count>max)fail(429,'操作太频繁，请稍后再试');
}
async function userOf(req,env) {
  const token=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('tf_session='))?.slice(11);
  if(!token)fail(401,'请先登录');
  const u=await one(env,'SELECT u.* FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.digest=? AND s.expires>?',await hash(token),now());
  if(!u)fail(401,'登录已过期，请重新登录');requireAllowed(env,u.email);
  if(env.AUTH_MODE!=='email'){
    const account=accountsOf(env).find(a=>a.email===u.email);
    if(!account||!equalHash(token.split('.')[1],await hash(env.AUTH_SECRET+account.hash)))fail(401,'密码已更新，请重新登录');
  }
  return u;
}
function selectedBookId(req){
  const values=new URL(req.url).searchParams.getAll('book');
  if(values.length>1)fail(400,'请只选择一个账本');
  return values.length?values[0]:null;
}
async function membership(env,user,bookId=null) {
  const query='SELECT m.book_id,m.slot,b.name,b.currency FROM members m JOIN books b ON b.id=m.book_id WHERE m.user_id=?';
  return bookId===null?one(env,query+' ORDER BY b.created,b.id LIMIT 1',user.id):one(env,query+' AND m.book_id=?',user.id,bookId);
}
async function booksOf(env,user){return rows(env,'SELECT m.book_id,m.slot,b.name,b.currency,(SELECT count(*) FROM members peer WHERE peer.book_id=b.id) AS member_count FROM members m JOIN books b ON b.id=m.book_id WHERE m.user_id=? ORDER BY b.created,b.id',user.id);}
async function companionsOf(env,user){return rows(env,'SELECT DISTINCT u.id,u.name,u.email FROM members own JOIN members peer ON peer.book_id=own.book_id AND peer.user_id<>own.user_id JOIN users u ON u.id=peer.user_id WHERE own.user_id=? ORDER BY u.name,u.id',user.id);}
async function bookOf(env,user,req) {
  const selected=selectedBookId(req),m=await membership(env,user,selected);
  if(!m){if(selected!==null)fail(404,'找不到这个账本，或你尚未加入');fail(409,'请先创建或加入账本');}
  return m;
}
async function membersOf(env,book){return rows(env,'SELECT u.id,u.name,u.email,m.slot FROM members m JOIN users u ON m.user_id=u.id WHERE m.book_id=? ORDER BY m.slot',book);}
const cookie=(token,req,env,age=2592000)=>`tf_session=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${age}${local(req,env)?'':'; Secure'}`;

async function route(req,env) {
  const url=new URL(req.url),path=url.pathname,method=req.method;
  if(!path.startsWith('/api/'))return env.ASSETS.fetch(req);
  if(path==='/api/health')return json({ok:true});
  if(!env.AUTH_SECRET||env.AUTH_SECRET.length<32)fail(503,'请先设置至少 32 字符的 AUTH_SECRET');
  if(!local(req,env)&&url.protocol!=='https:')fail(400,'请通过 HTTPS 访问');
  if(method!=='GET') {
    const origin=req.headers.get('origin');
    if(!origin||origin!==(local(req,env)?url.origin:env.APP_ORIGIN))fail(403,'请求来源无效');
    if(req.headers.get('sec-fetch-site')==='cross-site')fail(403,'不接受跨站请求');
  }
  if(path==='/api/auth/login'&&method==='POST'){
    if(env.AUTH_MODE==='email')fail(404,'当前使用邮箱验证码登录');
    await throttle(env,'login-ip:'+await hash(req.headers.get('cf-connecting-ip')||'local'),30,900);
    const b=await bodyOf(req),email=emailOf(b.email);
    const accounts=accountsOf(env),account=accounts.find(a=>a.email===email);
    if(account)await throttle(env,'login:'+email,10,900);
    if(typeof b.password!=='string'||b.password.length<12||b.password.length>128)fail(401,'邮箱或密码不正确');
    // Unknown emails do the same password derivation, and never create users.
    const record=account||accounts[0];
    const digest=await passwordHash(b.password,email,record.salt,env.AUTH_SECRET);
    if(!account||!equalHash(digest,account.hash))fail(401,'邮箱或密码不正确');
    requireAllowed(env,email);
    return signIn(req,env,email,b.name,account.hash);
  }
  if((path==='/api/auth/code'||path==='/api/auth/verify')&&env.AUTH_MODE!=='email')fail(404,'此版本使用邮箱和密码登录');
  if(path==='/api/auth/code'&&method==='POST') {
    const b=await bodyOf(req),email=emailOf(b.email);requireAllowed(env,email);
    await throttle(env,'send-ip:'+await hash(req.headers.get('cf-connecting-ip')||'local'),12,3600);
    await throttle(env,'send:'+email,5,900);
    const old=await one(env,'SELECT sent FROM challenges WHERE email=?',email);
    if(old&&now()-old.sent<60)fail(429,'请等待 60 秒后重发');
    const n=crypto.getRandomValues(new Uint32Array(1))[0]%100000000,code=String(n).padStart(8,'0');
    await run(env,'INSERT INTO challenges(email,digest,expires,attempts,sent) VALUES(?,?,?,0,?) ON CONFLICT(email) DO UPDATE SET digest=excluded.digest,expires=excluded.expires,attempts=0,sent=excluded.sent',email,await hash(env.AUTH_SECRET+email+code),now()+600,now());
    if(local(req,env))return json({ok:true,devCode:code,message:'本地测试模式，不发送邮件'});
    if(!env.EMAIL||!env.EMAIL_FROM||env.EMAIL_FROM.includes('YOUR_'))fail(503,'尚未配置 Cloudflare 发信服务');
    try{await env.EMAIL.send({to:email,from:env.EMAIL_FROM,subject:'噜噜记账 · 登录验证码',text:`你的噜噜记账登录验证码：${code}\n10 分钟内有效，请勿转发。如果不是你本人操作，请忽略。`});}
    catch{fail(502,'验证码邮件发送失败，请检查发信域名和收件邮箱验证状态');}
    return json({ok:true,message:'验证码已发送，10 分钟内有效'});
  }
  if(path==='/api/auth/verify'&&method==='POST') {
    const b=await bodyOf(req),email=emailOf(b.email);requireAllowed(env,email);
    await throttle(env,'verify-ip:'+await hash(req.headers.get('cf-connecting-ip')||'local'),40,900);
    if(!/^\d{8}$/.test(b.code||''))fail(400,'请输入 8 位验证码');
    const challenge=await one(env,'UPDATE challenges SET attempts=attempts+1 WHERE email=? AND expires>? AND attempts<5 RETURNING *',email,now());
    if(!challenge||challenge.digest!==await hash(env.AUTH_SECRET+email+b.code))fail(400,'验证码无效、已过期或尝试次数过多');
    const consumed=await run(env,'DELETE FROM challenges WHERE email=? AND digest=?',email,challenge.digest);
    if(!consumed.meta.changes)fail(400,'验证码已使用');
    return signIn(req,env,email,b.name);
  }
  const user=await userOf(req,env);
  if(path==='/api/auth/logout'&&method==='POST') {
    const token=(req.headers.get('cookie')||'').match(/(?:^|;\s*)tf_session=([^;]+)/)?.[1];
    if(token)await run(env,'DELETE FROM sessions WHERE digest=?',await hash(token));
    return json({ok:true},200,{'Set-Cookie':cookie('',req,env,0)});
  }
  if(path==='/api/state'&&method==='GET') {
    const selected=selectedBookId(req);
    const [book,books,companions]=await Promise.all([membership(env,user,selected),booksOf(env,user),companionsOf(env,user)]);
    if(!book){if(selected!==null)fail(404,'找不到这个账本，或你尚未加入');return json({user,book:null,books,companions});}
    const [members,wallets,entries,comments,settlements,budgets,customCategories,categoryUsage]=await Promise.all([
      membersOf(env,book.book_id),rows(env,'SELECT * FROM wallets WHERE book_id=? ORDER BY name',book.book_id),
      rows(env,"SELECT id,scope,kind,title,cents,date,category,payer,wallet_id,to_wallet_id,split,note,CASE WHEN image='' THEN 0 ELSE 1 END AS has_image,created_by,created,revision,COALESCE(original_currency,?) AS original_currency,COALESCE(original_cents,cents) AS original_cents,exchange_rate,rate_date,rate_source FROM entries WHERE book_id=? AND (scope='shared' OR created_by=?) ORDER BY date DESC,created DESC",book.currency,book.book_id,user.id),
      rows(env,"SELECT c.* FROM comments c JOIN entries e ON e.id=c.entry_id WHERE e.book_id=? AND (e.scope='shared' OR e.created_by=?) ORDER BY c.created",book.book_id,user.id),
      rows(env,'SELECT * FROM settlements WHERE book_id=? ORDER BY created DESC',book.book_id),
      rows(env,"SELECT * FROM budgets WHERE book_id=? AND owner_key IN ('shared',?)",book.book_id,user.id),
      rows(env,"SELECT name,emoji,owner_key,archived FROM categories WHERE book_id=? AND owner_key IN ('shared',?) ORDER BY created,name",book.book_id,user.id),
      rows(env,"SELECT name,last_used FROM category_usage WHERE book_id=? AND user_id=?",book.book_id,user.id)
    ]);
    const currentCurrency=await one(env,'SELECT currency FROM books WHERE id=?',book.book_id);if(currentCurrency?.currency!==book.currency)fail(409,'账本币种刚刚更新，请刷新重试');
    return json({user,book,books,companions,members,wallets,entries,comments,settlements,budgets,categories:customCategories,categoryUsage,today:today()});
  }
  if(path==='/api/book'&&method==='POST') {
    const b=await bodyOf(req),book=id(),name=text(b.name||'我们的日常','账本名称',40);
    const currency=currencyOf(b.currency??'SGD'),defaultWallet=currency==='SGD'?'现金 / PayNow':'现金';
    let partner=null;
    if(b.partner_id){
      const partnerId=text(b.partner_id,'共同成员',128);
      if(partnerId===user.id)fail(400,'请选择另一位成员');
      partner=await one(env,'SELECT DISTINCT u.id,u.email FROM members own JOIN members peer ON peer.book_id=own.book_id JOIN users u ON u.id=peer.user_id WHERE own.user_id=? AND peer.user_id=? LIMIT 1',user.id,partnerId);
      if(!partner)fail(400,'只能直接选择已经与你共同记账的成员');
      requireAllowed(env,partner.email);
    }
    await throttle(env,'create-book:'+user.id,30,3600);
    const statements=[sql(env,'INSERT INTO books(id,name,created,currency) VALUES(?,?,?,?)',book,name,stamp(),currency),sql(env,'INSERT INTO members(book_id,slot,user_id) VALUES(?,0,?)',book,user.id),sql(env,'INSERT INTO wallets(id,book_id,user_id,name) VALUES(?,?,?,?)',id(),book,user.id,defaultWallet)];
    if(partner)statements.push(sql(env,'INSERT INTO members(book_id,slot,user_id) VALUES(?,1,?)',book,partner.id),sql(env,'INSERT INTO wallets(id,book_id,user_id,name) VALUES(?,?,?,?)',id(),book,partner.id,defaultWallet));
    await env.DB.batch(statements);
    return json({ok:true,bookId:book});
  }
  if(path==='/api/join'&&method==='POST') {
    const b=await bodyOf(req),digest=await hash(text(b.token,'邀请链接',128));
    const inv=await one(env,'SELECT * FROM invites WHERE digest=? AND expires>? AND email=?',digest,now(),user.email);
    if(!inv)fail(400,'邀请链接无效、过期，或不是发给当前邮箱的');
    if(await membership(env,user,inv.book_id))return json({ok:true,bookId:inv.book_id});
    // Joining adds a membership. Existing books and personal records are never moved.
    try{await env.DB.batch([
      sql(env,'INSERT INTO members(book_id,slot,user_id) VALUES(?,1,?)',inv.book_id,user.id),
      sql(env,'INSERT INTO wallets(id,book_id,user_id,name) VALUES(?,?,?,?)',id(),inv.book_id,user.id,'现金 / PayNow')
    ]);}catch{
      if(await membership(env,user,inv.book_id))return json({ok:true,bookId:inv.book_id});
      fail(409,'账本已有两位成员，请刷新后确认');
    }
    return json({ok:true,bookId:inv.book_id});
  }
  const book=await bookOf(env,user,req),bookId=book.book_id;
  if(path==='/api/rates'&&method==='GET') {
    const query=new URL(req.url).searchParams,from=currencyOf(query.get('from')),date=dateOf(query.get('date'));
    if(date>today())fail(400,'未来日期请手动填写汇率或实际金额');
    await throttle(env,'rates:'+user.id,60,60);
    try{return json(await getReferenceRate(from,book.currency,date));}catch(e){fail(503,e.message);}
  }

  if(path==='/api/book'&&method==='GET'){
    const usage=await one(env,'SELECT (EXISTS(SELECT 1 FROM entries WHERE book_id=?) OR EXISTS(SELECT 1 FROM budgets WHERE book_id=?) OR EXISTS(SELECT 1 FROM settlements WHERE book_id=?)) AS has_records',bookId,bookId,bookId);
    return json({book:{...book,has_records:Boolean(usage.has_records)}});
  }
  if(path==='/api/book'&&method==='PUT'){
    if(book.slot!==0)fail(403,'只有账本创建者可以修改账本');
    const b=await bodyOf(req),currency=currencyOf(b.currency??book.currency),name=text(b.name??book.name,'账本名称',40);
    const changed=await run(env,'UPDATE books SET name=?,currency=? WHERE id=? AND (currency=? OR (NOT EXISTS(SELECT 1 FROM entries WHERE book_id=?) AND NOT EXISTS(SELECT 1 FROM budgets WHERE book_id=?) AND NOT EXISTS(SELECT 1 FROM settlements WHERE book_id=?)))',name,currency,bookId,currency,bookId,bookId,bookId);
    if(!changed.meta.changes)fail(409,'账本已有记录，不能直接更改币种；请新建对应币种的账本');
    return json({ok:true,bookId});
  }
  if(path==='/api/invite'&&method==='POST') {
    if(book.slot!==0)fail(403,'只有账本创建者可以邀请');
    if((await membersOf(env,bookId)).length>=2)fail(409,'账本已有两位成员');
    const b=await bodyOf(req),email=emailOf(b.email);requireAllowed(env,email);if(email===user.email)fail(400,'请填写另一位成员的邮箱');
    const token=secretToken();
    await env.DB.batch([sql(env,'DELETE FROM invites WHERE book_id=?',bookId),sql(env,'INSERT INTO invites(digest,book_id,email,expires) VALUES(?,?,?,?)',await hash(token),bookId,email,now()+604800)]);
    // Fragment prevents the invitation secret from appearing in HTTP request logs.
    return json({url:`${local(req,env)?url.origin:env.APP_ORIGIN}/#invite=${token}`,expiresInDays:7});
  }
  if(path==='/api/profile'&&method==='PUT') {const b=await bodyOf(req);await run(env,'UPDATE users SET name=? WHERE id=?',text(b.name,'昵称',30),user.id);return json({ok:true});}
  if(path==='/api/wallets'&&method==='POST') {
    const b=await bodyOf(req);await run(env,'INSERT INTO wallets(id,book_id,user_id,name) VALUES(?,?,?,?)',id(),bookId,user.id,text(b.name,'钱包名称',40));return json({ok:true});
  }
  const walletMatch=path.match(/^\/api\/wallets\/([\w-]+)$/);
  if(walletMatch&&['PUT','DELETE','PATCH'].includes(method)){
    const own=await one(env,'SELECT * FROM wallets WHERE id=? AND book_id=? AND user_id=?',walletMatch[1],bookId,user.id);
    if(!own)fail(404,'找不到这个钱包');
    if(method==='PUT'){const b=await bodyOf(req);await run(env,'UPDATE wallets SET name=? WHERE id=? AND book_id=? AND user_id=?',text(b.name,'钱包名称',40),own.id,bookId,user.id);}
    else await run(env,'UPDATE wallets SET archived=? WHERE id=? AND book_id=? AND user_id=?',method==='DELETE'?1:0,own.id,bookId,user.id);
    return json({ok:true});
  }
  if(path==='/api/categories'&&['POST','PUT','DELETE','PATCH'].includes(method)){
    const b=await bodyOf(req),scope=b.scope||'personal';
    if(!['personal','shared'].includes(scope))fail(400,'请选择个人或共同分类');
    const owner=scope==='personal'?user.id:'shared',name=categoryName(b.name);
    if(['POST','PUT'].includes(method)&&!categoryEmojis.includes(b.emoji))fail(400,'请选择提供的分类图标');
    await throttle(env,'category:'+user.id,120,3600);
    const existing=await one(env,'SELECT name FROM categories WHERE book_id=? AND owner_key=? AND name=?',bookId,owner,name);
    if(method==='POST'){
      const visible=await one(env,"SELECT name FROM categories WHERE book_id=? AND name=? AND owner_key IN ('shared',?)",bookId,name,owner);
      if(categories.includes(name)||visible)fail(409,'这个分类已经存在，可修改图标或到已删除分类中恢复');
    }else await categoryFor(env,bookId,user.id,scope,name,true);
    if(!existing){const count=await one(env,'SELECT count(*) AS n FROM categories WHERE book_id=? AND owner_key=?',bookId,owner);if(count.n>=100)fail(400,'当前范围最多保存100个自定义分类或图标');}
    const canonical=existing?.name||name;
    if(method==='DELETE'||method==='PATCH'){
      const records=await rows(env,"SELECT name,emoji,owner_key,archived FROM categories WHERE book_id=? AND owner_key IN ('shared',?)",bookId,user.id);
      const current=categoryItems(records,user.id,scope,{includeArchived:true}).find(c=>c.name.toLowerCase()===canonical.toLowerCase());
      await run(env,'INSERT INTO categories(book_id,owner_key,name,emoji,created,archived) VALUES(?,?,?,?,?,?) ON CONFLICT(book_id,owner_key,name) DO UPDATE SET archived=excluded.archived',bookId,owner,current.name,current.emoji,stamp(),method==='DELETE'?1:0);
      return json({ok:true});
    }
    if(method==='PUT')await run(env,'INSERT INTO categories(book_id,owner_key,name,emoji,created) VALUES(?,?,?,?,?) ON CONFLICT(book_id,owner_key,name) DO UPDATE SET emoji=excluded.emoji',bookId,owner,canonical,b.emoji,stamp());
    else {const result=await run(env,'INSERT INTO categories(book_id,owner_key,name,emoji,created,archived) VALUES(?,?,?,?,?,0) ON CONFLICT(book_id,owner_key,name) DO NOTHING',bookId,owner,canonical,b.emoji,stamp());if(!result.meta.changes)fail(409,'这个分类已经存在');}
    return json({ok:true,category:{name:canonical,emoji:b.emoji,owner_key:owner}});
  }
  if(path==='/api/budgets'&&method==='PUT') {
    const b=await bodyOf(req);expectedBookCurrency(book,b);const scope=b.scope||'shared';if(!['personal','shared'].includes(scope))fail(400,'预算归属无效');const ownerKey=scope==='personal'?user.id:'shared';if(b.period!=='month')fail(400,'目前仅支持月预算');const oldBudget=await one(env,'SELECT category FROM budgets WHERE book_id=? AND owner_key=? AND period=? AND category=?',bookId,ownerKey,b.period,typeof b.category==='string'?b.category:'');const category=b.category==='全部'?'全部':await categoryFor(env,bookId,user.id,scope,b.category,Boolean(oldBudget));
    if(b.amount===''||b.amount==='0')await run(env,'DELETE FROM budgets WHERE book_id=? AND owner_key=? AND period=? AND category=?',bookId,ownerKey,b.period,category);
    else {const changed=await run(env,'INSERT INTO budgets(book_id,owner_key,period,category,cents) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM books WHERE id=? AND currency=?) ON CONFLICT(book_id,owner_key,period,category) DO UPDATE SET cents=excluded.cents',bookId,ownerKey,b.period,category,centsOf(b.amount,book.currency),bookId,book.currency);if(!changed.meta.changes)fail(409,'账本币种刚刚更新，请刷新重试');}
    return json({ok:true});
  }
  const entryMatch=path.match(/^\/api\/entries\/([\w-]+)(?:\/(image|comments))?$/);
  if(path==='/api/entries'&&method==='POST'||entryMatch&&['GET','PUT','DELETE','POST'].includes(method)) {
    const entry=entryMatch?await one(env,"SELECT * FROM entries WHERE id=? AND book_id=? AND (scope='shared' OR created_by=?)",entryMatch[1],bookId,user.id):null;
    if(entryMatch&&!entry)fail(404,'找不到这笔账单');
    if(entryMatch?.[2]==='image'&&method==='GET') {
      if(!entry.image)fail(404,'没有图片');
      const [prefix,data]=entry.image.split(','),bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      return new Response(bytes,{headers:{'Content-Type':prefix.slice(5,-7),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
    }
    if(entryMatch?.[2]==='comments'&&method==='POST') {
      const b=await bodyOf(req);await run(env,'INSERT INTO comments(id,entry_id,user_id,body,created) VALUES(?,?,?,?,?)',id(),entry.id,user.id,text(b.body,'评论',1000),stamp());return json({ok:true});
    }
    if(entryMatch?.[2])fail(405,'不支持此操作');
    if(method==='DELETE') {
      const b=await bodyOf(req);if(b.revision!==entry.revision)fail(409,'账单已被更新，请刷新再删除');
      const r=await run(env,'DELETE FROM entries WHERE id=? AND book_id=? AND revision=?',entry.id,bookId,b.revision);if(!r.meta.changes)fail(409,'账单已被更新');return json({ok:true});
    }
    if(method==='GET')fail(405,'请通过账本列表读取');
    const b=await bodyOf(req);expectedBookCurrency(book,b);
    const members=await membersOf(env,bookId),memberIds=members.map(x=>x.id);
    const scope=b.scope||entry?.scope||'shared';
    if(!['personal','shared'].includes(scope))fail(400,'请选择个人或共同账单');
    if(entry&&scope!==entry.scope)fail(400,'为避免误公开，已保存账单不能切换个人/共同归属；请另建账单');
    if(scope==='personal'&&b.payer!==user.id)fail(403,'个人账单只能使用自己的付款人和钱包');
    if(!memberIds.includes(b.payer))fail(400,'付款人必须是账本成员');
    const wallet=await one(env,'SELECT * FROM wallets WHERE id=? AND book_id=? AND user_id=?',b.wallet_id,bookId,b.payer);
    if(!wallet)fail(400,'钱包必须属于付款人');
    if(wallet.archived&&!(entry&&entry.wallet_id===wallet.id&&entry.payer===b.payer))fail(400,'这个钱包已删除，请先恢复或使用其他钱包');
    if(!['expense','transfer'].includes(b.kind)||!['equal','payer','partner'].includes(b.split))fail(400,'账单类型或分摊方式无效');
    if(scope==='shared'&&b.kind==='expense'&&b.split!=='payer'&&members.length!==2)fail(400,'先邀请另一位成员，才能分摊账单');
    const chosenCategory=b.kind==='expense'?await categoryFor(env,bookId,user.id,scope,b.category,Boolean(entry&&entry.kind==='expense'&&entry.category===b.category)):'钱包转账';
    let toWallet=null;
    if(b.kind==='transfer') {
      toWallet=await one(env,'SELECT * FROM wallets WHERE id=? AND book_id=? AND user_id=?',b.to_wallet_id,bookId,b.payer);
      if(!toWallet||toWallet.id===wallet.id)fail(400,'请选择同一付款人名下的另一个钱包；双方还款请到分账页');
      if(toWallet.archived&&!(entry&&entry.kind==='transfer'&&entry.to_wallet_id===toWallet.id&&entry.payer===b.payer))fail(400,'转入钱包已删除，请先恢复或使用其他钱包');
    }
    const image=b.image===undefined?(entry?.image||''):b.image;
    if(typeof image!=='string'||image.length>550000||image&&!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(image))fail(400,'图片需为 JPG、PNG 或 WebP，压缩后不超过 400 KB');
    if(image){const bytes=Uint8Array.from(atob(image.split(',')[1]),c=>c.charCodeAt(0));const hex=Array.from(bytes.slice(0,12),b=>b.toString(16).padStart(2,'0')).join('');const mime=image.slice(5,image.indexOf(';'));if(!(mime==='image/jpeg'&&hex.startsWith('ffd8ff')||mime==='image/png'&&hex.startsWith('89504e470d0a1a0a')||mime==='image/webp'&&hex.startsWith('52494646')&&hex.slice(16)==='57454250'))fail(400,'图片格式与文件内容不一致');}
    const title=text(b.title,'名称',100),date=dateOf(b.date),category=chosenCategory;
    if(entry?.original_currency&&entry.original_currency!==book.currency&&b.currency===undefined)fail(409,'这笔账单使用外币，请刷新后保留原币金额再编辑');
    const originalCurrency=currencyOf(b.currency??book.currency),originalCents=centsOf(b.amount,originalCurrency),foreign=originalCurrency!==book.currency;
    const cents=foreign?centsOf(b.converted_amount,book.currency):originalCents;
    const exchangeRate=foreign?effectiveExchangeRate(originalCents,originalCurrency,cents,book.currency):null;
    const rateDate=foreign?dateOf(b.rate_date??date):null,rateSource=foreign?(b.rate_source??'manual'):null;
    if(foreign&&!['manual','reference'].includes(rateSource))fail(400,'请选择有效的汇率来源');
    const note=typeof b.note==='string'?b.note.trim():'';if(note.length>2000)fail(400,'备注不能超过 2000 字');
    const split=scope==='personal'||b.kind==='transfer'?'payer':b.split;
    const mutation=entry?
      sql(env,'UPDATE entries SET kind=?,title=?,cents=?,date=?,category=?,payer=?,wallet_id=?,to_wallet_id=?,split=?,note=?,image=?,original_currency=?,original_cents=?,exchange_rate=?,rate_date=?,rate_source=?,revision=revision+1 WHERE id=? AND book_id=? AND revision=? AND EXISTS(SELECT 1 FROM books WHERE id=? AND currency=?)',b.kind,title,cents,date,category,b.payer,wallet.id,toWallet?.id||null,split,note,image,originalCurrency,originalCents,exchangeRate,rateDate,rateSource,entry.id,bookId,b.revision,bookId,book.currency):
      sql(env,'INSERT INTO entries(id,book_id,scope,kind,title,cents,date,category,payer,wallet_id,to_wallet_id,split,note,image,created_by,created,original_currency,original_cents,exchange_rate,rate_date,rate_source) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM books WHERE id=? AND currency=?)',id(),bookId,scope,b.kind,title,cents,date,category,b.payer,wallet.id,toWallet?.id||null,split,note,image,user.id,stamp(),originalCurrency,originalCents,exchangeRate,rateDate,rateSource,bookId,book.currency);
    const statements=[mutation];
    // D1 batch is atomic. changes() prevents failed revision checks from changing recency.
    if(b.kind==='expense')statements.push(sql(env,'INSERT INTO category_usage(book_id,user_id,name,last_used) SELECT ?,?,?,MAX(?,COALESCE((SELECT MAX(last_used) FROM category_usage WHERE book_id=? AND user_id=?),0)+1) WHERE changes()>0 ON CONFLICT(book_id,user_id,name) DO UPDATE SET last_used=excluded.last_used',bookId,user.id,category,Date.now(),bookId,user.id));
    const [r]=await env.DB.batch(statements);
    if(!r.meta.changes)fail(409,entry?'账单或账本币种已更新，请关闭后重新打开':'账本币种刚刚更新，请刷新重试');
    return json({ok:true});
  }
  if(path==='/api/settlements'&&method==='POST') {
    const b=await bodyOf(req);expectedBookCurrency(book,b);
    const members=await membersOf(env,bookId),partner=members.find(x=>x.id!==user.id);
    if(!partner)fail(400,'请先邀请另一位成员');
    const note=typeof b.note==='string'?b.note.trim():'';if(note.length>500)fail(400,'备注不能超过 500 字');
    const changed=await run(env,'INSERT INTO settlements(id,book_id,payer,payee,cents,date,note,created) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM books WHERE id=? AND currency=?)',id(),bookId,user.id,partner.id,centsOf(b.amount,book.currency),dateOf(b.date),note,stamp(),bookId,book.currency);if(!changed.meta.changes)fail(409,'账本币种刚刚更新，请刷新重试');return json({ok:true});
  }
  const settleMatch=path.match(/^\/api\/settlements\/([\w-]+)$/);
  if(settleMatch&&method==='PUT') {
    const b=await bodyOf(req),s=await one(env,'SELECT * FROM settlements WHERE id=? AND book_id=?',settleMatch[1],bookId);
    if(!s)fail(404,'找不到这笔还款');
    if(s.status!=='pending')fail(409,'这笔还款已处理');
    if(b.action==='confirm'&&s.payee!==user.id)fail(403,'只有收款人可以确认到账');
    if(!['confirm','cancel'].includes(b.action))fail(400,'操作无效');
    const r=await run(env,"UPDATE settlements SET status=?,confirmed=? WHERE id=? AND book_id=? AND status='pending'",b.action==='confirm'?'confirmed':'cancelled',b.action==='confirm'?stamp():null,s.id,bookId);
    if(!r.meta.changes)fail(409,'这笔还款已处理');return json({ok:true});
  }
  fail(404,'接口不存在');
}
export default {
  async fetch(req,env) {
    let response;
    try{response=await route(req,env);}catch(e){if(!(e instanceof HttpError))console.error('Request failed:',e?.name);response=json({error:e instanceof HttpError?e.message:'服务暂时不可用，请稍后重试'},e.status||500);}
    const r=new Response(response.body,response);
    r.headers.set('X-Content-Type-Options','nosniff');r.headers.set('Referrer-Policy','no-referrer');r.headers.set('X-Frame-Options','DENY');
    r.headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    r.headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    if(!local(req,env))r.headers.set('Strict-Transport-Security','max-age=31536000');
    return r;
  }
};
