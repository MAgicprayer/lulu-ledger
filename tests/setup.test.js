import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import worker from '../src/worker.js';
import {createDB} from './d1-adapter.js';

test('本机设置：保留表单Origin，拒绝空/跨站来源；保存摘要与私有权限，生成账号可直接登录', {timeout:15000},async()=>{
 const folder=await mkdtemp(join(tmpdir(),'lulu-setup-test-'));
 const proc=spawn(process.execPath,[fileURLToPath(new URL('../configure-login.mjs',import.meta.url))],{env:{...process.env,SETUP_PORT:'0',SETUP_DIR:folder},stdio:['ignore','pipe','pipe']});
 let output='';proc.stdout.on('data',b=>{output+=b;});proc.stderr.on('data',b=>{output+=b;});
 const exited=new Promise(resolve=>proc.once('exit',resolve));
 let db;
 try{
  const url=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Setup server startup timeout')),5000);
   proc.once('error',e=>{clearTimeout(timer);reject(e);});
   proc.stdout.on('data',()=>{const match=output.match(/Local account setup: (http:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(match[1]);}});
  });
  const origin=new URL(url).origin;
  const page=await fetch(url);assert.equal(page.headers.get('referrer-policy'),'same-origin');assert.equal(page.status,200);
  const password='Setup-test-password-123!';
  const form=new URLSearchParams({email1:'alice@setup.invalid',email2:'bob@setup.invalid',password1:password,confirm1:password,password2:password,confirm2:password});
  for(const bad of [null,'null','https://evil.invalid']){
   const response=await fetch(url,{method:'POST',headers:bad===null?{}:{Origin:bad},body:form});assert.equal(response.status,403);
  }
  await assert.rejects(readFile(join(folder,'login-secrets.json')),{code:'ENOENT'});
  const result=await fetch(url,{method:'POST',headers:{Origin:origin},body:form});assert.equal(result.status,200);assert.match(await result.text(),/账号已保存/);
  const raw=await readFile(join(folder,'login-secrets.json'),'utf8');assert.ok(!raw.includes(password));assert.ok(!output.includes(password));
  assert.equal((await stat(join(folder,'login-secrets.json'))).mode&0o777,0o600);
  const secrets=JSON.parse(raw),accounts=JSON.parse(secrets.LOGIN_ACCOUNTS);assert.equal(accounts.length,2);
  db=createDB();const env={...secrets,DB:db,ALLOWED_EMAILS:accounts.map(a=>a.email).join(','),APP_ORIGIN:'https://test.invalid',LOCAL_DEV:'false'};
  const login=await worker.fetch(new Request(env.APP_ORIGIN+'/api/auth/login',{method:'POST',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify({email:accounts[0].email,password})}),env);assert.equal(login.status,200);
  const before=raw;await fetch(url,{method:'POST',headers:{Origin:origin},body:form});assert.equal(await readFile(join(folder,'login-secrets.json'),'utf8'),before);
 }finally{db?.close();proc.kill('SIGTERM');await exited;await rm(folder,{recursive:true,force:true});}
});
