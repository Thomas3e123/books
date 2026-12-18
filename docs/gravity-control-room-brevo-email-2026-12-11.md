# Gravity Site Control Room — owner-initiated support email via Brevo (private preview)

Status: implemented on the PR preview only. Locked until the server settings below exist and the sender is active in Brevo.
No test or live email was sent during development. Inbox sync is not implemented.

## Flow

1. The owner composes an email in **Email Log → Send a support email** (one recipient, a one-line subject, a plain-text message).
2. **Review email** shows the fixed sender, recipient, case, subject and message exactly as they will be sent. The owner must tick the
   confirmation box and press **Confirm and send**. Any edit after review cancels the review.
3. The browser saves the entry (status "Saved — not sent yet") to the passphrase-encrypted archive through the existing conflict-safe
   save. If that save fails, nothing is sent.
4. The browser calls `POST /gravity-control-room/email/send` with `confirmed: true` and a random send reference. The server re-checks the
   owner session, the same origin, the settings, and that the sender is an **active** sender in the Brevo account, then sends through
   Brevo's transactional email API.
5. The browser updates the archive entry with Brevo's message ID and the send status (`sent`, `not sent`, or `unknown` when Brevo did
   not answer in time — check the Brevo transactional log before sending again).

The email is matched to the chosen case, or to the case with the same customer email; otherwise a case opens automatically.

## Server-side protections

- Owner-only: Netlify Identity session plus the `GRAVITY_CONTROL_ROOM_OWNER_EMAIL` allowlist on every request; same-origin on send;
  rate limit 20 requests/minute; `no-store` and `noindex` on every response.
- Fixed sender from `GRAVITY_SUPPORT_EMAIL_FROM` only; the browser cannot choose the sender. One recipient; no CR/LF in subject; body is
  sent as plain text plus an HTML-escaped copy, so no customer-supplied HTML is sent.
- Each send reference can be used once (duplicate clicks and replays get 409), and at most 40 sends per 24 hours per owner.
- The database ledger (`gravity_control_room_owner_email_sends`) holds only the random reference, a coarse status and timestamps. Recipient,
  subject, body, Brevo message ID and Brevo request/response details are never stored or logged on the server; errors return only Brevo's
  short error code. Data necessarily passes through function memory while a request is handled, and Brevo keeps its own transactional log.
- `BREVO_API_KEY` is read only at runtime in the function and is never returned or logged.

## Fail-closed conditions and setup

Sending stays locked until **all** of these hold:

| Setting | Notes |
|---|---|
| `GRAVITY_SUPPORT_EMAIL_ENABLED=true` | Explicit on-switch (set it for deploy-preview only while testing). |
| `GRAVITY_SUPPORT_EMAIL_FROM` | The one support sender address, e.g. a `support@` address on the Gravity domain. |
| `GRAVITY_SUPPORT_EMAIL_FROM_NAME` | Optional display name (default "Gravity Leadership System Support"). |
| `BREVO_API_KEY` | Already set for all contexts (Brevo API v3 key, `xkeysib-…`). Not copied or changed. |
| `GRAVITY_CONTROL_ROOM_OWNER_EMAIL` | Already set. |
| Brevo sender | The `GRAVITY_SUPPORT_EMAIL_FROM` address must be an active sender in Brevo (Senders, Domains & Dedicated IPs), ideally on an authenticated domain (DKIM/DMARC). |

Brevo's account-level open/click tracking settings apply to transactional email; the API has no per-message switch.
