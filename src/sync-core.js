import {mergeTransactions} from "./payment-engine.js";
// Pure helpers for the offline-first sync engine (unit-tested in tests/sync-core.test.js).
export const BASE_MS=2000,MAX_MS=300000;
/** Exponential backoff with full jitter. attempt starts at 1. rand in [0,1). */
export function backoffMs(attempt,rand=Math.random()){
  const cap=Math.min(MAX_MS,BASE_MS*Math.pow(2,Math.max(0,attempt-1)));
  return Math.max(BASE_MS/2,Math.floor(cap/2+rand*cap/2));
}
/** Union by id. `prefer` ('local'|'remote') wins for ids present on both sides. */
export function mergeById(local=[],remote=[],prefer='local'){
  const out=new Map();
  const [a,b]=prefer==='local'?[remote,local]:[local,remote];
  for(const x of Array.isArray(a)?a:[])if(x&&x.id!=null)out.set(x.id,x);
  for(const x of Array.isArray(b)?b:[])if(x&&x.id!=null)out.set(x.id,x);
  return [...out.values()];
}
/** Merge cloud app state into local state when local has unsynced (dirty) changes: nothing local is lost. */
export function mergeAppState(local={},remote={}){
  const m=Object.assign({},remote,local);
  m.cards=mergeById(local.cards,remote.cards,'local');
  m.banks=mergeById(local.banks,remote.banks,'local');
  m.transactions=mergeTransactions(remote.transactions||[],local.transactions||[]);
  return m;
}
/** Safe status label from connectivity + queue state. */
export function syncState({online,dirty,failures,lastSync}){
  if(!online)return dirty?'offline-pending':'offline';
  if(failures>0)return 'retrying';
  if(dirty)return 'pending';
  return lastSync?'synced':'idle';
}
/** True only for a genuinely expired/missing session. permission-denied (rules) and network errors are NOT auth errors. */
export const isAuthError=e=>/^(unauthenticated|auth\/(user-token-expired|user-disabled|user-not-found|requires-recent-login|invalid-user-token))$/i.test(String((e&&e.code)||''));

/**
 * Safe transaction sync pipeline:
 * 1) Never overwrite non-empty local or remote history with an empty list (unless deleted).
 * 2) When merged differs from local, persist locally FIRST.
 * 3) If local persistence returns false, abort immediately — never call writeRemote or notify.
 */
export async function syncTransactionsSafely({local=[],remote=[],deletedIds=[],merged,persist,writeRemote,notify}){
  const delSet=new Set((deletedIds||[]).map(String));
  const localArr=Array.isArray(local)?local:[];
  const remoteArr=Array.isArray(remote)?remote:[];
  const mergedArr=Array.isArray(merged)?merged:[];
  if(mergedArr.length===0&&localArr.length>0&&localArr.some(x=>!delSet.has(String(x&&x.id)))){
    return {ok:false,reason:'would-clear-local',wroteRemote:false,notified:false};
  }
  if(mergedArr.length===0&&remoteArr.length>0&&delSet.size===0){
    return {ok:false,reason:'would-clear-remote',wroteRemote:false,notified:false};
  }
  const changed=JSON.stringify(mergedArr)!==JSON.stringify(localArr);
  if(changed){
    const persisted=await persist(mergedArr);
    if(persisted===false){
      return {ok:false,reason:'persist-failed',wroteRemote:false,notified:false};
    }
  }
  await writeRemote(mergedArr);
  let notified=false;
  if(changed&&notify){
    await notify(mergedArr);
    notified=true;
  }
  return {ok:true,changed,wroteRemote:true,notified};
}

/**
 * Safe notification batch processor:
 * - Persists parsed transactions BEFORE acking or alerting.
 * - If persist returns false, skips ack and alert so queued items remain safe for retry.
 * - Defers unparseable / corrupt entries so they never starve valid payment alerts.
 */
export async function processNotificationBatchSafely({items=[],parse,existing=[],merge,persist,ack,defer,notify,onUnparsed}){
  const parsedQueueIds=[],unparsedQueueIds=[],decryptErrIds=[],found=[],unparsedItems=[];
  for(const n of Array.isArray(items)?items:[]){
    if(n&&n.decryptError){
      if(n.queueId)decryptErrIds.push(String(n.queueId));
      continue;
    }
    const tx=parse?parse(n):null;
    if(!tx){
      if(n&&n.queueId)unparsedQueueIds.push(String(n.queueId));
      unparsedItems.push(n);
      continue;
    }
    if(n.queueId)parsedQueueIds.push(String(n.queueId));
    found.push(tx);
  }
  let persisted=true,merged=existing,notified=false,acked=false;
  if(found.length){
    merged=merge(existing,found);
    persisted=(await persist(merged))!==false;
    if(persisted&&notify){
      await notify(existing,merged);
      notified=true;
    }
  }
  if(persisted&&parsedQueueIds.length&&ack){
    await ack(parsedQueueIds);
    acked=true;
  }
  if(unparsedItems.length&&onUnparsed){
    try{await onUnparsed(unparsedItems)}catch(e){}
  }
  if(unparsedQueueIds.length&&defer){
    await defer(unparsedQueueIds,'unparsed');
  }
  if(decryptErrIds.length&&defer){
    await defer(decryptErrIds,'decrypt-error');
  }
  return {persisted,acked,notified,parsedCount:found.length,unparsedCount:unparsedQueueIds.length,decryptErrCount:decryptErrIds.length,merged};
}

/**
 * Safe encryption key-cache migration:
 * - Keeps valid ks1: Keystore-wrapped caches untouched.
 * - Never writes a raw/plaintext key to storage.
 * - Migrates a valid legacy raw key into ks1: via Keystore; removes plaintext entry afterwards.
 */
export async function migrateKeyCacheEntry({readRaw,removeRaw,writeWrapped,importKeyFn,verifyKeyFn,wrapFn}){
  const entry=readRaw();
  if(!entry)return {key:null,status:'missing'};
  const isWrapped=entry.startsWith('ks1:');
  let raw=entry;
  if(isWrapped){
    return {key:null,status:'wrapped'};
  }
  try{
    const k=await importKeyFn(raw);
    const valid=await verifyKeyFn(k);
    if(!valid){removeRaw();return {key:null,status:'invalid-removed'}}
    try{
      const wrapped=await wrapFn(raw);
      writeWrapped('ks1:'+wrapped);
      return {key:k,status:'migrated-to-keystore'};
    }catch(e){
      // Never leave a raw encryption key in plaintext storage if Keystore is unavailable.
      removeRaw();
      return {key:k,status:'keystore-unavailable-plaintext-removed'};
    }
  }catch(e){
    removeRaw();
    return {key:null,status:'corrupt-removed'};
  }
}

/**
 * Pure payment alert planner:
 * - Independently evaluates lockScreen, voice, creditSound, and debitSound.
 * - Never marks a disabled channel as "delivered" in persisted state, so re-enabling it later works cleanly.
 * - Marks the alert complete once every currently enabled channel has completed (or was done natively).
 */
export function evaluatePaymentAlertPlan({tx={},prefs={},priorStatus={},alreadyAlerted=false}){
  if(!tx||alreadyAlerted||tx.source==='manual'||!['income','expense'].includes(tx.direction)||tx.status==='failed'||tx.status==='reversed'){
    return {shouldNotify:false,shouldSpeak:false,shouldMarkAlerted:false,notificationAlreadyDone:!!priorStatus.notification,voiceAlreadyDone:!!priorStatus.voice};
  }
  const incoming=tx.direction==='income';
  const lockEnabled=prefs.lockScreen!==false;
  const voiceEnabled=prefs.voice!==false;
  const dirSoundEnabled=incoming?prefs.creditSound!==false:prefs.debitSound!==false;
  const notificationDone=!!priorStatus.notification||tx.nativeNotificationDone===true;
  const voiceDone=!!priorStatus.voice||tx.nativeVoiceDone===true;
  const shouldNotify=lockEnabled&&!notificationDone;
  const shouldSpeak=voiceEnabled&&dirSoundEnabled&&!voiceDone;
  const notificationSatisfied=!lockEnabled||notificationDone;
  const voiceSatisfied=!voiceEnabled||!dirSoundEnabled||voiceDone;
  return {
    shouldNotify,
    shouldSpeak,
    soundEnabled:dirSoundEnabled,
    shouldMarkAlerted:notificationSatisfied&&voiceSatisfied,
    notificationAlreadyDone:notificationDone,
    voiceAlreadyDone:voiceDone
  };
}

export const LIVE_ALERT_SOURCE_KINDS=new Set(['notification','sms-live','gmail-live']);
export const DEFAULT_ALERT_MAX_AGE_MS=15*60*1000;

/**
 * Legacy minor-unit tx_hash helper so transactions previously hashed with Math.round(amount*100)
 * are still recognized as historical and never re-alerted after the toFixed(2) hash alignment.
 */
export function legacyMinorHash(uid,tx={}){
  const ref=String(tx.reference||'').replace(/\s+/g,'').toLowerCase();
  if(!uid||!ref)return '';
  const minor=Math.round((Number(tx.amount)||0)*100);
  const type=tx.direction==='income'?'income':'expense';
  const d=new Date(Number(tx.timestamp)||Date.parse(tx.date||'')||0);
  const day=Number.isFinite(d.getTime())?d.toISOString().slice(0,10):'';
  return [String(uid),minor,type,day,ref].join('|');
}

/**
 * Strict gate ensuring historical / restored / backfilled transactions NEVER trigger alerts.
 * Only genuinely NEW live events arriving after baseline initialization may alert.
 */
export function shouldAlertTransactionEvent({
  tx,
  uid='',
  sourceKind='unknown',
  beforeIds=new Set(),
  beforeHashes=new Set(),
  baseline=null,
  alertedIds=new Set(),
  alertedHashes=new Set(),
  now=Date.now(),
  maxAgeMs=DEFAULT_ALERT_MAX_AGE_MS
}){
  if(!tx||typeof tx!=='object')return {allow:false,reason:'missing-tx'};
  if(tx.source==='manual')return {allow:false,reason:'manual-entry'};
  if(!['income','expense'].includes(tx.direction))return {allow:false,reason:'invalid-direction'};
  if(tx.status==='failed'||tx.status==='reversed')return {allow:false,reason:'excluded-status'};
  if(!LIVE_ALERT_SOURCE_KINDS.has(sourceKind))return {allow:false,reason:'non-live-source'};
  if(!baseline||!(Number(baseline.initializedAt)>0))return {allow:false,reason:'baseline-not-ready'};

  const id=String(tx.id||'').trim();
  const hash=String(tx.tx_hash||'').trim();
  const oldHash=uid?legacyMinorHash(uid,tx):'';
  if(!id)return {allow:false,reason:'missing-id'};

  if(beforeIds.has(id)||(hash&&beforeHashes.has(hash))||(oldHash&&beforeHashes.has(oldHash))){
    return {allow:false,reason:'already-existed'};
  }
  const baseIds=baseline.ids instanceof Set?baseline.ids:new Set(baseline.ids||[]);
  const baseHashes=baseline.hashes instanceof Set?baseline.hashes:new Set(baseline.hashes||[]);
  if(baseIds.has(id)||(hash&&baseHashes.has(hash))||(oldHash&&baseHashes.has(oldHash))){
    return {allow:false,reason:'in-baseline'};
  }
  if(alertedIds.has(id)||(hash&&alertedHashes.has(hash))||(oldHash&&alertedHashes.has(oldHash))){
    return {allow:false,reason:'already-alerted'};
  }
  const alertKey=String(tx.alertKey||'').trim();
  if(alertKey&&(baseHashes.has(alertKey)||alertedHashes.has(alertKey)||beforeHashes.has(alertKey))){
    return {allow:false,reason:'alert-key-seen'};
  }
  const mergedIds=Array.isArray(tx.mergedIds)?tx.mergedIds.map(String):[];
  if(mergedIds.some(mid=>mid&&(beforeIds.has(mid)||baseIds.has(mid)||alertedIds.has(mid)))){
    return {allow:false,reason:'merged-existing'};
  }

  // Event timestamp & freshness gate: never alert on pre-baseline or stale delayed events.
  const eventTs=Number(tx.timestamp)||Date.parse(tx.date||'')||0;
  if(eventTs>0){
    if(eventTs<Number(baseline.initializedAt)-60000){
      return {allow:false,reason:'older-than-baseline'};
    }
    if(now-eventTs>maxAgeMs){
      return {allow:false,reason:'stale-event'};
    }
  }else if(!tx.ingestedAt||now-Number(tx.ingestedAt)>maxAgeMs){
    return {allow:false,reason:'missing-fresh-timestamp'};
  }

  return {allow:true,reason:'new-live-event'};
}

/**
 * Filters pending alertStatus entries so retryPendingPaymentAlerts() can NEVER replay
 * historical, already-alerted, merged, manual, failed, reversed, or stale transactions.
 */
export function selectRetryablePendingAlerts({
  pendingStatus={},
  transactions=[],
  uid='',
  baseline=null,
  alertedIds=new Set(),
  alertedHashes=new Set(),
  now=Date.now(),
  maxAgeMs=DEFAULT_ALERT_MAX_AGE_MS
}){
  const retryable=[];
  const pruneKeys=[];
  const pendingKeys=Object.keys(pendingStatus||{});
  if(!pendingKeys.length)return {retryable,pruneKeys};

  const baseIds=baseline&&baseline.ids?(baseline.ids instanceof Set?baseline.ids:new Set(baseline.ids)):new Set();
  const baseHashes=baseline&&baseline.hashes?(baseline.hashes instanceof Set?baseline.hashes:new Set(baseline.hashes)):new Set();
  const byKey=new Map();
  for(const tx of Array.isArray(transactions)?transactions:[]){
    if(!tx)continue;
    const h=String(tx.tx_hash||'').trim();
    const id=String(tx.id||'').trim();
    const ak=String(tx.alertKey||'').trim();
    const oh=uid?legacyMinorHash(uid,tx):'';
    if(h)byKey.set(h,tx);
    if(ak)byKey.set(ak,tx);
    if(oh)byKey.set(oh,tx);
    if(id)byKey.set(id,tx);
    if(id&&uid)byKey.set([uid,'id',id].join('|'),tx);
  }

  for(const key of pendingKeys){
    if(alertedHashes.has(key)||baseHashes.has(key)){
      pruneKeys.push(key);continue;
    }
    const tx=byKey.get(key);
    if(!tx||tx.source==='manual'||!['income','expense'].includes(tx.direction)||tx.status==='failed'||tx.status==='reversed'){
      pruneKeys.push(key);continue;
    }
    const id=String(tx.id||'').trim();
    const h=String(tx.tx_hash||'').trim();
    const ak=String(tx.alertKey||'').trim();
    const oh=uid?legacyMinorHash(uid,tx):'';
    const mergedIds=Array.isArray(tx.mergedIds)?tx.mergedIds.map(String):[];
    if((id&&(alertedIds.has(id)||baseIds.has(id)))||
       (h&&(alertedHashes.has(h)||baseHashes.has(h)))||
       (ak&&(alertedHashes.has(ak)||baseHashes.has(ak)))||
       (oh&&(alertedHashes.has(oh)||baseHashes.has(oh)))||
       mergedIds.some(mid=>mid&&(alertedIds.has(mid)||baseIds.has(mid)))){
      pruneKeys.push(key);continue;
    }
    if(!baseline||!(Number(baseline.initializedAt)>0)){
      pruneKeys.push(key);continue;
    }
    const eventTs=Number(tx.timestamp)||Date.parse(tx.date||'')||0;
    if(eventTs>0){
      if(eventTs<Number(baseline.initializedAt)-60000||now-eventTs>maxAgeMs){
        pruneKeys.push(key);continue;
      }
    }else if(!tx.ingestedAt||now-Number(tx.ingestedAt)>maxAgeMs){
      pruneKeys.push(key);continue;
    }
    retryable.push({key,tx:tx.tx_hash?tx:{...tx,tx_hash:h||key}});
  }
  return {retryable,pruneKeys};
}

const GENERIC_NOTIF_PARTY=/^(?:bank sms|notification|sms|gmail|bank|unknown|payment|upi payment received|upi payment sent|money received|money sent|transaction)$/i;
const SOURCE_APP_LABELS=[
  [/nbu\.paisa|googlepay|gpay/i,'Google Pay'],
  [/phonepe/i,'PhonePe'],
  [/one97\.paytm|paytm/i,'Paytm'],
  [/bhim/i,'BHIM'],
  [/amazonpay|amazon/i,'Amazon Pay'],
  [/mobikwik/i,'MobiKwik'],
  [/freecharge/i,'Freecharge'],
  [/cred/i,'CRED']
];

function safeNotifSource(tx={}){
  const app=String(tx.sourceApp||'').trim();
  for(const [re,label] of SOURCE_APP_LABELS){
    if(re.test(app))return label;
  }
  const type=String(tx.type||'').toLowerCase();
  if(type==='upi'||tx.upiId)return 'UPI';
  if(type==='atm')return 'ATM';
  if(type==='refund')return 'Refund';
  if(type==='charge')return 'Bank charges';
  const method=String(tx.paymentMethod||'').trim();
  if(method&&!/^(?:notification|unknown)$/i.test(method))return method;
  const src=String(tx.source||'').toLowerCase();
  if(src==='sms')return 'Bank SMS';
  if(src==='gmail')return 'Bank Email';
  if(app&&!app.includes('.')&&!/^notification$/i.test(app))return app;
  return '';
}

function safeLast4(tx={}){
  const raw=String(tx.accountHint||tx.last4||tx.account||'').replace(/\D/g,'');
  return raw.length>=4?raw.slice(-4):'';
}

function safeBankName(tx={}){
  const b=String(tx.bankName||'').trim();
  if(b)return b;
  const acc=String(tx.account||'').trim();
  if(acc){
    const cleaned=acc.replace(/[•*xX\-.\s]*\d{4,}\s*$/,'').replace(/\s*[·•-]\s*$/,'').trim();
    if(cleaned&&!/^(?:account|card)$/i.test(cleaned))return cleaned;
  }
  return '';
}

function safeReference(tx={}){
  const ref=String(tx.reference||'').trim();
  // Show only clean alphanumeric transaction references (never free text or sensitive digits like card numbers).
  if(ref&&/^[A-Za-z0-9]{8,24}$/.test(ref))return ref;
  return '';
}

/**
 * Masks any full bank account or card number inside an original notification message
 * while keeping already-masked suffixes (e.g. XX6548) and meaningful wording intact.
 */
export function sanitizeNotificationMessage(raw=''){
  const text=String(raw||'').replace(/\s+/g,' ').trim();
  if(!text)return '';
  // Mask 9-19 digit account/card numbers while keeping UTR/RRN/Ref/Txn IDs (including "Ref no", "Ref No.", "Ref Number") intact.
  const re=/((?:utr|rrn|ref(?:erence)?|txn|transaction|id)(?:\s*(?:no\.?|number))?[:\s#-]+\d{9,19})\b|\b(\d{9,19})\b/gi;
  return text.replace(re,(m,refPart,numPart)=>refPart?refPart:'XX'+numPart.slice(-4)).slice(0,280);
}

/**
 * Formats a dynamic, privacy-safe payment notification payload that preserves
 * original bank notification wording, full sender/receiver name, masked XX#### suffix,
 * bank name, and payment source without ever exposing full account numbers or credentials.
 */
export function formatPaymentNotification(tx={}){
  const incoming=tx.direction==='income';
  const amountNum=Math.abs(Number(tx.amount)||0);
  const amountStr='₹'+amountNum.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const summaryLabel=incoming?'Money Received':'Money Sent';

  const rawParty=String(tx.counterparty||'').trim();
  const party=rawParty&&rawParty.length<=80&&!GENERIC_NOTIF_PARTY.test(rawParty)?rawParty:'';
  const title=party
    ?`${amountStr} ${incoming?'received from':'sent to'} ${party}`
    :`${amountStr} ${incoming?'CREDITED':'DEBITED'}`;

  const bank=safeBankName(tx);
  const last4=safeLast4(tx);
  const source=safeNotifSource(tx);
  const ref=safeReference(tx);
  const originalMsg=sanitizeNotificationMessage(tx.originalText||'');

  const lines=[];
  if(originalMsg){
    lines.push(originalMsg);
  }else if(party){
    lines.push((incoming?'Amount credited':'Amount debited')+(last4?` ${incoming?'to':'from'} XX${last4}.`:'.'));
  }else{
    lines.push(summaryLabel);
  }

  if(bank&&last4)lines.push(`Bank: ${bank} · XX${last4}`);
  else if(bank)lines.push(`Bank: ${bank}`);
  else if(last4)lines.push(`Account: XX${last4}`);

  if(source)lines.push(`Via ${source}`);
  if(ref&&!originalMsg.toLowerCase().includes(ref.toLowerCase()))lines.push(`Ref: ${ref}`);

  const largeBody=lines.join('\n');
  const body=lines[0]||'';
  return {title,body,largeBody,summaryText:bank||summaryLabel,lines};
}

// ---- Extensible, strict Gmail bank-domain verification (read-only imports; never auto-trusts unknown domains)
export const DEFAULT_BANK_MAIL_DOMAINS=Object.freeze([
  'kotak.bank.in','kotak.com','hdfcbank.com','hdfcbank.net','icicibank.com',
  'sbi.co.in','onlinesbi.sbi','axisbank.com','axisbank.co.in','pnb.co.in',
  'bankofbaroda.com','canarabank.com','unionbankofindia.bank.in','idfcfirstbank.com',
  'federalbank.co.in','indusind.com','yesbank.in','rblbank.com','aubank.in',
  'idbi.co.in','bandhanbank.com','indianbank.in','centralbankofindia.co.in',
  'bankofindia.co.in','uco.bank.in','iob.in','ippbonline.com','dbs.com',
  'hsbc.co.in','standardchartered.com'
]);

const CONSUMER_EMAIL_DOMAINS=new Set([
  'gmail.com','googlemail.com','yahoo.com','yahoo.co.in','outlook.com',
  'hotmail.com','live.com','msn.com','icloud.com','me.com','proton.me',
  'protonmail.com','rediffmail.com','aol.com','zoho.com','gmx.com','mail.com'
]);

const STRICT_DOMAIN_RE=/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

/** Validates and normalizes an explicit bank email domain; rejects wildcards, paths, IPs, and consumer email providers. */
export function normalizeBankMailDomain(input=''){
  let d=String(input||'').trim().toLowerCase();
  if(!d)return '';
  if(d.includes('·'))d=d.split('·').pop().trim();
  if(d.includes('@')){
    const parts=d.split('@');
    if(parts.length!==2||!parts[1])return '';
    d=parts[1].replace(/[>\s,;)]+$/,'').trim();
  }
  d=d.replace(/^\.+|\.+$/g,'');
  if(!STRICT_DOMAIN_RE.test(d))return '';
  if(CONSUMER_EMAIL_DOMAINS.has(d))return '';
  return d;
}

/** Strict domain/subdomain match: rejects lookalikes (evil-hdfcbank.com) and suffix spoofs (hdfcbank.com.evil.com). */
export function isVerifiedBankMailDomain(source='',allowlist=DEFAULT_BANK_MAIL_DOMAINS){
  const domain=normalizeBankMailDomain(source);
  if(!domain)return false;
  const list=allowlist instanceof Set?[...allowlist]:(Array.isArray(allowlist)?allowlist:DEFAULT_BANK_MAIL_DOMAINS);
  for(const raw of list){
    const allowed=normalizeBankMailDomain(raw);
    if(!allowed)continue;
    if(domain===allowed||domain.endsWith('.'+allowed))return true;
  }
  return false;
}

/** Creates an extensible verified bank-domain allowlist without relaxing domain verification. */
export function createBankDomainRegistry({baseDomains=DEFAULT_BANK_MAIL_DOMAINS,extraDomains=[]}={}){
  const set=new Set();
  for(const d of baseDomains){const n=normalizeBankMailDomain(d);if(n)set.add(n)}
  for(const d of extraDomains){const n=normalizeBankMailDomain(d);if(n)set.add(n)}
  return {
    list:()=>[...set].sort(),
    has:source=>isVerifiedBankMailDomain(source,set),
    register(domain){
      const n=normalizeBankMailDomain(domain);
      if(!n)return {ok:false,reason:'invalid-or-consumer-domain',domain:''};
      set.add(n);
      return {ok:true,domain:n};
    },
    remove(domain){
      const n=normalizeBankMailDomain(domain);
      if(!n||DEFAULT_BANK_MAIL_DOMAINS.includes(n))return false;
      return set.delete(n);
    }
  };
}

// ---- Safe internal preservation of unknown/ambiguous financial messages (strictly separate from ledger transactions)
const UNKNOWN_EXCLUDED_PKG=/whatsapp|telegram|instagram|facebook|fb\.orca|fb\.katana|messenger|snapchat|discord|slack|microsoft\.teams|org\.thoughtcrime\.securesms|signal|chrome|firefox|opera|brave|youtube|google\.android\.gm|outlook|yahoomail|protonmail|twitter|^(?:com\.)?x\.android(?:\.|$)|reddit|linkedin/i;
const UNKNOWN_AMOUNT_RE=/(?:rs\.?|inr|₹)\s*[\d,]+(?:\.\d{1,2})?|[\d,]+(?:\.\d{1,2})?\s*(?:rs\.?|inr|₹)/i;
const UNKNOWN_BANK_HINT_RE=/\b(?:a\/c|ac\b|acct|account|card|debit(?:ed)?|credit(?:ed)?|withdraw(?:n|al)?|atm|upi|imps|neft|rtgs|utr|rrn|ref(?:erence)?|bank|bal(?:ance)?|txn|transaction|spent|refund(?:ed)?)\b/i;
const UNKNOWN_NOISE_RE=/\b(?:otp|one.?time password|verification code|do not share)\b/i;

export function isEligibleUnknownFinancialMessage(item={}){
  if(!item||typeof item!=='object'||item.decryptError)return false;
  const pkg=String(item.packageName||item.sourceApp||'').toLowerCase();
  if(pkg&&UNKNOWN_EXCLUDED_PKG.test(pkg))return false;
  const text=[item.title||'',item.text||''].join(' ').trim();
  if(!text||UNKNOWN_NOISE_RE.test(text))return false;
  return UNKNOWN_AMOUNT_RE.test(text)&&UNKNOWN_BANK_HINT_RE.test(text);
}

/**
 * Stores privacy-sanitized ambiguous financial messages separately from transactions.
 * Never creates confirmed/pending ledger transactions or affects balances/reports.
 */
export function recordUnknownMessageSafely(existing=[],item={},{maxItems=100,now=Date.now()}={}){
  const list=Array.isArray(existing)?existing.map(x=>({...x})):[];
  if(!isEligibleUnknownFinancialMessage(item))return {stored:false,items:list};
  const preview=sanitizeNotificationMessage([item.title||'',item.text||''].filter(Boolean).join(' — '));
  if(!preview)return {stored:false,items:list};
  const ts=Number(item.eventTime||item.postTime)||now;
  const id=String(item.eventId||item.queueId||('unk:'+ts+':'+preview.slice(0,24)));
  if(list.some(x=>x&&x.id===id))return {stored:false,items:list};
  const entry={
    id,
    source:String(item.source||'notification'),
    sourceApp:String(item.sourceApp||item.packageName||''),
    reason:'unparsed-ambiguous',
    preview,
    timestamp:ts,
    capturedAt:now
  };
  const next=[entry,...list].slice(0,Math.max(1,maxItems));
  return {stored:true,entry,items:next};
}
