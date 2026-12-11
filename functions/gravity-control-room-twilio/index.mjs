// Gravity Site Control Room — owner-only Twilio business-line API.
//
// Every route re-verifies the Netlify Identity session and the owner allowlist.
// State-changing routes also require a same-origin request. Nothing here logs
// phone numbers, message bodies or recording references, and every Twilio route
// stays locked until all required server settings and the owner's event key exist.
import { getDatabase } from '@netlify/database';
import {
  authorizeOwner, eventKeyId, fail, isUsNumber, normalizeUsNumber, reply, sameOrigin,
  twilioBasicAuth, twilioConfig, validPublicJwk, voiceAccessToken,
} from '../../netlify/lib/gravity-control-room-twilio.mjs';

const ROUTES = {
  status: ['GET'],
  key: ['PUT'],
  token: ['POST'],
  sms: ['POST'],
  events: ['GET'],
  'events-ack': ['POST'],
  recording: ['GET'],
};
const MAX_JSON = 16000;
const REF = /^[A-Za-z0-9-]{8,48}$/;

async function readJson(request) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > MAX_JSON) return { error: fail('Request is too large.', 413, 'size') };
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_JSON) return { error: fail('Request is too large.', 413, 'size') };
  try { return { body: JSON.parse(text || '{}') }; }
  catch { return { error: fail('Invalid JSON.', 400, 'json') }; }
}

async function ownerKey(pool, uid) {
  const rows = await pool.query('SELECT key_id FROM gravity_control_room_owner_event_keys WHERE identity_user_id=$1', [uid]);
  return rows.rows[0]?.key_id || '';
}

function locked(config, keyId) {
  if (!config.ready) {
    return fail('The Twilio business line is not fully configured on the server. Calls and texts stay locked.', 503, 'twilio_not_configured', { missing: config.missing });
  }
  if (!keyId) return fail('Unlock the archive so the room can register its encrypted event key first.', 409, 'event_key_missing');
  return null;
}

export default async function handler(request) {
  const url = new URL(request.url);
  const route = url.pathname.replace(/\/+$/, '').split('/').pop();
  const methods = ROUTES[route];
  if (!methods) return fail('Not found.', 404, 'not_found');
  if (!methods.includes(request.method)) return fail('Method not allowed.', 405, 'method');
  if (request.method !== 'GET' && !sameOrigin(request)) return fail('Same-origin request required.', 403, 'origin');

  const auth = await authorizeOwner();
  if (auth.response) return auth.response;
  const uid = auth.user.id;
  const config = twilioConfig();

  let pool;
  try { pool = getDatabase().pool; }
  catch { return fail('The secure event store is not ready.', 503, 'db'); }

  try {
    if (route === 'status') {
      const keyId = await ownerKey(pool, uid);
      return reply({
        ok: true,
        ready: config.ready,
        missing: config.missing,
        keyId,
        clientIdentity: config.ready ? 'gravity_owner' : null,
        businessNumberConfigured: isUsNumber(config.businessNumber),
      });
    }

    if (route === 'key') {
      const parsed = await readJson(request);
      if (parsed.error) return parsed.error;
      const { publicJwk, keyId, replace } = parsed.body || {};
      if (!validPublicJwk(publicJwk)) return fail('Event key format was not accepted.', 400, 'key');
      const computed = eventKeyId(publicJwk);
      if (keyId !== computed) return fail('Event key fingerprint does not match.', 400, 'key_id');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['gravity-control-room-key:' + uid]);
        const current = await client.query('SELECT key_id FROM gravity_control_room_owner_event_keys WHERE identity_user_id=$1 FOR UPDATE', [uid]);
        const currentId = current.rows[0]?.key_id || '';
        if (currentId && currentId !== computed && replace !== true) {
          await client.query('ROLLBACK');
          return fail('A different event key is registered. Confirm replacement to continue.', 409, 'key_conflict', { keyId: currentId });
        }
        await client.query(
          `INSERT INTO gravity_control_room_owner_event_keys (identity_user_id, owner_email, key_id, public_jwk, updated_at)
           VALUES ($1, $2, $3, $4::jsonb, NOW())
           ON CONFLICT (identity_user_id) DO UPDATE SET owner_email=EXCLUDED.owner_email, key_id=EXCLUDED.key_id,
             public_jwk=EXCLUDED.public_jwk, updated_at=EXCLUDED.updated_at`,
          [uid, auth.user.email, computed, JSON.stringify({ kty: 'EC', crv: 'P-256', x: publicJwk.x, y: publicJwk.y })],
        );
        // Events sealed to a replaced key can never be opened again; remove them.
        await client.query('DELETE FROM gravity_control_room_owner_event_inbox WHERE identity_user_id=$1 AND key_id<>$2', [uid, computed]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      return reply({ ok: true, keyId: computed });
    }

    if (route === 'events') {
      const keyId = await ownerKey(pool, uid);
      if (!keyId) return reply({ ok: true, keyId: '', events: [] });
      const rows = await pool.query(
        'SELECT id, key_id, envelope, created_at FROM gravity_control_room_owner_event_inbox WHERE identity_user_id=$1 AND key_id=$2 ORDER BY id ASC LIMIT 200',
        [uid, keyId],
      );
      return reply({
        ok: true,
        keyId,
        events: rows.rows.map((r) => ({ id: String(r.id), keyId: r.key_id, envelope: r.envelope, receivedAt: new Date(r.created_at).toISOString() })),
      });
    }

    if (route === 'events-ack') {
      const parsed = await readJson(request);
      if (parsed.error) return parsed.error;
      const ids = Array.isArray(parsed.body?.ids) ? parsed.body.ids : null;
      if (!ids || ids.length > 200 || !ids.every((x) => typeof x === 'string' && /^[0-9]{1,18}$/.test(x))) {
        return fail('Invalid event acknowledgement.', 400, 'ids');
      }
      if (!ids.length) return reply({ ok: true, deleted: 0 });
      const result = await pool.query('DELETE FROM gravity_control_room_owner_event_inbox WHERE identity_user_id=$1 AND id = ANY($2::bigint[])', [uid, ids]);
      return reply({ ok: true, deleted: result.rowCount || 0 });
    }

    // Everything below touches Twilio and stays locked until fully configured.
    const keyId = await ownerKey(pool, uid);
    const blocked = locked(config, keyId);
    if (blocked) return blocked;

    if (route === 'token') {
      const { token, expiresAt } = voiceAccessToken(config, 3600);
      return reply({ ok: true, token, expiresAt, identity: 'gravity_owner' });
    }

    if (route === 'sms') {
      const parsed = await readJson(request);
      if (parsed.error) return parsed.error;
      const to = normalizeUsNumber(parsed.body?.to);
      const body = typeof parsed.body?.body === 'string' ? parsed.body.body.trim() : '';
      const ref = parsed.body?.ref;
      if (!to) return fail('Enter a valid US or Canada mobile number.', 400, 'to');
      if (to === config.businessNumber) return fail('The business line cannot text itself.', 400, 'to');
      if (!body || body.length > 1000) return fail('Message must be 1–1000 characters.', 400, 'body');
      if (typeof ref !== 'string' || !REF.test(ref)) return fail('Invalid message reference.', 400, 'ref');
      const form = new URLSearchParams({
        To: to,
        From: config.businessNumber,
        Body: body,
        StatusCallback: `${url.origin}/gravity-control-room/twilio-webhook/sms/status`,
      });
      let response;
      try {
        response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/Messages.json`, {
          method: 'POST',
          headers: { Authorization: twilioBasicAuth(config), 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          body: form,
        });
      } catch {
        return fail('Twilio could not be reached. The text was not sent.', 502, 'twilio_network');
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.sid !== 'string') {
        // Only the numeric Twilio error code is returned; Twilio messages can echo the recipient.
        const code = Number.isInteger(data.code) ? data.code : null;
        console.error(`Gravity Twilio text was refused: HTTP ${response.status}${code ? ' code ' + code : ''}.`);
        return fail('Twilio refused the text' + (code ? ` (Twilio error ${code})` : '') + '. It was not sent.', 502, 'twilio_refused', { twilioCode: code });
      }
      return reply({ ok: true, sid: data.sid, status: typeof data.status === 'string' ? data.status : 'queued', ref });
    }

    if (route === 'recording') {
      const sid = url.searchParams.get('sid') || '';
      if (!/^RE[0-9a-f]{32}$/.test(sid)) return fail('Invalid recording reference.', 400, 'sid');
      let response;
      try {
        response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/Recordings/${sid}.mp3`, {
          headers: { Authorization: twilioBasicAuth(config) },
          redirect: 'follow',
        });
      } catch {
        return fail('Twilio could not be reached.', 502, 'twilio_network');
      }
      if (!response.ok || !response.body) return fail('The recording is not available.', response.status === 404 ? 404 : 502, 'recording');
      return new Response(response.body, {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
          'X-Robots-Tag': 'noindex, nofollow, noarchive',
          'Content-Disposition': 'inline',
        },
      });
    }
  } catch (error) {
    console.error('Gravity Control Room Twilio API failed:', error?.name || 'unknown error');
    return fail('The business-line service is not ready. Nothing was changed.', 503, 'db');
  }
  return fail('Not found.', 404, 'not_found');
}

export const config = {
  path: Object.keys(ROUTES).map((r) => '/gravity-control-room/twilio/' + r),
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
