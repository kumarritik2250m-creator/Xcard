import {Capacitor,registerPlugin} from '@capacitor/core';
const XScanner=registerPlugin('XcardScanner');
const KS=registerPlugin('XcardKeystore');
const XcardTTS=registerPlugin('XcardTTS');
import {App} from '@capacitor/app';
import {LocalNotifications} from '@capacitor/local-notifications';
import {Browser} from '@capacitor/browser';
import {Camera,CameraResultType,CameraSource} from '@capacitor/camera';
import {TextRecognition} from '@capacitor-mlkit/text-recognition';
import {BiometricAuth} from '@aparajita/capacitor-biometric-auth';
import {FirebaseAuthentication} from '@capacitor-firebase/authentication';
import {initializeApp} from 'firebase/app';
import {initializeAuth,indexedDBLocalPersistence,GoogleAuthProvider,PhoneAuthProvider,signInWithCredential,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendPasswordResetEmail,onAuthStateChanged,signOut} from 'firebase/auth';
import {getFirestore,doc,setDoc,getDoc,serverTimestamp} from 'firebase/firestore';
import {firebaseConfig} from './firebase-config.js';
import {seal as sealVault,open,newSalt,makeKey,sealWith,openWith,exportKey,importKey} from './vault.js';
import {XcardNotificationReader} from '@xcard/notification-reader';
import {parsePaymentText,mergeTransactions,matchesSavedAccount,resolveSavedAccount,transactionHash} from './payment-engine.js';
import * as XLedger from './ledger.js';
window.XLedger=XLedger;
if(window.XApp&&window.XApp.rerender)window.XApp.rerender();
import {backoffMs,mergeAppState,syncState,isAuthError,syncTransactionsSafely,processNotificationBatchSafely,evaluatePaymentAlertPlan,shouldAlertTransactionEvent,selectRetryablePendingAlerts,legacyMinorHash,formatPaymentNotification,DEFAULT_BANK_MAIL_DOMAINS,createBankDomainRegistry,recordUnknownMessageSafely} from './sync-core.js';

if(Capacitor.isNativePlatform()){
const cloud=!/^PASTE/.test(firebaseConfig.apiKey);
let auth=null,db=null;
if(cloud){const fa=initializeApp(firebaseConfig);auth=initializeAuth(fa,{persistence:indexedDBLocalPersistence});db=getFirestore(fa)}
const A=()=>window.XApp;

const NOTIF_PREF_KEY='xcard_notif_prefs',ALERTED_KEY='xcard_notif_alerted_txids',ALERTED_IDS_KEY='xcard_notif_alerted_ids',ALERT_BASELINE_KEY='xcard_notif_alert_baseline_v2';
const defaultNotifPrefs={lockScreen:true,voice:true,creditSound:true,debitSound:true,lang:'en-IN'};
function readNotifPrefs(){try{return {...defaultNotifPrefs,...JSON.parse(localStorage.getItem(NOTIF_PREF_KEY)||'{}')}}catch(e){return {...defaultNotifPrefs}}}
let notifPrefs=readNotifPrefs(),alertedTxIds=new Set(),alertedIds=new Set();
const ALERT_STATUS_KEY='xcard_notif_alert_status';
let alertStatus={},alertInFlight=new Set(),alertBaseline=null;
try{alertStatus=JSON.parse(localStorage.getItem(ALERT_STATUS_KEY)||'{}')||{}}catch(e){}
function loadAlertBaseline(){
  try{
    const raw=JSON.parse(localStorage.getItem(ALERT_BASELINE_KEY)||'null');
    if(raw&&Number(raw.initializedAt)>0){
      return {
        initializedAt:Number(raw.initializedAt),
        ids:new Set((Array.isArray(raw.ids)?raw.ids:[]).map(String)),
        hashes:new Set((Array.isArray(raw.hashes)?raw.hashes:[]).map(String))
      };
    }
  }catch(e){}
  return null;
}
function saveAlertBaseline(){
  if(!alertBaseline)return;
  try{
    localStorage.setItem(ALERT_BASELINE_KEY,JSON.stringify({
      initializedAt:alertBaseline.initializedAt,
      ids:[...alertBaseline.ids].slice(-10000),
      hashes:[...alertBaseline.hashes].slice(-10000)
    }));
  }catch(e){console.warn('XCard failed to persist alert baseline',e&&e.message)}
}
function saveAlertStatus(){localStorage.setItem(ALERT_STATUS_KEY,JSON.stringify(alertStatus))}
saveNotifPrefs();
try{alertedTxIds=new Set(JSON.parse(localStorage.getItem(ALERTED_KEY)||'[]').map(String))}catch(e){}
try{alertedIds=new Set(JSON.parse(localStorage.getItem(ALERTED_IDS_KEY)||'[]').map(String))}catch(e){}
alertBaseline=loadAlertBaseline();
function saveNotifPrefs(){
  localStorage.setItem(NOTIF_PREF_KEY,JSON.stringify(notifPrefs));
  try{
    XcardNotificationReader.setAlertPreferences({...notifPrefs}).catch(e=>
      console.warn('XCard native preference sync failed',e)
    );
  }catch(e){console.warn('XCard native preference sync unavailable',e)}
}
function saveAlerted(){
  localStorage.setItem(ALERTED_KEY,JSON.stringify([...alertedTxIds].slice(-10000)));
  localStorage.setItem(ALERTED_IDS_KEY,JSON.stringify([...alertedIds].slice(-10000)));
}
const PAYMENT_CHANNEL_ID='xcard_payments_v2';
const SILENT_PAYMENT_CHANNEL_ID='xcard_payments_silent_v1';
async function ensurePaymentChannel(silent=false){
  let p=await LocalNotifications.checkPermissions();
  if(p.display!=='granted')p=await LocalNotifications.requestPermissions();
  if(p.display!=='granted')throw new Error('Notification permission not granted');
  if(Capacitor.getPlatform()==='android'){
    if(silent){
      await LocalNotifications.createChannel({
        id:SILENT_PAYMENT_CHANNEL_ID,
        name:'XCard silent payment alerts',
        description:'Silent lock-screen payment alerts when sound is turned off',
        importance:5,
        visibility:1,
        lights:true,
        vibration:false
      });
    }else{
      await LocalNotifications.createChannel({
        id:PAYMENT_CHANNEL_ID,
        name:'XCard payments',
        description:'Credit and debit payment alerts with sound',
        importance:5,
        visibility:1,
        sound:'default',
        lights:true,
        vibration:true
      });
    }
  }
}
async function speakPayment(tx,force=false){const incoming=tx.direction==='income';if(!force&&(!notifPrefs.voice||(incoming?notifPrefs.creditSound===false:notifPrefs.debitSound===false)))return false;const amount=new Intl.NumberFormat(notifPrefs.lang,{maximumFractionDigits:2}).format(Number(tx.amount)||0),phrase=notifPrefs.lang==='hi-IN'?(incoming?'आपके खाते में ':'आपके खाते से ')+amount+' रुपये '+(incoming?'जमा हुए हैं।':'कटे हैं।'):(incoming?'Payment received. ':'Payment sent. ')+amount+' rupees '+(incoming?'credited to your account.':'debited from your account.');try{const res=await XcardTTS.speak({text:phrase,lang:notifPrefs.lang,rate:0.95});if(res&&res.mediaVolume===0)console.warn('XCard media volume is 0; voice alert may be inaudible');return true}catch(e){console.warn('XCard native voice alert unavailable',e);throw e}}
async function previewPaymentVoice(direction){return await speakPayment({amount:direction==='income'?500:200,direction:direction==='income'?'income':'expense'},true)}
let notifSeq=0;
function stableAlertIdentity(tx){
  const hash=String(tx&&tx.tx_hash||'').trim();
  const ak=String(tx&&tx.alertKey||'').trim();
  const id=String(tx&&tx.id||'').trim();
  return hash||ak||id;
}
function isAlreadyAlertedTx(tx){
  if(!tx)return true;
  const hash=String(tx.tx_hash||'').trim();
  const ak=String(tx.alertKey||'').trim();
  const id=String(tx.id||'').trim();
  const u=user(),oh=u?legacyMinorHash(u.uid,tx):'';
  const mergedIds=Array.isArray(tx.mergedIds)?tx.mergedIds.map(String):[];
  if(hash&&alertedTxIds.has(hash))return true;
  if(ak&&alertedTxIds.has(ak))return true;
  if(oh&&alertedTxIds.has(oh))return true;
  if(id&&alertedIds.has(id))return true;
  if(mergedIds.some(mid=>mid&&alertedIds.has(mid)))return true;
  return false;
}
async function notifyPayment(tx){
  const hash=stableAlertIdentity(tx);
  if(!hash||isAlreadyAlertedTx(tx)||alertInFlight.has(hash))return false;
  alertInFlight.add(hash);
  // Track only actually delivered channels in alertStatus; disabled channels must never be stuck true.
  const prior=alertStatus[hash]||{notification:false,voice:false};
  const state={
    notification:!!prior.notification||tx.nativeNotificationDone===true,
    voice:!!prior.voice||tx.nativeVoiceDone===true
  };
  const plan=evaluatePaymentAlertPlan({tx,prefs:notifPrefs,priorStatus:state,alreadyAlerted:false});
  let didNotify=false,didSpeak=false;
  try{
    if(plan.shouldNotify){
      try{
        const silent=!plan.soundEnabled;
        await ensurePaymentChannel(silent);
        const formatted=formatPaymentNotification(tx);
        await LocalNotifications.schedule({notifications:[{
          id:Math.floor((Date.now()+notifSeq++)%2147483647),
          title:formatted.title,
          body:formatted.body,
          largeBody:formatted.largeBody,
          summaryText:formatted.summaryText,
          channelId:silent?SILENT_PAYMENT_CHANNEL_ID:PAYMENT_CHANNEL_ID,
          ...(silent?{}:{sound:'default'}),
          smallIcon:'ic_stat_xcard'
        }]});
        state.notification=true;
        didNotify=true;
      }catch(e){console.warn('XCard local payment notification failed',e&&e.message)}
    }
    if(plan.shouldSpeak){
      try{
        const spoke=await speakPayment(tx);
        if(spoke){state.voice=true;didSpeak=true}
      }catch(e){console.warn('XCard payment voice failed',e&&e.message)}
    }
    if(tx.alertKey&&(didNotify||didSpeak)&&XcardNotificationReader&&typeof XcardNotificationReader.markAlertDone==='function'){
      XcardNotificationReader.markAlertDone({
        alertKey:String(tx.alertKey),
        eventTime:Number(tx.timestamp)||0,
        notificationDone:didNotify,
        voiceDone:didSpeak
      }).catch(()=>{});
    }
    const finalPlan=evaluatePaymentAlertPlan({tx,prefs:notifPrefs,priorStatus:state,alreadyAlerted:false});
    if(finalPlan.shouldMarkAlerted){
      alertedTxIds.add(hash);
      if(tx&&tx.tx_hash)alertedTxIds.add(String(tx.tx_hash));
      if(tx&&tx.alertKey)alertedTxIds.add(String(tx.alertKey));
      if(tx&&tx.id)alertedIds.add(String(tx.id));
      if(Array.isArray(tx&&tx.mergedIds))tx.mergedIds.forEach(mid=>{if(mid)alertedIds.add(String(mid))});
      delete alertStatus[hash];
      saveAlerted();
      saveAlertStatus();
      return true;
    }
    alertStatus[hash]=state;
    saveAlertStatus();
    return false;
  }finally{alertInFlight.delete(hash)}
}
function computeReadOnlyTxHash(tx){
  const u=user();
  if(!u||!tx)return String(tx&&tx.tx_hash||'').trim();
  return String(tx.tx_hash||'').trim()||transactionHash(u.uid,tx)||[u.uid,'id',String(tx.id||'')].join('|');
}
function ensureTxHash(tx){const u=user();if(!u||!tx)return '';if(!tx.tx_hash)tx.tx_hash=transactionHash(u.uid,tx)||[u.uid,'id',String(tx.id||'')].join('|');return String(tx.tx_hash||'')}
let notificationsPrimed=false;
function recordBaselineTransactions(rows){
  if(!alertBaseline){
    alertBaseline={initializedAt:Date.now(),ids:new Set(),hashes:new Set()};
  }
  const u=user();
  let changed=false,statusChanged=false;
  (rows||[]).forEach(tx=>{
    if(!tx)return;
    const id=String(tx.id||'').trim();
    const h=computeReadOnlyTxHash(tx);
    const ak=String(tx.alertKey||'').trim();
    const oldH=u?legacyMinorHash(u.uid,tx):'';
    const mergedIds=Array.isArray(tx.mergedIds)?tx.mergedIds.map(String):[];
    if(id&&!alertBaseline.ids.has(id)){alertBaseline.ids.add(id);changed=true}
    if(h&&!alertBaseline.hashes.has(h)){alertBaseline.hashes.add(h);changed=true}
    if(ak&&!alertBaseline.hashes.has(ak)){alertBaseline.hashes.add(ak);changed=true}
    if(oldH&&!alertBaseline.hashes.has(oldH)){alertBaseline.hashes.add(oldH);changed=true}
    if(h&&!alertedTxIds.has(h)){alertedTxIds.add(h);changed=true}
    if(ak&&!alertedTxIds.has(ak)){alertedTxIds.add(ak);changed=true}
    if(oldH&&!alertedTxIds.has(oldH)){alertedTxIds.add(oldH);changed=true}
    if(id&&!alertedIds.has(id)){alertedIds.add(id);changed=true}
    mergedIds.forEach(mid=>{
      if(mid&&!alertBaseline.ids.has(mid)){alertBaseline.ids.add(mid);changed=true}
      if(mid&&!alertedIds.has(mid)){alertedIds.add(mid);changed=true}
    });
    [h,ak,oldH,id].forEach(k=>{if(k&&alertStatus[k]){delete alertStatus[k];statusChanged=true}});
  });
  if(changed){saveAlertBaseline();saveAlerted()}
  if(statusChanged)saveAlertStatus();
}
function alertNewPayments(beforeRows,afterRows,sourceKind='unknown'){
  if(!notificationsPrimed||!alertBaseline)return;
  const u=user(),uid=u?u.uid:'';
  const beforeIds=new Set((beforeRows||[]).map(t=>String(t.id||'')));
  const beforeHashes=new Set();
  (beforeRows||[]).forEach(t=>{
    const h=computeReadOnlyTxHash(t);if(h)beforeHashes.add(h);
    const ak=String(t&&t.alertKey||'').trim();if(ak)beforeHashes.add(ak);
    const oh=uid?legacyMinorHash(uid,t):'';if(oh)beforeHashes.add(oh);
    if(Array.isArray(t&&t.mergedIds))t.mergedIds.forEach(mid=>{if(mid)beforeIds.add(String(mid))});
  });
  const sent=new Set(),now=Date.now();
  (afterRows||[]).forEach(tx=>{
    const h=computeReadOnlyTxHash(tx),id=String(tx&&tx.id||'');
    if(!h||!id||sent.has(h))return;
    const gate=shouldAlertTransactionEvent({
      tx:tx.tx_hash?tx:{...tx,tx_hash:h},
      uid,
      sourceKind,
      beforeIds,
      beforeHashes,
      baseline:alertBaseline,
      alertedIds,
      alertedHashes:alertedTxIds,
      now
    });
    if(!gate.allow)return;
    sent.add(h);
    notifyPayment(tx.tx_hash?tx:{...tx,tx_hash:h});
  });
}
async function retryPendingPaymentAlerts(){
  if(!notificationsPrimed||!alertBaseline)return;
  const pendingHashes=Object.keys(alertStatus||{});
  if(!pendingHashes.length)return;
  const u=user(),uid=u?u.uid:'';
  const rows=A().get().transactions||[];
  const {retryable,pruneKeys}=selectRetryablePendingAlerts({
    pendingStatus:alertStatus,
    transactions:rows,
    uid,
    baseline:alertBaseline,
    alertedIds,
    alertedHashes:alertedTxIds,
    now:Date.now()
  });
  if(pruneKeys.length){
    pruneKeys.forEach(k=>{delete alertStatus[k]});
    saveAlertStatus();
  }
  for(const {tx} of retryable){
    try{
      await notifyPayment(tx);
    }catch(e){
      console.warn('XCard alert retry skipped for this transaction',e&&e.message);
    }
  }
}
function primeAlertedPayments(){
  // Establish a persistent baseline once without modifying user transaction records or alerting.
  if(!alertBaseline){
    alertBaseline={initializedAt:Date.now(),ids:new Set(),hashes:new Set()};
  }
  recordBaselineTransactions(A().get().transactions||[]);
  saveAlertBaseline();
  notificationsPrimed=true;
}
async function setNotificationPreference(key,value){if(!['lockScreen','voice','creditSound','debitSound','lang'].includes(key))return false;if(key==='lockScreen'&&value){try{await ensurePaymentChannel()}catch(e){notifPrefs.lockScreen=false;saveNotifPrefs();return false}}notifPrefs[key]=key==='lang'?(value==='hi-IN'?'hi-IN':'en-IN'):!!value;saveNotifPrefs();return true}
async function testPaymentNotification(){
  if(!notifPrefs.lockScreen&&!notifPrefs.voice)throw new Error('Turn on at least one notification option first');
  let voiceWarning='';
  if(notifPrefs.lockScreen){
    await ensurePaymentChannel();
    await LocalNotifications.schedule({notifications:[{
      id:Math.floor(Date.now()%2147483647),
      title:'XCard test alert',
      body:'Your payment notification and sound are working.',
      channelId:PAYMENT_CHANNEL_ID,
      sound:'default',
      smallIcon:'ic_stat_xcard'
    }]});
  }
  if(notifPrefs.voice){
    const dir=notifPrefs.creditSound!==false?'income':(notifPrefs.debitSound!==false?'expense':null);
    if(dir){
      await speakPayment({amount:75,direction:dir},false);
    }else{
      voiceWarning='Enable Credit Sound or Debit Sound to hear voice alerts';
    }
  }
  if(voiceWarning&&!notifPrefs.lockScreen)throw new Error(voiceWarning);
  return true;
}

function attachSavedAccount(tx,state=A().get()){
 const uid=auth&&auth.currentUser&&auth.currentUser.uid;if(uid)tx.tx_hash=transactionHash(uid,tx);
 if(!tx)return tx;
 const match=resolveSavedAccount(tx,state);
 if(!match){
  tx.accountRefType='unlinked';
  tx.accountRefId='';
  tx.account='';
  tx.accountStatus='unlinked';
  tx.accountLabel='Unlinked / Unknown Account';
  return tx;
 }
 const suffix=match.suffix;
 if(match.type==='bank'){
  const bank=match.item;
  tx.accountRefType='bank';
  tx.accountRefId=bank.id;
  tx.accountStatus='linked';
  delete tx.accountLabel;
  tx.account=bank.bank+' •••• '+suffix;
  tx.bankName=tx.bankName||bank.bank;
  if(tx.reference&&['sms','gmail'].includes(tx.source)){tx.status='confirmed';tx.verifiedAt=tx.timestamp||Date.now();tx.confidence='bank-confirmed'}
  return tx;
 }
 const card=match.item;
 tx.accountRefType='card';
 tx.accountRefId=card.id;
 tx.accountStatus='linked';
 delete tx.accountLabel;
 tx.account=(card.brand||'Card')+' •••• '+suffix;
 if(tx.reference&&['sms','gmail'].includes(tx.source)){tx.status='confirmed';tx.verifiedAt=tx.timestamp||Date.now();tx.confidence='bank-confirmed'}
 return tx;
}
const st=document.createElement('style');
st.textContent=`.xo{position:fixed;inset:0;z-index:99999;background:linear-gradient(180deg,#1d3a9a,#0a0b1f 55%,#000);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:32px;text-align:center;font-family:'Plus Jakarta Sans',system-ui,sans-serif}.xo h2{margin:0;font-size:24px}.xo p{margin:0;color:#ffffff99;font-size:14px;line-height:1.5;max-width:300px}.xo button{height:54px;min-width:240px;padding:0 28px;border-radius:99px;background:#fff;color:#05060d;font:700 16px 'Plus Jakarta Sans',system-ui,sans-serif;border:0}.xo button.g{background:#ffffff1a;color:#fff}.xo input{width:100%;max-width:300px;height:52px;border-radius:16px;border:0;padding:0 16px;font-size:16px}.xo svg{width:84px;color:#fff}.xo .xlogin-logo{width:132px;height:132px;object-fit:contain;border:0;outline:0;box-shadow:none;border-radius:26px;background:transparent;display:block}.xo.xlogin{justify-content:flex-start;gap:0;padding:0;text-align:left;background:linear-gradient(180deg,#06021c 0,#0f0652 30%,#241798 62%,#4a32ee 100%)}.xo.xlogin .xl-hero{flex:none;display:flex;align-items:center;justify-content:center;gap:14px;padding:max(56px,env(safe-area-inset-top)) 24px 0;height:34%;min-height:210px}.xo.xlogin .xl-hero img{width:68px;height:68px;border-radius:20px;box-shadow:0 12px 30px #0006}.xo.xlogin .xl-hero b{font-size:34px;font-weight:600;letter-spacing:-.04em}.xo.xlogin .xl-sheet{flex:1;width:100%;background:#fff;color:#0d0f1c;border-radius:32px 32px 0 0;padding:30px 24px max(24px,env(safe-area-inset-bottom));display:flex;flex-direction:column;box-shadow:0 -16px 50px #12086a55}.xo.xlogin h2{font-size:30px;letter-spacing:-.04em;margin:0;color:#0d0f1c}.xo.xlogin .xl-sub{margin:6px 0 22px;max-width:none;color:#9a9db2;font-size:15px}.xo.xlogin .xl-points{list-style:none;margin:0 0 auto;padding:0;display:grid;gap:14px}.xo.xlogin .xl-points li{display:flex;gap:14px;align-items:center}.xo.xlogin .xl-points i{width:44px;height:44px;border-radius:14px;background:#f1eefe;color:#5b3df5;display:grid;place-items:center;flex:none}.xo.xlogin .xl-points svg{width:22px;height:22px;color:#5b3df5}.xo.xlogin .xl-points b{display:block;font-size:15px;font-weight:600;letter-spacing:-.02em}.xo.xlogin .xl-points small{display:block;color:#9a9db2;font-size:12.5px;line-height:1.4;margin-top:2px}.xo.xlogin #xg{width:100%;height:58px;margin-top:22px;display:flex;align-items:center;justify-content:center;gap:12px;font-size:16px}.xo.xlogin #xg svg{background:#fff;border-radius:50%;padding:5px;width:30px;height:30px;box-sizing:border-box}.xo.xlogin #xe{color:#e2483d;font-size:13px;text-align:center;max-width:none;margin-top:10px}.xo.xlogin #xe:empty{display:none}.xo.xlogin .xl-fine{text-align:center;max-width:none;margin-top:14px;font-size:11.5px;color:#9a9db2}.xo.xlogin .xl-hero .xlogin-logo{width:68px;height:68px;border-radius:20px}.xspin{width:34px;height:34px;border:3px solid #ffffff35;border-top-color:#fff;border-radius:50%;animation:xspin .8s linear infinite}@keyframes xspin{to{transform:rotate(360deg)}}.xo.xgmail{background:#050817bb;backdrop-filter:blur(5px);padding:20px}.xo.xgmail .xgmail-card{width:min(100%,340px);background:linear-gradient(160deg,#18285d,#090d20);border:1px solid #ffffff1a;border-radius:22px;padding:26px 22px;display:flex;flex-direction:column;align-items:center;gap:12px;box-shadow:0 18px 60px #0008}.xo.xgmail .xgmail-card h2{font-size:19px}.xo.xgmail .xgmail-card p{font-size:13px}.xo.xgmail .xgmail-card button{height:46px;min-width:180px;font-size:14px}.xo.xgmail .xgmail-card svg{width:38px}.xo.xgmail .xspin{width:22px;height:22px;border-width:2px}`;
document.head.appendChild(st);
const st2=document.createElement('style');
st2.textContent=`.xo.xlogin{overflow-y:auto;background:radial-gradient(120% 60% at 50% 0%,#1b2420 0%,#0a0b0b 70%)}.xo.xlogin [hidden]{display:none!important}.xo.xlogin .xl-hero{height:auto;min-height:0;padding:calc(env(safe-area-inset-top) + clamp(20px,5vh,48px)) 24px clamp(20px,4vh,36px)}.xo.xlogin .xl-hero .xlogin-logo{width:clamp(60px,18vw,80px);height:auto;border-radius:20px}.xo.xlogin .xl-sheet{flex:1 0 auto;padding:clamp(22px,4vh,32px) 24px max(24px,env(safe-area-inset-bottom))}.xo.xlogin #xmain,.xo.xlogin #xphone{display:flex;flex-direction:column;flex:1}.xo.xlogin .xl-sub{margin:8px 0 0}.xo.xlogin .xl-form{display:flex;flex-direction:column;gap:14px;margin-top:clamp(14px,2.6vh,22px)}.xo.xlogin .xl-field{display:flex;align-items:center;gap:12px;height:56px;padding:0 16px;border:1.5px solid #e3e7e5;border-radius:16px;background:#f7f9f8;transition:border-color .15s,background .15s,box-shadow .15s}.xo.xlogin .xl-field:focus-within{border-color:#1d5c40;background:#fff;box-shadow:0 0 0 4px #1d5c4020}.xo.xlogin .xl-field>svg{width:22px;height:22px;flex:none;color:#8a938f}.xo.xlogin .xl-field:focus-within>svg:first-child{color:#1d5c40}.xo.xlogin .xl-field input{flex:1;min-width:0;width:auto;max-width:none;height:100%;padding:0;border:0;border-radius:0;background:transparent;font:inherit;font-size:16px;color:#0f1412;outline:0}.xo.xlogin .xl-field input::placeholder{color:#98a19d}.xo.xlogin .xl-field button{min-width:0;width:auto;height:auto;padding:6px;margin-right:-6px;background:none;color:#8a938f;display:grid;place-items:center}.xo.xlogin .xl-field button svg{width:22px;height:22px;color:#8a938f}.xo.xlogin .xl-cc{font-weight:700;color:#0f1412;padding-right:12px;border-right:1.5px solid #e3e7e5}.xo.xlogin .xl-forgot{align-self:flex-end;margin-top:-2px;font-size:14px;font-weight:600;color:#0f1412;text-decoration:none}.xo.xlogin .xl-primary{width:100%;min-width:0;height:56px;margin-top:6px;padding:0;border-radius:999px;background:linear-gradient(135deg,#1d5c40,#12402b);color:#fff;font-size:17px;font-weight:700;box-shadow:0 10px 24px #1d5c4059}.xo.xlogin .xl-primary:disabled{opacity:.6}.xo.xlogin .xl-or{display:flex;align-items:center;gap:12px;margin:clamp(14px,2.6vh,22px) 0;color:#7b8480;font-size:13px;max-width:none}.xo.xlogin .xl-or:before,.xo.xlogin .xl-or:after{content:"";flex:1;height:1px;background:#e3e7e5}.xo.xlogin .xl-alt{width:100%;min-width:0;height:56px;padding:0;margin:0 0 12px;display:flex;align-items:center;justify-content:center;gap:10px;font-size:17px;font-weight:700}.xo.xlogin .xl-alt svg{width:22px;height:22px;flex:none}.xo.xlogin .xl-phone{background:#0a0b0b;color:#fff}.xo.xlogin .xl-google{background:#fff;color:#0f1412;border:1.5px solid #e3e7e5}.xo.xlogin #xe.ok{color:#1d5c40}.xo.xlogin .xl-signup{margin-top:auto;padding-top:clamp(18px,3.5vh,28px);text-align:center;font-size:15px;color:#7b8480;max-width:none}.xo.xlogin .xl-signup a{color:#0f1412;font-weight:700;text-decoration:none;margin-left:4px}.xo.xlogin .xl-back{align-self:flex-start;min-width:0;width:auto;height:auto;padding:0 0 14px;background:none;color:#0f1412;font-size:15px;font-weight:600}`;
document.head.appendChild(st2);
const st3=document.createElement('style');
st3.textContent=`.xo.xlock{background:#000;justify-content:flex-start;padding:0;gap:0}.xo.xlock:before{content:"";position:absolute;left:50%;top:-140px;width:420px;height:420px;margin-left:-210px;border-radius:50%;background:radial-gradient(circle,#ffffff14,transparent 65%);pointer-events:none}.xo.xlock .xk-top{margin-top:clamp(56px,11vh,96px);display:flex;flex-direction:column;align-items:center;gap:14px;position:relative}.xo.xlock .xk-top img{width:76px;height:76px;border-radius:22px;border:1px solid #26262a;box-shadow:0 12px 30px #0008}.xo.xlock .xk-top b{font-size:22px;font-weight:700;letter-spacing:-.04em;color:#e9e9ec}.xo.xlock #xu{position:absolute;left:50%;top:50%;width:132px;height:132px;min-width:0;padding:0;margin:-66px 0 0 -66px;border-radius:50%;background:#111113;border:1px solid #232326;box-shadow:none;color:#fff;display:grid;place-items:center}.xo.xlock #xu:before,.xo.xlock #xu:after{content:"";position:absolute;inset:-14px;border-radius:50%;border:1px solid #ffffff14}.xo.xlock #xu:after{inset:-30px;border-color:#ffffff0b}.xo.xlock #xu2{position:absolute;left:28px;right:28px;bottom:max(28px,env(safe-area-inset-bottom));width:auto;min-width:0;height:58px;border-radius:99px;background:#fff;color:#000;font-size:17px;font-weight:700;letter-spacing:-.02em;box-shadow:none}.xo.xlock #xu svg{width:60px;height:60px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}`;
document.head.appendChild(st3);
const LOGO='<svg viewBox="0 0 64 48"><use href="#mark"/></svg>';
const LOGIN_LOGO='<img class="xlogin-logo" src="/xcard-logo.png" alt="X Cards">';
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
  lockEl=ov('<div class="xk-top">'+LOGIN_LOGO+'<b>XCard</b></div><button id="xu" aria-label="Unlock"><svg viewBox="0 0 24 24"><path d="M12 11a2 2 0 0 0-2 2c0 2.5-.5 4.5-1.5 6.5M12 11a2 2 0 0 1 2 2c0 1.4-.1 2.7-.4 4"/><path d="M7.5 13c0-3 1.8-5 4.5-5s4.5 2 4.5 5c0 1.1-.1 2-.3 3"/><path d="M5 11.5C5 7.4 8 4.5 12 4.5s7 2.9 7 7c0 .8 0 1.6-.1 2.3M5.5 15.5c-.3.9-.7 1.8-1.2 2.6M12 20c.7-1.2 1.2-2.4 1.5-3.7"/></svg></button><button id="xu2">Unlock</button>');
  lockEl.classList.add('xlock');
  lockEl.querySelector('#xu').onclick=tryUnlock;lockEl.querySelector('#xu2').onclick=tryUnlock;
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

// ---- login: email + password, phone (OTP), Google, create account
function login(){
  return new Promise(res=>{
    const G='<svg viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>';
    const S='fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
    const MAIL='<svg viewBox="0 0 24 24" '+S+'><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/></svg>';
    const LOCK='<svg viewBox="0 0 24 24" '+S+'><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
    const EYE='<svg viewBox="0 0 24 24" '+S+'><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const PH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><line x1="11" y1="18.5" x2="13" y2="18.5"/></svg>';
    const o=ov(`<div class="xl-hero">${LOGIN_LOGO}<b>XCard</b></div><div class="xl-sheet">
<div id="xmain"><h2 id="xh">Welcome back</h2><p class="xl-sub" id="xs">Sign in to continue where you left off.</p>
<form class="xl-form" id="xf" novalidate>
<label class="xl-field">${MAIL}<input id="xem" type="email" placeholder="Email address" autocomplete="email" inputmode="email"></label>
<label class="xl-field">${LOCK}<input id="xpw" type="password" placeholder="Password" autocomplete="current-password"><button type="button" id="xey" aria-label="Show password">${EYE}</button></label>
<a href="#" class="xl-forgot" id="xfg">Forgot password?</a>
<button type="submit" class="xl-primary" id="xsi">Sign in</button></form>
<div class="xl-or">or continue with</div>
<button type="button" class="xl-alt xl-phone" id="xph">${PH}<span>Continue with phone</span></button>
<button type="button" class="xl-alt xl-google" id="xgo">${G}<span>Continue with Google</span></button>
<p class="xl-signup"><span id="xsq">New to XCard?</span><a href="#" id="xsw">Create an account</a></p></div>
<div id="xphone" hidden><button type="button" class="xl-back" id="xpb">&#8249; Back</button><h2>Continue with phone</h2><p class="xl-sub" id="xps">We will text you a 6-digit code.</p>
<div class="xl-form"><label class="xl-field"><span class="xl-cc">+91</span><input id="xpn" type="tel" inputmode="numeric" maxlength="10" placeholder="Mobile number" autocomplete="tel-national"></label>
<label class="xl-field" id="xcl" hidden>${LOCK}<input id="xco" type="text" inputmode="numeric" maxlength="6" placeholder="6-digit code" autocomplete="one-time-code"></label>
<button type="button" class="xl-primary" id="xpg">Send code</button></div></div>
<p id="xe"></p></div>`);
    o.classList.add('xlogin');
    const $=s=>o.querySelector(s);
    const note=(m,good)=>{const n=$('#xe');n.textContent=m||'';n.classList.toggle('ok',!!good)};
    const err=m=>note(m,false);
    const msg=e=>{const c=String((e&&e.code)||(e&&e.message)||e);
      if(/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c))return 'Wrong email or password';
      if(/email-already-in-use/.test(c))return 'This email already has an account. Please sign in.';
      if(/weak-password/.test(c))return 'Password must be at least 6 characters';
      if(/invalid-email/.test(c))return 'Enter a valid email address';
      if(/too-many-requests/.test(c))return 'Too many attempts. Please try again later.';
      if(/network/.test(c))return 'No internet connection';
      if(/invalid-verification-code|invalid-verification-id/.test(c))return 'Wrong code. Check it and try again.';
      if(/invalid-phone/.test(c))return 'Enter a valid mobile number';
      return (e&&e.message)||c};
    const done=u=>{o.remove();res(u)};
    const run=async fn=>{hold();err('');try{done((await fn()).user)}catch(e){err(msg(e))}finally{release()}};
    let signup=false,vid=null;
    $('#xey').onclick=()=>{const p=$('#xpw');p.type=p.type==='password'?'text':'password'};
    $('#xf').onsubmit=e=>{e.preventDefault();const em=$('#xem').value.trim(),pw=$('#xpw').value;
      if(!em||!pw)return err('Enter your email and password');
      run(()=>signup?createUserWithEmailAndPassword(auth,em,pw):signInWithEmailAndPassword(auth,em,pw))};
    $('#xsw').onclick=e=>{e.preventDefault();signup=!signup;err('');
      $('#xh').textContent=signup?'Create account':'Welcome back';
      $('#xs').textContent=signup?'Sign up to back up your cards and banks.':'Sign in to continue where you left off.';
      $('#xsi').textContent=signup?'Create account':'Sign in';
      $('#xsq').textContent=signup?'Already have an account?':'New to XCard?';
      $('#xsw').textContent=signup?'Sign in':'Create an account';
      $('#xfg').hidden=signup;$('#xpw').autocomplete=signup?'new-password':'current-password'};
    $('#xfg').onclick=async e=>{e.preventDefault();const em=$('#xem').value.trim();
      if(!em)return err('Type your email above first');
      try{await sendPasswordResetEmail(auth,em);note('Password reset link sent to '+em,true)}catch(x){err(msg(x))}};
    $('#xgo').onclick=()=>run(async()=>{
      const r=await FirebaseAuthentication.signInWithGoogle({useCredentialManager:false,skipNativeAuth:true});
      return signInWithCredential(auth,GoogleAuthProvider.credential(r.credential.idToken))});
    // phone: send SMS code, then verify it
    $('#xph').onclick=()=>{err('');$('#xmain').hidden=true;$('#xphone').hidden=false};
    $('#xpb').onclick=()=>{err('');vid=null;$('#xcl').hidden=true;$('#xco').value='';$('#xpg').textContent='Send code';$('#xphone').hidden=true;$('#xmain').hidden=false};
    $('#xpg').onclick=async()=>{
      const btn=$('#xpg');hold();err('');btn.disabled=true;
      try{
        if(!vid){
          const n=$('#xpn').value.replace(/\D/g,'');
          if(n.length!==10){err('Enter a valid 10-digit mobile number');return}
          const hs=[],clean=()=>hs.forEach(h=>h.remove());
          const got=new Promise((ok,no)=>{
            FirebaseAuthentication.addListener('phoneCodeSent',e=>{clean();ok(e.verificationId)}).then(h=>hs.push(h));
            FirebaseAuthentication.addListener('phoneVerificationFailed',e=>{clean();no(new Error(e.message||'Could not send the code'))}).then(h=>hs.push(h));
          });
          FirebaseAuthentication.signInWithPhoneNumber({phoneNumber:'+91'+n,skipNativeAuth:true}).catch(()=>{});
          try{vid=await tmo(got,60000)}finally{clean()}
          $('#xcl').hidden=false;btn.textContent='Verify & continue';$('#xps').textContent='Code sent to +91 '+n;$('#xco').focus();
        }else{
          const code=$('#xco').value.replace(/\D/g,'');
          if(code.length<6){err('Enter the 6-digit code');return}
          const c=await signInWithCredential(auth,PhoneAuthProvider.credential(vid,code));
          done(c.user);
        }
      }catch(e){err(msg(e))}finally{btn.disabled=false;release()}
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
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v);return true}catch(e){return v===undefined?null:false}};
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
    const a=await syncWholeApp();
    if(a===null)return;                       // passphrase not entered yet: keep changes pending, do not overwrite cloud
    const t=await syncTransactionsCloud();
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
  const beforeRows=local.map(t=>({...t}));
  const merged=mergeTransactions(remoteItems,local,A().get()).filter(x=>!deletedSet.has(String(x.id)));
  const outcome=await syncTransactionsSafely({
   local,
   remote:remoteItems,
   deletedIds:deleted,
   merged,
   persist:async nextItems=>{
    const state=A().get();
    const prev=state.transactions;
    state.transactions=nextItems;
    // Do NOT trigger a redundant nested queueCloudSync before this write finishes; persist first.
    const ok=A().persist?A().persist()!==false:A().set(state)!==false;
    if(!ok)state.transactions=prev;
    return ok;
   },
   writeRemote:async nextItems=>{
    const encrypted=await sealWith(vkey,{items:nextItems,deletedIds:deleted});
    await tmo(setDoc(ref,{version:1,encryption:'AES-256-GCM',encrypted,updatedAt:serverTimestamp()}));
   },
   notify:async nextItems=>{
    if(A().rerender)A().rerender();
    // Cloud sync / restore must never replay historical payment alerts.
    recordBaselineTransactions(nextItems);
   }
  });
  if(!outcome.ok){
   console.warn('XCard aborted cloud transaction write:',outcome.reason);
   return false;
  }
  return true;
 }catch(e){lastErr=e;console.warn('XCard encrypted transaction sync failed',e&&e.code||e&&e.message);return false}
}
// ---- automatic cloud sync: card numbers, CVV, account numbers and extra details are encrypted on the phone first
let vkey=null,vsalt=null,vcheck=null;
const KC=()=>'xcard.vk.'+(user()?user().uid:'');
const kEnc=async t=>(await KS.encrypt({text:t})).data,kDec=async d=>(await KS.decrypt({data:d})).text;
async function readKeyCache(){const raw=LS(KC());if(!raw)return null;if(raw.startsWith('ks1:')){try{return await kDec(raw.slice(4))}catch(e){return null}}return raw}
async function writeKeyCache(k){
 const raw=await exportKey(k);
 try{
  const wrapped=await kEnc(raw);
  LS(KC(),'ks1:'+wrapped);
 }catch(e){
  // Never store raw encryption keys in plaintext localStorage; keep key in memory only.
  console.warn('XCard Keystore unavailable; encryption key will not be cached in plaintext');
 }
}
async function verifyKey(k,check){try{return (await openWith(k,check)).ok===1}catch(e){return false}}
async function ensureKey(data){
  if(vkey)return true;
  if(data&&data.salt&&data.check){
    vsalt=data.salt;vcheck=data.check;
    const raw=await readKeyCache();
    if(raw){
      try{
        const k=await importKey(raw);
        if(await verifyKey(k,vcheck)){
          vkey=k;
          // Migrate legacy plaintext cache to Keystore-wrapped ks1:, never leaving plaintext behind.
          if(!(LS(KC())||'').startsWith('ks1:')){
            LS(KC(),null);
            await writeKeyCache(k);
          }
          return true;
        }
      }catch(e){}
    }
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
  if(sec.transactions.length===0){
   let localDeleted=[];try{localDeleted=JSON.parse(LS(txDeletedKey())||'[]')}catch(e){}
   if(localDeleted.length===0){
    const r=await tmo(getDoc(appDataDoc()));
    if(r.exists()&&r.data().secrets){
     try{const rs=await openWith(vkey,r.data().secrets);if(Array.isArray(rs.transactions)&&rs.transactions.length>0){sec.transactions=rs.transactions;console.warn('XCard preserved cloud transactions during app-state sync')}}catch(e){console.warn('XCard could not verify existing cloud secrets before sync; aborting overwrite');return false}
    }
   }
  }
  (st.cards||[]).forEach(c=>{if(c.num||c.extra){sec.cards[c.id]={num:c.num||'',extra:c.extra||[]}}delete c.num;delete c.cvv;delete c.extra});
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
  if(data.secrets&&!ok){console.warn('XCard passphrase cancelled or unavailable; preserving local data');return false}
  const localNow=A().get()||{};
  let st=data.state,secretsFailed=false;
  // Migrate any older plaintext app-state transaction list into the encrypted payload.
  const legacyTransactions=Array.isArray(st.transactions)?st.transactions:[];
  let needsTransactionMigration=legacyTransactions.length>0;
  delete st.transactions;
  if(ok&&data.secrets){
   try{
    const sec=await openWith(vkey,data.secrets);
    (st.cards||[]).forEach(c=>{const x=sec.cards&&sec.cards[c.id];const prevCard=(localNow.cards||[]).find(lc=>lc&&lc.id===c.id);if(x){if(x.num)c.num=x.num;if(x.cvv)c.cvv=x.cvv;else if(prevCard&&prevCard.cvv)c.cvv=prevCard.cvv;if(x.extra&&x.extra.length)c.extra=x.extra}else if(prevCard&&prevCard.cvv)c.cvv=prevCard.cvv});
    (st.banks||[]).forEach(b=>{const x=sec.banks&&sec.banks[b.id];if(x){if(x.acc)b.acc=x.acc;if(x.extra&&x.extra.length)b.extra=x.extra}});
    if(Array.isArray(sec.transactions)){st.transactions=sec.transactions;needsTransactionMigration=false}
    else st.transactions=legacyTransactions;
    hydrated=true;
   }catch(e){secretsFailed=true;console.warn('XCard could not open cloud secrets; preserving local data',e&&e.message||e);st.transactions=legacyTransactions}
  }else st.transactions=legacyTransactions;
  // Always merge local transactions safely so a partial/empty cloud copy can never erase local history.
  let localDeleted=[];try{localDeleted=JSON.parse(LS(txDeletedKey())||'[]').map(String)}catch(e){}
  const deletedSet=new Set(localDeleted);
  if(secretsFailed||isDirty()||(hasData(localNow)&&!hasData(st))){st=mergeAppState(localNow,st);if(!secretsFailed)LS('xcard.dirty','1')}
  else if(Array.isArray(localNow.transactions)&&localNow.transactions.length>0){
   st.transactions=mergeTransactions(st.transactions||[],localNow.transactions,st).filter(x=>!deletedSet.has(String(x.id)));
  }
  const replaced=A().replaceFromCloud(st);
  if(replaced===false)console.warn('XCard failed to persist loaded cloud state locally');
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
const XORA_AGENT_URL=GMAIL_API+'/xoraAgent';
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
const BANK_MAIL_DOMAINS_KEY='xcard.bank.mail.domains';
const loadCustomBankMailDomains=()=>{try{const r=JSON.parse(LS(BANK_MAIL_DOMAINS_KEY)||'[]');return Array.isArray(r)?r:[]}catch(e){return []}};
const bankMailDomains=createBankDomainRegistry({extraDomains:loadCustomBankMailDomains()});
const unknownMessagesKey=()=>'xcard.unknown.messages.'+(user()?user().uid:'local');
const readUnknownMessages=()=>{try{const r=JSON.parse(LS(unknownMessagesKey())||'[]');return Array.isArray(r)?r:[]}catch(e){return []}};
function persistUnknownMessages(items){
  let list=readUnknownMessages(),changed=false;
  for(const item of Array.isArray(items)?items:[]){
    const res=recordUnknownMessageSafely(list,item,{maxItems:100});
    if(res.stored){list=res.items;changed=true}
  }
  if(changed)LS(unknownMessagesKey(),JSON.stringify(list));
}
function isBankGmailTransaction(t){
  const source=String(t.bankDomain||t.bankEmail||t.sourceApp||'').trim();
  return bankMailDomains.has(source);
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
 let cursor=LS(key)||'',totalAdded=0,more=false;
 for(let page=0;page<10;page++){
  const data=await gmailApi('gmailGetTransactions'+(cursor?'?cursor='+encodeURIComponent(cursor):''));
  const savedState=A().get();
  const items=(Array.isArray(data.items)?data.items:[]).filter(t=>isBankGmailTransaction(t)&&/^\d{4}$/.test(String(t.accountHint||''))&&matchesSavedAccount(String(t.accountHint),savedState)).map(t=>attachSavedAccount(t,savedState));
  const current=A().get(),before=(current.transactions||[]).length;
  const retained=(current.transactions||[]).filter(t=>t.source!=='gmail'||(isBankGmailTransaction(t)&&/^\d{4}$/.test(String(t.accountHint||''))&&matchesSavedAccount(String(t.accountHint),current)));
  const beforeRows=(current.transactions||[]).map(t=>({...t}));
  const merged=mergeTransactions(retained,items,A().get());
  let persisted=true;
  if(JSON.stringify(merged)!==JSON.stringify(current.transactions||[])){
   current.transactions=merged;
   persisted=A().set(current)!==false;
   if(persisted){
    // Only live incremental Gmail syncs after initial backfill may alert; historical backfills stay silent.
    if(gmailState&&gmailState.initialComplete)alertNewPayments(beforeRows,current.transactions,'gmail-live');
    else recordBaselineTransactions(current.transactions);
   }
  }
  if(!persisted){console.warn('XCard deferred Gmail cursor update because local persist failed');return {added:totalAdded,more:true}}
  totalAdded+=Math.max(0,merged.length-before);
  if(data.lastCursor){cursor=data.lastCursor;LS(key,data.lastCursor)}
  more=!!data.nextCursor;
  LS('xcard.gmail.more.'+u.uid,more?'1':null);
  if(!more)break;
 }
 return {added:totalAdded,more};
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
  async xoraCall(body){
    const u=auth&&auth.currentUser;if(!u)throw new Error('XCard Google account is not signed in');
    const token=await u.getIdToken(true);
    const response=await fetch(XORA_AGENT_URL,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body||{})});
    let data={};try{data=await response.json()}catch(e){}
    if(!response.ok)throw new Error(data.error||('Xora server error '+response.status));
    return data;
  },
  async paymentStatus(){try{return await XcardNotificationReader.status()}catch(e){return {enabled:false,unsupported:true}}},
  async setCloudSync(enabled){return await syncWholeApp()},
  async syncCloudNow(){return await syncTransactionsCloud()},
  queueCloudSync,syncInfo,strip,seal:sealLocal,wipe:wipeLocal,
  parseSms(text){const t=parsePaymentText(text,{source:'sms',sourceApp:'Bank SMS'});return t?attachSavedAccount(t):null},
  notificationPrefs:()=>({...notifPrefs}),
  previewPaymentVoice(direction){return previewPaymentVoice(direction)},
  async setNotificationPreference(key,value){return setNotificationPreference(key,value)},
  async testPaymentNotification(){return testPaymentNotification()},
  importSms(text){const t=parsePaymentText(text,{source:'sms',sourceApp:'Bank SMS'});if(!t)return false;const current=A().get();current.transactions=mergeTransactions(current.transactions||[],[attachSavedAccount(t,current)],current);const ok=A().set(current)!==false;if(ok)recordBaselineTransactions(current.transactions);return ok},
  importGmailTransactions,
  gmailState:()=>gmailState,
  bankMailDomains:()=>bankMailDomains.list(),
  registerBankMailDomain(domain){
    const res=bankMailDomains.register(domain);
    if(res.ok){
      const custom=bankMailDomains.list().filter(d=>!DEFAULT_BANK_MAIL_DOMAINS.includes(d));
      LS(BANK_MAIL_DOMAINS_KEY,JSON.stringify(custom));
    }
    return res;
  },
  unknownMessages:()=>readUnknownMessages(),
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
    const checkAll=async()=>{
      let camera=false,notifications=false,tracking=false,gmail=false;
      try{const p=await Camera.checkPermissions();camera=p.camera==='granted'}catch(e){console.warn('Camera permission check failed',e&&e.message)}
      try{const p=await LocalNotifications.checkPermissions();notifications=p.display==='granted'}catch(e){console.warn('Notification permission check failed',e&&e.message)}
      try{const s=await XcardNotificationReader.status();tracking=!!s.enabled}catch(e){console.warn('Payment tracking status check failed',e&&e.message)}
      try{
        if(online&&auth&&auth.currentUser){
          const gs=await tmo(refreshGmailStatus({sync:false}),4000);
          gmail=!!(gs&&gs.connected);
        }else gmail=!!(gmailState&&gmailState.connected);
      }catch(e){gmail=!!(gmailState&&gmailState.connected)}
      return {camera,notifications,tracking,gmail};
    };
    let status=await checkAll();
    if(status.camera&&status.notifications&&status.tracking)return true;
    return await new Promise(resolve=>{
      const o=ov(`<div style="width:min(100%,360px);text-align:left">
<h2 style="text-align:center;margin-bottom:6px">Enable permissions</h2>
<p style="max-width:none;text-align:center;margin-bottom:18px">Turn on Camera, Notifications, and Payment Tracking to continue. Gmail Sync is optional.</p>
<div id="xp-list" style="display:grid;gap:10px;margin-bottom:18px"></div>
<button id="xp-done" disabled aria-disabled="true" style="width:100%;min-width:0;opacity:.45">Continue</button>
</div>`);
      const list=o.querySelector('#xp-list'),doneBtn=o.querySelector('#xp-done');
      const rows=[
        ['camera','Camera','Scan cards quickly on your device',async()=>{hold();try{await Camera.requestPermissions({permissions:['camera']})}finally{release();await refresh()}},false],
        ['notifications','Notifications','Receive incoming and outgoing payment alerts',async()=>{hold();try{await LocalNotifications.requestPermissions()}finally{release();await refresh()}},false],
        ['tracking','Payment Tracking','Allow Android notification access for UPI & bank alerts',async()=>{hold();try{await XcardNotificationReader.openSettings()}finally{release()}},false],
        ['gmail','Gmail Sync','Connect read-only Gmail to detect bank transaction emails (or enable later in Profile)',async()=>{hold();try{await importGmailTransactions()}finally{release();await refresh()}},true]
      ];
      const paint=()=>{
        list.innerHTML=rows.map(([k,t,d,,optional])=>{
          const on=!!status[k];
          const badge=optional?'<span style="margin-left:6px;padding:1px 7px;border-radius:99px;font-size:10px;font-weight:700;letter-spacing:.04em;background:#ffffff24;color:#fff;vertical-align:middle">Optional</span>':'';
          const btnLabel=on?'Enabled':(optional?'Connect':'Enable');
          return `<div style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:16px;background:#ffffff14;border:1px solid ${on?'#1fae6388':'#ffffff22'}">
<div style="flex:1;min-width:0"><b style="display:block;font-size:14px;color:#fff">${t}${badge}</b><small style="display:block;font-size:11.5px;color:#ffffffaa;margin-top:2px;line-height:1.35">${d}</small></div>
<button type="button" data-pk="${k}" style="min-width:86px;height:36px;padding:0 14px;font-size:12.5px;border-radius:99px;background:${on?'#1fae63':'#fff'};color:${on?'#fff':'#000'};font-weight:700">${btnLabel}</button></div>`;
        }).join('');
        const requiredOn=status.camera&&status.notifications&&status.tracking;
        doneBtn.disabled=!requiredOn;
        doneBtn.setAttribute('aria-disabled',requiredOn?'false':'true');
        doneBtn.style.opacity=requiredOn?'1':'.45';
      };
      let refreshing=false;
      const refresh=async()=>{
        if(refreshing)return;refreshing=true;
        try{status=await checkAll();paint()}finally{refreshing=false}
      };
      list.addEventListener('click',async e=>{
        const btn=e.target.closest('[data-pk]');if(!btn)return;
        const row=rows.find(r=>r[0]===btn.dataset.pk);if(!row)return;
        if(status[row[0]])return;
        try{await row[3]()}catch(err){A().toast((err&&err.message)||'Permission request failed')}
      });
      let appSub=null,brSub=null;
      const onVis=()=>{if(document.visibilityState==='visible')refresh()};
      document.addEventListener('visibilitychange',onVis);
      App.addListener('appStateChange',({isActive})=>{if(isActive)refresh()}).then(h=>{appSub=h});
      Browser.addListener('browserFinished',()=>{refresh()}).then(h=>{brSub=h});
      doneBtn.onclick=()=>{
        if(!(status.camera&&status.notifications&&status.tracking))return;
        document.removeEventListener('visibilitychange',onVis);
        if(appSub&&appSub.remove)appSub.remove();
        if(brSub&&brSub.remove)brSub.remove();
        o.remove();
        resolve(true);
      };
      paint();
    });
  },
  async syncPaymentNotifications(){
    if(notificationSyncing){notificationAgain=true;return 0}
    notificationSyncing=true;notificationAgain=false;
    let added=0;
    try{
      const state=await XcardNotificationReader.status();
      if(!state.enabled)return 0;
      // Read bounded batches, persist transactions first, then acknowledge queue IDs.
      // Unparseable items are deferred to encrypted dead-letter after retries so they never starve the queue.
      for(let pass=0;pass<20;pass++){
        const batch=await XcardNotificationReader.peek({limit:200});
        const items=batch.items||[];
        if(!items.length)break;
        const current=A().get();
        const beforeRows=(current.transactions||[]).map(t=>({...t}));
        const outcome=await processNotificationBatchSafely({
          items,
          existing:current.transactions||[],
          parse:n=>{
            const t=parsePaymentText(n.text||'',{
              title:n.title||'',
              packageName:n.packageName,postTime:n.postTime,notificationId:n.eventId||n.queueId,
              source:'notification',sourceApp:n.packageName
            });
            if(!t)return null;
            t.nativeNotificationDone=n.nativeNotificationDone===true;
            t.nativeVoiceDone=n.nativeVoiceDone===true;
            if(n.alertKey)t.alertKey=String(n.alertKey);
            if(n.eventTime)t.timestamp=Number(n.eventTime)||t.timestamp;
            if(n.text||n.title)t.originalText=String(n.text||n.title||'').replace(/\s+/g,' ').trim().slice(0,280);
            t.ingestedAt=Date.now();
            return attachSavedAccount(t);
          },
          merge:(existingRows,foundRows)=>mergeTransactions(existingRows,foundRows,current),
          persist:async mergedRows=>{
            const prev=current.transactions;
            current.transactions=mergedRows;
            const ok=A().set(current)!==false;
            if(!ok)current.transactions=prev;
            return ok;
          },
          ack:async ids=>{await XcardNotificationReader.ack({ids})},
          defer:async(ids,reason)=>{if(XcardNotificationReader.defer)await XcardNotificationReader.defer({ids,reason})},
          onUnparsed:async unparsed=>{persistUnknownMessages(unparsed)},
          notify:async(prevRows,nextRows)=>{
            alertNewPayments(prevRows,nextRows,'notification');
            added+=Math.max(0,nextRows.length-prevRows.length);
          }
        });
        if(!outcome.persisted){
          console.error('XCard kept notification batch queued because local persistence failed');
          break;
        }
        if(items.length<200)break;
      }
      await retryPendingPaymentAlerts();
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
    try{
      const encrypted=await sealVault(state,pass);
      if(!encrypted||!encrypted.salt||!encrypted.iv||!encrypted.data)throw new Error('Backup encryption produced incomplete payload');
      await setDoc(vaultDoc(),{...encrypted,updatedAt:serverTimestamp()});
      return 'Backup saved to the cloud';
    }catch(e){return 'Backup failed: '+(e.message||e)}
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
 clearTimeout(gmailT);gmailT=null;gmailBusy=false;
 gmailState={connected:false,initialComplete:false};
 LS('xcard.dirty',null);LS('xcard.lastSync',null);failures=0;booted=false;
 vkey=null;vsalt=null;vcheck=null;
 resetAlertState();
 try{await FirebaseAuthentication.signOut()}catch(e){}
 try{await signOut(auth)}catch(e){}
 localStorage.removeItem('xcard.auth.uid');
 if(A().reset)A().reset();
 await login();
 const fresh=auth.currentUser;
 if(fresh){
  localStorage.setItem('xcard.auth.uid',fresh.uid);
  await bootCloud();
  primeAlertedPayments();
  await window.XN.syncPaymentNotifications();
  if(online&&Capacitor.isNativePlatform()){
   try{await refreshGmailStatus({sync:true})}catch(e){console.warn('XCard Gmail background sync deferred',e&&e.message)}
   gmailTick();
  }
 }
 return true;
}
};

function resetAlertState(){
 alertedTxIds=new Set();
 alertedIds=new Set();
 alertStatus={};
 alertInFlight=new Set();
 alertBaseline=null;
 notificationsPrimed=false;
 LS(ALERTED_KEY,null);
 LS(ALERTED_IDS_KEY,null);
 LS(ALERT_BASELINE_KEY,null);
 LS(ALERT_STATUS_KEY,null);
}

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
function sealLocal(s){
  if(!hydrated)return;
  const snap=JSON.stringify(secretsOf(s));
  sealQ=sealQ.then(async()=>{
    try{
      const enc=await kEnc(snap);
      if(!secOn){
        if(await kDec(enc)!==snap)throw new Error('verify');
        if(!LS('xcard.sec',enc)||LS('xcard.sec')!==enc)throw new Error('sec_write_failed');
        if(!LS('xcard.sec.on','1')){
          LS('xcard.sec',null);
          throw new Error('sec_flag_write_failed');
        }
        secOn=true;
        A().persist();   // plaintext is removed only after a verified write
      }else{
        if(!LS('xcard.sec',enc)||LS('xcard.sec')!==enc)throw new Error('sec_write_failed');
      }
    }catch(e){
      // Never silently downgrade encryption to plaintext or delete existing data when Keystore/storage fails.
      console.error('XCard Keystore seal failed; preserving existing data',e&&e.message||e);
    }
  });
}
async function hydrateLocal(){
  if(!secOn){hydrated=true;return}
  try{const enc=LS('xcard.sec');if(enc){const sec=JSON.parse(await kDec(enc));A().hydrate(sec)}hydrated=true}catch(e){console.warn('XCard local secrets unavailable; preserving encrypted store until cloud restore succeeds')}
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
  await window.XIntro; // let the opening animation finish before the unlock prompt
  if(lockEl)await tryUnlock();
  if(!cloud)return;
  // Authenticate before requesting all four permissions (Gmail Sync requires a signed-in Firebase user).
  let u=await new Promise(r=>{const un=onAuthStateChanged(auth,x=>{un();r(x)})});
  if(!u){if(!online)return;u=await login()}   // offline without a saved session: keep working locally
  const previousUid=localStorage.getItem('xcard.auth.uid');
  if(previousUid&&previousUid!==u.uid){if(A().reset)A().reset();LS('xcard.dirty',null);LS('xcard.lastSync',null);resetAlertState()}   // account isolation
  localStorage.setItem('xcard.auth.uid',u.uid);
  await bootCloud();
  await window.XN.requestStartupPermissions();
  primeAlertedPayments();
  // Process queued payment notifications only after alert state is initialized.
  await window.XN.syncPaymentNotifications();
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
