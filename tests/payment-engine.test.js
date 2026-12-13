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
