import {parsePaymentText} from "./payment-engine.js";

// Bank-provided balances/limits are metadata, never transaction amounts.
const firstMatch = (text, patterns) => {
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[1];
  }
  return "";
};
const money = value => value ? Number(String(value).replace(/,/g, "")) : null;

export function parseBankMessage(text = "", meta = {}) {
  const raw = String(text || "").replace(/\u00a0/g, " ");
  const parsed = parsePaymentText(raw, { ...meta, source: "sms" });
  if (!parsed) return null;

  const accountSuffix = firstMatch(raw, [
    /(?:a\/?c|account|card)(?:\s*(?:no\.?|number))?\s*(?:ending\s*)?(?:xx?|x\*+)(\d{3,6})/i,
    /\b(?:xx?|x\*+)(\d{3,6})\b/i
  ]);
  const availableBalance = money(firstMatch(raw, [
    /(?:avl|available)\s*bal(?:ance)?\s*[:=-]?\s*(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i
  ]));
  const availableLimit = money(firstMatch(raw, [
    /(?:avbl|available)\s*limit\s*[:=-]?\s*(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i
  ]));
  const isCard = /credit\s*card|debit\s*card/i.test(raw);
  const reference = parsed.reference || firstMatch(raw, [
    /(?:upi\s*\/\s*credit|upi\s*ref(?:erence)?(?:\s*no\.?)?|utr|rrn|ref(?:erence)?\s*no\.?)\s*[:#-]?\s*([a-z0-9]{8,})/i
  ]);
  const explicitTime = parseIndianTimestamp(raw);
  return {
    ...parsed,
    id: reference ? "ref:" + reference.toLowerCase() : parsed.id,
    reference,
    accountHint: accountSuffix ? (isCard ? "card" : "account") + ":••" + accountSuffix : "",
    availableBalance,
    availableLimit,
    timestamp: explicitTime || parsed.timestamp,
    source: "sms",
    sourceApp: String(meta.sourceApp || "Bank SMS"),
    channels: ["sms"]
  };
}

export function parseIndianTimestamp(text = "") {
  const s = String(text);
  const m = s.match(/\b(\d{1,2})[-/ ]([A-Za-z]{3}|\d{1,2})[-/ ](\d{2,4})(?:\s+(?:at\s+)?(\d{1,2}):(\d{2})(?:\s*(AM|PM))?)?/i);
  if (!m) return 0;
  const months = {jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
  const month = /^[a-z]{3}$/i.test(m[2]) ? months[m[2].toLowerCase()] : Number(m[2]) - 1;
  let year = Number(m[3]); if (year < 100) year += 2000;
  if (!Number.isInteger(month) || month < 0 || month > 11) return 0;
  let hour = Number(m[4] || 0);
  const minute = Number(m[5] || 0);
  if (m[6]) { const pm = m[6].toUpperCase() === "PM"; hour = hour % 12 + (pm ? 12 : 0); }
  // Input bank timestamps are interpreted in India Standard Time (UTC+05:30).
  return Date.UTC(year, month, Number(m[1]), hour, minute) - 330 * 60 * 1000;
}

const norm = value => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const hasValue = value => value !== "" && value !== null && value !== undefined;

// Merge only records that share a bank reference, or a close cross-channel match.
// Transaction amount/direction are immutable once a match is established.
export function mergeChannelTransactions(existing = [], incoming = []) {
  const rows = (Array.isArray(existing) ? existing : []).map(x => ({ ...x }));
  for (const item of (Array.isArray(incoming) ? incoming : [])) {
    const ref = norm(item.reference);
    let index = ref ? rows.findIndex(x => norm(x.reference) === ref) : -1;
    if (index < 0) {
      index = rows.findIndex(x =>
        x.source !== item.source &&
        Number(x.amount) === Number(item.amount) &&
        x.direction === item.direction &&
        Math.abs(Number(x.timestamp || 0) - Number(item.timestamp || 0)) <= 5 * 60 * 1000 &&
        !!norm(x.counterparty) && !!norm(item.counterparty) &&
        (norm(x.counterparty).includes(norm(item.counterparty)) ||
          norm(item.counterparty).includes(norm(x.counterparty)) )
      );
    }
    if (index < 0) {
      rows.push({ ...item, channels: item.channels || [item.source || "unknown"] });
      continue;
    }
    const current = rows[index];
    const merged = { ...current };
    for (const [key, value] of Object.entries(item)) {
      if (["amount", "direction", "timestamp", "id"].includes(key)) continue;
      if (!hasValue(merged[key]) && hasValue(value)) merged[key] = value;
    }
    merged.channels = [...new Set([...(current.channels || [current.source || "unknown"]), ...(item.channels || [item.source || "unknown"])])];
    if (ref) { merged.reference = item.reference; merged.id = "ref:" + ref; }
    rows[index] = merged;
  }
  return rows.sort((a,b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
}
