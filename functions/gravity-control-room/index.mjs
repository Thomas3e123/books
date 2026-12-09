import { getDatabase } from '@netlify/database';

const OWNER_ID = '6960622090ee1a3426d8acad';
const MAX_BYTES = 900000;
const headers = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
const fail = (message, status) => reply({ ok: false, error: message }, status);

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

export default async function handler(request, context) {
  if (!context?.user?.id) return fail('Sign in to the Gravity team to continue.', 401);
  if (context.user.id !== OWNER_ID) return fail('This room is limited to the Gravity account owner.', 403);

  if (request.method === 'GET') {
    try {
      const db = getDatabase();
      const rows = await db.sql`SELECT revision, envelope, updated_at FROM gravity_control_room_state WHERE owner_id=${OWNER_ID} LIMIT 1`;
      const row = rows[0];
      return reply({ ok: true, revision: row ? Number(row.revision) : 0, envelope: row?.envelope ?? null, updatedAt: row?.updated_at ? new Date(row.updated_at).toISOString() : null });
    } catch (error) {
      console.error('Gravity Control Room read failed:', error?.message || 'unknown error');
      return fail('The secure archive is not ready. Your data was not loaded.', 503);
    }
  }

  if (request.method !== 'PUT') return fail('Method not allowed.', 405);
  if (!sameOrigin(request)) return fail('Same-origin request required.', 403);

  const raw = await readBody(request);
  if (raw === null) return fail('Request is too large.', 413);
  let body;
  try { body = JSON.parse(raw || '{}'); }
  catch { return fail('Invalid JSON.', 400); }
  const expectedRevision = body?.expectedRevision;
  const envelope = body?.envelope;
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) return fail('Invalid archive revision.', 400);
  if (!validEnvelope(envelope)) return fail('Encrypted archive format was not accepted.', 400);
  const envelopeText = JSON.stringify(envelope);
  const envelopeBytes = new TextEncoder().encode(envelopeText).byteLength;
  if (envelopeBytes > MAX_BYTES) return fail('Encrypted archive is too large.', 413);

  try {
    const db = getDatabase();
    const rows = await db.sql`WITH saved AS (
      INSERT INTO gravity_control_room_state (owner_id, revision, envelope, envelope_bytes, updated_at)
      SELECT ${OWNER_ID}, 1, ${envelopeText}::jsonb, ${envelopeBytes}, NOW()
      WHERE ${expectedRevision}=0
      ON CONFLICT (owner_id) DO UPDATE SET
        revision=gravity_control_room_state.revision+1,
        envelope=EXCLUDED.envelope,
        envelope_bytes=EXCLUDED.envelope_bytes,
        updated_at=NOW()
      WHERE gravity_control_room_state.revision=${expectedRevision}
      RETURNING owner_id, revision, envelope, envelope_bytes, updated_at
    )
    INSERT INTO gravity_control_room_snapshots (owner_id, revision, envelope, envelope_bytes, created_at)
    SELECT owner_id, revision, envelope, envelope_bytes, updated_at FROM saved
    RETURNING revision, created_at`;
    if (!rows[0]) {
      const currentRows = await db.sql`SELECT revision, envelope, updated_at FROM gravity_control_room_state WHERE owner_id=${OWNER_ID} LIMIT 1`;
      const current = currentRows[0];
      return reply({
        ok: false,
        error: 'A newer archive version exists. The page will merge non-conflicting changes before retrying.',
        currentRevision: current ? Number(current.revision) : 0,
        currentEnvelope: current?.envelope ?? null,
        updatedAt: current?.updated_at ? new Date(current.updated_at).toISOString() : null,
      }, 409);
    }
    return reply({ ok: true, revision: Number(rows[0].revision), updatedAt: new Date(rows[0].created_at).toISOString() });
  } catch (error) {
    console.error('Gravity Control Room save failed:', error?.message || 'unknown error');
    return fail('The secure archive could not be saved. Keep this page open and retry.', 503);
  }
}
