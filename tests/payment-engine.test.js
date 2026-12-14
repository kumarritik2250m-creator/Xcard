import test from "node:test";
import assert from "node:assert/strict";
import {parsePaymentNotice,parsePaymentText,mergeTransactions,summarize,extractAccountSuffix,matchesSavedAccount} from "../src/payment-engine.js";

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


test("parses an IPPB Gmail debit alert with a sender-domain hint",()=>{
 const tx=parsePaymentText("A/C X2928 Debit Rs.189.15 for UPI to Indian Railway Ref 3212822290671. Avl Bal Rs.322.44",{
  source:"gmail",sourceApp:"Gmail · ippbonline.com",packageName:"alerts@ippbonline.com",
  postTime:1797084000000,notificationId:"gmail:message-1"
 });
 assert.equal(tx.amount,189.15);
 assert.equal(tx.direction,"expense");
 assert.equal(tx.reference,"3212822290671");
 assert.equal(tx.source,"gmail");
});

test("does not parse a Paytm special-offer amount as a transaction",()=>{
 const tx=parsePaymentText("🎁 Special offer +₹50.00 CONFIRM Other com.mobikwik_new Verify",{
  source:"gmail",sourceApp:"Gmail · offers@paytm.com",packageName:"offers@paytm.com",
  postTime:1797084000000,notificationId:"gmail:offer-1"
 });
 assert.equal(tx,null);
});


test("cloud merge keeps a user's confirmed status over an older detected copy",()=>{
 const cloud={id:"tx-1",reference:"UTR9988776655",amount:100,direction:"income",status:"detected",source:"sms",timestamp:1000};
 const local={id:"tx-1",reference:"UTR9988776655",amount:100,direction:"income",status:"confirmed",verifiedAt:2000,source:"sms",timestamp:1000};
 const merged=mergeTransactions([cloud],[local]);
 assert.equal(merged.length,1);
 assert.equal(merged[0].status,"confirmed");
 assert.equal(merged[0].verifiedAt,2000);
});

test("cloud merge preserves a reversal over an older confirmed copy",()=>{
 const cloud={id:"tx-2",reference:"UTR1122334455",amount:50,direction:"expense",status:"confirmed",source:"sms",timestamp:1000};
 const local={id:"tx-2",reference:"UTR1122334455",amount:50,direction:"expense",status:"reversed",reversedAt:2000,source:"sms",timestamp:1000};
 assert.equal(mergeTransactions([cloud],[local])[0].status,"reversed");
});

test("rejects special-offer notification even when it contains a rupee amount",()=>{
 const tx=parsePaymentNotice({packageName:"com.mobikwik_new",title:"🎁 Special offer +₹50.00 CONFIRM",text:"Other com.mobikwik_new Verify",postTime:1700000000000});
 assert.equal(tx,null);
});

test("extracts Kotak bank account suffix from a credited transaction email",()=>{
 const text="Rs.1.00 has been successfully credited to your Kotak Bank Account ending 6548 on 11-12-26 from RETIK KUMAR under UPI Reference Number (RRN) 321185717784.";
 assert.equal(extractAccountSuffix(text),"6548");
 const tx=parsePaymentText(text,{source:"gmail",sourceApp:"Gmail · kotak.com",packageName:"kotak.com",postTime:1797084000000,notificationId:"gmail:kotak-1"});
 assert.equal(tx.amount,1);
 assert.equal(tx.direction,"income");
 assert.equal(tx.accountHint,"6548");
});
test("Gmail transaction is accepted only when suffix matches a saved bank or card",()=>{
 const state={banks:[{last4:"6548"}],cards:[{last4:"0807"}]};
 assert.equal(matchesSavedAccount("6548",state),true);
 assert.equal(matchesSavedAccount("0807",state),true);
 assert.equal(matchesSavedAccount("9999",state),false);
 assert.equal(matchesSavedAccount("",state),false);
});

test("matches saved accounts from full encrypted card and bank fields when last4 is absent",()=>{
 const state={cards:[{num:"4111111111110807"}],banks:[{acc:"1234567896548"}]};
 assert.equal(matchesSavedAccount("0807",state),true);
 assert.equal(matchesSavedAccount("6548",state),true);
 assert.equal(matchesSavedAccount("9999",state),false);
});

const P=(pkg,title,text="")=>parsePaymentNotice({packageName:pkg,title,text,postTime:1});
const GP="com.google.android.apps.nbu.paisa.user",SMS="com.google.android.apps.messaging";
test("direction, payee and type across apps and bank SMS",()=>{
  let r=P(GP,"Paid ₹1,000 to Ramesh Kumar","UPI transaction ID 321395214296");assert.deepEqual([r.direction,r.counterparty,r.amountMinor,r.reference],["expense","Ramesh Kumar",100000,"321395214296"]);
  r=P(SMS,"KOTAK","Rs.1.00 credited to A/c XX6548 on 13-Dec-26 by UPI Ref 321395214296 from RITIK KUMAR.");assert.deepEqual([r.direction,r.counterparty,r.accountHint],["income","Ritik Kumar","6548"]);
  r=P(SMS,"BOI","Rs.1.00 debited from A/c XX0482 to VPA kumar@okbank (UPI Ref No 321395214296). Avl Bal Rs 500");assert.equal(r.direction,"expense");assert.equal(r.amount,1);
  r=P(SMS,"Bank SMS","Rs.1.00 debited A/cXX0482 and credited to Babita Devi via UPI Ref No 222814537744 on 14Dec26.");assert.deepEqual([r.direction,r.amount,r.accountHint],["expense",1,"0482"]);
  r=P(SMS,"Bank SMS","Rs.1.00 credited to A/cXX1234 from Ritik Kumar via UPI Ref No 222814537744.");assert.deepEqual([r.direction,r.amount,r.accountHint],["income",1,"1234"]);
  r=P(SMS,"HDFC","Rs 2,000.00 withdrawn from ATM using card ending 1234");assert.deepEqual([r.type,r.category,r.direction],["atm","Cash","expense"]);
  r=P(SMS,"SBI","Rs 59 debited as SMS alert charges from a/c XX1111");assert.deepEqual([r.type,r.category],["charge","Bank charges"]);
  r=P(GP,"Ravi sent you ₹150");assert.deepEqual([r.direction,r.counterparty],["income","Ravi"]);
  r=P(SMS,"SBI","UPI credit received successfully Rs 100 sent by Raj");assert.equal(r.direction,"income");
});
test("OTP, requests, failed payments and offers are not transactions",()=>{
  assert.equal(P(SMS,"HDFC","Your OTP for transaction of Rs 500 is 123456. Do not share"),null);
  assert.equal(P("com.phonepe.app","Ravi requested ₹300","Pay now"),null);
  assert.equal(P(GP,"Payment failed","₹200 to Shop could not be paid"),null);
  assert.equal(P("com.phonepe.app","Special offer","Get cashback ₹50"),null);
});
test("identical payments with distinct notification ids stay separate",()=>{
  const mk=i=>parsePaymentText("Paid ₹1,000 to Shop",{packageName:GP,postTime:1700000000000,notificationId:"n:"+i,source:"notification"});
  const rows=Array.from({length:100},(_,i)=>mk(i));
  assert.equal(mergeTransactions([],rows).length,100);
  assert.equal(mergeTransactions(mergeTransactions([],rows),rows).length,100);
});


test("rejects IDFC-style promotional cashback notifications",()=>{
 const notice={packageName:"com.idfcfirstbank.optimus",title:"AutoPay on. Cashback offer",text:"Get up to ₹200/month + ₹100 additional cashback with your Credit Card. Know more. T&C Apply.",postTime:1700000000000,source:"notification"};
 assert.equal(parsePaymentNotice(notice),null);
 assert.equal(parsePaymentText(notice.title+" "+notice.text,{source:"gmail",packageName:"idfcfirstbank.com"}),null);
});

test("rejects credit-card bill payment reminders as transactions",()=>{
 const body="Pay your Credit Card bill of ₹1500 for card ending 0807 before 16-Dec-2026. Pay now";
 assert.equal(parsePaymentNotice({packageName:"com.idfcfirstbank.optimus",title:body,text:"",postTime:1700000000000}),null);
 assert.equal(parsePaymentText(body,{source:"gmail",packageName:"idfcfirstbank.com"}),null);
});

test("rejects a generic refund label without proof of credit",()=>{
 assert.equal(parsePaymentNotice({packageName:"com.idfcfirstbank.optimus",title:"Refund",text:"+₹200.00",postTime:1700000000000}),null);
});

test("accepts an actually credited refund confirmation",()=>{
 const tx=parsePaymentText("Refund of ₹200 has been credited to your account successfully",{source:"sms",sourceApp:"Bank SMS"});
 assert.ok(tx);
 assert.equal(tx.direction,"income");
 assert.equal(tx.amount,200);
});
