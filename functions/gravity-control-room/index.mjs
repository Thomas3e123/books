// Gravity Site Control Room — private owner archive API.
//
// Every request is authenticated server-side with Netlify Identity getUser()
// (the session token is verified against the site's Identity service). Access
// is limited to the owner email configured in GRAVITY_CONTROL_ROOM_OWNER_EMAIL;
// if that variable is unset or empty, every request is refused (fail closed).
// Records are keyed by the authenticated Identity user ID, never by email.
// The archive envelope is encrypted in the browser (PBKDF2-SHA256 + AES-256-GCM)
// before it reaches this function; no plaintext case data is accepted or stored.
import { getDatabase } from '@netlify/database';
import { getUser } from '@netlify/identity';

const MAX_BYTES = 900000;
const KEEP_SNAPSHOTS = 25;
const headers = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
const fail = (message, status, code) => reply({ ok: false, code, error: message }, status);

function ownerEmails() {
  const raw = typeof Netlify !== 'undefined' ? Netlify.env.get('GRAVITY_CONTROL_ROOM_OWNER_EMAIL') : process.env.GRAVITY_CONTROL_ROOM_OWNER_EMAIL;
  return String(raw || '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter((x) => x.includes('@'));
}

function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

async function readBody(request) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > MAX_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) {
    const text = await request.text();
    return new TextEncoder().encode(text).byteLength > MAX_BYTES ? null : text;
  }
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}

function validEnvelope(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  if (Object.keys(x).sort().join(',') !== 'alg,ciphertext,iterations,iv,kdf,salt,version') return false;
  if (x.version !== 1 || x.alg !== 'AES-256-GCM' || x.kdf !== 'PBKDF2-SHA256') return false;
  if (!Number.isInteger(x.iterations) || x.iterations < 310000 || x.iterations > 1000000) return false;
  for (const [key, min, max] of [['salt', 22, 50], ['iv', 16, 24], ['ciphertext', 24, 880000]]) {
    if (typeof x[key] !== 'string' || x[key].length < min || x[key].length > max || !/^[A-Za-z0-9_-]+$/.test(x[key])) return false;
  }
  return true;
}

// Returns { user } for the authorized owner, or { response } to send back.
async function authorize() {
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

const iso = (value) => (value ? new Date(value).toISOString() : null);

export default async function handler(request) {
  const route = new URL(request.url).pathname.replace(/\/+$/, '').split('/').pop();
  if (route !== 'access' && route !== 'archive') return fail('Not found.', 404, 'not_found');
  if (request.method !== 'GET' && request.method !== 'PUT') return fail('Method not allowed.', 405, 'method');
  if (request.method === 'PUT' && (route !== 'archive' || !sameOrigin(request))) {
    return fail('Same-origin request required.', 403, 'origin');
  }

  const auth = await authorize();
  if (auth.response) return auth.response;
  const uid = auth.user.id;

  if (route === 'access') {
    return reply({ ok: true, owner: true, email: auth.user.email });
  }

  if (request.method === 'GET') {
    try {
      const rows = await getDatabase().sql`SELECT revision, envelope, updated_at FROM gravity_control_room_owner_state WHERE identity_user_id=${uid} LIMIT 1`;
      const row = rows[0];
      return reply({ ok: true, revision: row ? Number(row.revision) : 0, envelope: row?.envelope ?? null, updatedAt: iso(row?.updated_at) });
    } catch (error) {
      console.error('Gravity Control Room read failed:', error?.name || 'unknown error');
      return fail('The secure archive is not ready. Your data was not loaded.', 503, 'db');
    }
  }

  const raw = await readBody(request);
  if (raw === null) return fail('Request is too large.', 413, 'size');
  let body;
  try { body = JSON.parse(raw || '{}'); }
  catch { return fail('Invalid JSON.', 400, 'json'); }
  const expectedRevision = body?.expectedRevision;
  const envelope = body?.envelope;
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) return fail('Invalid archive revision.', 400, 'revision');
  if (!validEnvelope(envelope)) return fail('Encrypted archive format was not accepted.', 400, 'envelope');
  const envelopeText = JSON.stringify(envelope);
  const envelopeBytes = new TextEncoder().encode(envelopeText).byteLength;
  if (envelopeBytes > MAX_BYTES) return fail('Encrypted archive is too large.', 413, 'size');

  try {
    const client = await getDatabase().pool.connect();
    try {
      await client.query('BEGIN');
      // Serialize writers for this owner so concurrent saves cannot both pass the revision check.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['gravity-control-room:' + uid]);
      const currentResult = await client.query(
        'SELECT revision, envelope, updated_at FROM gravity_control_room_owner_state WHERE identity_user_id=$1 FOR UPDATE',
        [uid],
      );
      const current = currentResult.rows[0];
      const currentRevision = current ? Number(current.revision) : 0;
      if (currentRevision !== expectedRevision) {
        await client.query('ROLLBACK');
        return reply({
          ok: false,
          code: 'conflict',
          error: 'A newer archive version exists. The page merges non-conflicting changes before retrying.',
          currentRevision,
          currentEnvelope: current?.envelope ?? null,
          updatedAt: iso(current?.updated_at),
        }, 409);
      }
      const nextRevision = currentRevision + 1;
      const saved = await client.query(
        `INSERT INTO gravity_control_room_owner_state (identity_user_id, revision, envelope, envelope_bytes, updated_at)
         VALUES ($1, $2, $3::jsonb, $4, NOW())
         ON CONFLICT (identity_user_id) DO UPDATE SET
           revision=EXCLUDED.revision, envelope=EXCLUDED.envelope,
           envelope_bytes=EXCLUDED.envelope_bytes, updated_at=EXCLUDED.updated_at
         RETURNING revision, updated_at`,
        [uid, nextRevision, envelopeText, envelopeBytes],
      );
      await client.query(
        `INSERT INTO gravity_control_room_owner_snapshots (identity_user_id, revision, envelope, envelope_bytes, created_at)
         VALUES ($1, $2, $3::jsonb, $4, $5)`,
        [uid, nextRevision, envelopeText, envelopeBytes, saved.rows[0].updated_at],
      );
      await client.query(
        'DELETE FROM gravity_control_room_owner_snapshots WHERE identity_user_id=$1 AND revision <= $2',
        [uid, nextRevision - KEEP_SNAPSHOTS],
      );
      await client.query('COMMIT');
      return reply({ ok: true, revision: Number(saved.rows[0].revision), updatedAt: iso(saved.rows[0].updated_at) });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Gravity Control Room save failed:', error?.name || 'unknown error');
    return fail('The secure archive could not be saved. Keep this page open and retry.', 503, 'db');
  }
}

export const config = {
  path: ['/gravity-control-room/access', '/gravity-control-room/archive'],
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
