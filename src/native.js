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
import {initializeAuth,indexedDBLocalPersistence,GoogleAuthProvider,EmailAuthProvider,PhoneAuthProvider,signInWithCredential,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendPasswordResetEmail,updateProfile,linkWithCredential,deleteUser,onAuthStateChanged,signOut} from 'firebase/auth';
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
 if(bank){tx.account=bank.bank+' •••• '+suffix;tx.bankName=tx.bankName||bank.bank;if(tx.reference&&['sms','gmail'].includes(tx.source)){tx.status='confirmed';tx.verifiedAt=tx.timestamp||Date.now();tx.confidence='bank-confirmed'}return tx}
 const card=(state.cards||[]).find(x=>String(x.last4||x.num||'').replace(/\D/g,'').slice(-4)===suffix);
 if(card){tx.account=(card.brand||'Card')+' •••• '+suffix;if(tx.reference&&['sms','gmail'].includes(tx.source)){tx.status='confirmed';tx.verifiedAt=tx.timestamp||Date.now();tx.confidence='bank-confirmed'}}
 return tx;
}
const st=document.createElement('style');
st.textContent=`.xo{position:fixed;inset:0;z-index:99999;background:linear-gradient(180deg,#1d3a9a,#0a0b1f 55%,#000);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:32px;text-align:center;font-family:'Plus Jakarta Sans',system-ui,sans-serif}.xo h2{margin:0;font-size:24px}.xo p{margin:0;color:#ffffff99;font-size:14px;line-height:1.5;max-width:300px}.xo button{height:54px;min-width:240px;padding:0 28px;border-radius:99px;background:#fff;color:#05060d;font:700 16px 'Plus Jakarta Sans',system-ui,sans-serif;border:0}.xo button.g{background:#ffffff1a;color:#fff}.xo input{width:100%;max-width:300px;height:52px;border-radius:16px;border:0;padding:0 16px;font-size:16px}.xo svg{width:84px;color:#fff}.xo .xlogin-logo{width:132px;height:132px;object-fit:contain;border:0;outline:0;box-shadow:none;border-radius:26px;background:transparent;display:block}.xspin{width:34px;height:34px;border:3px solid #ffffff35;border-top-color:#fff;border-radius:50%;animation:xspin .8s linear infinite}@keyframes xspin{to{transform:rotate(360deg)}}.xo.xgmail{background:#050817bb;backdrop-filter:blur(5px);padding:20px}.xo.xgmail .xgmail-card{width:min(100%,340px);background:linear-gradient(160deg,#18285d,#090d20);border:1px solid #ffffff1a;border-radius:22px;padding:26px 22px;display:flex;flex-direction:column;align-items:center;gap:12px;box-shadow:0 18px 60px #0008}.xo.xgmail .xgmail-card h2{font-size:19px}.xo.xgmail .xgmail-card p{font-size:13px}.xo.xgmail .xgmail-card button{height:46px;min-width:180px;font-size:14px}.xo.xgmail .xgmail-card svg{width:38px}.xo.xgmail .xspin{width:22px;height:22px;border-width:2px}`;
document.head.appendChild(st);
st.textContent+=`.xo.xauth{background:#101411;color:#182019;text-align:left;justify-content:flex-start}.xauth-phone{width:100%;max-width:390px;min-height:640px;margin:auto;background:#f5f7f4;border-radius:30px;overflow:hidden;box-shadow:0 24px 70px #0009}.xauth-hero{height:225px;min-height:225px;background:radial-gradient(ellipse at 50% 38%,#202321,#111312 55%,#050606);display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative}.xauth-hero .xlogin-logo{width:116px;height:116px}.xauth-caption{position:absolute;bottom:26px;color:#a9b5ac;font-size:9px;letter-spacing:2.2px;font-weight:700}.xauth-panel{background:#fff;margin-top:-24px;border-radius:28px 28px 0 0;padding:27px 22px 30px;min-height:430px;color:#182019}.xauth-panel h2{font-size:25px;letter-spacing:-.7px;color:#182019;margin:2px 0 7px}.xauth-panel p{font-size:12px;color:#8c938e;line-height:1.5;margin:0 0 17px;max-width:100%}.xauth-panel label{width:100%!important;color:#778079!important;font-size:11px!important;margin:0 auto 10px!important}.xauth-panel input{height:49px!important;border:1.3px solid #d9dfe0!important;border-radius:13px!important;background:#fff!important;color:#182019!important;padding:0 13px!important}.xauth-panel button{width:100%;min-width:0;height:51px;margin:6px 0;border-radius:26px;background:linear-gradient(105deg,#1d563d,#123b2a);color:#fff;font-size:14px}.xauth-panel button.g{background:#050505;color:#fff}.xauth-panel button#xg{background:#fff;color:#30342f;border:1px solid #e2e5e1}.xauth-panel a{color:#176044!important;font-size:12px}.xauth-panel #xe{color:#c7473d!important;margin:9px 0;min-height:18px}.xauth-panel #xforgot{display:block;text-align:right;margin:2px 2px 12px}.xauth-panel .xauth-caption{display:none}`;
const LOGO='<svg viewBox="0 0 64 48"><use href="#mark"/></svg>';
const LOGIN_LOGO='<img class="xlogin-logo" src="/xcard-logo.svg" alt="X Cards">';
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
// ---- Unified Firebase authentication: Google, email/password and verified phone
const authError=e=>{
 const code=e&&e.code||'';
 const map={
  'auth/email-already-in-use':'This email already has an XCard account. Sign in or use Google with the same email.',
  'auth/invalid-email':'Please enter a valid email address.',
  'auth/weak-password':'Use a password with at least 6 characters.',
  'auth/wrong-password':'Incorrect email or password.',
  'auth/invalid-credential':'Incorrect email or password.',
  'auth/user-not-found':'No XCard account was found with these details. Create an account first.',
  'auth/account-exists-with-different-credential':'This email already uses another sign-in method. Sign in with that method first.',
  'auth/credential-already-in-use':'This phone number is already linked to another XCard account.',
  'auth/invalid-verification-code':'The OTP is incorrect. Please try again.',
  'auth/invalid-phone-number':'Enter a valid Indian mobile number.',
  'auth/invalid-verification-id':'OTP session expired. Please request a new code.',
  'auth/code-expired':'OTP expired. Please request a new code.',
  'auth/quota-exceeded':'SMS quota exceeded for now. Please try again later.',
  'auth/too-many-requests':'Too many attempts. Please try again later.'
 };
 return map[code]||((e&&e.message)||'Authentication failed. Please try again.');
};
function login(){
 return new Promise(resolve=>{
  let settled=false,verificationId='',phoneHandle=null;
  const finish=u=>{if(settled)return;settled=true;if(phoneHandle)phoneHandle.remove();o.remove();resolve(u)};
  const o=ov('');
  o.classList.add('xauth');
  o.style.overflowY='auto';o.style.justifyContent='flex-start';o.style.padding='16px';
  const show=(html)=>{o.innerHTML='<div class="xauth-phone"><div class="xauth-hero">'+LOGIN_LOGO+'<div class="xauth-caption">X C A R D&nbsp; • &nbsp;SMART MONEY</div></div><div class="xauth-panel">'+html+'</div></div>';const err=o.querySelector('#xe');if(err)err.textContent='';};
  const error=e=>{const el=o.querySelector('#xe');if(el)el.textContent=authError(e)};
  const field=(id,label,type='text',extra='')=>'<label style="display:block;width:min(100%,320px);text-align:left;color:#ffffffb8;font-size:12px;margin:3px auto">'+label+'<input id="'+id+'" type="'+type+'" '+extra+' style="display:block;width:100%;box-sizing:border-box;margin-top:6px;height:48px;border-radius:13px;border:1px solid #ffffff28;background:#ffffff12;color:#fff;padding:0 14px;font-size:15px;outline:none"></label>';
  const btn=(id,label,cls='')=>'<button id="'+id+'" '+(cls?'class="'+cls+'"':'')+'>'+label+'</button>';
  const msg='<p id="xe" style="color:#ff9a91;max-width:320px;min-height:18px"></p>';
  const busy=async fn=>{hold();try{await fn()}catch(e){error(e)}finally{release()}};
  const home=()=>{
   show('<h2>Welcome to Xcard</h2><p>Securely access your cards and bank details.</p>'+btn('xg','Continue with Google')+btn('xe-mail','Continue with Email','g')+btn('xphone','Continue with Phone','g')+'<p style="margin-top:8px">New to XCard? <a id="xcreate" style="color:#fff;font-weight:700;text-decoration:underline">Create account</a></p>'+msg);
   o.querySelector('#xg').onclick=()=>busy(async()=>{
    const r=await FirebaseAuthentication.signInWithGoogle({useCredentialManager:false,skipNativeAuth:true});
    const credential=GoogleAuthProvider.credential(r.credential.idToken);
    try{const result=await signInWithCredential(auth,credential);finish(result.user)}
    catch(e){
     if(e.code!=='auth/account-exists-with-different-credential')throw e;
     const email=r.user&&r.user.email||'';
     show('<h2>Link your Google account</h2><p>An XCard account already exists for '+email+'. Sign in with its password to securely link Google.</p>'+field('xlinkpass','Existing XCard password','password')+btn('xlink','Link Google account')+btn('xback','Back','g')+msg);
     o.querySelector('#xlink').onclick=()=>busy(async()=>{
      const u=await signInWithEmailAndPassword(auth,email,o.querySelector('#xlinkpass').value);
      await linkWithCredential(u.user,credential);finish(auth.currentUser);
     });
     o.querySelector('#xback').onclick=home;
    }
   });
   o.querySelector('#xe-mail').onclick=emailLogin;
   o.querySelector('#xphone').onclick=phoneLogin;
   o.querySelector('#xcreate').onclick=createAccount;
  };
  const emailLogin=()=>{
   show('<h2>Sign in</h2><p>Use your registered email and password.</p>'+field('xemail','Email','email','autocomplete="email"')+field('xpass','Password','password','autocomplete="current-password"')+btn('xsignin','Sign in')+'<a id="xforgot" style="color:#fff;text-decoration:underline">Forgot password?</a>'+btn('xback','Back','g')+msg);
   o.querySelector('#xsignin').onclick=()=>busy(async()=>{
    const result=await signInWithEmailAndPassword(auth,o.querySelector('#xemail').value.trim(),o.querySelector('#xpass').value);finish(result.user);
   });
   o.querySelector('#xforgot').onclick=()=>{
    const email=o.querySelector('#xemail').value.trim();
    show('<h2>Reset password</h2><p>Enter your registered email. We will send a password reset link.</p>'+field('xresetemail','Email','email','autocomplete="email" value="'+email.replace(/"/g,'&quot;')+'"')+btn('xsendreset','Send reset link')+btn('xback','Back','g')+msg);
    o.querySelector('#xsendreset').onclick=()=>busy(async()=>{await sendPasswordResetEmail(auth,o.querySelector('#xresetemail').value.trim());show('<h2>Check your email</h2><p>If the address is registered, a password reset link has been sent.</p>'+btn('xback','Back to sign in')+msg);o.querySelector('#xback').onclick=emailLogin});
    o.querySelector('#xback').onclick=emailLogin;
   };
   o.querySelector('#xback').onclick=home;
  };
  // Native Android SMS verification; Firebase JS SDK owns the signed-in session.
  const requestPhoneCode=async(phone,resend=false)=>{
   let resolveCode,rejectCode,settled=false;
   const handles=[];
   const pending=new Promise((resolve,reject)=>{resolveCode=resolve;rejectCode=reject});
   const cleanup=async()=>{clearTimeout(timer);await Promise.all(handles.map(h=>h.remove().catch(()=>{})))};
   const finishCode=async(err,id)=>{if(settled)return;settled=true;await cleanup();if(err)rejectCode(err);else resolveCode(id)};
   const timer=setTimeout(()=>finishCode(new Error('OTP request timed out. Please try again.')),90000);
   try{
    handles.push(await FirebaseAuthentication.addListener('phoneCodeSent',event=>{if(event&&event.verificationId)finishCode(null,event.verificationId);else finishCode(new Error('Firebase did not return a verification ID. Please request a new OTP.'))}));
    handles.push(await FirebaseAuthentication.addListener('phoneVerificationFailed',event=>{const e=new Error((event&&event.message)||'Firebase could not verify this phone number.');if(event&&event.code)e.code=event.code;finishCode(e)}));
    await FirebaseAuthentication.signInWithPhoneNumber({phoneNumber:phone,timeout:0,resendCode:resend,skipNativeAuth:true});
   }catch(e){finishCode(e)}
   return pending;
  };
  const verifyPhone=async(phone,onVerified)=>{
   if(!/^\+91[6-9]\d{9}$/.test(phone))throw new Error('Enter a valid Indian mobile number with +91.');
   verificationId=await requestPhoneCode(phone,false);
   show('<h2>Verify phone</h2><p>Enter the 6-digit OTP sent to '+phone+'. Standard SMS rates may apply.</p>'+field('xotp','One-time password','text','inputmode="numeric" maxlength="6" autocomplete="one-time-code"')+btn('xverify','Verify OTP')+btn('xresend','Resend OTP','g')+btn('xback','Back','g')+msg);
   o.querySelector('#xverify').onclick=()=>busy(async()=>{const code=o.querySelector('#xotp').value.trim();if(!/^\d{6}$/.test(code))throw new Error('Enter the 6-digit OTP.');if(!verificationId)throw new Error('OTP session expired. Please request a new OTP.');await onVerified(PhoneAuthProvider.credential(verificationId,code))});
   o.querySelector('#xresend').onclick=()=>busy(async()=>{verificationId=await requestPhoneCode(phone,true);const note=o.querySelector('#xe');if(note)note.textContent='A new OTP has been sent.';const otp=o.querySelector('#xotp');if(otp)otp.value=''});
   o.querySelector('#xback').onclick=home;
  };
  const phoneLogin=()=>{
   show('<h2>Phone login</h2><p>Enter the phone number registered with your XCard account.</p>'+field('xphoneNumber','Mobile number','tel','placeholder="+91 9876543210" autocomplete="tel"')+btn('xsendotp','Send OTP')+btn('xback','Back','g')+msg);
   o.querySelector('#xsendotp').onclick=()=>busy(async()=>{
    const raw=o.querySelector('#xphoneNumber').value.replace(/[\s-]/g,'');
    const phone=raw.startsWith('+91')?raw:raw.startsWith('91')?'+'+raw:'+91'+raw;
    await verifyPhone(phone,async credential=>{
     const result=await signInWithCredential(auth,credential);
     if(result.additionalUserInfo&&result.additionalUserInfo.isNewUser){await deleteUser(result.user);throw new Error('This phone number is not linked to an XCard account. Please create an account first.');}
     if(!result.user.email){await signOut(auth);throw new Error('This phone number is not linked to an email-based XCard account. Please use your registered email or Google login.');}
     finish(result.user);
    });
   });
   o.querySelector('#xback').onclick=home;
  };
  const createAccount=()=>{
   show('<h2>Create your XCard account</h2><p>Verify your phone number to keep all sign-in methods on one account.</p>'+field('xname','Full name','text','autocomplete="name"')+field('xnewemail','Email','email','autocomplete="email"')+field('xnewphone','Phone number','tel','placeholder="+91 9876543210" autocomplete="tel"')+field('xnewpass','Password','password','autocomplete="new-password"')+field('xconfirm','Confirm password','password','autocomplete="new-password"')+btn('xcreateaccount','Verify phone & create account')+btn('xback','Back','g')+msg);
   o.querySelector('#xcreateaccount').onclick=()=>busy(async()=>{
    const name=o.querySelector('#xname').value.trim(),email=o.querySelector('#xnewemail').value.trim(),raw=o.querySelector('#xnewphone').value.replace(/[\s-]/g,''),password=o.querySelector('#xnewpass').value,confirm=o.querySelector('#xconfirm').value;
    if(!name||!email||!raw)throw new Error('Please fill in your name, email and phone number.');
    if(password.length<6)throw new Error('Password must contain at least 6 characters.');
    if(password!==confirm)throw new Error('Passwords do not match.');
    const phone=raw.startsWith('+91')?raw:raw.startsWith('91')?'+'+raw:'+91'+raw;
    await verifyPhone(phone,async phoneCredential=>{
     const created=await createUserWithEmailAndPassword(auth,email,password);
     try{
      await linkWithCredential(created.user,phoneCredential);
      await updateProfile(created.user,{displayName:name});
      finish(auth.currentUser);
     }catch(e){try{if(auth.currentUser&&auth.currentUser.uid===created.user.uid)await deleteUser(created.user)}catch(cleanupError){}throw e}
    });
   });
   o.querySelector('#xback').onclick=home;
  };
  home();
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
  const merged=mergeTransactions(remoteItems,local,A().get()).filter(x=>!deletedSet.has(String(x.id)));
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
 const merged=mergeTransactions(retained,items,A().get());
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
  importSms(text){const t=parsePaymentText(text,{source:'sms',sourceApp:'Bank SMS'});if(!t)return false;const current=A().get();current.transactions=mergeTransactions(current.transactions||[],[attachSavedAccount(t,current)],current);A().set(current);return true},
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
          current.transactions=mergeTransactions(current.transactions||[],found,current);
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
