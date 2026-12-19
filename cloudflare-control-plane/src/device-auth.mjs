const MAX_CLOCK_SKEW_SECONDS = 90;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

function decodeBase64Url(value) {
  if (typeof value !== "string" || !BASE64URL_PATTERN.test(value)) {
    return null;
  }
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
    if (typeof atob === "function") {
      const binary = atob(padded);
      return Uint8Array.from(binary, (char) => char.charCodeAt(0));
    }
    return null;
  } catch {
    return null;
  }
}

function toBytes(body) {
  if (body instanceof Uint8Array) return body;
  if (typeof body === "string") return new TextEncoder().encode(body);
  if (body instanceof ArrayBuffer) return new Uint8Array(body);
  return null;
}

function toHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function verifyDeviceRequest({
  method,
  pathAndQuery,
  timestamp,
  nonce,
  signature,
  body,
  publicJwk,
  nowSeconds = Math.floor(Date.now() / 1000),
}) {
  if (typeof method !== "string" || !/^[A-Z]{3,10}$/.test(method) ||
      typeof pathAndQuery !== "string" || !pathAndQuery.startsWith("/") ||
      pathAndQuery.includes("#")) {
    return { ok: false, reason: "invalid_request" };
  }

  if (typeof timestamp !== "string" || !/^\d{10}$/.test(timestamp)) {
    return { ok: false, reason: "invalid_timestamp" };
  }
  const timestampSeconds = Number(timestamp);
  if (Math.abs(nowSeconds - timestampSeconds) > MAX_CLOCK_SKEW_SECONDS) {
    return { ok: false, reason: "stale_timestamp" };
  }

  const nonceBytes = decodeBase64Url(nonce);
  const signatureBytes = decodeBase64Url(signature);
  const bodyBytes = toBytes(body);
  if (!nonceBytes || nonceBytes.byteLength < 16 ||
      !signatureBytes || signatureBytes.byteLength !== 64 ||
      !bodyBytes) {
    return { ok: false, reason: "invalid_auth_material" };
  }

  if (!publicJwk || publicJwk.kty !== "EC" || publicJwk.crv !== "P-256" ||
      typeof publicJwk.x !== "string" || typeof publicJwk.y !== "string" ||
      Object.hasOwn(publicJwk, "d")) {
    return { ok: false, reason: "invalid_public_key" };
  }

  try {
    const bodyHash = await crypto.subtle.digest("SHA-256", bodyBytes);
    const canonical = [
      "v1",
      method,
      pathAndQuery,
      timestamp,
      nonce,
      toHex(new Uint8Array(bodyHash)),
    ].join("\n");

    const key = await crypto.subtle.importKey(
      "jwk",
      publicJwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      signatureBytes,
      new TextEncoder().encode(canonical),
    );

    return valid
      ? { ok: true, nonceBytes }
      : { ok: false, reason: "invalid_signature" };
  } catch {
    return { ok: false, reason: "invalid_signature" };
  }
}
