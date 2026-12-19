import test from "node:test";
import assert from "node:assert/strict";
import {parsePaymentText,transactionHash,mergeTransactions} from "../../../src/payment-engine.js";
import worker from "../src/index.js";
const uid="firebase-user-sample";
const smsText="HDFC Bank: Rs. 250.00 debited from A/c XX1234 on 19-12-2026. UPI Ref 123456789012.";
const gmailText="HDFC Bank transaction alert: INR 250.00 debited from account ending 1234. UPI Ref 123456789012.";
test("SMS + Gmail + manual versions of one payment deduplicate to one canonical hash",()=>{
 const sms=parsePaymentText(smsText,{source:"sms"});
 const gmail=parsePaymentText(gmailText,{source:"gmail"});
 assert.ok(sms,"SMS transaction parser should accept completed debit");
 assert.ok(gmail,"Gmail transaction parser should accept completed debit");
 const manual={id:"manual:1",amount:250,direction:"expense",timestamp:Date.now(),reference:"123456789012",accountHint:"1234",source:"manual",status:"confirmed"};
 const records=[sms,gmail,manual].map(t=>({...t,tx_hash:transactionHash(uid,t)}));
 assert.equal(new Set(records.map(t=>t.tx_hash)).size,1);
 assert.equal(mergeTransactions([],records).length,1);
 assert.match(records[0].tx_hash,/^firebase-user-sample\|25000\|expense\|\d{4}-\d{2}-\d{2}\|123456789012$/);
});
test("OTP, promotional and failed alerts are rejected",()=>{
 assert.equal(parsePaymentText("Your OTP is 123456. Do not share it.",{source:"sms"}),null);
 assert.equal(parsePaymentText("Special offer: cashback up to Rs 250 on shopping.",{source:"sms"}),null);
 assert.equal(parsePaymentText("Your UPI payment of Rs 250 failed due to insufficient balance. A/c XX1234.",{source:"sms"}),null);
});
test("different user, amount, type, date or reference produce different hashes",()=>{
 const base={amount:250,direction:"expense",timestamp:Date.parse("2026-12-19T10:30:00Z"),reference:"123456789012"},h=transactionHash(uid,base);
 assert.notEqual(transactionHash("other-user",base),h);
 assert.notEqual(transactionHash(uid,{...base,amount:251}),h);
 assert.notEqual(transactionHash(uid,{...base,direction:"income"}),h);
 assert.notEqual(transactionHash(uid,{...base,timestamp:base.timestamp+86400000}),h);
 assert.notEqual(transactionHash(uid,{...base,reference:"999999999999"}),h);
});

test("Worker /xoraAgent rejects unauthenticated requests with HTTP 401",async()=>{
 const request=new Request("https://worker.test/xoraAgent",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:"smoke test"})});
 const response=await worker.fetch(request,{});
 assert.equal(response.status,401);
 assert.deepEqual(await response.json(),{error:"Authentication required"});
});
