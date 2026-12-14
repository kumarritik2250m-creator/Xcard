import {Capacitor,registerPlugin} from '@capacitor/core';
const XScanner=registerPlugin('XcardScanner');
const KS=registerPlugin('XcardKeystore');
import {App} from '@capacitor/app';
import {Browser} from '@capacitor/browser';
import {Camera,CameraResultType,CameraSource} from '@capacitor/camera';
import {TextRecognition} from '@capacitor-mlkit/text-recognition';
import {BiometricAuth} from '@aparajita/capacitor-biometric-auth';
import {FirebaseAuthentication} from '@capacitor-firebase/authentication';
import {initializeApp} from 'firebase/app';
import {initializeAuth,indexedDBLocalPersistence,GoogleAuthProvider,signInWithCredential,onAuthStateChanged,signOut} from 'firebase/auth';
import {getFirestore,doc,setDoc,getDoc,serverTimestamp} from 'firebase/firestore';
import {firebaseConfig} from './firebase-config.js';
import {seal,open,newSalt,makeKey,sealWith,openWith,exportKey,importKey} from './vault.js';
import {XcardNotificationReader} from '@xcard/notification-reader';
import {parsePaymentText,mergeTransactions,matchesSavedAccount} from './payment-engine.js';
import * as XLedger from './ledger.js';
window.XLedger=XLedger;
if(window.XApp&&window.XApp.rerender)window.XApp.rerender();
import {backoffMs,mergeAppState,syncState,isAuthError} from './sync-core.js';

if(Capacitor.isNativePlatform()){
const cloud=!/^PASTE/.test(firebaseConfig.apiKey);
let auth=null,db=null;
if(cloud){const fa=initializeApp(firebaseConfig);auth=initializeAuth(fa,{persistence:indexedDBLocalPersistence});db=getFirestore(fa)}
const A=()=>window.XApp;
function attachSavedAccount(tx,state=A().get()){
 if(!tx||!tx.accountHint)return tx;
 const suffix=String(tx.accountHint).slice(-4);
 const bank=(state.banks||[]).find(x=>String(x.last4||x.acc||'').replace(/\D/g,'').slice(-4)===suffix);
 if(bank){tx.account=bank.bank+' •••• '+suffix;tx.bankName=tx.bankName||bank.bank;tx.bankAccountId=bank.id;if(tx.reference&&['sms','gmail'].includes(tx.source)){tx.status='confirmed';tx.verifiedAt=tx.timestamp||Date.now();tx.confidence='bank-confirmed'}return tx}
 const card=(state.cards||[]).find(x=>String(x.last4||x.num||'').replace(/\D/g,'').slice(-4)===suffix);
 if(card){tx.account=(card.brand||'Card')+' •••• '+suffix;if(tx.reference&&['sms','gmail'].includes(tx.source)){tx.status='confirmed';tx.verifiedAt=tx.timestamp||Date.now();tx.confidence='bank-confirmed'}}
 return tx;
}
const st=document.createElement('style');
st.textContent=`.xo{position:fixed;inset:0;z-index:99999;background:linear-gradient(180deg,#1d3a9a,#0a0b1f 55%,#000);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:32px;text-align:center;font-family:'Plus Jakarta Sans',system-ui,sans-serif}.xo h2{margin:0;font-size:24px}.xo p{margin:0;color:#ffffff99;font-size:14px;line-height:1.5;max-width:300px}.xo button{height:54px;min-width:240px;padding:0 28px;border-radius:99px;background:#fff;color:#05060d;font:700 16px 'Plus Jakarta Sans',system-ui,sans-serif;border:0}.xo button.g{background:#ffffff1a;color:#fff}.xo input{width:100%;max-width:300px;height:52px;border-radius:16px;border:0;padding:0 16px;font-size:16px}.xo svg{width:84px;color:#fff}.xspin{width:34px;height:34px;border:3px solid #ffffff35;border-top-color:#fff;border-radius:50%;animation:xspin .8s linear infinite}@keyframes xspin{to{transform:rotate(360deg)}}.xo.xgmail{background:#050817bb;backdrop-filter:blur(5px);padding:20px}.xo.xgmail .xgmail-card{width:min(100%,340px);background:linear-gradient(160deg,#18285d,#090d20);border:1px solid #ffffff1a;border-radius:22px;padding:26px 22px;display:flex;flex-direction:column;align-items:center;gap:12px;box-shadow:0 18px 60px #0008}.xo.xgmail .xgmail-card h2{font-size:19px}.xo.xgmail .xgmail-card p{font-size:13px}.xo.xgmail .xgmail-card button{height:46px;min-width:180px;font-size:14px}.xo.xgmail .xgmail-card svg{width:38px}.xo.xgmail .xspin{width:22px;height:22px;border-width:2px}
/* Aura-inspired XCard sign-in, unlock and permission overlays */
.xo{background:radial-gradient(ellipse at 85% 5%,#986fff 0,transparent 42%),linear-gradient(155deg,#160a35 0%,#4f20bb 60%,#160a32 100%);font-family:'Manrope','Plus Jakarta Sans',system-ui,sans-serif;gap:16px}
.xo>svg{width:72px;height:54px;filter:drop-shadow(0 8px 22px #05010e66)}
.xo h2{font-size:27px;font-weight:800;letter-spacing:-.045em}
.xo p{font-size:14px;line-height:1.65;color:#ffffffb8}
.xo button{height:54px;min-width:250px;border-radius:16px;background:linear-gradient(100deg,#a88aff,#7441e7);color:#fff;font:800 15px 'Manrope',system-ui,sans-serif;box-shadow:0 12px 28px #10032355}
.xo button.g{background:#ffffff16;color:#fff;border:1px solid #ffffff30;box-shadow:none}
.xo input{height:54px;border-radius:15px;background:#ffffff;color:#201637;border:1px solid #ffffff90;font:700 15px 'Manrope',system-ui,sans-serif}
.xo.xgmail{background:#100720c9;backdrop-filter:blur(12px)}
.xo.xgmail .xgmail-card{background:linear-gradient(155deg,#2b145e,#140a2b);border:1px solid #ffffff25;border-radius:28px;box-shadow:0 24px 70px #05010d99}
.xo.xgmail .xgmail-card h2{font-size:21px}

/* Reference-matched XCard authentication screen: purple brand canvas + white rounded sign-in sheet. */
.xo.xlogin{
  display:block;overflow:hidden;padding:0;text-align:left;gap:0;
  color:#201735;background:
   radial-gradient(ellipse at 80% 18%,#8e5cf4 0%,transparent 42%),
   radial-gradient(ellipse at 15% 58%,#5522c4 0%,transparent 48%),
   linear-gradient(150deg,#170936 0%,#351078 55%,#5b28ca 100%);
  font-family:'Manrope',system-ui,sans-serif;
}
.xlogin-brand{
  position:absolute;inset:0 0 37% 0;padding:calc(env(safe-area-inset-top,0px) + 38px) 26px 18px;
  display:flex;flex-direction:column;align-items:center;justify-content:flex-start;
  color:#fff;text-align:center;overflow:hidden;
}
.xlogin-logo svg{width:50px;height:42px;filter:drop-shadow(0 8px 18px #05010c66)}
.xlogin-word{margin-top:8px;font-size:25px;font-weight:800;letter-spacing:-.055em}
.xlogin-brand>p{margin:7px 0 0;color:#ffffffbd;font-size:12px;font-weight:600;letter-spacing:.015em}
.xlogin-art{
  position:absolute;left:0;right:0;bottom:14px;height:44%;
  display:flex;align-items:center;justify-content:center;perspective:700px;
}
.xlogin-art:before{
  content:"";position:absolute;width:230px;height:170px;border-radius:50%;
  background:#9b6cff65;filter:blur(42px);
}
.xlogin-card{
  position:relative;width:min(78%,300px);height:148px;border-radius:20px;
  padding:18px 20px;color:#fff;text-align:left;overflow:hidden;
  background:linear-gradient(135deg,#a78aff 0%,#7040e7 45%,#32106f 100%);
  border:1px solid #ffffff5c;box-shadow:0 25px 48px #09021880;
  transform:rotate(-9deg);
}
.xlogin-card:after{
  content:"";position:absolute;width:190px;height:190px;right:-70px;top:-90px;
  border:1px solid #ffffff55;border-radius:50%;box-shadow:0 0 0 20px #ffffff0c,0 0 0 42px #ffffff0a;
}
.xlogin-chip{display:block;width:27px;height:21px;border-radius:5px;background:linear-gradient(135deg,#fff4d0,#d9c38d);box-shadow:inset 0 0 0 1px #fff8}
.xlogin-card b{position:absolute;right:19px;top:18px;font-size:10px;letter-spacing:.15em}
.xlogin-card i{display:block;margin-top:20px;font-style:normal;font-size:12px;letter-spacing:.13em;font-weight:700}
.xlogin-card small{display:block;margin-top:9px;font-size:7px;letter-spacing:.17em;color:#ffffffb5}
.xlogin-sheet{
  position:absolute;left:0;right:0;bottom:0;min-height:38%;
  padding:28px 25px max(28px,env(safe-area-inset-bottom));
  border-radius:30px 30px 0 0;background:#fff;color:#1d1730;
  box-shadow:0 -12px 38px #0b031d30;
}
.xlogin-sheet h2{margin:0;font-size:22px;font-weight:800;letter-spacing:-.045em;color:#171326}
.xlogin-sheet>p{margin:7px 0 22px;color:#8b8498;font-size:12px;line-height:1.55}
.xlogin-google{
  display:flex;align-items:center;justify-content:center;gap:11px;
  width:100%;height:52px!important;min-width:0!important;
  border-radius:14px!important;background:#fff!important;color:#231b34!important;
  border:1px solid #e9e5ef!important;box-shadow:0 5px 16px #2610440d!important;
  font:800 13px 'Manrope',system-ui,sans-serif!important;
}
.xlogin-google:disabled{opacity:.7}
.xgoogle-g{font-size:18px;font-weight:800;color:#4285f4}
.xlogin-error{min-height:17px;margin:9px 0 0!important;color:#c83e58!important;font-size:11px!important}
.xlogin-foot{display:block;margin-top:12px;text-align:center;color:#a39bad;font-size:9px;font-weight:600}
@media(max-height:680px){
 .xlogin-brand{inset:0 0 42% 0;padding-top:calc(env(safe-area-inset-top,0px) + 18px)}
 .xlogin-art{height:38%}
 .xlogin-card{height:125px}
 .xlogin-sheet{min-height:43%;padding-top:20px}
}

`;
document.head.appendChild(st);
const LOGO='<svg viewBox="0 0 64 48"><use href="#mark"/></svg>';
const ov=html=>{const o=document.createElement('div');o.className='xo';o.innerHTML=html;document.body.appendChild(o);return o};

// ---- timing guards so system dialogs (camera, fingerprint) don't re-lock the app
let busy=false;const hold=()=>{busy=true};const release=()=>setTimeout(()=>{busy=false},1500);

// ---- app lock (fingerprint / face / device PIN)
let lockEl=null;
async function tryUnlock(){
  hold();
  try{
    await BiometricAuth.authenticate({reason:'Unlock Xcard',cancelTitle:'Cancel',allowDeviceCredential:true,androidTitle:'Unlock Xcard',androidSubtitle:'Confirm it is you'});
    if(lockEl){lockEl.remove();lockEl=null}
    armIdle();
  }catch(e){}finally{release()}
}
function showLock(){
  if(lockEl)return;
  lockEl=ov(LOGO+'<h2>Xcard is locked</h2><p>Use your fingerprint, face or phone PIN to continue.</p><button id="xu">Unlock</button>');
  lockEl.querySelector('#xu').onclick=tryUnlock;
}
// Android back button: close sheet, go back a screen, exit from Home
App.addListener('backButton',()=>{
  if(lockEl){App.exitApp();return}
  if(document.querySelector('.xo'))return;
  if(!(A().back&&A().back()))App.exitApp();
});
// Lock only after the app has been in the background for two minutes.
const LOCK_MS=120000;let leftAt=0;
function armIdle(){} // Foreground inactivity must never trigger the app lock.
let appActive=true;   // background = no polling at all (saves battery); notifications stay safe in the durable native queue
App.addListener('appStateChange',({isActive})=>{
  appActive=isActive;if(isActive&&window.XN&&window.XN.gmailTick)window.XN.gmailTick();
  if(!isActive){if(!busy&&A().get().lock&&!lockEl)leftAt=Date.now();}
  else {if(A().get().lock&&leftAt&&Date.now()-leftAt>=LOCK_MS)showLock();leftAt=0;if(lockEl)tryUnlock();else armIdle();window.XN&&window.XN.syncPaymentNotifications&&window.XN.syncPaymentNotifications();}
});
if(A().get().lock)showLock();   // cover the screen immediately on launch
armIdle();

// ---- Google login via Firebase
function login(){
  return new Promise(res=>{
    const o=ov('<div class="xlogin-brand"><div class="xlogin-logo">'+LOGO+'</div><div class="xlogin-word">XCard</div><p>Modern tools for modern finance</p><div class="xlogin-art"><div class="xlogin-card"><span class="xlogin-chip"></span><b>XCARD</b><i>••••  ••••  ••••  2048</i><small>SMART MONEY TRACKER</small></div></div></div><section class="xlogin-sheet"><h2>Welcome back</h2><p>Sign in to keep your cards and bank details safely backed up.</p><button id="xg" class="xlogin-google"><span class="xgoogle-g">G</span>Continue with Google</button><p id="xe" class="xlogin-error"></p><small class="xlogin-foot">Your financial details stay protected with XCard.</small></section>');
    o.classList.add('xlogin');
    o.querySelector('#xg').onclick=async()=>{
      hold();
      const btn=o.querySelector('#xg');btn.disabled=true;btn.textContent='Connecting to Google…';
      try{
        const r=await FirebaseAuthentication.signInWithGoogle({useCredentialManager:false,skipNativeAuth:true});
        const c=await signInWithCredential(auth,GoogleAuthProvider.credential(r.credential.idToken));
        o.remove();res(c.user);
      }catch(e){o.querySelector('#xe').textContent='Sign-in failed: '+(e.message||e);btn.disabled=false;btn.innerHTML='<span class="xgoogle-g">G</span>Continue with Google'}
      finally{release()}
    };
  });
}
const user=()=>{const u=auth&&auth.currentUser;return u?{email:u.email,name:u.displayName,photoURL:u.photoURL,uid:u.uid}:null};
function ask(title){
  return new Promise(res=>{
    const o=ov('<h2>'+title+'</h2><p>Your data is encrypted on this phone before upload. If you forget this passphrase the backup cannot be opened.</p><input id="xp" type="password" placeholder="Passphrase (8+ characters)" autocomplete="off"><button id="xk">Continue</button><button class="g" id="xc">Cancel</button>');
    o.querySelector('#xk').onclick=()=>{const v=o.querySelector('#xp').value;o.remove();res(v)};
    o.querySelector('#xc').onclick=()=>{o.remove();res(null)};
  });
}
const vaultDoc=()=>doc(db,'users',user().uid,'vault','main');
const transactionsDoc=()=>doc(db,'users',user().uid,'transactions','main');
const txDeletedKey=()=> 'xcard.tx.deleted.'+(user()?user().uid:'local');
const appDataDoc=()=>doc(db,'users',user().uid,'appdata','main');
// ---- offline-first sync: persistent dirty flag, retry with backoff + jitter, status, conflict-safe merge
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}};
const tmo=(p,ms=20000)=>Promise.race([p,new Promise((_,j)=>setTimeout(()=>j(new Error('timeout')),ms))]);
let lastErr=null,failures=0,online=navigator.onLine!==false,syncing=false,syncT=null,retryT=null,ver=0,booted=false,reauthing=false;
const isDirty=()=>LS('xcard.dirty')==='1';
const hasData=s=>!!s&&((s.cards||[]).length+(s.banks||[]).length+(s.transactions||[]).length>0);
const notify=()=>window.dispatchEvent(new CustomEvent('xsync'));
const syncInfo=()=>({state:syncState({online,dirty:isDirty(),failures,lastSync:+LS('xcard.lastSync')||0}),lastSync:+LS('xcard.lastSync')||0,failures,code:(lastErr&&lastErr.code)||(lastErr&&lastErr.message)||''});
async function runSync(){
  if(syncing||!cloud||!db||!user()||!online)return;
  clearTimeout(retryT);syncing=true;const v=ver;notify();
  try{
    const a=await syncWholeApp(),t=await syncTransactionsCloud();
    if(a===null)return;                       // passphrase not entered yet: keep changes pending, do not overwrite cloud
    if(a&&t){failures=0;lastErr=null;if(ver===v)LS('xcard.dirty',null);LS('xcard.lastSync',String(Date.now()));if(ver!==v)syncT=setTimeout(runSync,300)}
    else throw lastErr||new Error('sync incomplete');
  }catch(e){
    failures++;
    if(isAuthError(e)&&!auth.currentUser&&!reauthing){reauthing=true;try{await login();failures=0;retryT=setTimeout(runSync,500)}catch(x){}finally{reauthing=false}}
    else retryT=setTimeout(runSync,backoffMs(failures));
  }finally{syncing=false;notify()}
}
window.addEventListener('online',()=>{online=true;failures=0;if(!booted)bootCloud();else if(isDirty())runSync();notify()});
window.addEventListener('offline',()=>{online=false;notify()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&online&&isDirty())runSync()});
async function syncTransactionsCloud(){
 if(!cloud||!db||!user())return false;
 try{
  // Use the same passphrase-derived AES-GCM key as the card/bank vault.
  if(!vkey){
   const appSnap=await tmo(getDoc(appDataDoc()));
   const appData=appSnap.exists()?appSnap.data():null;
   if(!await ensureKey(appData&&appData.salt?appData:null))return false;
  }
  const local=A().get().transactions||[];
  const ref=transactionsDoc(),remote=await tmo(getDoc(ref));
  let remoteItems=[],remoteDeleted=[];
  if(remote.exists()){
   const record=remote.data();
   if(record.encrypted){
    // Never overwrite data if an existing encrypted record cannot be decrypted.
    const opened=await openWith(vkey,record.encrypted);
    remoteItems=Array.isArray(opened.items)?opened.items:[];
    remoteDeleted=Array.isArray(opened.deletedIds)?opened.deletedIds:[];
   }else if(Array.isArray(record.items)){
    // One-time migration path for older plaintext transaction documents.
    remoteItems=record.items;
   }
  }
  let localDeleted=[];
  try{localDeleted=JSON.parse(LS(txDeletedKey())||'[]')}catch(e){}
  const deleted=[...new Set([...remoteDeleted,...localDeleted].map(String))];
  const deletedSet=new Set(deleted);
  const merged=mergeTransactions(remoteItems,local).filter(x=>!deletedSet.has(String(x.id)));
  const encrypted=await sealWith(vkey,{items:merged,deletedIds:deleted});
  await tmo(setDoc(ref,{version:1,encryption:'AES-256-GCM',encrypted,updatedAt:serverTimestamp()}));
  if(JSON.stringify(merged)!==JSON.stringify(local)){
   const state=A().get();state.transactions=merged;A().set(state);
  }
  return true;
 }catch(e){lastErr=e;console.warn('XCard encrypted transaction sync failed',e&&e.code||e&&e.message);return false}
}
// ---- automatic cloud sync: card numbers, CVV, account numbers and extra details are encrypted on the phone first
let vkey=null,vsalt=null,vcheck=null;
const KC=()=>'xcard.vk.'+(user()?user().uid:'');
const kEnc=async t=>(await KS.encrypt({text:t})).data,kDec=async d=>(await KS.decrypt({data:d})).text;
async function readKeyCache(){const raw=LS(KC());if(!raw)return null;if(raw.startsWith('ks1:')){try{return await kDec(raw.slice(4))}catch(e){return null}}return raw}
async function writeKeyCache(k){const raw=await exportKey(k);try{LS(KC(),'ks1:'+await kEnc(raw))}catch(e){LS(KC(),raw)}}
async function verifyKey(k,check){try{return (await openWith(k,check)).ok===1}catch(e){return false}}
async function ensureKey(data){
  if(vkey)return true;
  if(data&&data.salt&&data.check){
    vsalt=data.salt;vcheck=data.check;
    const raw=await readKeyCache();
    if(raw){try{const k=await importKey(raw);if(await verifyKey(k,vcheck)){vkey=k;if(!(LS(KC())||'').startsWith('ks1:'))await writeKeyCache(k);return true}}catch(e){}}
    LS(KC(),null);
    for(;;){
      const p=await ask('Enter your Xcard passphrase');
      if(!p)return false;
      const k=await makeKey(p,vsalt);
      if(await verifyKey(k,vcheck)){vkey=k;await writeKeyCache(k);return true}
      A().toast('Wrong passphrase, try again');
    }
  }
  for(;;){
    const p=await ask('Create a passphrase');
    if(!p)return false;
    if(p.length<8){A().toast('Use at least 8 characters');continue}
    const p2=await ask('Confirm your passphrase');
    if(p2!==p){A().toast('Passphrases did not match');continue}
    vsalt=newSalt();const k=await makeKey(p,vsalt);vcheck=await sealWith(k,{ok:1});vkey=k;
    await writeKeyCache(k);return true;
  }
}
async function syncWholeApp(){
 if(!cloud||!db||!user())return false;
 if(!vkey)return null;
 try{
  const st=JSON.parse(JSON.stringify(A().get())),hasLocalData=hasData(st);
  const sec={cards:{},banks:{},transactions:Array.isArray(st.transactions)?st.transactions:[]};
  delete st.transactions; // transaction history must never remain in Firestore's plaintext app state
  if(!hasLocalData){const r=await tmo(getDoc(appDataDoc()));if(r.exists()&&hasData(r.data().state))return null}   // never overwrite a non-empty backup with an empty phone
  (st.cards||[]).forEach(c=>{if(c.num||c.cvv||c.extra){sec.cards[c.id]={num:c.num||'',cvv:c.cvv||'',extra:c.extra||[]};delete c.num;delete c.cvv;delete c.extra}});
  (st.banks||[]).forEach(b=>{if(b.acc||b.extra){sec.banks[b.id]={acc:b.acc||'',extra:b.extra||[]};delete b.acc;delete b.extra}});
  await tmo(setDoc(appDataDoc(),{state:st,salt:vsalt,check:vcheck,secrets:await sealWith(vkey,sec),updatedAt:serverTimestamp()}));
  return true;
 }catch(e){lastErr=e;console.warn('XCard app data sync failed',e&&e.code);return false}
}
function queueCloudSync(){LS('xcard.dirty','1');ver++;clearTimeout(syncT);syncT=setTimeout(runSync,1200);notify()}
async function loadWholeApp(){
 const snap=await tmo(getDoc(appDataDoc()));
 const data=snap.exists()?snap.data():null;
 const ok=await ensureKey(data&&data.salt?data:null);
 if(data&&data.state&&A().replaceFromCloud){
  let st=data.state;
  // Migrate any older plaintext app-state transaction list into the encrypted payload.
  const legacyTransactions=Array.isArray(st.transactions)?st.transactions:[];
  let needsTransactionMigration=legacyTransactions.length>0;
  delete st.transactions;
  if(ok&&data.secrets){
   try{
    const sec=await openWith(vkey,data.secrets);
    (st.cards||[]).forEach(c=>{const x=sec.cards&&sec.cards[c.id];if(x){if(x.num)c.num=x.num;if(x.cvv)c.cvv=x.cvv;if(x.extra&&x.extra.length)c.extra=x.extra}});
    (st.banks||[]).forEach(b=>{const x=sec.banks&&sec.banks[b.id];if(x){if(x.acc)b.acc=x.acc;if(x.extra&&x.extra.length)b.extra=x.extra}});
    if(Array.isArray(sec.transactions)){st.transactions=sec.transactions;needsTransactionMigration=false}
    else st.transactions=legacyTransactions;
   }catch(e){console.warn('XCard could not open secrets',e);st.transactions=legacyTransactions}
  }else st.transactions=legacyTransactions;
  if(isDirty()||(hasData(A().get())&&!hasData(st))){st=mergeAppState(A().get(),st);LS('xcard.dirty','1')}   // unsynced changes, or an empty cloud copy: merge, never overwrite local data
  A().replaceFromCloud(st);
  if(needsTransactionMigration)LS('xcard.dirty','1');
  if(isDirty())queueCloudSync();
  else if(ok&&!data.secrets)await syncWholeApp();   // older plain copy: re-save it encrypted
  return true;
 }
 if(ok)await syncWholeApp();
 return false;
}

// ---- Gmail OAuth connection + server-side background transaction sync
const GMAIL_API='https://xcard-gmail-backend.kumarritik2250m.workers.dev';
let gmailOverlay=null,gmailCallbackHandled=false,gmailWasScanning=false,gmailLastError='',gmailState={connected:false,initialComplete:false};
function clearGmailOverlay(){if(gmailOverlay){gmailOverlay.remove();gmailOverlay=null}}
function gmailNotice(message){if(window.XN&&XN.toast)XN.toast(message);else console.warn(message)}
function xcardRegisteredAt(){
 const created=auth&&auth.currentUser&&auth.currentUser.metadata&&auth.currentUser.metadata.creationTime;
 const value=created?Date.parse(created):NaN;
 return Number.isFinite(value)&&value>0?value:Date.now();
}
async function initializeGmailScan(){
 if(!gmailState.connected)return;
 try{await gmailApi('gmailInitializeScan','POST',{registeredAt:xcardRegisteredAt()});}
 catch(e){console.warn('Gmail scan initialization deferred',e&&e.message)}
}
async function gmailApi(path,method='GET',body=null){
 const u=auth&&auth.currentUser;if(!u)throw new Error('XCard Google account is not signed in');
 const token=await u.getIdToken(true);
 const response=await fetch(GMAIL_API+'/'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 let data={};try{data=await response.json()}catch(e){}
 if(!response.ok)throw new Error(data.error||('Gmail server error '+response.status));
 return data;
}
const BANK_MAIL_DOMAINS=['kotak.bank.in','kotak.com','hdfcbank.com','hdfcbank.net','icicibank.com','sbi.co.in','onlinesbi.sbi','axisbank.com','axisbank.co.in','pnb.co.in','bankofbaroda.com','canarabank.com','unionbankofindia.bank.in','idfcfirstbank.com','federalbank.co.in','indusind.com','yesbank.in','rblbank.com','aubank.in','idbi.co.in','bandhanbank.com','indianbank.in','centralbankofindia.co.in','bankofindia.co.in','uco.bank.in','iob.in','dbs.com','hsbc.co.in','standardchartered.com'];
function isBankGmailTransaction(t){
 const source=String(t.bankDomain||t.bankEmail||t.sourceApp||'').toLowerCase();
 return BANK_MAIL_DOMAINS.some(domain=>source===domain||source.endsWith('.'+domain)||source.endsWith('· '+domain)||source.includes('@'+domain));
}
async function fetchGmailTransactions(){
 const u=auth&&auth.currentUser;if(!u)return {added:0,more:false};
 const state=A().get();
 const suffixes=[...(state.cards||[]),...(state.banks||[])].map(x=>String(x.last4||x.num||x.acc||'').replace(/\D/g,'').slice(-4)).filter(x=>/^\d{4}$/.test(x));
 const signature=[...new Set(suffixes)].sort().join(',');
 if(!signature)return {added:0,more:false};
 const key='xcard.gmail.cursor.'+u.uid,signatureKey='xcard.gmail.account-set.'+u.uid;
 // Restart the local page cursor whenever saved cards/bank accounts change, so newly added accounts can match older imported emails.
 if(LS(signatureKey)!==signature){LS(key,null);LS(signatureKey,signature)}
 const cursor=LS(key)||'';
 const data=await gmailApi('gmailGetTransactions'+(cursor?'?cursor='+encodeURIComponent(cursor):''));
 const savedState=A().get();
 const items=(Array.isArray(data.items)?data.items:[]).filter(t=>isBankGmailTransaction(t)&&/^\d{4}$/.test(String(t.accountHint||''))&&matchesSavedAccount(String(t.accountHint),savedState)).map(t=>attachSavedAccount(t,savedState));
 const current=A().get(),before=(current.transactions||[]).length;
 const retained=(current.transactions||[]).filter(t=>t.source!=='gmail'||(isBankGmailTransaction(t)&&/^\d{4}$/.test(String(t.accountHint||''))&&matchesSavedAccount(String(t.accountHint),current)));
 const merged=mergeTransactions(retained,items);
 if(JSON.stringify(merged)!==JSON.stringify(current.transactions||[])){current.transactions=merged;A().set(current)}
 const added=Math.max(0,merged.length-before);
 if(data.lastCursor)LS(key,data.lastCursor);
 LS('xcard.gmail.more.'+u.uid,data.nextCursor?'1':null);
 return {added,more:!!data.nextCursor};
}
// Foreground-only Gmail polling: fast while the first scan runs, slow afterwards, never in the background.
let gmailT=null,gmailBusy=false;
async function gmailTick(){
  clearTimeout(gmailT);
  if(!appActive||document.visibilityState!=='visible'||!online||!gmailState.connected){gmailT=setTimeout(gmailTick,gmailState.connected?30000:60000);return}
  if(!gmailBusy){gmailBusy=true;try{await refreshGmailStatus()}catch(e){}finally{gmailBusy=false}}
  gmailT=setTimeout(gmailTick,gmailState.initialComplete?90000:15000);
}
async function refreshGmailStatus({sync=true}={}){
 try{
  gmailState=await gmailApi('gmailConnectionStatus');
  if(gmailState.connected){
   await initializeGmailScan();
   gmailState=await gmailApi('gmailConnectionStatus');
   if(sync)await fetchGmailTransactions();
  }
  notify();return gmailState;
 }catch(e){gmailState={...gmailState,error:e.message};notify();console.warn('Gmail background sync deferred',e&&e.message);return gmailState}
}
Browser.addListener('browserFinished',async()=>{
 if(!gmailCallbackHandled){try{await refreshGmailStatus({sync:true})}catch(e){console.warn('Gmail callback refresh deferred',e)}}
});
App.addListener('appUrlOpen',async({url})=>{
 try{
  const u=new URL(url);if(u.protocol!=='xcard:'||u.hostname!=='gmail-connected')return;
  gmailCallbackHandled=true;clearGmailOverlay();
  const status=u.searchParams.get('status')||'error';
  if(status==='connected'){
   await refreshGmailStatus({sync:true});
   gmailNotice('Gmail connected. Background transaction sync is active.');
  }else gmailNotice('Gmail permission was not completed. You can connect again from Profile.');
 }catch(e){clearGmailOverlay();console.warn('Gmail callback handling failed',e)}
});
async function importGmailTransactions(){
 if(!Capacitor.isNativePlatform())throw new Error('Gmail sync is available in the Android app');
 if(!online)throw new Error('Connect to the internet before connecting Gmail');
 try{
  const status=await refreshGmailStatus({sync:true});
  if(status.connected)return {connected:true};
  const result=await gmailApi('gmailAuthUrl','POST',{registeredAt:xcardRegisteredAt()});
  gmailCallbackHandled=false;
  await Browser.open({url:result.url,presentationStyle:'fullscreen'});
  return {pending:true};
 }catch(e){
  clearGmailOverlay();
  gmailNotice((e&&e.message==='Failed to fetch')?'Gmail connection is temporarily unavailable. It will retry when the app is online.':(e.message||'Could not connect Gmail.'));
  console.warn('Gmail connection failed',e);return {error:e.message};
 }
}
async function disconnectGmail(){
 try{await gmailApi('gmailDisconnect','POST');gmailState={connected:false,initialComplete:false};notify();return true}
 catch(e){gmailNotice('Could not disconnect Gmail. Please try again.');return false}
}
// ---- public API used by the app
let notificationSyncing=false,notificationAgain=false;
window.XN={
  canScan:true,cloud,user,
  async paymentStatus(){try{return await XcardNotificationReader.status()}catch(e){return {enabled:false,unsupported:true}}},
  async setCloudSync(enabled){return await syncWholeApp()},
  async syncCloudNow(){return await syncTransactionsCloud()},
  queueCloudSync,syncInfo,strip,seal,wipe:wipeLocal,
  parseSms(text){const t=parsePaymentText(text,{source:'sms',sourceApp:'Bank SMS'});return t?attachSavedAccount(t):null},
  importSms(text){const t=parsePaymentText(text,{source:'sms',sourceApp:'Bank SMS'});if(!t)return false;const current=A().get();current.transactions=mergeTransactions(current.transactions||[],[attachSavedAccount(t,current)]);A().set(current);return true},
  importGmailTransactions,
  gmailState:()=>gmailState,
  refreshGmailStatus,gmailTick,
  async refreshNow(){if(!online)throw new Error('No internet connection');await window.XN.syncPaymentNotifications();if(gmailState.connected)await refreshGmailStatus({sync:true});if(isDirty())await runSync();return true},
  disconnectGmail,
  markTransactionDeleted(id){
    const key=String(id||'');if(!key)return;
    let ids=[];try{ids=JSON.parse(LS(txDeletedKey())||'[]')}catch(e){}
    if(!ids.includes(key)){ids.push(key);LS(txDeletedKey(),JSON.stringify(ids))}
    queueCloudSync();
  },
  async enablePaymentTracking(){try{await XcardNotificationReader.openSettings();return true}catch(e){A().toast('Notification access settings could not be opened');return false}},
  async requestStartupPermissions(){
    try{await Camera.requestPermissions({permissions:['camera']})}catch(e){console.warn('Camera permission request',e)}
    try{
      const status=await XcardNotificationReader.status();
      if(!status.enabled&&!localStorage.getItem('xcard.notification.prompted')){
        localStorage.setItem('xcard.notification.prompted','1');
        const o=ov('<h2>Enable payment notifications</h2><p>Allow XCard notification access to detect visible UPI and bank payment alerts. You can skip this and enable it later in Profile.</p><button id="xnp">Open settings</button><button class="g" id="xns">Not now</button>');
        o.querySelector('#xnp').onclick=async()=>{o.remove();await XcardNotificationReader.openSettings()};
        o.querySelector('#xns').onclick=()=>o.remove();
      }
    }catch(e){console.warn('Notification permission check',e)}
  },
  async syncPaymentNotifications(){
    if(notificationSyncing){notificationAgain=true;return 0}
    notificationSyncing=true;notificationAgain=false;
    let added=0;
    try{
      const state=await XcardNotificationReader.status();
      if(!state.enabled)return 0;
      // Read bounded batches, persist transactions first, then acknowledge queue IDs.
      // A crash or storage error before ack leaves the batch available for retry.
      for(let pass=0;pass<20;pass++){
        const batch=await XcardNotificationReader.peek({limit:200});
        const items=batch.items||[];
        if(!items.length)break;
        const found=items.map(n=>parsePaymentText((n.title||'')+' '+(n.text||''),{
          packageName:n.packageName,postTime:n.postTime,notificationId:n.eventId||n.queueId,
          source:'notification',sourceApp:n.packageName
        })).filter(Boolean).map(t=>attachSavedAccount(t));
        if(found.length){
          const current=A().get();
          const before=(current.transactions||[]).length;
          current.transactions=mergeTransactions(current.transactions||[],found);
          A().set(current);
          added+=Math.max(0,current.transactions.length-before);
        }
        const ids=items.map(n=>n.queueId).filter(Boolean);
        if(ids.length)await XcardNotificationReader.ack({ids});
        if(items.length<200)break;
      }
      return added;
    }catch(e){console.warn('XCard notification processing paused; queued items will retry',e&&e.message);return added}
    finally{notificationSyncing=false;if(notificationAgain)setTimeout(()=>window.XN.syncPaymentNotifications(),150)}
  },
  async scanLive(){
    hold();
    try{return await XScanner.scan()}finally{release()}
  },
  async scanText(){
    hold();
    try{
      const ph=await Camera.getPhoto({quality:90,resultType:CameraResultType.Uri,source:CameraSource.Camera,correctOrientation:true});
      let p=ph.path||ph.webPath;if(!/^(file|content):\/\//.test(p))p='file://'+p;
      return (await TextRecognition.processImage({path:p})).text;   // on-device ML Kit
    }catch(e){if(/cancel/i.test((e&&e.message)||''))throw {cancelled:true};throw e}
    finally{release()}
  },
  async setLock(on){
    hold();
    try{
      const info=await BiometricAuth.checkBiometry();
      if(!info.isAvailable){A().toast('Set up a fingerprint, face or screen lock on your phone first');return false}
      await BiometricAuth.authenticate({reason:on?'Turn on app lock':'Turn off app lock',cancelTitle:'Cancel',allowDeviceCredential:true,androidTitle:'Xcard',androidSubtitle:'Confirm it is you'});
      return true;
    }catch(e){return false}finally{release()}
  },
  async backup(state){
    const pass=await ask('Backup passphrase');
    if(pass===null)return 'Cancelled';
    if(pass.length<8)return 'Passphrase must be at least 8 characters';
    try{await setDoc(vaultDoc(),{...await seal(state,pass),updatedAt:serverTimestamp()});return 'Backup saved to the cloud'}
    catch(e){return 'Backup failed: '+(e.message||e)}
  },
  async restore(){
    const pass=await ask('Backup passphrase');
    if(!pass)return null;
    try{
      const s=await getDoc(vaultDoc());
      if(!s.exists()){A().toast('No backup found for this account');return null}
      return await open(s.data(),pass);
    }catch(e){A().toast('Wrong passphrase or damaged backup');return null}
  },
  async signOut(){
 if(isDirty()){await runSync();if(isDirty()&&!confirm('Some changes have not been backed up yet. Signing out will remove them from this phone. Sign out anyway?'))return false}
 try{if(gmailState&&gmailState.connected)await gmailApi('gmailDisconnect','POST')}catch(e){console.warn('Gmail disconnect during sign-out failed',e.message)}
 gmailState={connected:false,initialComplete:false};
 LS('xcard.dirty',null);LS('xcard.lastSync',null);failures=0;booted=false;
 vkey=null;vsalt=null;vcheck=null;
 try{await FirebaseAuthentication.signOut()}catch(e){}
 try{await signOut(auth)}catch(e){}
 localStorage.removeItem('xcard.auth.uid');
 if(A().reset)A().reset();
 await login();
 const fresh=auth.currentUser;
 if(fresh){localStorage.setItem('xcard.auth.uid',fresh.uid);try{await loadWholeApp();booted=true}catch(e){}}
 return true;
}
};

// ---- local at-rest protection: card numbers, CVV, account numbers and extra fields are stored encrypted with a hardware-backed Keystore key
let secOn=LS('xcard.sec.on')==='1',hydrated=!secOn,sealQ=Promise.resolve();
const SECF={cards:['num','cvv','extra'],banks:['acc','extra']};
const secretsOf=s=>{const o={cards:{},banks:{}};for(const k of ['cards','banks'])(s[k]||[]).forEach(x=>{const r={};let any=false;SECF[k].forEach(f=>{if(x[f]&&(!Array.isArray(x[f])||x[f].length)){r[f]=x[f];any=true}});if(any)o[k][x.id]=r});return o};
function strip(s){
  if(!secOn)return s;
  const c=JSON.parse(JSON.stringify(s));
  for(const k of ['cards','banks'])(c[k]||[]).forEach(x=>SECF[k].forEach(f=>{x[f]=f==='extra'?[]:''}));
  return c;
}
function seal(s){
  if(!hydrated)return;
  const snap=JSON.stringify(secretsOf(s));
  sealQ=sealQ.then(async()=>{
    try{
      const enc=await kEnc(snap);
      if(!secOn){if(await kDec(enc)!==snap)throw new Error('verify');LS('xcard.sec',enc);LS('xcard.sec.on','1');secOn=true;A().persist()}   // plaintext is removed only after a verified round trip
      else LS('xcard.sec',enc);
    }catch(e){if(secOn){secOn=false;LS('xcard.sec.on',null);A().persist()}}   // Keystore failed: fall back to the previous storage rather than lose data
  });
}
async function hydrateLocal(){
  if(!secOn){hydrated=true;return}
  try{const enc=LS('xcard.sec');if(enc){const sec=JSON.parse(await kDec(enc));A().hydrate(sec)}}catch(e){console.warn('XCard local secrets unavailable; cloud restore will refill them')}
  hydrated=true;
}
function wipeLocal(){LS('xcard.sec',null);LS('xcard.sec.on',null);secOn=false;hydrated=true}

// ---- startup (offline tolerant: local data is always available, cloud work is retried when online)
async function bootCloud(){
  if(!cloud||!online||!auth||!auth.currentUser)return;
  try{
    const u=auth.currentUser;
    const hasCloudState=await loadWholeApp();
    const s=A().get();
    const googleName=u.displayName||(u.email?u.email.split('@')[0]:'');
    if(googleName&&(!s.name||s.name==='Xcard User')){s.name=googleName;A().set(s)}
    await syncTransactionsCloud();
    if(!hasCloudState)await syncWholeApp();
    booted=true;
    if(isDirty())runSync();
  }catch(e){console.warn('XCard cloud boot postponed',e&&e.code||e&&e.message)}
}
async function start(){
  await hydrateLocal();
  if(lockEl)await tryUnlock();
  if(!cloud)return;
  await window.XN.requestStartupPermissions();
  await window.XN.syncPaymentNotifications();
  let u=await new Promise(r=>{const un=onAuthStateChanged(auth,x=>{un();r(x)})});
  if(!u){if(!online)return;u=await login()}   // offline without a saved session: keep working locally
  const previousUid=localStorage.getItem('xcard.auth.uid');
  if(previousUid&&previousUid!==u.uid){if(A().reset)A().reset();LS('xcard.dirty',null);LS('xcard.lastSync',null)}   // account isolation
  localStorage.setItem('xcard.auth.uid',u.uid);
  await bootCloud();
  // Gmail sync resumes silently. The user grants Google permission only from the explicit Profile action.
  if(online&&Capacitor.isNativePlatform()){
    try{await refreshGmailStatus({sync:true});}
    catch(e){console.warn('XCard Gmail background sync deferred',e&&e.message)}
  }
  if(online&&Capacitor.isNativePlatform())gmailTick();
}
document.readyState==='complete'?start():window.addEventListener('load',start);
// event-driven: the Android listener signals the moment a payment notification is queued; the slow poll is only a safety net
let payT=null;const payNow=()=>{clearTimeout(payT);payT=setTimeout(()=>window.XN.syncPaymentNotifications(),250)};
XcardNotificationReader.addListener('payment',payNow).catch(()=>{});
setInterval(()=>{if(appActive&&document.visibilityState==='visible')window.XN.syncPaymentNotifications()},60000);
}
