import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";

import { authenticateDeviceRequest } from "../cloudflare-control-plane/src/authenticate-device.mjs";
import { createD1DeviceRepository } from "../cloudflare-control-plane/src/d1-device-repository.mjs";

const NOW = 1_797_696_000;
const DEVICE_ID = "b2e3b2b1-2ac5-4e80-a5b1-bb3d5a89a0e3";

function base64url(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

async function signedRequest(keyPair, publicJwk) {
  const method = "POST";
  const pathAndQuery = "/v1/agent/heartbeat";
  const timestamp = String(NOW);
  const nonce = base64url(webcrypto.getRandomValues(new Uint8Array(24)));
  const body = JSON.stringify({ version: "0.1.0" });
  const bodyHash = await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  const hashHex = Buffer.from(bodyHash).toString("hex");
  const canonical = ["v1", method, pathAndQuery, timestamp, nonce, hashHex].join("\n");
  const signature = await webcrypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    keyPair.privateKey,
    new TextEncoder().encode(canonical),
  );
  return {
    deviceId: DEVICE_ID, method, pathAndQuery, timestamp, nonce,
    signature: base64url(signature), body, publicJwk, nowSeconds: NOW,
  };
}

function fakeD1({ row, changes = 1, fail = false }) {
  const calls = [];
  return {
    calls,
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async first() {
              calls.push({ kind: "first", sql, values });
              if (fail) throw new Error("storage unavailable");
              return row;
            },
            async run() {
              calls.push({ kind: "run", sql, values });
              if (fail) throw new Error("storage unavailable");
              return { meta: { changes } };
            },
          };
        },
      };
    },
  };
}

test("D1 repository resolves only approved devices and inserts nonce with unique-key protection", async () => {
  const publicJwk = { kty: "EC", crv: "P-256", x: "x", y: "y" };
  const db = fakeD1({
    row: { id: DEVICE_ID, status: "approved", public_jwk_json: JSON.stringify(publicJwk) },
  });
  const repository = createD1DeviceRepository(db);

  assert.deepEqual(await repository.getApprovedDevice(DEVICE_ID), {
    id: DEVICE_ID,
    publicJwk,
  });
  assert.equal(await repository.consumeNonce({
    deviceId: DEVICE_ID, nonceHash: "a".repeat(64), nowSeconds: NOW,
  }), true);
  assert.match(db.calls[1].sql, /ON CONFLICT\(device_id, nonce_hash\) DO NOTHING/);
  assert.deepEqual(db.calls[1].values, [DEVICE_ID, "a".repeat(64), NOW + 180, NOW]);
});

test("D1 repository rejects pending, malformed-key and unavailable device records", async () => {
  const pending = createD1DeviceRepository(fakeD1({
    row: { id: DEVICE_ID, status: "pending", public_jwk_json: "{}" },
  }));
  assert.equal(await pending.getApprovedDevice(DEVICE_ID), null);

  const malformed = createD1DeviceRepository(fakeD1({
    row: { id: DEVICE_ID, status: "approved", public_jwk_json: JSON.stringify({ kty: "RSA" }) },
  }));
  assert.equal(await malformed.getApprovedDevice(DEVICE_ID), null);

  const unavailable = createD1DeviceRepository(fakeD1({ row: null, fail: true }));
  await assert.rejects(() => unavailable.getApprovedDevice(DEVICE_ID));
});

test("authenticated request uses stored approved key and rejects replayed nonce", async () => {
  const keyPair = await webcrypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"],
  );
  const publicJwk = await webcrypto.subtle.exportKey("jwk", keyPair.publicKey);
  const request = await signedRequest(keyPair, publicJwk);
  const seen = new Set();
  const repository = {
    async getApprovedDevice(id) {
      return { id, publicJwk };
    },
    async consumeNonce({ nonceHash }) {
      if (seen.has(nonceHash)) return false;
      seen.add(nonceHash);
      return true;
    },
  };

  assert.deepEqual(await authenticateDeviceRequest({ ...request, repository }), {
    ok: true, deviceId: DEVICE_ID,
  });
  assert.deepEqual(await authenticateDeviceRequest({ ...request, repository }), {
    ok: false, reason: "unauthorized",
  });
});

test("unapproved devices, altered signatures and nonce-store failures fail closed", async () => {
  const keyPair = await webcrypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"],
  );
  const publicJwk = await webcrypto.subtle.exportKey("jwk", keyPair.publicKey);
  const request = await signedRequest(keyPair, publicJwk);

  const unapproved = {
    async getApprovedDevice() { return null; },
    async consumeNonce() { throw new Error("must not be called"); },
  };
  assert.equal((await authenticateDeviceRequest({ ...request, repository: unapproved })).ok, false);

  const unavailable = {
    async getApprovedDevice(id) { return { id, publicJwk }; },
    async consumeNonce() { throw new Error("D1 unavailable"); },
  };
  assert.deepEqual(await authenticateDeviceRequest({ ...request, repository: unavailable }), {
    ok: false, reason: "unauthorized",
  });

  assert.equal((await authenticateDeviceRequest({
    ...request, signature: base64url(new Uint8Array(64)), repository: unavailable,
  })).ok, false);
});
