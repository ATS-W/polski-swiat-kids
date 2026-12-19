import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { webcrypto } from "node:crypto";

import {
  isAllowedCommandType,
  isTerminalCommandState,
  transitionCommandState,
  validateCommandEnvelope,
} from "../cloudflare-control-plane/src/command-policy.mjs";
import { verifyDeviceRequest } from "../cloudflare-control-plane/src/device-auth.mjs";

const NOW = Date.parse("2026-12-19T12:00:00.000Z");
const NOW_SECONDS = Math.floor(NOW / 1000);
const UUID = "4e4d8c22-8f30-4d80-9f4e-2d72b44b90d1";
const DEVICE_ID = "b2e3b2b1-2ac5-4e80-a5b1-bb3d5a89a0e3";
const IDEMPOTENCY = "f7d8b27a-8d55-4c93-b9db-9a7e0f9b37a1";

function envelope(overrides = {}) {
  return {
    id: UUID,
    deviceId: DEVICE_ID,
    type: "health.snapshot",
    schemaVersion: 1,
    parameters: {},
    issuedAt: new Date(NOW - 1000).toISOString(),
    expiresAt: new Date(NOW + 60_000).toISOString(),
    idempotencyKey: IDEMPOTENCY,
    ...overrides,
  };
}

function base64url(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

test("D1 migration defines only bounded control-plane tables and allowlisted commands", async () => {
  const sql = await readFile(
    new URL("../cloudflare-control-plane/migrations/0001_initial.sql", import.meta.url),
    "utf8",
  );

  for (const table of [
    "devices",
    "pairings",
    "commands",
    "command_events",
    "request_nonces",
  ]) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`));
  }
  for (const command of [
    "health.snapshot",
    "diagnostics.collect",
    "update.status",
    "backup.verify",
  ]) {
    assert.ok(sql.includes(`'${command}'`));
  }
  for (const forbidden of [
    "shell.execute",
    "powershell.execute",
    "database.reset",
    "backup.create",
    "service.restart",
  ]) {
    assert.ok(!sql.includes(forbidden));
  }
  assert.match(sql, /PRIMARY KEY \(device_id, nonce_hash\)/);
  assert.match(sql, /UNIQUE/);
});

test("command policy accepts only the four read-only command types", () => {
  for (const type of [
    "health.snapshot",
    "diagnostics.collect",
    "update.status",
    "backup.verify",
  ]) assert.equal(isAllowedCommandType(type), true);

  for (const type of [
    "service.restart",
    "software.update",
    "backup.create",
    "database.reset",
    "shell.execute",
  ]) assert.equal(isAllowedCommandType(type), false);
});

test("command envelope requires exact fields, empty parameters and short expiry", () => {
  assert.equal(validateCommandEnvelope(envelope(), { nowMs: NOW }).ok, true);
  assert.equal(
    validateCommandEnvelope(envelope({ type: "service.restart" }), { nowMs: NOW }).ok,
    false,
  );
  assert.equal(
    validateCommandEnvelope(envelope({ parameters: { path: "C:\\private" } }), { nowMs: NOW }).ok,
    false,
  );
  assert.equal(
    validateCommandEnvelope(envelope({ unexpected: true }), { nowMs: NOW }).reason,
    "invalid_fields",
  );
  assert.equal(
    validateCommandEnvelope(
      envelope({ expiresAt: new Date(NOW + 10 * 60_000).toISOString() }),
      { nowMs: NOW },
    ).reason,
    "invalid_lifetime",
  );
});

test("command state machine prevents invalid transitions and terminal rewrites", () => {
  assert.deepEqual(transitionCommandState("queued", "claimed"), {
    ok: true,
    state: "claimed",
    terminal: false,
  });
  assert.equal(transitionCommandState("queued", "succeeded").ok, false);
  assert.equal(transitionCommandState("claimed", "succeeded").ok, true);
  assert.equal(isTerminalCommandState("succeeded"), true);
  assert.equal(transitionCommandState("succeeded", "failed").reason, "terminal_state");
  assert.equal(transitionCommandState("unknown", "claimed").ok, false);
});

test("P-256 signature verifies only for the exact method, path and raw body", async () => {
  const keyPair = await webcrypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const publicJwk = await webcrypto.subtle.exportKey("jwk", keyPair.publicKey);
  const method = "POST";
  const pathAndQuery = "/v1/agent/heartbeat?source=agent";
  const timestamp = String(NOW_SECONDS);
  const nonce = base64url(webcrypto.getRandomValues(new Uint8Array(16)));
  const body = JSON.stringify({ version: "0.1.0", healthy: true });
  const bodyHash = await webcrypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(body),
  );
  const hashHex = Buffer.from(bodyHash).toString("hex");
  const canonical = [
    "v1",
    method,
    pathAndQuery,
    timestamp,
    nonce,
    hashHex,
  ].join("\n");
  const signature = await webcrypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    keyPair.privateKey,
    new TextEncoder().encode(canonical),
  );

  const request = {
    method,
    pathAndQuery,
    timestamp,
    nonce,
    signature: base64url(signature),
    body,
    publicJwk,
    nowSeconds: NOW_SECONDS,
  };

  assert.equal((await verifyDeviceRequest(request)).ok, true);
  assert.equal(
    (await verifyDeviceRequest({ ...request, pathAndQuery: "/v1/agent/commands" })).ok,
    false,
  );
  assert.equal(
    (await verifyDeviceRequest({ ...request, body: body + " " })).ok,
    false,
  );
  assert.equal(
    (await verifyDeviceRequest({ ...request, method: "PUT" })).ok,
    false,
  );
});

test("device signature rejects stale timestamps, weak nonces and private JWK material", async () => {
  const base = {
    method: "POST",
    pathAndQuery: "/v1/agent/heartbeat",
    timestamp: String(NOW_SECONDS - 300),
    nonce: base64url(new Uint8Array(16).fill(7)),
    signature: base64url(new Uint8Array(64)),
    body: "{}",
    publicJwk: { kty: "EC", crv: "P-256", x: "AA", y: "AA" },
    nowSeconds: NOW_SECONDS,
  };
  assert.equal((await verifyDeviceRequest(base)).reason, "stale_timestamp");
  assert.equal(
    (await verifyDeviceRequest({ ...base, timestamp: String(NOW_SECONDS), nonce: "AQ" })).reason,
    "invalid_auth_material",
  );
  assert.equal(
    (await verifyDeviceRequest({
      ...base,
      timestamp: String(NOW_SECONDS),
      publicJwk: { ...base.publicJwk, d: "private" },
    })).reason,
    "invalid_public_key",
  );
});
