-- Owner-initiated outbound support email (Brevo) for the Gravity Site Control Room.
--
-- This ledger exists only to stop duplicate or replayed sends and to enforce a
-- daily cap. It holds the browser's random send reference and a coarse status.
-- It never stores recipient addresses, subjects, bodies, provider message IDs or
-- provider request/response details; those live only inside the owner's
-- passphrase-encrypted archive.
CREATE TABLE IF NOT EXISTS gravity_control_room_owner_email_sends (
  identity_user_id TEXT NOT NULL,
  ref TEXT NOT NULL CHECK (ref ~ '^[A-Za-z0-9-]{8,48}$'),
  status TEXT NOT NULL CHECK (status IN ('sending', 'sent', 'refused', 'unknown')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (identity_user_id, ref)
);

CREATE INDEX IF NOT EXISTS gravity_control_room_owner_email_sends_recent
  ON gravity_control_room_owner_email_sends (identity_user_id, created_at);
