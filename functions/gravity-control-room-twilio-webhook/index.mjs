// Gravity Site Control Room — Twilio webhooks for the business line.
//
// Each request must carry a valid X-Twilio-Signature (HMAC-SHA1 with the
// account auth token) and the configured Account SID. Inbound voice/text must
// be addressed to the configured business number; outbound calls must come
// from the owner's browser client through the configured TwiML App.
//
// Events are sealed to the owner's public event key before they are stored, so
// phone numbers, message bodies and recording references are never written in
// plaintext. Nothing here logs request parameters.
//
// Call sequence (inbound): answer → "please hold for transfer" → recording
// notice → ring the owner's Control Room browser → record only from the moment
// the owner answers → log the dial result (answered, missed, abandoned) even
// when there is no recording.
// Call sequence (outbound): notice to the owner → dial the customer → the
// customer hears the recording notice the moment they answer → recording runs
// from answer.
import { getDatabase } from '@netlify/database';
import {
  OWNER_CLIENT_IDENTITY, RECORDING_NOTICE, isUsNumber, normalizeUsNumber, ownerKeyRegistered, readFormBody,
  storeSealedEvent, twilioConfig, validTwilioSignature, xml,
} from '../../netlify/lib/gravity-control-room-twilio.mjs';

const BASE_PATH = '/gravity-control-room/twilio-webhook/';
const ROUTES = ['voice/inbound', 'voice/inbound-dial', 'voice/outbound', 'voice/outbound-dial', 'voice/whisper', 'voice/status', 'voice/recording', 'sms/inbound', 'sms/status'];
const VOICE_ROUTES = new Set(['voice/inbound', 'voice/outbound', 'voice/inbound-dial', 'voice/outbound-dial', 'voice/whisper']);
const SID = { call: /^CA[0-9a-f]{32}$/, message: /^(SM|MM)[0-9a-f]{32}$/, recording: /^RE[0-9a-f]{32}$/ };
const REF = /^[A-Za-z0-9-]{8,48}$/;
const CALL_STATUSES = new Set(['queued', 'initiated', 'ringing', 'in-progress', 'answered', 'completed', 'busy', 'no-answer', 'canceled', 'failed']);
const MESSAGE_STATUSES = new Set(['accepted', 'scheduled', 'queued', 'sending', 'sent', 'delivered', 'undelivered', 'failed', 'read', 'receiving', 'received', 'canceled']);

const twimlHeaders = {
  'Content-Type': 'text/xml; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};
const twiml = (inner = '') => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`, { status: 200, headers: twimlHeaders });
const plain = (text, status) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' } });
const say = (text) => `<Say>${xml(text)}</Say>`;
const unavailable = () => twiml(say('Sorry, the Gravity Leadership System business line is not available right now. Please try again later or contact us by email.') + '<Hangup/>');

const pick = (value, pattern) => (typeof value === 'string' && pattern.test(value) ? value : '');
const int = (value) => (/^[0-9]{1,7}$/.test(String(value || '')) ? Number(value) : null);
const status = (value, allowed) => (allowed.has(value) ? value : 'unknown');

async function record(event) {
  try {
    const stored = await storeSealedEvent(getDatabase().pool, { ...event, eventId: crypto.randomUUID(), at: new Date().toISOString() });
    if (!stored) console.error('Gravity Twilio event was not stored: no registered owner event key.');
  } catch (error) {
    console.error('Gravity Twilio event store failed:', error?.name || 'unknown error');
  }
}

async function keyReady() {
  try { return await ownerKeyRegistered(getDatabase().pool); }
  catch { return false; }
}

export default async function handler(request) {
  const url = new URL(request.url);
  const route = url.pathname.startsWith(BASE_PATH) ? url.pathname.slice(BASE_PATH.length).replace(/\/+$/, '') : '';
  if (!ROUTES.includes(route)) return plain('Not found.', 404);
  if (request.method !== 'POST') return plain('Method not allowed.', 405);

  const config = twilioConfig();
  // Without the signing secret no request can be authenticated: refuse everything.
  if (!config.canValidate) return plain('Business line is not configured.', 503);

  const raw = await readFormBody(request);
  if (raw === null) return plain('Request is too large.', 413);
  const params = [...new URLSearchParams(raw).entries()];
  if (!validTwilioSignature(config.authToken, request.url, params, request.headers.get('x-twilio-signature') || '')) {
    console.warn('Gravity Twilio webhook refused: invalid signature.');
    return plain('Forbidden.', 403);
  }
  const p = Object.fromEntries(params);
  if (p.AccountSid !== config.accountSid) return plain('Forbidden.', 403);

  // Fail closed until every server setting exists and the owner's event key is
  // registered, so no call is connected or recorded without automatic logging.
  if (!config.ready || !(await keyReady())) {
    if (VOICE_ROUTES.has(route)) return unavailable();
    return twiml();
  }

  const cb = (path) => xml(`${url.origin}${BASE_PATH}${path}`);
  const callSid = pick(p.CallSid, SID.call);

  if (route === 'voice/inbound') {
    if (p.To !== config.businessNumber || !callSid) return unavailable();
    await record({ type: 'call.inbound.received', callSid, from: normalizeUsNumber(p.From) || (p.From === 'anonymous' ? 'anonymous' : 'unknown') });
    // The owner is not rung until both messages have played to the caller.
    return twiml(
      say('Thank you for calling Gravity Leadership System. Please hold while we transfer your call.')
      + say(RECORDING_NOTICE + ' If you do not wish to be recorded, you may end the call now.')
      + `<Dial timeout="25" answerOnBridge="true" record="record-from-answer-dual" recordingStatusCallback="${cb('voice/recording')}" recordingStatusCallbackMethod="POST" recordingStatusCallbackEvent="completed absent" action="${cb('voice/inbound-dial')}" method="POST">`
      + `<Client>${OWNER_CLIENT_IDENTITY}</Client></Dial>`,
    );
  }

  if (route === 'voice/inbound-dial') {
    if (!callSid) return twiml('<Hangup/>');
    const dialStatus = status(p.DialCallStatus, CALL_STATUSES);
    await record({ type: 'call.inbound.dial', callSid, dialStatus, dialDuration: int(p.DialCallDuration) });
    if (dialStatus === 'completed' || dialStatus === 'answered') return twiml('<Hangup/>');
    return twiml(say('Sorry, we could not answer right now. Your call has been logged and we will follow up. Goodbye.') + '<Hangup/>');
  }

  if (route === 'voice/outbound') {
    const to = normalizeUsNumber(p.To);
    const ref = pick(p.GravityRef, REF);
    const fromOwner = p.From === `client:${OWNER_CLIENT_IDENTITY}` || p.Caller === `client:${OWNER_CLIENT_IDENTITY}`;
    if (p.ApplicationSid !== config.appSid || !fromOwner || !callSid || !ref || !to || !isUsNumber(to) || to === config.businessNumber) {
      return twiml(say('This call could not be placed. Check the number and try again.') + '<Hangup/>');
    }
    await record({ type: 'call.outbound.started', callSid, to, ref });
    // The owner hears the notice first; the customer hears it from the whisper
    // URL the moment they answer, before the two sides are connected.
    return twiml(
      say(RECORDING_NOTICE + ' Connecting now.')
      + `<Dial callerId="${xml(config.businessNumber)}" timeout="30" answerOnBridge="true" record="record-from-answer-dual" recordingStatusCallback="${cb('voice/recording')}" recordingStatusCallbackMethod="POST" recordingStatusCallbackEvent="completed absent" action="${cb('voice/outbound-dial')}" method="POST">`
      + `<Number url="${cb('voice/whisper')}" method="POST">${xml(to)}</Number></Dial>`,
    );
  }

  if (route === 'voice/whisper') {
    return twiml(say('Hello, this is Gravity Leadership System. ' + RECORDING_NOTICE));
  }

  if (route === 'voice/outbound-dial') {
    if (callSid) await record({ type: 'call.outbound.dial', callSid, dialStatus: status(p.DialCallStatus, CALL_STATUSES), dialDuration: int(p.DialCallDuration) });
    return twiml('<Hangup/>');
  }

  if (route === 'voice/status') {
    if (callSid) {
      const inbound = p.Direction === 'inbound' && p.To === config.businessNumber;
      await record({
        type: 'call.status',
        callSid,
        status: status(p.CallStatus, CALL_STATUSES),
        duration: int(p.CallDuration),
        direction: inbound ? 'inbound' : 'outbound',
        from: inbound ? normalizeUsNumber(p.From) : '',
      });
    }
    return twiml();
  }

  if (route === 'voice/recording') {
    const recordingSid = pick(p.RecordingSid, SID.recording);
    if (callSid) {
      await record({
        type: 'call.recording',
        callSid,
        recordingSid,
        recordingStatus: ['completed', 'absent', 'failed', 'in-progress'].includes(p.RecordingStatus) ? p.RecordingStatus : 'unknown',
        recordingDuration: int(p.RecordingDuration),
      });
    }
    return twiml();
  }

  if (route === 'sms/inbound') {
    const messageSid = pick(p.MessageSid, SID.message);
    if (p.To === config.businessNumber && messageSid) {
      await record({
        type: 'sms.inbound',
        messageSid,
        from: normalizeUsNumber(p.From) || 'unknown',
        body: String(p.Body || '').slice(0, 1600),
        media: Math.min(int(p.NumMedia) || 0, 10),
        optOut: typeof p.OptOutType === 'string' ? p.OptOutType.slice(0, 12) : '',
      });
    }
    return twiml();
  }

  if (route === 'sms/status') {
    const messageSid = pick(p.MessageSid, SID.message);
    if (messageSid) {
      await record({ type: 'sms.status', messageSid, status: status(p.MessageStatus, MESSAGE_STATUSES), errorCode: int(p.ErrorCode) });
    }
    return twiml();
  }

  return plain('Not found.', 404);
}

export const config = {
  path: ROUTES.map((r) => BASE_PATH + r),
  rateLimit: { windowLimit: 300, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
