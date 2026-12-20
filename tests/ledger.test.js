import test from "node:test";
import assert from "node:assert/strict";
import {summary,byAccount,report,reconcile,isDuplicate,findDuplicates,transition,toMinor} from "../src/ledger.js";
import {mergeTransactions} from "../src/payment-engine.js";
const T=(o)=>({id:Math.random()+"",direction:"expense",status:"confirmed",amount:1,timestamp:Date.UTC(2026,0,15),...o});
test("exact arithmetic",()=>{assert.equal(toMinor(0.1+0.2),30);assert.equal(summary([0.1,0.2,0.3].map(a=>T({amount:a}))).expense,0.6)});
test("only confirmed counts; pending tracked separately; failed/reversed ignored",()=>{
  const s=summary([T({amount:100}),T({amount:50,status:"detected"}),T({amount:70,status:"failed"}),T({amount:30,status:"reversed"}),T({amount:200,direction:"income"})]);
  assert.deepEqual([s.expense,s.income,s.net,s.pendingCount,s.pendingAmount],[100,200,100,1,-50]);
});
test("account-wise summary",()=>{const r=byAccount([T({account:"HDFC",amount:10}),T({account:"HDFC",amount:5}),T({paymentMethod:"UPI",amount:7})]);assert.equal(r.find(x=>x.account==="HDFC").expense,15);assert.equal(r.find(x=>x.account==="UPI").expense,7)});
test("monthly and yearly reports",()=>{
  const rows=[T({amount:10,timestamp:Date.UTC(2026,0,15)}),T({amount:20,timestamp:Date.UTC(2026,1,15)}),T({amount:5,timestamp:Date.UTC(2025,5,15)})];
  assert.equal(report(rows,"month").length,3);const y=report(rows,"year");assert.equal(y.find(x=>x.period==="2026").expense,30);
});
test("reconcile keeps manual balance untouched",()=>{const r=reconcile(1000,[T({amount:100}),T({amount:40,direction:"income"})]);assert.equal(r.expected,940);assert.equal(r.manual,1000)});
test("duplicate detection",()=>{
  assert.ok(isDuplicate(T({reference:"ABC12345"}),T({reference:"abc12345",amount:9})));
  assert.ok(isDuplicate(T({amount:50,counterparty:"Zomato",timestamp:1e12}),T({amount:50,counterparty:"ZOMATO ORDER",timestamp:1e12+60000})));
  assert.ok(!isDuplicate(T({amount:50,timestamp:1e12}),T({amount:50,timestamp:1e12+900000})));
  assert.equal(findDuplicates([T({id:"a",amount:5,timestamp:1}),T({id:"b",amount:5,timestamp:2}),T({id:"c",amount:9})]).length,1);
});
test("merge never double-counts same payment from two sources",()=>{
  const acc={banks:[{id:"b",bank:"HDFC Bank",last4:"4321"}],cards:[]};
  const a=[T({id:"n1",amount:250,counterparty:"Swiggy",timestamp:2e12,status:"detected",source:"notification",accountHint:"4321"})];
  const m=mergeTransactions(a,[T({id:"s1",amount:250,counterparty:"swiggy",timestamp:2e12+30000,status:"detected",source:"sms",accountHint:"4321"})],acc);
  assert.equal(m.length,1);
  assert.equal(mergeTransactions(m,m,acc).length,1);
});
test("status transitions are idempotent and guarded",()=>{
  const t=T({status:"detected"});assert.ok(transition(t,"confirmed"));const at=t.verifiedAt;assert.ok(!transition(t,"confirmed"));assert.equal(t.verifiedAt,at);
  assert.ok(!transition(t,"failed"));assert.ok(transition(t,"reversed"));assert.ok(!transition(t,"confirmed"));
});
