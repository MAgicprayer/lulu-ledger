// Shared by the Worker and the local account setup tool. Never store plaintext passwords.
const enc=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
export const PASSWORD_ITERATIONS=100000;
export async function passwordHash(password,email,salt,pepper){
  const hmac=await crypto.subtle.importKey('raw',enc.encode(pepper),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const material=await crypto.subtle.sign('HMAC',hmac,enc.encode(email+'\0'+password));
  const key=await crypto.subtle.importKey('raw',material,'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:PASSWORD_ITERATIONS},key,256));
}
export function equalHash(a,b){
  if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
  let mismatch=0;for(let i=0;i<a.length;i++)mismatch|=a.charCodeAt(i)^b.charCodeAt(i);return mismatch===0;
}
export function loginAccounts(value){
  const accounts=JSON.parse(value||'null');
  if(!Array.isArray(accounts)||accounts.length!==2||new Set(accounts.map(a=>a.email)).size!==2||accounts.some(a=>typeof a.email!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)||a.email!==a.email.toLowerCase()||!/^[a-f0-9]{64}$/.test(a.salt)||!/^[a-f0-9]{64}$/.test(a.hash)||a.iterations!==PASSWORD_ITERATIONS))throw Error('Invalid login accounts');
  return accounts;
}
