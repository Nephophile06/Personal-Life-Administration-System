'use strict';

const crypto = require('crypto');
const {
  TOKEN_SECRET,
  COOKIE_NAME,
  SESSION_TTL_MS,
  RATE_LIMIT_MAX_ATTEMPTS,
  RATE_LIMIT_WINDOW_MS,
  ADMIN_DIRECTORY,
} = require('./config');

// In-memory server-side session store (opaque sid -> session object)
const sessions = new Map();

// Per-IP failed login tracker for calm brute-force protection
const loginAttempts = new Map();

function verifyPassword(plainPassword, storedHash) {
  if (typeof plainPassword !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;

  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(plainPassword, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;

  return crypto.timingSafeEqual(derived, expected);
}

function findAdminByIdentifier(identifier) {
  if (typeof identifier !== 'string') return null;
  const normalized = identifier.trim().toLowerCase();
  if (!normalized) return null;
  return (
    ADMIN_DIRECTORY.find(
      (user) => user.email === normalized || user.username === normalized
    ) || null
  );
}

function checkRateLimit(clientKey) {
  const now = Date.now();
  const entry = loginAttempts.get(clientKey);
  if (!entry) return { blocked: false, retryAfterSec: 0 };

  if (now > entry.resetAt) {
    loginAttempts.delete(clientKey);
    return { blocked: false, retryAfterSec: 0 };
  }

  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { blocked: true, retryAfterSec };
  }

  return { blocked: false, retryAfterSec: 0 };
}

function recordFailedAttempt(clientKey) {
  const now = Date.now();
  const entry = loginAttempts.get(clientKey);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(clientKey) {
  loginAttempts.delete(clientKey);
}

// HMAC-SHA256 signed service token for cross-service verification
function signServiceToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'PUFFY-ADMIN' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifyServiceToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.sid || !payload.exp || Date.now() > payload.exp) return null;
    const session = sessions.get(payload.sid);
    if (!session || Date.now() > session.expiresAt) return null;
    return session;
  } catch (_) {
    return null;
  }
}

function createSession(admin, rememberMe) {
  const sid = crypto.randomBytes(32).toString('hex');
  const ttl = rememberMe ? SESSION_TTL_MS * 4 : SESSION_TTL_MS;
  const now = Date.now();

  const session = {
    sid,
    admin: {
      id: admin.id,
      fullName: admin.fullName,
      username: admin.username,
      email: admin.email,
      role: admin.role,
    },
    createdAt: new Date(now).toISOString(),
    expiresAt: now + ttl,
  };

  session.serviceToken = signServiceToken({
    sub: admin.id,
    email: admin.email,
    role: admin.role,
    sid,
    iat: now,
    exp: session.expiresAt,
  });

  sessions.set(sid, session);
  return session;
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  cookieHeader.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  });
  return out;
}

function getAuthenticatedSession(req) {
  // 1. Check HttpOnly session cookie
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[COOKIE_NAME];
  if (sid) {
    const session = sessions.get(sid);
    if (session) {
      if (Date.now() <= session.expiresAt) {
        return { session, expired: false };
      }
      sessions.delete(sid);
      return { session: null, expired: true };
    }
  }

  // 2. Also support Bearer service token for downstream microservice calls
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const session = verifyServiceToken(token);
    if (session) {
      return { session, expired: false };
    }
  }

  return { session: null, expired: false };
}

function revokeSession(req) {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[COOKIE_NAME];
  if (sid) {
    sessions.delete(sid);
  }
}

function buildSessionCookie(sid, maxAgeSeconds) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(sid)}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
  ];
  if (typeof maxAgeSeconds === 'number') {
    parts.push(`Max-Age=${maxAgeSeconds}`);
  }
  return parts.join('; ');
}

function buildClearCookie() {
  return `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
}

module.exports = {
  verifyPassword,
  findAdminByIdentifier,
  checkRateLimit,
  recordFailedAttempt,
  clearFailedAttempts,
  createSession,
  getAuthenticatedSession,
  revokeSession,
  buildSessionCookie,
  buildClearCookie,
};
