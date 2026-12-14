import {isDuplicate} from "./ledger.js";
const knownApps=/nbu\.paisa|googlepay|gpay|phonepe|one97\.paytm|paytm|bhim|amazonpay|mobikwik|freecharge|hdfc|sbi|icici|axis|kotak|pnb|unionbank|canarabank|bankofbaroda|bankofindia|\bboi\b|ippb|india.?post.?payments|idfc|bank-sms|messaging|android\.mms|miui\.mms/i;
const amountPatterns=[/(?:rs\.?|inr|₹)\s?([\d,]+(?:\.\d{1,2})?)/i,/([\d,]+(?:\.\d{1,2})?)\s?(?:rs\.?|inr|₹)/i];
const refPattern=/(?:\butr\b|\brrn\b|\bupi\s*ref(?:erence)?\b|\btxn\s*id\b|\btransaction\s*id\b|\bref(?:erence)?(?:\s*no)?\b)\s*[:#-]?\s*([a-z0-9]{8,})/i;
const upiPattern=/[a-z0-9._-]+@[a-z0-9.-]+/i;
const accountSuffixPattern=/(?:account|a\/c|card)(?:\s*(?:no\.?|number))?\s*(?:ending|ends?\s*with|xx+|x{1,4})\s*[-:]*\s*(\d{4,6})\b|\b(?:account|a\/c|card)\s*(?:xx+|x{1,4})\s*(\d{4,6})\b/i;
export function extractAccountSuffix(text=""){const m=String(text).match(accountSuffixPattern);return m?(m[1]||m[2]||"").slice(-4):"";}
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
function hashText(value=""){
 let a=2166136261,b=2246822519;
 for(let i=0;i<value.length;i++){const c=value.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,3266489917)}
 return (a>>>0).toString(36)+(b>>>0).toString(36);
}
const NOT_A_PAYMENT=/\botp\b|one.?time password|do not share|requested?\b|request from|collect request|will be debited|has been scheduled|reminder|payment (?:failed|declined|unsuccessful)|transaction (?:failed|declined)|failed|declined|insufficient|due (?:on|by|date)|min(?:imum)? due|pay now|offer|cashback offer|win |earn /i;\nconst PROMOTIONAL_NOTICE=/(?:get up to|up to\\s*(?:₹|rs\\.?|inr)|additional cashback|cashback.{0,55}(?:offer|with your|on your|know more)|(?:know more|learn more).{0,30}(?:cashback|reward)|t\\s*&\\s*c\\s*apply|limited.?time|claim your reward)/i;\nconst BILL_REMINDER=/(?:pay your|payment of your|reminder.{0,35})(?:\\s+(?:credit|debit))?\\s*card\\s*bill|(?:credit|debit)\\s*card\\s*bill.{0,70}(?:before|due|by\\s+\\d|pay now)|minimum amount due|statement due|bill due date/i;\nconst REFUND_SUCCESS=/(?:refund(?:ed)?\\s+(?:of\\s+)?(?:₹|rs\\.?|inr)|refund.{0,45}(?:credited|processed|successful|completed)|(?:credited|received).{0,45}refund|successfully refunded)/i;\nfunction isNonTransactionNotice(text){\n const value=String(text||\"\");\n if(PROMOTIONAL_NOTICE.test(value)||BILL_REMINDER.test(value))return true;\n // A bare “Refund ₹200” label is not proof that money reached the account.\n if(/\\brefund\\b/i.test(value)&&!REFUND_SUCCESS.test(value)&&!/\\brefunded\\b/i.test(value))return true;\n return false;\n}
const IN_PHRASE=/\b(?:credited|credit received|money received|received|sent you|paid you|deposited|refund(?:ed)?|cashback (?:of|received))\b/i;
const OUT_PHRASE=/\b(?:debited|debit|paid|you sent|sent to|withdrawn|spent|purchase|deducted|transferred to)\b/i;
function detectDirection(all){
 const text=String(all||"");
 if(NOT_A_PAYMENT.test(text)&&!/credited|debited|received|paid|sent/i.test(text))return "";
 if(/\brequested?\b|request from|collect request|payment (?:failed|declined)|transaction (?:failed|declined)|\bOTP\b/i.test(text))return "";
 // In bank alerts the first debit/credit verb describes movement in the account named
 // by the alert. Later wording ("credited to [payee]") describes the recipient.
 const debit=text.match(/\b(?:debited|debit(?:ed)?)\b/i);
 const credit=text.match(/\b(?:credited|credit(?:ed)?)\b/i);
 if(debit&&credit)return debit.index<credit.index?"out":"in";
 if(debit)return "out";
 if(credit)return "in";
 const incoming=text.search(IN_PHRASE);
 const outgoing=text.search(OUT_PHRASE);
 if(incoming>=0&&outgoing<0)return "in";
 if(outgoing>=0&&incoming<0)return "out";
 if(incoming>=0&&outgoing>=0)return incoming<outgoing?"in":"out";
 return "";
}
const titleCase=x=>String(x).toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
/** Short, human payee label. Never returns a raw sentence. */
export function cleanParty(all,incoming,upi,type){
 const t=String(all).replace(/\s+/g," ");
 const re=incoming?/(?:from|by)\s+([A-Za-z][A-Za-z0-9 .&'_-]{1,38}?)(?=\s+(?:on|via|using|upi|ref|vpa|a\/c|acct|account|to|at|-)\b|[.,(;]|$)/i:/(?:to|at)\s+([A-Za-z][A-Za-z0-9 .&'_-]{1,38}?)(?=\s+(?:on|via|using|upi|ref|vpa|a\/c|acct|account|from|-)\b|[.,(;]|$)/i;
 let m=incoming?(t.match(/(?:from)\s+([A-Za-z][A-Za-z0-9 .&'_-]{1,38}?)(?=\s+(?:on|via|using|upi|ref|vpa|a\/c|acct|account|to|at|-)\b|[.,(;]|$)/i)||t.match(/^(?:Payment\s+)?(?:from\s+)?([A-Za-z][A-Za-z .'-]{1,30}?)\s+(?:sent|paid)\s+you/i)||t.match(re)):t.match(re),name=m?m[1].trim():"";
 if(/^(?:your|you|a\/c|account|bank|upi|vpa|the)\b/i.test(name)||name.length<2)name="";
 if(!name&&upi){name=upi.split("@")[0].replace(/[._-]+/g," ").replace(/\d{6,}/g,"").trim()}
 if(name)return /[a-z]/.test(name)&&/[A-Z]/.test(name)&&name!==name.toUpperCase()?name:titleCase(name);
 return type==="atm"?"ATM withdrawal":type==="charge"?"Bank charges":type==="refund"?"Refund":type==="upi"?(incoming?"UPI payment received":"UPI payment sent"):(incoming?"Money received":"Money sent");
}
export function parsePaymentNotice(n={}) {
 const pkg=String(n.packageName||""),title=String(n.title||""),body=String(n.text||""),all=title+" "+body;
 if(/special offer|coupon|voucher|reward offer|pre-?approved|loan offer|limited time/i.test(all)||isNonTransactionNotice(all))return null;
 if(!knownApps.test(pkg+" "+title)||!/(paid|payment|debited|credited|received|sent|transferred|success|successful|₹|inr|rs\.?)/i.test(all))return null;
 let amount=null;for(const re of amountPatterns){const m=all.match(re);if(m){amount=Number(m[1].replace(/,/g,""));if(Number.isFinite(amount)&&amount>0)break;amount=null}}if(!amount)return null;
 const ref=(all.match(refPattern)||[])[1]||"",upi=(all.match(upiPattern)||[])[0]||"";
 const dir=detectDirection(all);if(!dir)return null;
 const incoming=dir==="in";
 const atm=/\batm\b|cash withdrawal|withdrawn (?:from|at)/i.test(all),charge=!incoming&&/\b(?:charges?|fees?|gst|penalty|annual fee|amc|sms alert)\b/i.test(all)&&!/paid to|sent to|vpa|upi/i.test(all);
 const type=atm?"atm":charge?"charge":/refund|cashback/i.test(all)?"refund":(upi||/\bupi\b|paisa|phonepe|paytm|bhim|amazonpay|googlepay/i.test(all+" "+pkg))?"upi":"bank";
 const raw=(body||title).replace(/(?:rs\.?|inr|₹)\s?[\d,]+(?:\.\d{1,2})?/ig,"").trim(),source=pkg.split(".").pop()||"Notification",timestamp=Number(n.postTime)||Date.now();
 const bankName=""; // Resolved dynamically against saved accounts in native.js.
 const merchant=cleanParty(all,incoming,upi,type);
 const notificationId=String(n.notificationId||"");
 const id=ref?("utr:"+ref.toLowerCase()):(notificationId?("notification:"+notificationId):["notice",pkg,amount,incoming?"in":"out",timestamp,merchant.toLowerCase(),hashText(all)].join(":"));
 const accountHint=extractAccountSuffix(all);
 return {id,accountHint,amount,amountMinor:Math.round(amount*100),type,direction:incoming?"income":"expense",counterparty:merchant||title||source,bankName,upiId:upi,reference:ref,sourceApp:String(n.sourceApp||source),source:String(n.source||"notification"),status:"detected",confidence:ref?"high":"medium",category:atm?"Cash":charge?"Bank charges":categorize(all),timestamp,note:"Detected from a payment notification"};
}
export function normalizeManual(t={}) {
 const amount=Number(t.amount);if(!Number.isFinite(amount)||amount<=0)throw new Error("Enter a valid amount");
 const timestamp=Number(t.timestamp)||Date.now();
 return {id:t.id||("manual:"+Date.now()+":"+Math.random().toString(36).slice(2)),amount,direction:t.direction==="income"?"income":"expense",counterparty:String(t.counterparty||"").trim().slice(0,90),category:String(t.category||"Other"),account:String(t.account||"").trim().slice(0,50),paymentMethod:String(t.paymentMethod||"UPI"),reference:String(t.reference||"").trim().slice(0,80),source:"manual",sourceApp:"Manual",status:"confirmed",confidence:"user-entered",timestamp,note:String(t.note||"").trim().slice(0,240)};
}
export function mergeTransactions(existing=[],incoming=[]) {
 const rows=Array.isArray(existing)?existing.map(x=>({...x})):[],rank={detected:0,pending:0,confirmed:1,failed:2,reversed:2};
 const same=(a,b)=>{
  const ar=String(a.reference||"").toLowerCase(),br=String(b.reference||"").toLowerCase();
  if(ar&&br){
   if(ar!==br)return false;
   const aa=String(a.accountHint||"").replace(/\\D/g,"").slice(-4),ba=String(b.accountHint||"").replace(/\\D/g,"").slice(-4);
   const ab=String(a.bankName||"").trim().toLowerCase(),bb=String(b.bankName||"").trim().toLowerCase();
   // A UTR can notify both sides of a self-transfer. Keep separate bank/account sides,
   // but collapse repeat alerts for the exact same saved account regardless of wording.
   if(aa&&ba&&(aa!==ba||(ab&&bb&&ab!==bb)))return false;
   return true;
  }
  if(String(a.id||"")===String(b.id||""))return true;
  const sa=String(a.source||""),sb=String(b.source||"");
  return (!sa||!sb||sa!==sb)&&isDuplicate(a,b);
 };
 for(const t of incoming){
  const i=rows.findIndex(r=>same(r,t));
  if(i<0){rows.push({...t});continue}
  const old=rows[i],oldRank=rank[old.status||"confirmed"]??1,newRank=rank[t.status||"confirmed"]??1;
  const merged={...old,...t,id:old.id||t.id};
  // Never let an older detected/pending cloud copy undo a user's confirmation.
  if(oldRank>newRank){merged.status=old.status;merged.verifiedAt=old.verifiedAt;merged.reversedAt=old.reversedAt}
  else if(oldRank===newRank&&old.verifiedAt&&!t.verifiedAt)merged.verifiedAt=old.verifiedAt;
  // Preserve useful fields when the newer channel has blanks.
  ["reference","upiId","accountHint","account","paymentMethod","sourceApp","counterparty","note"].forEach(k=>{if((merged[k]==null||merged[k]==="")&&old[k])merged[k]=old[k]});
  rows[i]=merged;
 }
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
export function summarize(rows=[]) {const p=x=>Math.round((Number(x)||0)*100);const r=rows.reduce((a,t)=>{if(t.status==="failed"||t.status==="reversed")return a;if(t.direction==="income")a.income+=p(t.amount);else a.expense+=p(t.amount);return a},{income:0,expense:0});return {income:r.income/100,expense:r.expense/100}}

export function parsePaymentText(text="",meta={}) {
 const pkg=String(meta.packageName||"").toLowerCase(),body=String(text||"");
 if(meta.source==="notification" && !knownApps.test(pkg)) return null;
 if(isNonTransactionNotice(body)|| (meta.source==="gmail" && /(special offer|coupon|voucher|reward|refer(?:ral)? bonus|cashback up to|claim your|limited time offer)/i.test(body)))return null;
 return parsePaymentNotice({packageName:meta.source==="sms"?"bank-sms":pkg,title:body,text:"",postTime:meta.postTime,notificationId:meta.notificationId,source:meta.source||"notification",sourceApp:meta.sourceApp||meta.packageName||"SMS"});
}
