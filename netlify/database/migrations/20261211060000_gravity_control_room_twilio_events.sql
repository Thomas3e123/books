-- Sealed Twilio event delivery for the owner-only Gravity Site Control Room.
--
-- The owner's browser generates an ECDH P-256 key pair. The private key is kept
-- only inside the passphrase-encrypted owner archive; only the public key is
-- registered here. Signature-validated Twilio webhooks seal each event to that
-- public key (ECDH + HKDF-SHA256 + AES-256-GCM) before storage, so this table
-- holds ciphertext the server cannot decrypt. No phone numbers, message bodies,
-- recording references or webhook payloads are stored in plaintext columns.
CREATE TABLE IF NOT EXISTS gravity_control_room_owner_event_keys (
  identity_user_id TEXT PRIMARY KEY,
  owner_email TEXT NOT NULL,
  key_id TEXT NOT NULL,
  public_jwk JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS gravity_control_room_owner_event_keys_email
  ON gravity_control_room_owner_event_keys (owner_email);

-- Rows are deleted once the owner's browser has merged them into the encrypted
-- archive and that archive save has succeeded.
CREATE TABLE IF NOT EXISTS gravity_control_room_owner_event_inbox (
  id BIGSERIAL PRIMARY KEY,
  identity_user_id TEXT NOT NULL,
  key_id TEXT NOT NULL,
  envelope JSONB NOT NULL,
  envelope_bytes INTEGER NOT NULL CHECK (envelope_bytes > 0 AND envelope_bytes <= 32000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS gravity_control_room_owner_event_inbox_owner
  ON gravity_control_room_owner_event_inbox (identity_user_id, id);
