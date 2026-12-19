import { verifyDeviceRequest } from "./device-auth.mjs";

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")).join("");
}

export async function authenticateDeviceRequest({
  repository,
  deviceId,
  method,
  pathAndQuery,
  timestamp,
  nonce,
  signature,
  body,
  nowSeconds = Math.floor(Date.now() / 1000),
}) {
  if (!repository ||
      typeof repository.getApprovedDevice !== "function" ||
      typeof repository.consumeNonce !== "function" ||
      typeof deviceId !== "string" || deviceId.length < 1 || deviceId.length > 128) {
    return { ok: false, reason: "unauthorized" };
  }

  let device;
  try {
    device = await repository.getApprovedDevice(deviceId);
  } catch {
    return { ok: false, reason: "unauthorized" };
  }

  if (!device || device.id !== deviceId || !device.publicJwk) {
    return { ok: false, reason: "unauthorized" };
  }

  const verified = await verifyDeviceRequest({
    method,
    pathAndQuery,
    timestamp,
    nonce,
    signature,
    body,
    publicJwk: device.publicJwk,
    nowSeconds,
  });
  if (!verified.ok) return { ok: false, reason: "unauthorized" };

  let nonceHash;
  try {
    nonceHash = await sha256Hex(nonce);
    const consumed = await repository.consumeNonce({
      deviceId,
      nonceHash,
      nowSeconds,
    });
    if (!consumed) return { ok: false, reason: "unauthorized" };
  } catch {
    // Fail closed: a storage outage must never permit an authenticated request.
    return { ok: false, reason: "unauthorized" };
  }

  return { ok: true, deviceId };
}
