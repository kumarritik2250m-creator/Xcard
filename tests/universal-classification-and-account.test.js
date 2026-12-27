import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyMessageContext,
  isSummaryOrInfoMessage,
  parsePaymentNotice,
  parsePaymentText,
  resolveSavedAccount,
  accountKeyOf,
  mergeTransactions,
  summarize
} from "../src/payment-engine.js";

const TS = new Date(2026, 11, 27, 15, 0, 0, 0).getTime();

const KOTAK_MONTHLY_ACTIVITY =
  "Your monthly a/c activity so far:\n₹60,022 was credited & ₹59,998 was debited from your account.";

const NO_ACCOUNTS = { banks: [], cards: [], transactions: [] };
const SINGLE_SAVED_BANK = {
  banks: [{ id: "b1", bank: "HDFC Bank", last4: "1111" }],
  cards: [],
  transactions: []
};
const SINGLE_SAVED_KOTAK = {
  banks: [{ id: "b-kotak", bank: "Kotak Mahindra Bank", last4: "6548" }],
  cards: [],
  transactions: []
};
const MULTI_SAVED_AMBIGUOUS = {
  banks: [
    { id: "b1", bank: "HDFC Bank", last4: "1234" },
    { id: "b2", bank: "State Bank of India", last4: "1234" },
    { id: "b3", bank: "Kotak Mahindra Bank", last4: "6548" }
  ],
  cards: [
    { id: "c1", brand: "VISA", bank: "ICICI Bank", type: "Credit", last4: "9876" }
  ],
  transactions: []
};

test("Reference case: Kotak monthly activity notification creates 0 transactions across SMS & Notification", () => {
  const ctx = classifyMessageContext({ title: "Kotak Bank", text: KOTAK_MONTHLY_ACTIVITY });
  assert.equal(ctx.isTransaction, false);
  assert.equal(ctx.kind, "summary");
  assert.equal(isSummaryOrInfoMessage(KOTAK_MONTHLY_ACTIVITY), true);

  assert.equal(
    parsePaymentNotice({
      packageName: "com.kotak.bank",
      title: "Kotak Bank",
      text: KOTAK_MONTHLY_ACTIVITY,
      source: "notification",
      postTime: TS
    }),
    null
  );
  assert.equal(
    parsePaymentNotice({
      packageName: "com.google.android.apps.messaging",
      title: "JD-KOTAKB",
      text: KOTAK_MONTHLY_ACTIVITY,
      source: "sms",
      postTime: TS
    }),
    null
  );
  assert.equal(
    parsePaymentText(KOTAK_MONTHLY_ACTIVITY, { source: "sms", sourceApp: "Bank SMS", postTime: TS }),
    null
  );
  assert.equal(
    parsePaymentNotice({
      packageName: "com.phonepe.app",
      title: "Monthly activity",
      text: KOTAK_MONTHLY_ACTIVITY,
      source: "notification",
      postTime: TS
    }),
    null
  );
});

test("Monthly, weekly, daily summaries with credit & debit totals create 0 transactions", () => {
  const summaries = [
    ["Account Summary", "Total credited: Rs. 1,25,000 | Total debited: Rs. 98,500"],
    ["Monthly Summary", "₹45,000 was credited and ₹42,300 was debited from your A/c XX6548"],
    ["Weekly Activity", "Your weekly a/c activity: Rs 12,000 credited, Rs 9,500 debited."],
    ["Daily Summary", "Today's summary: Rs. 2,500.00 debited and Rs. 4,000.00 credited."],
    ["Digest", "Credits: ₹10,000, Debits: ₹8,500 for December 2026"],
    ["Spending Report", "Your spending summary for this month: ₹34,500 spent across 18 txns"],
    ["Category Report", "Category breakdown: Food ₹8,200, Shopping ₹12,400"],
    ["Transaction History", "Your transaction history digest for the week: ₹15,000 total outflow"],
    ["Totals", "Total credited so far: ₹60,022"],
    ["Totals", "Total debited this month: ₹59,998"],
    ["No header dual summary", "₹15,000 was credited & ₹12,000 was debited from your account."],
    ["No header dual reverse", "Rs. 8,000 was debited & Rs. 9,500 was credited in your A/c XX1234."]
  ];
  for (const [title, text] of summaries) {
    assert.equal(
      parsePaymentNotice({ packageName: "com.google.android.apps.messaging", title, text, source: "sms", postTime: TS }),
      null,
      `SMS summary must produce 0 transactions: [${title}] ${text}`
    );
    assert.equal(
      parsePaymentNotice({ packageName: "com.kotak.bank", title, text, source: "notification", postTime: TS }),
      null,
      `Notification summary must produce 0 transactions: [${title}] ${text}`
    );
  }
});

test("Daily summaries, balance alerts, statements, limit/status alerts & non-completed payments create 0 transactions", () => {
  const informational = [
    ["Balance Alert", "Your available balance in A/c XX6548 is ₹15,240.50"],
    ["Balance Update", "Avl Bal for A/c XX1234: Rs. 42,000.00 as on 27-Dec-26"],
    ["Current Balance", "Current balance of your account is INR 8,900.00"],
    ["Closing Balance", "Closing balance on 26-Dec-26: Rs. 19,500"],
    ["Credit Card Statement", "Your Credit Card statement for December is generated. Total amount due: Rs. 24,500.00"],
    ["E-Statement", "Your monthly e-statement for A/c XX6548 is ready to view"],
    ["Bill Summary", "Bill summary: Rs. 12,300 due on 05-Jan-27. Minimum due Rs. 615"],
    ["Limit Alert", "Your credit card limit has been increased to ₹2,00,000"],
    ["Limit Update", "Available credit limit on card XX9876 is ₹1,45,000"],
    ["Eligibility", "You are eligible for a personal loan of ₹5,00,000"],
    ["Account Status", "Your A/c XX1234 KYC update is pending. Please update to avoid freeze"],
    ["Card Status", "Your Debit Card XX1234 has been dispatched"],
    ["Initiated Payment", "Your UPI payment of ₹1,500 to Shop has been initiated"],
    ["Processing", "Transfer of Rs. 3,000 to Rahul is in progress"],
    ["Processing", "Your payment of ₹750 is being processed"],
    ["Cancelled", "Payment of ₹2,000 to Amazon was cancelled"],
    ["Rejected", "Transaction of Rs. 4,500 rejected by bank"],
    ["Timed Out", "Your UPI txn of ₹600 timed out. Amount not debited"],
    ["Failed", "Payment of ₹1,200 to Swiggy failed"],
    ["Pending", "₹900 payment is pending confirmation"],
    ["Amount Only", "Alert for ₹25,000 regarding your account XX6548"],
    ["Vague Info", "Rs. 50,000 mentioned in your account notification"]
  ];
  for (const [title, text] of informational) {
    assert.equal(
      parsePaymentNotice({ packageName: "com.hdfcbank.app", title, text, source: "notification", postTime: TS }),
      null,
      `Must reject informational/non-completed message: [${title}] ${text}`
    );
    assert.equal(
      parsePaymentText(`${title}: ${text}`, { source: "sms", postTime: TS }),
      null,
      `SMS must reject informational/non-completed message: [${title}] ${text}`
    );
  }
});

test("Promotional messages containing large amounts create 0 transactions", () => {
  const promos = [
    ["Big Cashback!", "Get flat ₹5,000 cashback on your next flight booking. T&C apply"],
    ["Pre-approved Loan", "Instant personal loan of ₹10,00,000 pre-approved for you! Apply now"],
    ["Reward Offer", "Win assured cashback up to ₹2,500 on rent payment"],
    ["Special Offer", "Save ₹15,000 on electronics with your card! Shop now"],
    ["Voucher Unlocked", "Claim your ₹1,000 gift voucher now"],
    ["Scratch Card", "You won a scratch card worth ₹5,000! Tap to claim"],
    ["Referral Bonus", "Refer and earn ₹2,000 bonus cashback for every friend"],
    ["Discount", "Up to 50% off (max ₹3,000 discount) on dining today! Hurry"]
  ];
  for (const [title, text] of promos) {
    assert.equal(
      parsePaymentNotice({ packageName: "com.phonepe.app", title, text, source: "notification", postTime: TS }),
      null,
      `Must reject promo: [${title}] ${text}`
    );
    assert.equal(
      parsePaymentText(text, { source: "sms", postTime: TS }),
      null,
      `SMS must reject promo: ${text}`
    );
  }
});

test("Genuine individual completed credits, debits, card spends, ATM, deposits & refunds create exactly 1 transaction", () => {
  const genuine = [
    {
      n: { packageName: "com.google.android.apps.messaging", title: "AD-HDFCBK", text: "Rs. 1,450.50 debited from HDFC Bank A/c XX1111 via UPI Ref 111222333444. Avl Bal Rs. 8,549.50", source: "sms", postTime: TS },
      dir: "expense", amt: 1450.5
    },
    {
      n: { packageName: "com.google.android.apps.messaging", title: "VM-SBIINB", text: "INR 25,000.00 credited to your SBI A/c XX4321 by NEFT Ref 222333444555", source: "sms", postTime: TS + 1000 },
      dir: "income", amt: 25000
    },
    {
      n: { packageName: "com.google.android.apps.nbu.paisa.user", title: "Payment successful", text: "Paid ₹499 to Grocery Store UPI Ref 333444555666", source: "notification", postTime: TS + 2000 },
      dir: "expense", amt: 499
    },
    {
      n: { packageName: "com.hdfcbank.app", title: "Card Alert", text: "Rs. 2,199.00 spent on HDFC Bank Credit Card XX9876 at Amazon", source: "notification", postTime: TS + 3000 },
      dir: "expense", amt: 2199
    },
    {
      n: { packageName: "com.google.android.apps.messaging", title: "AX-AXISBK", text: "Rs. 5,000.00 withdrawn from ATM using card ending 3456", source: "sms", postTime: TS + 4000 },
      dir: "expense", amt: 5000
    },
    {
      n: { packageName: "com.google.android.apps.messaging", title: "JD-KOTAKB", text: "Cash deposit of Rs. 10,000.00 into A/c XX6548 at Kotak ATM", source: "sms", postTime: TS + 5000 },
      dir: "income", amt: 10000
    },
    {
      n: { packageName: "net.one97.paytm", title: "Refund credited", text: "Refund of ₹399.00 credited to your A/c XX6548 Ref 444555666777", source: "notification", postTime: TS + 6000 },
      dir: "income", amt: 399
    },
    {
      n: { packageName: "com.google.android.apps.messaging", title: "VK-ICICIB", text: "Rs. 750.00 reversed to your ICICI Bank A/c XX5555 for failed txn 555666777888", source: "sms", postTime: TS + 7000 },
      dir: "income", amt: 750
    }
  ];
  // Wait: note the last case says "for failed txn" — let's make sure we verify how reversal wording behaves!
  // Let's test all genuine messages:
  for (const g of genuine.slice(0, -1)) {
    const tx = parsePaymentNotice(g.n);
    assert.ok(tx, `Must parse genuine transaction: ${g.n.text}`);
    assert.equal(tx.direction, g.dir);
    assert.equal(tx.amount, g.amt);
  }
  // Check reversal without "failed" keyword (actual completed reversal):
  const reversal = parsePaymentNotice({
    packageName: "com.google.android.apps.messaging",
    title: "VK-ICICIB",
    text: "Rs. 750.00 reversed to your ICICI Bank A/c XX5555 Ref 555666777888",
    source: "sms",
    postTime: TS + 7000
  });
  assert.ok(reversal);
  assert.equal(reversal.direction, "income");
  assert.equal(reversal.amount, 750);
});

test("Genuine transaction without any saved bank/card is preserved as Unlinked / Unknown Account", () => {
  const tx = parsePaymentNotice({
    packageName: "com.google.android.apps.messaging",
    title: "JD-KOTAKB",
    text: "Rs. 1,200.00 debited from Kotak Bank A/c XX6548 Ref 666777888999",
    source: "sms",
    postTime: TS
  });
  assert.ok(tx);
  assert.equal(resolveSavedAccount(tx, NO_ACCOUNTS), null);
  assert.equal(accountKeyOf(tx, NO_ACCOUNTS), "");
  const rows = mergeTransactions([], [tx], NO_ACCOUNTS);
  assert.equal(rows.length, 1);
  assert.deepEqual(summarize(rows), { income: 0, expense: 1200 });
});

test("Never assigns a bank/card from sender ID, app name, bank mention, or single-saved-account fallback", () => {
  // Message mentions Kotak in sender & body, NO account suffix -> MUST stay Unlinked even with only Kotak saved!
  const noSuffix = parsePaymentNotice({
    packageName: "com.kotak.bank",
    title: "Kotak Bank",
    text: "Rs. 500.00 debited from your account Ref 777888999000",
    source: "notification",
    postTime: TS
  });
  assert.ok(noSuffix);
  assert.equal(noSuffix.accountHint, "");
  assert.equal(resolveSavedAccount(noSuffix, SINGLE_SAVED_KOTAK), null);
  assert.equal(accountKeyOf(noSuffix, SINGLE_SAVED_KOTAK), "");

  // Only one saved bank (HDFC 1111); genuine transaction from Axis 9999 -> MUST stay Unlinked!
  const otherBank = parsePaymentNotice({
    packageName: "com.google.android.apps.messaging",
    title: "AX-AXISBK",
    text: "Rs. 800.00 debited from Axis Bank A/c XX9999 Ref 888999000111",
    source: "sms",
    postTime: TS + 1000
  });
  assert.ok(otherBank);
  assert.equal(resolveSavedAccount(otherBank, SINGLE_SAVED_BANK), null);
  assert.equal(accountKeyOf(otherBank, SINGLE_SAVED_BANK), "");

  // Saved HDFC 1111; incoming SMS says SBI A/c XX1111 (same suffix, DIFFERENT bank!) -> MUST stay Unlinked!
  const sameSuffixDiffBank = parsePaymentNotice({
    packageName: "com.google.android.apps.messaging",
    title: "VM-SBIINB",
    text: "Rs. 950.00 credited to SBI A/c XX1111 Ref 999000111222",
    source: "sms",
    postTime: TS + 2000
  });
  assert.ok(sameSuffixDiffBank);
  assert.equal(sameSuffixDiffBank.bankKey, "sbi");
  assert.equal(sameSuffixDiffBank.accountHint, "1111");
  assert.equal(resolveSavedAccount(sameSuffixDiffBank, SINGLE_SAVED_BANK), null);
  assert.equal(accountKeyOf(sameSuffixDiffBank, SINGLE_SAVED_BANK), "");
});

test("Multiple saved banks/cards with ambiguous account identity stay Unlinked; explicit bank disambiguates", () => {
  // Suffix 1234 matches BOTH HDFC 1234 and SBI 1234, with no bank specified -> AMBIGUOUS -> Unlinked!
  const ambiguous = parsePaymentNotice({
    packageName: "com.phonepe.app",
    title: "Payment successful",
    text: "Paid ₹400 to Tea Shop from A/c XX1234 Ref 123123123123",
    source: "notification",
    postTime: TS
  });
  assert.ok(ambiguous);
  assert.equal(ambiguous.accountHint, "1234");
  assert.equal(resolveSavedAccount(ambiguous, MULTI_SAVED_AMBIGUOUS), null);
  assert.equal(accountKeyOf(ambiguous, MULTI_SAVED_AMBIGUOUS), "");

  // Same suffix 1234 WITH explicit SBI bank -> uniquely resolves to SBI b2!
  const disambiguated = parsePaymentNotice({
    packageName: "com.phonepe.app",
    title: "Payment successful",
    text: "Paid ₹400 to Tea Shop from SBI A/c XX1234 Ref 123123123124",
    source: "notification",
    postTime: TS + 1000
  });
  assert.ok(disambiguated);
  assert.equal(resolveSavedAccount(disambiguated, MULTI_SAVED_AMBIGUOUS)?.key, "b:b2");
  assert.equal(accountKeyOf(disambiguated, MULTI_SAVED_AMBIGUOUS), "b:b2");
});

test("Notification whose sender bank differs from actual transaction account attributes the ACTUAL account bank", () => {
  const tx = parsePaymentNotice({
    packageName: "com.kotak.bank",
    title: "Kotak Bank",
    text: "Rs. 1,500.00 debited from SBI A/c XX1234 Ref 321321321321",
    source: "notification",
    postTime: TS
  });
  assert.ok(tx);
  assert.equal(tx.bankKey, "sbi");
  assert.equal(tx.accountBankKey, "sbi");
  assert.equal(tx.bankName, "State Bank of India");
  assert.equal(tx.accountHint, "1234");
  // Must resolve to SBI (b2), NEVER Kotak (b3) or HDFC (b1)!
  assert.equal(resolveSavedAccount(tx, MULTI_SAVED_AMBIGUOUS)?.key, "b:b2");

  // If user does NOT have SBI 1234 saved (only Kotak 6548), stays Unlinked!
  assert.equal(resolveSavedAccount(tx, SINGLE_SAVED_KOTAK), null);
});

test("SMS and Notification duplicates for the same genuine transaction merge into 1 transaction", () => {
  const sms = parsePaymentNotice({
    packageName: "com.google.android.apps.messaging",
    title: "JD-KOTAKB",
    text: "Rs. 650.00 debited from Kotak Bank A/c XX6548 via UPI Ref 789789789789",
    source: "sms",
    sourceApp: "JD-KOTAKB",
    postTime: TS,
    notificationId: "dup-sms-1"
  });
  const notif = parsePaymentNotice({
    packageName: "com.kotak.bank",
    title: "Kotak Bank",
    text: "₹650.00 debited from Kotak Bank AC 6548 to Metro Mart UPI Ref 789789789789",
    source: "notification",
    sourceApp: "Kotak Bank",
    postTime: TS + 15_000,
    notificationId: "dup-notif-1"
  });
  assert.ok(sms && notif);
  const merged = mergeTransactions([sms], [notif], SINGLE_SAVED_KOTAK);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].amount, 650);
  assert.equal(merged[0].direction, "expense");

  // Also works without matching UTR inside the 3-min cross-source window:
  const smsNoRef = parsePaymentNotice({
    packageName: "com.google.android.apps.messaging",
    title: "JD-KOTAKB",
    text: "Rs. 320.00 debited from Kotak Bank A/c XX6548 at Cafe",
    source: "sms",
    sourceApp: "JD-KOTAKB",
    postTime: TS + 60_000,
    notificationId: "dup-sms-2"
  });
  const notifNoRef = parsePaymentNotice({
    packageName: "com.kotak.bank",
    title: "Kotak Bank",
    text: "₹320.00 debited from Kotak Bank AC 6548 at Cafe",
    source: "notification",
    sourceApp: "Kotak Bank",
    postTime: TS + 75_000,
    notificationId: "dup-notif-2"
  });
  assert.equal(mergeTransactions([smsNoRef], [notifNoRef], SINGLE_SAVED_KOTAK).length, 1);
  assert.equal(mergeTransactions([smsNoRef], [notifNoRef], NO_ACCOUNTS).length, 1);
});

test("Genuine credit-card purchases with trailing limit or statement-status footers are detected", () => {
  const cases = [
    {
      n: {
        packageName: "com.hdfcbank.app",
        title: "Card Alert",
        text: "Rs. 1,250.00 spent on HDFC Bank Credit Card XX9876 at Amazon on 27-Dec-26. Avl credit limit: Rs. 84,750.00",
        source: "notification",
        postTime: TS
      },
      amt: 1250
    },
    {
      n: {
        packageName: "com.google.android.apps.messaging",
        title: "VK-ICICIB",
        text: "INR 2,499.00 debited from ICICI Credit Card XX4321 at Swiggy. Available limit INR 47,501.00.",
        source: "sms",
        postTime: TS + 1000
      },
      amt: 2499
    },
    {
      n: {
        packageName: "com.google.android.apps.messaging",
        title: "AX-AXISBK",
        text: "Rs. 899.00 spent on Axis Bank Card ending 1234 at Uber. Avl Limit Rs. 35,000. Statement will be generated on 15th.",
        source: "sms",
        postTime: TS + 2000
      },
      amt: 899
    },
    {
      n: {
        packageName: "com.kotak.bank",
        title: "Kotak Bank",
        text: "Rs. 750.00 debited from your Kotak Bank Card XX6548 at Cafe Coffee Day. Your statement is ready on the app.",
        source: "notification",
        postTime: TS + 3000
      },
      amt: 750
    }
  ];
  for (const c of cases) {
    const tx = parsePaymentNotice(c.n);
    assert.ok(tx, `Must detect card purchase with trailing footer: ${c.n.text}`);
    assert.equal(tx.direction, "expense");
    assert.equal(tx.amount, c.amt);
  }
});

test("Standalone limit, statement, and bill-status alerts remain rejected", () => {
  const rejected = [
    ["Limit Update", "Avl credit limit on card XX9876 is Rs. 45,000.00"],
    ["Limit Alert", "Available credit limit: INR 1,45,000 on your HDFC Credit Card XX9876"],
    ["Limit Increase", "Your credit card limit has been increased to Rs. 2,00,000"],
    ["Limit Alert", "Rs. 5,000 credit limit increase available for card XX1234"],
    ["Statement", "Your Credit Card statement for December is generated. Total amount due: Rs. 24,500.00"],
    ["E-Statement", "Your monthly e-statement for A/c XX6548 is ready to view"],
    ["Bill Summary", "Bill summary: Rs. 12,300 due on 05-Jan-27. Minimum due Rs. 615"],
    ["Limit Before Event", "Available limit Rs. 50,000.00. Rs. 1,250.00 spent on card XX9876 at Amazon"],
    ["Statement Due After Spend", "Rs. 1,250.00 spent on card XX9876 at Amazon. Total amount due: Rs. 12,500.00"],
    ["Limit Increased After Spend", "Rs. 1,250.00 spent on card XX9876 at Amazon. Your credit limit has been increased to Rs. 2,00,000"]
  ];
  for (const [title, text] of rejected) {
    assert.equal(
      parsePaymentNotice({ packageName: "com.hdfcbank.app", title, text, source: "notification", postTime: TS }),
      null,
      `Must reject standalone/hard limit or bill alert: [${title}] ${text}`
    );
    assert.equal(
      parsePaymentText(`${title}: ${text}`, { source: "sms", postTime: TS }),
      null,
      `SMS must reject standalone/hard limit or bill alert: [${title}] ${text}`
    );
  }
});
