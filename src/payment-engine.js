import {isDuplicate} from "./ledger.js";
const knownApps=/nbu\.paisa|googlepay|gpay|phonepe|one97\.paytm|paytm|bhim|amazonpay|mobikwik|freecharge|hdfc|sbi|icici|axis|kotak|pnb|unionbank|canarabank|bankofbaroda|idfc|bank-sms|messaging|android\.mms|miui\.mms/i;
const amountPatterns=[/(?:rs\.?|inr|₹)\s?([\d,]+(?:\.\d{1,2})?)/i,/([\d,]+(?:\.\d{1,2})?)\s?(?:rs\.?|inr|₹)/i];
const refPattern=/(?:utr|rrn|upi\s*ref(?:erence)?(?:\s*no\.?)?|upi\s*\/\s*credit|txn\s*id|transaction\s*id|ref(?:erence)?(?:\s*no\.?)?)\s*[:#-]?\s*([a-z0-9]{8,})/i;
const upiPattern=/[a-z0-9._-]+@[a-z0-9.-]+/i;
const categories=[["Food",/zomato|swiggy|restaurant|cafe|food|domino|pizza/i],["Shopping",/amazon|flipkart|myntra|shopping|meesho/i],["Transport",/uber|ola|rapido|petrol|fuel|metro|railway/i],["Bills",/electricity|bill|recharge|broadband|gas|water/i],["Transfer",/upi|transfer|sent|received|credited|debited/i]];
export function categorize(text=""){return (categories.find(([,re])=>re.test(text))||["Other"])[0]}
function hashText(value=""){
 let a=2166136261,b=2246822519;
 for(let i=0;i<value.length;i++){const c=value.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,3266489917)}
 return (a>>>0).toString(36)+(b>>>0).toString(36);
}
export function parsePaymentNotice(n={}) {
 const pkg=String(n.packageName||""),title=String(n.title||""),body=String(n.text||""),all=title+" "+body;
 // Promotional/reward prompts are not ledger events, even if they show a rupee amount.
 // A cashback is accepted only when the message explicitly says it was credited/received.
 const promotional=/\\b(special\\s+offer|offer|promo(?:tion|code)?|coupon|refer\\s+and\\s+earn|earn\\s+up\\s+to|verify|confirm|claim\\s+now|limited\\s+time|activate\\s+offer)\\b/i.test(all);
 const explicitTransaction=/\\b(debited|debit|credited|credit|received|sent|paid|transferred|spent|withdrawn|deposited)\\b/i.test(all);
 const offerTitle=/\\b(special\\s+offer|offer|promo(?:tion|code)?|coupon|verify|confirm|claim\\s+now)\\b/i.test(title);
 if((offerTitle||(promotional&&!explicitTransaction))||!knownApps.test(pkg+" "+title)||!/(paid|payment|debited|credited|received|sent|transferred|success|successful|₹|inr|rs\\.?)/i.test(all))return null;
 let amount=null;for(const re of amountPatterns){const m=all.match(re);if(m){amount=Number(m[1].replace(/,/g,""));if(Number.isFinite(amount)&&amount>0)break;amount=null}}if(!amount)return null;
 const ref=(all.match(refPattern)||[])[1]||"",upi=(all.match(upiPattern)||[])[0]||"",incoming=/\b(received|credited|refund(?:ed)?|cashback|deposited|deposit|money added|added to wallet)\b/i.test(all),outgoing=/\b(paid|debited|debit|sent|transferred|withdrawn|purchase|spent)\b/i.test(all);
 if(incoming===outgoing)return null;
 const merchant=(body||title).replace(/(?:rs\.?|inr|₹)\s?[\d,]+(?:\.\d{1,2})?/ig,"").trim().slice(0,90),source=pkg.split(".").pop()||"Notification",timestamp=Number(n.postTime)||Date.now();
 const notificationId=String(n.notificationId||"");
 const id=ref?("utr:"+ref.toLowerCase()):(notificationId?("notification:"+notificationId):["notice",pkg,amount,incoming?"in":"out",timestamp,merchant.toLowerCase(),hashText(all)].join(":"));
 return {id,amount,direction:incoming?"income":"expense",counterparty:merchant||title||source,upiId:upi,reference:ref,sourceApp:String(n.sourceApp||source),source:String(n.source||"notification"),status:"confirmed",confidence:ref?"high":"medium",category:categorize(all),timestamp,note:"Detected from a payment notification"};
}
export function normalizeManual(t={}) {
 const amount=Number(t.amount);if(!Number.isFinite(amount)||amount<=0)throw new Error("Enter a valid amount");
 const timestamp=Number(t.timestamp)||Date.now();
 return {id:t.id||("manual:"+Date.now()+":"+Math.random().toString(36).slice(2)),amount,direction:t.direction==="income"?"income":"expense",counterparty:String(t.counterparty||"").trim().slice(0,90),category:String(t.category||"Other"),account:String(t.account||"").trim().slice(0,50),paymentMethod:String(t.paymentMethod||"UPI"),reference:String(t.reference||"").trim().slice(0,80),source:"manual",sourceApp:"Manual",status:"confirmed",confidence:"user-entered",timestamp,note:String(t.note||"").trim().slice(0,240)};
}
export function mergeTransactions(existing=[],incoming=[]) {
 const rows=Array.isArray(existing)?existing.slice():[],keys=new Set(rows.map(x=>String(x.reference||x.id||"").toLowerCase()));
 for(const t of incoming){
  const k=String(t.reference||t.id||"").toLowerCase();
  const duplicate=keys.has(k)||rows.some(r=>{
   const ar=String(r.reference||"").toLowerCase(),br=String(t.reference||"").toLowerCase();
   if(ar&&br)return ar===br;
   // Heuristic matching is only safe across different capture channels (e.g. SMS + app notification).
   // Two distinct notifications from the same source may be two real payments of the same amount.
   const sourceA=String(r.source||""),sourceB=String(t.source||"");
   return (!sourceA||!sourceB||sourceA!==sourceB)&&isDuplicate(r,t);
  });
  if(!duplicate){rows.push(t);keys.add(k)}
 }
 return rows.sort((a,b)=>(b.timestamp||0)-(a.timestamp||0));
}
export function summarize(rows=[]) {const p=x=>Math.round((Number(x)||0)*100);const r=rows.reduce((a,t)=>{if(t.status==="failed"||t.status==="reversed")return a;if(t.direction==="income")a.income+=p(t.amount);else a.expense+=p(t.amount);return a},{income:0,expense:0});return {income:r.income/100,expense:r.expense/100}}

export function parsePaymentText(text="",meta={}) {
 const pkg=String(meta.packageName||"").toLowerCase();
 if(meta.source==="notification" && !knownApps.test(pkg)) return null;
 return parsePaymentNotice({packageName:meta.source==="sms"?"bank-sms":pkg,title:String(text||""),text:"",postTime:meta.postTime,notificationId:meta.notificationId,source:meta.source||"notification",sourceApp:meta.sourceApp||meta.packageName||"SMS"});
}
