-- Encrypted, owner-only archive for Gravity Site Control Room.
-- Customer details and notes are encrypted in the browser before storage.
CREATE TABLE IF NOT EXISTS gravity_control_room_state (
  owner_id TEXT PRIMARY KEY,
  revision BIGINT NOT NULL CHECK (revision > 0),
  envelope JSONB NOT NULL,
  envelope_bytes INTEGER NOT NULL CHECK (envelope_bytes > 0 AND envelope_bytes <= 900000),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gravity_control_room_snapshots (
  owner_id TEXT NOT NULL,
  revision BIGINT NOT NULL CHECK (revision > 0),
  envelope JSONB NOT NULL,
  envelope_bytes INTEGER NOT NULL CHECK (envelope_bytes > 0 AND envelope_bytes <= 900000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_id, revision)
);

CREATE INDEX IF NOT EXISTS gravity_control_room_snapshots_latest_idx
ON gravity_control_room_snapshots(owner_id, revision DESC);
