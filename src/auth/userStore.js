'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DATA_DIR } = require('../vault/cryptoVault');

const USERS_FILE = path.join(DATA_DIR, 'trimix-users.json');

function readUsersFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, JSON.stringify({ users: [] }, null, 2));
    return { users: [] };
  }
  try {
    const j = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    return { users: Array.isArray(j.users) ? j.users : [] };
  } catch {
    return { users: [] };
  }
}

function writeUsersFile(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${USERS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, USERS_FILE);
}

function getTokenSecret() {
  return String(process.env.TRIMIX_JWT_SECRET || process.env.TRIMIX_VAULT_SECRET || 'trimix_public_saas_token_secret_dev_2026');
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(derived, 'hex'));
}

function signToken(user) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    sub: user.id,
    email: user.email,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', getTokenSecret()).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

function verifyToken(token) {
  try {
    const parts = String(token || '').replace(/^Bearer\s+/i, '').trim().split('.');
    if (parts.length !== 3) return null;
    const [h, p, s] = parts;
    const expected = crypto.createHmac('sha256', getTokenSecret()).update(`${h}.${p}`).digest('base64url');
    if (s !== expected) return null;
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function sanitizeUser(u) {
  if (!u) return null;
  const { passwordHash, ...safe } = u;
  return safe;
}

function registerUser({ name, email, password, planId = 'trial' }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Correo electrónico inválido');
  if (!password || String(password).length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');

  const db = readUsersFile();
  if (db.users.some((u) => u.email === cleanEmail)) {
    throw new Error('Ya existe una cuenta registrada con ese correo');
  }

  const user = {
    id: `usr_${crypto.randomBytes(6).toString('hex')}`,
    name: String(name || cleanEmail.split('@')[0]).trim(),
    email: cleanEmail,
    passwordHash: hashPassword(password),
    planId: ['trial', 'starter', 'pro', 'agency'].includes(planId) ? planId : 'trial',
    usage: { month: new Date().toISOString().slice(0, 7), batches: 0 },
    createdAt: new Date().toISOString()
  };

  db.users.push(user);
  writeUsersFile(db);
  return { user: sanitizeUser(user), token: signToken(user) };
}

function loginUser({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const db = readUsersFile();
  const user = db.users.find((u) => u.email === cleanEmail);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new Error('Correo o contraseña incorrectos');
  }
  return { user: sanitizeUser(user), token: signToken(user) };
}

function getUserById(userId) {
  const db = readUsersFile();
  return db.users.find((u) => u.id === userId) || null;
}

function updateUserPlan(userId, planId) {
  if (!['trial', 'starter', 'pro', 'agency'].includes(planId)) {
    throw new Error('Plan inválido');
  }
  const db = readUsersFile();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx < 0) throw new Error('Usuario no encontrado');
  db.users[idx].planId = planId;
  db.users[idx].planUpdatedAt = new Date().toISOString();
  writeUsersFile(db);
  return sanitizeUser(db.users[idx]);
}

function incrementUserUsage(userId) {
  const db = readUsersFile();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx < 0) return null;
  const month = new Date().toISOString().slice(0, 7);
  const cur = db.users[idx].usage || { month, batches: 0 };
  db.users[idx].usage = cur.month === month
    ? { month, batches: Number(cur.batches || 0) + 1 }
    : { month, batches: 1 };
  writeUsersFile(db);
  return sanitizeUser(db.users[idx]);
}

module.exports = {
  registerUser,
  loginUser,
  verifyToken,
  getUserById,
  sanitizeUser,
  updateUserPlan,
  incrementUserUsage
};
