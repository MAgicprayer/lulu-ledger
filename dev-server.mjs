// Node 22.13+ local preview without npm. Does not send mail or emulate Cloudflare.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname,sep} from 'node:path';
import {createDB} from './tests/d1-adapter.js';
import worker from './src/worker.js';
import {passwordHash,PASSWORD_ITERATIONS} from './src/password.js';
const root=resolve(fileURLToPath(new URL('./static/',import.meta.url)));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const env={DB:createDB(process.env.LOCAL_DB||':memory:'),AUTH_SECRET:'local-development-only-at-least-32-characters',APP_ORIGIN:'http://localhost:8787',LOCAL_DEV:'true',ALLOWED_EMAILS:'alice@twofold.test,bob@twofold.test',ASSETS:{async fetch(req){let p;try{p=decodeURIComponent(new URL(req.url).pathname);}catch{return new Response('Bad path',{status:400});}const path=resolve(root,'.'+(p==='/'?'/index.html':p));if(!path.startsWith(root+sep))return new Response('Forbidden',{status:403});try{return new Response(await readFile(path),{headers:{'Content-Type':mime[extname(path)]||'application/octet-stream'}});}catch{return new Response('Not found',{status:404});}}}};
env.AUTH_MODE='password';
try{
 if(process.env.LOCAL_TEST_ACCOUNTS==='true')throw Object.assign(new Error('Use isolated local demo accounts'),{code:'ENOENT'});
 const configured=JSON.parse(await readFile(new URL('./.local/login-secrets.json',import.meta.url),'utf8'));
 Object.assign(env,configured);env.ALLOWED_EMAILS=JSON.parse(configured.LOGIN_ACCOUNTS).map(a=>a.email).join(',');
}catch(e){
 if(e.code!=='ENOENT')throw e;
 env.LOGIN_ACCOUNTS=JSON.stringify(await Promise.all(env.ALLOWED_EMAILS.split(',').map(async email=>{const salt='a'.repeat(64);return {email,salt,iterations:PASSWORD_ITERATIONS,hash:await passwordHash('Lulu-demo-only-123!',email,salt,env.AUTH_SECRET)};})));
}
const port=Number(process.env.PORT||8787);
const server=createServer(async(req,res)=>{try{const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>650000){res.writeHead(413);res.end();return;}chunks.push(chunk);}const request=new Request(`http://localhost:${port}${req.url}`,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});const r=await worker.fetch(request,env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch{res.writeHead(500);res.end('Local server error');}});
server.listen(port,'127.0.0.1',()=>console.log(`Local preview: http://localhost:${port}\nLocal accounts: configured accounts if present, otherwise alice@twofold.test / bob@twofold.test with demo password Lulu-demo-only-123!\nNo email sent. Database: ${process.env.LOCAL_DB?'local file':'in memory (resets on restart)'}`));
