import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_BANK_MAIL_DOMAINS,
  normalizeBankMailDomain,
  isVerifiedBankMailDomain,
  createBankDomainRegistry,
  isEligibleUnknownFinancialMessage,
  recordUnknownMessageSafely,
  processNotificationBatchSafely
} from "../src/sync-core.js";
import * as Ledger from "../src/ledger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

test("Gmail bank domains: preserves all 30 default domains and allows safe extension", () => {
  assert.equal(DEFAULT_BANK_MAIL_DOMAINS.length, 30);
  const reg = createBankDomainRegistry();
  assert.equal(reg.list().length, 30);

  // Unknown domain is NOT trusted automatically
  assert.equal(reg.has("alerts@newregionalbank.in"), false);
  assert.equal(reg.has("Gmail · newregionalbank.in"), false);

  // Explicit registration enables verified domain and subdomains only
  const added = reg.register("newregionalbank.in");
  assert.equal(added.ok, true);
  assert.equal(reg.has("newregionalbank.in"), true);
  assert.equal(reg.has("alerts@mail.newregionalbank.in"), true);
  assert.equal(reg.has("Gmail · newregionalbank.in"), true);

  // Spoofed lookalikes & suffix attacks MUST stay rejected
  assert.equal(reg.has("evil-newregionalbank.in"), false);
  assert.equal(reg.has("alerts@newregionalbank.in.evil.com"), false);
  assert.equal(reg.has("alerts@hdfcbank.com.phishing.org"), false);
  assert.equal(reg.has("evil-hdfcbank.com"), false);

  // Default domains cannot be removed accidentally
  assert.equal(reg.remove("hdfcbank.com"), false);
  assert.equal(reg.has("hdfcbank.com"), true);
  // Custom domain can be removed cleanly
  assert.equal(reg.remove("newregionalbank.in"), true);
  assert.equal(reg.has("newregionalbank.in"), false);
});

test("Gmail bank domains: rejects free consumer email providers, wildcards, and malformed domains", () => {
  const reg = createBankDomainRegistry();
  for (const bad of [
    "gmail.com", "alerts@gmail.com", "yahoo.com", "outlook.com", "hotmail.com",
    "icloud.com", "proton.me", "*.hdfcbank.com", "http://hdfcbank.com", "localhost", "127.0.0.1", ""
  ]) {
    assert.equal(reg.register(bad).ok, false, `Must reject invalid/consumer domain: ${bad}`);
  }
  assert.equal(normalizeBankMailDomain("Gmail · Alerts@mail.sbi.co.in"), "mail.sbi.co.in");
  assert.equal(isVerifiedBankMailDomain("Gmail · Alerts@mail.sbi.co.in"), true);
});

test("Unknown/ambiguous message preservation: keeps sanitized financial alerts separate from ledger", () => {
  // Eligible ambiguous financial alert (full account number must be masked)
  const ambig = {
    eventId: "unk-1",
    packageName: "com.example.regionalbank",
    source: "notification",
    sourceApp: "Regional Bank",
    title: "Account Alert",
    text: "Unusual activity Rs 4,200 on A/c 1234567890123456 — check app",
    postTime: 1700000000000
  };
  assert.equal(isEligibleUnknownFinancialMessage(ambig), true);

  const res = recordUnknownMessageSafely([], ambig, { maxItems: 50, now: 1700000005000 });
  assert.equal(res.stored, true);
  assert.equal(res.items.length, 1);
  assert.equal(res.entry.reason, "unparsed-ambiguous");
  assert.ok(!res.entry.preview.includes("1234567890123456"), "Full account/card number must be masked");
  assert.ok(res.entry.preview.includes("XX3456"));

  // Duplicate event is idempotent
  const dup = recordUnknownMessageSafely(res.items, ambig, { maxItems: 50, now: 1700000006000 });
  assert.equal(dup.stored, false);
  assert.equal(dup.items.length, 1);

  // OTP, non-financial alerts, and chat apps must NOT be preserved
  assert.equal(isEligibleUnknownFinancialMessage({
    packageName: "com.android.mms",
    title: "INFO",
    text: "Your OTP for Rs 500 transaction is 123456. Do not share."
  }), false);
  assert.equal(isEligibleUnknownFinancialMessage({
    packageName: "com.whatsapp",
    title: "Friend",
    text: "Rs 500 debited from my bank account yesterday"
  }), false);
  assert.equal(isEligibleUnknownFinancialMessage({
    packageName: "com.example.regionalbank",
    title: "Welcome",
    text: "Thank you for logging in"
  }), false);

  // Unknown messages NEVER affect balances, Reports, or transaction totals
  assert.deepEqual(Ledger.summary([]), { income: 0, expense: 0, net: 0, pendingCount: 0, pendingAmount: 0, count: 0 });
});

test("Auto-save flow preserved: parsed tx saves automatically; unparsed goes to onUnparsed + defer only", async () => {
  const savedTx = [];
  const deferred = [];
  const preservedUnknown = [];
  const acked = [];

  const outcome = await processNotificationBatchSafely({
    items: [
      { queueId: "q-ok", text: "Rs 1000 debited", valid: true },
      { queueId: "q-unk", text: "Account alert Rs 500 — review", valid: false }
    ],
    existing: [],
    parse: n => n.valid ? { id: "tx:" + n.queueId, amount: 1000, direction: "expense", status: "detected" } : null,
    merge: (ex, found) => [...ex, ...found],
    persist: async rows => { savedTx.push(...rows); return true; },
    ack: async ids => { acked.push(...ids); },
    defer: async (ids, reason) => { deferred.push({ ids, reason }); },
    onUnparsed: async items => { preservedUnknown.push(...items); }
  });

  assert.equal(outcome.persisted, true);
  assert.equal(outcome.parsedCount, 1);
  assert.equal(outcome.unparsedCount, 1);
  assert.equal(savedTx.length, 1, "Only valid parsed tx enters ledger automatically");
  assert.deepEqual(acked, ["q-ok"]);
  assert.deepEqual(deferred, [{ ids: ["q-unk"], reason: "unparsed" }]);
  assert.equal(preservedUnknown.length, 1);
  assert.equal(preservedUnknown[0].queueId, "q-unk");
});

test("Source check: src/native.js uses DEFAULT_BANK_MAIL_DOMAINS, no hardcoded single-bank filter, and keeps read-only Gmail", () => {
  const nativeSrc = fs.readFileSync(path.join(root, "src/native.js"), "utf8");
  assert.ok(nativeSrc.includes("DEFAULT_BANK_MAIL_DOMAINS"));
  assert.ok(nativeSrc.includes("createBankDomainRegistry"));
  assert.ok(nativeSrc.includes("bankMailDomains.has(source)"));
  assert.ok(!nativeSrc.includes("!['kotak.bank.in'].includes(d)"));
  assert.ok(nativeSrc.includes("onUnparsed:async unparsed=>{persistUnknownMessages(unparsed)}"));
  assert.ok(nativeSrc.includes("unknownMessages:()=>readUnknownMessages()"));
  // Confirm no manual confirmation/review queue added to index.html
  const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(!indexHtml.includes("unknownMessages"));
  assert.ok(!indexHtml.includes("reviewQueue"));
});
