import test from "node:test";
import assert from "node:assert/strict";
import {backoffMs,mergeById,mergeAppState,syncState,isAuthError,MAX_MS} from "../src/sync-core.js";
test("backoff grows, is jittered and capped",()=>{
  assert.ok(backoffMs(1,0)>=1000&&backoffMs(1,0.999)<=2000);
  assert.ok(backoffMs(3,0.5)>backoffMs(1,0.5));
  for(let i=1;i<30;i++)assert.ok(backoffMs(i,0.999)<=MAX_MS);
});
test("mergeById keeps both sides, local wins",()=>{
  const r=mergeById([{id:1,v:"L"},{id:2}],[{id:1,v:"R"},{id:3}]);
  assert.deepEqual(r.map(x=>x.id).sort(),[1,2,3]);assert.equal(r.find(x=>x.id===1).v,"L");
  assert.equal(mergeById([{id:1,v:"L"}],[{id:1,v:"R"}],"remote")[0].v,"R");
});
test("mergeAppState never drops offline additions",()=>{
  const m=mergeAppState({name:"A",cards:[{id:"n"}],banks:[],transactions:[{id:"t1"}]},{name:"B",cards:[{id:"o"}],banks:[{id:"b"}],transactions:[{id:"t2"}]});
  assert.equal(m.cards.length,2);assert.equal(m.banks.length,1);assert.equal(m.transactions.length,2);assert.equal(m.name,"A");
});
test("syncState labels",()=>{
  assert.equal(syncState({online:false,dirty:true,failures:0}),"offline-pending");
  assert.equal(syncState({online:true,dirty:true,failures:2}),"retrying");
  assert.equal(syncState({online:true,dirty:false,failures:0,lastSync:1}),"synced");
});
test("auth error detection",()=>{assert.ok(!isAuthError({code:"permission-denied"}));assert.ok(!isAuthError({code:"auth/network-request-failed"}));assert.ok(isAuthError({code:"unauthenticated"}));assert.ok(!isAuthError({code:"unavailable"}))});
