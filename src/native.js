import {Capacitor} from '@capacitor/core';
import {App} from '@capacitor/app';
import {Camera,CameraResultType,CameraSource} from '@capacitor/camera';
import {TextRecognition} from '@capacitor-mlkit/text-recognition';
import {BiometricAuth} from '@aparajita/capacitor-biometric-auth';
import {SecureStorage} from '@aparajita/capacitor-secure-storage';
import {FirebaseAuthentication} from '@capacitor-firebase/authentication';
import {initializeApp} from 'firebase/app';
import {initializeAuth,indexedDBLocalPersistence,GoogleAuthProvider,signInWithCredential,onAuthStateChanged,signOut} from 'firebase/auth';
import {getFirestore,doc,setDoc,getDoc,serverTimestamp} from 'firebase/firestore';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {firebaseConfig} from './firebase-config.js';
import {seal,open,newSalt,makeKey,sealWith,openWith,importLegacyKey,exportKey,importKey,wrapVaultKey} from './vault.js';
import {XcardNotificationReader} from '@xcard/notification-reader';
import {parsePaymentText,mergeTransactions} from './payment-engine.js';

if(Capacitor.isNativePlatform()){
const cloud=!/^PASTE/.test(firebaseConfig.apiKey);
let auth=null,db=null,functions=null;
if(cloud){const fa=initializeApp(firebaseConfig);auth=initializeAuth(fa,{persistence:indexedDBLocalPersistence});db=getFirestore(fa);functions=getFunctions(fa)}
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
    const isUnlock=title==='Enter your Xcard passphrase';
    const o=ov('<h2>'+title+'</h2><p>Your XCard vault is encrypted. Use your passphrase to unlock it.</p><input id="xp" type="password" placeholder="Passphrase (12+ characters)" autocomplete="off"><button id="xk">Continue</button><button class="g" id="xc">'+(isUnlock?'Forgot passphrase? Email me a reset link':'Cancel')+'</button>');
    o.querySelector('#xk').onclick=()=>{const v=o.querySelector('#xp').value;o.remove();res(v)};
    o.querySelector('#xc').onclick=()=>{o.remove();res(isUnlock?'__EMAIL_RECOVERY__':null)};
  });
}
const vaultDoc=()=>doc(db,'users',user().uid,'vault','main');
let passphraseSalt=null,passphraseWrap=null;
let escrowRegistered=false;
async function requestEmailPassphraseReset(){
 if(!functions||!user()){A().toast('Sign in to request a reset link');return false}
 try{
  const call=httpsCallable(functions,'requestVaultReset');
  await call({});
  A().toast('Reset link sent to your verified account email');
  return true;
 }catch(e){A().toast(e.message||'Could not send reset email');return false}
}
async function registerVaultKeyEscrow(){
 if(escrowRegistered||!functions||!user()||!vkey)return false;
 try{
  await httpsCallable(functions,'registerVaultEscrow')({key:await exportKey(vkey)});
  escrowRegistered=true;return true;
 }catch(e){console.warn('XCard email recovery escrow setup failed',e);return false}
}
async function handleEmailVaultReset(){
 const params=new URLSearchParams(window.location.search),token=params.get('xcardReset');
 if(!token||!functions)return false;
 try{
  const result=await httpsCallable(functions,'completeVaultReset')({token});
  const snap=await getDoc(appDataDoc());
  if(!snap.exists())throw new Error('Vault backup not found');
  const data=snap.data(),key=await importKey(result.data.key);
  if(!await verifyKey(key,data.check))throw new Error('Recovery verification failed');
  vkey=key;vsalt=data.salt;vcheck=data.check;
  const next=await askNewPassphrase();if(!next)return false;
  await setPassphraseWrapper(key,next);
  recoverySalt=null;recoveryWrap=null;
  await saveBiometricKey(key);
  await saveLocalState(A().get());
  await syncWholeApp();
  window.history.replaceState({},document.title,window.location.pathname);
  A().toast('Vault passphrase reset successfully');
  return true;
 }catch(e){console.warn('XCard email recovery failed',e);A().toast(e.message||'Reset link is invalid or expired');return false}
}
async function setPassphraseWrapper(key,pass){passphraseSalt=newSalt();const wrapping=await makeKey(pass,passphraseSalt);passphraseWrap=await wrapVaultKey(key,wrapping);}
async function askNewPassphrase(){for(;;){const p=await ask('Set a new Xcard passphrase');if(!p)return null;if(p.length<12){A().toast('Use at least 12 characters');continue}const p2=await ask('Confirm your new passphrase');if(p2!==p){A().toast('Passphrases did not match');continue}return p;}}

const transactionsDoc=()=>doc(db,'users',user().uid,'transactions','main');
const appDataDoc=()=>doc(db,'users',user().uid,'appdata','main');
let cloudSyncBusy=false,cloudSyncTimer=null,vaultReady=false;
let localWrite=Promise.resolve();
async function saveLocalState(state){
 if(!vkey||!vsalt||!vcheck)return false;
 const snapshot=JSON.parse(JSON.stringify(state)),key=vkey,salt=vsalt,check=vcheck;
 localWrite=localWrite.then(async()=>{
  const payload=await sealWith(key,snapshot);
  localStorage.setItem('xcard.v1',JSON.stringify({__xcardEncrypted:2,salt:salt,check:check,payload,passphraseSalt,passphraseWrap}));
 });
 try{await localWrite;return true}catch(e){console.warn('XCard local encrypted save failed',e);return false}
}

async function syncTransactionsCloud(){
 if(!cloud||!db||!user()||!vkey||cloudSyncBusy)return false;
 cloudSyncBusy=true;
 try{
  const local=A().get().transactions||[];
  const ref=transactionsDoc(),remote=await getDoc(ref);
  let remoteItems=[];
  if(remote.exists()){
   const d=remote.data();
   if(d.version===2&&d.payload){remoteItems=await openWith(vkey,d.payload)}
   else if(Array.isArray(d.items)){remoteItems=d.items} // migrate legacy plaintext transaction document
  }
  const merged=mergeTransactions(remoteItems,local);
  await setDoc(ref,{version:2,payload:await sealWith(vkey,merged),updatedAt:serverTimestamp()});
  if(JSON.stringify(merged)!==JSON.stringify(local)){
   const state=A().get();state.transactions=merged;A().set(state);
  }
  return true;
 }catch(e){console.warn('XCard transaction cloud sync failed',e);return false}
 finally{cloudSyncBusy=false}
}
// ---- automatic cloud sync: the complete app state is encrypted on-device before upload
let vkey=null,vsalt=null,vcheck=null;
async function verifyKey(k,check){try{return (await openWith(k,check)).ok===1}catch(e){return false}}
const secureKeyName=()=> 'xcard.vault.key.'+(user()?user().uid:'');
async function saveBiometricKey(k){
  if(!Capacitor.isNativePlatform()||!user())return false;
  try{await SecureStorage.set(secureKeyName(),await exportKey(k));return true}
  catch(e){console.warn('XCard secure key storage failed',e);return false}
}
async function loadBiometricKey(){
  if(!Capacitor.isNativePlatform()||!user())return null;
  // Check that a device key exists BEFORE showing biometrics. This prevents
  // new users / signed-out users from seeing a biometric prompt followed by
  // a passphrase prompt when there is nothing to unlock.
  let raw=null;
  try{raw=await SecureStorage.get(secureKeyName())}catch(e){return null}
  if(typeof raw!=='string'||!raw)return null;
  try{
    await BiometricAuth.authenticate({reason:'Unlock your XCard vault',cancelTitle:'Use passphrase',allowDeviceCredential:true,androidTitle:'Unlock XCard',androidSubtitle:'Use fingerprint, face or phone PIN'});
    return await importKey(raw);
  }catch(e){return null}
}
async function ensureKey(data){
  if(vkey)return true;
  if(data&&data.salt&&data.check){
    vsalt=data.salt;vcheck=data.check;passphraseSalt=data.passphraseSalt||null;passphraseWrap=data.passphraseWrap||null;
    // Signed-in users unlock the saved device key with biometrics/device PIN.
    const cached=await loadBiometricKey();
    if(cached&&await verifyKey(cached,vcheck)){vkey=cached;return true}
    const legacyName='xcard.vk.'+(user()?user().uid:'');
    const legacyRaw=localStorage.getItem(legacyName);
    if(legacyRaw){
      try{
        const legacy=await importLegacyKey(legacyRaw);
        if(await verifyKey(legacy,vcheck)){
          vkey=legacy;await saveBiometricKey(legacy);localStorage.removeItem(legacyName);return true;
        }
      }catch(e){console.warn('Legacy key migration failed',e)}
    }
    for(;;){
      const p=await ask('Enter your Xcard passphrase');
      if(!p||p==='__RECOVERY__'){
        if(recoverySalt&&recoveryWrap){
          const code=await askRecovery();if(!code)return false;
          try{
            const rk=await makeKey(code.replace(/-/g,''),recoverySalt);
            const recovered=await unwrapVaultKey(recoveryWrap,rk);
            if(await verifyKey(recovered,vcheck)){
              vkey=recovered;
              const replacement=await askNewPassphrase();if(!replacement)return false;
              await setPassphraseWrapper(recovered,replacement);
              await saveBiometricKey(recovered);return true;
            }
          }catch(e){}
          A().toast('Invalid Recovery Key');continue;
        }
        return false;
      }
      try{
        const wrapping=passphraseSalt?await makeKey(p,passphraseSalt):null;
        const k=passphraseWrap?await unwrapVaultKey(passphraseWrap,wrapping):await makeKey(p,vsalt);
        if(await verifyKey(k,vcheck)){
          vkey=k;await ensureRecoveryForKey(k);
          if(!passphraseWrap)await setPassphraseWrapper(k,p);
          await saveBiometricKey(k);return true;
        }
      }catch(e){}
      A().toast('Wrong passphrase, try again');
    }
  }
  for(;;){
    const p=await ask('Create a passphrase');
    if(!p)return false;
    if(p.length<12){A().toast('Use at least 12 characters');continue}
    const p2=await ask('Confirm your passphrase');
    if(p2!==p){A().toast('Passphrases did not match');continue}
    vsalt=newSalt();const k=await makeKey(p,vsalt);vcheck=await sealWith(k,{ok:1});vkey=k;
    await showNewRecoveryKey(k);
    await setPassphraseWrapper(k,p);
    await saveBiometricKey(k);
    return true;
  }
}
async function syncWholeApp(){
 if(!cloud||!db||!user()||!vkey)return false;
 try{
  const st=JSON.parse(JSON.stringify(A().get()));
  await setDoc(appDataDoc(),{version:2,salt:vsalt,check:vcheck,payload:await sealWith(vkey,st),passphraseSalt,passphraseWrap,updatedAt:serverTimestamp()});
  return true;
 }catch(e){console.warn('XCard app data sync failed',e);return false}
}
function queueCloudSync(){if(cloudSyncTimer)clearTimeout(cloudSyncTimer);cloudSyncTimer=setTimeout(()=>{if(cloudSyncBusy){queueCloudSync();return}syncWholeApp();syncTransactionsCloud()},1200)}
async function loadWholeApp(){
 vaultReady=false;
 const snap=await getDoc(appDataDoc());
 const cloudData=snap.exists()?snap.data():null;
 const localData=window.__XCARD_LOCAL_ENVELOPE||null;
 const keyData=cloudData&&cloudData.salt?cloudData:(localData||null);
 const ok=await ensureKey(keyData);
 if(!ok)return false;
 try{
  let st=null,loadedCloud=false;
  if(cloudData){
   if(cloudData.version===2&&cloudData.payload){st=await openWith(vkey,cloudData.payload);loadedCloud=true}
   else if(cloudData.state){
    st=cloudData.state;
    if(cloudData.secrets){
     const sec=await openWith(vkey,cloudData.secrets);
     (st.cards||[]).forEach(c=>{const x=sec.cards&&sec.cards[c.id];if(x){if(x.num)c.num=x.num;if(x.cvv)c.cvv=x.cvv;if(x.extra&&x.extra.length)c.extra=x.extra}});
     (st.banks||[]).forEach(b=>{const x=sec.banks&&sec.banks[b.id];if(x){if(x.acc)b.acc=x.acc;if(x.extra&&x.extra.length)b.extra=x.extra}});
    }
    loadedCloud=true;
   }else throw new Error('Unsupported cloud backup format');
  }else if(localData&&localData.payload){
   st=await openWith(vkey,localData.payload);
  }else{
   st=window.__XCARD_PENDING_STATE||A().get();
  }
  if(!st)st=A().get();
  if(A().replaceFromCloud)A().replaceFromCloud(st);
  await saveLocalState(A().get());
  if(!loadedCloud)await syncWholeApp();
  else if(cloudData.version!==2)await syncWholeApp();
  vaultReady=true;
  return loadedCloud;
 }catch(e){
  console.warn('XCard could not decrypt saved data',e);
  A().toast('Saved data could not be decrypted. Check your passphrase.');
  return false;
 }
}

// ---- public API used by the app
window.XN={
  canScan:true,cloud,user,saveLocalState,
  async paymentStatus(){try{return await XcardNotificationReader.status()}catch(e){return {enabled:false,unsupported:true}}},
  async setCloudSync(enabled){return await syncWholeApp()},
  async syncCloudNow(){return await syncTransactionsCloud()},
  queueCloudSync,
  parseSms(text){return parsePaymentText(text,{source:'sms',sourceApp:'Bank SMS'})},
  importSms(text){const t=parsePaymentText(text,{source:'sms',sourceApp:'Bank SMS'});if(!t)return false;const current=A().get();current.transactions=mergeTransactions(current.transactions||[],[t]);A().set(current);return true},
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
    try{
      const state=await XcardNotificationReader.status();
      if(!state.enabled)return 0;
      const batch=await XcardNotificationReader.drain();
      const found=(batch.items||[]).map(n=>parsePaymentText((n.title||'')+' '+(n.text||''),{packageName:n.packageName,postTime:n.postTime,source:'notification',sourceApp:n.packageName})).filter(Boolean);
      if(!found.length)return 0;
      const current=A().get();const before=(current.transactions||[]).length;current.transactions=mergeTransactions(current.transactions||[],found);A().set(current);
      return current.transactions.length-before;
    }catch(e){return 0}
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
 try{if(user())await SecureStorage.remove(secureKeyName())}catch(e){console.warn('Could not clear device vault key',e)}
 vkey=null;vsalt=null;vcheck=null;passphraseSalt=null;passphraseWrap=null;escrowRegistered=false;
 try{await FirebaseAuthentication.signOut()}catch(e){}
 try{await signOut(auth)}catch(e){}
 localStorage.removeItem('xcard.auth.uid');
 if(A().reset)A().reset();
 await login();
 const fresh=auth.currentUser;
 if(fresh){localStorage.setItem('xcard.auth.uid',fresh.uid);await loadWholeApp()}
}
};

// ---- startup
function showVaultLock(){
  if(vaultLockEl)return;
  vaultLockEl=ov(LOGO+'<h2>Your vault is locked</h2><p>Unlock XCard with your passphrase to view saved cards, bank details and transactions. Your saved data will not be shown until it is unlocked.</p><button id="xvr">Unlock vault</button>');
  vaultLockEl.querySelector('#xvr').onclick=async()=>{
    const el=vaultLockEl;vaultLockEl=null;el.remove();
    await loadWholeApp();
    if(!vaultReady)showVaultLock();
    else await finishStartup();
  };
}
let vaultLockEl=null;
async function finishStartup(){
  const s=A().get();
  const u=user();
  const googleName=u&&(u.name||(u.email?u.email.split('@')[0]:''));
  if(googleName&&(!s.name||s.name==='Xcard User')){s.name=googleName;A().set(s)}
  await syncTransactionsCloud();
  await syncWholeApp();
}
async function start(){
  if(lockEl)await tryUnlock();
  if(!cloud)return;
  await window.XN.requestStartupPermissions();
  await window.XN.syncPaymentNotifications();
  let u=await new Promise(r=>{const un=onAuthStateChanged(auth,x=>{un();r(x)})});
  if(!u)u=await login();
  const previousUid=localStorage.getItem('xcard.auth.uid');
  if(previousUid&&previousUid!==u.uid&&A().reset)A().reset();
  localStorage.setItem('xcard.auth.uid',u.uid);
  await loadWholeApp();
  if(!vaultReady){showVaultLock();return;}
  await finishStartup();
}
document.readyState==='complete'?start():window.addEventListener('load',start);
setInterval(()=>{if(document.visibilityState==='visible')window.XN.syncPaymentNotifications()},20000);
}
