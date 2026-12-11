const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const {initializeApp} = require("firebase-admin/app");
const {getAuth} = require("firebase-admin/auth");
const {getFirestore, Timestamp} = require("firebase-admin/firestore");
const crypto = require("node:crypto");
const nodemailer = require("nodemailer");

initializeApp();
const db = getFirestore();
const ESCROW_SECRET = defineSecret("XCARD_ESCROW_SECRET");
const SMTP_HOST = defineSecret("XCARD_SMTP_HOST");
const SMTP_PORT = defineSecret("XCARD_SMTP_PORT");
const SMTP_USER = defineSecret("XCARD_SMTP_USER");
const SMTP_PASS = defineSecret("XCARD_SMTP_PASS");
const MAIL_FROM = defineSecret("XCARD_MAIL_FROM");
const APP_URL = defineSecret("XCARD_APP_URL");

function keyBytes() {
  const value = ESCROW_SECRET.value();
  if (!/^[0-9a-f]{64}$/i.test(value)) throw new HttpsError("failed-precondition", "Vault recovery service is not configured.");
  return Buffer.from(value, "hex");
}
function sealKey(raw) {
  if (typeof raw !== "string" || !/^[A-Za-z0-9+/]{40,60}={0,2}$/.test(raw)) {
    throw new HttpsError("invalid-argument", "Invalid vault key.");
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyBytes(), iv);
  const ciphertext = Buffer.concat([cipher.update(raw, "utf8"), cipher.final()]);
  return {v: 1, iv: iv.toString("base64"), data: ciphertext.toString("base64"), tag: cipher.getAuthTag().toString("base64")};
}
function openKey(box) {
  try {
    if (!box || box.v !== 1) throw new Error("format");
    const decipher = crypto.createDecipheriv("aes-256-gcm", keyBytes(), Buffer.from(box.iv, "base64"));
    decipher.setAuthTag(Buffer.from(box.tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(box.data, "base64")), decipher.final()]).toString("utf8");
  } catch (_) {
    throw new HttpsError("failed-precondition", "Vault recovery data is unavailable.");
  }
}
function hashToken(token) { return crypto.createHash("sha256").update(token).digest("hex"); }
function requireUser(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  return request.auth.uid;
}
function mailer() {
  return nodemailer.createTransport({
    host: SMTP_HOST.value(),
    port: Number(SMTP_PORT.value() || 587),
    secure: Number(SMTP_PORT.value() || 587) === 465,
    auth: {user: SMTP_USER.value(), pass: SMTP_PASS.value()}
  });
}

exports.registerVaultEscrow = onCall({secrets: [ESCROW_SECRET], enforceAppCheck: true}, async (request) => {
  const uid = requireUser(request);
  const box = sealKey(request.data && request.data.key);
  await db.doc(`users/${uid}/private/vaultRecovery`).set({box, updatedAt: Timestamp.now()}, {merge: true});
  return {ok: true};
});

exports.requestVaultReset = onCall({secrets: [SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, APP_URL], enforceAppCheck: true}, async (request) => {
  const uid = requireUser(request);
  const user = await getAuth().getUser(uid);
  if (!user.email || user.emailVerified !== true) throw new HttpsError("failed-precondition", "A verified account email is required.");
  const recovery = await db.doc(`users/${uid}/private/vaultRecovery`).get();
  if (!recovery.exists || !recovery.data().box) throw new HttpsError("failed-precondition", "Email recovery has not been enabled for this vault yet. Unlock it once while online.");
  const now = Date.now();
  const recent = await db.collection("vaultResetRequests").where("uid", "==", uid).where("createdAt", ">", Timestamp.fromMillis(now - 60 * 60 * 1000)).get();
  if (recent.size >= 3) throw new HttpsError("resource-exhausted", "Too many reset requests. Try again later.");
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  await db.collection("vaultResetTokens").doc(tokenHash).set({
    uid, email: user.email, createdAt: Timestamp.now(),
    expiresAt: Timestamp.fromMillis(now + 15 * 60 * 1000), used: false
  });
  await db.collection("vaultResetRequests").add({uid, createdAt: Timestamp.now()});
  const base = APP_URL.value().replace(/\/$/, "");
  const link = `${base}/?xcardReset=${encodeURIComponent(token)}`;
  await mailer().sendMail({
    from: MAIL_FROM.value(), to: user.email, subject: "Reset your XCard vault passphrase",
    text: `A request was made to reset your XCard vault passphrase. Open this one-time link within 15 minutes:\n\n${link}\n\nIf you did not request this, ignore this email.`,
    html: `<p>A request was made to reset your XCard vault passphrase.</p><p><a href="${link}">Reset XCard passphrase</a></p><p>This one-time link expires in 15 minutes. If you did not request this, ignore this email.</p>`
  });
  return {ok: true};
});

exports.completeVaultReset = onCall({secrets: [ESCROW_SECRET], enforceAppCheck: true}, async (request) => {
  const token = request.data && request.data.token;
  if (typeof token !== "string" || token.length < 40 || token.length > 100) throw new HttpsError("invalid-argument", "Invalid reset link.");
  const ref = db.collection("vaultResetTokens").doc(hashToken(token));
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("permission-denied", "This reset link is invalid or already used.");
    const data = snap.data();
    if (data.used || data.expiresAt.toMillis() < Date.now()) throw new HttpsError("permission-denied", "This reset link has expired or was already used.");
    const escrowRef = db.doc(`users/${data.uid}/private/vaultRecovery`);
    const escrow = await tx.get(escrowRef);
    if (!escrow.exists) throw new HttpsError("failed-precondition", "Vault recovery is unavailable.");
    tx.update(ref, {used: true, usedAt: Timestamp.now()});
    return {key: openKey(escrow.data().box)};
  });
});
