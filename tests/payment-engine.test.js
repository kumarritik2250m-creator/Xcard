import test from "node:test";
import assert from "node:assert/strict";
import {parsePaymentNotice,parsePaymentText,mergeTransactions,summarize} from "../src/payment-engine.js";

test("parses an outgoing UPI payment with UTR",()=>{
 const t=parsePaymentNotice({packageName:"com.google.android.apps.nbu.paisa.user",title:"Payment successful",text:"Paid ₹1,250 to Shop UPI Ref 123456789012",postTime:1700000000000});
 assert.equal(t.amount,1250);assert.equal(t.direction,"expense");assert.equal(t.reference,"123456789012");
});
test("parses an incoming bank SMS",()=>{
 const t=parsePaymentText("INR 5,000 credited to your account from ABC UPI Ref 987654321012",{source:"sms",sourceApp:"Bank SMS"});
 assert.equal(t.amount,5000);assert.equal(t.direction,"income");assert.equal(t.source,"sms");
});
test("rejects ambiguous messages",()=>{
 assert.equal(parsePaymentNotice({packageName:"com.google.android.apps.nbu.paisa.user",title:"₹250",text:"",postTime:1000}),null);
});
test("deduplicates by reference",()=>{
 const a={id:"1",reference:"UTR12345678",timestamp:1},b={id:"2",reference:"utr12345678",timestamp:2};
 assert.equal(mergeTransactions([a],[b]).length,1);
});
test("summarizes income and expense",()=>{
 assert.deepEqual(summarize([{amount:500,direction:"income"},{amount:200,direction:"expense"},{amount:100,direction:"expense",status:"reversed"}]),{income:500,expense:200});
});

test('summarize avoids floating point drift', () => {
  const rows = [0.1, 0.2, 0.1, 0.2].map(amount => ({ amount, direction: 'expense', status: 'confirmed' }));
  assert.equal(summarize(rows).expense, 0.6);
});


test("keeps 1,000 distinct same-value notifications as separate transactions",()=>{
 const rows=Array.from({length:1000},(_,i)=>parsePaymentNotice({
  packageName:"com.phonepe.app",title:"Payment debited",text:"Paid ₹1,000 to Same Shop",
  postTime:1700000000000+i,notificationId:"event-"+i
 }));
 assert.equal(rows.filter(Boolean).length,1000);
 assert.equal(mergeTransactions([],rows).length,1000);
});

test("replayed notification event is idempotent",()=>{
 const notice={packageName:"com.phonepe.app",title:"Payment debited",text:"Paid ₹1,000 to Same Shop",postTime:1700000000000,notificationId:"stable-event"};
 const first=parsePaymentNotice(notice),replay=parsePaymentNotice(notice);
 assert.equal(first.id,replay.id);
 assert.equal(mergeTransactions([first],[replay]).length,1);
});

test("does not collapse two same-source payments with identical amount and payee",()=>{
 const a=parsePaymentNotice({packageName:"com.phonepe.app",title:"Payment debited",text:"Paid ₹1,000 to Same Shop",postTime:1700000000000,notificationId:"one"});
 const b=parsePaymentNotice({packageName:"com.phonepe.app",title:"Payment debited",text:"Paid ₹1,000 to Same Shop",postTime:1700000001000,notificationId:"two"});
 assert.equal(mergeTransactions([a],[b]).length,2);
});

test("recognizes Android MMS package IDs with a dotted package name",()=>{
 const t=parsePaymentNotice({packageName:"com.android.mms",title:"Payment debited",text:"₹250 debited from your account",postTime:1700000000000});
 assert.equal(t&&t.amount,250);
});


test("recognizes explicit debit wording used by bank alerts",()=>{
 const t=parsePaymentNotice({packageName:"com.hdfcbank.mobilebanking",title:"Account alert",text:"A debit of INR 2,000.00 was made from your account",postTime:1700000000000,notificationId:"bank-debit-1"});
 assert.equal(t&&t.amount,2000);
 assert.equal(t&&t.direction,"expense");
});

test("recognizes money-added credit wording",()=>{
 const t=parsePaymentNotice({packageName:"com.sbi.lotusintouch",title:"Account alert",text:"INR 750.00 money added to your account",postTime:1700000000000,notificationId:"bank-credit-1"});
 assert.equal(t&&t.amount,750);
 assert.equal(t&&t.direction,"income");
});

test("does not infer direction from a generic payment success alert",()=>{
 const t=parsePaymentNotice({packageName:"com.phonepe.app",title:"Payment successful",text:"₹250 transaction completed",postTime:1700000000000});
 assert.equal(t,null);
});


test("parses IPPB debit SMS with Ref number",()=>{
 const t=parsePaymentText('A/C X2928 Debit Rs.189.15 for UPI to indian railway on 12-12-26 Ref 321282290671. Avl Bal Rs.322.44. If not you? SMS FREEZE "full a/c" to 7669034700-IPPB',{source:"sms",sourceApp:"AX-IPBMSG-S"});
 assert.equal(t&&t.amount,189.15);
 assert.equal(t&&t.direction,"expense");
 assert.equal(t&&t.reference,"321282290671");
});

test("parses IPPB incoming UPI credit SMS",()=>{
 const t=parsePaymentText("You have received a payment of Rs. 1500.00 in a/c X2928 on 04/12/2026 19:39 from sushil kumar pandit thru IPPB. Info: UPI/CREDIT/443254663148.-IPPB",{source:"sms",sourceApp:"AX-IPBMSG-S"});
 assert.equal(t&&t.amount,1500);
 assert.equal(t&&t.direction,"income");
});

test("parses Kotak sent UPI SMS and UPI ref no",()=>{
 const t=parsePaymentText("Sent Rs.30.00 from XX6548 to Kalip Dwivedy on 17-Nov-26. UPI ref no. 668706218864. Not you? Tap kotk.in/report",{source:"sms",sourceApp:"JD-KOTAKD-S"});
 assert.equal(t&&t.amount,30);
 assert.equal(t&&t.direction,"expense");
 assert.equal(t&&t.reference,"668706218864");
});

test("parses IDFC credit card spend SMS",()=>{
 const t=parsePaymentText("Transaction Successful! INR 10.00 spent on your IDFC FIRST Bank Credit Card ending XX0807 at ROBIN DHABA AND KIRANA ST on 05 NOV 2026 at 09:05 PM Avbl Limit: INR 972",{source:"sms",sourceApp:"JM-IDFCFB-S"});
 assert.equal(t&&t.amount,10);
 assert.equal(t&&t.direction,"expense");
});

test("parses bank credit SMS with credited wording",()=>{
 const t=parsePaymentText("BOF - Rs.2.00 Credited to your Ac XX0482 on 13-12-26 by UPI ref No.812345678901",{source:"sms",sourceApp:"JM-BOFJND-S"});
 assert.equal(t&&t.amount,2);
 assert.equal(t&&t.direction,"income");
});

test("rejects promotional special-offer notifications even when they show an amount",()=>{
 const t=parsePaymentNotice({packageName:"com.mobikwik_new",title:"🎁 Special offer",text:"Other · +₹50.00 CONFIRM · Verify",postTime:1700000000000});
 assert.equal(t,null);
});

test("automatically confirms genuine transactions without a manual confirm step",()=>{
 const t=parsePaymentNotice({packageName:"com.phonepe.app",title:"Payment successful",text:"Sent ₹275 to Shop UPI ref 123456789012",postTime:1700000000000});
 assert.equal(t&&t.status,"confirmed");
 assert.equal(t&&t.amount,275);
});

test("keeps a real Paytm payment when an offer footer follows the payment text",()=>{
 const t=parsePaymentNotice({packageName:"net.one97.paytm",title:"₹2 sent successfully!",text:"The payee is not on Paytm yet. Refer now & earn up to ₹150 cashback.",postTime:1700000000000});
 assert.equal(t&&t.amount,2);
 assert.equal(t&&t.direction,"expense");
});
