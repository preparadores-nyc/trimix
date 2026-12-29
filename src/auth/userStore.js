'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DATA_DIR } = require('../vault/cryptoVault');
const { isUnlimitedAdminEmail } = require('../plans/planCatalog');

const USERS_FILE = path.join(DATA_DIR, 'trimix-users.json');

function readStoreFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) {
    const init = { users: [], orders: [], pendingCheckouts: [] };
    fs.writeFileSync(USERS_FILE, JSON.stringify(init, null, 2));
    return init;
  }
  try {
    const j = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    return {
      users: Array.isArray(j.users) ? j.users : [],
      orders: Array.isArray(j.orders) ? j.orders : [],
      pendingCheckouts: Array.isArray(j.pendingCheckouts) ? j.pendingCheckouts : []
    };
  } catch {
    return { users: [], orders: [], pendingCheckouts: [] };
  }
}

function writeStoreFile(data) {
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

function applyAdminPrivileges(u) {
  if (!u) return u;
  if (isUnlimitedAdminEmail(u.email)) {
    return {
      ...u,
      planId: 'agency',
      subscriptionStatus: 'authorized',
      isAdmin: true,
      isUnlimited: true
    };
  }
  return u;
}

function evaluateUserSubscription(u) {
  if (!u) return { isActive: false, status: 'none', daysRemaining: 0 };
  if (u.isUnlimited || isUnlimitedAdminEmail(u.email)) {
    return { isActive: true, status: 'admin_unlimited', daysRemaining: 9999 };
  }
  const now = Date.now();
  if (u.planId && u.planId !== 'trial') {
    const expMs = u.planExpiresAt ? Date.parse(u.planExpiresAt) : now + 30 * 86400000;
    if (u.subscriptionStatus === 'paused') {
      return { isActive: false, status: 'paused', daysRemaining: 0 };
    }
    const rem = Math.max(0, Math.ceil((expMs - now) / 86400000));
    if (rem <= 0) return { isActive: false, status: 'expired', daysRemaining: 0 };
    return { isActive: true, status: u.subscriptionStatus || 'active', daysRemaining: rem };
  }
  const trialEnd = u.trialExpiresAt ? Date.parse(u.trialExpiresAt) : (Date.parse(u.createdAt || now) + 10 * 86400000);
  const rem = Math.max(0, Math.ceil((trialEnd - now) / 86400000));
  return { isActive: rem > 0, status: rem > 0 ? 'trial' : 'trial_expired', daysRemaining: rem };
}

function sanitizeUser(u) {
  if (!u) return null;
  const normalized = applyAdminPrivileges(u);
  const { passwordHash, ...safe } = normalized;
  return {
    ...safe,
    subscription: evaluateUserSubscription(normalized)
  };
}

function buildNewUser({ name, email, password = null, googleSub = null, appleSub = null, picture = null, authProvider = 'email' }) {
  const now = new Date();
  const trialExpiresAt = new Date(now.getTime() + 10 * 86400000).toISOString();
  const isAdmin = isUnlimitedAdminEmail(email);
  return {
    id: `usr_${crypto.randomBytes(6).toString('hex')}`,
    name: String(name || email.split('@')[0]).trim(),
    email,
    passwordHash: password ? hashPassword(password) : null,
    authProvider,
    googleSub,
    appleSub,
    picture,
    planId: isAdmin ? 'agency' : 'trial',
    subscriptionStatus: isAdmin ? 'authorized' : 'trial',
    isAdmin,
    isUnlimited: isAdmin,
    autoRenew: false,
    trialExpiresAt,
    planExpiresAt: null,
    mpPreapprovalId: null,
    usage: { month: now.toISOString().slice(0, 7), batches: 0 },
    createdAt: now.toISOString()
  };
}

function registerUser({ name, email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Correo electrónico inválido');
  if (!password || String(password).length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');

  const db = readStoreFile();
  if (db.users.some((u) => u.email === cleanEmail)) {
    throw new Error('Ya existe una cuenta registrada con ese correo');
  }

  const user = buildNewUser({ name, email: cleanEmail, password, authProvider: 'email' });
  db.users.push(user);
  writeStoreFile(db);
  return { user: sanitizeUser(user), token: signToken(user), isNewUser: true };
}

function loginUser({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const db = readStoreFile();
  const user = db.users.find((u) => u.email === cleanEmail);
  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
    throw new Error('Correo o contraseña incorrectos');
  }
  return { user: sanitizeUser(user), token: signToken(user) };
}

function upsertGoogleUser({ googleSub, email, name, picture }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) throw new Error('Google no entregó un correo válido');
  const db = readStoreFile();
  let idx = db.users.findIndex((u) => (u.googleSub && u.googleSub === googleSub) || u.email === cleanEmail);
  let isNewUser = false;
  if (idx < 0) {
    const created = buildNewUser({ name, email: cleanEmail, googleSub, picture, authProvider: 'google' });
    db.users.push(created);
    idx = db.users.length - 1;
    isNewUser = true;
  } else {
    db.users[idx].googleSub = db.users[idx].googleSub || googleSub;
    if (name && !db.users[idx].name) db.users[idx].name = name;
    if (picture) db.users[idx].picture = picture;
  }
  writeStoreFile(db);
  const safe = sanitizeUser(db.users[idx]);
  return { user: safe, token: signToken(db.users[idx]), isNewUser };
}

function upsertAppleUser({ appleSub, email, name }) {
  const cleanEmail = String(email || `${appleSub}@privaterelay.appleid.com`).trim().toLowerCase();
  const db = readStoreFile();
  let idx = db.users.findIndex((u) => (u.appleSub && u.appleSub === appleSub) || (email && u.email === cleanEmail));
  let isNewUser = false;
  if (idx < 0) {
    const created = buildNewUser({ name: name || 'Usuario Apple', email: cleanEmail, appleSub, authProvider: 'apple' });
    db.users.push(created);
    idx = db.users.length - 1;
    isNewUser = true;
  } else {
    db.users[idx].appleSub = db.users[idx].appleSub || appleSub;
    if (name && (!db.users[idx].name || db.users[idx].name === 'Usuario Apple')) db.users[idx].name = name;
  }
  writeStoreFile(db);
  const safe = sanitizeUser(db.users[idx]);
  return { user: safe, token: signToken(db.users[idx]), isNewUser };
}

function getUserById(userId) {
  const db = readStoreFile();
  const found = db.users.find((u) => u.id === userId) || null;
  return found ? applyAdminPrivileges(found) : null;
}

function findUserByPreapprovalId(preapprovalId) {
  const db = readStoreFile();
  return db.users.find((u) => u.mpPreapprovalId === preapprovalId) || null;
}

function savePendingCheckout(entry) {
  const db = readStoreFile();
  db.pendingCheckouts.unshift({ ...entry, createdAt: new Date().toISOString() });
  db.pendingCheckouts = db.pendingCheckouts.slice(0, 200);
  writeStoreFile(db);
}

function findPendingCheckout({ preapprovalId = null, preferenceId = null, id = null } = {}) {
  const db = readStoreFile();
  return db.pendingCheckouts.find((p) =>
    (preapprovalId && p.mpPreapprovalId === preapprovalId) ||
    (preferenceId && p.mpPreferenceId === preferenceId) ||
    (id && p.id === id)
  ) || null;
}

function activatePlanForUser(userId, planId, opts = {}) {
  if (!['trial', 'starter', 'pro', 'agency'].includes(planId)) throw new Error('Plan inválido');
  const db = readStoreFile();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx < 0) throw new Error('Usuario no encontrado');

  if (opts.paymentRef && db.orders.some((o) => o.paymentRef === opts.paymentRef && !opts.isCycleRenewal)) {
    return { duplicate: true, user: sanitizeUser(db.users[idx]), order: null };
  }

  const prevPreapproval = db.users[idx].mpPreapprovalId;
  const replacedPreapprovalId = prevPreapproval && opts.mpPreapprovalId && prevPreapproval !== opts.mpPreapprovalId
    ? prevPreapproval
    : null;

  const expiresAt = new Date(Date.now() + 31 * 86400000).toISOString();
  db.users[idx].planId = planId;
  db.users[idx].subscriptionStatus = 'authorized';
  db.users[idx].autoRenew = Boolean(opts.autoRenew);
  db.users[idx].planActivatedAt = new Date().toISOString();
  db.users[idx].planExpiresAt = expiresAt;
  if (opts.mpPreapprovalId) db.users[idx].mpPreapprovalId = opts.mpPreapprovalId;

  const order = {
    id: `ord_${crypto.randomBytes(5).toString('hex')}`,
    userId,
    planId,
    billingType: opts.billingType || 'subscription',
    amountClp: Number(opts.amountClp || 0),
    paymentRef: opts.paymentRef || `MANUAL-${Date.now()}`,
    status: 'approved',
    createdAt: new Date().toISOString()
  };
  db.orders.unshift(order);
  db.orders = db.orders.slice(0, 300);

  writeStoreFile(db);
  return { duplicate: false, replacedPreapprovalId, user: sanitizeUser(db.users[idx]), order };
}

function updateSubscriptionStatusFromMp({ userId = null, preapprovalId = null, status = 'cancelled', chargeFailed = false, reason = '' }) {
  const db = readStoreFile();
  const idx = db.users.findIndex((u) => (userId && u.id === userId) || (preapprovalId && u.mpPreapprovalId === preapprovalId));
  if (idx < 0) return null;
  db.users[idx].subscriptionStatus = status;
  if (status === 'cancelled' || status === 'paused') db.users[idx].autoRenew = false;
  if (chargeFailed) db.users[idx].planId = 'trial';
  db.users[idx].subscriptionNote = reason;
  writeStoreFile(db);
  return sanitizeUser(db.users[idx]);
}

function getUserOrders(userId) {
  return readStoreFile().orders.filter((o) => o.userId === userId);
}

function deleteUserAccount(userId) {
  const db = readStoreFile();
  db.users = db.users.filter((u) => u.id !== userId);
  db.orders = db.orders.filter((o) => o.userId !== userId);
  writeStoreFile(db);
  return true;
}

function updateUserAvatar(userId, pictureUrl) {
  const db = readStoreFile();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx < 0) throw new Error('Usuario no encontrado');
  db.users[idx].picture = String(pictureUrl || '').trim();
  writeStoreFile(db);
  return sanitizeUser(db.users[idx]);
}

function incrementUserUsage(userId) {
  const db = readStoreFile();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx < 0) return null;
  const month = new Date().toISOString().slice(0, 7);
  const cur = db.users[idx].usage || { month, batches: 0 };
  db.users[idx].usage = cur.month === month
    ? { month, batches: Number(cur.batches || 0) + 1 }
    : { month, batches: 1 };
  writeStoreFile(db);
  return sanitizeUser(db.users[idx]);
}

module.exports = {
  registerUser,
  loginUser,
  upsertGoogleUser,
  upsertAppleUser,
  verifyToken,
  getUserById,
  findUserByPreapprovalId,
  evaluateUserSubscription,
  sanitizeUser,
  savePendingCheckout,
  findPendingCheckout,
  activatePlanForUser,
  updateSubscriptionStatusFromMp,
  getUserOrders,
  deleteUserAccount,
  updateUserAvatar,
  incrementUserUsage
};
