-- Leo Control Plane D1 schema, version 1.
-- Local migration only. Do not apply to a remote database without separate approval.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY NOT NULL,
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 64),
  public_jwk_json TEXT NOT NULL CHECK (json_valid(public_jwk_json)),
  key_thumbprint TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'revoked')),
  agent_version TEXT,
  created_at INTEGER NOT NULL,
  approved_at INTEGER,
  revoked_at INTEGER,
  last_seen_at INTEGER,
  CHECK (
    (status = 'pending' AND approved_at IS NULL AND revoked_at IS NULL) OR
    (status = 'approved' AND approved_at IS NOT NULL AND revoked_at IS NULL) OR
    (status = 'revoked' AND revoked_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_devices_status_last_seen
  ON devices(status, last_seen_at);

CREATE TABLE IF NOT EXISTS pairings (
  id TEXT PRIMARY KEY NOT NULL,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 10),
  created_at INTEGER NOT NULL,
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_pairings_device_expiry
  ON pairings(device_id, expires_at);

CREATE TABLE IF NOT EXISTS commands (
  id TEXT PRIMARY KEY NOT NULL,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'health.snapshot',
    'diagnostics.collect',
    'update.status',
    'backup.verify'
  )),
  schema_version INTEGER NOT NULL CHECK (schema_version = 1),
  parameters_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(parameters_json)),
  idempotency_key TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL CHECK (state IN (
    'queued', 'claimed', 'succeeded', 'failed', 'expired', 'rejected'
  )),
  created_at INTEGER NOT NULL,
  issued_at INTEGER,
  expires_at INTEGER NOT NULL,
  claimed_at INTEGER,
  lease_expires_at INTEGER,
  finished_at INTEGER,
  result_summary_json TEXT CHECK (
    result_summary_json IS NULL OR json_valid(result_summary_json)
  ),
  CHECK (expires_at > created_at),
  CHECK (
    (state = 'queued' AND claimed_at IS NULL AND finished_at IS NULL) OR
    (state = 'claimed' AND claimed_at IS NOT NULL AND finished_at IS NULL) OR
    (state IN ('succeeded', 'failed', 'expired', 'rejected') AND finished_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_commands_device_state_expiry_created
  ON commands(device_id, state, expires_at, created_at);

CREATE TABLE IF NOT EXISTS command_events (
  id TEXT PRIMARY KEY NOT NULL,
  command_id TEXT REFERENCES commands(id) ON DELETE SET NULL,
  device_id TEXT REFERENCES devices(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('admin', 'device', 'system')),
  event_type TEXT NOT NULL CHECK (length(event_type) BETWEEN 1 AND 64),
  metadata_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata_json)),
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_command_events_created
  ON command_events(created_at);

CREATE TABLE IF NOT EXISTS request_nonces (
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  nonce_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (device_id, nonce_hash),
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_request_nonces_expiry
  ON request_nonces(expires_at);
