// Gravity Site Control Room — owner-initiated outbound support email (Brevo).
//
// - Every route re-verifies the Netlify Identity session and the owner allowlist.
//   The send route also requires a same-origin request and an explicit
//   `confirmed: true` from the owner's review step.
// - The Brevo API key is read only here, at runtime, and is never returned,
//   logged or forwarded anywhere except Brevo's API.
// - The sender is a single fixed address from GRAVITY_SUPPORT_EMAIL_FROM. It must
//   also be an active sender in the Brevo account; otherwise sending fails closed.
// - Recipient, subject, body and provider request/response details are never
//   logged or stored on the server. The server keeps only the browser's random
//   send reference and a coarse status (duplicate/replay protection, daily cap).
//   The full entry lives in the owner's passphrase-encrypted archive.
// - No inbox sync: nothing here reads mail.
import { getDatabase } from '@netlify/database';
import { authorizeOwner, env, fail, ownerEmails, reply, sameOrigin } from '../../netlify/lib/gravity-control-room-twilio.mjs';

const BREVO_SEND_URL = 'https://api.brevo.com/v3/smtp/email';
const BREVO_SENDERS_URL = 'https://api.brevo.com/v3/senders';
const MAX_JSON = 24000;
const MAX_SUBJECT = 200;
const MAX_BODY = 10000;
const DAILY_CAP = 40;
const SENDER_CACHE_MS = 5 * 60 * 1000;
const REF = /^[A-Za-z0-9-]{8,48}$/;
// Deliberately conservative: one plain mailbox, no display names, no CR/LF, no commas.
const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const ROUTES = { status: ['GET'], send: ['POST'] };

const validEmail = (v) => typeof v === 'string' && v.length <= 254 && EMAIL.test(v) && !v.includes('..');

function emailConfig() {
  const missing = [];
  const enabled = String(env('GRAVITY_SUPPORT_EMAIL_ENABLED') || '').trim() === 'true';
  if (!enabled) missing.push('GRAVITY_SUPPORT_EMAIL_ENABLED');
  const apiKey = String(env('BREVO_API_KEY') || '').trim();
  if (!apiKey.startsWith('xkeysib-') || apiKey.length < 40) missing.push('BREVO_API_KEY');
  const from = String(env('GRAVITY_SUPPORT_EMAIL_FROM') || '').trim().toLowerCase();
  if (!validEmail(from)) missing.push('GRAVITY_SUPPORT_EMAIL_FROM');
  if (!ownerEmails().length) missing.push('GRAVITY_CONTROL_ROOM_OWNER_EMAIL');
  const rawName = String(env('GRAVITY_SUPPORT_EMAIL_FROM_NAME') || '').replace(/[\r\n"<>]/g, ' ').trim();
  return {
    ready: missing.length === 0,
    missing,
    apiKey,
    from: validEmail(from) ? from : '',
    fromName: (rawName || 'Gravity Leadership System Support').slice(0, 70),
  };
}

// Sender verification against the Brevo account (read-only). The result is a
// coarse state only; no Brevo response content is kept or logged.
let senderCache = { key: '', state: '', at: 0 };
async function senderState(config, { fresh = false } = {}) {
  const cacheKey = config.from;
  if (!fresh && senderCache.key === cacheKey && Date.now() - senderCache.at < SENDER_CACHE_MS) return senderCache.state;
  let state = 'unreachable';
  try {
    const response = await fetch(BREVO_SENDERS_URL, {
      headers: { accept: 'application/json', 'api-key': config.apiKey },
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 401 || response.status === 403) state = 'key_refused';
    else if (!response.ok) state = 'unreachable';
    else {
      const data = await response.json().catch(() => null);
      const senders = Array.isArray(data?.senders) ? data.senders : [];
      const match = senders.find((s) => typeof s?.email === 'string' && s.email.trim().toLowerCase() === config.from);
      state = !match ? 'not_found' : match.active === true ? 'verified' : 'inactive';
    }
  } catch {
    state = 'unreachable';
  }
  // Only a verified result is cached, so a newly verified sender shows up at once.
  senderCache = state === 'verified' ? { key: cacheKey, state, at: Date.now() } : { key: '', state: '', at: 0 };
  return state;
}

const SENDER_GUIDANCE = {
  not_found: 'The configured support sender is not a sender in the Brevo account. Add and verify it in Brevo (Senders, Domains & Dedicated IPs), then retry.',
  inactive: 'The configured support sender exists in Brevo but is not verified/active yet. Finish verification in Brevo, then retry.',
  key_refused: 'Brevo refused the server API key. Check BREVO_API_KEY permissions in Brevo.',
  unreachable: 'Brevo could not be reached to confirm the sender. Nothing was sent; retry shortly.',
};

async function readJson(request) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > MAX_JSON) return { error: fail('Request is too large.', 413, 'size') };
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_JSON) return { error: fail('Request is too large.', 413, 'size') };
  try { return { body: JSON.parse(text || '{}') }; }
  catch { return { error: fail('Invalid JSON.', 400, 'json') }; }
}

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const htmlBody = (text) => `<!doctype html><html><body><div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;white-space:normal">${escapeHtml(text).replace(/\r?\n/g, '<br>')}</div></body></html>`;

async function setStatus(pool, uid, ref, status) {
  try {
    await pool.query('UPDATE gravity_control_room_owner_email_sends SET status=$3, updated_at=NOW() WHERE identity_user_id=$1 AND ref=$2', [uid, ref, status]);
  } catch (error) {
    console.error('Gravity Control Room email ledger update failed:', error?.name || 'unknown error');
  }
}

export default async function handler(request) {
  const route = new URL(request.url).pathname.replace(/\/+$/, '').split('/').pop();
  const methods = ROUTES[route];
  if (!methods) return fail('Not found.', 404, 'not_found');
  if (!methods.includes(request.method)) return fail('Method not allowed.', 405, 'method');
  if (request.method !== 'GET' && !sameOrigin(request)) return fail('Same-origin request required.', 403, 'origin');

  const auth = await authorizeOwner();
  if (auth.response) return auth.response;
  const uid = auth.user.id;
  const config = emailConfig();

  if (route === 'status') {
    if (!config.ready) {
      return reply({ ok: true, ready: false, missing: config.missing, sender: config.from || null, senderState: 'not_checked', dailyCap: DAILY_CAP });
    }
    const state = await senderState(config);
    return reply({
      ok: true,
      ready: state === 'verified',
      missing: [],
      sender: config.from,
      senderName: config.fromName,
      senderState: state,
      guidance: state === 'verified' ? null : SENDER_GUIDANCE[state],
      dailyCap: DAILY_CAP,
    });
  }

  // route === 'send'
  const parsed = await readJson(request);
  if (parsed.error) return parsed.error;
  const input = parsed.body || {};
  if (input.confirmed !== true) return fail('Review and confirm the recipient, subject and message before sending.', 400, 'not_confirmed');
  if (typeof input.ref !== 'string' || !REF.test(input.ref)) return fail('Invalid send reference.', 400, 'ref');
  const to = typeof input.to === 'string' ? input.to.trim() : '';
  const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
  const body = typeof input.body === 'string' ? input.body.replace(/\r\n/g, '\n').trim() : '';
  if (!validEmail(to)) return fail('Enter one valid recipient email address.', 400, 'to');
  if (!subject || subject.length > MAX_SUBJECT || /[\r\n]/.test(subject)) return fail(`Subject must be 1–${MAX_SUBJECT} characters on one line.`, 400, 'subject');
  if (!body || body.length > MAX_BODY) return fail(`Message must be 1–${MAX_BODY} characters.`, 400, 'body');

  if (!config.ready) {
    return fail('Support email is not configured on the server. Nothing was sent.', 503, 'email_not_configured', { missing: config.missing });
  }
  if (to.toLowerCase() === config.from) return fail('The support sender cannot email itself.', 400, 'to');
  const state = await senderState(config, { fresh: true });
  if (state !== 'verified') {
    return fail(SENDER_GUIDANCE[state] || 'The support sender is not verified. Nothing was sent.', 503, 'sender_not_verified', { senderState: state });
  }

  let pool;
  try { pool = getDatabase().pool; }
  catch { return fail('The send ledger is not ready. Nothing was sent.', 503, 'db'); }

  // Reserve the reference first: a reference can be sent at most once, and the
  // daily cap limits damage from a compromised owner session.
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['gravity-control-room-email:' + uid]);
      const recent = await client.query(
        "SELECT COUNT(*)::int AS n FROM gravity_control_room_owner_email_sends WHERE identity_user_id=$1 AND created_at > NOW() - INTERVAL '24 hours'",
        [uid],
      );
      if (recent.rows[0].n >= DAILY_CAP) {
        await client.query('ROLLBACK');
        return fail(`The daily limit of ${DAILY_CAP} support emails was reached. Nothing was sent.`, 429, 'daily_cap');
      }
      const inserted = await client.query(
        "INSERT INTO gravity_control_room_owner_email_sends (identity_user_id, ref, status) VALUES ($1, $2, 'sending') ON CONFLICT DO NOTHING RETURNING ref",
        [uid, input.ref],
      );
      if (!inserted.rowCount) {
        await client.query('ROLLBACK');
        return fail('This email was already sent or attempted. Review it again to send a new copy.', 409, 'already_attempted');
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Gravity Control Room email ledger failed:', error?.name || 'unknown error');
    return fail('The send ledger is not ready. Nothing was sent.', 503, 'db');
  }

  let response;
  try {
    response = await fetch(BREVO_SEND_URL, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': config.apiKey },
      body: JSON.stringify({
        sender: { email: config.from, name: config.fromName },
        to: [{ email: to }],
        replyTo: { email: config.from, name: config.fromName },
        subject,
        textContent: body,
        htmlContent: htmlBody(body),
        tags: ['gravity-control-room-support'],
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    await setStatus(pool, uid, input.ref, 'unknown');
    console.error('Gravity Control Room email: Brevo request did not complete.');
    return fail('Brevo did not answer in time. The email may or may not have been sent; check the Brevo transactional log before sending again.', 504, 'brevo_unknown');
  }

  const data = await response.json().catch(() => ({}));
  const messageId = typeof data?.messageId === 'string' && data.messageId.length <= 250 && !/[\r\n]/.test(data.messageId) ? data.messageId : '';
  if (response.ok && messageId) {
    await setStatus(pool, uid, input.ref, 'sent');
    return reply({ ok: true, status: 'sent', messageId, ref: input.ref, sentAt: new Date().toISOString() });
  }
  if (response.ok) {
    await setStatus(pool, uid, input.ref, 'unknown');
    return fail('Brevo accepted the request but returned no message ID. Check the Brevo transactional log before sending again.', 502, 'brevo_unknown');
  }
  await setStatus(pool, uid, input.ref, 'refused');
  // Only Brevo's short error code is surfaced; its message text can echo the recipient.
  const brevoCode = typeof data?.code === 'string' && /^[a-z_]{1,40}$/.test(data.code) ? data.code : null;
  console.error(`Gravity Control Room email was refused by Brevo: HTTP ${response.status}${brevoCode ? ' ' + brevoCode : ''}.`);
  return fail(`Brevo refused the email${brevoCode ? ` (${brevoCode})` : ''}. It was not sent.`, 502, 'brevo_refused', { brevoCode, httpStatus: response.status });
}

export const config = {
  path: ['/gravity-control-room/email/status', '/gravity-control-room/email/send'],
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
