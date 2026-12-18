// Private Gravity Site Control Room: replace the site-wide CSP with a stricter
// page policy that additionally allows only Twilio's Voice SDK signaling,
// telemetry and ringtone hosts. Scripts load from this origin only (the Voice
// SDK is vendored), and the page can never be framed, cached or indexed.
const CSP = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "media-src 'self' blob: https://sdk.twilio.com",
  "connect-src 'self' wss://*.twilio.com https://eventgw.twilio.com https://sdk.twilio.com",
].join('; ');

export default async function controlRoomHeaders(request, context) {
  const response = await context.next();
  const headers = new Headers(response.headers);
  headers.set('content-security-policy', CSP);
  headers.set('cache-control', 'no-store');
  headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
  headers.set('referrer-policy', 'no-referrer');
  headers.set('x-frame-options', 'DENY');
  headers.set('permissions-policy', 'camera=(), microphone=(self), geolocation=()');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export const config = { path: ['/control-room', '/control-room/*'], onError: 'bypass' };
