import test from "node:test";
import assert from "node:assert/strict";
import {backoffMs,mergeById,mergeAppState,syncState,isAuthError,MAX_MS,syncTransactionsSafely,processNotificationBatchSafely,migrateKeyCacheEntry,evaluatePaymentAlertPlan,shouldAlertTransactionEvent,selectRetryablePendingAlerts,legacyMinorHash,formatPaymentNotification} from "../src/sync-core.js";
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

test("local save failure aborts Firestore write and suppresses payment alerts",async()=>{
  let wroteRemote=false,notified=false;
  const res=await syncTransactionsSafely({
    local:[{id:"t1",amount:100}],
    remote:[{id:"t1",amount:100}],
    deletedIds:[],
    merged:[{id:"t1",amount:100},{id:"t2",amount:250}],
    persist:async()=>false,
    writeRemote:async()=>{wroteRemote=true},
    notify:async()=>{notified=true}
  });
  assert.equal(res.ok,false);
  assert.equal(res.reason,"persist-failed");
  assert.equal(wroteRemote,false);
  assert.equal(notified,false);
});

test("empty-history overwrite protections block clearing local or remote history",async()=>{
  let wroteRemote=false;
  const r1=await syncTransactionsSafely({
    local:[{id:"t1",amount:100}],
    remote:[],
    deletedIds:[],
    merged:[],
    persist:async()=>true,
    writeRemote:async()=>{wroteRemote=true},
    notify:async()=>{}
  });
  assert.equal(r1.ok,false);
  assert.equal(r1.reason,"would-clear-local");
  assert.equal(wroteRemote,false);

  const r2=await syncTransactionsSafely({
    local:[],
    remote:[{id:"r1",amount:500}],
    deletedIds:[],
    merged:[],
    persist:async()=>true,
    writeRemote:async()=>{wroteRemote=true},
    notify:async()=>{}
  });
  assert.equal(r2.ok,false);
  assert.equal(r2.reason,"would-clear-remote");
  assert.equal(wroteRemote,false);
});

test("notification batch skips ACK and alert when local persistence fails, defers unparsed",async()=>{
  let acked=null,notified=false;const deferred=[];
  const res=await processNotificationBatchSafely({
    items:[
      {queueId:"q1",title:"Paid ₹100"},
      {queueId:"q2",title:"OTP 123456"},
      {queueId:"q3",decryptError:true}
    ],
    existing:[],
    parse:n=>n.queueId==="q1"?{id:"tx-q1",amount:100,direction:"expense"}:null,
    merge:(ex,inc)=>[...ex,...inc],
    persist:async()=>false,
    ack:async ids=>{acked=ids},
    defer:async(ids,reason)=>{deferred.push({ids,reason})},
    notify:async()=>{notified=true}
  });
  assert.equal(res.persisted,false);
  assert.equal(res.acked,false);
  assert.equal(acked,null);
  assert.equal(notified,false);
  assert.deepEqual(deferred,[
    {ids:["q2"],reason:"unparsed"},
    {ids:["q3"],reason:"decrypt-error"}
  ]);
});

test("notification batch ACKs and alerts only after local persistence succeeds",async()=>{
  const order=[];
  const res=await processNotificationBatchSafely({
    items:[{queueId:"q1",title:"Paid ₹100"}],
    existing:[],
    parse:()=>({id:"tx-q1",amount:100,direction:"expense"}),
    merge:(ex,inc)=>[...ex,...inc],
    persist:async()=>{order.push("persist");return true},
    ack:async ids=>{order.push("ack:"+ids.join(","))},
    notify:async()=>{order.push("notify")}
  });
  assert.equal(res.persisted,true);
  assert.equal(res.acked,true);
  assert.equal(res.notified,true);
  assert.deepEqual(order,["persist","notify","ack:q1"]);
});

test("key-cache migration wraps legacy raw key and never leaves plaintext on Keystore failure",async()=>{
  let store="legacy-raw-key";
  const ok=await migrateKeyCacheEntry({
    readRaw:()=>store,
    removeRaw:()=>{store=null},
    writeWrapped:v=>{store=v},
    importKeyFn:async r=>({r}),
    verifyKeyFn:async()=>true,
    wrapFn:async r=>"wrapped("+r+")"
  });
  assert.equal(ok.status,"migrated-to-keystore");
  assert.equal(store,"ks1:wrapped(legacy-raw-key)");

  let store2="legacy-raw-key-2";
  const failWrap=await migrateKeyCacheEntry({
    readRaw:()=>store2,
    removeRaw:()=>{store2=null},
    writeWrapped:v=>{store2=v},
    importKeyFn:async r=>({r}),
    verifyKeyFn:async()=>true,
    wrapFn:async()=>{throw new Error("keystore unavailable")}
  });
  assert.equal(failWrap.status,"keystore-unavailable-plaintext-removed");
  assert.equal(store2,null);
  assert.ok(failWrap.key);
});

test("Credit Sound and Debit Sound work independently without blocking other channels",()=>{
  const creditTx={id:"c1",direction:"income",source:"notification",status:"detected"};
  const debitTx={id:"d1",direction:"expense",source:"notification",status:"detected"};

  // Credit ON, Debit OFF
  const prefs1={lockScreen:true,voice:true,creditSound:true,debitSound:false};
  assert.deepEqual(
    {n:evaluatePaymentAlertPlan({tx:creditTx,prefs:prefs1}).shouldNotify,s:evaluatePaymentAlertPlan({tx:creditTx,prefs:prefs1}).shouldSpeak},
    {n:true,s:true}
  );
  const dPlan1=evaluatePaymentAlertPlan({tx:debitTx,prefs:prefs1});
  assert.equal(dPlan1.shouldNotify,true);
  assert.equal(dPlan1.shouldSpeak,false);
  // Once lockScreen succeeds on debitTx, disabled debitSound must NOT block marking complete.
  assert.equal(evaluatePaymentAlertPlan({tx:debitTx,prefs:prefs1,priorStatus:{notification:true,voice:false}}).shouldMarkAlerted,true);

  // Credit OFF, Debit ON
  const prefs2={lockScreen:true,voice:true,creditSound:false,debitSound:true};
  const cPlan2=evaluatePaymentAlertPlan({tx:creditTx,prefs:prefs2});
  assert.equal(cPlan2.shouldNotify,true);
  assert.equal(cPlan2.shouldSpeak,false);
  assert.equal(evaluatePaymentAlertPlan({tx:creditTx,prefs:prefs2,priorStatus:{notification:true,voice:false}}).shouldMarkAlerted,true);
  const dPlan2=evaluatePaymentAlertPlan({tx:debitTx,prefs:prefs2});
  assert.equal(dPlan2.shouldNotify,true);
  assert.equal(dPlan2.shouldSpeak,true);
});

test("Voice Alert and Lock Screen preferences work independently and prevent duplicates",()=>{
  const tx={id:"t1",direction:"income",source:"notification",status:"detected"};

  // Voice OFF, Lock Screen ON
  const lockOnly=evaluatePaymentAlertPlan({tx,prefs:{lockScreen:true,voice:false,creditSound:true,debitSound:true}});
  assert.equal(lockOnly.shouldNotify,true);
  assert.equal(lockOnly.shouldSpeak,false);
  assert.equal(evaluatePaymentAlertPlan({tx,prefs:{lockScreen:true,voice:false,creditSound:true,debitSound:true},priorStatus:{notification:true}}).shouldMarkAlerted,true);

  // Voice ON, Lock Screen OFF
  const voiceOnly=evaluatePaymentAlertPlan({tx,prefs:{lockScreen:false,voice:true,creditSound:true,debitSound:true}});
  assert.equal(voiceOnly.shouldNotify,false);
  assert.equal(voiceOnly.shouldSpeak,true);
  assert.equal(evaluatePaymentAlertPlan({tx,prefs:{lockScreen:false,voice:true,creditSound:true,debitSound:true},priorStatus:{voice:true}}).shouldMarkAlerted,true);

  // Both OFF -> never fires, marks complete cleanly
  const none=evaluatePaymentAlertPlan({tx,prefs:{lockScreen:false,voice:false,creditSound:false,debitSound:false}});
  assert.equal(none.shouldNotify,false);
  assert.equal(none.shouldSpeak,false);
  assert.equal(none.shouldMarkAlerted,true);

  // Native already delivered -> no duplicate sound or notification
  const nativeDone=evaluatePaymentAlertPlan({
    tx:{...tx,nativeNotificationDone:true,nativeVoiceDone:true},
    prefs:{lockScreen:true,voice:true,creditSound:true,debitSound:true}
  });
  assert.equal(nativeDone.shouldNotify,false);
  assert.equal(nativeDone.shouldSpeak,false);
  assert.equal(nativeDone.shouldMarkAlerted,true);

  // Already alerted -> never repeats
  const dup=evaluatePaymentAlertPlan({tx,prefs:{lockScreen:true,voice:true,creditSound:true,debitSound:true},alreadyAlerted:true});
  assert.equal(dup.shouldNotify,false);
  assert.equal(dup.shouldSpeak,false);

  // Manual, failed, and reversed transactions never alert
  for(const skip of [{...tx,source:"manual"},{...tx,status:"failed"},{...tx,status:"reversed"}]){
    const p=evaluatePaymentAlertPlan({tx:skip,prefs:{lockScreen:true,voice:true,creditSound:true,debitSound:true}});
    assert.equal(p.shouldNotify,false);
    assert.equal(p.shouldSpeak,false);
  }
});

test("historical, restored, backfilled, stale, and legacy-hash transactions never trigger alerts",()=>{
  const now=Date.UTC(2026,11,21,10,0,0);
  const baselineTime=now-5*60*1000;
  const uid="user-1";
  const oldTx={id:"tx-old",amount:250,direction:"expense",reference:"UTR1234567890",timestamp:baselineTime-60*60*1000,source:"notification",status:"detected"};
  oldTx.tx_hash=`${uid}|250.00|expense|2026-12-21|utr1234567890`;
  const oldMinorHash=legacyMinorHash(uid,oldTx);
  const baseline={initializedAt:baselineTime,ids:new Set(["tx-base"]),hashes:new Set([oldMinorHash])};

  // Non-live sources: startup, login, cloud restore, cloud sync, Gmail backfill, SMS history import, statement import
  const freshTx={id:"tx-new",amount:500,direction:"income",reference:"UTR9999999999",timestamp:now-10000,tx_hash:`${uid}|500.00|income|2026-12-21|utr9999999999`,source:"notification",status:"detected"};
  for(const sourceKind of ["startup","login","cloud-restore","cloud-sync","gmail-backfill","sms-import","statement-import"]){
    const g=shouldAlertTransactionEvent({tx:freshTx,uid,sourceKind,baseline,now});
    assert.equal(g.allow,false,`Must block non-live sourceKind=${sourceKind}`);
  }

  // Legacy minor-unit hash in baseline blocks re-alert after hash format alignment
  assert.equal(shouldAlertTransactionEvent({tx:{...oldTx,timestamp:now-1000},uid,sourceKind:"notification",baseline,now}).allow,false);

  // Transaction in baseline by id
  assert.equal(shouldAlertTransactionEvent({tx:{...freshTx,id:"tx-base"},uid,sourceKind:"notification",baseline,now}).allow,false);

  // Pre-baseline timestamp blocked even if id/hash are unseen
  assert.equal(shouldAlertTransactionEvent({tx:{...freshTx,timestamp:baselineTime-120000},uid,sourceKind:"notification",baseline,now}).allow,false);

  // Stale delayed Gmail email (>15 min old) blocked
  assert.equal(shouldAlertTransactionEvent({tx:{...freshTx,timestamp:now-30*60*1000},uid,sourceKind:"gmail-live",baseline,now}).allow,false);

  // Duplicate event (already in beforeIds or alertedIds) blocked
  assert.equal(shouldAlertTransactionEvent({tx:freshTx,uid,sourceKind:"notification",baseline,beforeIds:new Set(["tx-new"]),now}).allow,false);
  assert.equal(shouldAlertTransactionEvent({tx:freshTx,uid,sourceKind:"notification",baseline,alertedIds:new Set(["tx-new"]),now}).allow,false);

  // Uninitialized baseline blocks everything
  assert.equal(shouldAlertTransactionEvent({tx:freshTx,uid,sourceKind:"notification",baseline:null,now}).allow,false);

  // Genuinely new live notification and live Gmail payment ARE allowed
  assert.equal(shouldAlertTransactionEvent({tx:freshTx,uid,sourceKind:"notification",baseline,now}).allow,true);
  assert.equal(shouldAlertTransactionEvent({tx:{...freshTx,id:"tx-gmail-new",source:"gmail"},uid,sourceKind:"gmail-live",baseline,now}).allow,true);
});

test("dynamic payment notification formatting preserves original message, full name, XX suffix, and omits missing fields",()=>{
  const credit=formatPaymentNotification({
    amount:3,
    direction:"income",
    counterparty:"BABITA DEVI",
    bankName:"Kotak Mahindra Bank",
    accountHint:"1234567896548",
    originalText:"Amount credited to 1234567896548. Check out details.",
    type:"upi",
    reference:"535512345678"
  });
  assert.equal(credit.title,"₹3.00 received from BABITA DEVI");
  assert.equal(credit.summaryText,"Kotak Mahindra Bank");
  assert.ok(credit.largeBody.includes("Amount credited to XX6548. Check out details."));
  assert.ok(!credit.largeBody.includes("1234567896548"),"Must never expose full account number");
  assert.ok(credit.largeBody.includes("Bank: Kotak Mahindra Bank · XX6548"));
  assert.ok(credit.largeBody.includes("Via UPI"));
  assert.ok(credit.largeBody.includes("Ref: 535512345678"));

  const debit=formatPaymentNotification({
    amount:1250.75,
    direction:"expense",
    counterparty:"RITIK KUMAR SHARMA",
    bankName:"Bank of India",
    accountHint:"0482",
    originalText:"Amount debited from XX0482. Check out details.",
    sourceApp:"com.phonepe.app"
  });
  assert.equal(debit.title,"₹1,250.75 sent to RITIK KUMAR SHARMA");
  assert.equal(debit.summaryText,"Bank of India");
  assert.ok(debit.largeBody.includes("Amount debited from XX0482. Check out details."));
  assert.ok(debit.largeBody.includes("Bank: Bank of India · XX0482"));
  assert.ok(debit.largeBody.includes("Via PhonePe"));
  assert.ok(!debit.largeBody.includes("Ref:"),"Missing reference must be omitted");

  // Missing optional fields fall back cleanly without empty labels or fake values
  const minimal=formatPaymentNotification({amount:500,direction:"income",counterparty:"Bank SMS"});
  assert.equal(minimal.title,"₹500.00 CREDITED");
  assert.equal(minimal.largeBody,"Money Received");
  assert.ok(!minimal.largeBody.includes("Bank:"));
  assert.ok(!minimal.largeBody.includes("XX"));
  assert.ok(!minimal.largeBody.includes("Via "));
});

import {parsePaymentNotice,mergeTransactions} from "../src/payment-engine.js";

test("ordinary SMS send/receive, repeated resume, restart, and reconnect never replay old alerts",()=>{
  const now=Date.UTC(2026,11,21,12,0,0);
  const oldTime=now-3*60*60*1000;
  const baselineTime=now-30*60*1000;
  const uid="u-sonu";

  const oldSonu={
    id:"notification:old-sonu-1",
    amount:1,
    direction:"expense",
    counterparty:"SONU KUMAR",
    accountHint:"6548",
    source:"notification",
    status:"detected",
    timestamp:oldTime,
    tx_hash:`${uid}|id|notification:old-sonu-1`,
    alertKey:"msg:old-sonu-1"
  };

  // Simulate persisted baseline & alerted state across app restart / reconnect.
  const baseline={initializedAt:baselineTime,ids:new Set([oldSonu.id]),hashes:new Set([oldSonu.tx_hash,oldSonu.alertKey])};
  const alertedIds=new Set([oldSonu.id]);
  const alertedHashes=new Set([oldSonu.tx_hash,oldSonu.alertKey]);

  // Simulate stale entry left behind in alertStatus from an earlier partial failure.
  const pendingStatus={
    [oldSonu.tx_hash]:{notification:true,voice:false},
    [oldSonu.alertKey]:{notification:true,voice:false}
  };

  // 1) Sending/receiving an ordinary SMS produces no parsed payment and no replay.
  assert.equal(parsePaymentNotice({packageName:"com.google.android.apps.messaging",title:"Friend",text:"Hi, call me when free",postTime:now}),null);
  assert.equal(parsePaymentNotice({packageName:"com.google.android.apps.messaging",title:"Me",text:"Okay coming home now",postTime:now}),null);

  // 2) Ordinary SMS / repeated app resume / listener reconnect calls retryPendingPaymentAlerts:
  // oldSonu must be pruned and NEVER retried!
  const retryResult=selectRetryablePendingAlerts({
    pendingStatus,
    transactions:[oldSonu],
    uid,
    baseline,
    alertedIds,
    alertedHashes,
    now
  });
  assert.equal(retryResult.retryable.length,0,"Old ₹1 SONU KUMAR transaction must never be retried");
  assert.deepEqual(retryResult.pruneKeys.sort(),[oldSonu.alertKey,oldSonu.tx_hash].sort());

  // 3) Even if oldSonu's hash wasn't in alertedHashes yet, its pre-baseline timestamp blocks retry!
  const unalertedOldRetry=selectRetryablePendingAlerts({
    pendingStatus:{[oldSonu.tx_hash]:{notification:true,voice:false}},
    transactions:[oldSonu],
    uid,
    baseline:{initializedAt:baselineTime,ids:new Set(),hashes:new Set()},
    alertedIds:new Set(),
    alertedHashes:new Set(),
    now
  });
  assert.equal(unalertedOldRetry.retryable.length,0,"Stale/pre-baseline entry in alertStatus must never replay");
  assert.deepEqual(unalertedOldRetry.pruneKeys,[oldSonu.tx_hash]);

  // 4) Repeated app resume / restart / reconnect with already-existing history never alerts.
  for(const cycle of ["resume-1","resume-2","reconnect","restart"]){
    const g=shouldAlertTransactionEvent({
      tx:oldSonu,uid,sourceKind:"notification",
      beforeIds:new Set([oldSonu.id]),
      beforeHashes:new Set([oldSonu.tx_hash]),
      baseline,alertedIds,alertedHashes,now
    });
    assert.equal(g.allow,false,`Must not replay on ${cycle}`);
  }
});

test("ordinary SMS batch does not invoke notify or ACK, and failed persist never ACKs or alerts",async()=>{
  let notified=false,acked=null;const deferred=[];
  const res1=await processNotificationBatchSafely({
    items:[
      {queueId:"sms-in",title:"Mom",text:"Did you eat dinner?",postTime:Date.now()},
      {queueId:"sms-out",title:"You",text:"Yes on my way",postTime:Date.now()}
    ],
    existing:[{id:"old-1",amount:1,direction:"expense",counterparty:"SONU KUMAR",timestamp:Date.now()-3600000}],
    parse:n=>parsePaymentNotice(n),
    merge:(ex,inc)=>mergeTransactions(ex,inc),
    persist:async()=>true,
    ack:async ids=>{acked=ids},
    defer:async(ids,reason)=>{deferred.push({ids,reason})},
    notify:async()=>{notified=true}
  });
  assert.equal(res1.parsedCount,0);
  assert.equal(res1.notified,false);
  assert.equal(notified,false);
  assert.equal(acked,null);
  assert.deepEqual(deferred,[{ids:["sms-in","sms-out"],reason:"unparsed"}]);

  // Failed local persistence on a real payment never ACKs and never alerts.
  let acked2=null,notified2=false;
  const res2=await processNotificationBatchSafely({
    items:[{queueId:"pay-1",packageName:"com.phonepe.app",title:"Payment successful",text:"Paid ₹250 to Shop UPI Ref 998877665544",postTime:Date.now()}],
    existing:[],
    parse:n=>parsePaymentNotice(n),
    merge:(ex,inc)=>mergeTransactions(ex,inc),
    persist:async()=>false,
    ack:async ids=>{acked2=ids},
    notify:async()=>{notified2=true}
  });
  assert.equal(res2.persisted,false);
  assert.equal(res2.acked,false);
  assert.equal(acked2,null);
  assert.equal(notified2,false);
});

test("genuinely new payment alerts once, two same-amount payments both alert, and cross-channel fuse never double-alerts",()=>{
  const now=Date.UTC(2026,11,21,12,0,0);
  const baseline={initializedAt:now-10*60*1000,ids:new Set(),hashes:new Set()};
  const uid="u-test";
  const alertedIds=new Set(),alertedHashes=new Set();

  // First ₹1 payment
  const p1=parsePaymentNotice({
    packageName:"com.phonepe.app",
    title:"Payment successful",
    text:"Paid ₹1 to SONU KUMAR",
    postTime:now-5000,
    notificationId:"event-sonu-1"
  });
  p1.tx_hash=`${uid}|id|${p1.id}`;
  p1.nativeNotificationDone=true;
  p1.nativeVoiceDone=true;
  assert.equal(shouldAlertTransactionEvent({tx:p1,uid,sourceKind:"notification",baseline,alertedIds,alertedHashes,now}).allow,true);
  // Once alerted:
  alertedIds.add(p1.id);alertedHashes.add(p1.tx_hash);
  assert.equal(shouldAlertTransactionEvent({tx:p1,uid,sourceKind:"notification",baseline,alertedIds,alertedHashes,now}).allow,false);

  // Second separate ₹1 payment (different notification id & postTime) MUST alert!
  const p2=parsePaymentNotice({
    packageName:"com.phonepe.app",
    title:"Payment successful",
    text:"Paid ₹1 to SONU KUMAR",
    postTime:now-2000,
    notificationId:"event-sonu-2"
  });
  p2.tx_hash=`${uid}|id|${p2.id}`;
  assert.equal(shouldAlertTransactionEvent({
    tx:p2,uid,sourceKind:"notification",
    beforeIds:new Set([p1.id]),beforeHashes:new Set([p1.tx_hash]),
    baseline,alertedIds,alertedHashes,now
  }).allow,true);

  // Cross-channel fusion: Bank SMS arrives for p1 with UTR and fuses with p1 -> MUST NOT double-alert
  // and MUST preserve nativeNotificationDone/nativeVoiceDone = true!
  const smsForP1=parsePaymentNotice({
    packageName:"com.android.mms",
    title:"Kotak Bank",
    text:"Rs.1.00 debited from A/c XX6548 to SONU KUMAR UPI Ref 535599887766",
    postTime:now-4000,
    notificationId:"sms-sonu-1",
    source:"sms"
  });
  smsForP1.nativeNotificationDone=false;
  smsForP1.nativeVoiceDone=false;
  const accounts={banks:[{id:"b1",bank:"Kotak Mahindra Bank",last4:"6548"}],cards:[]};
  const fused=mergeTransactions([{...p1,accountHint:"6548"}],[smsForP1],accounts);
  assert.equal(fused.length,1);
  assert.equal(fused[0].nativeNotificationDone,true,"Fused payment must preserve nativeNotificationDone=true");
  assert.equal(fused[0].nativeVoiceDone,true,"Fused payment must preserve nativeVoiceDone=true");
  assert.ok((fused[0].mergedIds||[]).includes(p1.id));
  assert.equal(shouldAlertTransactionEvent({
    tx:{...fused[0],tx_hash:`${uid}|1.00|expense|2026-12-21|535599887766`},
    uid,sourceKind:"notification",
    beforeIds:new Set([p1.id]),beforeHashes:new Set([p1.tx_hash]),
    baseline,alertedIds,alertedHashes,now
  }).allow,false,"Fused cross-channel copy of already-alerted payment must never double-alert");
});

test("notification and voice states remain independent in evaluatePaymentAlertPlan and silent channel is used when sound is off",()=>{
  const tx={id:"tx-ind-1",direction:"expense",source:"notification",status:"detected"};
  const pSoundOff=evaluatePaymentAlertPlan({tx,prefs:{lockScreen:true,voice:true,creditSound:true,debitSound:false}});
  assert.equal(pSoundOff.shouldNotify,true);
  assert.equal(pSoundOff.shouldSpeak,false);
  assert.equal(pSoundOff.soundEnabled,false);
  assert.equal(pSoundOff.shouldMarkAlerted,false);

  const pNotifDone=evaluatePaymentAlertPlan({tx,prefs:{lockScreen:true,voice:true,creditSound:true,debitSound:false},priorStatus:{notification:true,voice:false}});
  assert.equal(pNotifDone.shouldNotify,false);
  assert.equal(pNotifDone.shouldSpeak,false);
  assert.equal(pNotifDone.shouldMarkAlerted,true);

  const pSoundOn=evaluatePaymentAlertPlan({tx,prefs:{lockScreen:true,voice:true,creditSound:false,debitSound:true},priorStatus:{notification:true,voice:false}});
  assert.equal(pSoundOn.shouldNotify,false);
  assert.equal(pSoundOn.shouldSpeak,true);
  assert.equal(pSoundOn.soundEnabled,true);
  assert.equal(pSoundOn.shouldMarkAlerted,false);

  const pBothDone=evaluatePaymentAlertPlan({tx,prefs:{lockScreen:true,voice:true,creditSound:false,debitSound:true},priorStatus:{notification:true,voice:true}});
  assert.equal(pBothDone.shouldMarkAlerted,true);
});

test("incoming transaction detected via Android notification and SMS yields one history entry and one alert",()=>{
  const now=Date.UTC(2026,11,21,12,30,0);
  const uid="u-cross";
  const baseline={initializedAt:now-10*60*1000,ids:new Set(),hashes:new Set()};
  const accounts={banks:[{id:"bk1",bank:"Kotak Mahindra Bank",last4:"6548"}],cards:[]};

  // Source 1: bank app notification without UTR (native alert succeeded once).
  const appTx=parsePaymentNotice({
    packageName:"com.kotak.bank",
    title:"Kotak Bank",
    text:"₹1.00 credited to your Kotak Bank A/c XX6548 from TEST SENDER",
    postTime:now-10000,
    notificationId:"app-in-1"
  });
  appTx.tx_hash=`${uid}|id|${appTx.id}`;
  appTx.nativeNotificationDone=true;
  appTx.nativeVoiceDone=true;
  const alertedIds=new Set([appTx.id]),alertedHashes=new Set([appTx.tx_hash]);

  // Source 2: SMS notification arriving 15s later WITH UTR; native cross-source guard marks both done.
  const smsTx=parsePaymentNotice({
    packageName:"com.google.android.apps.messaging",
    title:"VK-KOTAKB",
    text:"Received Rs.1.00 in your Kotak Bank AC 6548 from TEST SENDER UPI Ref 535512345678",
    postTime:now-2000,
    notificationId:"sms-in-1",
    source:"sms"
  });
  smsTx.nativeNotificationDone=true;
  smsTx.nativeVoiceDone=true;

  const merged=mergeTransactions([appTx],[smsTx],accounts);
  assert.equal(merged.length,1,"Transaction history must contain exactly one entry");
  assert.equal(merged[0].reference,"535512345678");
  assert.equal(merged[0].nativeNotificationDone,true);
  assert.equal(merged[0].nativeVoiceDone,true);

  const plan=evaluatePaymentAlertPlan({
    tx:merged[0],
    prefs:{lockScreen:true,voice:true,creditSound:true,debitSound:true}
  });
  assert.equal(plan.shouldNotify,false,"Must not post a second notification");
  assert.equal(plan.shouldSpeak,false,"Must not play a second voice alert");

  const gate=shouldAlertTransactionEvent({
    tx:{...merged[0],tx_hash:`${uid}|1.00|income|2026-12-21|535512345678`},
    uid,sourceKind:"notification",
    beforeIds:new Set([appTx.id]),beforeHashes:new Set([appTx.tx_hash]),
    baseline,alertedIds,alertedHashes,now
  });
  assert.equal(gate.allow,false,"Cross-source merged payment must not re-alert");
});
