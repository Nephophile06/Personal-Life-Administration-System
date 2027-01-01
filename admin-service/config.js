'use strict';

const crypto = require('crypto');

const PORT = Number(process.env.ADMIN_PORT || 4200);
const HOST = process.env.ADMIN_HOST || '127.0.0.1';
const COOKIE_NAME = 'puffy_admin_sid';
const SESSION_TTL_MS = Math.max(5, Number(process.env.ADMIN_SESSION_TTL_MIN || 60)) * 60 * 1000;
const TOKEN_SECRET = process.env.ADMIN_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');
const RATE_LIMIT_MAX_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;

function hashPassword(plainPassword, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

const DEFAULT_EMAIL = (process.env.ADMIN_EMAIL || 'admin@puffy.local').trim().toLowerCase();
const DEFAULT_USERNAME = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
const DEFAULT_NAME = (process.env.ADMIN_NAME || 'Puffy Admin').trim();
const DEFAULT_PASSWORD = process.env.ADMIN_PASSWORD || 'Puffy#Admin26';

// Aligned with draft.txt (users table) — replace with Oracle lookup when connecting DB.
const ADMIN_DIRECTORY = [
  {
    id: 'adm_1',
    fullName: DEFAULT_NAME,
    username: DEFAULT_USERNAME,
    email: DEFAULT_EMAIL,
    role: 'ADMIN',
    passwordHash: hashPassword(DEFAULT_PASSWORD),
  },
];

module.exports = {
  PORT,
  HOST,
  COOKIE_NAME,
  SESSION_TTL_MS,
  TOKEN_SECRET,
  RATE_LIMIT_MAX_ATTEMPTS,
  RATE_LIMIT_WINDOW_MS,
  ADMIN_DIRECTORY,
  hashPassword,
};
