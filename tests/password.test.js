import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {createDB} from './d1-adapter.js';
import {passwordHash,PASSWORD_ITERATIONS} from '../src/password.js';
const secret='test-pepper-at-least-32-characters-long';
const emails=['alice@test.invalid','bob@test.invalid'];
const password='Lulu-test-password-123!';
const accounts=await Promise.all(emails.map(async email=>{const salt='a'.repeat(64);return {email,salt,iterations:PASSWORD_ITERATIONS,hash:await passwordHash(password,email,salt,secret)};}));
function setup(){const env={DB:createDB(),AUTH_SECRET:secret,LOGIN_ACCOUNTS:JSON.stringify(accounts),ALLOWED_EMAILS:emails.join(','),APP_ORIGIN:'https://ledger.test.invalid',LOCAL_DEV:'false'};let cookie='';return {env,call:async(path,data,origin=env.APP_ORIGIN)=>{const res=await worker.fetch(new Request(env.APP_ORIGIN+'/api/'+path,{method:data?'POST':'GET',headers:{Origin:origin,Cookie:cookie,...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined}),env);if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];return {status:res.status,headers:res.headers,data:await res.json()};}};}
test('免费密码登录无需邮件服务，设置安全Cookie，退出后不能访问',async()=>{const {env,call}=setup();try{
 const r=await call('auth/login',{email:emails[0].toUpperCase(),password});assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/HttpOnly/);assert.match(r.headers.get('set-cookie'),/Secure/);assert.equal(r.data.password,undefined);
 assert.equal((await call('state')).data.user.email,emails[0]);assert.equal((await call('auth/logout',{})).status,200);assert.equal((await call('state')).status,401);
}finally{env.DB.close();}});
test('错误密码和未配置邮箱均不能创建账号；默认关闭旧验证码与注册入口',async()=>{const {env,call}=setup();try{
 for(const data of [{email:emails[0],password:'wrong-password-123'},{email:'stranger@test.invalid',password},{email:emails[0],password:'short'}])assert.equal((await call('auth/login',data)).status,401);
 assert.equal(env.DB.raw.prepare('SELECT count(*) AS n FROM users').get().n,0);
 for(const p of ['auth/code','auth/verify'])assert.equal((await call(p,{email:emails[0],code:'00000000'})).status,404);
 assert.equal((await call('auth/login',{email:emails[0],password},'https://evil.invalid')).status,403);
}finally{env.DB.close();}});
test('密码登录限流，不泄露配置；重置密码使旧登录立即失效',async()=>{const {env,call}=setup();try{
 assert.equal((await call('auth/login',{email:emails[0],password})).status,200);
 env.LOGIN_ACCOUNTS=JSON.stringify(accounts.map(a=>({...a,hash:'b'.repeat(64)})));
 assert.equal((await call('state')).status,401);
 for(let i=0;i<9;i++)assert.equal((await call('auth/login',{email:emails[0],password})).status,401);
 assert.equal((await call('auth/login',{email:emails[0],password})).status,429);
}finally{env.DB.close();}});
test('配置缺失或两个账号与允许名单不一致时拒绝登录',async()=>{const {env,call}=setup();try{
 delete env.LOGIN_ACCOUNTS;assert.equal((await call('auth/login',{email:emails[0],password})).status,503);
 env.LOGIN_ACCOUNTS=JSON.stringify(accounts);env.ALLOWED_EMAILS=emails[0]+',other@test.invalid';assert.equal((await call('auth/login',{email:emails[0],password})).status,503);
}finally{env.DB.close();}});
