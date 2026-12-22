import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as Ledger from "../src/ledger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
const xoraSrc = fs.readFileSync(path.join(root, "src/xora.js"), "utf8");

function extractFunction(src, signature) {
  const start = src.indexOf(signature);
  assert.ok(start >= 0, `Could not find ${signature}`);
  let i = src.indexOf("{", start);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Unclosed block for ${signature}`);
}

function buildHelpers(state = { banks: [], cards: [], transactions: [] }) {
  const fns = [
    "function pad2(n)",
    "function localDateTimeValue(ts)",
    "function parseLocalDateTimeInput(val,nowDate)",
    "function maskedLast4(v)",
    "function resolvedAccountLabel(t)",
    "function accountOptionsHTML()",
    "function seed()"
  ].map(sig => extractFunction(indexHtml, sig)).join("\n");

  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const resolveCardBrand = c => c.brand || "Other/Unknown";

  return new Function("S", "esc", "resolveCardBrand", `${fns} return { pad2, localDateTimeValue, parseLocalDateTimeInput, maskedLast4, resolvedAccountLabel, accountOptionsHTML, seed };`)(
    state,
    esc,
    resolveCardBrand
  );
}

test("Manual tx time: localDateTimeValue uses device local date and time (never UTC or hardcoded 12:00)", () => {
  const h = buildHelpers();
  // 2:30 PM local
  const afternoon = new Date(2026, 11, 22, 14, 30, 0, 0);
  assert.equal(h.localDateTimeValue(afternoon.getTime()), "2026-12-22T14:30");

  // 1:15 AM local (where UTC date would be the previous day in IST +05:30)
  const early = new Date(2026, 11, 22, 1, 15, 0, 0);
  assert.equal(h.localDateTimeValue(early.getTime()), "2026-12-22T01:15");
});

test("Manual tx time: parseLocalDateTimeInput preserves custom time and never hardcodes 12:00 PM", () => {
  const h = buildHelpers();
  const ts = h.parseLocalDateTimeInput("2026-12-22T14:30");
  const d = new Date(ts);
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 11);
  assert.equal(d.getDate(), 22);
  assert.equal(d.getHours(), 14);
  assert.equal(d.getMinutes(), 30);

  // Historical custom date/time preserved
  const hist = new Date(h.parseLocalDateTimeInput("2025-03-10T09:05"));
  assert.equal(hist.getFullYear(), 2025);
  assert.equal(hist.getMonth(), 2);
  assert.equal(hist.getDate(), 10);
  assert.equal(hist.getHours(), 9);
  assert.equal(hist.getMinutes(), 5);

  // Future custom date/time preserved
  const future = new Date(h.parseLocalDateTimeInput("2027-01-05T19:45"));
  assert.equal(future.getFullYear(), 2027);
  assert.equal(future.getHours(), 19);
  assert.equal(future.getMinutes(), 45);

  // Date-only fallback uses provided local current time, never 12:00
  const nowRef = new Date(2026, 11, 22, 13, 58, 0, 0);
  const dateOnly = new Date(h.parseLocalDateTimeInput("2026-12-20", nowRef));
  assert.equal(dateOnly.getDate(), 20);
  assert.equal(dateOnly.getHours(), 13);
  assert.equal(dateOnly.getMinutes(), 58);

  // Manual form source must never contain hardcoded T12:00:00
  const manualSrc = extractFunction(indexHtml, "function manualTxForm()");
  assert.ok(!manualSrc.includes("T12:00:00"), "manualTxForm must never hardcode 12:00 PM");
  assert.ok(manualSrc.includes('type="datetime-local"'), "manualTxForm must use datetime-local on #tx-date");
  assert.ok(!manualSrc.includes("toISOString().slice(0,10)"), "manualTxForm must not use UTC date string");
});

test("Manual tx UI: ONLY ONE new Bank/Card field (#tx-account) is added to existing manualTxForm", () => {
  const manualSrc = extractFunction(indexHtml, "function manualTxForm()");
  const fields = manualSrc.match(/<label class="fld">/g) || [];
  // Previously 7 label.fld fields (amount, name, category, method, date, ref, note) -> now 8 (with #tx-account)
  assert.equal(fields.length, 8, "manualTxForm must have exactly 8 fields (original 7 + 1 new account field)");
  assert.ok(manualSrc.includes('id="tx-account"'));
  assert.ok(manualSrc.includes("Paid from (Bank / Card)"));
  assert.ok(manualSrc.includes("Received into (Bank / Card)"));
  assert.ok(manualSrc.includes("accountRefType"));
  assert.ok(manualSrc.includes("accountRefId"));
});

test("Manual tx edit: editing an existing transaction never resets its original timestamp", () => {
  const editSrc = extractFunction(indexHtml, "function txEdit(id)");
  assert.ok(!editSrc.includes("timestamp"), "txEdit must preserve original transaction timestamp untouched");
});

test("Manual tx account selector: lists Bank, Debit Card, Credit Card & Unlinked with masked last 4 only", () => {
  const state = {
    banks: [{ id: "b1", bank: "Kotak Mahindra Bank", kind: "Savings", acc: "9988776655446548", last4: "6548" }],
    cards: [
      { id: "c1", brand: "Visa", type: "Debit", num: "4111222233334321", last4: "4321", cvv: "741" },
      { id: "c2", brand: "RuPay", type: "Credit", num: "6521000011119876", last4: "9876", cvv: "852" }
    ],
    transactions: []
  };
  const h = buildHelpers(state);
  const html = h.accountOptionsHTML();

  assert.ok(html.includes('value="unlinked">Cash / Other (Unlinked)</option>'));
  assert.ok(html.includes('value="bank:b1">Kotak Mahindra Bank (Savings) · •••• 6548</option>'));
  assert.ok(html.includes('value="card:c1">Visa Debit Card · •••• 4321</option>'));
  assert.ok(html.includes('value="card:c2">RuPay Credit Card · •••• 9876</option>'));

  // STRICT masking: never expose full PAN, full bank account, or CVV
  assert.ok(!html.includes("9988776655446548"));
  assert.ok(!html.includes("4111222233334321"));
  assert.ok(!html.includes("6521000011119876"));
  assert.ok(!html.includes("741"));
  assert.ok(!html.includes("852"));
});

test("Manual tx account selector: empty saved accounts allows safe unlinked transaction", () => {
  const h = buildHelpers({ banks: [], cards: [], transactions: [] });
  const html = h.accountOptionsHTML();
  assert.equal(html, '<option value="unlinked">Cash / Other (Unlinked)</option>');
});

test("Manual tx account reference: stays stable if bank/card display name changes and never double-counts in Ledger", () => {
  const state = {
    banks: [{ id: "b1", bank: "Kotak Mahindra Bank", kind: "Savings", last4: "6548" }],
    cards: [{ id: "c1", brand: "Visa", type: "Debit", last4: "4321" }],
    transactions: []
  };
  const h = buildHelpers(state);
  const tx1 = {
    id: "manual:1",
    amount: 500,
    direction: "expense",
    accountRefType: "bank",
    accountRefId: "b1",
    accountHint: "6548",
    account: "Kotak Mahindra Bank · •••• 6548",
    timestamp: Date.now()
  };
  const tx2 = {
    id: "manual:2",
    amount: 1200,
    direction: "income",
    accountRefType: "bank",
    accountRefId: "b1",
    accountHint: "6548",
    account: "Kotak Old Name · •••• 6548",
    timestamp: Date.now()
  };
  assert.equal(h.resolvedAccountLabel(tx1), "Kotak Mahindra Bank · •••• 6548");

  // Rename bank display name
  state.banks[0].bank = "Kotak 811 Primary";
  assert.equal(h.resolvedAccountLabel(tx1), "Kotak 811 Primary · •••• 6548");
  assert.equal(h.resolvedAccountLabel(tx2), "Kotak 811 Primary · •••• 6548");

  // Ledger groups both under stable key "bank:b1"
  const grouped = Ledger.byAccount([tx1, tx2]);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].account, "bank:b1");
  assert.equal(grouped[0].expense, 500);
  assert.equal(grouped[0].income, 1200);
  assert.equal(grouped[0].count, 2);
});

test("Report page displays transaction date & time accurately", () => {
  const repSrc = extractFunction(indexHtml, "function reportPageHTML()");
  assert.ok(repSrc.includes("toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',hour12:true})"));
});

test("Zero demo data policy: fresh state, empty Home/Reports, and Xora context contain zero fake financial data", () => {
  const h = buildHelpers();
  const fresh = h.seed();
  assert.deepEqual(fresh.cards, []);
  assert.deepEqual(fresh.banks, []);
  assert.deepEqual(fresh.transactions, []);

  assert.ok(indexHtml.includes("No transactions yet. Add one manually or enable payment notifications."));
  assert.ok(indexHtml.includes("No expenses in this date range."));
  assert.ok(indexHtml.includes("No transactions for this date range."));

  // Verify Xora context() reads live XApp.get() with no synthetic fallback arrays
  const ctxSrc = extractFunction(xoraSrc, "function context()");
  assert.ok(ctxSrc.includes("window.XApp?.get?.()"));
  const origWindow = globalThis.window;
  globalThis.window = { XApp: { get: () => fresh } };
  try {
    const ctx = new Function(`${ctxSrc} return context();`)();
    assert.deepEqual(ctx.transactions, []);
    assert.deepEqual(ctx.cards, []);
    assert.deepEqual(ctx.banks, []);
  } finally {
    globalThis.window = origWindow;
  }
});
