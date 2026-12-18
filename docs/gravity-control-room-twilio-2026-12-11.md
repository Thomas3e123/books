# Gravity Site Control Room — Twilio business line (private preview)

Status: implemented on the PR preview only, locked until the owner completes the setup below.
Communications use the Gravity Twilio number only. Personal TextNow and Straight Talk lines are not connected.

## What it does

- **Outbound calls** from the Control Room browser (Twilio Voice JavaScript SDK). The owner hears
  "This call is recorded for quality assurance and training." The customer hears
  "Hello, this is Gravity Leadership System. This call is recorded for quality assurance and training."
  the moment they answer, before the two sides are connected. Recording (`record-from-answer-dual`) starts when the customer answers.
- **Inbound calls** to the Twilio number: Twilio answers, the caller hears the hold message and then the recording notice. Only then does the
  owner's Control Room browser ring. Recording starts only when the owner answers. Missed calls get an apology and are logged, and so are
  abandoned calls, with no recording needed.
- **Outbound texts** from the Control Room. **Inbound texts** are logged automatically. Delivery status updates are applied automatically.
- **Automatic logging and case association.** Calls and texts are matched to the case with the same customer phone number. If no case
  matches, a new case is opened. An inbound message on a resolved case reopens it. There is no manual recording toggle.

## Encrypted event delivery

The archive is encrypted in the browser with the owner's passphrase, so the server cannot add webhook events to it. Events are therefore
delivered through a sealed inbox:

1. On unlock, the browser generates an ECDH P-256 event key once. The private key is stored only inside the passphrase-encrypted archive.
   Only the public key is registered on the server, through a request that checks the owner session and requires the same origin.
2. Each Twilio webhook is checked for a valid `X-Twilio-Signature` and the matching Account SID, business number and TwiML App. The minimal
   event is then sealed to that public key (ephemeral ECDH, HKDF-SHA256 and AES-256-GCM, with the key ID as associated data) and stored as
   ciphertext. The server keeps no private key, so it cannot decrypt stored events.
3. While the archive is unlocked, the browser fetches the sealed events, decrypts them and merges them into calls, texts and cases. It saves
   the archive through the existing conflict-safe revision save. Server copies are deleted only after that save succeeds.

Not stored in plaintext: phone numbers, message bodies, recording SIDs/URLs, webhook payloads. Recordings stay in Twilio and are streamed
to the signed-in owner through an owner-only proxy that uses `no-store`. Function logs contain only non-sensitive error names and codes.
Data necessarily passes in plaintext through function memory while a request is handled. Twilio also keeps its own call, message and recording records.

## Fail-closed conditions

Every Twilio route stays locked until **all** of these are valid:
`GRAVITY_TWILIO_COMMS_ENABLED=true`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET`,
`TWILIO_TWIML_APP_SID`, `TWILIO_PHONE_NUMBER` (E.164, US/Canada), and `GRAVITY_CONTROL_ROOM_OWNER_EMAIL`. The owner's event key must also be registered.

Until then, webhooks refuse unsigned requests. Signed voice requests get a short "line not available" message and are never connected
or recorded. Signed text requests are not stored. Outbound calls and texts are limited to US/Canada numbers, and premium-rate prefixes are refused.

## Owner setup (Twilio Console — owner action, may incur Twilio charges)

1. Use the Gravity Twilio account and business number (no purchase, port or forwarding was done by this change).
2. Create an **API Key** (Standard) and a **TwiML App**:
   - Voice Request URL: `https://<preview-host>/gravity-control-room/twilio-webhook/voice/outbound` (HTTP POST)
   - Voice Status Callback URL: `https://<preview-host>/gravity-control-room/twilio-webhook/voice/status`
3. On the business number:
   - A call comes in → Webhook `https://<preview-host>/gravity-control-room/twilio-webhook/voice/inbound` (POST)
   - Call status changes → `https://<preview-host>/gravity-control-room/twilio-webhook/voice/status` (needed to log callers who hang up during the hold message)
   - A message comes in → `https://<preview-host>/gravity-control-room/twilio-webhook/sms/inbound` (POST)
4. US texting from a 10-digit number requires an approved **A2P 10DLC** brand and campaign, or a verified toll-free number.
5. Set the server environment variables above for the **deploy-preview** context only (scoped to Functions). Do not copy production secrets.
6. Open `/control-room/`, sign in, unlock the archive (registers the event key), then select **Connect this browser to the business line**
   and allow microphone access. Inbound calls ring only while the room is open, unlocked and connected. Otherwise they are logged as missed.

Signature validation uses the exact public URL Twilio calls. Configure the webhook URLs with the same host the preview serves.

## Known blocker on the PR preview

Netlify team-login protection is enabled for non-production deploys of this project. Twilio cannot sign in to Netlify, so the Twilio
webhooks and the TwiML App would be stopped by that login page on a preview URL. This affects inbound calls and texts, the outbound call flow,
the recording notice and status callbacks. Owner-initiated requests are not affected: status, event key, voice token and outbound text sending
still work for a signed-in owner. Delivery status for those texts would not arrive, though.

The protection was left unchanged. Possible next steps are owner decisions: relax preview protection, or test against a deploy that Twilio can reach.
Either way, the webhooks keep their own Twilio signature checks.
