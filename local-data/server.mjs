import http from 'node:http';
import os from 'node:os';
import { mkdir, readdir, stat, unlink, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const HOST = '127.0.0.1';
const PORT = Number(process.env.DATA_PORT || 8789);
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
const INVITE_TTL = 7 * 24 * 60 * 60 * 1000;
const MAX_BODY = 256 * 1024;
const MAX_PROGRESS = 160 * 1024;
const RETENTION = 14;
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const DEFAULT_ORIGINS = ['https://ats-w.github.io', 'http://localhost:5173', 'http://localhost:4173'];

export const CHILD_PROGRESS_KEYS = Object.freeze([
  'psk-english-adventure-step','psk-english-xp','psk-english-stars',
  'psk-english-learned-letters','psk-english-completed','psk-english-stats',
  'psk-polish-stats','psk-xp','psk-completed-lessons','psk-current-lesson',
  'psk-lesson-step','psk-lesson-active','psk-streak','psk-last-study-day',
  'psk-learned','psk-quest','psk-stars','psk-course-stars','psk-leo-activity',
  'psk-leo-learning-mode','psk-leo-guided-welcome','psk-leo-intro-seen',
  'psk-leo-voice','psk-leo-explanation-language','psk-reminder-last',
  'psk-reminder-settings'
]);

const sha256 = value => createHash('sha256').update(String(value)).digest('hex');
const equal = (a, b) => {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
};
const usernameOf = value => {
  const name = String(value || '').trim().normalize('NFC').toLowerCase();
  return /^(?=.*[\p{L}\p{N}])[\p{L}\p{N}\p{P}\p{S}]{3,32}$/u.test(name) ? name : '';
};
const childNameOf = value => {
  const name = String(value || '').trim().replace(/\s+/g, ' ');
  return name && name.length <= 24 && /^[\p{L}][\p{L}'’ -]*$/u.test(name) && name.split(' ').length <= 2 ? name : '';
};
const json = (res, status, data, headers = {}) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers
  });
  res.end(JSON.stringify(data));
};
const cors = origin => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '600',
  Vary: 'Origin'
});

async function readJson(req, limit = MAX_BODY) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('too_large'), { status: 413 });
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw Object.assign(new Error('invalid_json'), { status: 400 });
  }
}

async function makePasswordHash(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64, SCRYPT);
  return { salt: salt.toString('hex'), hash: Buffer.from(hash).toString('hex') };
}
async function checkPassword(password, saltHex, hashHex) {
  if (!/^(?:[a-f0-9]{2}){16}$/i.test(String(saltHex)) ||
      !/^(?:[a-f0-9]{2}){64}$/i.test(String(hashHex))) return false;
  const hash = await scrypt(password, Buffer.from(saltHex, 'hex'), 64, SCRYPT);
  return equal(Buffer.from(hash).toString('hex'), hashHex);
}

function schema(db) {
  db.exec([
    'PRAGMA foreign_keys=ON;',
    'PRAGMA journal_mode=WAL;',
    'PRAGMA synchronous=FULL;',
    'PRAGMA busy_timeout=5000;',
    'CREATE TABLE IF NOT EXISTS parents(id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL);',
    'CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, parent_id TEXT NOT NULL REFERENCES parents(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL);',
    'CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);',
    'CREATE TABLE IF NOT EXISTS children(id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);',
    'CREATE TABLE IF NOT EXISTS leo_sessions(id TEXT PRIMARY KEY, child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE, parent_session_hash TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL);',
    'CREATE INDEX IF NOT EXISTS leo_sessions_expiry ON leo_sessions(expires_at);',
    'CREATE TABLE IF NOT EXISTS child_guardians(child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE, parent_id TEXT NOT NULL REFERENCES parents(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK(role IN (\'owner\',\'guardian\')), created_at INTEGER NOT NULL, PRIMARY KEY(child_id,parent_id));',
    'CREATE UNIQUE INDEX IF NOT EXISTS child_one_owner ON child_guardians(child_id) WHERE role=\'owner\';',
    'CREATE INDEX IF NOT EXISTS guardians_by_parent ON child_guardians(parent_id,child_id);',
    'CREATE TABLE IF NOT EXISTS invitations(id TEXT PRIMARY KEY, child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE, created_by TEXT NOT NULL REFERENCES parents(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, accepted_by TEXT REFERENCES parents(id) ON DELETE SET NULL, accepted_at INTEGER, created_at INTEGER NOT NULL);',
    'CREATE TABLE IF NOT EXISTS progress(child_id TEXT PRIMARY KEY REFERENCES children(id) ON DELETE CASCADE, revision INTEGER NOT NULL DEFAULT 0, data_json TEXT NOT NULL DEFAULT \'{}\', updated_at INTEGER NOT NULL);',
    'CREATE TABLE IF NOT EXISTS sync_operations(child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE, operation_id TEXT NOT NULL, revision INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(child_id,operation_id));',
    'CREATE TABLE IF NOT EXISTS owner_bootstrap(id INTEGER PRIMARY KEY CHECK(id=1), token_hash TEXT NOT NULL, created_at INTEGER NOT NULL, consumed_at INTEGER);'
  ].join('\n'));
}

export async function createDataService(options = {}) {
  const root = process.env.LOCALAPPDATA || join(os.homedir(), '.local', 'share');
  const dataDir = resolve(options.dataDir || process.env.PSK_DATA_DIR || join(root, 'PolskiSwiatKids', 'data'));
  const backupDir = resolve(options.backupDir || join(dataDir, 'backups'));
  const proxySecret = options.proxySecret ?? process.env.PSK_DATA_PROXY_SECRET ?? '';
  const origins = new Set(options.allowedOrigins || (process.env.DATA_ALLOWED_ORIGINS || DEFAULT_ORIGINS.join(',')).split(',').map(x => x.trim()).filter(Boolean));
  const now = options.now || Date.now;
  const buckets = new Map();
  let serviceInstance = null;
  let closePromise = null;
  await mkdir(dataDir, { recursive: true });
  await mkdir(backupDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'progress.sqlite'));
  schema(db);
  const ownerSetupFile = join(dataDir, 'owner-setup-code.txt');
  const parentCount = () => db.prepare('SELECT COUNT(*) AS n FROM parents').get().n;
  if (parentCount() === 0) {
    const stored = db.prepare('SELECT token_hash,consumed_at FROM owner_bootstrap WHERE id=1').get();
    let setupCode = '';
    if (stored && !stored.consumed_at) {
      try {
        const candidate = (await readFile(ownerSetupFile, 'utf8')).trim();
        if (candidate && equal(sha256(candidate), stored.token_hash)) setupCode = candidate;
      } catch {}
    }
    if (!setupCode) {
      setupCode = randomBytes(32).toString('base64url');
      db.prepare('INSERT INTO owner_bootstrap(id,token_hash,created_at,consumed_at) VALUES(1,?,?,NULL) ON CONFLICT(id) DO UPDATE SET token_hash=excluded.token_hash,created_at=excluded.created_at,consumed_at=NULL')
        .run(sha256(setupCode), now());
      await writeFile(ownerSetupFile, setupCode + '\n', { encoding: 'utf8', mode: 0o600 });
    }
  } else {
    await unlink(ownerSetupFile).catch(() => {});
    db.prepare('UPDATE owner_bootstrap SET consumed_at=COALESCE(consumed_at,?) WHERE id=1').run(now());
  }

  const begin = () => db.exec('BEGIN IMMEDIATE');
  const commit = () => db.exec('COMMIT');
  const rollback = () => { try { db.exec('ROLLBACK'); } catch {} };
  const limit = (key, max, windowMs) => {
    const time = now();
    let b = buckets.get(key);
    if (!b || time - b.start >= windowMs) b = { start: time, count: 0 };
    b.count++;
    buckets.set(key, b);
    if (buckets.size > 3000) for (const [k, v] of buckets) if (time - v.start >= windowMs) buckets.delete(k);
    return b.count <= max;
  };
  const session = parentId => {
    const token = randomBytes(32).toString('base64url');
    db.prepare('INSERT INTO sessions(id,parent_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,?)')
      .run(randomUUID(), parentId, sha256(token), now() + SESSION_TTL, now());
    return token;
  };
  const authenticate = req => {
    const m = /^Bearer ([A-Za-z0-9_-]{40,100})$/.exec(req.headers.authorization || '');
    if (!m) return null;
    const tokenHash = sha256(m[1]);
    const row = db.prepare('SELECT p.id,p.username FROM sessions s JOIN parents p ON p.id=s.parent_id WHERE s.token_hash=? AND s.expires_at>?')
      .get(tokenHash, now());
    return row ? { id: row.id, username: row.username, tokenHash } : null;
  };
  const access = (parentId, childId) => db.prepare('SELECT role FROM child_guardians WHERE parent_id=? AND child_id=?').get(parentId, childId) || null;
  const snapshot = childId => {
    const row = db.prepare('SELECT revision,data_json,updated_at FROM progress WHERE child_id=?').get(childId);
    if (!row) return { revision: 0, data: {}, updatedAt: null };
    let data = {};
    try { data = JSON.parse(row.data_json); } catch {}
    return { revision: row.revision, data, updatedAt: row.updated_at };
  };

  async function backupNow() {
    const check = db.prepare('PRAGMA integrity_check').get();
    if (!check || check.integrity_check !== 'ok') throw new Error('Database integrity check failed.');
    const stamp = new Date(now()).toISOString().replace(/[:.]/g, '-');
    const file = join(backupDir, 'progress-' + stamp + '-' + randomBytes(3).toString('hex') + '.sqlite');
    db.exec("VACUUM INTO '" + file.replace(/'/g, "''") + "'");
    const copy = new DatabaseSync(file, { readOnly: true });
    try {
      const result = copy.prepare('PRAGMA integrity_check').get();
      if (!result || result.integrity_check !== 'ok') throw new Error('Backup integrity check failed.');
    } finally { copy.close(); }
    const files = [];
    for (const name of await readdir(backupDir)) {
      if (!/^progress-.*\.sqlite$/.test(name)) continue;
      const full = join(backupDir, name);
      files.push({ full, time: (await stat(full)).mtimeMs });
    }
    files.sort((a, b) => b.time - a.time);
    for (const old of files.slice(RETENTION)) await unlink(old.full);
    return { file, integrity: 'ok', retained: Math.min(files.length, RETENTION) };
  }

  async function handle(req, res) {
    const origin = req.headers.origin || '';
    if (origin && !origins.has(origin)) return json(res, 403, { error: 'origin_not_allowed' });
    const headers = origin ? cors(origin) : {};
    if (req.method === 'OPTIONS') {
      if (!origin || !origins.has(origin)) return json(res, 403, { error: 'origin_not_allowed' });
      res.writeHead(204, headers); return res.end();
    }
    const path = new URL(req.url || '/', 'http://localhost').pathname;
    if (req.method === 'GET' && path === '/health') {
      return json(res, 200, { ok: true, service: 'polski-swiat-kids-data', database: 'sqlite', proxyAuthConfigured: Boolean(proxySecret) }, headers);
    }
    if (req.method === 'POST' && path === '/admin/shutdown') {
      if (!proxySecret) return json(res, 503, { error: 'proxy_secret_not_configured' }, headers);
      if (!equal(req.headers['x-data-proxy-secret'], proxySecret)) return json(res, 401, { error: 'gateway_auth_failed' }, headers);
      try {
        const backup = await backupNow();
        json(res, 202, { ok: true, backupIntegrity: backup.integrity, retained: backup.retained }, headers);
        setImmediate(() => { void serviceInstance.close().catch(error => console.error('[data-api] graceful shutdown failed', error)); });
        return;
      } catch (error) {
        console.error('[data-api] shutdown backup failed; service remains running', error);
        return json(res, 503, { error: 'backup_failed_shutdown_cancelled' }, headers);
      }
    }
    if (!proxySecret) return json(res, 503, { error: 'proxy_secret_not_configured' }, headers);
    if (!equal(req.headers['x-data-proxy-secret'], proxySecret)) return json(res, 401, { error: 'gateway_auth_failed' }, headers);
    const ip = req.headers['cf-connecting-ip'] || req.socket.remoteAddress || 'local';

    try {
      if (req.method === 'POST' && path === '/api/auth/register') {
        if (!limit('register:' + ip, 4, 3600000)) return json(res, 429, { error: 'rate_limited' }, headers);
        const body = await readJson(req);
        const username = usernameOf(body.username);
        const password = typeof body.password === 'string' ? body.password : '';
        const inviteToken = typeof body.inviteToken === 'string' ? body.inviteToken : '';
        const ownerSetupToken = typeof body.ownerSetupToken === 'string' ? body.ownerSetupToken : '';
        if (!username) return json(res, 400, { error: 'invalid_username' }, headers);
        if (password.length < 12 || password.length > 128) return json(res, 400, { error: 'password_length_invalid' }, headers);
        const credentials = await makePasswordHash(password);
        const parentId = randomUUID();
        const time = now();
        let firstOwner = false;
        begin();
        try {
          const count = db.prepare('SELECT COUNT(*) AS n FROM parents').get().n;
          let invite = null;
          if (count === 0) {
            const bootstrap = db.prepare('SELECT token_hash,consumed_at FROM owner_bootstrap WHERE id=1').get();
            if (!ownerSetupToken || ownerSetupToken.length > 160 || !bootstrap || bootstrap.consumed_at || !equal(sha256(ownerSetupToken), bootstrap.token_hash)) {
              rollback();
              return json(res, 403, { error: 'owner_setup_code_required' }, headers);
            }
            firstOwner = true;
            db.prepare('UPDATE owner_bootstrap SET consumed_at=? WHERE id=1 AND consumed_at IS NULL').run(time);
          } else {
            if (!inviteToken || inviteToken.length > 160) { rollback(); return json(res, 403, { error: 'registration_requires_invitation' }, headers); }
            invite = db.prepare('SELECT id,child_id FROM invitations WHERE token_hash=? AND accepted_at IS NULL AND expires_at>?')
              .get(sha256(inviteToken), time);
            if (!invite) { rollback(); return json(res, 400, { error: 'invitation_invalid_or_expired' }, headers); }
          }
          db.prepare('INSERT INTO parents(id,username,salt,password_hash,created_at) VALUES(?,?,?,?,?)')
            .run(parentId, username, credentials.salt, credentials.hash, time);
          if (invite) {
            db.prepare('INSERT INTO child_guardians(child_id,parent_id,role,created_at) VALUES(?,?,\'guardian\',?)')
              .run(invite.child_id, parentId, time);
            db.prepare('UPDATE invitations SET accepted_by=?,accepted_at=? WHERE id=?').run(parentId, time, invite.id);
          }
          commit();
        } catch (error) {
          rollback();
          if (String(error.message).includes('UNIQUE constraint failed')) return json(res, 409, { error: 'username_already_exists' }, headers);
          throw error;
        }
        if (firstOwner) await unlink(ownerSetupFile).catch(() => {});
        const token = session(parentId);
        return json(res, 201, { token, user: { id: parentId, username }, expiresAt: time + SESSION_TTL }, headers);
      }

      if (req.method === 'POST' && path === '/api/auth/login') {
        const body = await readJson(req);
        const username = usernameOf(body.username);
        const password = typeof body.password === 'string' ? body.password : '';
        if (!username || !password || password.length > 128) return json(res, 400, { error: 'invalid_credentials' }, headers);
        if (!limit('login:' + ip + ':' + username, 8, 900000)) return json(res, 429, { error: 'rate_limited' }, headers);
        const account = db.prepare('SELECT id,username,salt,password_hash FROM parents WHERE username=?').get(username);
        if (!account || !(await checkPassword(password, account.salt, account.password_hash))) return json(res, 401, { error: 'invalid_credentials' }, headers);
        const token = session(account.id);
        return json(res, 200, { token, user: { id: account.id, username }, expiresAt: now() + SESSION_TTL }, headers);
      }

      if (req.method === 'POST' && path === '/api/leo-session/verify') {
        if (!limit('leo-session-verify:' + ip, 120, 60000)) return json(res, 429, { error: 'rate_limited' }, headers);
        const body = await readJson(req);
        const token = typeof body.token === 'string' ? body.token : '';
        if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) return json(res, 200, { valid: false }, headers);
        const row = db.prepare('SELECT l.child_id FROM leo_sessions l JOIN sessions s ON s.token_hash=l.parent_session_hash WHERE l.token_hash=? AND l.expires_at>? AND s.expires_at>?').get(sha256(token), now(), now());
        return json(res, 200, row ? { valid: true, childId: row.child_id } : { valid: false }, headers);
      }

      if (req.method === 'POST' && path === '/api/leo-session/context') {
        if (!limit('leo-session-context:' + ip, 120, 60000)) return json(res, 429, { error: 'rate_limited' }, headers);
        const body = await readJson(req);
        const token = typeof body.token === 'string' ? body.token : '';
        if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) return json(res, 401, { error: 'leo_session_invalid' }, headers);
        const row = db.prepare('SELECT l.child_id FROM leo_sessions l JOIN sessions s ON s.token_hash=l.parent_session_hash WHERE l.token_hash=? AND l.expires_at>? AND s.expires_at>?').get(sha256(token), now(), now());
        if (!row) return json(res, 401, { error: 'leo_session_invalid' }, headers);
        const current = snapshot(row.child_id);
        const learningKeys = [
          'psk-current-lesson', 'psk-lesson-step', 'psk-lesson-active',
          'psk-completed-lessons', 'psk-english-completed',
          'psk-english-adventure-step', 'psk-polish-stats', 'psk-english-stats',
          'psk-leo-activity', 'psk-learned', 'psk-english-learned-letters'
        ];
        const data = {};
        for (const key of learningKeys) {
          const value = current.data?.[key];
          if (typeof value === 'string' && value.length <= 12000) data[key] = value;
        }
        return json(res, 200, { valid: true, childId: row.child_id, revision: current.revision, data }, headers);
      }

      const user = authenticate(req);
      if (req.method === 'GET' && path === '/api/auth/me') {
        if (!user) return json(res, 401, { error: 'authentication_required' }, headers);
        return json(res, 200, { user: { id: user.id, username: user.username } }, headers);
      }
      if (!user) return json(res, 401, { error: 'authentication_required' }, headers);

      if (req.method === 'POST' && path === '/api/auth/logout') {
        db.prepare('DELETE FROM sessions WHERE token_hash=?').run(user.tokenHash);
        return json(res, 200, { ok: true }, headers);
      }

      if (req.method === 'GET' && path === '/api/children') {
        const children = db.prepare('SELECT c.id,c.name,c.created_at AS createdAt,g.role,p.revision AS progressRevision FROM children c JOIN child_guardians g ON g.child_id=c.id LEFT JOIN progress p ON p.child_id=c.id WHERE g.parent_id=? ORDER BY c.created_at,c.id').all(user.id);
        return json(res, 200, { children }, headers);
      }

      if (req.method === 'POST' && path === '/api/children') {
        const body = await readJson(req);
        const name = childNameOf(body.name);
        if (!name) return json(res, 400, { error: 'invalid_child_name' }, headers);
        const count = db.prepare('SELECT COUNT(*) AS n FROM child_guardians WHERE parent_id=?').get(user.id).n;
        if (count >= 20) return json(res, 409, { error: 'profile_limit_reached' }, headers);
        const id = randomUUID(), time = now();
        begin();
        try {
          db.prepare('INSERT INTO children(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(id, name, time, time);
          db.prepare('INSERT INTO child_guardians(child_id,parent_id,role,created_at) VALUES(?,?,\'owner\',?)').run(id, user.id, time);
          db.prepare('INSERT INTO progress(child_id,revision,data_json,updated_at) VALUES(?,0,\'{}\',?)').run(id, time);
          commit();
        } catch (error) { rollback(); throw error; }
        return json(res, 201, { child: { id, name, createdAt: time, role: 'owner', progressRevision: 0 } }, headers);
      }

      if (req.method === 'POST' && path === '/api/invitations/accept') {
        const body = await readJson(req);
        const token = typeof body.token === 'string' ? body.token : '';
        if (token.length < 20 || token.length > 160) return json(res, 400, { error: 'invitation_invalid_or_expired' }, headers);
        const time = now();
        begin();
        try {
          const invite = db.prepare('SELECT id,child_id FROM invitations WHERE token_hash=? AND accepted_at IS NULL AND expires_at>?').get(sha256(token), time);
          if (!invite) { rollback(); return json(res, 400, { error: 'invitation_invalid_or_expired' }, headers); }
          if (access(user.id, invite.child_id)) { rollback(); return json(res, 409, { error: 'already_linked' }, headers); }
          db.prepare('INSERT INTO child_guardians(child_id,parent_id,role,created_at) VALUES(?,?,\'guardian\',?)').run(invite.child_id, user.id, time);
          db.prepare('UPDATE invitations SET accepted_by=?,accepted_at=? WHERE id=?').run(user.id, time, invite.id);
          commit();
          return json(res, 200, { ok: true, childId: invite.child_id }, headers);
        } catch (error) { rollback(); throw error; }
      }

      const leoSessionMatch = /^\/api\/children\/([a-zA-Z0-9-]{8,80})\/leo-session$/.exec(path);
      if (leoSessionMatch && req.method === 'POST') {
        const childId = leoSessionMatch[1];
        if (!access(user.id, childId)) return json(res, 403, { error: 'child_access_denied' }, headers);
        const time = now();
        db.prepare('DELETE FROM leo_sessions WHERE expires_at<=?').run(time);
        const token = randomBytes(32).toString('base64url');
        const expiresAt = time + 15 * 60 * 1000;
        db.prepare('INSERT INTO leo_sessions(id,child_id,parent_session_hash,token_hash,expires_at,created_at) VALUES(?,?,?,?,?,?)')
          .run(randomUUID(), childId, user.tokenHash, sha256(token), expiresAt, time);
        return json(res, 201, { token, expiresAt }, headers);
      }

      const match = /^\/api\/children\/([a-zA-Z0-9-]{8,80})(?:\/(progress|invitations))?$/.exec(path);
      if (match) {
        const childId = match[1], action = match[2] || '';
        const role = access(user.id, childId);
        if (!role) return json(res, 404, { error: 'child_not_found' }, headers);
        if (req.method === 'PATCH' && !action) {
          if (role.role !== 'owner') return json(res, 403, { error: 'owner_permission_required' }, headers);
          const body = await readJson(req), name = childNameOf(body.name);
          if (!name) return json(res, 400, { error: 'invalid_child_name' }, headers);
          db.prepare('UPDATE children SET name=?,updated_at=? WHERE id=?').run(name, now(), childId);
          return json(res, 200, { child: { id: childId, name } }, headers);
        }
        if (req.method === 'DELETE' && !action) {
          if (role.role !== 'owner') return json(res, 403, { error: 'owner_permission_required' }, headers);
          db.prepare('DELETE FROM children WHERE id=?').run(childId);
          return json(res, 200, { ok: true }, headers);
        }
        if (req.method === 'POST' && action === 'invitations') {
          if (role.role !== 'owner') return json(res, 403, { error: 'owner_permission_required' }, headers);
          const token = randomBytes(32).toString('base64url'), time = now(), expiresAt = time + INVITE_TTL;
          db.prepare('INSERT INTO invitations(id,child_id,created_by,token_hash,expires_at,created_at) VALUES(?,?,?,?,?,?)')
            .run(randomUUID(), childId, user.id, sha256(token), expiresAt, time);
          return json(res, 201, { token, expiresAt }, headers);
        }
        if (action === 'progress' && req.method === 'GET') return json(res, 200, snapshot(childId), headers);
        if (action === 'progress' && req.method === 'PUT') {
          const body = await readJson(req, MAX_PROGRESS);
          const data = body.data, revision = Number(body.baseRevision), operationId = String(body.operationId || '');
          if (!data || typeof data !== 'object' || Array.isArray(data)) return json(res, 400, { error: 'invalid_progress_payload' }, headers);
          if (!Number.isSafeInteger(revision) || revision < 0 || !/^[a-zA-Z0-9-]{8,80}$/.test(operationId)) return json(res, 400, { error: 'invalid_sync_metadata' }, headers);
          if (Object.keys(data).some(key => !CHILD_PROGRESS_KEYS.includes(key))) return json(res, 400, { error: 'unsupported_progress_key' }, headers);
          const serialized = JSON.stringify(data);
          if (Buffer.byteLength(serialized, 'utf8') > MAX_PROGRESS) return json(res, 413, { error: 'progress_payload_too_large' }, headers);
          begin();
          try {
            const duplicate = db.prepare('SELECT revision FROM sync_operations WHERE child_id=? AND operation_id=?').get(childId, operationId);
            if (duplicate) { rollback(); return json(res, 200, { ...snapshot(childId), duplicate: true }, headers); }
            const current = snapshot(childId);
            if (current.revision !== revision) { rollback(); return json(res, 409, { error: 'revision_conflict', ...current }, headers); }
            const next = current.revision + 1, time = now();
            db.prepare('INSERT INTO progress(child_id,revision,data_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(child_id) DO UPDATE SET revision=excluded.revision,data_json=excluded.data_json,updated_at=excluded.updated_at')
              .run(childId, next, serialized, time);
            db.prepare('INSERT INTO sync_operations(child_id,operation_id,revision,created_at) VALUES(?,?,?,?)')
              .run(childId, operationId, next, time);
            commit();
            return json(res, 200, { revision: next, data, updatedAt: time }, headers);
          } catch (error) { rollback(); throw error; }
        }
      }
      return json(res, 404, { error: 'not_found' }, headers);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status >= 500) console.error('[data-api]', error);
      return json(res, status, { error: status === 413 ? 'request_too_large' : status === 400 ? 'invalid_request' : 'request_failed' }, headers);
    }
  }

  const server = http.createServer((req, res) => {
    void handle(req, res).catch(error => {
      console.error('[data-api] unhandled error', error);
      if (!res.headersSent) json(res, 500, { error: 'internal_error' });
      else res.destroy();
    });
  });
  const timer = setInterval(() => { void backupNow().catch(error => console.error('[data-api] backup failed', error)); }, options.backupIntervalMs || 24 * 60 * 60 * 1000);
  timer.unref?.();
  await backupNow();

  const service = {
    db, dbPath: join(dataDir, 'progress.sqlite'), dataDir, backupDir, server, backupNow,
    listen(port = PORT, host = HOST) {
      return new Promise((resolveListen, reject) => {
        const onError = error => { server.off('listening', onListening); reject(error); };
        const onListening = () => { server.off('error', onError); resolveListen(server.address()); };
        server.once('error', onError); server.once('listening', onListening); server.listen(port, host);
      });
    },
    async close() {
      if (closePromise) return closePromise;
      closePromise = (async () => {
        clearInterval(timer);
        if (server.listening) await new Promise((resolveClose, reject) => server.close(error => error ? reject(error) : resolveClose()));
        db.close();
      })();
      return closePromise;
    }
  };
  serviceInstance = service;
  return service;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const service = await createDataService();
  const address = await service.listen();
  console.log('Polski Świat Kids data API listening at http://' + HOST + ':' + address.port);
  console.log('SQLite database: ' + service.dbPath);
  if (!process.env.PSK_DATA_PROXY_SECRET) console.error('PSK_DATA_PROXY_SECRET is missing; API requests fail closed.');
  const stop = async () => { try { await service.close(); } finally { process.exit(0); } };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
