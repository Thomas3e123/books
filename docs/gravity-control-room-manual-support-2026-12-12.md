# Gravity Site Control Room — manual support workflows (Twilio disconnected)

Status: private PR preview only. Everything below works with Twilio and Brevo sending locked. No email, call or text was sent
while building or verifying this.

## What works without Twilio

- **Cases**: create a numbered case; update customer reference, email, phone, severity, status, investigation notes and quality
  review. Every update writes a history entry describing what changed, plus an optional update note.
- **Follow-ups and commitments**: each case holds commitments with an optional due time. They can be marked kept, missed or
  cancelled. Overdue commitments appear on the Overview, in the case list, and in Signals & Quality. Resolving a case with open
  commitments asks for confirmation; adding a commitment to a resolved case reopens it.
- **Manual email log**: inbound/outbound email notes linked to a case (case numbers autocomplete). Linking an unknown case number
  asks before saving without a link. The note is added to the case history and its communications list.
- **Manual call notes**: timer (start/resume, pause, reset), direction, outcome, notes and an optional commitment with a due time,
  which is added to the linked case.
- **Quality indicators**: verified resolutions and time to resolution; first response (case creation to first logged outbound call,
  email or text, manual notes included) as average, median and share within 24 hours; open cases with no outbound contact;
  commitments open/overdue/kept/missed and kept rate; reopened cases; quality review counts; manual call outcomes.

## Conflict safety

Saves stay revision-checked on the server. When another session saved first, the page merges automatically: different records,
case history entries and commitments are combined. Only when the same field of the same record changed in both sessions does a
banner ask the owner to keep this page's version or the other session's version; nothing is overwritten before that choice. A failed
save shows a Retry banner, locking with unsaved changes asks first, and leaving the page while a save is pending or failed warns.

## Privacy and access (unchanged)

Owner-only (Netlify Identity session + owner allowlist on every API request, fail closed when unset), records encrypted in the
browser before saving, `no-store` and `noindex` on the page and every API response, strict page CSP. The production build includes
`/control-room/` and marks it `noindex,nofollow`; its `_headers` rule (`no-store`, `noindex, nofollow, noarchive`) survives the
production header rewrite, and the edge function sets the same headers.

## Still blocked

- Twilio business calls/texts: account, number and billing setup deferred; the line reports "Locked — setup required".
- Brevo sending: locked until `GRAVITY_SUPPORT_EMAIL_ENABLED=true` and `GRAVITY_SUPPORT_EMAIL_FROM` are set **and** that sender is
  confirmed active in Brevo. The public contact address is not assumed to be an approved sender.
- Inbox sync and automated site monitoring are not implemented.
