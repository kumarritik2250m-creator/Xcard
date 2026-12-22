import test from "node:test";
import assert from "node:assert/strict";
import {parsePaymentText,transactionHash,mergeTransactions} from "../../../src/payment-engine.js";
import worker from "../src/index.js";
import {csvStatement,pdfStatement} from "../../../src/report-export.js";
import {mergeAppState} from "../../../src/sync-core.js";
import {handleXora} from "../src/xora.js";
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
 assert.match(records[0].tx_hash,/^firebase-user-sample\|250\.00\|expense\|\d{4}-\d{2}-\d{2}\|123456789012$/);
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

import {readFileSync} from "node:fs";
test("inline plain-JS application script parses without framework migration",()=>{
 const html=readFileSync(new URL("../../../index.html",import.meta.url),"utf8");
 const start=html.indexOf("<script>"),end=html.indexOf("</script>",start);
 assert.ok(start>=0&&end>start);
 new Function(html.slice(start+8,end));
});
test("Gemini API key is referenced only through Worker env and not Wrangler vars",()=>{
 const xora=readFileSync(new URL("../src/xora.js",import.meta.url),"utf8");
 const wrangler=readFileSync(new URL("../wrangler.toml",import.meta.url),"utf8");
 assert.ok(xora.includes("env.GEMINI_API_KEY"));
 assert.equal(wrangler.includes("GEMINI_API_KEY ="),false);
 assert.ok(wrangler.includes("GEMINI_MODEL ="));
});
test("Worker logging does not print raw email bodies or credential fields",()=>{
 const source=readFileSync(new URL("../src/index.js",import.meta.url),"utf8");
 assert.equal(source.includes("console.log(body"),false);
 assert.equal(source.includes('console.error("Gmail Worker request failed",e.message'),false);
 assert.equal(source.includes('console.error("Scheduled Gmail sync failed",e.message'),false);
 assert.equal(source.includes('console.error("Xora Gemini request failed",r.status,data.error'),false);
});

test("CSV statement export contains filtered transaction rows and safe masked account fields",()=>{
 const csv=csvStatement([{timestamp:Date.parse("2026-12-19T10:00:00Z"),direction:"expense",amount:250,counterparty:"Cafe",category:"Food",accountHint:"1234",reference:"UTR12345678",source:"gmail"}],{from:"2026-12-01",to:"2026-12-19"});
 assert.equal(csv.charCodeAt(0),0xFEFF);
 assert.ok(csv.includes('"Date","Direction","Amount INR"'));
 assert.ok(csv.includes('"250.00"'));
 assert.ok(csv.includes('"1234"'));
 assert.ok(csv.includes('"UTR12345678"'));
 assert.ok(!csv.includes("CVV")&&!csv.includes("PIN")&&!csv.includes("OTP"));
});
test("PDF statement export returns a valid PDF with all pages for long statements",()=>{
 const rows=Array.from({length:50},(_,i)=>({timestamp:Date.parse("2026-12-01T10:00:00Z")+i*60000,direction:i%2?"expense":"income",amount:100+i,counterparty:"Test merchant "+i,category:"Other"}));
 const pdf=pdfStatement(rows,{from:"2026-12-01",to:"2026-12-19"});
 assert.ok(pdf.startsWith("%PDF-1.4"));
 assert.ok(pdf.includes("/Count 2"));
 assert.ok(pdf.includes("XCard Statement"));
 assert.ok(pdf.endsWith("%%EOF"));
});

test("offline Firebase state merge also fuses cross-channel copies by tx_hash",()=>{
 const stamp=Date.parse("2026-12-19T10:30:00Z"),sms={id:"sms-1",amount:250,direction:"expense",timestamp:stamp,reference:"123456789012",source:"sms",status:"confirmed"},gmail={id:"gmail-1",amount:250,direction:"expense",timestamp:stamp,reference:"123456789012",source:"gmail",status:"confirmed"};
 sms.tx_hash=transactionHash(uid,sms);gmail.tx_hash=transactionHash(uid,gmail);
 const merged=mergeAppState({transactions:[sms]},{transactions:[gmail]});
 assert.equal(merged.transactions.length,1);
 assert.equal(merged.transactions[0].tx_hash,sms.tx_hash);
});

test("same-day same-amount transactions without bank references are never collapsed by hash",()=>{
 const base={amount:250,direction:"expense",timestamp:Date.parse("2026-12-19T10:00:00Z"),accountHint:"1234"};
 const a={...base,id:"sms-1",source:"sms",tx_hash:transactionHash(uid,base)};
 const b={...base,id:"sms-2",timestamp:base.timestamp+3600000,source:"sms",tx_hash:transactionHash(uid,base)};
 assert.equal(a.tx_hash,"");
 assert.equal(b.tx_hash,"");
 assert.equal(mergeTransactions([a],[b]).length,2);
});
test("Xora error responses preserve the Worker CORS headers",async()=>{
 const headers={"Access-Control-Allow-Origin":"https://localhost","Vary":"Origin"};
 const request=new Request("https://worker.test/xoraAgent",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:"hello"})});
 const response=await handleXora(request,{},headers);
 assert.equal(response.status,503);
 assert.equal(response.headers.get("Access-Control-Allow-Origin"),"https://localhost");
});
test("Xora toolCall responses preserve Worker CORS headers",async()=>{
 const origFetch=globalThis.fetch;
 globalThis.fetch=async()=>new Response(JSON.stringify({candidates:[{content:{role:"model",parts:[{functionCall:{name:"report_summary",args:{}}}]}}]}),{status:200,headers:{"content-type":"application/json"}});
 try{
  const headers={"Access-Control-Allow-Origin":"https://localhost","Vary":"Origin"};
  const request=new Request("https://worker.test/xoraAgent",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:"summary"})});
  const response=await handleXora(request,{GEMINI_API_KEY:"test-key",GEMINI_MODEL:"gemini-2.5-flash"},headers);
  assert.equal(response.status,200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"),"https://localhost");
  const data=await response.json();
  assert.equal(data.toolCall.name,"report_summary");
 }finally{globalThis.fetch=origFetch}
});
