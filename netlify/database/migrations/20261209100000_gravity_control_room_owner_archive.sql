-- Encrypted owner-only archive for the Gravity Site Control Room.
-- Records are keyed by the authenticated Netlify Identity user ID.
-- Case details, contact details, and notes are encrypted in the browser
-- (PBKDF2-SHA256 + AES-256-GCM) before they reach this table.
CREATE TABLE IF NOT EXISTS gravity_control_room_owner_state (
  identity_user_id TEXT PRIMARY KEY,
  revision BIGINT NOT NULL CHECK (revision > 0),
  envelope JSONB NOT NULL,
  envelope_bytes INTEGER NOT NULL CHECK (envelope_bytes > 0 AND envelope_bytes <= 900000),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gravity_control_room_owner_snapshots (
  identity_user_id TEXT NOT NULL,
  revision BIGINT NOT NULL CHECK (revision > 0),
  envelope JSONB NOT NULL,
  envelope_bytes INTEGER NOT NULL CHECK (envelope_bytes > 0 AND envelope_bytes <= 900000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (identity_user_id, revision)
);
