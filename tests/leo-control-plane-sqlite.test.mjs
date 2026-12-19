import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";

const DEVICE_ID = "device-1";
const COMMAND_ID = "command-1";

async function createDatabase() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const migration = await readFile(
    new URL("../cloudflare-control-plane/migrations/0001_initial.sql", import.meta.url),
    "utf8",
  );
  db.exec(migration);
  return db;
}

function insertDevice(db, id = DEVICE_ID) {
  db.prepare(`
    INSERT INTO devices (
      id, label, public_jwk_json, key_thumbprint, status, created_at, approved_at
    ) VALUES (?, ?, ?, ?, 'approved', 100, 100)
  `).run(id, "Home agent", '{"kty":"EC","crv":"P-256","x":"AA","y":"AA"}', `thumb-${id}`);
}

function insertCommand(db, overrides = {}) {
  const values = {
    id: COMMAND_ID,
    deviceId: DEVICE_ID,
    type: "health.snapshot",
    idempotencyKey: "idem-1",
    state: "queued",
    createdAt: 100,
    expiresAt: 200,
    ...overrides,
  };
  db.prepare(`
    INSERT INTO commands (
      id, device_id, type, schema_version, parameters_json,
      idempotency_key, state, created_at, expires_at
    ) VALUES (?, ?, ?, 1, '{}', ?, ?, ?, ?)
  `).run(
    values.id, values.deviceId, values.type, values.idempotencyKey,
    values.state, values.createdAt, values.expiresAt,
  );
}

test("D1 migration executes in SQLite and creates all tables and indexes", async () => {
  const db = await createDatabase();
  try {
    const tables = db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    ).all().map((row) => row.name);
    assert.deepEqual(tables, [
      "command_events",
      "commands",
      "devices",
      "pairings",
      "request_nonces",
    ]);

    const indexes = db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'index'",
    ).all().map((row) => row.name);
    for (const index of [
      "idx_devices_status_last_seen",
      "idx_pairings_device_expiry",
      "idx_commands_device_state_expiry_created",
      "idx_command_events_created",
      "idx_request_nonces_expiry",
    ]) assert.ok(indexes.includes(index), `missing index: ${index}`);

    assert.equal(db.prepare("PRAGMA foreign_keys").get().foreign_keys, 1);
  } finally {
    db.close();
  }
});

test("SQLite enforces device, pairing, command and nonce constraints", async () => {
  const db = await createDatabase();
  try {
    insertDevice(db);
    assert.throws(() => db.prepare(`INSERT INTO devices (id, label, public_jwk_json, key_thumbprint, status, created_at, approved_at) VALUES ('device-duplicate-thumb', 'Duplicate', '{}', 'thumb-device-1', 'approved', 100, 100)`).run(), /UNIQUE constraint failed/);

    assert.throws(() => db.prepare(`
      INSERT INTO devices (id, label, public_jwk_json, key_thumbprint, status, created_at)
      VALUES ('bad-device', 'Bad', '{}', 'thumb-bad', 'unknown', 100)
    `).run(), /CHECK constraint failed/);

    db.prepare(`
      INSERT INTO pairings (id, device_id, code_hash, expires_at, created_at)
      VALUES ('pair-1', ?, 'code-hash-1', 200, 100)
    `).run(DEVICE_ID);
    assert.throws(() => db.prepare(`
      INSERT INTO pairings (id, device_id, code_hash, expires_at, created_at)
      VALUES ('pair-bad', ?, 'code-hash-bad', 100, 100)
    `).run(DEVICE_ID), /CHECK constraint failed/);
    assert.throws(() => db.prepare(`
      INSERT INTO pairings (id, device_id, code_hash, expires_at, attempts, created_at)
      VALUES ('pair-attempts', ?, 'code-hash-2', 200, 11, 100)
    `).run(DEVICE_ID), /CHECK constraint failed/);

    insertCommand(db);
    assert.throws(() => insertCommand(db, {
      id: "command-bad-type",
      idempotencyKey: "idem-bad",
      type: "shell.execute",
    }), /CHECK constraint failed/);
    assert.throws(() => insertCommand(db, {
      id: "command-bad-state",
      idempotencyKey: "idem-bad-state",
      state: "succeeded",
    }), /CHECK constraint failed/);
    assert.throws(() => insertCommand(db, {
      id: "command-duplicate-idem",
    }), /UNIQUE constraint failed/);

    db.prepare(`
      INSERT INTO request_nonces (device_id, nonce_hash, expires_at, created_at)
      VALUES (?, 'nonce-1', 200, 100)
    `).run(DEVICE_ID);
    assert.throws(() => db.prepare(`
      INSERT INTO request_nonces (device_id, nonce_hash, expires_at, created_at)
      VALUES (?, 'nonce-1', 300, 100)
    `).run(DEVICE_ID), /UNIQUE constraint failed/);
    assert.throws(() => db.prepare(`
      INSERT INTO request_nonces (device_id, nonce_hash, expires_at, created_at)
      VALUES ('missing-device', 'nonce-2', 200, 100)
    `).run(), /FOREIGN KEY constraint failed/);
  } finally {
    db.close();
  }
});

test("SQLite enforces command lifecycle fields and foreign-key delete behavior", async () => {
  const db = await createDatabase();
  try {
    insertDevice(db);
    insertCommand(db);

    assert.throws(() => db.prepare(
      "UPDATE commands SET state = 'succeeded' WHERE id = ?",
    ).run(COMMAND_ID), /CHECK constraint failed/);

    db.prepare(`
      UPDATE commands
      SET state = 'claimed', claimed_at = 120, lease_expires_at = 150
      WHERE id = ?
    `).run(COMMAND_ID);
    db.prepare(`
      UPDATE commands
      SET state = 'succeeded', finished_at = 130, result_summary_json = '{}'
      WHERE id = ?
    `).run(COMMAND_ID);

    assert.throws(() => db.prepare(
      "UPDATE commands SET finished_at = NULL WHERE id = ?",
    ).run(COMMAND_ID), /CHECK constraint failed/);

    db.prepare(`
      INSERT INTO command_events (
        id, command_id, device_id, actor_type, event_type, created_at
      ) VALUES ('event-1', ?, ?, 'device', 'command.completed', 130)
    `).run(COMMAND_ID, DEVICE_ID);

    db.prepare("DELETE FROM commands WHERE id = ?").run(COMMAND_ID);
    assert.equal(
      db.prepare("SELECT command_id FROM command_events WHERE id = 'event-1'").get().command_id,
      null,
    );

    db.prepare("DELETE FROM devices WHERE id = ?").run(DEVICE_ID);
    assert.equal(db.prepare("SELECT count(*) AS count FROM request_nonces").get().count, 0);
  } finally {
    db.close();
  }
});
