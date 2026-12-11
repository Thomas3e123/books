// Gravity Site Control Room — shared server code for the Twilio business line.
//
// Security model (see docs/gravity-control-room-twilio-2026-12-11.md):
// - Owner APIs re-verify the Netlify Identity session and the owner allowlist on
//   every request, exactly like the encrypted archive API.
// - Twilio webhooks are accepted only with a valid X-Twilio-Signature and a
//   matching Account SID / business number.
// - Webhook events are sealed to the owner's public event key (ECDH P-256 +
//   HKDF-SHA256 + AES-256-GCM). The matching private key exists only inside the
//   owner's passphrase-encrypted archive, so the server stores ciphertext it
//   cannot read back. Phone numbers, message bodies and recording references
//   never reach logs or plaintext database columns.
// - Everything fails closed until every required server setting is present.
import { createHmac, createHash, timingSafeEqual, webcrypto } from 'node:crypto';
import { getUser } from '@netlify/identity';

const subtle = webcrypto.subtle;

export const OWNER_CLIENT_IDENTITY = 'gravity_owner';
export const RECORDING_NOTICE = 'This call is recorded for quality assurance and training.';
export const EVENT_ALG = 'ECDH-P256+HKDF-SHA256+A256GCM';
export const MAX_INBOX_ROWS = 5000;

export const jsonHeaders = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};
export const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: jsonHeaders });
export const fail = (message, status, code, extra = {}) => reply({ ok: false, code, error: message, ...extra }, status);

export function env(name) {
  try {
    if (typeof Netlify !== 'undefined') return Netlify.env.get(name) ?? '';
  } catch { /* fall through */ }
  return process.env[name] ?? '';
}

export function ownerEmails() {
  return String(env('GRAVITY_CONTROL_ROOM_OWNER_EMAIL') || '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter((x) => x.includes('@'));
}

export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

// Returns { user } for the authorized owner, or { response } to send back.
export async function authorizeOwner() {
  const allowed = ownerEmails();
  if (!allowed.length) {
    return { response: fail('The Control Room owner allowlist is not configured. Access is locked.', 503, 'owner_not_configured') };
  }
  let user = null;
  try { user = await getUser(); } catch { user = null; }
  if (!user || typeof user.id !== 'string' || !user.id) {
    return { response: fail('Sign in with the Gravity owner account to continue.', 401, 'signed_out') };
  }
  const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  if (!email || !allowed.includes(email)) {
    return { response: fail('This room is limited to the Gravity site owner.', 403, 'not_owner') };
  }
  return { user: { id: user.id, email } };
}

// ---------------------------------------------------------------------------
// Configuration (fail closed)

const SETTING_RULES = {
  GRAVITY_TWILIO_COMMS_ENABLED: (v) => v === 'true',
  TWILIO_ACCOUNT_SID: (v) => /^AC[0-9a-f]{32}$/.test(v),
  TWILIO_AUTH_TOKEN: (v) => /^[0-9a-f]{32}$/i.test(v),
  TWILIO_API_KEY_SID: (v) => /^SK[0-9a-f]{32}$/.test(v),
  TWILIO_API_KEY_SECRET: (v) => typeof v === 'string' && v.length >= 16,
  TWILIO_TWIML_APP_SID: (v) => /^AP[0-9a-f]{32}$/.test(v),
  TWILIO_PHONE_NUMBER: (v) => isUsNumber(v),
};
export const REQUIRED_SETTINGS = Object.keys(SETTING_RULES);

export function twilioConfig() {
  const values = {};
  const missing = [];
  for (const [name, valid] of Object.entries(SETTING_RULES)) {
    const value = String(env(name) || '').trim();
    values[name] = value;
    if (!valid(value)) missing.push(name);
  }
  if (!ownerEmails().length) missing.push('GRAVITY_CONTROL_ROOM_OWNER_EMAIL');
  return {
    ready: missing.length === 0,
    missing,
    accountSid: values.TWILIO_ACCOUNT_SID,
    authToken: values.TWILIO_AUTH_TOKEN,
    apiKeySid: values.TWILIO_API_KEY_SID,
    apiKeySecret: values.TWILIO_API_KEY_SECRET,
    appSid: values.TWILIO_TWIML_APP_SID,
    businessNumber: values.TWILIO_PHONE_NUMBER,
    // The signing token is usable for webhook validation even if another setting is missing.
    canValidate: SETTING_RULES.TWILIO_AUTH_TOKEN(values.TWILIO_AUTH_TOKEN) && SETTING_RULES.TWILIO_ACCOUNT_SID(values.TWILIO_ACCOUNT_SID),
  };
}

// US/Canada (NANP) E.164 only. Premium-rate and special prefixes are refused to
// prevent toll fraud from a compromised browser session.
export function isUsNumber(value) {
  const v = String(value || '');
  if (!/^\+1[2-9]\d{2}[2-9]\d{6}$/.test(v)) return false;
  const area = v.slice(2, 5);
  if (['900', '976'].includes(area)) return false;
  if (/^[2-9]11$/.test(area)) return false;
  if (v.slice(5, 8) === '555' && v.slice(8, 10) === '01') return false; // fictional 555-01xx
  return true;
}

export function normalizeUsNumber(value) {
  const digits = String(value || '').replace(/[^0-9]/g, '');
  const e164 = digits.length === 10 ? '+1' + digits : digits.length === 11 && digits[0] === '1' ? '+' + digits : '';
  return isUsNumber(e164) ? e164 : '';
}

// ---------------------------------------------------------------------------
// Twilio request signature validation

export function validTwilioSignature(authToken, url, params, signature) {
  if (!authToken || !signature) return false;
  const keys = [...new Set(params.map(([k]) => k))].sort();
  let data = url;
  for (const key of keys) {
    for (const value of params.filter(([k]) => k === key).map(([, v]) => v).sort()) data += key + value;
  }
  const expected = createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest();
  let given;
  try { given = Buffer.from(signature, 'base64'); } catch { return false; }
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function readFormBody(request, maxBytes = 64000) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > maxBytes) return null;
  return text;
}

// ---------------------------------------------------------------------------
// Twilio Voice access token (HS256 JWT signed with the API key secret)

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function voiceAccessToken(config, ttlSeconds = 3600) {
  const now = Math.floor(Date.now() / 1000);
  const header = { typ: 'JWT', alg: 'HS256', cty: 'twilio-fpa;v=1' };
  const payload = {
    jti: `${config.apiKeySid}-${now}-${webcrypto.randomUUID().slice(0, 8)}`,
    iss: config.apiKeySid,
    sub: config.accountSid,
    iat: now,
    nbf: now - 5,
    exp: now + ttlSeconds,
    grants: {
      identity: OWNER_CLIENT_IDENTITY,
      voice: { incoming: { allow: true }, outgoing: { application_sid: config.appSid } },
    },
  };
  const body = b64url(JSON.stringify(header)) + '.' + b64url(JSON.stringify(payload));
  const sig = createHmac('sha256', config.apiKeySecret).update(body).digest();
  return { token: body + '.' + b64url(sig), expiresAt: new Date((now + ttlSeconds) * 1000).toISOString() };
}

export function twilioBasicAuth(config) {
  return 'Basic ' + Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64');
}

// ---------------------------------------------------------------------------
// Owner event key + sealed event envelopes

const B64URL = /^[A-Za-z0-9_-]+$/;

export function validPublicJwk(jwk) {
  if (!jwk || typeof jwk !== 'object' || Array.isArray(jwk)) return false;
  const allowed = new Set(['kty', 'crv', 'x', 'y', 'ext', 'key_ops']);
  if (Object.keys(jwk).some((k) => !allowed.has(k))) return false;
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256') return false;
  if (typeof jwk.x !== 'string' || typeof jwk.y !== 'string' || jwk.x.length !== 43 || jwk.y.length !== 43) return false;
  return B64URL.test(jwk.x) && B64URL.test(jwk.y);
}

export function eventKeyId(jwk) {
  return b64url(createHash('sha256').update(`${jwk.crv}:${jwk.x}:${jwk.y}`).digest().subarray(0, 16));
}

export async function sealEvent(publicJwk, keyId, event) {
  const recipient = await subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: publicJwk.x, y: publicJwk.y }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ephemeral = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const shared = await subtle.deriveBits({ name: 'ECDH', public: recipient }, ephemeral.privateKey, 256);
  const hkdfKey = await subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const info = new TextEncoder().encode('gravity-control-room-event-v1:' + keyId);
  const aesKey = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info }, hkdfKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const plain = new TextEncoder().encode(JSON.stringify(event));
  const cipher = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(keyId) }, aesKey, plain);
  const epk = await subtle.exportKey('jwk', ephemeral.publicKey);
  return { version: 1, alg: EVENT_ALG, kid: keyId, epk: { x: epk.x, y: epk.y }, salt: b64url(salt), iv: b64url(iv), ciphertext: b64url(cipher) };
}

// Stores one sealed copy of the event for every registered owner key whose
// owner is still on the allowlist. Returns the number of copies stored.
export async function storeSealedEvent(pool, event) {
  const allowed = ownerEmails();
  if (!allowed.length) return 0;
  const keys = await pool.query(
    'SELECT identity_user_id, key_id, public_jwk FROM gravity_control_room_owner_event_keys WHERE owner_email = ANY($1::text[])',
    [allowed],
  );
  let stored = 0;
  for (const row of keys.rows) {
    const jwk = typeof row.public_jwk === 'string' ? JSON.parse(row.public_jwk) : row.public_jwk;
    if (!validPublicJwk(jwk) || eventKeyId(jwk) !== row.key_id) continue;
    const envelope = await sealEvent(jwk, row.key_id, event);
    const text = JSON.stringify(envelope);
    // The row cap is enforced in the same statement so floods cannot grow the inbox without bound.
    const inserted = await pool.query(
      `INSERT INTO gravity_control_room_owner_event_inbox (identity_user_id, key_id, envelope, envelope_bytes)
       SELECT $1, $2, $3::jsonb, $4
       WHERE (SELECT COUNT(*) FROM gravity_control_room_owner_event_inbox WHERE identity_user_id=$1) < $5`,
      [row.identity_user_id, row.key_id, text, Buffer.byteLength(text, 'utf8'), MAX_INBOX_ROWS],
    );
    if (inserted.rowCount) stored++;
    else console.error('Gravity Twilio event dropped: owner event inbox is full.');
  }
  return stored;
}

export async function ownerKeyRegistered(pool) {
  const allowed = ownerEmails();
  if (!allowed.length) return false;
  const rows = await pool.query('SELECT 1 FROM gravity_control_room_owner_event_keys WHERE owner_email = ANY($1::text[]) LIMIT 1', [allowed]);
  return rows.rows.length > 0;
}

export const xml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
