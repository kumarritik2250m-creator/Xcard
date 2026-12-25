import test from "node:test";
import assert from "node:assert/strict";
import {parsePaymentNotice,parsePaymentText,mergeTransactions,summarize,extractAccountSuffix,matchesSavedAccount} from "../src/payment-engine.js";

test("PhonePe incoming has-sent notification is CREDIT",()=>{
 const t=parsePaymentNotice({
  packageName:"com.phonepe.app",
  title:"2 new completed transactions",
  text:"RITIK KUMAR has sent ₹1 to your bank account Bank Of India-0482",
  postTime:1700000000000,
  notificationId:"phonepe-incoming-regression"
 });
 assert.ok(t);
 assert.equal(t.direction,"income");
 assert.equal(t.amount,1);
});

test("Kotak sent-to notification with debit text is DEBIT",()=>{
 const t=parsePaymentNotice({
  packageName:"com.kotak.bank",
  title:"₹1.00 sent to BABITA",
  text:"Amount debited from XX6548. Check out details.",
  postTime:1700000000000,
  notificationId:"kotak-outgoing-regression"
 });
 assert.ok(t);
 assert.equal(t.direction,"expense");
 assert.equal(t.amount,1);
});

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

import {mergeTransactions as mergeTx,extractAccountSuffix as suffix,fuseChannels as _f} from "../src/payment-engine.js";
test("last-4 extraction from many bank SMS formats",()=>{
 for(const [t,x] of [["Rs.1 credited to A/c XX6548 on 14-12","6548"],["Rs 1 received in a/c *6548","6548"],["Acct XXXXXXXX6548 credited","6548"],["Kotak Bank AC X6548 credited","6548"],["a/c ending 6548","6548"],["account ending with 6548","6548"],["Sent Rs.5000 to a/c 5000","" ]])assert.equal(suffix(t),x,t);
});
const ACC={banks:[{id:"b1",bank:"Kotak Mahindra Bank",last4:"6548"},{id:"b2",bank:"HDFC Bank",last4:"1111"}],cards:[]};
const T=(o)=>({amount:1,amountMinor:100,direction:"income",status:"detected",timestamp:1e12,...o});
test("PhonePe + SMS + Gmail for the same payment become one",()=>{
 const rows=mergeTx([],[T({id:"n1",source:"notification",sourceApp:"com.phonepe.app",counterparty:"UPI payment received",bankKey:"kotak"}),
  T({id:"s1",source:"sms",sourceApp:"Bank SMS",accountHint:"6548",reference:"123456789012",timestamp:1e12+20000}),
  T({id:"g1",source:"gmail",accountHint:"6548",reference:"123456789012",counterparty:"RAHUL KUMAR",timestamp:1e12+90000})],ACC);
 assert.equal(rows.length,1);const r=rows[0];
 assert.equal(r.reference,"123456789012");assert.equal(r.counterparty,"RAHUL KUMAR");assert.equal(r.status,"confirmed");assert.equal(r.channels.length,3);
 // reprocessing the same notifications changes nothing
 const again=mergeTx(rows,[T({id:"n1",source:"notification",sourceApp:"com.phonepe.app",bankKey:"kotak"}),T({id:"s1",source:"sms",accountHint:"6548",reference:"123456789012"})],ACC);
 assert.equal(again.length,1);
});
test("100 identical payments stay 100, different account is not fused",()=>{
 let rows=[];for(let i=0;i<100;i++)rows=mergeTx(rows,[T({id:"n"+i,source:"notification",sourceApp:"com.phonepe.app",bankKey:"kotak",timestamp:1e12+i*1000}),T({id:"s"+i,source:"sms",accountHint:"6548",timestamp:1e12+i*1000+500})],ACC);
 assert.equal(rows.length,100);
 const x=mergeTx([],[T({id:"a",source:"notification",sourceApp:"com.phonepe.app",bankKey:"hdfc"}),T({id:"b",source:"sms",accountHint:"6548"})],ACC);
 assert.equal(x.length,2);
 assert.equal(mergeTx([],[T({id:"a",source:"notification",sourceApp:"com.phonepe.app"}),T({id:"b",source:"sms"})],ACC).length,2);
});

test("strict gate rejects scheduled debit, pending and OTP messages",()=>{
 const mk=(title,text)=>parsePaymentNotice({packageName:"com.phonepe.app",title,text,postTime:1700000000000});
 assert.equal(mk("Debit scheduled","₹500 will be debited from your account tomorrow"),null);
 assert.equal(mk("Payment pending","Your ₹500 payment is pending confirmation"),null);
 assert.equal(mk("OTP alert","OTP for transaction of Rs 500 is 123456. Do not share"),null);
});
test("strict gate rejects loan ads and promotional amounts",()=>{
 const mk=(title,text)=>parsePaymentNotice({packageName:"com.phonepe.app",title,text,postTime:1700000000000});
 assert.equal(mk("Pre-approved loan offer","Get loan up to ₹50,000. Apply now"),null);
 assert.equal(mk("Cashback offer","Get cashback up to ₹500. Claim now"),null);
 assert.equal(mk("Special offer","Win a voucher worth ₹1,000"),null);
});
test("keeps a genuine completed payment even when a promo footer is present",()=>{
 const tx=parsePaymentNotice({packageName:"com.phonepe.app",title:"Payment successful",text:"Paid ₹1,250 to Shop UPI Ref 123456789012. Special offer: get cashback up to ₹50",postTime:1700000000000});
 assert.ok(tx);
 assert.equal(tx.amount,1250);
 assert.equal(tx.direction,"expense");
});
test("rejects MobiKwik and fintech cashback/top-up/rent-payment promotional offers",()=>{
 const mk=(pkg,title,text)=>parsePaymentNotice({packageName:pkg,title,text,postTime:1700000000000});
 // Exact screenshot cases
 assert.equal(mk("com.mobikwik_new","Add Money","Your Add Money transaction is waiting! Top up your MobiKwik Wallet via Credit Card and get up to ₹100 cashback."),null);
 assert.equal(mk("com.mobikwik_new","Rent Payment","Make your rent payment and enjoy assured cashback of up to ₹50. Apply now"),null);
 assert.equal(mk("com.mobikwik_new","Rent Payment","Make your rent payment and enjoy assured cashback of up to ₹50. Applicable T&C."),null);
 // Related promotional variations
 assert.equal(mk("com.mobikwik_new","Offer","Top up your wallet and enjoy flat ₹75 cashback. T&C apply"),null);
 assert.equal(mk("com.phonepe.app","Reward","Get flat ₹200 off on electricity bill payment"),null);
 assert.equal(mk("net.one97.paytm","Bill Reminder","Pay your credit card bill of ₹5,000 today"),null);
 assert.equal(mk("com.hdfcbank.app","Card Update","Upgrade your HDFC Credit Card limit to ₹1,00,000"),null);
 assert.equal(mk("com.mobikwik_new","Cashback","Enjoy cashback of ₹50 on your next recharge!"),null);
 assert.equal(mk("com.mobikwik_new","Offer","Get up to 50% cashback on food orders. Hurry!"),null);
 assert.equal(mk("com.mobikwik_new","Offer","Use code SAVE100 for flat ₹100 cashback"),null);
 assert.equal(mk("com.phonepe.app","Cashback","Complete payment to get ₹50 cashback"),null);
});
test("still detects genuine deposits, credited cashback, and credit card spends",()=>{
 const paytmDeposit=parsePaymentNotice({
  packageName:"net.one97.paytm",
  title:"₹100.00 received from Sohan",
  text:"Deposited in your India Post Payments Bank - 2928 on 25 December 2026.",
  postTime:1700000000000
 });
 assert.ok(paytmDeposit);
 assert.equal(paytmDeposit.amount,100);
 assert.equal(paytmDeposit.direction,"income");
 assert.equal(paytmDeposit.bankKey,"ippb");
 assert.equal(paytmDeposit.accountHint,"2928");

 const realCashback=parsePaymentNotice({
  packageName:"com.mobikwik_new",
  title:"Cashback Credited",
  text:"Cashback of ₹50 credited to your MobiKwik wallet. Ref 412345678901",
  postTime:1700000000000
 });
 assert.ok(realCashback);
 assert.equal(realCashback.amount,50);
 assert.equal(realCashback.direction,"income");

 const realCashbackReceived=parsePaymentNotice({
  packageName:"net.one97.paytm",
  title:"Cashback received",
  text:"Cashback received: ₹25 added to your Paytm wallet.",
  postTime:1700000000000
 });
 assert.ok(realCashbackReceived);
 assert.equal(realCashbackReceived.amount,25);
 assert.equal(realCashbackReceived.direction,"income");

 const cardSpend=parsePaymentNotice({
  packageName:"com.hdfcbank.app",
  title:"Card Alert",
  text:"Rs. 500.00 has been debited from your HDFC Bank Credit Card XX1234 at Swiggy",
  postTime:1700000000000
 });
 assert.ok(cardSpend);
 assert.equal(cardSpend.amount,500);
 assert.equal(cardSpend.direction,"expense");
});

test("BOI outgoing transfer and Kotak incoming transfer stay separate and linked",()=>{
 const boi=parsePaymentNotice({
  packageName:"com.boi.mobile",
  title:"Bank alert",
  text:"Rs.3.00 debited A/cXX0482 and credited to RITIK KUMAR via UPI Ref 535512345678",
  postTime:1700000001000,
  notificationId:"boi-out-1"
 });
 const kotak=parsePaymentNotice({
  packageName:"com.kotak.bank",
  title:"Kotak Bank",
  text:"Received Rs.3.00 in your Kotak Bank AC 6548 from BABITA DEVI UPI Ref 535512345678",
  postTime:1700000002000,
  notificationId:"kotak-in-1"
 });
 assert.ok(boi,"BOI outgoing should parse");
 assert.equal(boi.direction,"expense");
 assert.equal(boi.amount,3);
 assert.equal(boi.accountHint,"0482");
 assert.equal(boi.bankName,"Bank of India");
 assert.equal(boi.counterparty,"Ritik Kumar");

 assert.ok(kotak,"Kotak incoming should parse");
 assert.equal(kotak.direction,"income");
 assert.equal(kotak.amount,3);
 assert.equal(kotak.accountHint,"6548");
 assert.equal(kotak.bankName,"Kotak Mahindra Bank");
 assert.equal(kotak.counterparty,"Babita Devi");

 assert.notEqual(boi.id,kotak.id,"Own-account transfer legs must have distinct IDs");

 const merged=mergeTransactions([],[boi,kotak]);
 assert.equal(merged.length,2,"BOI debit and Kotak credit must never merge into one record");
 const debitLeg=merged.find(x=>x.accountHint==="0482");
 const creditLeg=merged.find(x=>x.accountHint==="6548");
 assert.equal(debitLeg.direction,"expense");
 assert.equal(creditLeg.direction,"income");
 assert.equal(debitLeg.isInternalTransfer,true);
 assert.equal(creditLeg.isInternalTransfer,true);
 assert.equal(debitLeg.transferGroup,creditLeg.transferGroup);
});

test("own-account transfer legs are never collapsed even if tx_hash collides",()=>{
 const a={id:"utr:999888777666:0482:out",reference:"999888777666",accountHint:"0482",direction:"expense",amount:3,tx_hash:"same-hash",timestamp:1000};
 const b={id:"utr:999888777666:6548:in",reference:"999888777666",accountHint:"6548",direction:"income",amount:3,tx_hash:"same-hash",timestamp:2000};
 const merged=mergeTransactions([a],[b]);
 assert.equal(merged.length,2);
});

test("account suffix handles bank-hyphen, no-space A/cXX, and Bank AC formats",()=>{
 assert.equal(extractAccountSuffix("RITIK KUMAR has sent ₹1 to your bank account Bank Of India-0482"),"0482");
 assert.equal(extractAccountSuffix("Rs.3.00 debited A/cXX0482 and credited to RITIK KUMAR"),"0482");
 assert.equal(extractAccountSuffix("Received Rs.3.00 in your Kotak Bank AC 6548 from BABITA DEVI"),"6548");
 assert.equal(extractAccountSuffix("₹1.00 sent to BABITA. Amount debited from XX6548."),"6548");
});

test("dual debit/credit message classifies based on user-owned account side",()=>{
 const incoming=parsePaymentText("Debited Rs 500 from Rahul's account, credited to your A/c XX6548 via IMPS Ref 112233445566",{source:"sms",postTime:1700000003000});
 assert.ok(incoming);
 assert.equal(incoming.direction,"income");
 assert.equal(incoming.accountHint,"6548");

 const outgoing=parsePaymentText("NEFT of INR 2,500.00 debited from your A/c XX0482 and credited to Sharma Traders Ref 223344556677",{source:"sms",postTime:1700000004000});
 assert.ok(outgoing);
 assert.equal(outgoing.direction,"expense");
 assert.equal(outgoing.accountHint,"0482");

 const refund=parsePaymentText("Refund of Rs. 499.00 credited to your HDFC Bank A/c XX1234 Ref 334455667788",{source:"sms",postTime:1700000005000});
 assert.ok(refund);
 assert.equal(refund.direction,"income");
 assert.equal(refund.type,"refund");
 assert.equal(refund.bankName,"HDFC Bank");
});

test("PhonePe incoming extracts sender name and Bank of India account hint",()=>{
 const t=parsePaymentNotice({
  packageName:"com.phonepe.app",
  title:"2 new completed transactions",
  text:"RITIK KUMAR has sent ₹1 to your bank account Bank Of India-0482",
  postTime:1700000000000,
  notificationId:"phonepe-incoming-name-test"
 });
 assert.ok(t);
 assert.equal(t.direction,"income");
 assert.equal(t.accountHint,"0482");
 assert.equal(t.bankName,"Bank of India");
 assert.equal(t.counterparty,"Ritik Kumar");
});

const BOUNDARY_AMOUNTS=[
 ["0.01",0.01],
 ["0.50",0.5],
 ["1",1],
 ["3",3],
 ["3.25",3.25],
 ["10",10],
 ["99",99],
 ["500",500],
 ["1,000",1000],
 ["1,250.75",1250.75],
 ["10,000",10000],
 ["50,000",50000],
 ["1,00,000",100000],
 ["25,00,000.50",2500000.5],
 ["99,99,99,999.99",999999999.99]
];

test("parameterized amounts from ₹0.01 to ₹99,99,99,999.99 parse across all formats and channels",()=>{
 for(const [label,expected] of BOUNDARY_AMOUNTS){
  const ref="900000000"+String(Math.round(expected)).slice(-3).padStart(3,"0");

  // BOI outgoing (dual debit + other-side credit)
  const boi=parsePaymentNotice({
   packageName:"com.boi.mobile",
   title:"BOI alert",
   text:`Rs.${label} debited A/cXX0482 and credited to RITIK KUMAR via UPI Ref ${ref}`,
   postTime:1700001000000,
   notificationId:"param-boi-"+label
  });
  assert.ok(boi,`BOI outgoing failed for ${label}`);
  assert.equal(boi.direction,"expense",`BOI direction wrong for ${label}`);
  assert.equal(boi.amount,expected,`BOI amount wrong for ${label}`);
  assert.equal(boi.amountMinor,Math.round(expected*100));
  assert.equal(boi.accountHint,"0482");

  // Kotak incoming
  const kotak=parsePaymentNotice({
   packageName:"com.kotak.bank",
   title:"Kotak Bank",
   text:`Received INR  ${label} in your Kotak Bank AC 6548 from BABITA DEVI UPI Ref ${ref}`,
   postTime:1700001001000,
   notificationId:"param-kotak-"+label
  });
  assert.ok(kotak,`Kotak incoming failed for ${label}`);
  assert.equal(kotak.direction,"income",`Kotak direction wrong for ${label}`);
  assert.equal(kotak.amount,expected,`Kotak amount wrong for ${label}`);
  assert.equal(kotak.accountHint,"6548");

  // Own-account transfer separation for every amount
  const merged=mergeTransactions([],[boi,kotak]);
  assert.equal(merged.length,2,`Transfer legs merged for ${label}`);

  // PhonePe incoming with ₹ symbol
  const pp=parsePaymentNotice({
   packageName:"com.phonepe.app",
   title:"Completed transaction",
   text:`RITIK KUMAR has sent ₹${label} to your bank account Bank Of India-0482`,
   postTime:1700001002000,
   notificationId:"param-pp-"+label
  });
  assert.ok(pp,`PhonePe incoming failed for ${label}`);
  assert.equal(pp.direction,"income");
  assert.equal(pp.amount,expected);

  // Suffix currency format (e.g. "500.00 INR debited")
  const suffix=parsePaymentText(`${label} INR debited from your HDFC Bank A/c XX1234 Ref ${ref}`,{
   source:"sms",postTime:1700001003000
  });
  assert.ok(suffix,`Suffix currency failed for ${label}`);
  assert.equal(suffix.direction,"expense");
  assert.equal(suffix.amount,expected);
 }
});

test("rejects zero and out-of-range amounts above ₹99,99,99,999.99",()=>{
 assert.equal(parsePaymentText("Rs.0.00 debited from your A/c XX0482",{source:"sms"}),null);
 assert.equal(parsePaymentText("Rs.1,00,00,00,000.00 debited from your A/c XX0482",{source:"sms"}),null);
});

test("supports ATM, card spend, refund, cash deposit, withdrawal, autopay, IMPS, NEFT, interest",()=>{
 const cases=[
  ["Rs 10,000 withdrawn from ATM using card ending 1234","expense",10000,"atm"],
  ["₹1,250.75 spent on HDFC Credit Card XX1234 at Amazon","expense",1250.75,null],
  ["Refund of Rs. 499.00 credited to your HDFC Bank card ending 1234 Ref 445566778899","income",499,"refund"],
  ["Cash deposit of Rs 50,000.00 at ATM into A/c XX0482","income",50000,"bank"],
  ["AutoPay debit of Rs 199.00 from A/c XX6548 for subscription","expense",199,null],
  ["IMPS of INR 25,000.00 credited to your A/c XX6548 from Employer Ref 556677889900","income",25000,"bank"],
  ["NEFT of Rs. 1,00,000.00 debited from your A/c XX0482 and credited to Vendor Ref 667788990011","expense",100000,"bank"],
  ["Interest of Rs 1,245.50 credited to your Kotak Bank A/c XX6548","income",1245.5,"bank"]
 ];
 for(const [text,dir,amt,type] of cases){
  const tx=parsePaymentText(text,{source:"sms",postTime:1700002000000});
  assert.ok(tx,`Failed to parse: ${text}`);
  assert.equal(tx.direction,dir,`Wrong direction for: ${text}`);
  assert.equal(tx.amount,amt,`Wrong amount for: ${text}`);
  if(type)assert.equal(tx.type,type,`Wrong type for: ${text}`);
 }
});
