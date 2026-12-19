const ALLOWED_COMMANDS = new Set([
  "health.snapshot",
  "diagnostics.collect",
  "update.status",
  "backup.verify",
]);

const TERMINAL_STATES = new Set([
  "succeeded",
  "failed",
  "expired",
  "rejected",
]);

const TRANSITIONS = Object.freeze({
  queued: new Set(["claimed", "expired", "rejected"]),
  claimed: new Set(["succeeded", "failed", "expired", "rejected"]),
  succeeded: new Set(),
  failed: new Set(),
  expired: new Set(),
  rejected: new Set(),
});

const COMMAND_KEYS = new Set([
  "id",
  "deviceId",
  "type",
  "schemaVersion",
  "parameters",
  "issuedAt",
  "expiresAt",
  "idempotencyKey",
]);

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isAllowedCommandType(type) {
  return typeof type === "string" && ALLOWED_COMMANDS.has(type);
}

export function validateCommandEnvelope(
  envelope,
  { nowMs = Date.now(), maxLifetimeMs = 5 * 60 * 1000 } = {},
) {
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) {
    return { ok: false, reason: "invalid_envelope" };
  }

  const keys = Object.keys(envelope);
  if (keys.some((key) => !COMMAND_KEYS.has(key)) ||
      [...COMMAND_KEYS].some((key) => !Object.hasOwn(envelope, key))) {
    return { ok: false, reason: "invalid_fields" };
  }

  if (!UUID_PATTERN.test(envelope.id) ||
      !UUID_PATTERN.test(envelope.deviceId) ||
      !UUID_PATTERN.test(envelope.idempotencyKey)) {
    return { ok: false, reason: "invalid_identifier" };
  }

  if (!isAllowedCommandType(envelope.type) || envelope.schemaVersion !== 1) {
    return { ok: false, reason: "unsupported_command" };
  }

  if (!envelope.parameters || typeof envelope.parameters !== "object" ||
      Array.isArray(envelope.parameters) ||
      Object.keys(envelope.parameters).length !== 0) {
    return { ok: false, reason: "invalid_parameters" };
  }

  const issuedAt = Date.parse(envelope.issuedAt);
  const expiresAt = Date.parse(envelope.expiresAt);
  if (!Number.isFinite(issuedAt) || !Number.isFinite(expiresAt) ||
      issuedAt > nowMs + 30_000 || expiresAt <= nowMs ||
      expiresAt <= issuedAt || expiresAt - issuedAt > maxLifetimeMs) {
    return { ok: false, reason: "invalid_lifetime" };
  }

  return { ok: true, value: Object.freeze({ ...envelope }) };
}

export function transitionCommandState(current, next) {
  if (!Object.hasOwn(TRANSITIONS, current) ||
      !Object.hasOwn(TRANSITIONS, next)) {
    return { ok: false, reason: "unknown_state" };
  }
  if (TERMINAL_STATES.has(current)) {
    return { ok: false, reason: "terminal_state" };
  }
  if (!TRANSITIONS[current].has(next)) {
    return { ok: false, reason: "invalid_transition" };
  }
  return { ok: true, state: next, terminal: TERMINAL_STATES.has(next) };
}

export function isTerminalCommandState(state) {
  return TERMINAL_STATES.has(state);
}

export function isAllowedCommandParameterSet(type, parameters) {
  return isAllowedCommandType(type) &&
    parameters !== null &&
    typeof parameters === "object" &&
    !Array.isArray(parameters) &&
    Object.keys(parameters).length === 0;
}
