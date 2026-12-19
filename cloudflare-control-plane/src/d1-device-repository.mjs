const NONCE_TTL_SECONDS = 180;

export function createD1DeviceRepository(db) {
  if (!db || typeof db.prepare !== "function") {
    throw new TypeError("A D1-compatible database is required");
  }

  return Object.freeze({
    async getApprovedDevice(deviceId) {
      const row = await db.prepare(
        "SELECT id, public_jwk_json, status FROM devices WHERE id = ?1 LIMIT 1",
      ).bind(deviceId).first();

      if (!row || row.status !== "approved") return null;

      let publicJwk;
      try {
        publicJwk = JSON.parse(row.public_jwk_json);
      } catch {
        return null;
      }

      if (!publicJwk || publicJwk.kty !== "EC" || publicJwk.crv !== "P-256" ||
          typeof publicJwk.x !== "string" || typeof publicJwk.y !== "string" ||
          Object.hasOwn(publicJwk, "d")) {
        return null;
      }

      return Object.freeze({ id: row.id, publicJwk });
    },

    async consumeNonce({ deviceId, nonceHash, nowSeconds }) {
      if (typeof deviceId !== "string" || typeof nonceHash !== "string" ||
          !Number.isSafeInteger(nowSeconds) || nowSeconds < 0) {
        throw new TypeError("Invalid nonce record");
      }

      const result = await db.prepare(
        "INSERT INTO request_nonces (device_id, nonce_hash, expires_at, created_at) " +
        "VALUES (?1, ?2, ?3, ?4) ON CONFLICT(device_id, nonce_hash) DO NOTHING",
      ).bind(deviceId, nonceHash, nowSeconds + NONCE_TTL_SECONDS, nowSeconds).run();

      return result?.meta?.changes === 1;
    },
  });
}
