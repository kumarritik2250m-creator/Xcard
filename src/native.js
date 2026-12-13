import {Capacitor,registerPlugin} from '@capacitor/core';
const XScanner=registerPlugin('XcardScanner');
const KS=registerPlugin('XcardKeystore');
import {App} from '@capacitor/app';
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
const st=document.createElement('style');
st.textContent=`.xo{position:fixed;inset:0;z-index:99999;background:linear-gradient(180deg,#1d3a9a,#0a0b1f 55%,#000);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:32px;text-align:center;font-family:'Plus Jakarta Sans',system-ui,sans-serif}.xo h2{margin:0;font-size:24px}.xo p{margin:0;color:#ffffff99;font-size:14px;line-height:1.5;max-width:300px}.xo button{height:54px;min-width:240px;padding:0 28px;border-radius:99px;background:#fff;color:#05060d;font:700 16px 'Plus Jakarta Sans',system-ui,sans-serif;border:0}.xo button.g{background:#ffffff1a;color:#fff}.xo input{width:100%;max-width:300px;height:52px;border-radius:16px;border:0;padding:0 16px;font-size:16px}.xo svg{width:84px;color:#fff}`;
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
// Lock only after 2 minutes away from the app, or 2 minutes without touching it
const LOCK_MS=120000;let leftAt=0,idleT=null;
function armIdle(){clearTimeout(idleT);if(A().get().lock&&!lockEl)idleT=setTimeout(()=>{if(!busy&&A().get().lock&&!lockEl){showLock();tryUnlock()}},LOCK_MS)}
['touchstart','pointerdown','keydown','scroll'].forEach(ev=>document.addEventListener(ev,armIdle,{passive:true,capture:true}));
App.addListener('appStateChange',({isActive})=>{
  if(!isActive){if(!busy&&A().get().lock&&!lockEl)leftAt=Date.now();}
  else {if(A().get().lock&&leftAt&&Date.now()-leftAt>=LOCK_MS)showLock();leftAt=0;if(lockEl)tryUnlock();else armIdle();window.XN&&window.XN.syncPaymentNotifications&&window.XN.syncPaymentNotifications();}
});
if(A().get().lock)showLock();   // cover the screen immediately on launch
armIdle();

// ---- Google login via Firebase
function login(){
  return new Promise(res=>{
    const o=ov(LOGO+'<h2>Welcome to Xcard</h2><p>Sign in with Google to keep your cards and banks backed up.</p><button id="xg">Continue with Google</button><p id="xe" style="color:#ff8a80"></p>');
    o.querySelector('#xg').onclick=async()=>{
      hold();
      try{
        const r=await FirebaseAuthentication.signInWithGoogle({useCredentialManager:false,skipNativeAuth:true});
        const c=await signInWithCredential(auth,GoogleAuthProvider.credential(r.credential.idToken));
        o.remove();res(c.user);
      }catch(e){o.querySelector('#xe').textContent='Sign-in failed: '+(e.message||e)}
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

// ---- Gmail transaction import (explicit user action; read-only, last 3 months)
const GMAIL_SCOPE='https://www.googleapis.com/auth/gmail.readonly';
function gmailDecode(data=''){
  const b64=String(data).replace(/-/g,'+').replace(/_/g,'/');
  const bin=atob(b64+'='.repeat((4-b64.length%4)%4));
  const bytes=Uint8Array.from(bin,c=>c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}
function gmailPayloadText(payload){
  const plain=[],html=[];
  const walk=p=>{
    if(!p)return;
    const mime=String(p.mimeType||'').toLowerCase();
    if(p.body&&p.body.data){
      try{const value=gmailDecode(p.body.data);if(mime==='text/plain')plain.push(value);else if(mime==='text/html')html.push(value)}catch(e){}
    }
    (p.parts||[]).forEach(walk);
  };
  walk(payload);
  const raw=plain.join('\n')||html.join('\n');
  return raw.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi,' ')
    .replace(/<br\s*\/?>|<\/p>|<\/div>|<\/tr>/gi,'\n')
    .replace(/<[^>]+>/g,' ')
    .replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
    .replace(/&#39;|&apos;/gi,"'").replace(/&quot;/gi,'"')
    .replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();
}
async function gmailRequest(path,token){
  const response=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/'+path,{
    headers:{Authorization:'Bearer '+token,Accept:'application/json'}
  });
  if(!response.ok){
    let detail='Gmail request failed ('+response.status+')';
    try{const body=await response.json();detail=body.error&&body.error.message||detail}catch(e){}
    const error=new Error(detail);error.status=response.status;throw error;
  }
  return response.json();
}
const gmailConnectedKey=()=> 'xcard.gmail.connected.'+(user()?user().uid:'local');
const gmailPromptedKey=()=> 'xcard.gmail.prompted.'+(user()?user().uid:'local');
let gmailImportPromise=null;
async function importGmailTransactions({startup=false}={}){
  if(!Capacitor.isNativePlatform())throw new Error('Gmail import is available in the Android app');
  if(gmailImportPromise)return gmailImportPromise;
  gmailImportPromise=(async()=>{
    hold();
    try{
      const alreadyConnected=LS(gmailConnectedKey())==='1';
      if(!alreadyConnected){
        const approved=await new Promise(resolve=>{
          const o=ov('<h2>Connect Gmail</h2><p>XCard will request read-only Gmail access to find bank and payment emails from the last 3 months. It cannot send, delete or change emails. You can disconnect this access from your Google Account at any time.</p><button id="xgmail-continue">Continue with Google</button><button class="g" id="xgmail-cancel">Not now</button>');
          o.querySelector('#xgmail-continue').onclick=()=>{o.remove();resolve(true)};
          o.querySelector('#xgmail-cancel').onclick=()=>{o.remove();resolve(false)};
        });
        if(!approved)return {scanned:0,matched:0,added:0,needsReview:0,cancelled:true};
      }

      // Android's Firebase Authentication plugin uses Google's Authorization API
      // when scopes are supplied. Do not send prompt=consent: that custom parameter
      // is not supported for Google on Android by this plugin.
      const authResult=await FirebaseAuthentication.signInWithGoogle({
        scopes:[GMAIL_SCOPE],
        useCredentialManager:true
      });
      const token=authResult&&authResult.credential&&authResult.credential.accessToken;
      if(!token)throw new Error('Google sign-in completed but did not return a Gmail access token. Check the Android Google OAuth setup and try again.');

      // Verify the token against Gmail before remembering that this account is connected.
      const profile=await gmailRequest('profile',token);
      if(!profile||!profile.emailAddress)throw new Error('Google did not confirm the Gmail account. Please connect Gmail again.');
      LS(gmailConnectedKey(),'1');
      LS('xcard.gmail.email.'+(user()?user().uid:'local'),profile.emailAddress);

      const messages=[];
      let pageToken='';
      for(let page=0;page<100;page++){
        const query=new URLSearchParams({q:'newer_than:3m',maxResults:'100'});
        if(pageToken)query.set('pageToken',pageToken);
        const list=await gmailRequest('messages?'+query.toString(),token);
        messages.push(...(list.messages||[]));
        pageToken=list.nextPageToken||'';
        if(!pageToken)break;
      }

      const parsed=[];
      let needsReview=0,ignored=0,unreadable=0,linked=0;
      for(let i=0;i<messages.length;i+=4){
        const batch=await Promise.all(messages.slice(i,i+4).map(async item=>{
          try{
            const msg=await gmailRequest('messages/'+encodeURIComponent(item.id)+'?format=full',token);
            const headers=(msg.payload&&msg.payload.headers)||[];
            const header=name=>(headers.find(h=>String(h.name).toLowerCase()===name.toLowerCase())||{}).value||'';
            const from=header('From'),subject=header('Subject');
            const text=subject+'\n'+gmailPayloadText(msg.payload);
            const promotional=/\b(?:offer|coupon|voucher|promo(?:tional)?\\s*code|discount|scratch\\s*card|reward\\s*offer|refer(?:ral)?\\s+bonus|claim\\s+(?:your\\s+)?(?:reward|cashback)|limited[- ]time)\b|\b(?:get|flat|extra|instant|up to)\\s+(?:flat\\s+)?cashback\b|cashback.{0,40}\b(?:offer|claim|use\\s+code)\b/i.test(text);
            if(promotional){ignored++;return null;}
            const completed=/\b(?:debited|credited|received|sent|spent|paid|transferred|transaction successful|payment successful)\b/i.test(text);
            if(!completed){ignored++;return null;}
            const sender=(from.match(/@([a-z0-9.-]+)/i)||[])[1]||from;
            const transaction=parsePaymentText(text,{
              source:'gmail',sourceApp:'Gmail · '+sender,packageName:sender,
              postTime:Number(msg.internalDate)||Date.now(),notificationId:'gmail:'+msg.id
            });
            if(!transaction){ignored++;return null;}

            // Never guess which saved account owns an email. Keep a valid payment
            // in history even when the email omits its masked account suffix.
            const savedState=A().get();
            if(transaction.accountHint&&matchesSavedAccount(transaction.accountHint,savedState)){
              transaction.accountMatch='matched';
              linked++;
            }else{
              transaction.accountMatch='needs_review';
              transaction.note='Gmail payment detected · select the matching account';
              needsReview++;
            }
            if(!transaction.reference)transaction.id='gmail:'+msg.id;
            transaction.source='gmail';
            transaction.sourceApp='Gmail · '+sender;
            if(transaction.accountMatch==='matched')transaction.note='Detected from a bank/payment email';
            return transaction;
          }catch(e){
            unreadable++;
            console.warn('XCard skipped an unreadable Gmail message',e&&e.message);
            return null;
          }
        }));
        parsed.push(...batch.filter(Boolean));
      }

      const current=A().get();
      const before=(current.transactions||[]).length;
      current.transactions=mergeTransactions(current.transactions||[],parsed);
      A().set(current);
      return {
        email:profile.emailAddress,scanned:messages.length,matched:parsed.length,
        linked,needsReview,ignored,unreadable,
        added:Math.max(0,current.transactions.length-before)
      };
    }catch(e){
      const status=Number(e&&e.status)||0;
      if(status===401){LS(gmailConnectedKey(),null);LS('xcard.gmail.email.'+(user()?user().uid:'local'),null);}
      if(status===403)throw new Error('Gmail access denied (403). Check that Gmail API is enabled in Google Cloud and this Gmail account is added as an OAuth test user / the consent screen is approved.');
      if(status===401)throw new Error('Gmail permission expired or was revoked. Tap Import Gmail transactions and approve access again.');
      if(e&&e.code==='SIGN_IN_CANCELED')throw new Error('Google permission was cancelled. Tap Import Gmail transactions to try again.');
      throw e;
    }finally{
      release();
    }
  })();
  try{return await gmailImportPromise;}
  finally{gmailImportPromise=null;}
}

// ---- public API used by the app
let notificationSyncing=false;
window.XN={
  canScan:true,cloud,user,
  async paymentStatus(){try{return await XcardNotificationReader.status()}catch(e){return {enabled:false,unsupported:true}}},
  async setCloudSync(enabled){return await syncWholeApp()},
  async syncCloudNow(){return await syncTransactionsCloud()},
  queueCloudSync,syncInfo,strip,seal,wipe:wipeLocal,
  parseSms(text){return parsePaymentText(text,{source:'sms',sourceApp:'Bank SMS'})},
  importSms(text){const t=parsePaymentText(text,{source:'sms',sourceApp:'Bank SMS'});if(!t)return false;const current=A().get();current.transactions=mergeTransactions(current.transactions||[],[t]);A().set(current);return true},
  importGmailTransactions,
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
    if(notificationSyncing)return 0;
    notificationSyncing=true;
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
        })).filter(Boolean);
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
    finally{notificationSyncing=false}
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
  // Ask for Gmail access only once during first-run onboarding. Later imports
  // are user-triggered from Profile, avoiding an unexpected Google flow on every launch.
  if(online&&Capacitor.isNativePlatform()&&LS(gmailPromptedKey())!=='1'&&LS(gmailConnectedKey())!=='1'){
    LS(gmailPromptedKey(),'1');
    try{
      const result=await importGmailTransactions({startup:true});
      if(result&&!result.cancelled)A().toast('Gmail connected: '+result.email+' · '+result.added+' transactions imported');
    }catch(e){
      console.warn('XCard Gmail first-run import failed',e&&e.message);
      A().toast((e&&e.message)||'Gmail import could not finish. Retry from Profile.');
    }
  }
}
document.readyState==='complete'?start():window.addEventListener('load',start);
setInterval(()=>{if(document.visibilityState==='visible')window.XN.syncPaymentNotifications()},5000);
}
