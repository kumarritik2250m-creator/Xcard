import test from "node:test";
import assert from "node:assert/strict";
import {parseBankMessage, parseIndianTimestamp, mergeChannelTransactions} from "../src/multichannel-import.js";

test("separates transaction amount from available balance", () => {
  const t = parseBankMessage("A/C X2928 Debit Rs.189.15 for UPI to Indian Railway on 12-12-26 Ref 321282290671. Avl Bal Rs.322.44", {sourceApp:"IPPB"});
  assert.equal(t.amount, 189.15);
  assert.equal(t.direction, "expense");
  assert.equal(t.reference, "321282290671");
  assert.equal(t.availableBalance, 322.44);
  assert.equal(t.accountHint, "account:••2928");
});

test("separates credit-card spend from available limit", () => {
  const t = parseBankMessage("Transaction Successful! INR 10.00 spent on your IDFC FIRST Bank Credit Card ending XX0807 at ROBIN DHABA on 05 NOV 2026 at 09:05 PM Avbl Limit: INR 972", {sourceApp:"IDFC"});
  assert.equal(t.amount, 10);
  assert.equal(t.direction, "expense");
  assert.equal(t.availableLimit, 972);
  assert.equal(t.accountHint, "card:••0807");
});

test("parses explicit India local date and time", () => {
  assert.equal(new Date(parseIndianTimestamp("Sent Rs.30 on 17-Nov-26 at 09:05 PM")).toISOString(), "2026-11-17T15:35:00.000Z");
});

test("merges cross-channel data by reference without overwriting amount", () => {
  const a = {id:"sms-1", amount:1500, direction:"income", timestamp:100000, source:"sms", reference:"ABC123456789", counterparty:"Sushil"};
  const b = {id:"notice-1", amount:1500, direction:"income", timestamp:101000, source:"notification", reference:"ABC123456789", availableBalance:4500, accountHint:"account:••2928"};
  const rows = mergeChannelTransactions([a], [b]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount, 1500);
  assert.equal(rows[0].availableBalance, 4500);
  assert.equal(rows[0].accountHint, "account:••2928");
  assert.deepEqual(new Set(rows[0].channels), new Set(["sms","notification"]));
});

test("does not merge same-channel payments on amount alone", () => {
  const a = {id:"sms-1", amount:20, direction:"expense", timestamp:100000, source:"sms"};
  const b = {id:"sms-2", amount:20, direction:"expense", timestamp:101000, source:"sms"};
  assert.equal(mergeChannelTransactions([a], [b]).length, 2);
});
