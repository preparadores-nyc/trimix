'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = process.env.TRIMIX_DATA_DIR
  ? path.resolve(process.env.TRIMIX_DATA_DIR)
  : path.join(__dirname, '..', '..', 'data');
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

function normalizeMetaKey(val) {
  return String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function metaPageQualityScore(p = {}) {
  let score = 0;
  const tasks = Array.isArray(p.tasks) ? p.tasks : [];
  const canCreate = p.canCreateContent !== undefined
    ? Boolean(p.canCreateContent)
    : (Boolean(p.accessToken) && (!tasks.length || tasks.includes('CREATE_CONTENT') || tasks.includes('MANAGE')));
  if (canCreate) score += 100;
  if (p.igAccountId) score += 60;
  if (p.igUsername) score += 20;
  if (p.accessToken) score += 30;
  if (p.portfolioName) score += 15;
  if (p.portfolioId) score += 5;
  score += Math.min(10, tasks.length);
  return score;
}

function dedupeMetaPages(rawPages = []) {
  if (!Array.isArray(rawPages)) return [];
  const byId = new Map();
  for (const raw of rawPages) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || '').trim();
    if (!id) continue;
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, { ...raw, id });
    } else {
      const mergedTasks = Array.from(new Set([
        ...(Array.isArray(prev.tasks) ? prev.tasks : []),
        ...(Array.isArray(raw.tasks) ? raw.tasks : [])
      ]));
      byId.set(id, {
        ...prev,
        ...raw,
        id,
        name: String(raw.name || prev.name || 'Página sin nombre'),
        portfolioId: String(raw.portfolioId || prev.portfolioId || ''),
        portfolioName: String(raw.portfolioName || prev.portfolioName || ''),
        accessToken: String(raw.accessToken || prev.accessToken || ''),
        igAccountId: String(raw.igAccountId || prev.igAccountId || ''),
        igUsername: String(raw.igUsername || prev.igUsername || ''),
        tasks: mergedTasks,
        canCreateContent: Boolean(prev.canCreateContent || raw.canCreateContent || raw.accessToken || prev.accessToken)
      });
    }
  }

  // Segundo pase: si Meta devuelve varias páginas duplicadas con el mismo nombre exacto o misma raíz + sufijo genérico
  // (p. ej. "Zarate" y "Zarate App" / "Zarate Boletas" / borrador sin Instagram), conservar la mejor
  // y solo mantener varias si representan cuentas Instagram distintas.
  const genericSuffixes = new Set(['app', 'chile', 'cl', 'oficial', 'official', 'boletas', 'sii', 'spa', 'ltda', 'sa', '2', '3', 'nuevo', 'copia', 'test']);
  const rootKeyOf = (rawName) => {
    const norm = normalizeMetaKey(rawName);
    const toks = norm.split(/\s+/).filter(Boolean);
    if (!toks.length) return '';
    if (toks.length === 1) return toks[0].length >= 4 ? toks[0] : norm;
    const core = toks.filter((t) => !genericSuffixes.has(t));
    if (core.length === 1 && core[0].length >= 4) return core[0];
    return norm;
  };
  const list = Array.from(byId.values());
  const byName = new Map();
  for (const p of list) {
    const nameKey = rootKeyOf(p.name);
    if (!nameKey) continue;
    if (!byName.has(nameKey)) byName.set(nameKey, []);
    byName.get(nameKey).push(p);
  }

  const dropIds = new Set();
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => metaPageQualityScore(b) - metaPageQualityScore(a));
    const kept = [];
    for (const candidate of sorted) {
      const candIg = normalizeMetaKey(candidate.igAccountId || candidate.igUsername);
      const candPort = normalizeMetaKey(candidate.portfolioName);
      const conflict = kept.find((k) => {
        const kIg = normalizeMetaKey(k.igAccountId || k.igUsername);
        const kPort = normalizeMetaKey(k.portfolioName);
        // Si ambos tienen IG distintos y reales, son marcas distintas
        if (candIg && kIg && candIg !== kIg) return false;
        // Si ambos tienen portafolios comerciales distintos y no vacíos, respetar la separación
        if (candPort && kPort && candPort !== kPort) return false;
        return true;
      });
      if (conflict) {
        // Enriquecer el ganador si faltaba algún dato del duplicado
        if (!conflict.portfolioName && candidate.portfolioName) {
          conflict.portfolioName = candidate.portfolioName;
          conflict.portfolioId = candidate.portfolioId || conflict.portfolioId || '';
        }
        if (!conflict.igAccountId && candidate.igAccountId) {
          conflict.igAccountId = candidate.igAccountId;
          conflict.igUsername = candidate.igUsername || conflict.igUsername || '';
        }
        dropIds.add(candidate.id);
      } else {
        kept.push(candidate);
      }
    }
  }

  return list.filter((p) => !dropIds.has(p.id));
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
    const nextData = {
      ...(cur.oauth[cleanPlat] || {}),
      ...oauthData,
      updatedAt: new Date().toISOString()
    };
    if (cleanPlat === 'facebook' && Array.isArray(nextData.pages)) {
      nextData.pages = dedupeMetaPages(nextData.pages);
    }
    cur.oauth[cleanPlat] = nextData;
  }
  vault[brandId] = cur;
  writeVaultRaw(vault);
  return getBrandCredentialSummary(brandId, { includeOwnerHandles: true });
}

function mergeBrandVaultEntry(targetBrandId, sourceBrandId) {
  if (!targetBrandId || !sourceBrandId || targetBrandId === sourceBrandId) return;
  const vault = readVaultRaw();
  const src = vault[sourceBrandId];
  if (!src) return;
  const dst = vault[targetBrandId] || { facebook: {}, instagram: {}, tiktok: {}, oauth: {} };
  dst.oauth = dst.oauth || {};
  const srcOAuth = src.oauth || {};
  if (!dst.oauth.facebook?.pageAccessToken && srcOAuth.facebook?.pageAccessToken) {
    dst.oauth.facebook = {
      ...srcOAuth.facebook,
      pages: dedupeMetaPages([
        ...(Array.isArray(dst.oauth.facebook?.pages) ? dst.oauth.facebook.pages : []),
        ...(Array.isArray(srcOAuth.facebook?.pages) ? srcOAuth.facebook.pages : [])
      ])
    };
  } else if (dst.oauth.facebook && Array.isArray(srcOAuth.facebook?.pages) && srcOAuth.facebook.pages.length) {
    dst.oauth.facebook.pages = dedupeMetaPages([
      ...(Array.isArray(dst.oauth.facebook.pages) ? dst.oauth.facebook.pages : []),
      ...srcOAuth.facebook.pages
    ]);
    if (!dst.oauth.facebook.portfolioName && srcOAuth.facebook.portfolioName) {
      dst.oauth.facebook.portfolioName = srcOAuth.facebook.portfolioName;
      dst.oauth.facebook.portfolioId = srcOAuth.facebook.portfolioId || '';
    }
  }
  if (!dst.oauth.instagram?.accessToken && srcOAuth.instagram?.accessToken) {
    dst.oauth.instagram = { ...srcOAuth.instagram };
  }
  vault[targetBrandId] = dst;
  delete vault[sourceBrandId];
  writeVaultRaw(vault);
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

function classifyMetaPage(p = {}) {
  const tasks = Array.isArray(p.tasks) ? p.tasks : [];
  const hasPerm = p.canCreateContent !== undefined
    ? Boolean(p.canCreateContent)
    : (Boolean(p.accessToken) && (!tasks.length || tasks.includes('CREATE_CONTENT') || tasks.includes('MANAGE')));
  const hasInstagram = Boolean(p.igAccountId);
  const igUsername = p.igUsername ? `@${String(p.igUsername).replace(/^@/, '')}` : '';
  let statusCode = 'no_permission';
  let statusReason = 'No sirve: tu usuario no tiene permisos para publicar en esta Página.';
  if (hasPerm && hasInstagram) {
    statusCode = 'ready_both';
    statusReason = `Sirve completo (Facebook + Instagram ${igUsername})`;
  } else if (hasPerm) {
    statusCode = 'fb_only';
    statusReason = 'Sirve solo para Facebook (esta Página no tiene Instagram Profesional vinculado)';
  }
  return {
    id: String(p.id || ''),
    name: String(p.name || 'Página sin nombre'),
    portfolioId: String(p.portfolioId || ''),
    portfolioName: String(p.portfolioName || ''),
    hasInstagram,
    igUsername,
    canCreateContent: hasPerm,
    eligible: hasPerm,
    statusCode,
    statusReason
  };
}

function selectMetaOAuthPage(brandId, pageId) {
  const vault = readVaultRaw();
  const cur = vault[brandId];
  const oFb = cur?.oauth?.facebook;
  if (!oFb || !Array.isArray(oFb.pages)) throw new Error('No hay páginas de Facebook conectadas.');
  const chosen = oFb.pages.find((p) => String(p.id) === String(pageId));
  if (!chosen) throw new Error('Página de Facebook no encontrada en la sesión OAuth.');

  const info = classifyMetaPage(chosen);
  oFb.pageId = chosen.id;
  oFb.pageName = chosen.name;
  oFb.portfolioId = chosen.portfolioId || '';
  oFb.portfolioName = chosen.portfolioName || '';
  oFb.pageAccessToken = info.canCreateContent ? (chosen.accessToken || '') : '';
  oFb.updatedAt = new Date().toISOString();

  if (info.canCreateContent && chosen.igAccountId) {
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
 * Vincula un espacio de página específico (`targetBrandId`) a UNA Página de Facebook concreta
 * manteniendo el catálogo completo de páginas/portafolios detectados en la sesión Meta,
 * sin sobrescribir ni tocar nunca el vault del espacio origen.
 */
function bindBrandToMetaPage(targetBrandId, { sourceOAuthFb, chosenPage, allPages }) {
  if (!targetBrandId || !sourceOAuthFb || !chosenPage) {
    throw new Error('Datos insuficientes para vincular la página de Facebook.');
  }
  const info = classifyMetaPage(chosenPage);
  const fullPages = dedupeMetaPages(Array.isArray(allPages) && allPages.length ? [...allPages, chosenPage] : [chosenPage]);

  saveBrandOAuth(targetBrandId, 'facebook', {
    userId: sourceOAuthFb.userId || '',
    userName: sourceOAuthFb.userName || '',
    userAccessToken: sourceOAuthFb.userAccessToken || '',
    pageId: String(chosenPage.id),
    pageName: String(chosenPage.name || 'Página'),
    portfolioId: String(chosenPage.portfolioId || ''),
    portfolioName: String(chosenPage.portfolioName || ''),
    pageAccessToken: info.canCreateContent ? (chosenPage.accessToken || '') : '',
    pages: fullPages,
    expiresAt: sourceOAuthFb.expiresAt || null
  });

  if (info.canCreateContent && chosenPage.igAccountId) {
    saveBrandOAuth(targetBrandId, 'instagram', {
      mode: 'facebook_graph',
      accessToken: chosenPage.accessToken || sourceOAuthFb.userAccessToken || '',
      igUserId: String(chosenPage.igAccountId),
      username: chosenPage.igUsername || '',
      pageId: String(chosenPage.id),
      pageName: String(chosenPage.name || 'Página'),
      expiresAt: sourceOAuthFb.expiresAt || null
    });
  } else {
    saveBrandOAuth(targetBrandId, 'instagram', null);
  }

  return getBrandCredentialSummary(targetBrandId, { includeOwnerHandles: true });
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

  const classifiedPages = dedupeMetaPages(oFb.pages).map(classifyMetaPage);
  const selectedPage = classifiedPages.find((p) => p.id === oFb.pageId) || null;
  const fbUserConnected = Boolean(oFb.userAccessToken || oFb.pageAccessToken || oFb.accessToken);
  const fbNoPages = Boolean(oFb.userAccessToken) && classifiedPages.length === 0;
  const selectedNoPerm = Boolean(selectedPage && !selectedPage.canCreateContent);

  const fbOAuthOn = Boolean(oFb.pageId && oFb.pageAccessToken && (!selectedPage || selectedPage.canCreateContent));
  const igOAuthOn = Boolean(oIg.accessToken && oIg.igUserId);
  const fbCredOn = Boolean((fb.email && fb.password) || hasSessionCookies(brandId, 'meta'));
  const igCredOn = Boolean((ig.username && ig.password) || hasSessionCookies(brandId, 'instagram'));

  const requirements = [
    'Conexión exclusiva vía Meta OAuth oficial (sin ingresar contraseñas de tus redes en Trimix).',
    'Facebook: necesitas al menos 1 Página de negocio/marca donde tengas permiso de publicación (los perfiles personales sin Página no sirven).',
    'Instagram: tu cuenta debe ser Profesional (Empresa o Creador) y estar vinculada a la Página de Facebook seleccionada.',
    'Formato garantizado: cada envío crea y sube 3 Historias (9:16) + 1 Video Reel MP4 para el Feed.'
  ];

  const checks = [
    {
      key: 'facebook_page',
      ok: fbOAuthOn,
      level: fbOAuthOn ? 'ok' : (fbNoPages || selectedNoPerm ? 'error' : (fbCredOn ? 'warn' : 'pending')),
      label: 'Página de Facebook',
      note: fbNoPages
        ? `No sirve: la cuenta "${oFb.userName || 'Meta'}" no administra ninguna Página de Facebook. Crea una Página primero.`
        : selectedNoPerm
          ? `No sirve: "${selectedPage.name}" no te da permisos de publicación (CREATE_CONTENT/MANAGE).`
          : fbOAuthOn
            ? `Sirve: Página "${oFb.pageName || 'Conectada'}" lista para Historias + Video Reel MP4.`
            : 'Pendiente: conecta tu cuenta de Facebook vía OAuth oficial para detectar tus Páginas.'
    },
    {
      key: 'instagram_pro',
      ok: igOAuthOn,
      level: igOAuthOn ? 'ok' : (fbOAuthOn || fbNoPages ? 'warn' : (igCredOn ? 'warn' : 'pending')),
      label: 'Instagram Profesional (Empresa / Creador)',
      note: igOAuthOn
        ? `Sirve: ${oIg.username || 'Cuenta profesional'} vinculada para 3 Historias + 1 Video Reel MP4.`
        : fbOAuthOn
          ? `La Página "${oFb.pageName || 'seleccionada'}" no tiene un Instagram Profesional vinculado (sirve solo para Facebook).`
          : 'Pendiente: requiere Instagram Profesional vinculado a tu Página de Facebook.'
    }
  ];

  let overallStatus = 'pending';
  let headline = 'ℹ️ Conecta tu cuenta Meta por OAuth para revisar tus Páginas';
  let detail = 'Autoriza Facebook o Instagram arriba: detectaremos automáticamente tus Páginas y te diremos cuáles sirven o no sirven.';

  if (fbNoPages) {
    overallStatus = 'incompatible';
    headline = '❌ Tu cuenta de Facebook NO tiene Páginas administradas';
    detail = `Conectaste "${oFb.userName || 'tu cuenta personal'}", pero no administra ninguna Página de Facebook. Un perfil personal sin Página NO sirve para publicar en piloto automático. Crea una Página en Facebook y vuelve a conectar.`;
  } else if (selectedNoPerm) {
    overallStatus = 'incompatible';
    headline = `❌ La Página "${selectedPage.name}" NO sirve (sin permisos)`;
    detail = 'Tu usuario no tiene permisos para crear publicaciones en esa Página. Elige otra Página de la lista arriba o pide acceso de Administrador.';
  } else if (fbOAuthOn && igOAuthOn) {
    overallStatus = 'ready';
    headline = '✅ Página 100% compatible (Facebook + Instagram)';
    detail = `Sirve para publicar 3 Historias + 1 Video Reel MP4 en "${oFb.pageName}" y ${oIg.username || 'tu Instagram Profesional'}.`;
  } else if (fbOAuthOn && !igOAuthOn) {
    overallStatus = 'partial';
    headline = '⚠️ Página compatible solo con Facebook · Falta Instagram Profesional';
    detail = `La Página "${oFb.pageName}" SÍ sirve para Historias + Reel en Facebook, pero no tiene cuenta Instagram Profesional vinculada. Vincula tu IG Empresa/Creador a esa Página (o elige otra Página con IG) para publicar en ambos.`;
  } else if (!fbOAuthOn && igOAuthOn) {
    overallStatus = 'partial';
    headline = '⚠️ Instagram compatible · Falta Página de Facebook';
    detail = 'Tu Instagram Profesional está listo para Historias + Reel MP4. Conecta una Página de Facebook si deseas publicar en ambas redes.';
  } else if (fbUserConnected) {
    overallStatus = 'pending';
    headline = 'ℹ️ Selecciona una Página de Facebook compatible';
    detail = 'Revisa la lista de Páginas arriba y elige una marcada como compatible.';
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

  const classifiedPages = dedupeMetaPages(oFb.pages).map(classifyMetaPage);
  const fbUserConnected = Boolean(oFb.userAccessToken || oFb.pageAccessToken || oFb.accessToken);
  const fbOAuthOn = Boolean(oFb.pageAccessToken || (fbUserConnected && classifiedPages.length > 0 && oFb.pageId));
  const igOAuthOn = Boolean(oIg.accessToken && oIg.igUserId);
  const tkOAuthOn = Boolean(oTk.accessToken);

  return {
    facebook: {
      configured: Boolean(fbOAuthOn || fbUserConnected || (fb.email && fb.password)),
      oauthConnected: fbOAuthOn,
      oauthUserConnected: fbUserConnected,
      oauthUserName: oFb.userName || '',
      oauthPageId: oFb.pageId || '',
      oauthPageName: oFb.pageName || '',
      oauthPortfolioName: oFb.portfolioName || '',
      oauthPages: classifiedPages,
      oauthDiagnostics: oFb.diagnostics || null,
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
  dedupeMetaPages,
  mergeBrandVaultEntry,
  clearBrandOAuth,
  selectMetaOAuthPage,
  bindBrandToMetaPage,
  getBrandCredentialSummary,
  getDecryptedBrandCredentials,
  redactSecrets
};
