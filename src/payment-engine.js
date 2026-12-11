const knownApps=/nbu\\.paisa|googlepay|gpay|phonepe|one97\\.paytm|paytm|bhim|amazonpay|mobikwik|freecharge|hdfc|sbi|icici|axis|kotak|pnb|unionbank|canarabank|bankofbaroda|idfc|bank-sms|messaging|android\\.mms|miui\\.mms/i;
const amountPatterns=[/(?:rs\\.?|inr|₹)\\s?([\\d,]+(?:\\.\\d{1,2})?)/i,/([\\d,]+(?:\\.\\d{1,2})?)\\s?(?:rs\\.?|inr|₹)/i];
const balancePatterns=[/(?:available|avail|current|closing|ledger|account)\\s+balance\\s*(?:is|:|-)?\\s*(?:rs\\.?|inr|₹)?\\s*([\\d,]+(?:\\.\\d{1,2})?)/i,/(?:bal|balance)\\s*[:=-]\\s*(?:rs\\.?|inr|₹)?\\s*([\\d,]+(?:\\.\\d{1,2})?)/i];
const refPattern=/(?:utr|rrn|upi\\s*ref(?:erence)?|txn\\s*id|transaction\\s*id|ref(?:erence)?\\s*no)\\s*[:#-]?\\s*([a-z0-9]{8,})/i;
const upiPattern=/[a-z0-9._-]+@[a-z0-9.-]+/i;
const categories=[["Food",/zomato|swiggy|restaurant|cafe|food|domino|pizza/i],["Shopping",/amazon|flipkart|myntra|shopping|meesho/i],["Transport",/uber|ola|rapido|petrol|fuel|metro|railway/i],["Bills",/electricity|bill|recharge|broadband|gas|water/i],["Transfer",/upi|transfer|sent|received|credited|debited/i]];
const numberValue=s=>{const n=Number(String(s||"").replace(/,/g,""));return Number.isFinite(n)?n:null};
export function categorize(text=""){return (categories.find(([,re])=>re.test(text))||["Other"])[0]}
export function parsePaymentNotice(n={}) {
 const pkg=String(n.packageName||""),title=String(n.title||""),body=String(n.text||""),all=(title+" "+body).replace(/\\s+/g," ").trim();
 if(!knownApps.test(pkg+" "+title)||!/(paid|payment|debited|credited|received|sent|transferred|success|successful|failed|declined|pending|₹|inr|rs\\.?)/i.test(all))return null;
 let amount=null;for(const re of amountPatterns){const m=all.match(re);if(m){amount=numberValue(m[1]);if(amount!==null&&amount>0)break;amount=null}}if(!amount)return null;
 const failed=/\\b(failed|failure|declined|unsuccessful|reversed)\\b/i.test(all),pending=/\\b(pending|processing|initiated|in progress)\\b/i.test(all);
 const incoming=/\\b(received|credited|refund|got paid)\\b/i.test(all),outgoing=/\\b(paid|debited|sent|transferred)\\b/i.test(all)||((failed||pending)&&!incoming);
 if(incoming===outgoing)return null;
 const ref=(all.match(refPattern)||[])[1]||"",upi=(all.match(upiPattern)||[])[0]||"";
 let availableBalance=null;for(const re of balancePatterns){const m=all.match(re);if(m){availableBalance=numberValue(m[1]);if(availableBalance!==null)break}}
 const source=pkg.split(".").pop()||"Notification",timestamp=Number(n.postTime)||Date.now();
 const merchant=(body||title).replace(/(?:rs\\.?|inr|₹)\\s?[\\d,]+(?:\\.\\d{1,2})?/ig,"").replace(/(?:available|avail|current|closing|ledger|account)?\\s*balance\\s*(?:is|:|-)?\\s*(?:rs\\.?|inr|₹)?\\s*[\\d,]+(?:\\.\\d{1,2})?/ig,"").trim().slice(0,90);
 const id=ref?("utr:"+ref.toLowerCase()):["notice",pkg,amount,incoming?"in":"out",Math.floor(timestamp/30000),merchant.toLowerCase()].join(":");
 return {id,amount,direction:incoming?"income":"expense",counterparty:merchant||title||source,upiId:upi,reference:ref,sourceApp:String(n.sourceApp||source),source:String(n.source||"notification"),status:failed?"failed":pending?"pending":"detected",confidence:ref?"high":"medium",category:categorize(all),timestamp,availableBalance,balanceSource:availableBalance===null?"":String(n.sourceApp||source),note:failed?"Payment failed":pending?"Payment pending":"Detected from a payment notification"};
}
export function normalizeManual(t={}) {
 const amount=Number(t.amount);if(!Number.isFinite(amount)||amount<=0)throw new Error("Enter a valid amount");
 const timestamp=Number(t.timestamp)||Date.now();
 return {id:t.id||("manual:"+Date.now()+":"+Math.random().toString(36).slice(2)),amount,direction:t.direction==="income"?"income":"expense",counterparty:String(t.counterparty||"").trim().slice(0,90),category:String(t.category||"Other"),account:String(t.account||"").trim().slice(0,50),paymentMethod:String(t.paymentMethod||"UPI"),reference:String(t.reference||"").trim().slice(0,80),source:"manual",sourceApp:"Manual",status:"confirmed",confidence:"user-entered",timestamp,note:String(t.note||"").trim().slice(0,240)};
}
export function mergeTransactions(existing=[],incoming=[]) {
 const rows=Array.isArray(existing)?existing.slice():[],refs=new Set(rows.filter(x=>x.reference).map(x=>String(x.reference).toLowerCase()));
 const ids=new Set(rows.map(x=>String(x.id||"").toLowerCase()));
 for(const t of incoming){
  const ref=String(t.reference||"").toLowerCase(),id=String(t.id||"").toLowerCase();
  if((ref&&refs.has(ref))||(!ref&&ids.has(id)))continue;
  if(ref)refs.add(ref);if(id)ids.add(id);
  rows.push(t);
 }
 return rows.sort((a,b)=>(b.timestamp||0)-(a.timestamp||0));
}
export function summarize(rows=[]) {return rows.reduce((a,t)=>{if(["failed","reversed","pending"].includes(t.status))return a;if(t.direction==="income")a.income+=Number(t.amount)||0;else a.expense+=Number(t.amount)||0;return a},{income:0,expense:0})}
export function parsePaymentText(text="",meta={}) {
 const pkg=String(meta.packageName||"").toLowerCase();
 if(meta.source==="notification" && !knownApps.test(pkg)) return null;
 return parsePaymentNotice({packageName:meta.source==="sms"?"bank-sms":pkg,title:String(text||""),text:"",postTime:meta.postTime,source:meta.source||"notification",sourceApp:meta.sourceApp||meta.packageName||"SMS"});
}
