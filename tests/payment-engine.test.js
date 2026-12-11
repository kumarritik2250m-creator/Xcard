import test from "node:test";
import assert from "node:assert/strict";
import {parsePaymentNotice,parsePaymentText,mergeTransactions,summarize} from "../src/payment-engine.js";

test("parses an outgoing UPI payment with UTR",()=>{
 const t=parsePaymentNotice({packageName:"com.google.android.apps.nbu.paisa.user",title:"Payment successful",text:"Paid ₹1,250 to Shop UPI Ref 123456789012",postTime:1700000000000});
 assert.equal(t.amount,1250);assert.equal(t.direction,"expense");assert.equal(t.reference,"123456789012");assert.equal(t.status,"detected");
});
test("parses an incoming bank SMS",()=>{
 const t=parsePaymentText("INR 5,000 credited to your account from ABC UPI Ref 987654321012",{source:"sms",sourceApp:"Bank SMS"});
 assert.equal(t.amount,5000);assert.equal(t.direction,"income");assert.equal(t.source,"sms");
});
test("extracts available balance separately from transaction amount",()=>{
 const t=parsePaymentText("Rs 500 debited from A/c XX123. Available balance is Rs 4,250. UTR 123456789012",{source:"sms",sourceApp:"SBI"});
 assert.equal(t.amount,500);assert.equal(t.availableBalance,4250);assert.equal(t.direction,"expense");
});
test("marks failed and pending payments without treating them as completed",()=>{
 const failed=parsePaymentNotice({packageName:"net.one97.paytm",title:"Payment failed",text:"Your payment of ₹250 to Shop failed",postTime:1700000000000});
 const pending=parsePaymentNotice({packageName:"net.one97.paytm",title:"Payment pending",text:"₹250 payment is pending to Shop",postTime:1700000000000});
 assert.equal(failed.status,"failed");assert.equal(pending.status,"pending");
});
test("rejects ambiguous messages",()=>{
 assert.equal(parsePaymentNotice({packageName:"com.google.android.apps.nbu.paisa.user",title:"₹250",text:"",postTime:1000}),null);
});
test("deduplicates by reference case-insensitively",()=>{
 const a={id:"1",reference:"UTR12345678",timestamp:1},b={id:"2",reference:"utr12345678",timestamp:2};
 assert.equal(mergeTransactions([a],[b]).length,1);
});
test("keeps separate no-reference notifications with different IDs",()=>{
 const a={id:"notice:a",amount:50,direction:"expense"},b={id:"notice:b",amount:50,direction:"expense"};
 assert.equal(mergeTransactions([a],[b]).length,2);
});
test("summarizes only confirmed/detected income and expense",()=>{
 assert.deepEqual(summarize([
  {amount:500,direction:"income",status:"confirmed"},
  {amount:200,direction:"expense",status:"detected"},
  {amount:100,direction:"expense",status:"reversed"},
  {amount:75,direction:"expense",status:"failed"},
  {amount:25,direction:"expense",status:"pending"}
 ]),{income:500,expense:200});
});
