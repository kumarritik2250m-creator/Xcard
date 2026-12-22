import assert from "node:assert/strict";
import { parsePaymentNotice } from "../src/payment-engine.js";

const phonepe = parsePaymentNotice({
  packageName: "com.phonepe.app",
  title: "2 new completed transactions",
  text: "RITIK KUMAR has sent ₹1 to your bank account Bank Of India-0482",
  postTime: 1700000000000,
  notificationId: "phonepe-incoming-test"
});

assert.ok(phonepe, "PhonePe incoming payment should be detected");
assert.equal(phonepe.direction, "income");
assert.equal(phonepe.amount, 1);

const kotak = parsePaymentNotice({
  packageName: "com.kotak.bank",
  title: "₹1.00 sent to BABITA",
  text: "Amount debited from XX6548. Check out details.",
  postTime: 1700000000000,
  notificationId: "kotak-outgoing-test"
});

assert.ok(kotak, "Kotak outgoing payment should be detected");
assert.equal(kotak.direction, "expense");
assert.equal(kotak.amount, 1);

console.log("PASS: PhonePe incoming is CREDIT");
console.log("PASS: Kotak outgoing is DEBIT");
