'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const SESSIONS_DIR = path.join(DATA_DIR, 'sessions');
const VAULT_FILE = path.join(DATA_DIR, 'trimix-vault.enc.json');
const KEY_FILE = path.join(DATA_DIR, '.vault.key');

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(SESSIONS_DIR, { recursive: true });
}

function resolveVaultKey() {
  ensureDirs();
  const envSecret = String(process.env.TRIMIX_VAULT_SECRET || '').trim();
  if (envSecret) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  if (fs.existsSync(KEY_FILE)) {
    const raw = fs.readFileSync(KEY_FILE, 'utf8').trim();
    if (/^[0-9a-f]{64}$/i.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, generated.toString('hex'), { mode: 0o600 });
  return generated;
}

function encryptJson(obj) {
  const key = resolveVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plain = JSON.stringify(obj);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64')
  };
}

function decryptJson(envelope) {
  if (!envelope || !envelope.iv || !envelope.tag || !envelope.data) return {};
  const key = resolveVaultKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(envelope.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(envelope.data, 'base64')),
    decipher.final()
  ]);
  return JSON.parse(dec.toString('utf8'));
}

function readVaultRaw() {
  ensureDirs();
  if (!fs.existsSync(VAULT_FILE)) return {};
  try {
    const envelope = JSON.parse(fs.readFileSync(VAULT_FILE, 'utf8'));
    return decryptJson(envelope);
  } catch {
    return {};
  }
}

function writeVaultRaw(vaultObj) {
  ensureDirs();
  const tmp = `${VAULT_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(encryptJson(vaultObj), null, 2), { mode: 0o600 });
  fs.renameSync(tmp, VAULT_FILE);
}

function maskUser(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.includes('@')) {
    const [u, dom] = s.split('@');
    return `${u.slice(0, 2)}***@${dom}`;
  }
  if (s.length <= 4) return `${s[0]}***`;
  return `${s.slice(0, 2)}***${s.slice(-2)}`;
}

function getSessionPath(brandId, platform) {
  ensureDirs();
  const safeBrand = String(brandId || 'default').replace(/[^a-z0-9_-]/gi, '_');
  const safePlat = String(platform || 'meta').replace(/[^a-z0-9_-]/gi, '_');
  return path.join(SESSIONS_DIR, `${safeBrand}-${safePlat}.json`);
}

function hasSessionCookies(brandId, platform) {
  const p = getSessionPath(brandId, platform);
  if (!fs.existsSync(p)) return false;
  try {
    const st = JSON.parse(fs.readFileSync(p, 'utf8'));
    return Array.isArray(st.cookies) && st.cookies.length > 0;
  } catch {
    return false;
  }
}

function clearSessionCookies(brandId, platform) {
  const targets = platform === 'all' ? ['meta', 'instagram', 'tiktok'] : [platform];
  for (const t of targets) {
    const p = getSessionPath(brandId, t);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}

function sanitizePassInput(nextVal, existingVal) {
  const s = typeof nextVal === 'string' ? nextVal : '';
  if (!s || s === '••••••••' || s === '__TRIMIX_KEEP__') {
    return existingVal || '';
  }
  return s;
}

/**
 * Guarda credenciales cifradas con AES-256-GCM para una marca sin perder campos no enviados.
 */
function saveBrandCredentials(brandId, patch = {}) {
  const vault = readVaultRaw();
  const cur = vault[brandId] || { facebook: {}, instagram: {}, tiktok: {} };

  if (patch.facebook && typeof patch.facebook === 'object') {
    const f = patch.facebook;
    cur.facebook = {
      ...cur.facebook,
      email: f.email !== undefined ? String(f.email).trim() : cur.facebook.email || '',
      password: sanitizePassInput(f.password, cur.facebook.password),
      businessId: f.businessId !== undefined ? String(f.businessId).trim() : cur.facebook.businessId || '',
      assetId: f.assetId !== undefined ? String(f.assetId).trim() : cur.facebook.assetId || '',
      pageName: f.pageName !== undefined ? String(f.pageName).trim() : cur.facebook.pageName || '',
      updatedAt: new Date().toISOString()
    };
  }

  if (patch.instagram && typeof patch.instagram === 'object') {
    const ig = patch.instagram;
    cur.instagram = {
      ...cur.instagram,
      username: ig.username !== undefined ? String(ig.username).trim() : cur.instagram.username || '',
      password: sanitizePassInput(ig.password, cur.instagram.password),
      viaMetaSuite: ig.viaMetaSuite !== undefined ? Boolean(ig.viaMetaSuite) : cur.instagram.viaMetaSuite !== false,
      updatedAt: new Date().toISOString()
    };
  }

  if (patch.tiktok && typeof patch.tiktok === 'object') {
    const tk = patch.tiktok;
    cur.tiktok = {
      ...cur.tiktok,
      username: tk.username !== undefined ? String(tk.username).trim() : cur.tiktok.username || '',
      password: sanitizePassInput(tk.password, cur.tiktok.password),
      updatedAt: new Date().toISOString()
    };
  }

  vault[brandId] = cur;
  writeVaultRaw(vault);
  return getBrandCredentialSummary(brandId);
}

/**
 * Guarda o actualiza tokens OAuth oficiales cifrados con AES-256-GCM.
 */
function saveBrandOAuth(brandId, platform, oauthData = {}) {
  const vault = readVaultRaw();
  const cur = vault[brandId] || { facebook: {}, instagram: {}, tiktok: {}, oauth: {} };
  cur.oauth = cur.oauth || {};
  const cleanPlat = String(platform || '').toLowerCase().trim();
  if (!['facebook', 'instagram', 'tiktok'].includes(cleanPlat)) {
    throw new Error('Plataforma OAuth inválida');
  }
  if (oauthData === null) {
    delete cur.oauth[cleanPlat];
  } else {
    cur.oauth[cleanPlat] = {
      ...(cur.oauth[cleanPlat] || {}),
      ...oauthData,
      updatedAt: new Date().toISOString()
    };
  }
  vault[brandId] = cur;
  writeVaultRaw(vault);
  return getBrandCredentialSummary(brandId, { includeOwnerHandles: true });
}

function clearBrandOAuth(brandId, platform = 'all') {
  const vault = readVaultRaw();
  const cur = vault[brandId] || { facebook: {}, instagram: {}, tiktok: {}, oauth: {} };
  cur.oauth = cur.oauth || {};
  if (platform === 'all') {
    cur.oauth = {};
  } else {
    delete cur.oauth[platform];
  }
  vault[brandId] = cur;
  writeVaultRaw(vault);
  return getBrandCredentialSummary(brandId, { includeOwnerHandles: true });
}

function selectMetaOAuthPage(brandId, pageId) {
  const vault = readVaultRaw();
  const cur = vault[brandId];
  const oFb = cur?.oauth?.facebook;
  if (!oFb || !Array.isArray(oFb.pages)) throw new Error('No hay páginas de Facebook conectadas.');
  const chosen = oFb.pages.find((p) => p.id === pageId);
  if (!chosen) throw new Error('Página de Facebook no encontrada en la sesión OAuth.');

  oFb.pageId = chosen.id;
  oFb.pageName = chosen.name;
  oFb.pageAccessToken = chosen.accessToken;
  oFb.updatedAt = new Date().toISOString();

  if (chosen.igAccountId) {
    cur.oauth.instagram = {
      ...(cur.oauth.instagram || {}),
      mode: 'facebook_graph',
      accessToken: chosen.accessToken,
      igUserId: chosen.igAccountId,
      username: chosen.igUsername || cur.oauth.instagram?.username || '',
      pageId: chosen.id,
      pageName: chosen.name,
      expiresAt: oFb.expiresAt || null,
      updatedAt: new Date().toISOString()
    };
  } else if (cur.oauth.instagram?.mode !== 'instagram_login') {
    delete cur.oauth.instagram;
  }
  writeVaultRaw(vault);
  return getBrandCredentialSummary(brandId, { includeOwnerHandles: true });
}

/**
 * Retorna únicamente un resumen seguro (jamás expone contraseñas en claro).
 * Para el dueño autenticado (`includeOwnerHandles: true`) recuerda sus usuarios/correos y marca si la clave está guardada.
 */
function evaluateMetaCompatibility(cur, brandId) {
  const fb = cur?.facebook || {};
  const ig = cur?.instagram || {};
  const oFb = cur?.oauth?.facebook || {};
  const oIg = cur?.oauth?.instagram || {};

  const fbOAuthOn = Boolean(oFb.pageId && oFb.pageAccessToken);
  const igOAuthOn = Boolean(oIg.accessToken && oIg.igUserId);
  const fbCredOn = Boolean((fb.email && fb.password) || hasSessionCookies(brandId, 'meta'));
  const igCredOn = Boolean((ig.username && ig.password) || hasSessionCookies(brandId, 'instagram'));

  const fbOk = fbOAuthOn || fbCredOn;
  const igOk = igOAuthOn || igCredOn;

  const requirements = [
    'Facebook: debes usar una Página de Facebook de negocio/marca (los perfiles personales sin Página no permiten publicación automática oficial).',
    'Instagram: tu cuenta debe ser Profesional (Empresa o Creador, cambio gratuito en la app de IG) y estar vinculada a tu Página de Facebook.',
    'Formato garantizado: cada envío crea y sube 3 Historias (9:16) + 1 Video Reel MP4 para el Feed.'
  ];

  const checks = [
    {
      key: 'facebook_page',
      ok: fbOAuthOn,
      level: fbOAuthOn ? 'ok' : (fbCredOn ? 'warn' : 'pending'),
      label: 'Página de Facebook',
      note: fbOAuthOn
        ? `Compatible: Página "${oFb.pageName || 'Conectada'}" lista para Historias + Video Reel MP4.`
        : (fbCredOn
          ? 'Conectado con respaldo de clave. Recomendado vincular Página oficial por OAuth.'
          : 'Pendiente: conecta tu Página de Facebook oficial en 1 clic.')
    },
    {
      key: 'instagram_pro',
      ok: igOAuthOn,
      level: igOAuthOn ? 'ok' : (fbOAuthOn ? 'warn' : (igCredOn ? 'warn' : 'pending')),
      label: 'Instagram Profesional (Empresa / Creador)',
      note: igOAuthOn
        ? `Compatible: ${oIg.username || 'Cuenta profesional'} vinculada para 3 Historias + 1 Video Reel MP4.`
        : (fbOAuthOn
          ? `La Página "${oFb.pageName || 'seleccionada'}" aún no tiene un Instagram Profesional vinculado (solo subirá a Facebook).`
          : (igCredOn
            ? 'Modo directo con clave: en cuentas personales Instagram Web solo sube Post/Reel, no Historias.'
            : 'Pendiente: requiere Instagram Profesional vinculado a tu Página de Facebook.'))
    }
  ];

  let overallStatus = 'pending';
  let headline = 'ℹ️ Conecta tu cuenta Meta para validar compatibilidad';
  let detail = 'Autoriza Facebook e Instagram arriba para comprobar si cumplen con los requisitos de Historias + Reel MP4.';

  if (fbOAuthOn && igOAuthOn) {
    overallStatus = 'ready';
    headline = '✅ Cuenta 100% compatible (Facebook + Instagram)';
    detail = `Listo para subir 3 Historias + 1 Video Reel MP4 en "${oFb.pageName}" y ${oIg.username || 'tu Instagram Profesional'}.`;
  } else if (fbOAuthOn && !igOAuthOn) {
    overallStatus = 'partial';
    headline = '⚠️ Compatible con Facebook · Falta Instagram Profesional';
    detail = `La Página "${oFb.pageName}" SÍ cumple para Historias + Reel en Facebook, pero no tiene cuenta Instagram Profesional vinculada. Vincula tu IG Empresa/Creador a esa Página para publicar en ambos.`;
  } else if (!fbOAuthOn && igOAuthOn) {
    overallStatus = 'partial';
    headline = '⚠️ Instagram compatible · Falta Página de Facebook';
    detail = 'Tu Instagram Profesional está listo para Historias + Reel MP4. Conecta una Página de Facebook si deseas publicar en ambas redes.';
  } else if (fbCredOn || igCredOn) {
    overallStatus = 'partial';
    headline = '⚠️ Conectado en modo respaldo (requiere cuenta Empresa/OAuth para total estabilidad)';
    detail = 'Para subir 3 Historias + 1 Video Reel MP4 sin bloqueos en Facebook e Instagram, conecta tu Página + Instagram Profesional vía OAuth oficial.';
  }

  return { overallStatus, headline, detail, checks, requirements };
}

function getBrandCredentialSummary(brandId, opts = {}) {
  const revealHandles = Boolean(opts?.includeOwnerHandles);
  const vault = readVaultRaw();
  const cur = vault[brandId] || { facebook: {}, instagram: {}, tiktok: {}, oauth: {} };
  const fb = cur.facebook || {};
  const ig = cur.instagram || {};
  const tk = cur.tiktok || {};
  const oauth = cur.oauth || {};
  const oFb = oauth.facebook || {};
  const oIg = oauth.instagram || {};
  const oTk = oauth.tiktok || {};

  const fbHasPass = Boolean(fb.password);
  const igHasOwnPass = Boolean(ig.password);
  const tkHasPass = Boolean(tk.password);

  const fbOAuthOn = Boolean(oFb.pageAccessToken || oFb.userAccessToken || oFb.accessToken);
  const igOAuthOn = Boolean(oIg.accessToken && oIg.igUserId);
  const tkOAuthOn = Boolean(oTk.accessToken);

  return {
    facebook: {
      configured: Boolean(fbOAuthOn || (fb.email && fb.password)),
      oauthConnected: fbOAuthOn,
      oauthUserName: oFb.userName || '',
      oauthPageId: oFb.pageId || '',
      oauthPageName: oFb.pageName || '',
      oauthPages: Array.isArray(oFb.pages)
        ? oFb.pages.map((p) => ({ id: p.id, name: p.name, hasInstagram: Boolean(p.igAccountId), igUsername: p.igUsername || '' }))
        : [],
      hasPassword: fbHasPass,
      maskedUser: maskUser(oFb.pageName || oFb.userName || fb.email),
      ...(revealHandles ? { email: fb.email || '' } : {}),
      businessId: fb.businessId || '',
      assetId: fb.assetId || '',
      pageName: oFb.pageName || fb.pageName || '',
      hasSession: fbOAuthOn || hasSessionCookies(brandId, 'meta'),
      updatedAt: oFb.updatedAt || fb.updatedAt || null
    },
    instagram: {
      configured: Boolean(igOAuthOn || (ig.username && ig.password) || (ig.viaMetaSuite !== false && fb.email && fb.password) || hasSessionCookies(brandId, 'instagram')),
      oauthConnected: igOAuthOn,
      oauthMode: oIg.mode || null,
      oauthUsername: oIg.username || '',
      hasOwnPassword: Boolean(ig.username && ig.password),
      hasPassword: igHasOwnPass,
      maskedUser: maskUser(oIg.username || ig.username),
      ...(revealHandles ? { username: oIg.username || ig.username || '' } : {}),
      viaMetaSuite: ig.viaMetaSuite !== false,
      hasSession: igOAuthOn || hasSessionCookies(brandId, ig.viaMetaSuite !== false ? 'meta' : 'instagram') || hasSessionCookies(brandId, 'instagram'),
      updatedAt: oIg.updatedAt || ig.updatedAt || null
    },
    tiktok: {
      configured: Boolean(tkOAuthOn || (tk.username && tk.password) || hasSessionCookies(brandId, 'tiktok')),
      oauthConnected: tkOAuthOn,
      oauthUsername: oTk.username || oTk.displayName || '',
      hasPassword: tkHasPass,
      maskedUser: maskUser(oTk.username || oTk.displayName || tk.username),
      ...(revealHandles ? { username: oTk.username || oTk.displayName || tk.username || '' } : {}),
      hasSession: tkOAuthOn || hasSessionCookies(brandId, 'tiktok'),
      updatedAt: oTk.updatedAt || tk.updatedAt || null
    },
    compatibility: evaluateMetaCompatibility(cur, brandId)
  };
}

function getDecryptedBrandCredentials(brandId) {
  const vault = readVaultRaw();
  return vault[brandId] || { facebook: {}, instagram: {}, tiktok: {}, oauth: {} };
}

function redactSecrets(text, brandId = null) {
  let out = String(text || '');
  if (!brandId) return out;
  const creds = getDecryptedBrandCredentials(brandId);
  const secrets = [
    creds?.facebook?.password,
    creds?.instagram?.password,
    creds?.tiktok?.password,
    creds?.oauth?.facebook?.accessToken,
    creds?.oauth?.facebook?.userAccessToken,
    creds?.oauth?.facebook?.pageAccessToken,
    creds?.oauth?.instagram?.accessToken,
    creds?.oauth?.tiktok?.accessToken,
    creds?.oauth?.tiktok?.refreshToken
  ].filter((s) => s && s.length >= 4);
  for (const s of secrets) {
    out = out.split(s).join('***');
  }
  return out;
}

module.exports = {
  DATA_DIR,
  SESSIONS_DIR,
  getSessionPath,
  hasSessionCookies,
  clearSessionCookies,
  saveBrandCredentials,
  saveBrandOAuth,
  clearBrandOAuth,
  selectMetaOAuthPage,
  getBrandCredentialSummary,
  getDecryptedBrandCredentials,
  redactSecrets
};
