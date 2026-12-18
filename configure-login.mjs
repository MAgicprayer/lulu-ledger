// Local-only setup. Passwords are hashed in memory, never written or logged.
import {createServer} from 'node:http';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {passwordHash,PASSWORD_ITERATIONS} from './src/password.js';
const root=dirname(fileURLToPath(import.meta.url)),folder=resolve(process.env.SETUP_DIR||resolve(root,'.local'));
const token=process.env.SETUP_TOKEN||crypto.randomUUID(),secret=crypto.randomUUID()+crypto.randomUUID();
let port=Number(process.env.SETUP_PORT||8788),origin=`http://127.0.0.1:${port}`;
const path='/setup/'+token;
let saved=false,busy=false;
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>噜噜记账 · 本地账号设置</title><link rel="preload" href="/fonts/zcool-kuaile-ui.woff" as="font" type="font/woff" crossorigin><link rel="stylesheet" href="/setup.css"><main><header class="brand"><img src="/assets/lulu-avatar.png" alt="水豚噜噜"><span>噜噜记账</span></header><div class="intro"><h1>把小日子，<br>记进同一个小窝。</h1><p>先设置你们的登录账号。<br>个人账单只属于自己，共同账单一起记。</p></div><form method="post" action="${path}">${[1,2].map(i=>`<section class="account"><h2><span class="badge">${i}</span>第${i===1?'一个':'二个'}小账本主人</h2><label>登录邮箱<input name="email${i}" type="email" autocomplete="off" maxlength="254" placeholder="you@example.com" required></label><label>设置密码<input name="password${i}" type="password" autocomplete="new-password" minlength="12" maxlength="128" placeholder="至少12个字符" required></label><label>确认密码<input name="confirm${i}" type="password" autocomplete="new-password" minlength="12" maxlength="128" placeholder="再输入一次密码" required></label><p class="hint">邮箱用作账号名，不会收到验证邮件。</p></section>`).join('')}<button>保存，开启噜噜日常 →</button></form><p class="foot">设置页仅在这台电脑上运行。<br>请保管好密码，忘记后可在本机重新设置。</p></main></html>`;
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
const server=createServer(async(req,res)=>{
 const reply=(status,text)=>{res.writeHead(status,headers);res.end(text);};
 try{
  if(req.headers.host!==`127.0.0.1:${port}`)return reply(404,'Not found');
  const publicFiles={'/fonts/zcool-kuaile-ui.woff':['static/fonts/zcool-kuaile-ui.woff','font/woff'],'/setup.css':['static/setup.css','text/css; charset=utf-8'],'/fonts/noto-sans-sc-ui.woff':['static/fonts/noto-sans-sc-ui.woff','font/woff'],'/assets/lulu-avatar.png':['static/assets/lulu-avatar.png','image/png']};
  if(req.method==='GET'&&publicFiles[req.url]){const [file,type]=publicFiles[req.url];res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(await readFile(resolve(root,file)));return;}
  if(req.url!==path)return reply(404,'Not found');
  if(saved)return reply(200,'<meta charset="utf-8"><h1>账号已保存</h1><p>可以回到聊天继续部署。设置页面已锁定。</p>');
  if(req.method==='GET')return reply(200,page);
  if(req.method!=='POST'||req.headers.origin!==origin||!String(req.headers['content-type']).startsWith('application/x-www-form-urlencoded'))return reply(403,'请求来源无效');
  if(busy)return reply(429,'正在保存，请稍候');
  busy=true;
  try{
   let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>8192)return reply(413,'请求过大');chunks.push(c);}
   const form=new URLSearchParams(Buffer.concat(chunks).toString());
   const accounts=[];
   for(const i of [1,2]){
    const email=(form.get('email'+i)||'').trim().toLowerCase(),password=form.get('password'+i)||'';
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||email.endsWith('@example.com')||password.length<12||password.length>128||password!==form.get('confirm'+i))return reply(400,'<meta charset="utf-8"><p>请检查邮箱、密码长度以及两次密码是否一致。返回上一页重试。</p>');
    const salt=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
    accounts.push({email,salt,iterations:PASSWORD_ITERATIONS,hash:await passwordHash(password,email,salt,secret)});
   }
   if(accounts[0].email===accounts[1].email)return reply(400,'两个账号必须使用不同邮箱');
   await mkdir(folder,{recursive:true,mode:0o700});
   await writeFile(resolve(folder,'login-secrets.json'),JSON.stringify({AUTH_SECRET:secret,LOGIN_ACCOUNTS:JSON.stringify(accounts)}),{mode:0o600});
   await writeFile(resolve(folder,'login-emails.json'),JSON.stringify(accounts.map(a=>a.email)),{mode:0o600});
   saved=true;console.log('SETUP_SAVED: two accounts configured; passwords were not stored.');
   reply(200,'<meta charset="utf-8"><h1>账号已保存 🍊</h1><p>可以回到聊天继续部署。请自行保管密码，不要发送到聊天中。</p>');
  }finally{busy=false;}
 }catch{reply(500,'设置未完成，请重新启动设置工具后再试。');}
});
server.listen(port,'127.0.0.1',()=>{port=server.address().port;origin=`http://127.0.0.1:${port}`;console.log(`Local account setup: ${origin}${path}`);});
