const knownApps=/nbu\.paisa|googlepay|gpay|phonepe|one97\.paytm|paytm|bhim|amazonpay|mobikwik|freecharge|hdfc|sbi|icici|axis|kotak|pnb|unionbank|canarabank|bankofbaroda|bankofindia|\bboi\b|ippb|india.?post|idfc|indusind|federal|idbi|bandhan|yesbank|rblbank|aubank|indianbank|centralbank|ucobank|\biob\b|dbs|hsbc|standardchartered|equitas|ujjivan|kvb|karurvysya|southindianbank|karnataka|tmb|jkb|jkbank|mahabank|bankofmaharashtra|punjabandsind|\bpsb\b|airtel|slice|jupiter|fi\.money|cred|navi|super\.money|bank-sms|messaging|android\.mms|miui\.mms/i;
const GENERIC_BANK_PKG=/\.(?:bank|banking|fin|finance|upi|pay|wallet|sms|mms)\b|bank-sms|messaging|\.mms\b|\.sms\b/i;
const EXCLUDED_CHAT_APPS=/whatsapp|telegram|instagram|facebook|fb\.orca|fb\.katana|messenger|snapchat|discord|slack|microsoft\.teams|org\.thoughtcrime\.securesms|signal|chrome|firefox|opera|brave|emmx|youtube|gm\.android|google\.android\.gm|outlook|yahoomail|protonmail|twitter|^(?:com\.)?x\.android(?:\.|$)|reddit|linkedin|skype|viber|wechat|tencent\.mm|jp\.naver\.line|pinterest|tiktok|musically/i;
const DLT_HEADER_RE=/^[A-Z]{2}-[A-Z0-9]{4,8}(?:-[A-Z])?$/i;
export function isExcludedChatApp(pkg=""){const p=String(pkg||"").toLowerCase();return !!p&&EXCLUDED_CHAT_APPS.test(p)}
export function isSmsSenderHeader(sender=""){return DLT_HEADER_RE.test(String(sender||"").trim())}
const amountPatterns=[/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i,/([\d,]+(?:\.\d{1,2})?)\s*(?:rs\.?|inr|₹)/i];
const MAX_AMOUNT=999999999.99;
const refPattern=/(?:\butr\b|\brrn\b|\bupi\s*ref(?:erence)?\b|\btxn\s*id\b|\btransaction\s*id\b|\bref(?:erence)?(?:\s*no)?\b)\s*[:#-]?\s*([a-z0-9]{8,})/i;
const upiPattern=/[a-z0-9._-]+@[a-z0-9.-]+/i;
const ACCT_WORD=/(?:a\/c|\bac\b|a\.c\.?|acct|account|acc\b|card)(?=\b|[x*•\d])/ig;
const GENERIC_BANK_NAME_RE=/\b([A-Z][A-Za-z&.-]+(?:\s+[A-Z][A-Za-z&.-]+){0,3}\s+Bank(?:\s+of\s+[A-Za-z]+)?)\b/;
const BAD_GENERIC_BANK=/^(?:your|my|our|the|this|that|a|an|any|net|mobile|internet|online|digital|sms|upi|bank|card|credit|debit|savings|current|app|from|to|via|at|in|on)\s+bank\b/i;
const BANK_NAME_BEFORE_ACCT=/\b(?:bank|[a-z]+bk|[a-z]+bnk|hdfc|icici|sbi|axis|kotak|pnb|boi|bob|canara|idfc|yes|indusind|federal|idbi|bandhan|rbl|aubl|uco|iob|ippb|dbs|hsbc|scb|kvb|sib|tmb|jkb|psb)(?:\s+(?:mahindra|first|payments|small\s+finance|co-?op(?:erative)?))?(?:\s+bank)?\s*$/i;
const BANK_SUFFIX_RE=/\b([A-Za-z][A-Za-z .&-]{1,36}?\s+Bank(?:\s+of\s+[A-Za-z]+)?|kotak|hdfc|icici|sbi|axis|pnb|boi|bob|canara|idfc|indusind|federal|idbi|bandhan|rbl|ippb|dbs|hsbc|scb)\s*[-–—]\s*(\d{4})\b/i;
/** Last 4 digits of the account/card a message talks about: "A/c XX6548", "A/cXX0482", "Kotak Bank AC 6548", "bank account Bank Of India-0482", "a/c *6548", "account ending 6548", "card ending with 1234", "XXXXXXXX6548". */
export function extractAccountSuffix(text=""){
 const t=String(text);let m;
 ACCT_WORD.lastIndex=0;
 while((m=ACCT_WORD.exec(t))){
  const before=t.slice(Math.max(0,m.index-40),m.index);
  const seg=t.slice(m.index+m[0].length,m.index+m[0].length+48);
  const r=seg.match(/^[\s.:#-]*(?:no\.?|number)?[\s.:#-]*((?:ending|ends?)(?:\s*(?:with|in))?|last\s*4(?:\s*digits?)?|digits?)?[\s:.-]*([x*•.\-\s]{0,14}?)(\d{4,})\b/i);
  if(r){
   const masked=/[x*•]/i.test(r[2]||"")||!!r[1]||r[3].length>=9||BANK_NAME_BEFORE_ACCT.test(before);   // a bare "a/c 5000" is not an account
   if(masked)return r[3].slice(-4);
  }
  const bs=seg.match(BANK_SUFFIX_RE);
  if(bs)return bs[2];
 }
 const bsm=t.match(BANK_SUFFIX_RE);
 if(bsm)return bsm[2];
 const x=t.match(/(?:^|[^a-z0-9])(?:[x*•]{1,}\s?[x*•]*)(\d{4})\b/i);   // standalone mask: XX6548, ****6548
 return x?x[1]:"";
}
const BANKS=[
 ["hdfc",/hdfc|(?:^|[-_\s])hdfcbk\b/i],
 ["icici",/icici|(?:^|[-_\s])icicib\b/i],
 ["sbi",/\bsbi\b|state bank(?:\s+of\s+india)?|(?:^|[-_\s])sbi(?:inb|psg|sms|upi|crd)\b/i],
 ["axis",/\baxis\b|(?:^|[-_\s])axisbk\b/i],
 ["kotak",/kotak|(?:^|[-_\s])(?:kotakb|kotakm|kmb(?:ank|sms))\b/i],
 ["pnb",/\bpnb\b|punjab national|(?:^|[-_\s])pnbsms\b/i],
 ["boi",/(?<!state\s)bank of india|\bboi\b|(?:^|[-_\s])boiind\b/i],
 ["bob",/bank of baroda|\bbob\b|(?:^|[-_\s])bob(?:txn|sms|bnk)\b/i],
 ["canara",/canara|(?:^|[-_\s])canbnk\b/i],
 ["union",/union bank|(?:^|[-_\s])(?:uboi|unionb)\b/i],
 ["idfc",/idfc|(?:^|[-_\s])idfccb\b/i],
 ["yes",/yes bank|yesbank|(?:^|[-_\s])yesbnk\b/i],
 ["indusind",/indusind|(?:^|[-_\s])indusb\b/i],
 ["federal",/federal bank|(?:^|[-_\s])fedbnk\b/i],
 ["idbi",/idbi|(?:^|[-_\s])idbibn\b/i],
 ["bandhan",/bandhan|(?:^|[-_\s])bndnbk\b/i],
 ["rbl",/rbl\s*bank|rblbank|(?:^|[-_\s])rblbnk\b/i],
 ["au",/au\s*small\s*finance|aubank|(?:^|[-_\s])aubl\b/i],
 ["indian",/indian\s*bank|indianbank|(?:^|[-_\s])indbnk\b/i],
 ["central",/central\s*bank|centralbank|(?:^|[-_\s])centbk\b/i],
 ["uco",/uco\s*bank|ucobank|(?:^|[-_\s])ucobnk\b/i],
 ["iob",/indian\s*overseas|\biob\b|(?:^|[-_\s])iob(?:sms|bnk|chn)\b/i],
 ["ippb",/ippb|india\s*post/i],
 ["airtel",/airtel\s*payments|(?:^|[-_\s])airbnk\b/i],
 ["dbs",/\bdbs\b|dbs\.com|(?:^|[-_\s])dbsbnk\b/i],
 ["hsbc",/\bhsbc\b/i],
 ["scb",/standard\s*chartered|\bscb\b/i],
 ["equitas",/equitas/i],
 ["ujjivan",/ujjivan/i],
 ["kvb",/karur\s*vysya|\bkvb\b/i],
 ["sib",/south\s*indian\s*bank|\bsib\b/i],
 ["karnataka",/karnataka\s*bank|(?:^|[-_\s])ktkbnk\b/i],
 ["tmb",/tamilnad\s*mercantile|\btmb\b/i],
 ["jkb",/j\s*&\s*k\s*bank|jammu\s*and\s*kashmir\s*bank|\bjkbank\b|\bjkb\b/i],
 ["mahabank",/bank\s*of\s*maharashtra|mahabank|(?:^|[-_\s])mahabk\b/i],
 ["psb",/punjab\s*(?:and|&)\s*sind\s*bank|\bpsb\b/i]
];
const BANK_LABELS={
 hdfc:"HDFC Bank",icici:"ICICI Bank",sbi:"State Bank of India",axis:"Axis Bank",kotak:"Kotak Mahindra Bank",
 pnb:"Punjab National Bank",boi:"Bank of India",bob:"Bank of Baroda",canara:"Canara Bank",union:"Union Bank of India",
 idfc:"IDFC FIRST Bank",yes:"YES BANK",indusind:"IndusInd Bank",federal:"Federal Bank",idbi:"IDBI Bank",
 bandhan:"Bandhan Bank",rbl:"RBL Bank",au:"AU Small Finance Bank",indian:"Indian Bank",central:"Central Bank of India",
 uco:"UCO Bank",iob:"Indian Overseas Bank",ippb:"India Post Payments Bank",airtel:"Airtel Payments Bank",
 dbs:"DBS Bank",hsbc:"HSBC Bank",scb:"Standard Chartered Bank",equitas:"Equitas Small Finance Bank",
 ujjivan:"Ujjivan Small Finance Bank",kvb:"Karur Vysya Bank",sib:"South Indian Bank",karnataka:"Karnataka Bank",
 tmb:"Tamilnad Mercantile Bank",jkb:"J&K Bank",mahabank:"Bank of Maharashtra",psb:"Punjab & Sind Bank"
};
const DYNAMIC_BANK_LABELS=new Map();
/** Register an additional bank definition cleanly without modifying parser code. */
export function registerBank({key,label,pattern}){
 const k=String(key||"").trim().toLowerCase().replace(/[^a-z0-9-]+/g,"-").replace(/^-|-$/g,"");
 if(!k||!(pattern instanceof RegExp))return false;
 const idx=BANKS.findIndex(([id])=>id===k);
 if(idx>=0)BANKS[idx]=[k,pattern];else BANKS.push([k,pattern]);
 if(label)BANK_LABELS[k]=String(label).trim();
 return true;
}
function extractGenericBankName(text=""){
 const t=String(text||"").replace(/\s+/g," ");
 const m=t.match(GENERIC_BANK_NAME_RE);
 if(!m)return "";
 const raw=m[1].trim().replace(/^(?:from|to|via|at|in|on|your|my|our|the|of|a|an)\s+/i,"").trim();
 if(!raw||raw.length<6||BAD_GENERIC_BANK.test(raw))return "";
 return raw;
}
/** Normalised bank key from any text or DLT SMS header, with safe generic "<Name> Bank" fallback. */
export function bankKey(text=""){
 const s=String(text||"");
 let bestKey="",bestIndex=Infinity,bestLen=-1;
 for(const [key,re] of BANKS){
  const m=re.exec(s);
  if(m&&(m.index<bestIndex||(m.index===bestIndex&&m[0].length>bestLen))){
   bestKey=key;bestIndex=m.index;bestLen=m[0].length;
  }
 }
 if(bestKey)return bestKey;
 const g=extractGenericBankName(s);
 if(!g)return "";
 const k=g.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 if(k&&!BANK_LABELS[k]&&!DYNAMIC_BANK_LABELS.has(k))DYNAMIC_BANK_LABELS.set(k,g);
 return k;
}
function bankKeyLast(text=""){
 const s=String(text||"");
 let bestKey="",bestEnd=-1,bestLen=-1;
 for(const [key,re] of BANKS){
  const g=new RegExp(re.source,re.flags.includes("g")?re.flags:re.flags+"g");
  let m;
  while((m=g.exec(s))){
   const end=m.index+m[0].length;
   if(end>bestEnd||(end===bestEnd&&m[0].length>bestLen)){
    bestKey=key;bestEnd=end;bestLen=m[0].length;
   }
   if(m[0].length===0)g.lastIndex++;
  }
 }
 if(bestKey)return bestKey;
 const g=extractGenericBankName(s);
 if(!g)return "";
 const k=g.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 if(k&&!BANK_LABELS[k]&&!DYNAMIC_BANK_LABELS.has(k))DYNAMIC_BANK_LABELS.set(k,g);
 return k;
}
function extractBankKeyNearAccount(all="",accountHint=""){
 if(!accountHint||!/^\d{4}$/.test(accountHint))return "";
 const s=String(all||"");
 let from=0;
 while(from<s.length){
  const idx=s.indexOf(accountHint,from);
  if(idx<0)break;
  const start=Math.max(0,idx-72);
  let before=s.slice(start,idx);
  if(start>0){const ws=before.indexOf(" ");if(ws>0&&ws<20)before=before.slice(ws+1)}
  const kBefore=bankKeyLast(before);
  if(kBefore)return kBefore;
  const after=s.slice(idx+accountHint.length,idx+accountHint.length+28);
  const afterLink=after.match(/^\s*(?:of|with|in)\s+([^.,;|\n]{3,24})/i);
  if(afterLink){
   const kAfter=bankKey(afterLink[1]);
   if(kAfter)return kAfter;
  }
  from=idx+accountHint.length;
 }
 return "";
}
function resolveBankKey(all="",pkg="",title="",accountHint=""){
 const fromAcct=extractBankKeyNearAccount(all,accountHint);
 if(fromAcct)return fromAcct;
 const fromPkg=pkg?bankKey(pkg):"";
 if(fromPkg)return fromPkg;
 const fromTitle=title?bankKey(title):"";
 if(fromTitle)return fromTitle;
 if(accountHint&&/^\d{4}$/.test(accountHint))return "";
 return bankKey(all);
}
export function bankDisplayName(key=""){
 const k=String(key||"").toLowerCase();
 return BANK_LABELS[k]||DYNAMIC_BANK_LABELS.get(k)||"";
}
const last4=v=>String(v||"").replace(/\D/g,"").slice(-4);
const minorOf=t=>Number.isInteger(t.amountMinor)?t.amountMinor:Math.round((Number(t.amount)||0)*100);
export const ATM_MATCH_WINDOW_MS=5*60*1000;
export const channelOf=t=>t.source==="gmail"?"gmail":(t.source==="sms"||/messaging|\.mms|\.sms\b|bank-sms/i.test(String(t.sourceApp||""))||isSmsSenderHeader(t.sender||t.smsSender||""))?"sms":"app";
const LABELS=[[/nbu\.paisa|googlepay|gpay/i,"Google Pay"],[/phonepe/i,"PhonePe"],[/paytm/i,"Paytm"],[/bhim/i,"BHIM"],[/amazon/i,"Amazon Pay"],[/mobikwik/i,"MobiKwik"],[/freecharge/i,"Freecharge"]];
export function sourceLabel(t){const c=channelOf(t);if(c==="gmail")return "Gmail";if(c==="sms")return "SMS";const p=String(t.sourceApp||"");const m=LABELS.find(([re])=>re.test(p));return m?m[1]:(p&&!p.includes(".")?p:"Notification")}
/**
 * Strict saved bank/card resolver.
 * Associates a transaction ONLY when reliable account evidence exists (a valid 4-digit account/card suffix)
 * with no bank conflict and a unique saved match. Never assigns based on bank name alone, sender ID,
 * notification app name, amount, transaction type, or single-saved-account fallback.
 */
export function resolveSavedAccount(t,acc={}){
 if(!t||typeof t!=="object")return null;
 const s=last4(t.accountHint);
 if(!/^\d{4}$/.test(s))return null;
 const banks=(Array.isArray(acc.banks)?acc.banks:[]).filter(x=>x&&x.id!=null).map(x=>({type:"bank",k:"b:"+x.id,item:x,l:last4(x.last4||x.acc),b:bankKey(x.bank||x.name||"")}));
 const cards=(Array.isArray(acc.cards)?acc.cards:[]).filter(x=>x&&x.id!=null).map(x=>({type:"card",k:"c:"+x.id,item:x,l:last4(x.last4||x.num),b:bankKey(x.bank||x.brand||x.name||"")}));
 const suffixMatches=[...banks,...cards].filter(a=>a.l===s);
 if(!suffixMatches.length)return null;
 const txBank=String(t.accountBankKey||t.bankKey||bankKey(t.bankName||"")||"").trim().toLowerCase();
 const compatible=txBank?suffixMatches.filter(a=>!a.b||a.b===txBank):suffixMatches;
 if(compatible.length===1)return {type:compatible[0].type,item:compatible[0].item,key:compatible[0].k,suffix:s,bankKey:compatible[0].b||txBank};
 // Ambiguous (multiple compatible accounts sharing the same suffix) or bank conflict -> leave Unlinked.
 return null;
}
/** Which saved bank/card a transaction belongs to: strictly requires reliable suffix evidence with no bank conflict. */
export function accountKeyOf(t,acc={}){
 const resolved=resolveSavedAccount(t,acc);
 return resolved?resolved.key:"";
}
export function matchesSavedAccount(suffix,state={}) {
 const target=String(suffix||"").replace(/\D/g,"").slice(-4);
 if(!/^\d{4}$/.test(target))return false;
 const cards=Array.isArray(state.cards)?state.cards:[];
 const banks=Array.isArray(state.banks)?state.banks:[];
 const last4=value=>String(value||"").replace(/\D/g,"").slice(-4);
 return cards.some(x=>last4(x.last4||x.num)===target)||banks.some(x=>last4(x.last4||x.acc)===target);
}
const categories=[["Food",/zomato|swiggy|restaurant|cafe|food|domino|pizza/i],["Shopping",/amazon|flipkart|myntra|shopping|meesho/i],["Transport",/uber|ola|rapido|petrol|fuel|metro|railway/i],["Bills",/electricity|bill|recharge|broadband|gas|water/i],["Transfer",/upi|transfer|sent|received|credited|debited/i]];
export function categorize(text=""){return (categories.find(([,re])=>re.test(text))||["Other"])[0]}
export function transactionHash(userId,t={}){const ref=String(t.reference||"").replace(/\s+/g,"").toLowerCase();if(!ref)return "";const amount=(Number(t.amount)||0).toFixed(2);const type=t.direction==="income"?"income":"expense";const date=new Date(Number(t.timestamp)||Date.parse(t.date||"")||0);const day=Number.isFinite(date.getTime())?date.toISOString().slice(0,10):"";return [String(userId||""),amount,type,day,ref].join("|")}
function hashText(value=""){
 let a=2166136261,b=2246822519;
 for(let i=0;i<value.length;i++){const c=value.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,3266489917)}
 return (a>>>0).toString(36)+(b>>>0).toString(36);
}
const NOT_A_PAYMENT=/\botp\b|one.?time password|do not share|requested?\b|request from|collect request|will be debited|has been scheduled|reminder|payment (?:failed|declined|unsuccessful)|transaction (?:failed|declined)|failed|declined|insufficient|due (?:on|by|date)|min(?:imum)? due|pay now|offer|cashback offer|win |earn /i;
/** Context-aware summary / digest / statement / status / non-completed rejection patterns. */
const ACCOUNT_SUMMARY_MESSAGE=/(?:\b(?:monthly|daily|weekly|yearly|annual|quarterly|fortnightly|periodic|recent|yesterday'?s?|today'?s?|this\s+(?:month|week|year)'?s?)\s+(?:a\/c|ac\b|a\.c\.?|acct|account|card|bank|txn|transaction|spending|expense|credit|debit|payment|financial)?\s*(?:activity|summary|summaries|report|digest|overview|recap|history|totals?|snapshot)\b|\b(?:a\/c|ac\b|acct|account)\s+activity\b|\bactivity\s+so\s+far\b|\bsummary\s+so\s+far\b|\btransaction\s+(?:history\s+)?(?:digest|summary|report|recap)\b|\bspending\s+(?:summary|report|breakdown|digest|analysis|recap|update|tracker)\b|\bcategory\s+(?:report|summary|breakdown|spend)\b|\btotal\s+(?:amount\s+)?(?:credited|debited|credits?|debits?|inflow|outflow)\s*(?:so\s+far|this\s+(?:month|week|year)|today|yesterday|for\b|[:\-–—]|(?:is|was)\b)|\b(?:credits?|debits?)\s+so\s+far\b|\b(?:credit|debit)\s+summary\b)/i;
const STATEMENT_BILL_MESSAGE=/(?:\b(?:e-?statement|card\s+statement|account\s+statement|monthly\s+statement|billing\s+summary|bill\s+summary|statement\s+summary)\b|\bstatement\s+(?:is\s+ready|generated|has\s+been\s+generated|will\s+be\s+generated|attached|for\s+the\s+month|period)\b|\bbill\s+(?:generated|is\s+ready|for\s+the\s+month|amount\s+is)\b|\b(?:total|minimum|min\.?)\s+(?:amount\s+)?due\b|\bpayment\s+due\s+(?:date|on|by)\b|\bdue\s+(?:date|on|by)\b|\bpayment\s+reminder\b|\bpay\s+now\b)/i;
const HARD_BILL_ALERT=/(?:\b(?:billing\s+summary|bill\s+summary|statement\s+summary)\b|\b(?:total|minimum|min\.?)\s+(?:amount\s+)?due\b|\bpayment\s+due\s+(?:date|on|by)\b|\bdue\s+(?:date|on|by)\b|\bpayment\s+reminder\b|\bpay\s+now\b)/i;
const LIMIT_STATUS_MESSAGE=/(?:\b(?:credit|debit|spending|transaction|txn|daily|card|withdrawal|upi)\s+limit\b(?:\s+(?:is|was|has\s+been|alert|update|updated|revised|increased|decreased|changed|set|reached|exceeded|available|remaining|enhancement|offer|upgrade))?|\b(?:available|avl\.?)\s+(?:credit\s+)?limit\b|\bupgrade\s+(?:your\s+)?(?:[a-z]+\s+){0,3}limit\b|\beligib(?:le|ility)\s+(?:for|to)\b|\bpre-?approved\b|\b(?:account|a\/c|card)\s+(?:status|blocked|frozen|unfrozen|dormant|suspended|closed|deactivated|dispatched|delivered|renewed|expiring|expired|verified|kyc)\b|\bkyc\s+(?:pending|due|expired|required|reminder|update|verification|status|alert)\b|\b(?:upi\s+|atm\s+|card\s+)?pin\s+(?:changed|set|reset|generated|updated)\b)/i;
const HARD_STATUS_ALERT=/(?:\b(?:credit|debit|spending|transaction|txn|daily|card|withdrawal|upi)\s+limit\b.{0,24}\b(?:increased|decreased|revised|changed|set|reached|exceeded|enhancement|offer|upgrade)\b|\bupgrade\s+(?:your\s+)?(?:[a-z]+\s+){0,3}limit\b|\beligib(?:le|ility)\s+(?:for|to)\b|\bpre-?approved\b|\b(?:account|a\/c|card)\s+(?:status|blocked|frozen|unfrozen|dormant|suspended|closed|deactivated|dispatched|delivered|renewed|expiring|expired|verified|kyc)\b|\bkyc\s+(?:pending|due|expired|required|reminder|update|verification|status|alert)\b|\b(?:upi\s+|atm\s+|card\s+)?pin\s+(?:changed|set|reset|generated|updated)\b)/i;
const BALANCE_ONLY_MESSAGE=/(?:\b(?:available|avl\.?|current|closing|opening|updated|total|ledger|clear|net|your\s+a\/c|account|a\/c)\s+bal(?:ance)?\b|\bbal(?:ance)?\s*(?:is|as\s+on|of|:)\s*(?:rs\.?|inr|₹))/i;
/** Conservative import gate: status/intent/summary messages are never ledger transactions. */
const HARD_NON_TRANSACTION=/(?:\bwill\s+be\s+debited\b|\b(?:pending|failed|declined|unsuccessful|scheduled|initiated|processing|in\s+progress|being\s+processed|cancelled|canceled|rejected|timed\s+out|not\s+completed|not\s+debited|not\s+credited|not\s+processed)\b|could\s+not\s+be\s+(?:paid|completed|processed)|payment\s+not\s+completed|transaction\s+not\s+completed|\b(?:requested|request\s+from|collect\s+request|payment\s+request|money\s+request)\b|\b(?:otp|one.?time\s+password|verification\s+code|do\s+not\s+share)\b|\bmandate\s+(?:request|created|registered|paused|cancelled|canceled|revoked)\b|\bpay\s+now\b)/i;
const PROMOTIONAL_MESSAGE=/(?:special offer|limited.?time offer|limited period|coupon|voucher|scratch\s*card|reward offer|cashback offer|cashback (?:of )?up ?to|assured cashback|instant cashback|extra cashback|bonus cashback|flat (?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s*(?:cashback|off|discount|bonus|reward)|(?:flat|up ?to)\s+\d{1,3}%\s*(?:off|cashback|discount)|(?:get|earn|win|enjoy|unlock|grab|avail|save)\s+(?:(?:assured|flat|extra|instant|exciting)\s+)?(?:up ?to\s+)?(?:₹|rs\.?|inr)?\s*[\d,.]*\s*(?:cashback|rewards?|bonus|discount|off)\b|get up ?to\s*(?:₹|rs\.?|inr)\s*[\d,]+|up ?to\s*(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s*(?:cashback|off|discount|bonus|reward)|(?:transaction|payment|order|cart|reward|cashback)\s+is\s+waiting|top\s*up\s+(?:your\s+)?(?:[a-z]+\s+)?wallet.{0,60}(?:cashback|offer|reward|bonus|discount|get up ?to)|make\s+your\s+(?:(?:first|next|rent|bill|upi|card)\s+){0,2}(?:payment|recharge|transaction|booking|order)\s+and\s+(?:get|earn|win|enjoy|save|unlock|grab|avail)|pre.?approved|loan offer|refer(?:ral)? bonus|refer and earn|claim (?:now|your)|shop now|apply now|win (?:a|up to)|discount code|promo ?code|use code\b|exclusive deal|t\s*&\s*c\s*apply|terms\s+(?:&|and)\s+conditions\s+apply|applicable\s+t\s*&\s*c|offer\s+(?:valid|expires|ends)|hurry\b|don'?t\s+miss\b|you\s+could\s+save\b|you\s+saved\b)/i;
const COMPLETED_TRANSACTION_SIGNAL=/(?:\b(?:debited|credited)\b|\b(?:paid|payment)\b.{0,45}\b(?:successful|completed)\b|\bpaid\s+(?:(?:of\s+)?(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+)?to\b|\bpayment\s+(?:(?:of\s+)?(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+)?(?:done|made|sent\s+)?to\s+(?!get\b|earn\b|win\b|enjoy\b|claim\b|avail\b|unlock\b|save\b|grab\b|pay\b|add\b|top\b|make\b|view\b|check\b|know\b|apply\b|redeem\b|complete\b|finish\b|use\b|activate\b|start\b|continue\b)|\b(?:money|payment|cashback|credit)\s+received\b|\breceived\s+(?:₹|rs\.?|inr)|\b(?:sent|paid)\s+you\b|\bdeposited\b|\bcash\s+deposit\s+of\b|\bwithdrawn\s+from\b|\b(?:atm|cash)\s+withdrawal\b|\brefund(?:ed)?\b|\breversed\b|\bspent\s+(?:on|at|using)\b|\bautopay\s+debit\s+of\b|\bdebit\s+of\s+(?:₹|rs\.?|inr))/i;
/** Individual completed event check: rejects messages that merely mention an amount with vague words or balance updates. */
const INDIVIDUAL_EVENT_EVIDENCE=/(?:\b(?:credited|deposited|refunded|reversed)\s+(?:to|in|into|with|by)\b|\b(?:a\/c|ac\b|a\.c\.?|acct|account|card|wallet)\b.{0,30}\b(?:has\s+been|is|was)?\s*(?:credited|debited|refunded|reversed)\b|\b(?:debited|deducted|withdrawn)\s+(?:from|by|with|for|towards|as|a\/c|ac\b|a\.c\.?|acct|account|card)\b|\b(?:debit|credit)\s+(?:rs\.?|inr|₹)\s*[\d,]+|\b(?:debit|autopay\s+debit|cash\s+deposit|deposit|refund|interest|cashback)\s+of\s+(?:₹|rs\.?|inr)\s*[\d,]+|\bhas\s+sent\s+(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+to\s+your\b|\b(?:received|credited)\s+(?:₹|rs\.?|inr)\s*[\d,]+|\b(?:money|payment|cashback|credit)\s+received\b|\b(?:sent|paid)\s+you\b|\b(?:paid|payment)\b.{0,45}\b(?:successful|completed)\b|\bpaid\s+(?:(?:of\s+)?(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+)?to\b|\bpayment\s+(?:(?:of\s+)?(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+)?(?:done|made|sent\s+)?to\s+(?!get\b|earn\b|win\b|enjoy\b|claim\b|avail\b|unlock\b|save\b|grab\b|pay\b|add\b|top\b|make\b|view\b|check\b|know\b|apply\b|redeem\b|complete\b|finish\b|use\b|activate\b|start\b|continue\b)|\b(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+(?:sent|transferred)\s+to\b|\b(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+(?:credited|debited|paid|received|withdrawn|deposited|refunded|reversed|spent)\b|\b[\d,]+(?:\.\d{1,2})?\s*(?:rs\.?|inr|₹)\s+(?:credited|debited|paid|received|withdrawn|deposited|refunded|reversed|spent)\b|\b(?:atm|cash)\s+withdrawal\b|\bspent\s+(?:on|at|using)\b|\bpurchase\s+(?:of|at|on|for)\b|\b(?:credited|debited)\s+as\b|\b(?:credited|debited)\s+(?:₹|rs\.?|inr))/i;
/** Detects messages summarizing BOTH credit and debit totals (two distinct amount+direction summary clauses). */
const AMT_UNIT="(?:(?:rs\\.?|inr|₹)\\s*[\\d,]+(?:\\.\\d{1,2})?|[\\d,]+(?:\\.\\d{1,2})?\\s*(?:rs\\.?|inr|₹))";
const DUAL_CREDIT_THEN_DEBIT_RE=new RegExp(
 "(?:"+AMT_UNIT+"\\s+(?:was\\s+|has\\s+been\\s+|is\\s+)?(?:credited|received)|(?:total\\s+)?credit(?:ed|s)?\\s*[:\\-–—]?\\s*"+AMT_UNIT+")"
 +"[\\s\\S]{0,60}?(?:&|\\band\\b|[,;|/\\n])[\\s\\S]{0,40}?"
 +"(?:"+AMT_UNIT+"\\s+(?:was\\s+|has\\s+been\\s+|is\\s+)?(?:debited|spent|withdrawn)|(?:total\\s+)?debit(?:ed|s)?\\s*[:\\-–—]?\\s*"+AMT_UNIT+")",
 "i"
);
const DUAL_DEBIT_THEN_CREDIT_RE=new RegExp(
 "(?:"+AMT_UNIT+"\\s+(?:was\\s+|has\\s+been\\s+|is\\s+)?(?:debited|spent|withdrawn)|(?:total\\s+)?debit(?:ed|s)?\\s*[:\\-–—]?\\s*"+AMT_UNIT+")"
 +"[\\s\\S]{0,60}?(?:&|\\band\\b|[,;|/\\n])[\\s\\S]{0,40}?"
 +"(?:"+AMT_UNIT+"\\s+(?:was\\s+|has\\s+been\\s+|is\\s+)?(?:credited|received)|(?:total\\s+)?credit(?:ed|s)?\\s*[:\\-–—]?\\s*"+AMT_UNIT+")",
 "i"
);
const PRIOR_TX_NOTE_RE=/\b(?:previous|prev\.?|last|earlier)\s+(?:debit|credit|txn|transaction)\b/i;
function isDualSummaryMessage(text=""){
 const t=String(text||"");
 if(PRIOR_TX_NOTE_RE.test(t))return false;
 return DUAL_CREDIT_THEN_DEBIT_RE.test(t)||DUAL_DEBIT_THEN_CREDIT_RE.test(t);
}
function isTrailingFooterAfterEvent(text,footerRe){
 const ev=INDIVIDUAL_EVENT_EVIDENCE.exec(text);
 if(!ev)return false;
 const fm=footerRe.exec(text);
 return !!fm&&fm.index>ev.index;
}
function isBlockingStatementOrBill(text){
 if(!STATEMENT_BILL_MESSAGE.test(text))return false;
 if(HARD_BILL_ALERT.test(text))return true;
 return !isTrailingFooterAfterEvent(text,STATEMENT_BILL_MESSAGE);
}
function isBlockingLimitOrStatus(text){
 if(!LIMIT_STATUS_MESSAGE.test(text))return false;
 if(HARD_STATUS_ALERT.test(text))return true;
 return !isTrailingFooterAfterEvent(text,LIMIT_STATUS_MESSAGE);
}
export function isSummaryOrInfoMessage(all=""){
 const text=String(all||"");
 if(ACCOUNT_SUMMARY_MESSAGE.test(text))return true;
 if(isDualSummaryMessage(text))return true;
 if(isBlockingStatementOrBill(text))return true;
 if(isBlockingLimitOrStatus(text))return true;
 return false;
}
function isNonTransactionMessage(all){
 const text=String(all||"");
 if(HARD_NON_TRANSACTION.test(text))return true;
 if(isSummaryOrInfoMessage(text))return true;
 if(BALANCE_ONLY_MESSAGE.test(text)&&!INDIVIDUAL_EVENT_EVIDENCE.test(text))return true;
 if(PROMOTIONAL_MESSAGE.test(text)&&!COMPLETED_TRANSACTION_SIGNAL.test(text))return true;
 if(!INDIVIDUAL_EVENT_EVIDENCE.test(text))return true;
 return false;
}
export function classifyMessageContext(input={}){
 const text=typeof input==="string"?input:((input.title||"")+" "+(input.text||""));
 const t=String(text||"").trim();
 if(!t)return {kind:"empty",isTransaction:false,reason:"empty"};
 if(HARD_NON_TRANSACTION.test(t))return {kind:"non_completed",isTransaction:false,reason:"hard_non_transaction"};
 if(ACCOUNT_SUMMARY_MESSAGE.test(t)||isDualSummaryMessage(t))return {kind:"summary",isTransaction:false,reason:"account_summary"};
 if(isBlockingStatementOrBill(t))return {kind:"statement",isTransaction:false,reason:"statement_or_bill"};
 if(isBlockingLimitOrStatus(t))return {kind:"status_alert",isTransaction:false,reason:"limit_or_status"};
 if(BALANCE_ONLY_MESSAGE.test(t)&&!INDIVIDUAL_EVENT_EVIDENCE.test(t))return {kind:"balance",isTransaction:false,reason:"balance_only"};
 if(PROMOTIONAL_MESSAGE.test(t)&&!COMPLETED_TRANSACTION_SIGNAL.test(t))return {kind:"promotional",isTransaction:false,reason:"promotional_offer"};
 if(!INDIVIDUAL_EVENT_EVIDENCE.test(t))return {kind:"informational",isTransaction:false,reason:"missing_completed_event"};
 return {kind:"transaction",isTransaction:true,reason:"individual_completed_event"};
}
const USER_CREDIT_PHRASE=/has\s+sent\s+(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+to\s+your\s+(?:bank\s+)?account|credited\s+(?:to|in|into)\s+(?:your\s+)?(?:[a-z]+\s+){0,3}(?:a\/c|ac\b|a\.c\.?|acct|account|bank\s+account|card|[x*•]{1,}\s?\d{4})|\b(?:your\s+)(?:[a-z]+\s+){0,3}(?:a\/c|ac\b|a\.c\.?|acct|account|card)(?:\s*(?:no\.?|number))?\s*(?:[x*•.\-\s]{0,14}\d{4})?\s+(?:has\s+been\s+|is\s+)?credited\b|\b(?:received|credited)\s+(?:(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+)?(?:in|into)\s+your\b|\bdeposited\s+(?:in|into|to)\s+your\b|\b(?:money|payment|credit)\s+received\b|\b(?:sent|paid)\s+you\b|\b(?:refund(?:ed)?|reversed)\s+(?:to|in|into)\s+your\b|\bdeposit\s+of\s+(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?.*\b(?:in|into|to)\s+(?:your\s+)?(?:[a-z]+\s+){0,3}(?:a\/c|ac\b|acct|account)/i;
const USER_DEBIT_PHRASE=/\bdebited\s+(?:from\s+)?(?:your\s+)?(?:[a-z]+\s+){0,3}(?:a\/c|ac\b|a\.c\.?|acct|account|card|[x*•]{1,}\s?\d{4})|\bdebit\s+(?:of\s+)?(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+from\b|\bdebited\s+from\s+(?!\b[a-z]+'s\b)(?:your\s+)?(?:[x*•]{1,}\s?[\d]{4})|\bamount\s+debited\s+from\b|\b(?:your\s+)(?:[a-z]+\s+){0,3}(?:a\/c|ac\b|a\.c\.?|acct|account|card)(?:\s*(?:no\.?|number))?\s*(?:[x*•.\-\s]{0,14}\d{4})?\s+(?:has\s+been\s+|is\s+)?debited\b|\bwithdrawn\s+from\s+(?:your\s+)?(?:a\/c|ac\b|acct|account|atm|card)\b|\b(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+sent\s+to\b/i;
const IN_PHRASE=/has sent\s+(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d{1,2})?\s+to your bank account|credited (?:to|in|into|with)|credit received|money received|(?:you(?:'ve| have)? )?received|sent you|paid you|deposited|refund(?:ed)?|reversed|cashback (?:received|credited)/i;
const OUT_PHRASE=/debited (?:from|by|with|for)|(?:you )?paid|you sent|sent to|payment (?:of|to) .* (?:successful|completed)|withdrawn|\b(?:atm|cash)\s+withdrawal\b|spent|purchase|deducted|transferred to/i;
function detectDirection(all){
 if(NOT_A_PAYMENT.test(all)&&!/credited|debited|received|paid|sent/i.test(all))return "";
 if(/\brequested?\b|request from|collect request|payment (?:failed|declined)|transaction (?:failed|declined)|\bOTP\b/i.test(all))return "";
 // Check user-owned account side first so dual debit/credit messages pick our own side reliably.
 const uc=all.search(USER_CREDIT_PHRASE),ud=all.search(USER_DEBIT_PHRASE);
 if(uc>=0&&ud<0)return "in";
 if(ud>=0&&uc<0)return "out";
 if(uc>=0&&ud>=0)return uc<ud?"in":"out";
 const i=all.search(IN_PHRASE),o=all.search(OUT_PHRASE);
 if(i>=0&&o<0)return "in";if(o>=0&&i<0)return "out";
 if(i>=0&&o>=0)return i<o?"in":"out";
 const j=all.search(/\b(?:credited|credit(?!\s+(?:card|limit|score|line|bureau|history|report|facility)\b)|received|deposit(?:ed)?)\b/i),k=all.search(/\b(?:debited|debit(?!\s+card\b)|paid|sent|transferred)\b/i);
 if(j>=0&&k<0)return "in";if(k>=0&&j<0)return "out";if(j>=0&&k>=0)return j<k?"in":"out";
 return "";
}
const titleCase=x=>String(x).toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
/** Short, human payee label. Never returns a raw sentence. */
const ATM_ID_RE=/\batm\s*(?:id|no\.?|number|terminal)\s*[:#-]?\s*([a-z0-9]{4,16})\b/i;
const ATM_LOC_RE=/\batm(?:\s+at|\s*\/|\s*[-–—]\s*|\s+(?!withdrawal\b|withdrawn\b|cash\b|debit\b|debited\b|credit\b|txn\b|transaction\b|id\b|no\.?\b|number\b|card\b|of\b|rs\.?\b|inr\b|₹))([A-Za-z][A-Za-z0-9 .,&'/-]{2,38}?)(?=\s+(?:on|via|under|using|ref|utr|rrn|a\/c|ac|acct|account|avl|bal|balance|from|with|card|for)\b|[.,(;]|$)/i;
const ATM_GENERIC_LOC=/^(?:withdrawal|withdrawn|cash|card|txn|transaction|id|no|number|debit|debited|alert|bank|atm)$/i;
function extractAtmId(text=""){const m=String(text||"").match(ATM_ID_RE);return m?m[1].toLowerCase():""}
function extractAtmLocation(text=""){
 const t=String(text||"").replace(/\s+/g," ");
 const m=t.match(ATM_LOC_RE);
 if(!m)return "";
 const loc=m[1].trim().replace(/^[-–—/\s]+|[-–—/\s]+$/g,"");
 if(loc.length<2||ATM_GENERIC_LOC.test(loc)||BANKS.some(([,re])=>re.test(loc))||/\b(?:withdraw(?:al|n)|rs\.?|inr|₹)\b/i.test(loc)||/^(?:your|of)\s+/i.test(loc))return "";
 return /[a-z]/.test(loc)&&/[A-Z]/.test(loc)&&loc!==loc.toUpperCase()?loc:titleCase(loc);
}
export function isAtmWithdrawal(t={}){
 if(!t||t.direction!=="expense")return false;
 if(t.type==="atm")return true;
 const text=[t.originalText,t.note,t.counterparty].filter(Boolean).join(" ");
 return /\batm\b|cash\s+withdraw(?:al|n)|withdrawn\s+(?:from|at)/i.test(text);
}
export function localDateKey(ts=0){
 const d=new Date(Number(ts)||0);
 if(!Number.isFinite(d.getTime())||d.getTime()<=0)return "";
 return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}
function atmIdOf(t={}){return t.atmId?String(t.atmId).trim().toLowerCase():extractAtmId(t.originalText||t.note||"")}
function buildSourceRef(t={}){
 return {source:t.source||channelOf(t),channel:channelOf(t),id:t.id||"",sourceApp:t.sourceApp||"",reference:t.reference||"",accountHint:t.accountHint?String(t.accountHint).slice(-4):"",timestamp:Number(t.timestamp)||0};
}
function mergeSourceRefs(a={},b={}){
 const list=[...(Array.isArray(a.sourceRefs)?a.sourceRefs:[buildSourceRef(a)]),...(Array.isArray(b.sourceRefs)?b.sourceRefs:[buildSourceRef(b)])];
 const seen=new Set(),out=[];
 for(const r of list){
  if(!r||typeof r!=="object")continue;
  const key=[r.channel||r.source||"",r.id||"",r.reference||""].join("|");
  if(seen.has(key))continue;
  seen.add(key);out.push({...r});
 }
 return out;
}
export function isAtmCrossSourceMatch(a,b,{windowMs=ATM_MATCH_WINDOW_MS}={}){
 if(!a||!b||a===b)return false;
 if(!isAtmWithdrawal(a)||!isAtmWithdrawal(b))return false;
 const chA=channelOf(a),chB=channelOf(b);
 if(chA===chB||chA==="gmail"||chB==="gmail")return false;
 if(minorOf(a)<=0||minorOf(a)!==minorOf(b))return false;
 const bankA=a.bankKey||bankKey(a.bankName||a.originalText||a.sourceApp||"");
 const bankB=b.bankKey||bankKey(b.bankName||b.originalText||b.sourceApp||"");
 if(!bankA||!bankB||bankA!==bankB)return false;
 const dayA=localDateKey(a.timestamp),dayB=localDateKey(b.timestamp);
 if(!dayA||!dayB||dayA!==dayB)return false;
 if(Math.abs((Number(a.timestamp)||0)-(Number(b.timestamp)||0))>windowMs)return false;
 const refA=String(a.reference||"").trim().toLowerCase(),refB=String(b.reference||"").trim().toLowerCase();
 if(refA&&refB&&refA!==refB)return false;
 const atmA=atmIdOf(a),atmB=atmIdOf(b);
 if(atmA&&atmB&&atmA!==atmB)return false;
 return true;
}
export function cleanParty(all,incoming,upi,type){
 const t=String(all).replace(/\s+/g," ");
 const re=incoming?/(?:from|by)\s+([A-Za-z][A-Za-z0-9 .&'_-]{1,38}?)(?=\s+(?:on|via|under|using|upi|ref|vpa|a\/c|acct|account|to|at|-)\b|[.,(;]|$)/i:/(?:to|at)\s+([A-Za-z][A-Za-z0-9 .&'_-]{1,38}?)(?=\s+(?:on|via|under|using|upi|ref|vpa|a\/c|acct|account|from|-)\b|[.,(;]|$)/i;
 let m=incoming?(t.match(/(?:^|\b(?:transactions?|alert|update|notice)\s+)([A-Za-z][A-Za-z .'-]{1,35}?)\s+has\s+sent\s+(?:₹|rs\.?|inr)/i)||t.match(/(?:from)\s+([A-Za-z][A-Za-z0-9 .&'_-]{1,38}?)(?=\s+(?:on|via|under|using|upi|ref|vpa|a\/c|acct|account|to|at|-)\b|[.,(;]|$)/i)||t.match(/^(?:Payment\s+)?(?:from\s+)?([A-Za-z][A-Za-z .'-]{1,30}?)\s+(?:sent|paid)\s+you/i)||t.match(re)):t.match(re),name=m?m[1].trim():"";
 name=name.replace(/^(?:\d+\s+new\s+completed\s+transactions?\s+)/i,"").trim();
 if(/^(?:your|you|a\/c|account|bank|upi|vpa|the)\b/i.test(name)||name.length<2)name="";
 if(!name&&type==="atm")name=extractAtmLocation(t);
 if(!name&&upi){name=upi.split("@")[0].replace(/[._-]+/g," ").replace(/\d{6,}/g,"").trim()}
 if(name)return /[a-z]/.test(name)&&/[A-Z]/.test(name)&&name!==name.toUpperCase()?name:titleCase(name);
 return type==="atm"?"ATM withdrawal":type==="charge"?"Bank charges":type==="refund"?"Refund":type==="upi"?(incoming?"UPI payment received":"UPI payment sent"):(incoming?"Money received":"Money sent");
}
export function parsePaymentNotice(n={}) {
 const pkg=String(n.packageName||""),title=String(n.title||""),body=String(n.text||""),all=title+" "+body;
 const srcKind=String(n.source||"notification").toLowerCase();
 if(srcKind==="notification"&&isExcludedChatApp(pkg))return null;
 if(isNonTransactionMessage(all))return null;
 const hasPaymentSignal=/(paid|payment|debited|credited|received|sent|transferred|success|successful|withdrawn|withdrawal|deposited|refund|₹|inr|rs\.?)/i.test(all);
 if(!hasPaymentSignal)return null;
 let amount=null;for(const re of amountPatterns){const m=all.match(re);if(m){amount=Number(m[1].replace(/,/g,""));if(Number.isFinite(amount)&&amount>=0.01&&amount<=MAX_AMOUNT)break;amount=null}}if(!amount)return null;
 const ref=(all.match(refPattern)||[])[1]||"",upi=(all.match(upiPattern)||[])[0]||"";
 const accountHint=extractAccountSuffix(all);
 const accountBankKey=extractBankKeyNearAccount(all,accountHint);
 const resolvedBankKey=resolveBankKey(all,pkg,title,accountHint);
 const knownSource=knownApps.test(pkg+" "+title)||GENERIC_BANK_PKG.test(pkg)||isSmsSenderHeader(title)||srcKind==="sms"||srcKind==="gmail";
 // Unknown/abbreviated app packages are accepted ONLY with strong structured bank transaction evidence.
 if(!knownSource&&!(accountHint||ref||resolvedBankKey))return null;
 const dir=detectDirection(all);if(!dir)return null;
 const incoming=dir==="in";
 const atm=!incoming&&/\batm\b|cash withdrawal|withdrawn (?:from|at)/i.test(all),charge=!incoming&&/\b(?:charges?|fees?|gst|penalty|annual fee|amc|sms alert)\b/i.test(all)&&!/paid to|sent to|vpa|upi/i.test(all);
 const type=atm?"atm":charge?"charge":/refund|cashback/i.test(all)?"refund":(upi||/\bupi\b|paisa|phonepe|paytm|bhim|amazonpay|googlepay/i.test(all+" "+pkg))?"upi":"bank";
 const source=pkg.split(".").pop()||"Notification",timestamp=Number(n.postTime)||Date.now();
 const bankName=bankDisplayName(resolvedBankKey);
 const merchant=cleanParty(all,incoming,upi,type);
 const notificationId=String(n.notificationId||"");
 const smsHeader=isSmsSenderHeader(title)?title.trim():"";
 // Keep distinct account sides separate when a single UTR appears on both legs of an own-account transfer.
 const id=ref?("utr:"+ref.toLowerCase()+(accountHint?(":"+accountHint+":"+(incoming?"in":"out")):"")):(notificationId?("notification:"+notificationId):["notice",pkg,amount,incoming?"in":"out",timestamp,merchant.toLowerCase(),hashText(all)].join(":"));
 const atmMeta=atm?{...(extractAtmId(all)?{atmId:extractAtmId(all)}:{}),...((!isGenericParty(merchant)?{atmLocation:merchant}:(extractAtmLocation(all)?{atmLocation:extractAtmLocation(all)}:{})))}:{};
 return {id,accountHint,...(accountBankKey?{accountBankKey}:{}),bankKey:resolvedBankKey,amount,amountMinor:Math.round(amount*100),type,direction:incoming?"income":"expense",counterparty:merchant||title||source,bankName,upiId:upi,reference:ref,sourceApp:String(n.sourceApp||source),source:String(n.source||"notification"),...(smsHeader?{sender:smsHeader}:{}),status:"detected",confidence:ref?"high":"medium",category:atm?"Cash":charge?"Bank charges":categorize(all),timestamp,note:"Detected from a payment notification",...atmMeta};
}
export function normalizeManual(t={}) {
 const amount=Number(t.amount);if(!Number.isFinite(amount)||amount<=0)throw new Error("Enter a valid amount");
 const timestamp=Number(t.timestamp)||Date.now();
 return {id:t.id||("manual:"+Date.now()+":"+Math.random().toString(36).slice(2)),amount,direction:t.direction==="income"?"income":"expense",counterparty:String(t.counterparty||"").trim().slice(0,90),category:String(t.category||"Other"),account:String(t.account||"").trim().slice(0,50),paymentMethod:String(t.paymentMethod||"UPI"),reference:String(t.reference||"").trim().slice(0,80),source:"manual",sourceApp:"Manual",status:"confirmed",confidence:"user-entered",timestamp,note:String(t.note||"").trim().slice(0,240)};
}
export function mergeTransactions(existing=[],incoming=[],accounts=null,options={}) {
 const rows=Array.isArray(existing)?existing.map(x=>({...x,_existing:true})):[],rank={detected:0,pending:0,confirmed:1,failed:2,reversed:2};
 const incomingArr=Array.isArray(incoming)?incoming:[];
 const same=(a,b)=>{
  const ar=String(a.reference||"").toLowerCase(),br=String(b.reference||"").toLowerCase();
  const aa=String(a.accountHint||"").slice(-4),ba=String(b.accountHint||"").slice(-4);
  if(ar&&br){
   if(ar!==br)return false;
   // One UTR can appear in two different banks for an own-account transfer: NEVER merge both sides.
   if(aa&&ba&&aa!==ba)return false;
   if(aa&&ba&&aa===ba&&a.direction&&b.direction&&a.direction!==b.direction)return false;
   return true;
  }
  if(a.reference&&b.reference&&a.tx_hash&&b.tx_hash&&a.tx_hash===b.tx_hash)return true;
  if(String(a.id||"")===String(b.id||""))return true;
  return (a.mergedIds||[]).includes(b.id)||(b.mergedIds||[]).includes(a.id);
 };
 for(const t of incomingArr){
  const i=rows.findIndex(r=>same(r,t));
  if(i<0){rows.push({...t,_incoming:true});continue}
  const old=rows[i];
  if((old.mergedIds||[]).includes(t.id)&&old.id!==t.id){   // already fused into this payment: only fill blanks
   ["reference","upiId","accountHint","account","bankName","bankKey","counterparty","atmLocation","atmId","originalText","alertKey"].forEach(k=>{if(!old[k]&&t[k])old[k]=t[k]});
   old.sourceRefs=mergeSourceRefs(old,t);
   if(isGenericParty(old.counterparty)&&!isGenericParty(t.counterparty))old.counterparty=t.counterparty;
   if(t.nativeNotificationDone===true)old.nativeNotificationDone=true;
   if(t.nativeVoiceDone===true)old.nativeVoiceDone=true;
   continue}
  const oldRank=rank[old.status||"confirmed"]??1,newRank=rank[t.status||"confirmed"]??1;
  const merged={...old,...t,id:old.id||t.id};
  if(old._existing)merged._existing=true;
  merged._incoming=true;
  if(old.nativeNotificationDone===true||t.nativeNotificationDone===true)merged.nativeNotificationDone=true;
  if(old.nativeVoiceDone===true||t.nativeVoiceDone===true)merged.nativeVoiceDone=true;
  if(old.id!==t.id||channelOf(old)!==channelOf(t)){   // same payment seen on another channel
   merged.channels=[...new Set([...(old.channels||[channelOf(old)]),...(t.channels||[channelOf(t)])])];
   merged.sources=[...new Set([...(old.sources||[sourceLabel(old)]),...(t.sources||[sourceLabel(t)])])];
   merged.mergedIds=[...new Set([...(old.mergedIds||[]),...(t.mergedIds||[]),...(old.id!==t.id?[t.id]:[])])];
   merged.sourceRefs=mergeSourceRefs(old,t);
   if(isGenericParty(merged.counterparty)&&!isGenericParty(old.counterparty))merged.counterparty=old.counterparty;
  }
  // Never let an older detected/pending cloud copy undo a user's confirmation.
  if(oldRank>newRank){merged.status=old.status;merged.verifiedAt=old.verifiedAt;merged.reversedAt=old.reversedAt}
  else if(oldRank===newRank&&old.verifiedAt&&!t.verifiedAt)merged.verifiedAt=old.verifiedAt;
  // Preserve useful fields when the newer channel has blanks.
  ["reference","upiId","accountHint","account","bankName","bankKey","atmLocation","atmId","paymentMethod","sourceApp","counterparty","note"].forEach(k=>{if((merged[k]==null||merged[k]==="")&&old[k])merged[k]=old[k]});
  rows[i]=merged;
 }
 if(accounts)fuseChannels(rows,accounts,options);
 else if(incomingArr.length)fuseAtmChannels(rows,{...options,requireIncoming:true});
 rows.forEach(r=>{delete r._existing;delete r._incoming});
 // Link the two sides of an own-account transfer without collapsing either bank record.
 const byReference=new Map();
 for(const row of rows){
  const ref=String(row.reference||"").toLowerCase(),account=String(row.accountHint||"").slice(-4);
  if(!ref||!account)continue;
  const key=ref;
  const prior=byReference.get(key);
  if(prior&&prior.account!==account&&prior.direction!==row.direction){
   const group="internal:"+ref;
   prior.row.transferGroup=group;prior.row.isInternalTransfer=true;
   row.transferGroup=group;row.isInternalTransfer=true;
  }else if(!prior)byReference.set(key,{account,direction:row.direction,row});
 }
 return rows.sort((a,b)=>(b.timestamp||0)-(a.timestamp||0));
}
const GENERIC_PARTY=/received|successfully|credited|debited|check|upi payment|atm withdrawal|cash withdrawal|payment (?:sent|received)|^(?:unknown|bank|upi|sms|gmail|atm)$/i;
export const isGenericParty=v=>{const x=String(v||"").trim();return !x||x.length>40||GENERIC_PARTY.test(x)};
function applyFusion(p,q){
 const ids=[...(p.mergedIds||[]),...(q.mergedIds||[]),q.id].filter(x=>x&&x!==p.id);
 const pAtmLoc=p.atmLocation||(!isGenericParty(p.counterparty)&&isAtmWithdrawal(p)?p.counterparty:"");
 const qAtmLoc=q.atmLocation||(!isGenericParty(q.counterparty)&&isAtmWithdrawal(q)?q.counterparty:"");
 ["reference","upiId","accountHint","account","bankName","bankKey","atmId","paymentMethod","originalText","alertKey"].forEach(k=>{if(!p[k]&&q[k])p[k]=q[k]});
 if(pAtmLoc||qAtmLoc)p.atmLocation=pAtmLoc||qAtmLoc;
 if(q.nativeNotificationDone===true)p.nativeNotificationDone=true;
 if(q.nativeVoiceDone===true)p.nativeVoiceDone=true;
 if(isGenericParty(p.counterparty)&&!isGenericParty(q.counterparty))p.counterparty=q.counterparty;
 if(isAtmWithdrawal(p)&&p.atmLocation&&isGenericParty(p.counterparty))p.counterparty=p.atmLocation;
 p.sourceRefs=mergeSourceRefs(p,q);
 p.mergedIds=[...new Set(ids)];p.channels=[...new Set([...p.channels,...q.channels])];p.sources=[...new Set([...p.sources,...q.sources])];
 p.timestamp=Math.min(p.timestamp||Infinity,q.timestamp||Infinity);
 if(p.channels.length>1&&["detected","pending",undefined].includes(p.status)){p.status="confirmed";p.verifiedAt=p.verifiedAt||Date.now();p.autoMatched=true}
}
function fuseAtmChannels(rows,{windowMs=ATM_MATCH_WINDOW_MS,requireIncoming=false}={}){
 const cand=[];
 rows.forEach(r=>{r.channels=r.channels||[channelOf(r)];r.sources=r.sources||[sourceLabel(r)]});
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];
  if(requireIncoming&&!a._incoming&&!b._incoming)continue;
  if(a.channels.some(c=>b.channels.includes(c)))continue;
  if(!isAtmCrossSourceMatch(a,b,{windowMs}))continue;
  cand.push([Math.abs((Number(a.timestamp)||0)-(Number(b.timestamp)||0)),a,b]);
 }
 cand.sort((x,y)=>x[0]-y[0]);
 const dead=new Set();
 for(const [,a,b] of cand){
  if(dead.has(a)||dead.has(b)||a.channels.some(c=>b.channels.includes(c)))continue;
  const [p,q]=(b.reference&&!a.reference)||(!a.reference&&channelOf(b)==="app"&&channelOf(a)!=="app")?[b,a]:[a,b];
  applyFusion(p,q);
  dead.add(q);
 }
 for(let i=rows.length-1;i>=0;i--){if(dead.has(rows[i]))rows.splice(i,1)}
 return rows;
}
function fusionBankOf(r,accounts){
 const resolved=resolveSavedAccount(r,accounts);
 return String(r.accountBankKey||r.bankKey||bankKey(r.bankName||"")||(resolved&&resolved.bankKey)||"").toLowerCase();
}
function isCrossSourceFusionMatch(a,b,accounts){
 if(!a||!b||a.direction!==b.direction||minorOf(a)!==minorOf(b))return false;
 const refA=String(a.reference||"").trim().toLowerCase(),refB=String(b.reference||"").trim().toLowerCase();
 if(refA&&refB&&refA!==refB)return false;
 // Exact same resolved saved account -> fuse.
 if(a._k&&a._k===b._k)return true;
 const sA=last4(a.accountHint),sB=last4(b.accountHint);
 const bA=fusionBankOf(a,accounts),bB=fusionBankOf(b,accounts);
 if(bA&&bB&&bA!==bB)return false;
 if(/^\d{4}$/.test(sA)&&/^\d{4}$/.test(sB))return sA===sB;
 // One source has suffix/account and the other only has matching bankKey (e.g. UPI app notification + bank SMS).
 if((/^\d{4}$/.test(sA)||/^\d{4}$/.test(sB))&&bA&&bB&&bA===bB)return true;
 return false;
}
/**
 * One real payment can be reported by up to three channels (UPI app notification, bank SMS, bank e-mail).
 * Records are fused only when direction + amount match, the times are close, and accounts/banks agree
 * (or pass strict cross-source ATM withdrawal matching for SMS + Notification).
 * A channel contributes at most one record, so identical repeated payments stay separate.
 */
export function fuseChannels(rows,accounts,options={}){
 const cand=[];
 const atmWindowMs=Number(options.atmWindowMs)>0?Number(options.atmWindowMs):ATM_MATCH_WINDOW_MS;
 const hasIncomingFlag=rows.some(r=>r._incoming||r._existing);
 rows.forEach(r=>{r._k=accountKeyOf(r,accounts);r.channels=r.channels||[channelOf(r)];r.sources=r.sources||[sourceLabel(r)]});
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];
  if(hasIncomingFlag&&!a._incoming&&!b._incoming)continue;
  if(a.channels.some(c=>b.channels.includes(c)))continue;
  const d=Math.abs((Number(a.timestamp)||0)-(Number(b.timestamp)||0));
  if(isCrossSourceFusionMatch(a,b,accounts)){
   const gm=a.channels.includes("gmail")||b.channels.includes("gmail"),win=(gm?10:3)*60000;
   if(d<=win){cand.push([d,a,b]);continue}
  }
  if(isAtmCrossSourceMatch(a,b,{windowMs:atmWindowMs})){
   cand.push([d,a,b]);
  }
 }
 cand.sort((x,y)=>x[0]-y[0]);
 const dead=new Set();
 for(const [,a,b] of cand){
  if(dead.has(a)||dead.has(b)||a.channels.some(c=>b.channels.includes(c)))continue;
  const [p,q]=(b.reference&&!a.reference)||(!a.reference&&channelOf(b)==="app"&&channelOf(a)!=="app")?[b,a]:[a,b];
  applyFusion(p,q);
  dead.add(q);
 }
 for(let i=rows.length-1;i>=0;i--){if(dead.has(rows[i]))rows.splice(i,1)}
 rows.forEach(r=>delete r._k);
 return rows;
}
export function summarize(rows=[]) {const p=x=>Math.round((Number(x)||0)*100);const r=rows.reduce((a,t)=>{if(t.status==="failed"||t.status==="reversed")return a;if(t.direction==="income")a.income+=p(t.amount);else a.expense+=p(t.amount);return a},{income:0,expense:0});return {income:r.income/100,expense:r.expense/100}}

export function parsePaymentText(text="",meta={}) {
 const pkg=String(meta.packageName||"").toLowerCase(),body=String(text||"");
 if(meta.source==="notification" && isExcludedChatApp(pkg)) return null;
 if(meta.source==="gmail" && /(special offer|coupon|voucher|reward|refer(?:ral)? bonus|cashback up to|claim your|limited time offer)/i.test(body))return null;
 return parsePaymentNotice({packageName:meta.source==="sms"?"bank-sms":pkg,title:meta.title||body,text:meta.title?body:"",postTime:meta.postTime,notificationId:meta.notificationId,source:meta.source||"notification",sourceApp:meta.sourceApp||meta.packageName||"SMS"});
}
