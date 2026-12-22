import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seal as sealVault, open as openVault, makeKey, newSalt, sealWith, openWith } from "../src/vault.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const nativeSrc = fs.readFileSync(path.join(root, "src/native.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");

function makeMemoryStorage(throwOn = {}) {
  const map = new Map();
  return {
    map,
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      if (throwOn[k]) throw throwOn[k];
      map.set(k, String(v));
    },
    removeItem(k) {
      if (throwOn[k] === "remove") throw new Error("remove blocked");
      map.delete(k);
    },
  };
}

// Helper to run extracted snippet from src/native.js inside controlled sandbox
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

// ---- 1. M14-1: Cloud Backup Function Shadowing ----
test("M14-1: src/native.js aliases vault seal and does not shadow backup encryption", () => {
  assert.match(nativeSrc, /import\s*\{[^}]*\bseal\s+as\s+sealVault\b[^}]*\}\s*from\s*'\.\/vault\.js'/);
  assert.ok(nativeSrc.includes("function sealLocal(s)"), "Local Keystore seal must be renamed sealLocal");
  assert.ok(!/^\s*function seal\s*\(/m.test(nativeSrc), "Local function seal() must not shadow vault seal()");
  assert.ok(nativeSrc.includes("seal:sealLocal"), "window.XN.seal must still expose sealLocal");
});

test("M14-1: cloud backup and restore round-trip produces full encrypted payload", async () => {
  const backupBody = extractFunction(nativeSrc, "async backup(state)");
  const restoreBody = extractFunction(nativeSrc, "async restore()");
  let savedDoc = null;
  const fakeApi = new Function(
    "ask",
    "sealVault",
    "open",
    "setDoc",
    "getDoc",
    "vaultDoc",
    "serverTimestamp",
    "A",
    `return { ${backupBody}, ${restoreBody} };`
  )(
    async () => "TestPassphrase123",
    sealVault,
    openVault,
    async (_ref, data) => { savedDoc = data; },
    async () => ({ exists: () => !!savedDoc, data: () => savedDoc }),
    () => ({ id: "vault/main" }),
    () => ({ _serverTimestamp: true }),
    () => ({ toast() {} })
  );

  const sampleState = {
    name: "Test User",
    cards: [{ id: "c1", brand: "Visa", last4: "4242", num: "4000000000004242", type: "Debit", bal: 500 }],
    banks: [{ id: "b1", bank: "Demo Bank", last4: "1234", acc: "0000123456781234" }],
    transactions: [],
  };

  const msg = await fakeApi.backup(sampleState);
  assert.equal(msg, "Backup saved to the cloud");
  assert.ok(savedDoc && savedDoc.salt && savedDoc.iv && savedDoc.data, "Vault must contain salt, iv, data");
  assert.ok(savedDoc.updatedAt, "Vault must include updatedAt");

  const restored = await fakeApi.restore();
  assert.deepEqual(restored, sampleState);
});

test("M14-1: cloud backup refuses to overwrite vault with incomplete encrypted payload", async () => {
  const backupBody = extractFunction(nativeSrc, "async backup(state)");
  let wrote = false;
  const fakeApi = new Function(
    "ask",
    "sealVault",
    "setDoc",
    "vaultDoc",
    "serverTimestamp",
    `return { ${backupBody} };`
  )(
    async () => "TestPassphrase123",
    async () => undefined, // simulates broken/incomplete encryption output
    async () => { wrote = true; },
    () => ({ id: "vault/main" }),
    () => ({ _serverTimestamp: true })
  );

  const msg = await fakeApi.backup({ cards: [] });
  assert.equal(wrote, false, "setDoc must not be called for incomplete payload");
  assert.match(msg, /^Backup failed:/);
});

// ---- 2. M13-1: Encrypted Storage Quota Failure ----
test("M13-1: quota failure on first sealLocal preserves plaintext data and keeps secOn false", async () => {
  const storage = makeMemoryStorage({ "xcard.sec": new Error("QuotaExceededError") });
  storage.setItem("xcard.v1", JSON.stringify({ cards: [{ id: "c1", num: "4000000000004242" }] }));

  const lsLine = nativeSrc.match(/^const LS=.*$/m)?.[0];
  assert.ok(lsLine, "LS helper must exist");
  const sealLocalFn = extractFunction(nativeSrc, "function sealLocal(s)");

  let persisted = 0;
  const env = new Function(
    "localStorage",
    "kEnc",
    "kDec",
    "A",
    "console",
    `
    ${lsLine}
    let secOn = false, hydrated = true, sealQ = Promise.resolve();
    const SECF = { cards: ['num', 'cvv', 'extra'], banks: ['acc', 'extra'] };
    const secretsOf = s => ({ cards: { c1: { num: s.cards[0].num } }, banks: {} });
    ${sealLocalFn}
    return {
      sealLocal,
      getState: () => ({ secOn, hydrated, sealQ, sec: LS('xcard.sec'), secFlag: LS('xcard.sec.on'), v1: LS('xcard.v1') })
    };
    `
  )(
    storage,
    async t => "ENC:" + t,
    async d => d.slice(4),
    () => ({ persist() { persisted++; } }),
    { error() {} }
  );

  env.sealLocal({ cards: [{ id: "c1", num: "4000000000004242" }], banks: [] });
  await env.getState().sealQ;
  const st = env.getState();
  assert.equal(st.secOn, false, "secOn must stay false when xcard.sec write fails");
  assert.equal(st.secFlag, null, "xcard.sec.on must not be set on quota failure");
  assert.equal(persisted, 0, "A().persist() must not strip plaintext on quota failure");
  assert.ok(st.v1.includes("4000000000004242"), "Existing plaintext must remain intact");
});

test("M13-1: quota failure when secOn is already true preserves existing encrypted store", async () => {
  const storage = makeMemoryStorage({ "xcard.sec": new Error("QuotaExceededError") });
  storage.map.set("xcard.sec", "PREVIOUS_ENCRYPTED_BLOB");
  storage.map.set("xcard.sec.on", "1");

  const lsLine = nativeSrc.match(/^const LS=.*$/m)?.[0];
  const sealLocalFn = extractFunction(nativeSrc, "function sealLocal(s)");

  const env = new Function(
    "localStorage",
    "kEnc",
    "kDec",
    "A",
    "console",
    `
    ${lsLine}
    let secOn = true, hydrated = true, sealQ = Promise.resolve();
    const secretsOf = s => ({ cards: {}, banks: {} });
    ${sealLocalFn}
    return { sealLocal, getState: () => ({ secOn, sealQ, sec: LS('xcard.sec'), secFlag: LS('xcard.sec.on') }) };
    `
  )(
    storage,
    async t => "ENC:" + t,
    async d => d.slice(4),
    () => ({ persist() {} }),
    { error() {} }
  );

  env.sealLocal({ cards: [], banks: [] });
  await env.getState().sealQ;
  assert.equal(env.getState().sec, "PREVIOUS_ENCRYPTED_BLOB");
  assert.equal(env.getState().secFlag, "1");
});

test("M13-1: hydrateLocal keeps hydrated=false when Keystore decryption fails", async () => {
  const storage = makeMemoryStorage();
  storage.setItem("xcard.sec", "VALID_BLOB");
  storage.setItem("xcard.sec.on", "1");
  const lsLine = nativeSrc.match(/^const LS=.*$/m)?.[0];
  const hydrateFn = extractFunction(nativeSrc, "async function hydrateLocal()");
  const env = new Function(
    "localStorage",
    "kDec",
    "A",
    "console",
    `
    ${lsLine}
    let secOn = true, hydrated = false;
    ${hydrateFn}
    return { hydrateLocal, isHydrated: () => hydrated };
    `
  )(storage, async () => { throw new Error("Keystore locked"); }, () => ({ hydrate() {} }), { warn() {} });

  await env.hydrateLocal();
  assert.equal(env.isHydrated(), false, "hydrated must remain false if decryption fails");
});

// ---- 3. M13-4: Passphrase Cancellation Data Loss ----
test("M13-4: cancelling passphrase prompt in loadWholeApp preserves local decrypted cards and banks", async () => {
  const loadFn = extractFunction(nativeSrc, "async function loadWholeApp()");
  const salt = newSalt();
  const key = await makeKey("CorrectPass123", salt);
  const secrets = await sealWith(key, {
    cards: { c1: { num: "4000000000004242", extra: [] } },
    banks: { b1: { acc: "0000123456781234", extra: [] } },
    transactions: [],
  });

  const localState = {
    cards: [{ id: "c1", brand: "Visa", last4: "4242", num: "4000000000004242", cvv: "999" }],
    banks: [{ id: "b1", bank: "Demo Bank", last4: "1234", acc: "0000123456781234" }],
    transactions: [],
  };
  let replacedWith = null;

  const run = new Function(
    "tmo",
    "getDoc",
    "appDataDoc",
    "ensureKey",
    "openWith",
    "A",
    "LS",
    "txDeletedKey",
    "isDirty",
    "hasData",
    "mergeAppState",
    "mergeTransactions",
    "queueCloudSync",
    "syncWholeApp",
    "console",
    `let vkey=null, hydrated=false; ${loadFn} return loadWholeApp;`
  )(
    p => p,
    async () => ({
      exists: () => true,
      data: () => ({
        salt,
        secrets,
        state: {
          cards: [{ id: "c1", brand: "Visa", last4: "4242", num: "", cvv: "" }],
          banks: [{ id: "b1", bank: "Demo Bank", last4: "1234", acc: "" }],
        },
      }),
    }),
    () => ({}),
    async () => false, // user cancelled passphrase dialog
    openWith,
    () => ({
      get: () => localState,
      replaceFromCloud: st => { replacedWith = st; return true; },
    }),
    () => null,
    () => "xcard.tx.deleted.u1",
    () => false,
    s => (s.cards?.length || 0) + (s.banks?.length || 0) > 0,
    (l, r) => ({ ...r, ...l }),
    (a, b) => [...a, ...b],
    () => {},
    async () => {},
    { warn() {} }
  );

  const ok = await run();
  assert.equal(ok, false);
  assert.equal(replacedWith, null, "replaceFromCloud must not run when passphrase is cancelled");
  assert.equal(localState.cards[0].num, "4000000000004242");
  assert.equal(localState.cards[0].cvv, "999");
  assert.equal(localState.banks[0].acc, "0000123456781234");
});

// ---- 4. BUG-M3-01 / M14-2: CVV Persistence (Option A) ----
test("BUG-M3-01/M14-2 (Option A): new cards never store cvv locally, Firestore never receives cvv, legacy cvv stays encrypted", async () => {
  // Check index.html runProgress does not write cvv on new card objects
  const runProgSrc = extractFunction(indexHtml, "function runProgress()");
  assert.ok(!runProgSrc.includes("cvv:"), "runProgress must not assign cvv onto new cards");
  assert.ok(indexHtml.includes("isValidCvc(d.cvc,b)"), "CVC form validation must remain intact");

  // Check editCvv does not persist new CVVs
  const editCvvSrc = extractFunction(indexHtml, "function editCvv()");
  assert.ok(!editCvvSrc.includes("c.cvv=v"), "editCvv must not write new CVV values");
  assert.ok(editCvvSrc.includes("delete c.cvv"), "editCvv must still allow removing legacy CVV");

  // Check SECF preserves legacy local encrypted CVV (Option A)
  assert.ok(nativeSrc.includes("const SECF={cards:['num','cvv','extra'],banks:['acc','extra']};"));

  // Check syncWholeApp never writes cvv to Firestore state OR encrypted secrets
  const syncFn = extractFunction(nativeSrc, "async function syncWholeApp()");
  const salt = newSalt();
  const vkey = await makeKey("VaultPass1234", salt);
  let writtenDoc = null;
  const runSyncApp = new Function(
    "cloud", "db", "user", "vkey", "vsalt", "vcheck", "A", "hasData", "tmo", "getDoc", "setDoc",
    "appDataDoc", "LS", "txDeletedKey", "openWith", "sealWith", "serverTimestamp", "console",
    `let lastErr=null; ${syncFn} return syncWholeApp;`
  )(
    true, {}, () => ({ uid: "u1" }), vkey, salt, {},
    () => ({
      get: () => ({
        cards: [{ id: "c1", brand: "Visa", last4: "4242", num: "4000000000004242", cvv: "987", extra: [{ k: "Note", v: "ok" }] }],
        banks: [],
        transactions: [{ id: "t1", amount: 100 }],
      }),
    }),
    s => (s.cards?.length || 0) > 0,
    p => p,
    async () => ({ exists: () => false }),
    async (_ref, data) => { writtenDoc = data; },
    () => ({}),
    () => null,
    () => "xcard.tx.deleted.u1",
    openWith,
    sealWith,
    () => ({ _ts: true }),
    { warn() {} }
  );

  const ok = await runSyncApp();
  assert.equal(ok, true);
  assert.equal("cvv" in writtenDoc.state.cards[0], false, "Firestore plaintext state must not contain cvv");
  assert.equal("num" in writtenDoc.state.cards[0], false, "Firestore plaintext state must not contain PAN");
  const decSec = await openWith(vkey, writtenDoc.secrets);
  assert.equal(decSec.cards.c1.num, "4000000000004242", "PAN must remain preserved in encrypted secrets");
  assert.equal("cvv" in decSec.cards.c1, false, "Firestore encrypted secrets must never contain cvv");
});

// ---- 5. Phase 2: Gmail Optional & Startup Permissions ----
function buildPermHarness({ camera, notifications, tracking, gmailConnected, online = true, gmailThrows = false }) {
  const fnBody = extractFunction(nativeSrc, "async requestStartupPermissions()");
  let gmailOAuthCalls = 0;
  let createdOverlay = null;

  class FakeEl {
    constructor(html = "") {
      this.innerHTML = html;
      this.disabled = false;
      this.style = {};
      this.attrs = {};
      this.onclick = null;
      this.removed = false;
    }
    setAttribute(k, v) { this.attrs[k] = v; }
    addEventListener() {}
    remove() { this.removed = true; }
    querySelector(sel) {
      if (!this._children) this._children = { "#xp-list": new FakeEl(), "#xp-done": new FakeEl() };
      return this._children[sel] || null;
    }
  }

  const run = new Function(
    "Camera", "LocalNotifications", "XcardNotificationReader",
    "online", "auth", "tmo", "refreshGmailStatus", "gmailState",
    "ov", "rowsHook", "hold", "release", "importGmailTransactions",
    "A", "document", "App", "Browser",
    `return { ${fnBody} };`
  )(
    { checkPermissions: async () => ({ camera: camera ? "granted" : "denied" }), requestPermissions: async () => {} },
    { checkPermissions: async () => ({ display: notifications ? "granted" : "denied" }), requestPermissions: async () => {} },
    { status: async () => ({ enabled: tracking }), openSettings: async () => {} },
    online,
    { currentUser: { uid: "u1" } },
    p => p,
    async () => {
      if (gmailThrows) throw new Error("Worker unavailable");
      return { connected: gmailConnected };
    },
    { connected: gmailConnected },
    html => { createdOverlay = new FakeEl(html); return createdOverlay; },
    null,
    () => {},
    () => {},
    async () => { gmailOAuthCalls++; },
    () => ({ toast() {} }),
    { visibilityState: "visible", addEventListener() {}, removeEventListener() {} },
    { addListener: async () => ({ remove() {} }) },
    { addListener: async () => ({ remove() {} }) }
  );

  return { run, getOverlay: () => createdOverlay, getGmailOAuthCalls: () => gmailOAuthCalls };
}

test("Phase 2: Gmail skipped with required 3 granted bypasses Permission Manager without launching OAuth", async () => {
  const h = buildPermHarness({ camera: true, notifications: true, tracking: true, gmailConnected: false });
  const res = await h.run.requestStartupPermissions();
  assert.equal(res, true);
  assert.equal(h.getOverlay(), null, "Permission Manager must not block when required 3 are granted");
  assert.equal(h.getGmailOAuthCalls(), 0, "Must never auto-launch Gmail OAuth");
});

test("Phase 2: Gmail offline/unavailable does not block startup when required 3 permissions are granted", async () => {
  const h = buildPermHarness({ camera: true, notifications: true, tracking: true, gmailConnected: false, online: false, gmailThrows: true });
  const res = await h.run.requestStartupPermissions();
  assert.equal(res, true);
  assert.equal(h.getOverlay(), null);
  assert.equal(h.getGmailOAuthCalls(), 0);
});

test("Phase 2: Missing required permission still shows Optional Gmail label and keeps Continue disabled", async () => {
  const h = buildPermHarness({ camera: true, notifications: false, tracking: true, gmailConnected: false });
  const pending = h.run.requestStartupPermissions();
  await new Promise(r => setTimeout(r, 15));
  const o = h.getOverlay();
  assert.ok(o, "Overlay must appear when a required permission (Notifications) is missing");
  assert.ok(o.innerHTML.includes("Gmail Sync is optional"), "Subtitle must clearly state Gmail is optional");
  assert.ok(o.querySelector("#xp-list").innerHTML.includes("Optional"), "Gmail row must have Optional badge");
  assert.equal(o.querySelector("#xp-done").disabled, true, "Continue must stay disabled while Notifications is missing");
  assert.ok(!o.innerHTML.toLowerCase().includes("skip"), "Must not add a Skip button for required permissions");
  assert.equal(h.getGmailOAuthCalls(), 0);
  // Ensure test doesn't leak open promise handles
  assert.ok(pending instanceof Promise);
});

test("Phase 2: Gmail skipped does not disable local notification sync and Gmail stays connectable later", () => {
  const startFn = extractFunction(nativeSrc, "async function start()");
  const permIdx = startFn.indexOf("requestStartupPermissions()");
  const primeIdx = startFn.indexOf("primeAlertedPayments()");
  const syncIdx = startFn.indexOf("syncPaymentNotifications()");
  assert.ok(permIdx > 0 && primeIdx > permIdx && syncIdx > primeIdx, "Local payment tracking must run immediately after permissions");
  // Existing Profile Gmail connect action untouched
  assert.ok(indexHtml.includes('data-act="gmailImport"'), "Profile Gmail connect row must remain available");
  // Existing Back button guard on .xo overlays untouched
  assert.ok(nativeSrc.includes("if(document.querySelector('.xo'))return;"));
});
