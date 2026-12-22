// cloudflare/gmail-worker/node_modules/jose/dist/webapi/lib/buffer_utils.js
const encoder$1 = new TextEncoder();
const decoder$1 = new TextDecoder();
const strictDecoder = new TextDecoder("utf-8", { fatal: !0 });
function concat(...buffers) {
	const size = buffers.reduce((acc, { length }) => acc + length, 0), buf = new Uint8Array(size);
	let i = 0;
	for (const buffer of buffers) buf.set(buffer, i), i += buffer.length;
	return buf;
}
const NON_ASCII = /[^\x00-\x7f]/;
function encode(string) {
	if (typeof string == "string" && string.length >= 128) {
		if (NON_ASCII.test(string)) throw new TypeError("non-ASCII string encountered in encode()");
		return encoder$1.encode(string);
	}
	const bytes = new Uint8Array(string.length);
	for (let i = 0; i < string.length; i++) {
		const code = string.charCodeAt(i);
		if (code > 127) throw new TypeError("non-ASCII string encountered in encode()");
		bytes[i] = code;
	}
	return bytes;
}
function decodeBase64(encoded, url = !1) {
	if (Uint8Array.fromBase64) return Uint8Array.fromBase64(encoded, { alphabet: url ? "base64url" : "base64" });
	if (url) {
		if (encoded.includes("+") || encoded.includes("/")) throw new TypeError("Invalid base64url");
		encoded = encoded.replace(/-/g, "+").replace(/_/g, "/");
	}
	const binary = atob(encoded), bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes;
}
// cloudflare/gmail-worker/node_modules/jose/dist/webapi/util/errors.js
var JOSEError = class extends Error {
	static code = "ERR_JOSE_GENERIC";
	code = "ERR_JOSE_GENERIC";
	constructor(message, options) {
		super(message, options), this.name = this.constructor.name, Error.captureStackTrace?.(this, this.constructor);
	}
};
var JWTClaimValidationFailed = class extends JOSEError {
	static code = "ERR_JWT_CLAIM_VALIDATION_FAILED";
	code = "ERR_JWT_CLAIM_VALIDATION_FAILED";
	claim;
	reason;
	payload;
	constructor(message, payload, claim = "unspecified", reason = "unspecified") {
		super(message, { cause: {
			claim,
			reason,
			payload
		} }), this.claim = claim, this.reason = reason, this.payload = payload;
	}
};
var JWTExpired = class extends JOSEError {
	static code = "ERR_JWT_EXPIRED";
	code = "ERR_JWT_EXPIRED";
	claim;
	reason;
	payload;
	constructor(message, payload, claim = "unspecified", reason = "unspecified") {
		super(message, { cause: {
			claim,
			reason,
			payload
		} }), this.claim = claim, this.reason = reason, this.payload = payload;
	}
};
var JOSEAlgNotAllowed = class extends JOSEError {
	static code = "ERR_JOSE_ALG_NOT_ALLOWED";
	code = "ERR_JOSE_ALG_NOT_ALLOWED";
};
var JOSENotSupported = class extends JOSEError {
	static code = "ERR_JOSE_NOT_SUPPORTED";
	code = "ERR_JOSE_NOT_SUPPORTED";
};
var JWSInvalid = class extends JOSEError {
	static code = "ERR_JWS_INVALID";
	code = "ERR_JWS_INVALID";
};
var JWTInvalid = class extends JOSEError {
	static code = "ERR_JWT_INVALID";
	code = "ERR_JWT_INVALID";
};
var JWKSInvalid = class extends JOSEError {
	static code = "ERR_JWKS_INVALID";
	code = "ERR_JWKS_INVALID";
};
var JWKSNoMatchingKey = class extends JOSEError {
	static code = "ERR_JWKS_NO_MATCHING_KEY";
	code = "ERR_JWKS_NO_MATCHING_KEY";
	constructor(message = "no applicable key found in the JSON Web Key Set", options) {
		super(message, options);
	}
};
var JWKSMultipleMatchingKeys = class extends JOSEError {
	[Symbol.asyncIterator] = async function* () {};
	static code = "ERR_JWKS_MULTIPLE_MATCHING_KEYS";
	code = "ERR_JWKS_MULTIPLE_MATCHING_KEYS";
	constructor(message = "multiple matching keys found in the JSON Web Key Set", options) {
		super(message, options);
	}
};
var JWKSTimeout = class extends JOSEError {
	static code = "ERR_JWKS_TIMEOUT";
	code = "ERR_JWKS_TIMEOUT";
	constructor(message = "request timed out", options) {
		super(message, options);
	}
};
var JWSSignatureVerificationFailed = class extends JOSEError {
	static code = "ERR_JWS_SIGNATURE_VERIFICATION_FAILED";
	code = "ERR_JWS_SIGNATURE_VERIFICATION_FAILED";
	constructor(message = "signature verification failed", options) {
		super(message, options);
	}
};
// cloudflare/gmail-worker/node_modules/jose/dist/webapi/util/base64url.js
const invalid = "The input to be decoded is not correctly encoded.";
function decode(input) {
	try {
		return decodeBase64(typeof input == "string" ? input : decoder$1.decode(input), !0);
	} catch (cause) {
		throw new TypeError(invalid, { cause });
	}
}
// cloudflare/gmail-worker/node_modules/jose/dist/webapi/lib/validate.js
function isObject(input) {
	if (typeof input != "object" || input === null || Object.prototype.toString.call(input) !== "[object Object]") return !1;
	const prototype = Object.getPrototypeOf(input);
	return prototype === null || Object.getPrototypeOf(prototype) === null;
}
function isJwkSet(input) {
	return isObject(input) && Array.isArray(input.keys) && Array.from(input.keys).every(isObject);
}
function isDisjoint(...headers) {
	const parameters = /* @__PURE__ */ new Set();
	for (const header of headers) if (header) for (const parameter of Object.keys(header)) {
		if (parameters.has(parameter)) return !1;
		parameters.add(parameter);
	}
	return !0;
}
function decodeBase64url(value, label, ErrorClass) {
	try {
		return decode(value);
	} catch (cause) {
		throw new ErrorClass(`Failed to base64url decode the ${label}`, { cause });
	}
}
function encodeAsciiMember(value, label, ErrorClass) {
	try {
		return encode(value);
	} catch (cause) {
		throw new ErrorClass(`The ${label} is not a valid base64url string`, { cause });
	}
}
function parseJoseHeader(encodedProtectedHeader, ErrorClass, message) {
	let parsed;
	try {
		parsed = JSON.parse(strictDecoder.decode(decode(encodedProtectedHeader)));
	} catch (cause) {
		throw new ErrorClass(message, { cause });
	}
	if (!isObject(parsed)) throw new ErrorClass(message);
	return parsed;
}
const JWS_RECOGNIZED = {
	__proto__: null,
	b64: !0
};
function validateAlgorithms(option, algorithms) {
	if (algorithms !== void 0 && (!Array.isArray(algorithms) || algorithms.some((s) => typeof s != "string"))) throw new TypeError(`"${option}" option must be an array of strings`);
	return algorithms === void 0 ? void 0 : new Set(algorithms);
}
function validateCrit(Err, recognizedDefault, recognizedOption, protectedHeader, joseHeader) {
	if (joseHeader.crit !== void 0 && protectedHeader?.crit === void 0) throw new Err("\"crit\" (Critical) Header Parameter MUST be integrity protected");
	if (!protectedHeader || protectedHeader.crit === void 0) return [];
	if (!Array.isArray(protectedHeader.crit) || protectedHeader.crit.length === 0 || protectedHeader.crit.some((input) => typeof input != "string" || input.length === 0)) throw new Err("\"crit\" (Critical) Header Parameter MUST be an array of non-empty strings when present");
	const recognized = recognizedOption === void 0 ? recognizedDefault : {
		__proto__: null,
		...recognizedOption,
		...recognizedDefault
	};
	for (const parameter of protectedHeader.crit) {
		if (!(parameter in recognized)) throw new JOSENotSupported(`Extension Header Parameter "${parameter}" is not recognized`);
		if (!Object.hasOwn(joseHeader, parameter) || joseHeader[parameter] === void 0) throw new Err(`Extension Header Parameter "${parameter}" is missing`);
		if (recognized[parameter] && (!Object.hasOwn(protectedHeader, parameter) || protectedHeader[parameter] === void 0)) throw new Err(`Extension Header Parameter "${parameter}" MUST be integrity protected`);
	}
	return protectedHeader.crit;
}
function validateB64(protectedHeader, extensions) {
	if (extensions.includes("b64")) {
		const b64 = protectedHeader.b64;
		if (typeof b64 != "boolean") throw new JWSInvalid("The \"b64\" (base64url-encode payload) Header Parameter must be a boolean");
		return b64;
	}
	return !0;
}
// cloudflare/gmail-worker/node_modules/jose/dist/webapi/lib/key.js
const tag = (key) => key[Symbol.toStringTag];
const jwkMatchesOp = (entry, key, usage) => {
	const { alg } = entry;
	if (key.use !== void 0) {
		const expected = usage === "sign" || usage === "verify" ? "sig" : "enc";
		if (key.use !== expected) throw new TypeError(`Invalid key for this operation, its "use" must be "${expected}" when present`);
	}
	if (key.kty === "AKP" && key.alg === void 0) throw new TypeError("missing \"alg\" (Algorithm) Parameter value");
	if (key.alg !== void 0 && key.alg !== alg) throw new TypeError(`Invalid key for this operation, its "alg" must be "${alg}" when present`);
	if (Array.isArray(key.key_ops)) {
		const expectedKeyOp = usage === "encrypt" || usage === "decrypt" ? entry.ops?.[usage === "encrypt" ? 0 : 1] : usage;
		if (expectedKeyOp && !key.key_ops.includes(expectedKeyOp)) throw new TypeError(`Invalid key for this operation, its "key_ops" must include "${expectedKeyOp}" when present`);
	}
};
async function prepareKey(entry, key, usage) {
	const { alg, secret } = entry, requiresPrivateKey = usage === "decrypt" || usage === "sign";
	if (secret && key instanceof Uint8Array) return key;
	let normalized, keyObject;
	if (isObject(key)) {
		if (normalized = normalizeJwk(key), typeof normalized.kty != "string") throw invalidKeyType(alg, key, secret);
		if (!(secret ? normalized.kty === "oct" && typeof normalized.k == "string" : normalized.kty !== "oct" && (requiresPrivateKey ? normalized.kty === "AKP" && typeof normalized.priv == "string" || typeof normalized.d == "string" : normalized.d === void 0 && normalized.priv === void 0))) throw new TypeError(secret ? "JSON Web Key for symmetric algorithms must have JWK \"kty\" (Key Type) equal to \"oct\" and the JWK \"k\" (Key Value) present" : `JSON Web Key for this operation must be a ${requiresPrivateKey ? "private" : "public"} JWK`);
		if (jwkMatchesOp(entry, normalized, usage), normalized.kty === "oct") return decode(normalized.k);
		if (!Object.isFrozen(key)) {
			const { key_ops } = key;
			Array.isArray(key_ops) && Object.freeze(key_ops), Object.freeze(key);
		}
	} else {
		if (!isKeyLike(key)) throw invalidKeyType(alg, key, secret);
		const expectedType = secret ? "secret" : requiresPrivateKey ? "private" : "public";
		if (key.type !== expectedType && (secret || [
			"secret",
			"public",
			"private"
		].includes(key.type))) throw new TypeError(`${tag(key)} instances must be of type "${expectedType}" for the ${alg} algorithm`);
		if (isCryptoKey(key)) return key;
		if (keyObject = key, keyObject.type === "secret") return keyObject.export();
	}
	cache ||= /* @__PURE__ */ new WeakMap();
	const cacheKey = key;
	let cached = cache.get(cacheKey);
	if (cached?.[alg]) return cached[alg];
	if (cached || cache.set(cacheKey, cached = {}), keyObject && typeof keyObject.toCryptoKey == "function") {
		const isPublic = keyObject.type === "public", crv = nist[keyObject.asymmetricKeyDetails?.namedCurve], params = entry.resolve?.({
			crv,
			asymmetricKeyType: keyObject.asymmetricKeyType
		}) ?? entry.subtle;
		return cached[alg] = keyObject.toCryptoKey(params, isPublic, entry.usages[isPublic ? 0 : 1]);
	}
	return normalized ??= keyObject.export({ format: "jwk" }), normalized.alg = alg, cached[alg] = await jwkToKey(entry, normalized);
}
let cache;
const nist = {
	__proto__: null,
	prime256v1: "P-256",
	secp384r1: "P-384",
	secp521r1: "P-521"
};
const isCryptoKey = (key) => {
	if (key?.[Symbol.toStringTag] === "CryptoKey") return !0;
	try {
		return key instanceof CryptoKey;
	} catch {
		return !1;
	}
};
const isKeyObject = (key) => key?.[Symbol.toStringTag] === "KeyObject";
const isKeyLike = (key) => isCryptoKey(key) || isKeyObject(key);
function message(msg, actual, ...types) {
	if (types.length > 2) {
		const last = types.pop();
		msg += `one of type ${types.join(", ")}, or ${last}.`;
	} else types.length === 2 ? msg += `one of type ${types[0]} or ${types[1]}.` : msg += `of type ${types[0]}.`;
	return actual == null ? msg += ` Received ${actual}` : typeof actual == "function" && actual.name ? msg += ` Received function ${actual.name}` : typeof actual == "object" && actual != null && actual.constructor?.name && (msg += ` Received an instance of ${actual.constructor.name}`), msg;
}
function invalidKeyType(alg, actual, secret) {
	const types = [
		"CryptoKey",
		"KeyObject",
		"JSON Web Key"
	];
	return secret && types.push("Uint8Array"), new TypeError(message(`Key for the ${alg} algorithm must be `, actual, ...types));
}
const unusable = (name, prop = "algorithm.name") => /* @__PURE__ */ new TypeError(`CryptoKey does not support this operation, its ${prop} must be ${name}`);
function checkUsage(key, usage) {
	if (usage && !key.usages.includes(usage)) throw new TypeError(`CryptoKey does not support this operation, its usages must include ${usage}.`);
}
function checkModulusLength(alg, key) {
	const { modulusLength } = key.algorithm;
	if (typeof modulusLength != "number" || modulusLength < 2048) throw new TypeError(`${alg} requires key modulusLength to be 2048 bits or larger`);
}
function checkCryptoKey(key, expected, usage) {
	const algorithm = key.algorithm;
	if (algorithm.name !== expected.name) throw unusable(expected.name);
	if (expected.hash && algorithm.hash?.name !== expected.hash) throw unusable(expected.hash, "algorithm.hash");
	if (expected.namedCurve && algorithm.namedCurve !== expected.namedCurve) throw unusable(expected.namedCurve, "algorithm.namedCurve");
	if (expected.length !== void 0 && algorithm.length !== expected.length) throw unusable(expected.length, "algorithm.length");
	checkUsage(key, usage);
}
function snapshotJwk(jwk) {
	return {
		__proto__: null,
		...jwk
	};
}
function normalizeJwk(jwk) {
	const normalized = snapshotJwk(jwk);
	if (normalized.ext !== void 0 && typeof normalized.ext != "boolean") throw new TypeError("\"ext\" (Extractable) Parameter must be a boolean");
	if (normalized.key_ops !== void 0) {
		const value = normalized.key_ops, keyOps = Array.isArray(value) ? [...value] : void 0;
		if (!keyOps || keyOps.some((operation) => typeof operation != "string") || new Set(keyOps).size !== keyOps.length) throw new TypeError("\"key_ops\" (Key Operations) Parameter must be an array of unique strings");
		normalized.key_ops = keyOps;
	}
	return normalized;
}
async function jwkToKey(entry, jwk, extractable) {
	if (!entry.kty.includes(jwk.kty)) throw new JOSENotSupported("Invalid or unsupported JWK \"alg\" (Algorithm) Parameter value");
	const algorithm = entry.resolve?.({
		kty: jwk.kty,
		crv: jwk.crv
	}) ?? entry.subtle, isPrivate = !!(jwk.d || jwk.priv), keyData = {
		...jwk,
		ext: extractable ?? jwk.ext
	};
	return keyData.kty !== "AKP" && delete keyData.alg, delete keyData.use, crypto.subtle.importKey("jwk", keyData, algorithm, keyData.ext ?? !isPrivate, jwk.key_ops ?? entry.usages[isPrivate ? 1 : 0]);
}
async function rawKey(key, expected, usage, extractable = !1) {
	return key instanceof Uint8Array && (key = await crypto.subtle.importKey("raw", key, expected, extractable, [usage])), checkCryptoKey(key, expected, usage), key;
}
// cloudflare/gmail-worker/node_modules/jose/dist/webapi/lib/key_descriptor.js
function table(entries) {
	const out = { __proto__: null };
	for (const alg in entries) out[alg] = {
		...entries[alg],
		alg
	};
	return out;
}
// cloudflare/gmail-worker/node_modules/jose/dist/webapi/lib/jws_algorithms.js
const sig = [["verify"], ["sign"]];
function hmac$1(bits) {
	const subtle = {
		name: "HMAC",
		hash: `SHA-${bits}`
	};
	return {
		kty: ["oct"],
		secret: !0,
		subtle,
		signing: subtle,
		usages: sig
	};
}
function rsa(bits, saltLength) {
	const subtle = {
		name: saltLength ? "RSA-PSS" : "RSASSA-PKCS1-v1_5",
		hash: `SHA-${bits}`
	};
	return {
		kty: ["RSA"],
		subtle,
		signing: saltLength ? {
			...subtle,
			saltLength
		} : subtle,
		usages: sig,
		minRsaBits: 2048
	};
}
function ecdsa(crv, bits) {
	return {
		kty: ["EC"],
		crv,
		rawKeyFormats: ["raw"],
		subtle: {
			name: "ECDSA",
			namedCurve: crv
		},
		signing: {
			name: "ECDSA",
			hash: `SHA-${bits}`
		},
		usages: sig
	};
}
function eddsa() {
	const subtle = { name: "Ed25519" };
	return {
		kty: ["OKP"],
		crv: "Ed25519",
		rawKeyFormats: ["raw"],
		subtle,
		signing: subtle,
		usages: sig
	};
}
function mldsa(parameterSet) {
	const subtle = { name: `ML-DSA-${parameterSet}` };
	return {
		kty: ["AKP"],
		rawKeyFormats: ["raw-public", "raw-seed"],
		subtle,
		signing: subtle,
		usages: sig
	};
}
const JWS = table({
	HS256: hmac$1(256),
	HS384: hmac$1(384),
	HS512: hmac$1(512),
	RS256: rsa(256),
	RS384: rsa(384),
	RS512: rsa(512),
	PS256: rsa(256, 32),
	PS384: rsa(384, 48),
	PS512: rsa(512, 64),
	ES256: ecdsa("P-256", 256),
	ES384: ecdsa("P-384", 384),
	ES512: ecdsa("P-521", 512),
	EdDSA: eddsa(),
	Ed25519: eddsa(),
	"ML-DSA-44": mldsa(44),
	"ML-DSA-65": mldsa(65),
	"ML-DSA-87": mldsa(87)
});
function jwsAlgorithm(alg) {
	const entry = typeof alg == "string" ? JWS[alg] : void 0;
	if (!entry) throw new JOSENotSupported(`alg ${alg} is not supported either by JOSE or your javascript runtime`);
	return entry;
}
// cloudflare/gmail-worker/node_modules/jose/dist/webapi/lib/jws_verify.js
function prepareVerify(options) {
	return [options && validateAlgorithms("algorithms", options.algorithms), options?.crit];
}
function parseProtectedHeader(encodedProtectedHeader) {
	return encodedProtectedHeader === void 0 ? {} : parseJoseHeader(encodedProtectedHeader, JWSInvalid, "JWS Protected Header is invalid");
}
function encodeCompactUnencodedPayload(payload) {
	try {
		return encode(payload);
	} catch (cause) {
		throw new JWSInvalid("JWS Compact Serialization payload must use only ASCII characters", { cause });
	}
}
async function verifySignature(jws, shared, key, encodeUnencodedPayload, parsedProtected) {
	const { protected: encodedProtectedHeader, header, payload: inputPayload } = jws, protectedHeader = parsedProtected ?? parseProtectedHeader(encodedProtectedHeader);
	if (!isDisjoint(protectedHeader, header)) throw new JWSInvalid("JWS Protected and JWS Unprotected Header Parameter names must be disjoint");
	const joseHeader = {
		...protectedHeader,
		...header
	}, b64 = validateB64(protectedHeader, validateCrit(JWSInvalid, JWS_RECOGNIZED, shared[1], protectedHeader, joseHeader)), { alg } = joseHeader;
	if (typeof alg != "string" || !alg) throw new JWSInvalid("JWS \"alg\" (Algorithm) Header Parameter missing or invalid");
	if (shared[0] && !shared[0].has(alg)) throw new JOSEAlgNotAllowed("\"alg\" (Algorithm) Header Parameter value not allowed");
	if (b64) {
		if (typeof inputPayload != "string") throw new JWSInvalid("JWS Payload must be a string");
	} else if (typeof inputPayload != "string" && !(inputPayload instanceof Uint8Array)) throw new JWSInvalid("JWS Payload must be a string or an Uint8Array instance");
	const signingPayload = b64 || typeof inputPayload != "string" ? inputPayload : encodeUnencodedPayload(inputPayload);
	let resolvedKey = !1;
	typeof key == "function" && (key = await key(structuredClone(protectedHeader), structuredClone(jws)), resolvedKey = !0);
	const entry = jwsAlgorithm(alg), signingInput = concat(encodedProtectedHeader !== void 0 ? encode(encodedProtectedHeader) : /* @__PURE__ */ new Uint8Array(), encode("."), typeof signingPayload == "string" ? shared[2] ??= encodeAsciiMember(signingPayload, "payload", JWSInvalid) : signingPayload), signature = decodeBase64url(jws.signature, "signature", JWSInvalid), verificationKey = await prepareKey(entry, key, "verify"), cryptoKey = await rawKey(verificationKey, entry.subtle, "verify");
	entry.minRsaBits && checkModulusLength(entry.alg, cryptoKey);
	let verified = !1;
	try {
		verified = await crypto.subtle.verify(entry.signing, cryptoKey, signature, signingInput);
	} catch (cause) {
		throw new JWSSignatureVerificationFailed(void 0, { cause });
	}
	if (!verified) throw new JWSSignatureVerificationFailed();
	const result = { payload: typeof signingPayload == "string" ? decodeBase64url(signingPayload, "payload", JWSInvalid) : signingPayload };
	return encodedProtectedHeader !== void 0 && (result.protectedHeader = protectedHeader), header !== void 0 && (result.unprotectedHeader = header), resolvedKey ? [{
		...result,
		key: verificationKey
	}, b64] : [result, b64];
}
async function verifyCompact(jws, shared, key) {
	if (jws instanceof Uint8Array && (jws = decoder$1.decode(jws)), typeof jws != "string") throw new JWSInvalid("Compact JWS must be a string or Uint8Array");
	const { 0: protectedHeader, 1: payload, 2: signature, length } = jws.split(".");
	if (length !== 3) throw new JWSInvalid("Invalid Compact JWS");
	return verifySignature({
		payload,
		protected: protectedHeader,
		signature
	}, shared, key, encodeCompactUnencodedPayload);
}
// cloudflare/gmail-worker/node_modules/jose/dist/webapi/lib/jwt_claims_set.js
const epoch = (date) => Math.floor(date.getTime() / 1e3);
const multipliers = {
	s: 1,
	m: 60,
	h: 3600,
	d: 86400,
	w: 604800,
	y: 31557600
};
const REGEX = /^(\+|\-)? ?(\d+|\d+\.\d+) ?(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|years?|yrs?|y)(?: (ago|from now))?$/i;
const checkFailed = "check_failed";
function invalidDuration() {
	throw new TypeError("Invalid time period format");
}
function secs(str) {
	typeof str != "string" && invalidDuration();
	const matched = REGEX.exec(str);
	(!matched || matched[4] && matched[1]) && invalidDuration();
	const value = parseFloat(matched[2]), durationSeconds = Math.round(value * multipliers[matched[3][0].toLowerCase()]);
	return Number.isFinite(durationSeconds) || invalidDuration(), matched[1] === "-" || matched[4]?.toLowerCase() === "ago" ? -durationSeconds : durationSeconds;
}
function validateInput(label, input) {
	if (!Number.isFinite(input)) throw new TypeError(`Invalid ${label} input`);
	return input;
}
const normalizeTyp = (value) => {
	const normalized = value.toLowerCase();
	return value.includes("/") ? normalized : `application/${normalized}`;
};
const checkAudiencePresence = (audPayload, audOption) => {
	if (typeof audOption == "string") audOption = [audOption];
	else if (!Array.isArray(audOption)) return !1;
	return typeof audPayload == "string" ? audOption.includes(audPayload) : Array.isArray(audPayload) ? audOption.some((aud) => typeof aud == "string" && audPayload.includes(aud)) : !1;
};
function validateNumericDate(claimsSet, claim, required = !1) {
	const value = claimsSet[claim];
	if (!(value === void 0 && !required)) {
		if (typeof value != "number") throw new JWTClaimValidationFailed(`"${claim}" claim must be a number`, claimsSet, claim, "invalid");
		return value;
	}
}
function unexpectedClaim(claimsSet, claim) {
	throw new JWTClaimValidationFailed(`unexpected "${claim}" claim value`, claimsSet, claim, checkFailed);
}
function validateClaimsSet(protectedHeader, claimsSetBytes, options = {}) {
	let claimsSet;
	try {
		claimsSet = JSON.parse(strictDecoder.decode(claimsSetBytes));
	} catch (cause) {
		throw new JWTInvalid("JWT Claims Set must be a top-level JSON object", { cause });
	}
	if (!isObject(claimsSet)) throw new JWTInvalid("JWT Claims Set must be a top-level JSON object");
	const { typ } = options;
	if (typ !== void 0 && (typeof protectedHeader.typ != "string" || normalizeTyp(protectedHeader.typ) !== normalizeTyp(typ))) throw new JWTClaimValidationFailed("unexpected \"typ\" JWT header value", claimsSet, "typ", checkFailed);
	const { requiredClaims = [], issuer, subject, audience, maxTokenAge } = options, presenceCheck = [...requiredClaims];
	maxTokenAge !== void 0 && presenceCheck.push("iat"), audience !== void 0 && presenceCheck.push("aud"), subject !== void 0 && presenceCheck.push("sub"), issuer !== void 0 && presenceCheck.push("iss");
	for (const claim of new Set(presenceCheck.reverse())) if (!Object.hasOwn(claimsSet, claim)) throw new JWTClaimValidationFailed(`missing required "${claim}" claim`, claimsSet, claim, "missing");
	issuer !== void 0 && !(Array.isArray(issuer) ? issuer : [issuer]).includes(claimsSet.iss) && unexpectedClaim(claimsSet, "iss"), subject !== void 0 && claimsSet.sub !== subject && unexpectedClaim(claimsSet, "sub"), audience !== void 0 && !checkAudiencePresence(claimsSet.aud, audience) && unexpectedClaim(claimsSet, "aud");
	const { clockTolerance } = options;
	let tolerance = 0;
	if (typeof clockTolerance == "string") tolerance = secs(clockTolerance);
	else if (clockTolerance !== void 0) {
		if (typeof clockTolerance != "number") throw new TypeError("Invalid clockTolerance option type");
		tolerance = clockTolerance;
	}
	if (validateInput("clockTolerance option", tolerance), tolerance < 0) throw new TypeError("Invalid clockTolerance option input");
	const { currentDate } = options, now = validateInput("currentDate option", epoch(currentDate === void 0 ? /* @__PURE__ */ new Date() : currentDate)), iat = validateNumericDate(claimsSet, "iat", maxTokenAge !== void 0), nbf = validateNumericDate(claimsSet, "nbf");
	if (nbf !== void 0 && nbf > now + tolerance) throw new JWTClaimValidationFailed("\"nbf\" claim timestamp check failed", claimsSet, "nbf", checkFailed);
	const exp = validateNumericDate(claimsSet, "exp");
	if (exp !== void 0 && exp <= now - tolerance) throw new JWTExpired("\"exp\" claim timestamp check failed", claimsSet, "exp", checkFailed);
	if (maxTokenAge !== void 0) {
		const age = now - iat, max = validateInput("maxTokenAge option", typeof maxTokenAge == "number" ? maxTokenAge : secs(maxTokenAge));
		if (max < 0) throw new TypeError("Invalid maxTokenAge option input");
		if (age - tolerance > max) throw new JWTExpired("\"iat\" claim timestamp check failed (too far in the past)", claimsSet, "iat", checkFailed);
		if (age < -tolerance) throw new JWTClaimValidationFailed("\"iat\" claim timestamp check failed (it should be in the past)", claimsSet, "iat", checkFailed);
	}
	return claimsSet;
}
// cloudflare/gmail-worker/node_modules/jose/dist/webapi/jwt/verify.js
async function jwtVerify(jwt, key, options) {
	const [verified, b64] = await verifyCompact(jwt, prepareVerify(options), key);
	if (!b64) throw new JWTInvalid("JWTs MUST NOT use unencoded payload");
	const payload = validateClaimsSet(verified.protectedHeader, verified.payload, options);
	return {
		...verified,
		payload
	};
}
// cloudflare/gmail-worker/node_modules/jose/dist/webapi/jwks/local.js
function isUsableJWK(jwk, entry, alg, kid) {
	const { kty, key_ops: keyOps, ext, kid: jwkKid, alg: jwkAlg, use, crv } = jwk;
	return (ext === void 0 || typeof ext == "boolean") && (keyOps === void 0 || Array.isArray(keyOps) && keyOps.every((operation, index) => typeof operation == "string" && keyOps.indexOf(operation) === index) && keyOps.includes("verify")) && entry.kty.includes(kty) && (kid === void 0 || typeof kid == "string" && kid === jwkKid) && (jwkAlg === void 0 ? kty !== "AKP" : alg === jwkAlg) && (use === void 0 || use === "sig") && (!entry.crv || crv === entry.crv);
}
async function importWithAlgCache(cache, jwk, entry) {
	const cached = cache.get(jwk) || cache.set(jwk, {}).get(jwk), { alg } = entry;
	if (cached[alg] === void 0) {
		const pending = jwkToKey(entry, jwk, !0).then((key) => {
			if (key.type !== "public") throw new JWKSInvalid("JSON Web Key Set members must be public keys");
			return cached[alg] = key, key;
		}).catch((error) => {
			throw cached[alg] === pending && delete cached[alg], error;
		});
		cached[alg] = pending;
	}
	return cached[alg];
}
function createLocalJWKSet(jwks) {
	let snapshot;
	try {
		snapshot = structuredClone(jwks);
	} catch (cause) {
		throw new JWKSInvalid("JSON Web Key Set malformed", { cause });
	}
	if (!isJwkSet(snapshot)) throw new JWKSInvalid("JSON Web Key Set malformed");
	const metadata = snapshot.keys.map((jwk) => {
		const normalized = snapshotJwk(jwk);
		return Array.isArray(normalized.key_ops) && (normalized.key_ops = [...normalized.key_ops]), normalized;
	}), cached = /* @__PURE__ */ new WeakMap();
	return Object.defineProperty(async (protectedHeader, token) => {
		const { alg, kid } = {
			...protectedHeader,
			...token?.header
		}, entry = typeof alg == "string" ? JWS[alg] : void 0;
		if (!entry || entry.secret) throw new JOSENotSupported("Unsupported \"alg\" value for a JSON Web Key Set");
		const candidates = snapshot.keys.filter((_, index) => isUsableJWK(metadata[index], entry, alg, kid)), { 0: jwk, length } = candidates;
		if (!length) throw new JWKSNoMatchingKey();
		if (length !== 1) {
			const error = new JWKSMultipleMatchingKeys();
			throw error[Symbol.asyncIterator] = async function* () {
				for (const jwk2 of candidates) try {
					yield await importWithAlgCache(cached, jwk2, entry);
				} catch {}
			}, error;
		}
		return importWithAlgCache(cached, jwk, entry);
	}, "jwks", { value: () => structuredClone(snapshot) });
}
// cloudflare/gmail-worker/node_modules/jose/dist/webapi/jwks/remote.js
function isCloudflareWorkers() {
	return typeof WebSocketPair < "u" || typeof navigator < "u" && navigator.userAgent === "Cloudflare-Workers" || typeof EdgeRuntime < "u" && EdgeRuntime === "vercel";
}
let USER_AGENT;
(typeof navigator > "u" || !navigator.userAgent?.startsWith?.("Mozilla/5.0 ")) && (USER_AGENT = "jose/v6.3.1");
const customFetch = /* @__PURE__ */ Symbol();
async function fetchJwks(url, headers, signal, fetchImpl = fetch) {
	const response = await fetchImpl(url, {
		method: "GET",
		signal,
		redirect: "manual",
		headers
	}).catch((err) => {
		throw err.name === "TimeoutError" ? new JWKSTimeout(void 0, { cause: err }) : err;
	});
	if (response.status !== 200) throw new JOSEError("Expected 200 OK from the JSON Web Key Set HTTP response");
	try {
		return await response.json();
	} catch (cause) {
		throw signal.aborted ? new JWKSTimeout(void 0, { cause }) : new JOSEError("Failed to parse the JSON Web Key Set HTTP response as JSON", { cause });
	}
}
const jwksCache = /* @__PURE__ */ Symbol();
function isFreshFor(timestamp, duration) {
	return Number.isFinite(timestamp) && Date.now() < timestamp + duration;
}
function validateDuration(value, fallback, option) {
	if (Number.isNaN(value)) throw new TypeError(`"${option}" option must not be NaN`);
	if (typeof value == "number" && value < 0) throw new TypeError(`"${option}" option must not be negative`);
	return typeof value == "number" ? value : fallback;
}
function createRemoteJWKSet(url, options) {
	if (!(url instanceof URL)) throw new TypeError("url must be an instance of URL");
	const href = new URL(url.href).href, opts = options ?? {}, timeoutOption = opts.timeoutDuration;
	if (typeof timeoutOption == "number" && (!Number.isInteger(timeoutOption) || timeoutOption < 0)) throw new TypeError("\"timeoutDuration\" option must be a non-negative integer");
	const timeoutDuration = typeof timeoutOption == "number" ? timeoutOption : 5e3, cooldownDuration = validateDuration(opts.cooldownDuration, 3e4, "cooldownDuration"), cacheMaxAge = validateDuration(opts.cacheMaxAge, 6e5, "cacheMaxAge"), headers = new Headers(opts.headers);
	USER_AGENT && !headers.has("User-Agent") && headers.set("User-Agent", USER_AGENT), headers.has("accept") || headers.set("accept", "application/json, application/jwk-set+json");
	const fetchImpl = opts[customFetch], cache = opts[jwksCache];
	let jwksTimestamp, pendingFetch, reloadSequence = 0, appliedSequence = 0, local;
	if (cache && typeof cache == "object") {
		const { uat, jwks } = cache;
		isFreshFor(uat, cacheMaxAge) && isJwkSet(jwks) && (jwksTimestamp = uat, local = createLocalJWKSet(jwks));
	}
	const reload = async () => {
		if (pendingFetch && isCloudflareWorkers() && (pendingFetch = void 0), !pendingFetch) {
			const sequence = ++reloadSequence, current = pendingFetch = fetchJwks(href, headers, AbortSignal.timeout(timeoutDuration), fetchImpl).then((json) => {
				const next = createLocalJWKSet(json);
				if (sequence <= appliedSequence) return;
				local = next;
				const updatedAt = Date.now();
				cache && (cache.uat = updatedAt, cache.jwks = json), jwksTimestamp = updatedAt, appliedSequence = sequence;
			}).finally(() => {
				pendingFetch === current && (pendingFetch = void 0);
			});
		}
		await pendingFetch;
	};
	return Object.defineProperties(async (protectedHeader, token) => {
		(!local || !isFreshFor(jwksTimestamp, cacheMaxAge)) && await reload();
		try {
			return await local(protectedHeader, token);
		} catch (err) {
			if (err instanceof JWKSNoMatchingKey && !isFreshFor(jwksTimestamp, cooldownDuration)) return await reload(), local(protectedHeader, token);
			throw err;
		}
	}, {
		coolingDown: {
			get: () => isFreshFor(jwksTimestamp, cooldownDuration),
			enumerable: !0
		},
		fresh: {
			get: () => isFreshFor(jwksTimestamp, cacheMaxAge),
			enumerable: !0
		},
		reload: {
			value: reload,
			enumerable: !0
		},
		reloading: {
			get: () => !!pendingFetch,
			enumerable: !0
		},
		jwks: {
			value: () => local?.jwks(),
			enumerable: !0
		}
	});
}
// cloudflare/gmail-worker/src/xora.js
const TOOLS = [
	{
		name: "get_transactions",
		description: "Read recent XCard transactions. Never invent transaction data.",
		parameters: {
			type: "OBJECT",
			properties: {
				direction: {
					type: "STRING",
					enum: ["income", "expense"]
				},
				status: { type: "STRING" }
			},
			required: []
		}
	},
	{
		name: "get_cards",
		description: "List saved cards with masked last four digits only.",
		parameters: {
			type: "OBJECT",
			properties: {},
			required: []
		}
	},
	{
		name: "get_banks",
		description: "List saved bank accounts with masked last four digits only.",
		parameters: {
			type: "OBJECT",
			properties: {},
			required: []
		}
	},
	{
		name: "report_summary",
		description: "Get current calendar month's income and expense totals.",
		parameters: {
			type: "OBJECT",
			properties: {},
			required: []
		}
	},
	{
		name: "add_transaction",
		description: "Add one manual transaction after the app asks for confirmation.",
		parameters: {
			type: "OBJECT",
			properties: {
				amount: { type: "NUMBER" },
				direction: {
					type: "STRING",
					enum: ["income", "expense"]
				},
				counterparty: { type: "STRING" },
				category: { type: "STRING" },
				note: { type: "STRING" }
			},
			required: ["amount", "direction"]
		}
	}
];
const SYSTEM = "You are Xora, the assistant inside XCard Smart Money Tracker. Reply concisely and helpfully. Use supplied XCard context and call tools for account-specific questions. Never guess balances, transaction amounts, dates, cards, banks or totals. All listed transactions count toward totals; ignore any status field and list the most recent transactions first. Never request or reveal full card numbers, CVV, PIN, passwords or OTPs. To add a transaction, collect amount and income/expense direction, then call add_transaction; the app will ask for confirmation. Never claim an action succeeded unless its tool result confirms it. Never initiate payments or transfers.";
function json$1(data, status = 200, headers = {}) {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store",
			...headers
		}
	});
}
async function handleXora(request, env, headers = {}) {
	if (!env.GEMINI_API_KEY) return json$1({ error: "Xora AI is not configured. Add GEMINI_API_KEY as a Worker secret." }, 503, headers);
	const body = await request.json().catch(() => ({}));
	let contents = Array.isArray(body.history) ? body.history.slice(-24) : [];
	if (body.toolResult) contents = [...contents, {
		role: "user",
		parts: [{ functionResponse: {
			name: body.toolResult.name,
			response: { result: body.toolResult.response }
		} }]
	}];
	else if (body.message) contents = [...contents, {
		role: "user",
		parts: [{ text: String(body.message).slice(0, 3e3) + "\n\nXCard context: " + JSON.stringify(body.context || {}).slice(0, 12e3) }]
	}];
	else return json$1({ error: "A message or tool result is required." }, 400, headers);
	const payload = {
		system_instruction: { parts: [{ text: SYSTEM }] },
		contents,
		tools: [{ function_declarations: TOOLS }],
		generationConfig: {
			temperature: .25,
			maxOutputTokens: 700
		}
	};
	const model = String(env.GEMINI_MODEL || env.GEMINI_DEFAULT_MODEL || "").trim();
	if (!model) return json$1({ error: "GEMINI_MODEL is not configured." }, 503, headers);
	const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(env.GEMINI_API_KEY), {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(payload)
	});
	const data = await r.json().catch(() => ({}));
	if (!r.ok) {
		console.error("Xora Gemini request failed", r.status);
		return json$1({ error: "Xora AI request failed. Please try again." }, 502, headers);
	}
	const candidate = data.candidates?.[0], parts = candidate?.content?.parts || [], fn = parts.find((p) => p.functionCall)?.functionCall, next = [...contents, candidate?.content].filter(Boolean);
	if (fn) return json$1({
		toolCall: {
			name: fn.name,
			args: fn.args || {}
		},
		contents: next
	}, 200, headers);
	return json$1({
		reply: parts.filter((p) => p.text).map((p) => p.text).join("\n").trim() || "I couldn't prepare a response. Please try again.",
		contents: next
	}, 200, headers);
}
// cloudflare/gmail-worker/src/index.js
const FIREBASE_PROJECT = "xpord-8a5e5";
const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const GMAIL_API = "https://gmail.googleapis.com/gmail/v1";
const BANK_DOMAINS = {
	"kotak.bank.in": "Kotak Mahindra Bank",
	"kotak.com": "Kotak Mahindra Bank",
	"hdfcbank.com": "HDFC Bank",
	"hdfcbank.net": "HDFC Bank",
	"icicibank.com": "ICICI Bank",
	"sbi.co.in": "State Bank of India",
	"onlinesbi.sbi": "State Bank of India",
	"axisbank.com": "Axis Bank",
	"axisbank.co.in": "Axis Bank",
	"pnb.co.in": "Punjab National Bank",
	"bankofbaroda.com": "Bank of Baroda",
	"canarabank.com": "Canara Bank",
	"unionbankofindia.bank.in": "Union Bank of India",
	"idfcfirstbank.com": "IDFC FIRST Bank",
	"federalbank.co.in": "Federal Bank",
	"indusind.com": "IndusInd Bank",
	"yesbank.in": "YES BANK",
	"rblbank.com": "RBL Bank",
	"aubank.in": "AU Small Finance Bank",
	"idbi.co.in": "IDBI Bank",
	"bandhanbank.com": "Bandhan Bank",
	"indianbank.in": "Indian Bank",
	"centralbankofindia.co.in": "Central Bank of India",
	"bankofindia.co.in": "Bank of India",
	"uco.bank.in": "UCO Bank",
	"iob.in": "Indian Overseas Bank",
	"ippbonline.com": "India Post Payments Bank",
	"dbs.com": "DBS Bank",
	"hsbc.co.in": "HSBC India",
	"standardchartered.com": "Standard Chartered"
};
function bankDomainInfo(value) {
	const raw = String(value || "").toLowerCase();
	const domain = ((raw.match(/[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,})/i) || [])[1] || raw.match(/([a-z0-9.-]+\.[a-z]{2,})/i)?.[1] || "").replace(/\.$/, "");
	const match = Object.keys(BANK_DOMAINS).sort((a, b) => b.length - a.length).find((d) => domain === d || domain.endsWith("." + d));
	return match ? {
		domain,
		name: BANK_DOMAINS[match],
		email: (raw.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i) || [])[0] || ""
	} : null;
}
function bankSender(from) {
	return bankDomainInfo(from);
}
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
function json(data, status = 200, headers = {}) {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store",
			...headers
		}
	});
}
function cors(request, env) {
	const origin = request.headers.get("Origin") || "";
	const allowed = new Set([
		"capacitor://localhost",
		"http://localhost",
		"https://localhost",
		env.APP_ORIGIN
	].filter(Boolean));
	const headers = {
		"Vary": "Origin",
		"Access-Control-Allow-Headers": "Authorization, Content-Type",
		"Access-Control-Allow-Methods": "GET, POST, OPTIONS"
	};
	if (allowed.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
	return headers;
}
function b64(bytes) {
	let s = "";
	for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
	return btoa(s).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function unb64(value) {
	const s = String(value).replace(/-/g, "+").replace(/_/g, "/");
	const raw = atob(s + "=".repeat((4 - s.length % 4) % 4));
	return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
async function hmac(value, secret) {
	const key = await crypto.subtle.importKey("raw", encoder.encode(secret), {
		name: "HMAC",
		hash: "SHA-256"
	}, false, ["sign", "verify"]);
	return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
async function makeState(uid, secret, registeredAt) {
	const safeRegisteredAt = Number.isFinite(Number(registeredAt)) && Number(registeredAt) > 0 ? Math.min(Number(registeredAt), Date.now()) : Date.now();
	const payload = b64(encoder.encode(JSON.stringify({
		uid,
		registeredAt: safeRegisteredAt,
		exp: Date.now() + 6e5,
		nonce: crypto.randomUUID()
	})));
	return payload + "." + b64(await hmac(payload, secret));
}
async function checkState(state, secret) {
	const [payload, signature] = String(state || "").split(".");
	if (!payload || !signature) throw new Error("Invalid OAuth state");
	const expected = await hmac(payload, secret);
	const actual = unb64(signature);
	if (actual.length !== expected.length) throw new Error("Invalid OAuth state signature");
	let diff = 0;
	for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ actual[i];
	if (diff) throw new Error("Invalid OAuth state signature");
	const data = JSON.parse(decoder.decode(unb64(payload)));
	if (!data.uid || !data.exp || Date.now() > data.exp) throw new Error("OAuth session expired");
	return data;
}
async function verifyUser(request) {
	const auth = request.headers.get("Authorization") || "";
	if (!auth.startsWith("Bearer ")) throw new Error("Missing Firebase sign-in");
	try {
		const { payload } = await jwtVerify(auth.slice(7), GOOGLE_JWKS, {
			issuer: "https://securetoken.google.com/xpord-8a5e5",
			audience: FIREBASE_PROJECT,
			algorithms: ["RS256"]
		});
		if (!payload.sub) throw new Error("Invalid Firebase account");
		return payload;
	} catch (e) {
		throw new Error("Invalid Firebase sign-in");
	}
}
async function keyFromEnv(env) {
	const raw = unb64(env.GMAIL_TOKEN_ENCRYPTION_KEY || "");
	if (raw.length !== 32) throw new Error("GMAIL_TOKEN_ENCRYPTION_KEY must be base64 for exactly 32 bytes");
	return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function encrypt(value, env) {
	const key = await keyFromEnv(env), iv = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(12));
	const data = await crypto.subtle.encrypt({
		name: "AES-GCM",
		iv
	}, key, encoder.encode(value));
	return JSON.stringify({
		iv: b64(iv),
		data: b64(data)
	});
}
async function decrypt(value, env) {
	const x = typeof value === "string" ? JSON.parse(value) : value;
	const plain = await crypto.subtle.decrypt({
		name: "AES-GCM",
		iv: unb64(x.iv)
	}, await keyFromEnv(env), unb64(x.data));
	return decoder.decode(plain);
}
async function googleTokenRequest(body, env) {
	const form = new URLSearchParams({
		...body,
		client_id: env.GMAIL_CLIENT_ID,
		client_secret: env.GMAIL_CLIENT_SECRET,
		redirect_uri: env.GOOGLE_REDIRECT_URI
	});
	const res = await fetch(TOKEN_URL, {
		method: "POST",
		headers: { "content-type": "application/x-www-form-urlencoded" },
		body: form
	});
	const data = await res.json();
	if (!res.ok) throw new Error(data.error_description || data.error || "Google OAuth token request failed");
	return data;
}
async function gmailFetch(path, accessToken, options = {}) {
	const res = await fetch(GMAIL_API + path, {
		...options,
		headers: {
			Authorization: "Bearer " + accessToken,
			...options.headers || {}
		}
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		const e = new Error(data.error?.message || "Gmail API error " + res.status);
		e.status = res.status;
		throw e;
	}
	return data;
}
async function getAccessToken(conn, env) {
	return (await googleTokenRequest({
		grant_type: "refresh_token",
		refresh_token: await decrypt(conn.refresh_token, env)
	}, env)).access_token;
}
function decodeBody(data) {
	const raw = String(data || "").replace(/-/g, "+").replace(/_/g, "/");
	try {
		return decoder.decode(Uint8Array.from(atob(raw + "=".repeat((4 - raw.length % 4) % 4)), (c) => c.charCodeAt(0)));
	} catch {
		return "";
	}
}
function collectParts(part, out = []) {
	if (!part) return out;
	if (["text/plain", "text/html"].includes(part.mimeType) && part.body?.data) out.push(decodeBody(part.body.data));
	for (const p of part.parts || []) collectParts(p, out);
	return out;
}
function header(headers, name) {
	return (headers || []).find((h) => String(h.name).toLowerCase() === name.toLowerCase())?.value || "";
}
function dateFromTimestamp(timestamp = Date.now()) {
	const value = Number(timestamp);
	return String(Math.floor((Number.isFinite(value) && value > 0 ? Math.min(value, Date.now()) : Date.now()) / 1e3));
}
const GMAIL_BATCH_SIZE = 3;
function uniqueMessageIds(values) {
	return [...new Set((Array.isArray(values) ? values : []).filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()))];
}
function takeMessageBatch(values, size = GMAIL_BATCH_SIZE) {
	const queue = uniqueMessageIds(values);
	return {
		batch: queue.slice(0, size),
		remaining: queue.slice(size)
	};
}
function parseEmail(message) {
	const p = message.payload || {}, headers = p.headers || [], subject = header(headers, "subject"), from = header(headers, "from"), date = header(headers, "date");
	const bank = bankSender(from);
	if (!bank) return null;
	const body = [subject, ...collectParts(p)].join("\n").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ");
	const suffixText = subject + " " + body;
	const suffixMatch = suffixText.match(/(?:ending|ends?\s+with|last\s*4(?:\s*digits?)?|(?:card|account|a\/c|\bac\b|acct)(?:\s*(?:no\.?|number))?)\s*[:#-]?\s*(?:[x*•]{1,}\s*)?(\d{4})\b/i) || suffixText.match(/(?:card|account|a\/c|\bac\b|acct)(?:\s*(?:no\.?|number))?[x*•]{1,}\s*(\d{4})\b/i) || suffixText.match(/\b[A-Za-z][A-Za-z .&-]{1,36}?(?:\s+Bank(?:\s+of\s+[A-Za-z]+)?)?\s*[-–—]\s*(\d{4})\b/i);
	const accountHint = suffixMatch ? suffixMatch[1] || "" : "";
	const cleanedSignal = (subject + " " + from + " " + body).replace(/\b(?:(?:call|sms|dial|contact|report)\b[^.;]{0,55})?\bif\s+not\s+(?:done|initiated|authorized|authorised|made|requested)(?:\s+by\s+you)?\b|\bnot\s+requested(?:\s+by\s+you)?\b|\breport\s+(?:for|any)\s+reversal\b/gi, " ");
	const isCompletedReversal = /\b(?:refund(?:ed)?|revers(?:ed|al))\b/i.test(cleanedSignal) && !/\b(?:refund|reversal)\s+(?:has\s+)?(?:failed|declined|pending|unsuccessful)\b/i.test(cleanedSignal);
	const gateSignal = isCompletedReversal ? cleanedSignal.replace(/\b(?:for|against|of)\s+(?:a\s+|the\s+)?failed\s+(?:txn|transaction|payment|debit)\b/gi, " ") : cleanedSignal;
	if (/\b(?:otp|one.time.password|verification code|login alert|statement is ready|failed|declined|unsuccessful|insufficient funds|payment request|collect request)\b/i.test(gateSignal)) return null;
	if (/special offer|coupon|voucher|reward|refer(?:ral)? bonus|cashback up to|claim your|limited time offer|pre-approved loan/i.test(gateSignal) && !/(debited|credited|charged|reversed|successful transaction|payment successful)/i.test(gateSignal)) return null;
	if (!/(upi|transaction|debited|credited|payment|withdrawn|deposit|transfer|neft|imps|rtgs|paid|received|rec(?:d|vd)|purchase|spent|charged|refund|revers(?:ed|al)|deducted|remitted)/i.test(gateSignal)) return null;
	const cleanedBody = body.replace(/\b(?:(?:avl\.?|avail(?:able)?|closing|updated|remaining|clear|curr(?:ent)?|net|a\/c|ac|acct|account)\s+bal(?:ance)?\s*(?:is|of)?|(?:bal|balance)\s*(?:is|[:=.])|(?:bal|balance)(?=\s*(?:rs\.?|inr|₹)\s*\d)|(?:avl\.?|avail(?:able)?|total|credit)\s+limit\s*(?:is|of)?|min(?:imum)?\s*(?:amt\.?\s*)?due\s*(?:is|of)?|total\s*(?:amt\.?\s*)?due\s*(?:is|of)?)\s*[:=.-]?\s*(?:(?:rs\.?|inr|₹)\s*)?[\d,]+(?:\.\d{1,2})?(?:\s*(?:rs\.?|inr|₹))?/gi, " ");
	const balMatch = body.match(/\b(?:avl\.?|avail(?:able)?|closing|updated|remaining|clear|curr(?:ent)?|net|a\/c|ac|acct|account)\s+bal(?:ance)?\s*(?:is|of)?\s*[:=.-]?\s*(?:(?:rs\.?|inr|₹)\s*)?([\d,]+(?:\.\d{1,2})?)(?:\s*(?:rs\.?|inr|₹))?|\b(?:bal|balance)\s*(?:is\s*|[:=.])\s*(?:(?:rs\.?|inr|₹)\s*)?([\d,]+(?:\.\d{1,2})?)(?:\s*(?:rs\.?|inr|₹))?|\b(?:bal|balance)\s*(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i);
	const availableBalanceRaw = balMatch ? Number((balMatch[1] || balMatch[2] || balMatch[3] || "").replace(/,/g, "")) : NaN;
	const availableBalance = Number.isFinite(availableBalanceRaw) && availableBalanceRaw >= 0 ? availableBalanceRaw : null;
	const matches = [...cleanedBody.matchAll(/(?:₹|\bINR\s*|\bRs\.?\s*)([\d,]+(?:\.\d{1,2})?)/gi), ...cleanedBody.matchAll(/([\d,]+(?:\.\d{1,2})?)\s*(?:INR|Rs\.?|rupees)/gi)].sort((a, b) => (a.index || 0) - (b.index || 0));
	if (!matches.length) return null;
	const amount = Number(matches[0][1].replace(/,/g, ""));
	if (!Number.isFinite(amount) || amount <= 0) return null;
	const bodyGate = isCompletedReversal ? body.replace(/\b(?:for|against|of)\s+(?:a\s+|the\s+)?failed\s+(?:txn|transaction|payment|debit)\b/gi, " ") : body;
	const uc = /has\s+sent\s+(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d{1,2})?\s+to\s+your\s+(?:bank\s+)?account|credited\s+(?:to|in|into|with)\s+(?:(?:your\s+)?(?:[a-z][a-z.&'-]*\s+){0,5}(?:a\/c|\bac\b|a\.c\.?|acct|account|bank\s+account|card|[x*•]{1,}\s?\d{4})|(?:₹|rs\.?|inr))|\byour\s+(?:[a-z][a-z.&'-]*\s+){0,5}(?:a\/c|\bac\b|a\.c\.?|acct|account|card)(?:\s*(?:no\.?|number))?\s*(?:[x*•.\-\s]{0,14}\d{4})?\s+(?:has\s+been\s+|is\s+)?credited\b|\b(?:received|credited)\s+(?:(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d{1,2})?\s+)?(?:in|into)\s+your\b|\b(?:cash\s+)?deposit(?:ed)?\s+(?:of\s+(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?.*)?\b(?:in|into|to)\s+(?:your\s+)?(?:[a-z][a-z.&'-]*\s+){0,5}(?:a\/c|\bac\b|acct|account)\b|\b(?:refund(?:ed)?|revers(?:ed|al))\s+of\b|\bpayment\s+of\s+(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+received\s+towards\b/i;
	const ud = /\b(?:auto[-\s]?)?debited\s+(?:from\s+)?(?:your\s+)?(?:[a-z][a-z.&'-]*\s+){0,5}(?:a\/c|\bac\b|a\.c\.?|acct|account|card|[x*•]{1,}\s?\d{4})|\bamount\s+debited\s+from\b|\byour\s+(?:[a-z][a-z.&'-]*\s+){0,5}(?:a\/c|\bac\b|a\.c\.?|acct|account|card)(?:\s*(?:no\.?|number))?\s*(?:[x*•.\-\s]{0,14}\d{4})?\s+(?:has\s+been\s+|is\s+)?(?:auto[-\s]?)?debited\b|\b(?:withdrawn|deducted|remitted)\s+from\s+(?:your\s+)?(?:[a-z][a-z.&'-]*\s+){0,5}(?:a\/c|\bac\b|acct|account|atm|card)\b|\bcredit\s+card\b.{0,30}\b(?:used\s+for|txn\s+of|transaction\s+of|purchase\s+of)\b|\b(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?\s+(?:charged|spent)\s+(?:on|to|at)\b/i;
	const uci = bodyGate.search(uc), udi = bodyGate.search(ud);
	let incoming = false, outgoing = false;
	if (uci >= 0 && udi < 0) incoming = true;
	else if (udi >= 0 && uci < 0) outgoing = true;
	else if (uci >= 0 && udi >= 0) {
		incoming = uci < udi;
		outgoing = !incoming;
	} else {
		const neutral = bodyGate.replace(/\b(?:credit|debit)\s+(?:card|limit|score|line|alert|note)(?:\s+bill)?\b/gi, " ");
		incoming = /\b(?:credited|received|rec(?:d|vd)|deposited|refund(?:ed)?|revers(?:ed|al)|cashback received)\b/i.test(neutral);
		outgoing = /\b(?:debited|withdrawn|paid|sent|transferred|purchase|spent|charged|deducted|remitted)\b/i.test(neutral);
	}
	if (incoming === outgoing) return null;
	const reference = (body.match(/(?:\bUTR\b|\bRRN\b|\bUPI\s*Ref(?:erence)?(?:\s*\.?\s*(?:No|Number)\.?)?(?:\s*\([a-z]+\))?|\bTxn\.?\s*(?:ID|Ref(?:erence)?|No\.?|#)|\bTransaction\s*(?:ID|Ref(?:erence)?|No\.?)|\bRef(?:erence)?(?:\s*\.?\s*(?:No|Number)\.?)?(?:\s*\([a-z]+\))?)\s*[:#.)=-]*\s*([A-Z0-9]{8,24})/i) || [])[1] || "";
	const timestamp = Date.parse(date) || Number(message.internalDate) || Date.now();
	const clean = body.replace(/\s+/g, " ").slice(0, 180);
	return {
		id: "gmail:" + message.id,
		accountHint,
		amount,
		...availableBalance != null ? { availableBalance } : {},
		direction: incoming ? "income" : "expense",
		counterparty: (subject || from || "Bank transaction").slice(0, 90),
		category: /food|swiggy|zomato|restaurant/i.test(clean) ? "Food" : /amazon|flipkart|shopping/i.test(clean) ? "Shopping" : "Transfer",
		account: "",
		paymentMethod: "Gmail",
		reference,
		source: "gmail",
		sourceApp: "Gmail · " + bank.name,
		bankName: bank.name,
		bankDomain: bank.domain,
		bankEmail: bank.email,
		status: "detected",
		confidence: reference ? "high" : "medium",
		timestamp,
		note: "Automatically detected from a Gmail transaction email. Check the details against your bank record."
	};
}
async function saveMessage(uid, accessToken, messageId, env) {
	try {
		const tx = parseEmail(await gmailFetch("/users/me/messages/" + encodeURIComponent(messageId) + "?format=full", accessToken));
		if (!tx) return;
		const id = tx.id.replace(/[^a-zA-Z0-9_-]/g, "_");
		await env.DB.prepare("INSERT OR IGNORE INTO gmail_transactions (uid,id,payload,created_at,message_id) VALUES (?,?,?,?,?)").bind(uid, id, await encrypt(JSON.stringify(tx), env), Date.now(), messageId).run();
	} catch (e) {
		if (e.status !== 404) throw e;
	}
}
async function syncOne(uid, conn, env) {
	const access = await getAccessToken(conn, env);
	const pending = uniqueMessageIds(conn.pending_ids ? JSON.parse(conn.pending_ids) : []);
	if (pending.length) {
		const { batch, remaining } = takeMessageBatch(pending);
		for (const id of batch) await saveMessage(uid, access, id, env);
		await env.DB.prepare("UPDATE gmail_connections SET pending_ids=?,last_batch_at=?,last_batch_count=?,scanned_total=scanned_total+?,last_error=NULL WHERE uid=?").bind(remaining.length ? JSON.stringify(remaining) : null, Date.now(), batch.length, batch.length, uid).run();
		return batch.length;
	}
	if (!conn.initial_complete) {
		const url = new URL("/users/me/messages", GMAIL_API);
		url.searchParams.set("q", "in:anywhere after:" + (conn.initial_after || dateFromTimestamp()));
		url.searchParams.set("maxResults", "3");
		if (conn.page_token) url.searchParams.set("pageToken", conn.page_token);
		const page = await gmailFetch(url.pathname + url.search, access);
		for (const item of page.messages || []) await saveMessage(uid, access, item.id, env);
		const next = page.nextPageToken || null;
		if (next) await env.DB.prepare("UPDATE gmail_connections SET page_token=?,last_batch_at=?,last_batch_count=?,scanned_total=scanned_total+?,last_error=NULL WHERE uid=?").bind(next, Date.now(), (page.messages || []).length, (page.messages || []).length, uid).run();
		else {
			const profile = await gmailFetch("/users/me/profile", access);
			await env.DB.prepare("UPDATE gmail_connections SET initial_complete=1,page_token=NULL,history_id=?,last_batch_at=?,last_batch_count=?,scanned_total=scanned_total+?,last_error=NULL WHERE uid=?").bind(conn.initial_history_id || profile.historyId, Date.now(), (page.messages || []).length, (page.messages || []).length, uid).run();
		}
		return (page.messages || []).length;
	}
	let path = "/users/me/history?startHistoryId=" + encodeURIComponent(conn.history_id || "") + "&historyTypes=messageAdded&maxResults=500";
	if (conn.history_page_token) path += "&pageToken=" + encodeURIComponent(conn.history_page_token);
	let page;
	try {
		page = await gmailFetch(path, access);
	} catch (e) {
		if (e.status === 404) {
			const profile = await gmailFetch("/users/me/profile", access);
			await env.DB.prepare("UPDATE gmail_connections SET initial_complete=0,page_token=NULL,history_page_token=NULL,pending_ids=NULL,initial_history_id=?,history_id=?,last_error=? WHERE uid=?").bind(profile.historyId, profile.historyId, "Gmail history cursor expired; restarting safe full scan", uid).run();
			return 0;
		}
		throw e;
	}
	const ids = /* @__PURE__ */ new Set();
	for (const h of page.history || []) for (const item of h.messagesAdded || []) if (item.message?.id) ids.add(item.message.id);
	const { batch, remaining } = takeMessageBatch([...ids]);
	for (const id of batch) await saveMessage(uid, access, id, env);
	const nextHistoryPage = page.nextPageToken || null;
	let newHistoryId = conn.history_id;
	if (!remaining.length && !nextHistoryPage) newHistoryId = (await gmailFetch("/users/me/profile", access)).historyId || page.historyId || conn.history_id;
	await env.DB.prepare("UPDATE gmail_connections SET history_id=?,history_page_token=?,pending_ids=?,last_batch_at=?,last_batch_count=?,scanned_total=scanned_total+?,last_error=NULL WHERE uid=?").bind(newHistoryId, nextHistoryPage, remaining.length ? JSON.stringify(remaining) : null, Date.now(), batch.length, batch.length, uid).run();
	return batch.length;
}
async function route(request, env) {
	const url = new URL(request.url), path = url.pathname.replace(/\/$/, "");
	const headers = cors(request, env);
	if (request.method === "OPTIONS") return new Response(null, {
		status: 204,
		headers
	});
	if (path === "/gmailOAuthCallback" && request.method === "GET") {
		if (url.searchParams.get("error")) return Response.redirect("xcard://gmail-connected?status=denied", 302);
		try {
			const state = await checkState(url.searchParams.get("state"), env.GMAIL_STATE_SECRET);
			const tokens = await googleTokenRequest({
				grant_type: "authorization_code",
				code: url.searchParams.get("code") || ""
			}, env);
			if (!tokens.refresh_token) throw new Error("Google did not return a refresh token; reconnect and approve offline access.");
			const profile = await gmailFetch("/users/me/profile", tokens.access_token);
			await env.DB.prepare("INSERT INTO gmail_connections (uid,email,refresh_token,history_id,initial_history_id,initial_after,initial_complete,page_token,scanned_total,connected_at) VALUES (?,?,?,?,?,?,0,NULL,0,?) ON CONFLICT(uid) DO UPDATE SET email=excluded.email,refresh_token=excluded.refresh_token,history_id=excluded.history_id,initial_history_id=excluded.initial_history_id,initial_after=excluded.initial_after,initial_complete=0,page_token=NULL,scanned_total=0,connected_at=excluded.connected_at,last_error=NULL").bind(state.uid, profile.emailAddress, await encrypt(tokens.refresh_token, env), profile.historyId || null, profile.historyId || null, dateFromTimestamp(state.registeredAt), Date.now()).run();
			return Response.redirect("xcard://gmail-connected?status=connected", 302);
		} catch (e) {
			console.error("Gmail OAuth callback failed", e.status || "oauth_error");
			return Response.redirect("xcard://gmail-connected?status=error", 302);
		}
	}
	try {
		const user = await verifyUser(request);
		if (path === "/xoraAgent" && request.method === "POST") return await handleXora(request, env, headers);
		if (path === "/gmailAuthUrl" && request.method === "POST") {
			const body = await request.json().catch(() => ({}));
			const state = await makeState(user.sub, env.GMAIL_STATE_SECRET, body.registeredAt);
			const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
			auth.searchParams.set("client_id", env.GMAIL_CLIENT_ID);
			auth.searchParams.set("redirect_uri", env.GOOGLE_REDIRECT_URI);
			auth.searchParams.set("response_type", "code");
			auth.searchParams.set("access_type", "offline");
			auth.searchParams.set("prompt", "consent select_account");
			auth.searchParams.set("scope", GMAIL_SCOPE);
			auth.searchParams.set("state", state);
			return json({ url: auth.toString() }, 200, headers);
		}
		if (path === "/gmailInitializeScan" && request.method === "POST") {
			const body = await request.json().catch(() => ({}));
			const registeredAt = Number(body.registeredAt);
			if (!Number.isFinite(registeredAt) || registeredAt <= 0) throw new Error("Missing XCard registration date");
			const row = await env.DB.prepare("SELECT registered_at,history_id,connected FROM gmail_connections WHERE uid=?").bind(user.sub).first();
			if (!row || !row.connected) return json({ connected: false }, 200, headers);
			if (!row.registered_at) {
				await env.DB.prepare("UPDATE gmail_connections SET registered_at=?,initial_after=?,initial_history_id=history_id,initial_complete=0,page_token=NULL,history_page_token=NULL,pending_ids=NULL,scanned_total=0,last_error=NULL WHERE uid=?").bind(Math.min(registeredAt, Date.now()), dateFromTimestamp(registeredAt), user.sub).run();
				return json({ initialized: true }, 200, headers);
			}
			return json({ initialized: false }, 200, headers);
		}
		if (path === "/gmailConnectionStatus" && request.method === "GET") {
			const row = await env.DB.prepare("SELECT email,initial_complete,last_batch_at,last_batch_count,scanned_total,last_error,connected FROM gmail_connections WHERE uid=?").bind(user.sub).first();
			return json(row && row.connected ? {
				connected: true,
				emailAddress: row.email,
				initialComplete: !!row.initial_complete,
				lastBatchAt: row.last_batch_at || null,
				lastSyncAt: row.last_batch_at || null,
				lastBatchCount: row.last_batch_count || 0,
				scannedTotal: row.scanned_total || 0,
				lastError: row.last_error || null
			} : { connected: false }, 200, headers);
		}
		if (path === "/gmailGetTransactions" && request.method === "GET") {
			const cursor = url.searchParams.get("cursor") || "";
			let page;
			if (cursor) {
				const row = await env.DB.prepare("SELECT created_at,id FROM gmail_transactions WHERE uid=? AND id=?").bind(user.sub, cursor).first();
				page = row ? await env.DB.prepare("SELECT id,payload FROM gmail_transactions WHERE uid=? AND (created_at>? OR (created_at=? AND id>?)) ORDER BY created_at,id LIMIT 50").bind(user.sub, row.created_at, row.created_at, row.id).all() : await env.DB.prepare("SELECT id,payload FROM gmail_transactions WHERE uid=? ORDER BY created_at,id LIMIT 50").bind(user.sub).all();
			} else page = await env.DB.prepare("SELECT id,payload FROM gmail_transactions WHERE uid=? ORDER BY created_at,id LIMIT 50").bind(user.sub).all();
			const items = [];
			for (const row of page.results || []) {
				const tx = JSON.parse(await decrypt(row.payload, env));
				if (tx.source !== "gmail" || bankDomainInfo(tx.bankEmail || tx.bankDomain || tx.sourceApp)) items.push(tx);
			}
			const last = page.results?.length ? page.results[page.results.length - 1].id : cursor;
			return json({
				items,
				lastCursor: last,
				nextCursor: page.results?.length === 50 ? last : null
			}, 200, headers);
		}
		if (path === "/gmailDisconnect" && request.method === "POST") {
			const row = await env.DB.prepare("SELECT refresh_token FROM gmail_connections WHERE uid=?").bind(user.sub).first();
			if (row) {
				try {
					const refresh = await decrypt(row.refresh_token, env);
					await fetch("https://oauth2.googleapis.com/revoke", {
						method: "POST",
						headers: { "content-type": "application/x-www-form-urlencoded" },
						body: new URLSearchParams({ token: refresh })
					});
				} catch (e) {
					console.warn("Gmail token revoke failed", e.status || "revoke_error");
				}
				await env.DB.prepare("DELETE FROM gmail_connections WHERE uid=?").bind(user.sub).run();
			}
			return json({ connected: false }, 200, headers);
		}
		return json({ error: "Not found" }, 404, headers);
	} catch (e) {
		const status = /Firebase|sign-in|Invalid|expired|JWT|token/i.test(String(e.message || "")) ? 401 : 500;
		console.error("Gmail Worker request failed", status, e.status || "request_error");
		return json({ error: status === 401 ? "Authentication required" : "Request failed" }, status, headers);
	}
}
var src_default = {
	async fetch(request, env) {
		return route(request, env);
	},
	async scheduled(controller, env, ctx) {
		const page = await env.DB.prepare("SELECT uid FROM gmail_connections WHERE connected=1 ORDER BY COALESCE(last_batch_at,0) ASC LIMIT 3").all();
		for (const row of page.results || []) {
			const conn = await env.DB.prepare("SELECT * FROM gmail_connections WHERE uid=?").bind(row.uid).first();
			if (!conn) continue;
			try {
				await syncOne(row.uid, conn, env);
			} catch (e) {
				console.error("Scheduled Gmail sync failed", e.status || "sync_error");
				await env.DB.prepare("UPDATE gmail_connections SET last_error=?,last_batch_at=? WHERE uid=?").bind("Scheduled sync failed", Date.now(), row.uid).run();
				if (e.status === 401 || e.status === 403) await env.DB.prepare("UPDATE gmail_connections SET connected=0 WHERE uid=?").bind(row.uid).run();
			}
		}
	}
};
export { src_default as default };
