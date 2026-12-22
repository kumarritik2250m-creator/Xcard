import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  parsePaymentText,
  mergeTransactions,
  isAtmCrossSourceMatch,
  ATM_MATCH_WINDOW_MS,
  summarize
} from "../src/payment-engine.js";
import * as Ledger from "../src/ledger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const BASE_TS = new Date(2026, 11, 22, 13, 4, 0, 0).getTime(); // 22 Dec 2026, 1:04 PM local

function makeKotakSms(overrides = {}) {
  const base = parsePaymentText(
    "Rs.9,500.00 debited from Kotak Bank via ATM at Remba Giridih on 22-Dec-26",
    {
      source: "sms",
      sourceApp: "com.google.android.apps.messaging",
      postTime: BASE_TS,
      notificationId: "sms-kotak-atm-1"
    }
  );
  assert.ok(base, "Kotak ATM SMS must parse");
  return {
    ...base,
    originalText: "Rs.9,500.00 debited from Kotak Bank via ATM at Remba Giridih on 22-Dec-26",
    ...overrides
  };
}

function makeKotakNotif(overrides = {}) {
  const base = parsePaymentText(
    "ATM withdrawal of Rs 9,500 from A/c XX6548",
    {
      packageName: "com.kotak.bank.mobile",
      source: "notification",
      sourceApp: "Kotak",
      postTime: BASE_TS + 15000,
      notificationId: "notif-kotak-atm-1"
    }
  );
  assert.ok(base, "Kotak ATM notification must parse");
  return {
    ...base,
    bankKey: "kotak",
    bankName: "Kotak Mahindra Bank",
    originalText: "ATM withdrawal of Rs 9,500 from A/c XX6548",
    ...overrides
  };
}

test("ATM dedupe: SMS first, Notification later merges into one transaction preserving location, suffix & both sourceRefs", () => {
  const sms = makeKotakSms();
  const notif = makeKotakNotif();
  const accounts = { banks: [], cards: [] }; // even with 0 saved accounts!

  const merged = mergeTransactions([sms], [notif], accounts);
  assert.equal(merged.length, 1);
  const tx = merged[0];
  assert.equal(tx.amount, 9500);
  assert.equal(tx.direction, "expense");
  assert.equal(tx.bankKey, "kotak");
  assert.equal(tx.accountHint, "6548");
  assert.equal(tx.atmLocation, "Remba Giridih");
  assert.equal(tx.counterparty, "Remba Giridih");
  assert.deepEqual([...tx.channels].sort(), ["app", "sms"]);
  assert.equal(tx.sourceRefs.length, 2);
  assert.deepEqual(tx.sourceRefs.map(r => r.channel).sort(), ["app", "sms"]);
  assert.deepEqual(summarize(merged), { income: 0, expense: 9500 });
  assert.equal(Ledger.summary(merged).expense, 9500);
});

test("ATM dedupe: Notification first, SMS later produces one transaction with SMS location preserved", () => {
  const notif = makeKotakNotif();
  const sms = makeKotakSms();
  const accounts = {
    banks: [{ id: "b1", bank: "Kotak Mahindra Bank", last4: "6548" }],
    cards: [{ id: "c1", brand: "Visa", type: "Debit", bank: "Kotak Mahindra Bank", last4: "1234" }]
  };

  const merged = mergeTransactions([notif], [sms], accounts);
  assert.equal(merged.length, 1);
  const tx = merged[0];
  assert.equal(tx.atmLocation, "Remba Giridih");
  assert.equal(tx.counterparty, "Remba Giridih");
  assert.equal(tx.accountHint, "6548");
  assert.equal(tx.sourceRefs.length, 2);
  assert.equal(tx.sources.length, 2);
  assert.equal(summarize(merged).expense, 9500);
});

test("ATM dedupe: works without accounts arg (accounts = null) when incoming arrives", () => {
  const merged = mergeTransactions([makeKotakSms()], [makeKotakNotif()]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].atmLocation, "Remba Giridih");
  assert.equal(merged[0].accountHint, "6548");
});

test("ATM dedupe: repeated deliveries of SMS or Notification stay idempotent (single transaction)", () => {
  const sms = makeKotakSms();
  const notif = makeKotakNotif();
  let rows = mergeTransactions([], [sms]);
  rows = mergeTransactions(rows, [notif]);
  rows = mergeTransactions(rows, [sms, notif]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].sourceRefs.length, 2);
  assert.equal(summarize(rows).expense, 9500);
});

test("ATM dedupe: delayed notification within 5 minutes merges; beyond 5 minutes stays separate", () => {
  assert.equal(ATM_MATCH_WINDOW_MS, 5 * 60 * 1000);
  const sms = makeKotakSms();
  const delayedInWindow = makeKotakNotif({
    id: "notif-delayed-in",
    timestamp: BASE_TS + 4 * 60 * 1000 + 30 * 1000
  });
  assert.equal(mergeTransactions([sms], [delayedInWindow]).length, 1);

  const delayedOutWindow = makeKotakNotif({
    id: "notif-delayed-out",
    timestamp: BASE_TS + 6 * 60 * 1000
  });
  assert.equal(mergeTransactions([sms], [delayedOutWindow]).length, 2);
});

test("ATM dedupe: genuinely different same-amount withdrawals stay separate", () => {
  // 1) Same channel (two SMS withdrawals)
  const sms1 = makeKotakSms({ id: "sms-1", timestamp: BASE_TS });
  const sms2 = makeKotakSms({ id: "sms-2", timestamp: BASE_TS + 60 * 1000 });
  assert.equal(mergeTransactions([sms1], [sms2]).length, 2);

  // 2) Conflicting UTR/references
  const withRefA = makeKotakSms({ id: "sms-ref-a", reference: "600011112222" });
  const withRefB = makeKotakNotif({ id: "notif-ref-b", reference: "600033334444" });
  assert.equal(mergeTransactions([withRefA], [withRefB]).length, 2);

  // 3) Conflicting ATM IDs
  const atmA = makeKotakSms({ id: "sms-atm-a", atmId: "KTK0012" });
  const atmB = makeKotakNotif({ id: "notif-atm-b", atmId: "KTK9988" });
  assert.equal(mergeTransactions([atmA], [atmB]).length, 2);

  // 4) Different local calendar dates (even across midnight within 5 min!)
  const lateNight = new Date(2026, 11, 21, 23, 58, 0, 0).getTime();
  const afterMidnight = new Date(2026, 11, 22, 0, 1, 0, 0).getTime();
  const d1 = makeKotakSms({ id: "sms-day1", timestamp: lateNight });
  const d2 = makeKotakNotif({ id: "notif-day2", timestamp: afterMidnight });
  assert.equal(isAtmCrossSourceMatch(d1, d2), false);
  assert.equal(mergeTransactions([d1], [d2]).length, 2);
});

test("ATM dedupe: different banks with same amount and time are never merged", () => {
  const kotakSms = makeKotakSms();
  const hdfcNotif = makeKotakNotif({
    id: "notif-hdfc-atm-1",
    bankKey: "hdfc",
    bankName: "HDFC Bank",
    sourceApp: "com.snapwork.hdfc",
    originalText: "ATM withdrawal of Rs 9,500 from A/c XX6548"
  });
  assert.equal(isAtmCrossSourceMatch(kotakSms, hdfcNotif), false);
  assert.equal(mergeTransactions([kotakSms], [hdfcNotif]).length, 2);
});

test("ATM dedupe: pre-existing historical ATM rows are NOT rewritten when no incoming match arrives", () => {
  const sms = makeKotakSms({ id: "hist-sms-1" });
  const notif = makeKotakNotif({ id: "hist-notif-1" });
  const manual = {
    id: "manual:999",
    amount: 250,
    direction: "expense",
    counterparty: "Tea",
    source: "manual",
    timestamp: BASE_TS + 10000
  };
  const result = mergeTransactions([sms, notif], [manual], { banks: [], cards: [] });
  assert.equal(result.length, 3, "Historical ATM records must remain untouched");
});

test("ATM dedupe: Gmail and manual deduplication compatibility preserved", () => {
  const gmailTx = {
    id: "gmail:1",
    source: "gmail",
    sourceApp: "kotak.bank.in",
    bankKey: "kotak",
    bankName: "Kotak Mahindra Bank",
    accountHint: "6548",
    type: "atm",
    direction: "expense",
    amount: 9500,
    amountMinor: 950000,
    reference: "ATMREF123456",
    timestamp: BASE_TS
  };
  const manualTx = {
    id: "manual:1",
    source: "manual",
    sourceApp: "Manual",
    direction: "expense",
    amount: 9500,
    amountMinor: 950000,
    bankKey: "kotak",
    type: "atm",
    timestamp: BASE_TS
  };
  const sms = makeKotakSms({ reference: "ATMREF123456" });
  // Gmail matches SMS via reference as before
  assert.equal(mergeTransactions([gmailTx], [sms]).length, 1);
  // Separate manual entry without reference stays distinct from Gmail
  assert.equal(mergeTransactions([gmailTx], [manualTx]).length, 2);
  // Manual entry with identical reference deduplicates as before
  assert.equal(mergeTransactions([gmailTx], [{ ...manualTx, reference: "ATMREF123456" }]).length, 1);
});

test("ATM dedupe: native Java guard keeps 5-min ATM window, .sms detection, and same-day check", () => {
  const guardSrc = fs.readFileSync(
    path.join(root, "plugins/xcard-notification-reader/android/src/main/java/com/xcard/notificationreader/XcardAlertGuard.java"),
    "utf8"
  );
  const storeSrc = fs.readFileSync(
    path.join(root, "plugins/xcard-notification-reader/android/src/main/java/com/xcard/notificationreader/XcardNotificationStore.java"),
    "utf8"
  );
  assert.ok(guardSrc.includes("ATM_CROSS_SOURCE_WINDOW_MS = 5L * 60L * 1000L"));
  assert.ok(guardSrc.includes('p.contains(".sms")'));
  assert.ok(guardSrc.includes("isSameLocalDay"));
  assert.ok(guardSrc.includes("isAtmCrossSourceMatch"));
  assert.ok(storeSrc.includes("ATM_CROSS_SOURCE_WINDOW_MS"));
});
