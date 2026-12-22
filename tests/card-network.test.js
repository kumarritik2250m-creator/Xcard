import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const INDEX_HTML_PATH = path.resolve(process.cwd(), "index.html");
const html = fs.readFileSync(INDEX_HTML_PATH, "utf8");

function extractBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.ok(start !== -1, `Missing start marker in index.html: ${startMarker}`);
  const end = source.indexOf(endMarker, start);
  assert.ok(end !== -1, `Missing end marker in index.html: ${endMarker}`);
  return source.slice(start, end);
}

// Execute the real production card-network helpers directly from index.html in an isolated VM.
const networkBlock = extractBetween(
  html,
  "/* ---------- card network (BIN/IIN) ---------- */",
  "function load(){"
);
const visualsBlock = extractBetween(
  html,
  "function brandMark(b){",
  "function cardP(c){"
);
const luhnBlock = extractBetween(
  html,
  "function luhn(n){",
  "function expOK(v){"
);
const scanBlock = extractBetween(
  html,
  "function findNum(d){",
  "async function nativeScan(){"
);

const sandbox = {
  Date,
  Math,
  String,
  Number,
  Array,
  Object,
  RegExp,
  parseInt,
  isNaN,
  expOK: () => true,
};
vm.createContext(sandbox);
vm.runInContext(`${networkBlock}\n${visualsBlock}\n${luhnBlock}\n${scanBlock}`, sandbox);

const {
  OTHER_NETWORK,
  brandOf,
  normalizeBrand,
  resolveCardBrand,
  normalizeCards,
  brandShortLabel,
  brandMark,
  luhn,
  isValidCardNumber,
  isValidCvc,
  fmtNum,
  maskNum,
  findNum,
  parseCard,
} = sandbox;

// Synthetic Luhn-valid test number generator (never uses real card numbers).
function makeSyntheticCard(prefix, length) {
  const digits = String(prefix).replace(/\D/g, "");
  assert.ok(digits.length < length, "prefix must be shorter than total length");
  const body = (digits + "0".repeat(length)).slice(0, length - 1);
  let sum = 0;
  let alt = true;
  for (let i = body.length - 1; i >= 0; i--) {
    let n = Number(body[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  const check = (10 - (sum % 10)) % 10;
  const full = body + String(check);
  assert.equal(full.length, length);
  assert.equal(luhn(full), true);
  return full;
}

function makeInvalidLuhn(validPan) {
  const last = Number(validPan[validPan.length - 1]);
  return validPan.slice(0, -1) + String((last + 1) % 10);
}

test("does not detect card network from fewer than 6 digits (no first-digit-only matching)", () => {
  for (const shortInput of ["", "4", "41", "4111", "41111", "5", "51", "2221", "60", "65", "81", "82", "508", "34", "37"]) {
    assert.equal(brandOf(shortInput), "", `expected empty for short input length ${shortInput.length}`);
  }
});

test("detects Visa across 6-digit, 8-digit IINs and 13/16/19-digit lengths", () => {
  const samples = [
    makeSyntheticCard("400000", 16),
    makeSyntheticCard("41111111", 16),
    makeSyntheticCard("45320151", 13),
    makeSyntheticCard("49176100", 19),
  ];
  for (const pan of samples) {
    assert.equal(brandOf(pan), "Visa");
    assert.equal(brandOf(fmtNum(pan, "Visa")), "Visa");
    assert.equal(isValidCardNumber(pan), true);
    assert.equal(isValidCvc("123", "Visa"), true);
    assert.equal(isValidCvc("1234", "Visa"), false);
    assert.equal(brandShortLabel(brandOf(pan)), "VISA");
  }
  // 6-digit and 8-digit prefix checks
  assert.equal(brandOf("411111"), "Visa");
  assert.equal(brandOf("41111111"), "Visa");
  // Bad Luhn rejected
  assert.equal(isValidCardNumber(makeInvalidLuhn(samples[0])), false);
});

test("detects Mastercard 5-series and 2-series with exact boundaries", () => {
  const valid = [
    makeSyntheticCard("51000000", 16),
    makeSyntheticCard("52008282", 16),
    makeSyntheticCard("55999999", 16),
    makeSyntheticCard("22210000", 16),
    makeSyntheticCard("25000000", 16),
    makeSyntheticCard("27209999", 16),
  ];
  for (const pan of valid) {
    assert.equal(brandOf(pan), "Mastercard");
    assert.equal(isValidCardNumber(pan), true);
    assert.equal(isValidCvc("456", "Mastercard"), true);
    assert.equal(brandShortLabel("Mastercard"), "MC");
  }
  assert.equal(brandOf("222100"), "Mastercard");
  assert.equal(brandOf("272099"), "Mastercard");

  // Strict boundary exclusions (must NOT be Mastercard)
  for (const outPrefix of ["22209999", "27210000", "22000000", "50999999", "56000000"]) {
    const pan = makeSyntheticCard(outPrefix, 16);
    assert.notEqual(brandOf(pan), "Mastercard", `prefix ${outPrefix} must not match Mastercard`);
    assert.equal(brandOf(pan), "");
    assert.equal(resolveCardBrand({ num: pan, brand: "Mastercard" }), OTHER_NETWORK);
    // Genuine Luhn-valid cards are still accepted as Other/Unknown
    assert.equal(isValidCardNumber(pan), true);
  }
});

test("detects RuPay across 6-digit, 8-digit, expanded domestic, and JCB co-branded IIN ranges", () => {
  const rupayPrefixes = [
    "50800000",
    "50822700",
    "50850000",
    "50899999",
    "60600000",
    "60698500",
    "60700000",
    "60720000",
    "60740000",
    "60798500",
    "60800000",
    "60800100",
    "60850100",
    "60899999",
    "65210000",
    "65214900",
    "65215000",
    "65314900",
    "65315000",
    "65369999",
    "81000000",
    "81710000",
    "82000000",
    "35300000",
    "35600000",
  ];
  for (const prefix of rupayPrefixes) {
    const pan16 = makeSyntheticCard(prefix, 16);
    assert.equal(brandOf(pan16), "RuPay", `16-digit prefix ${prefix} should be RuPay`);
    assert.equal(isValidCardNumber(pan16), true);
    assert.equal(isValidCvc("789", "RuPay"), true);
    assert.equal(brandOf(prefix.slice(0, 6)), "RuPay");
  }
  // 19-digit RuPay debit card
  const rupay19 = makeSyntheticCard("60720000", 19);
  assert.equal(brandOf(rupay19), "RuPay");
  assert.equal(isValidCardNumber(rupay19), true);
  assert.equal(brandShortLabel("RuPay"), "RuPay");
});

test("detects Amex 15-digit cards with 4-digit CVC", () => {
  const amex1 = makeSyntheticCard("34000000", 15);
  const amex2 = makeSyntheticCard("37000000", 15);
  for (const pan of [amex1, amex2]) {
    assert.equal(brandOf(pan), "Amex");
    assert.equal(isValidCardNumber(pan), true);
    assert.equal(isValidCvc("1234", "Amex"), true);
    assert.equal(isValidCvc("123", "Amex"), false);
    assert.equal(brandShortLabel("Amex"), "AMEX");
  }
});

test("unsupported/unknown networks are classified as Other/Unknown and never rejected or mislabeled as AMEX/Visa", () => {
  const unknownPrefixes = [
    "60110000", // Discover
    "64400000", // Discover
    "65000000", // Discover (outside RuPay 652100-653699)
    "62000000", // UnionPay
    "50180000", // Maestro
    "35280000", // Non-RuPay JCB
    "30000000", // Diners
    "99999900", // Unknown
  ];
  for (const prefix of unknownPrefixes) {
    const pan = makeSyntheticCard(prefix, 16);
    assert.equal(brandOf(pan), "", `prefix ${prefix} should not match Visa/MC/RuPay/Amex`);
    assert.equal(isValidCardNumber(pan), true, `valid Luhn card with prefix ${prefix} must not be rejected`);
    assert.equal(isValidCvc("123", ""), true);
    assert.equal(isValidCvc("1234", ""), true);
    const resolved = resolveCardBrand({ num: pan, brand: "" });
    assert.equal(resolved, OTHER_NETWORK);
    assert.equal(brandShortLabel(resolved), "OTHER");
    assert.match(brandMark(resolved), /Other\/Unknown/);
  }
  assert.equal(brandShortLabel(""), "OTHER");
  assert.equal(brandShortLabel("unknown"), "OTHER");
  assert.equal(brandShortLabel("AMEX"), "AMEX");
});

test("normalization restores correct categories on load/refresh/hydrate without altering card data", () => {
  const visaPan = makeSyntheticCard("41111111", 16);
  const mcPan = makeSyntheticCard("22210000", 16);
  const rupayPan = makeSyntheticCard("65215000", 16);
  const unknownPan = makeSyntheticCard("60110000", 16);

  const cards = [
    { id: "c1", brand: "", num: visaPan, last4: visaPan.slice(-4), type: "Debit", bal: 1000, name: "TEST USER", exp: "12/30", cvv: "111", colour: "blue", frozen: false, extra: [{ k: "Bank", v: "Demo" }] },
    { id: "c2", brand: "Other", num: mcPan, last4: mcPan.slice(-4), type: "Credit", bal: 5000, name: "TEST USER", exp: "12/30", cvv: "222", colour: "ink", frozen: false },
    { id: "c3", brand: "AMEX", num: rupayPan, last4: rupayPan.slice(-4), type: "Debit", bal: 2500, name: "TEST USER", exp: "12/30", cvv: "333", colour: "pearl", frozen: false },
    { id: "c4", brand: "RuPay", num: unknownPan, last4: unknownPan.slice(-4), type: "Credit", bal: 0, name: "TEST USER", exp: "12/30", cvv: "444", colour: "blue", frozen: true },
    { id: "c5", brand: "rupay", num: "", last4: "9999", type: "Debit", bal: 50, name: "PRE HYDRATE", exp: "12/30", colour: "blue", frozen: false },
    { id: "c6", brand: "", num: "", last4: "8888", type: "Credit", bal: 0, name: "NO NUM", exp: "12/30", colour: "ink", frozen: false },
  ];

  normalizeCards(cards);

  assert.equal(cards[0].brand, "Visa");
  assert.equal(cards[1].brand, "Mastercard");
  assert.equal(cards[2].brand, "RuPay");
  assert.equal(cards[3].brand, OTHER_NETWORK);
  assert.equal(cards[4].brand, "RuPay");
  assert.equal(cards[5].brand, OTHER_NETWORK);

  // Existing data preserved intact
  assert.equal(cards[0].num, visaPan);
  assert.equal(cards[0].cvv, "111");
  assert.equal(cards[0].bal, 1000);
  assert.deepEqual(cards[0].extra, [{ k: "Bank", v: "Demo" }]);
  assert.equal(cards[3].frozen, true);
  assert.equal(cards[3].type, "Credit");

  assert.equal(normalizeBrand("master card"), "Mastercard");
  assert.equal(normalizeBrand("MC"), "Mastercard");
  assert.equal(normalizeBrand("ru pay"), "RuPay");
  assert.equal(normalizeBrand("American Express"), "Amex");
});

test("maskNum and fmtNum support 15, 16, and 19 digit cards safely", () => {
  const rupay19 = makeSyntheticCard("60720000", 19);
  assert.equal(maskNum(rupay19.slice(0, 6), "RuPay").replace(/\s/g, "").length, 16);
  assert.equal(maskNum(rupay19, "RuPay").replace(/\s/g, "").length, 19);
  const amex = makeSyntheticCard("37000000", 15);
  assert.equal(fmtNum(amex, "Amex"), `${amex.slice(0, 4)} ${amex.slice(4, 10)} ${amex.slice(10, 15)}`);
});

test("findNum and parseCard extract Visa 13/19, Mastercard 2-series, RuPay, Amex, and unknown Luhn-valid numbers", () => {
  const cases = [
    makeSyntheticCard("45320151", 13),
    makeSyntheticCard("49176100", 19),
    makeSyntheticCard("22210000", 16),
    makeSyntheticCard("60720000", 16),
    makeSyntheticCard("60720000", 19),
    makeSyntheticCard("37000000", 15),
    makeSyntheticCard("60110000", 16),
  ];
  for (const pan of cases) {
    assert.equal(findNum(pan), pan);
    const parsed = parseCard(`DEBIT CARD\n${fmtNum(pan, brandOf(pan))}\n12/30\nDEMO HOLDER`);
    assert.equal(parsed.num, pan);
    assert.equal(parsed.ok, true);
  }
});
