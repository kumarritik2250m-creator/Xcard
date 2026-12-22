import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  bankKey,
  bankDisplayName,
  registerBank,
  channelOf,
  isExcludedChatApp,
  isSmsSenderHeader,
  extractAccountSuffix,
  parsePaymentNotice,
  parsePaymentText,
  mergeTransactions,
  isAtmCrossSourceMatch,
  summarize
} from "../src/payment-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const BASE_TS = new Date(2026, 11, 22, 15, 10, 0, 0).getTime();

test("Universal banks: recognizes major, SFB, global banks & DLT SMS headers", () => {
  const cases = [
    ["AD-HDFCBK", "hdfc", "HDFC Bank"],
    ["VK-ICICIB", "icici", "ICICI Bank"],
    ["VM-SBIINB", "sbi", "State Bank of India"],
    ["JD-SBISMS", "sbi", "State Bank of India"],
    ["AX-AXISBK", "axis", "Axis Bank"],
    ["TM-PNBSMS", "pnb", "Punjab National Bank"],
    ["BZ-BOIIND", "boi", "Bank of India"],
    ["JD-BOBTXN", "bob", "Bank of Baroda"],
    ["VK-CANBNK", "canara", "Canara Bank"],
    ["AX-UBOI", "union", "Union Bank of India"],
    ["JM-IDFCCB", "idfc", "IDFC FIRST Bank"],
    ["VK-YESBNK", "yes", "YES BANK"],
    ["VK-INDUSB", "indusind", "IndusInd Bank"],
    ["VK-FEDBNK", "federal", "Federal Bank"],
    ["VK-IDBIBN", "idbi", "IDBI Bank"],
    ["VK-BNDNBK", "bandhan", "Bandhan Bank"],
    ["VK-RBLBNK", "rbl", "RBL Bank"],
    ["VK-AUBL", "au", "AU Small Finance Bank"],
    ["VK-INDBNK", "indian", "Indian Bank"],
    ["VK-CENTBK", "central", "Central Bank of India"],
    ["VK-UCOBNK", "uco", "UCO Bank"],
    ["IOB SMS alert", "iob", "Indian Overseas Bank"],
    ["IPPB debit alert", "ippb", "India Post Payments Bank"],
    ["Airtel Payments Bank alert", "airtel", "Airtel Payments Bank"],
    ["DBS Bank debit alert", "dbs", "DBS Bank"],
    ["HSBC Bank credit alert", "hsbc", "HSBC Bank"],
    ["Standard Chartered Bank alert", "scb", "Standard Chartered Bank"],
    ["Karnataka Bank alert", "karnataka", "Karnataka Bank"],
    ["Sunrise Co-op Bank alert", "sunrise-co-op-bank", "Sunrise Co-op Bank"]
  ];
  for (const [input, expectedKey, expectedLabel] of cases) {
    const k = bankKey(input);
    assert.equal(k, expectedKey, `bankKey failed for "${input}"`);
    assert.equal(bankDisplayName(k), expectedLabel, `bankDisplayName failed for "${k}"`);
  }
  // Generic stopwords must never become fake bank identities
  assert.equal(bankKey("Your Bank account debited"), "");
  assert.equal(bankKey("Mobile Bank transfer"), "");
  assert.equal(bankKey("Net Bank login"), "");
});

test("Universal banks: registerBank() allows extending registry without modifying parser", () => {
  assert.equal(registerBank({ key: "meridian", label: "Meridian Trust Bank", pattern: /meridian\s*trust|\bmerbnk\b/i }), true);
  assert.equal(bankKey("VK-MERBNK"), "meridian");
  assert.equal(bankDisplayName("meridian"), "Meridian Trust Bank");
});

test("Universal SMS headers & channel detection across DLT sender codes", () => {
  for (const h of ["AD-HDFCBK", "VK-ICICIB", "VM-SBIINB-S", "JD-BOBTXN", "VK-RBLBNK"]) {
    assert.equal(isSmsSenderHeader(h), true, `Expected SMS header: ${h}`);
  }
  assert.equal(isSmsSenderHeader("HDFC Bank"), false);
  assert.equal(isSmsSenderHeader("Payment alert"), false);

  const tx = parsePaymentNotice({
    packageName: "com.oem.customtext",
    title: "AD-HDFCBK",
    text: "Rs.1,200.00 debited from A/c XX4321 via UPI Ref 998877665544",
    postTime: BASE_TS
  });
  assert.ok(tx, "DLT header SMS from custom SMS app must parse");
  assert.equal(tx.bankKey, "hdfc");
  assert.equal(tx.sender, "AD-HDFCBK");
  assert.equal(channelOf(tx), "sms");
});

test("Universal masked account and card suffix extraction formats", () => {
  const formats = [
    ["debited from A/c XX1234", "1234"],
    ["credited to A/cXX0482", "0482"],
    ["spent on Acct *5678", "5678"],
    ["withdrawn using card ending 4321", "4321"],
    ["transferred to Sunrise Co-op Bank-9012", "9012"],
    ["debited from Karnataka Bank AC 6789", "6789"],
    ["paid via account XXXXXXXX3456", "3456"],
    ["HDFC Bank - 8899 debited", "8899"]
  ];
  for (const [text, expected] of formats) {
    assert.equal(extractAccountSuffix(text), expected, `Suffix failed for "${text}"`);
  }
  // Bare amount or unmasked small number must not be mistaken for an account suffix
  assert.equal(extractAccountSuffix("Rs 5000 debited from a/c 5000"), "");
});

test("Universal package gate: accepts abbreviated/unknown banking apps ONLY with strong evidence", () => {
  // Valid structured alerts from unknown/abbreviated packages -> accepted
  const finApp = parsePaymentNotice({
    packageName: "com.example.finmobile",
    title: "Transaction Alert",
    text: "INR 2,500.00 debited from your A/c XX7788 via ATM at MG Road",
    postTime: BASE_TS
  });
  assert.ok(finApp, "Abbreviated finance app with masked suffix must parse");
  assert.equal(finApp.amount, 2500);
  assert.equal(finApp.accountHint, "7788");

  const coopApp = parsePaymentNotice({
    packageName: "org.coopbank.app",
    title: "Debit Alert",
    text: "Rs.800.00 debited from Sunrise Co-op Bank A/c XX3344 Ref 123456789012",
    postTime: BASE_TS
  });
  assert.ok(coopApp, "Unlisted coop banking app must parse");
  assert.equal(coopApp.bankKey, "sunrise-co-op-bank");
  assert.equal(coopApp.accountHint, "3344");

  // Vague message from unknown app (no suffix, no ref, no bank) -> rejected (null)
  const vague = parsePaymentNotice({
    packageName: "com.random.utility",
    title: "Alert",
    text: "Rs 500 paid",
    postTime: BASE_TS
  });
  assert.equal(vague, null, "Ambiguous message from unknown app must return null");
});

test("Chat, social, browser & email apps are STRICTLY rejected even with verbatim bank text", () => {
  const blockedPkgs = [
    "com.whatsapp",
    "com.whatsapp.w4b",
    "org.telegram.messenger",
    "com.instagram.android",
    "com.facebook.orca",
    "com.discord",
    "com.slack",
    "com.android.chrome",
    "com.google.android.youtube",
    "com.google.android.gm"
  ];
  for (const pkg of blockedPkgs) {
    assert.equal(isExcludedChatApp(pkg), true, `Should exclude ${pkg}`);
    const r1 = parsePaymentNotice({
      packageName: pkg,
      title: "HDFC Bank",
      text: "Rs.9,500.00 debited from A/c XX6548 via ATM Ref 112233445566",
      postTime: BASE_TS,
      source: "notification"
    });
    assert.equal(r1, null, `Notification from ${pkg} must be rejected`);
    const r2 = parsePaymentText(
      "Rs.9,500.00 debited from A/c XX6548 via ATM Ref 112233445566",
      { packageName: pkg, source: "notification", postTime: BASE_TS }
    );
    assert.equal(r2, null, `parsePaymentText from ${pkg} must be rejected`);
  }
});

test("Universal ATM cross-source deduplication works across multiple banks & never merges different banks", () => {
  const banks = [
    { name: "HDFC Bank", header: "AD-HDFCBK", pkg: "com.example.hdfcmobile", key: "hdfc", loc: "Indiranagar", suffix: "1122", amt: 5000 },
    { name: "State Bank of India", header: "VM-SBIINB", pkg: "com.example.yonopay", key: "sbi", loc: "Connaught Place", suffix: "3344", amt: 5000 },
    { name: "ICICI Bank", header: "VK-ICICIB", pkg: "com.example.imob", key: "icici", loc: "Bandra West", suffix: "5566", amt: 5000 },
    { name: "RBL Bank", header: "VK-RBLBNK", pkg: "com.example.rblapp", key: "rbl", loc: "Salt Lake", suffix: "7788", amt: 5000 },
    { name: "Sunrise Co-op Bank", header: "VK-SUNCO", pkg: "org.coopbank.app", key: "sunrise-co-op-bank", loc: "Station Road", suffix: "9900", amt: 5000 }
  ];

  // 1) Each bank merges SMS + Notification into 1 transaction (testing both SMS-first and Notif-first)
  const allSeparate = [];
  for (let i = 0; i < banks.length; i++) {
    const b = banks[i];
    const sms = parsePaymentNotice({
      packageName: "com.android.mms",
      title: b.header,
      text: `Rs.${b.amt} debited from ${b.name} via ATM at ${b.loc} on 22-Dec-26`,
      source: "sms",
      sourceApp: b.header,
      postTime: BASE_TS,
      notificationId: `sms-${b.key}`
    });
    const notif = parsePaymentNotice({
      packageName: b.pkg,
      title: b.name,
      text: `ATM withdrawal of Rs ${b.amt} from A/c XX${b.suffix}`,
      source: "notification",
      sourceApp: b.name,
      postTime: BASE_TS + 20000,
      notificationId: `notif-${b.key}`
    });
    assert.ok(sms && notif, `Both SMS and notif must parse for ${b.name}`);
    assert.equal(sms.bankKey, b.key);
    assert.equal(notif.bankKey, b.key);

    const merged = i % 2 === 0
      ? mergeTransactions([sms], [notif], { banks: [], cards: [] })
      : mergeTransactions([notif], [sms], { banks: [], cards: [] });
    assert.equal(merged.length, 1, `Expected single merged ATM tx for ${b.name}`);
    assert.equal(merged[0].atmLocation, b.loc);
    assert.equal(merged[0].accountHint, b.suffix);
    assert.equal(merged[0].sourceRefs.length, 2);
    allSeparate.push(merged[0]);
  }

  // 2) Cross-bank: all 5 banks had ₹5,000 ATM withdrawal at the SAME time -> must remain 5 separate transactions!
  assert.equal(isAtmCrossSourceMatch(allSeparate[0], allSeparate[1]), false);
  const combined = mergeTransactions(allSeparate.slice(0, 1), allSeparate.slice(1));
  assert.equal(combined.length, 5, "Identical ₹5,000 ATM withdrawals from 5 different banks must never merge");
  assert.equal(summarize(combined).expense, 25000);
});

test("Unknown or ambiguous messages return null and never create fake transactions", () => {
  const garbage = [
    { packageName: "com.android.mms", title: "ALERT", text: "Your OTP for login is 482910. Do not share." },
    { packageName: "com.android.mms", title: "INFO", text: "Statement for December is ready to view." },
    { packageName: "com.android.mms", title: "OFFER", text: "Get pre-approved loan up to Rs 5,00,000! Apply now." },
    { packageName: "com.example.finmobile", title: "Update", text: "Welcome to our updated mobile experience" },
    { packageName: "com.example.finmobile", title: "Reminder", text: "Rs 1,500 bill due on 28-Dec. Pay now." },
    { packageName: "com.example.finmobile", title: "Alert", text: "Payment of Rs 900 failed due to insufficient balance" }
  ];
  for (const g of garbage) {
    assert.equal(parsePaymentNotice({ ...g, postTime: BASE_TS }), null, `Must return null for: ${g.text}`);
  }
});

test("Java parity: listener excludes chat apps, supports generic banking/SMS packages & DLT headers", () => {
  const guardSrc = fs.readFileSync(
    path.join(root, "plugins/xcard-notification-reader/android/src/main/java/com/xcard/notificationreader/XcardAlertGuard.java"),
    "utf8"
  );
  const listenerSrc = fs.readFileSync(
    path.join(root, "plugins/xcard-notification-reader/android/src/main/java/com/xcard/notificationreader/XcardNotificationListener.java"),
    "utf8"
  );
  const parserSrc = fs.readFileSync(
    path.join(root, "plugins/xcard-notification-reader/android/src/main/java/com/xcard/notificationreader/XcardPaymentParser.java"),
    "utf8"
  );
  assert.ok(guardSrc.includes("isExcludedChatApp"));
  assert.ok(guardSrc.includes("isSmsHeader"));
  assert.ok(listenerSrc.includes("XcardAlertGuard.isExcludedChatApp(pkg)"));
  assert.ok(listenerSrc.includes("hasStrongEvidence"));
  assert.ok(parserSrc.includes("GENERIC_BANK_NAME"));
  assert.ok(parserSrc.includes("hdfcbk") && parserSrc.includes("rblbnk") && parserSrc.includes("ucobnk"));
});
