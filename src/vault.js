// Client-side encryption: data is encrypted on the phone (AES-GCM, key from your passphrase) before it goes to Firebase.
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=a=>{let s='';new Uint8Array(a).forEach(c=>s+=String.fromCharCode(c));return btoa(s)};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function kdf(pass,salt){
  const km=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function seal(obj,pass){
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await kdf(pass,salt),enc.encode(JSON.stringify(obj)));
  return {salt:b64(salt),iv:b64(iv),data:b64(ct)};
}
export async function open(d,pass){
  const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(d.iv)},await kdf(pass,unb64(d.salt)),unb64(d.data));
  return JSON.parse(dec.decode(pt));
}

// ---- keyed helpers: derive the key once, then encrypt many times (used by automatic cloud sync)
export const newSalt=()=>b64(crypto.getRandomValues(new Uint8Array(16)));
export async function makeKey(pass,saltB64){
  const km=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:unb64(saltB64),iterations:250000,hash:'SHA-256'},km,{name:'AES-GCM',length:256},true,['encrypt','decrypt']);
}
export async function sealWith(key,obj){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(obj)));
  return {iv:b64(iv),data:b64(ct)};
}
export async function openWith(key,d){
  const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(d.iv)},key,unb64(d.data));
  return JSON.parse(dec.decode(pt));
}

export const exportKey=key=>crypto.subtle.exportKey('raw',key).then(b64);
export const importKey=raw=>crypto.subtle.importKey('raw',unb64(raw),{name:'AES-GCM'},true,['encrypt','decrypt']);
export const importLegacyKey=raw=>crypto.subtle.importKey('raw',unb64(raw),{name:'AES-GCM'},true,['encrypt','decrypt']);


// ---- recovery wrapping: a random vault key can be unlocked by either passphrase or recovery key.
export async function makeVaultKey(){
  return crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
}
export function makeRecoveryKey(){
  const bytes=crypto.getRandomValues(new Uint8Array(24));
  const hex=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
  return hex.match(/.{1,8}/g).join('-');
}
export async function wrapVaultKey(vaultKey,wrappingKey){
  return sealWith(wrappingKey,{key:await exportKey(vaultKey),kind:'xcard-vault-key-v1'});
}
export async function unwrapVaultKey(envelope,wrappingKey){
  const data=await openWith(wrappingKey,envelope);
  if(!data||data.kind!=='xcard-vault-key-v1'||typeof data.key!=='string')throw new Error('Invalid recovery envelope');
  return importKey(data.key);
}
