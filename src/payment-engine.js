const knownApps=/nbu\.paisa|googlepay|gpay|phonepe|one97\.paytm|paytm|bhim|amazonpay|mobikwik|freecharge|hdfc|sbi|icici|axis|kotak|pnb|unionbank|canarabank|bankofbaroda|bankofindia|\bboi\b|ippb|india.?post|idfc|indusind|federal|idbi|bandhan|yesbank|rblbank|aubank|indianbank|centralbank|ucobank|\biob\b|airtel|slice|jupiter|fi\.money|cred|navi|super\.money|bank-sms|messaging|android\.mms|miui\.mms/i;
const amountPatterns=[/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i,/([\d,]+(?:\.\d{1,2})?)\s*(?:rs\.?|inr|₹)/i];
const MAX_AMOUNT=999999999.99;
const refPattern=/(?:\butr\b|\brrn\b|\bupi\s*ref(?:erence)?\b|\btxn\s*id\b|\btransaction\s*id\b|\bref(?:erence)?(?:\s*no)?\b)\s*[:#-]?\s*([a-z0-9]{8,})/i;
const upiPattern=/[a-z0-9._-]+@[a-z0-9.-]+/i;
const ACCT_WORD=/(?:a\/c|\bac\b|a\.c\.?|acct|account|acc\b|card)(?=\b|[x*•\d])/ig;
const BANK_NAME_BEFORE_ACCT=/\b(?:kotak|hdfc|icici|sbi|state\s+bank|axis|pnb|punjab\s+national|boi|bank\s+of\s+india|bob|bank\s+of\s+baroda|canara|union\s+bank|idfc|yes\s+bank|indusind|federal|idbi|bandhan|ippb|india\s+post|airtel\s+payments)(?:\s+(?:mahindra|first|payments))?(?:\s+bank)?\s*$/i;
const BANK_SUFFIX_RE=/\b(?:kotak|hdfc|icici|sbi|state\s+bank(?:\s+of\s+india)?|axis|pnb|punjab\s+national(?:\s+bank)?|boi|bank\s+of\s+india|bob|bank\s+of\s+baroda|canara(?:\s+bank)?|union\s+bank(?:\s+of\s+india)?|idfc(?:\s+first)?(?:\s+bank)?|yes\s+bank|indusind(?:\s+bank)?|federal(?:\s+bank)?|idbi(?:\s+bank)?|bandhan(?:\s+bank)?|ippb|india\s+post\s+payments(?:\s+bank)?|airtel\s+payments(?:\s+bank)?)(?:\s+(?:mahindra|bank))?\s*[-–—]\s*(\d{4})\b/i;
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
  if(bs)return bs[1];
 }
 const bsm=t.match(BANK_SUFFIX_RE);
 if(bsm)return bsm[1];
 const x=t.match(/(?:^|[^a-z0-9])(?:[x*•]{1,}\s?[x*•]*)(\d{4})\b/i);   // standalone mask: XX6548, ****6548
 return x?x[1]:"";
}
const BANKS=[["kotak",/kotak/i],["hdfc",/hdfc/i],["icici",/icici/i],["sbi",/\bsbi\b|state bank/i],["axis",/\baxis\b/i],["pnb",/\bpnb\b|punjab national/i],["boi",/bank of india|\bboi\b/i],["bob",/bank of baroda|\bbob\b/i],["canara",/canara/i],["union",/union bank/i],["idfc",/idfc/i],["yes",/yes bank/i],["indusind",/indusind/i],["federal",/federal bank/i],["idbi",/idbi/i],["bandhan",/bandhan/i],["ippb",/ippb|india post/i],["airtel",/airtel payments/i]];
const BANK_LABELS={kotak:"Kotak Mahindra Bank",hdfc:"HDFC Bank",icici:"ICICI Bank",sbi:"State Bank of India",axis:"Axis Bank",pnb:"Punjab National Bank",boi:"Bank of India",bob:"Bank of Baroda",canara:"Canara Bank",union:"Union Bank of India",idfc:"IDFC FIRST Bank",yes:"YES BANK",indusind:"IndusInd Bank",federal:"Federal Bank",idbi:"IDBI Bank",bandhan:"Bandhan Bank",ippb:"India Post Payments Bank",airtel:"Airtel Payments Bank"};
/** Normalised bank key from any text ("Kotak Mahindra Bank" -> "kotak"). */
export function bankKey(text=""){const m=BANKS.find(([,re])=>re.test(String(text)));return m?m[0]:""}
export function bankDisplayName(key=""){return BANK_LABELS[String(key||"").toLowerCase()]||""}
const last4=v=>String(v||"").replace(/\D/g,"").slice(-4);
const minorOf=t=>Number.isInteger(t.amountMinor)?t.amountMinor:Math.round((Number(t.amount)||0)*100);
export const channelOf=t=>t.source==="gmail"?"gmail":(t.source==="sms"||/messaging|\.mms|bank-sms/i.test(String(t.sourceApp||"")))?"sms":"app";
const LABELS=[[/nbu\.paisa|googlepay|gpay/i,"Google Pay"],[/phonepe/i,"PhonePe"],[/paytm/i,"Paytm"],[/bhim/i,"BHIM"],[/amazon/i,"Amazon Pay"],[/mobikwik/i,"MobiKwik"],[/freecharge/i,"Freecharge"]];
export function sourceLabel(t){const c=channelOf(t);if(c==="gmail")return "Gmail";if(c==="sms")return "SMS";const p=String(t.sourceApp||"");const m=LABELS.find(([re])=>re.test(p));return m?m[1]:(p&&!p.includes(".")?p:"Notification")}
/** Which saved bank/card a transaction belongs to: by the last 4 digits, else by a bank name that matches exactly one saved account. */
export function accountKeyOf(t,acc={}){
 const all=[...(acc.banks||[]).map(x=>({k:"b:"+x.id,l:last4(x.last4||x.acc),b:bankKey(x.bank)})),...(acc.cards||[]).map(x=>({k:"c:"+x.id,l:last4(x.last4||x.num),b:bankKey(x.bank)}))];
 const s=last4(t.accountHint),bk=t.bankKey||bankKey(t.bankName||"");
 if(/^\d{4}$/.test(s)){const m=all.filter(a=>a.l===s);if(m.length===1)return m[0].k;if(m.length>1&&bk){const n=m.filter(a=>a.b===bk);if(n.length===1)return n[0].k}return ""}
 if(bk){const m=all.filter(a=>a.b===bk);if(m.length===1)return m[0].k}
 return "";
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
/** Conservative import gate: status/intent messages are never ledger transactions. */
const HARD_NON_TRANSACTION=/(?:\bwill\s+be\s+debited\b|\b(?:pending|failed|declined|unsuccessful|scheduled)\b|could not be paid|payment not completed|transaction not completed|\b(?:requested|request from|collect request)\b|\b(?:otp|one.?time password|verification code)\b|\b(?:due date|minimum due|pay now|payment reminder|statement is ready)\b|mandate (?:request|created|registered))/i;
const PROMOTIONAL_MESSAGE=/(?:special offer|limited.?time offer|coupon|voucher|reward offer|cashback offer|cashback up to|pre.?approved|loan offer|refer(?:ral)? bonus|refer and earn|claim (?:now|your)|shop now|apply now|win (?:a|up to)|discount code|exclusive deal)/i;
const COMPLETED_TRANSACTION_SIGNAL=/(?:\b(?:debited|credited)\b|\b(?:paid|payment)\b.{0,45}\b(?:successful|completed|to)\b|\b(?:money|payment) received\b|\breceived (?:₹|rs\.?|inr)|\bdeposited\b|\bwithdrawn from\b|\brefund(?:ed)?\b)/i;
function isNonTransactionMessage(all){
 const text=String(all||"");
 if(HARD_NON_TRANSACTION.test(text))return true;
 if(PROMOTIONAL_MESSAGE.test(text)&&!COMPLETED_TRANSACTION_SIGNAL.test(text))return true;
 return false;
}
const USER_CREDIT_PHRASE=/has\s+sent\s+(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+to\s+your\s+(?:bank\s+)?account|credited\s+(?:to|in|into)\s+(?:your\s+)?(?:[a-z]+\s+){0,3}(?:a\/c|ac\b|a\.c\.?|acct|account|bank\s+account|card|[x*•]{1,}\s?\d{4})|\b(?:your\s+)(?:[a-z]+\s+){0,3}(?:a\/c|ac\b|a\.c\.?|acct|account|card)(?:\s*(?:no\.?|number))?\s*(?:[x*•.\-\s]{0,14}\d{4})?\s+(?:has\s+been\s+|is\s+)?credited\b|\b(?:received|credited)\s+(?:(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+)?(?:in|into)\s+your\b|\bdeposited\s+(?:in|into|to)\s+your\b|\b(?:money|payment|credit)\s+received\b|\b(?:sent|paid)\s+you\b|\brefund(?:ed)?\s+(?:to|in|into)\s+your\b|\bdeposit\s+of\s+(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?.*\b(?:in|into|to)\s+(?:your\s+)?(?:[a-z]+\s+){0,3}(?:a\/c|ac\b|acct|account)/i;
const USER_DEBIT_PHRASE=/\bdebited\s+(?:from\s+)?(?:your\s+)?(?:[a-z]+\s+){0,3}(?:a\/c|ac\b|a\.c\.?|acct|account|card|[x*•]{1,}\s?\d{4})|\bdebit\s+(?:of\s+)?(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+from\b|\bdebited\s+from\s+(?!\b[a-z]+'s\b)(?:your\s+)?(?:[x*•]{1,}\s?\d{4})|\bamount\s+debited\s+from\b|\b(?:your\s+)(?:[a-z]+\s+){0,3}(?:a\/c|ac\b|a\.c\.?|acct|account|card)(?:\s*(?:no\.?|number))?\s*(?:[x*•.\-\s]{0,14}\d{4})?\s+(?:has\s+been\s+|is\s+)?debited\b|\bwithdrawn\s+from\s+(?:your\s+)?(?:a\/c|ac\b|acct|account|atm|card)\b|\b(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+sent\s+to\b/i;
const IN_PHRASE=/has sent\s+(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d{1,2})?\s+to your bank account|credited (?:to|in|into|with)|credit received|money received|(?:you(?:'ve| have)? )?received|sent you|paid you|deposited|refund(?:ed)?|cashback (?:of|received)/i;
const OUT_PHRASE=/debited (?:from|by|with|for)|(?:you )?paid|you sent|sent to|payment (?:of|to) .* (?:successful|completed)|withdrawn|spent|purchase|deducted|transferred to/i;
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
 const j=all.search(/\b(?:credit(?:ed)?|received|deposit(?:ed)?)\b/i),k=all.search(/\b(?:debit(?:ed)?|paid|sent|transferred)\b/i);
 if(j>=0&&k<0)return "in";if(k>=0&&j<0)return "out";if(j>=0&&k>=0)return j<k?"in":"out";
 return "";
}
const titleCase=x=>String(x).toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
/** Short, human payee label. Never returns a raw sentence. */
export function cleanParty(all,incoming,upi,type){
 const t=String(all).replace(/\s+/g," ");
 const re=incoming?/(?:from|by)\s+([A-Za-z][A-Za-z0-9 .&'_-]{1,38}?)(?=\s+(?:on|via|under|using|upi|ref|vpa|a\/c|acct|account|to|at|-)\b|[.,(;]|$)/i:/(?:to|at)\s+([A-Za-z][A-Za-z0-9 .&'_-]{1,38}?)(?=\s+(?:on|via|under|using|upi|ref|vpa|a\/c|acct|account|from|-)\b|[.,(;]|$)/i;
 let m=incoming?(t.match(/(?:^|\b(?:transactions?|alert|update|notice)\s+)([A-Za-z][A-Za-z .'-]{1,35}?)\s+has\s+sent\s+(?:₹|rs\.?|inr)/i)||t.match(/(?:from)\s+([A-Za-z][A-Za-z0-9 .&'_-]{1,38}?)(?=\s+(?:on|via|under|using|upi|ref|vpa|a\/c|acct|account|to|at|-)\b|[.,(;]|$)/i)||t.match(/^(?:Payment\s+)?(?:from\s+)?([A-Za-z][A-Za-z .'-]{1,30}?)\s+(?:sent|paid)\s+you/i)||t.match(re)):t.match(re),name=m?m[1].trim():"";
 name=name.replace(/^(?:\d+\s+new\s+completed\s+transactions?\s+)/i,"").trim();
 if(/^(?:your|you|a\/c|account|bank|upi|vpa|the)\b/i.test(name)||name.length<2)name="";
 if(!name&&upi){name=upi.split("@")[0].replace(/[._-]+/g," ").replace(/\d{6,}/g,"").trim()}
 if(name)return /[a-z]/.test(name)&&/[A-Z]/.test(name)&&name!==name.toUpperCase()?name:titleCase(name);
 return type==="atm"?"ATM withdrawal":type==="charge"?"Bank charges":type==="refund"?"Refund":type==="upi"?(incoming?"UPI payment received":"UPI payment sent"):(incoming?"Money received":"Money sent");
}
export function parsePaymentNotice(n={}) {
 const pkg=String(n.packageName||""),title=String(n.title||""),body=String(n.text||""),all=title+" "+body;
 if(isNonTransactionMessage(all))return null;
 if(!knownApps.test(pkg+" "+title)||!/(paid|payment|debited|credited|received|sent|transferred|success|successful|withdrawn|deposited|refund|₹|inr|rs\.?)/i.test(all))return null;
 let amount=null;for(const re of amountPatterns){const m=all.match(re);if(m){amount=Number(m[1].replace(/,/g,""));if(Number.isFinite(amount)&&amount>=0.01&&amount<=MAX_AMOUNT)break;amount=null}}if(!amount)return null;
 const ref=(all.match(refPattern)||[])[1]||"",upi=(all.match(upiPattern)||[])[0]||"";
 const dir=detectDirection(all);if(!dir)return null;
 const incoming=dir==="in";
 const atm=!incoming&&/\batm\b|cash withdrawal|withdrawn (?:from|at)/i.test(all),charge=!incoming&&/\b(?:charges?|fees?|gst|penalty|annual fee|amc|sms alert)\b/i.test(all)&&!/paid to|sent to|vpa|upi/i.test(all);
 const type=atm?"atm":charge?"charge":/refund|cashback/i.test(all)?"refund":(upi||/\bupi\b|paisa|phonepe|paytm|bhim|amazonpay|googlepay/i.test(all+" "+pkg))?"upi":"bank";
 const source=pkg.split(".").pop()||"Notification",timestamp=Number(n.postTime)||Date.now();
 const resolvedBankKey=bankKey(pkg+" "+all);
 const bankName=bankDisplayName(resolvedBankKey);
 const merchant=cleanParty(all,incoming,upi,type);
 const notificationId=String(n.notificationId||"");
 const accountHint=extractAccountSuffix(all);
 // Keep distinct account sides separate when a single UTR appears on both legs of an own-account transfer.
 const id=ref?("utr:"+ref.toLowerCase()+(accountHint?(":"+accountHint+":"+(incoming?"in":"out")):"")):(notificationId?("notification:"+notificationId):["notice",pkg,amount,incoming?"in":"out",timestamp,merchant.toLowerCase(),hashText(all)].join(":"));
 return {id,accountHint,bankKey:resolvedBankKey,amount,amountMinor:Math.round(amount*100),type,direction:incoming?"income":"expense",counterparty:merchant||title||source,bankName,upiId:upi,reference:ref,sourceApp:String(n.sourceApp||source),source:String(n.source||"notification"),status:"detected",confidence:ref?"high":"medium",category:atm?"Cash":charge?"Bank charges":categorize(all),timestamp,note:"Detected from a payment notification"};
}
export function normalizeManual(t={}) {
 const amount=Number(t.amount);if(!Number.isFinite(amount)||amount<=0)throw new Error("Enter a valid amount");
 const timestamp=Number(t.timestamp)||Date.now();
 return {id:t.id||("manual:"+Date.now()+":"+Math.random().toString(36).slice(2)),amount,direction:t.direction==="income"?"income":"expense",counterparty:String(t.counterparty||"").trim().slice(0,90),category:String(t.category||"Other"),account:String(t.account||"").trim().slice(0,50),paymentMethod:String(t.paymentMethod||"UPI"),reference:String(t.reference||"").trim().slice(0,80),source:"manual",sourceApp:"Manual",status:"confirmed",confidence:"user-entered",timestamp,note:String(t.note||"").trim().slice(0,240)};
}
export function mergeTransactions(existing=[],incoming=[],accounts=null) {
 const rows=Array.isArray(existing)?existing.map(x=>({...x})):[],rank={detected:0,pending:0,confirmed:1,failed:2,reversed:2};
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
 for(const t of incoming){
  const i=rows.findIndex(r=>same(r,t));
  if(i<0){rows.push({...t});continue}
  const old=rows[i];
  if((old.mergedIds||[]).includes(t.id)&&old.id!==t.id){   // already fused into this payment: only fill blanks
   ["reference","upiId","accountHint","account","bankName","counterparty","originalText","alertKey"].forEach(k=>{if(!old[k]&&t[k])old[k]=t[k]});
   if(t.nativeNotificationDone===true)old.nativeNotificationDone=true;
   if(t.nativeVoiceDone===true)old.nativeVoiceDone=true;
   continue}
  const oldRank=rank[old.status||"confirmed"]??1,newRank=rank[t.status||"confirmed"]??1;
  const merged={...old,...t,id:old.id||t.id};
  if(old.nativeNotificationDone===true||t.nativeNotificationDone===true)merged.nativeNotificationDone=true;
  if(old.nativeVoiceDone===true||t.nativeVoiceDone===true)merged.nativeVoiceDone=true;
  if(old.id!==t.id||channelOf(old)!==channelOf(t)){   // same payment seen on another channel
   merged.channels=[...new Set([...(old.channels||[channelOf(old)]),...(t.channels||[channelOf(t)])])];
   merged.sources=[...new Set([...(old.sources||[sourceLabel(old)]),...(t.sources||[sourceLabel(t)])])];
   merged.mergedIds=[...new Set([...(old.mergedIds||[]),...(t.mergedIds||[]),...(old.id!==t.id?[t.id]:[])])];
   if(isGenericParty(merged.counterparty)&&!isGenericParty(old.counterparty))merged.counterparty=old.counterparty;
  }
  // Never let an older detected/pending cloud copy undo a user's confirmation.
  if(oldRank>newRank){merged.status=old.status;merged.verifiedAt=old.verifiedAt;merged.reversedAt=old.reversedAt}
  else if(oldRank===newRank&&old.verifiedAt&&!t.verifiedAt)merged.verifiedAt=old.verifiedAt;
  // Preserve useful fields when the newer channel has blanks.
  ["reference","upiId","accountHint","account","paymentMethod","sourceApp","counterparty","note"].forEach(k=>{if((merged[k]==null||merged[k]==="")&&old[k])merged[k]=old[k]});
  rows[i]=merged;
 }
 if(accounts)fuseChannels(rows,accounts);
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
const GENERIC_PARTY=/received|successfully|credited|debited|check|upi payment|payment (?:sent|received)|^(?:unknown|bank|upi|sms|gmail)$/i;
export const isGenericParty=v=>{const x=String(v||"").trim();return !x||x.length>40||GENERIC_PARTY.test(x)};
/**
 * One real payment can be reported by up to three channels (UPI app notification, bank SMS, bank e-mail).
 * Records are fused only when direction + amount match, the times are close, and BOTH resolve to the
 * same saved bank/card. A channel contributes at most one record, so identical repeated payments stay separate.
 */
export function fuseChannels(rows,accounts){
 const cand=[];
 rows.forEach(r=>{r._k=accountKeyOf(r,accounts);r.channels=r.channels||[channelOf(r)];r.sources=r.sources||[sourceLabel(r)]});
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];
  if(!a._k||a._k!==b._k||a.direction!==b.direction||minorOf(a)!==minorOf(b))continue;
  if(a.channels.some(c=>b.channels.includes(c)))continue;
  const gm=a.channels.includes("gmail")||b.channels.includes("gmail"),win=(gm?10:3)*60000,d=Math.abs((a.timestamp||0)-(b.timestamp||0));
  if(d<=win)cand.push([d,a,b]);
 }
 cand.sort((x,y)=>x[0]-y[0]);
 const dead=new Set();
 for(const [,a,b] of cand){
  if(dead.has(a)||dead.has(b)||a.channels.some(c=>b.channels.includes(c)))continue;
  const [p,q]=(b.reference&&!a.reference)||(!a.reference&&channelOf(b)==="app"&&channelOf(a)!=="app")?[b,a]:[a,b];
  const ids=[...(p.mergedIds||[]),...(q.mergedIds||[]),q.id].filter(x=>x&&x!==p.id);
  ["reference","upiId","accountHint","account","bankName","paymentMethod","originalText","alertKey"].forEach(k=>{if(!p[k]&&q[k])p[k]=q[k]});
  if(q.nativeNotificationDone===true)p.nativeNotificationDone=true;
  if(q.nativeVoiceDone===true)p.nativeVoiceDone=true;
  if(isGenericParty(p.counterparty)&&!isGenericParty(q.counterparty))p.counterparty=q.counterparty;
  p.mergedIds=[...new Set(ids)];p.channels=[...new Set([...p.channels,...q.channels])];p.sources=[...new Set([...p.sources,...q.sources])];
  p.timestamp=Math.min(p.timestamp||Infinity,q.timestamp||Infinity);
  if(p.channels.length>1&&["detected","pending",undefined].includes(p.status)){p.status="confirmed";p.verifiedAt=p.verifiedAt||Date.now();p.autoMatched=true}
  dead.add(q);
 }
 for(let i=rows.length-1;i>=0;i--){if(dead.has(rows[i]))rows.splice(i,1)}
 rows.forEach(r=>delete r._k);
 return rows;
}
export function summarize(rows=[]) {const p=x=>Math.round((Number(x)||0)*100);const r=rows.reduce((a,t)=>{if(t.status==="failed"||t.status==="reversed")return a;if(t.direction==="income")a.income+=p(t.amount);else a.expense+=p(t.amount);return a},{income:0,expense:0});return {income:r.income/100,expense:r.expense/100}}

export function parsePaymentText(text="",meta={}) {
 const pkg=String(meta.packageName||"").toLowerCase(),body=String(text||"");
 if(meta.source==="notification" && !knownApps.test(pkg)) return null;
 if(meta.source==="gmail" && /(special offer|coupon|voucher|reward|refer(?:ral)? bonus|cashback up to|claim your|limited time offer)/i.test(body))return null;
 return parsePaymentNotice({packageName:meta.source==="sms"?"bank-sms":pkg,title:body,text:"",postTime:meta.postTime,notificationId:meta.notificationId,source:meta.source||"notification",sourceApp:meta.sourceApp||meta.packageName||"SMS"});
}
