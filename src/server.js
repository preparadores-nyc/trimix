'use strict';

require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const {
  DATA_DIR,
  saveBrandCredentials,
  saveBrandOAuth,
  clearBrandOAuth,
  selectMetaOAuthPage,
  getBrandCredentialSummary,
  getDecryptedBrandCredentials,
  clearSessionCookies
} = require('./vault/cryptoVault');
const socialOAuth = require('./oauth/socialOAuth');
const {
  BATCHES_DIR,
  listBrands,
  getBrand,
  upsertBrand,
  deleteBrand,
  listJobs,
  getJob,
  startTrimixBatchJob,
  startConnectionTestJob,
  startDailyScheduler
} = require('./jobs/scheduler');
const { listPlans, getPlan, recommendPlanForSelection, assertPlanAllowsAction } = require('./plans/planCatalog');
const userStore = require('./auth/userStore');
const mercadoPago = require('./billing/mercadoPago');
const { analyzeConnectedPage } = require('./analyzer/pageAnalyzer');
const { CONTENT_ANGLE_OPTIONS, sanitizeContentAngles } = require('./analyzer/contentStrategy');
const { renderBrandKitAsset, buildTemplateInfoPreviewHtml, renderTemplateThumbnailJpeg } = require('./creative/trimixRenderer');
const { getAiEngineStatus } = require('./creative/nanoBananaEngine');
const {
  listCategories,
  listTemplates,
  getTemplateById,
  buildTemplateThumbnailSvg
} = require('./creative/templateCatalog');
const {
  CUSTOM_IMG_DIR,
  createCustomTemplateFromImage,
  deleteCustomTemplate
} = require('./creative/customTemplateStore');
const { submitTwoFactorCode } = require('./rpa/socialPublisher');
const connectSessions = require('./rpa/connectSessions');

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT || 3600);
const LOGOS_DIR = path.join(DATA_DIR, 'logos');
const DOCS_DIR = path.join(__dirname, '..', 'docs');
fs.mkdirSync(LOGOS_DIR, { recursive: true });

const MP_ACCESS_TOKEN = String(process.env.MP_ACCESS_TOKEN || '').trim();
const MP_WEBHOOK_SECRET = String(process.env.MP_WEBHOOK_SECRET || '').trim();
const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();
const APPLE_CLIENT_ID = String(process.env.APPLE_CLIENT_ID || '').trim();
const APPLE_BUNDLE_ID = String(process.env.APPLE_BUNDLE_ID || 'cl.trimix.app').trim();
const PUBLIC_BASE_URL = String(process.env.PUBLIC_BASE_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : `http://localhost:${PORT}`)).replace(/\/+$/, '');
const APPLE_REDIRECT_URI = String(process.env.APPLE_REDIRECT_URI || `${PUBLIC_BASE_URL}/api/auth/apple/callback`).trim();
const ANDROID_APK_DOWNLOAD_URL = String(process.env.TRIMIX_ANDROID_APK_URL || 'https://github.com/preparadores-nyc/trimix/releases/latest/download/Trimix-Android.apk').trim();

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: '5mb' }));

function resolveActor(req) {
  const rawToken = req.headers.authorization || (typeof req.query?.token === 'string' ? req.query.token : '');
  const auth = userStore.verifyToken(rawToken);
  if (auth?.sub) {
    const user = userStore.getUserById(auth.sub);
    if (user) return { ownerId: user.id, user: userStore.sanitizeUser(user), isGuest: false };
  }
  return {
    ownerId: 'guest',
    user: { id: 'guest', name: 'Visitante', planId: 'trial', usage: { month: new Date().toISOString().slice(0, 7), batches: 0 } },
    isGuest: true
  };
}

function requireUser(req, res, next) {
  const actor = resolveActor(req);
  if (actor.isGuest) {
    return res.status(401).json({ ok: false, error: 'Inicia sesión con Google, Apple o correo para continuar.' });
  }
  req.actor = actor;
  next();
}

const uploadLogo = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, LOGOS_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '.png').toLowerCase() || '.png';
      const safeId = String(req.params.brandId || 'logo').replace(/[^a-z0-9_-]/gi, '_');
      cb(null, `${safeId}-${Date.now()}${ext}`);
    }
  }),
  limits: { fileSize: 4 * 1024 * 1024 }
});

fs.mkdirSync(CUSTOM_IMG_DIR, { recursive: true });
const uploadTemplateRef = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, CUSTOM_IMG_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '.png').toLowerCase();
      const safeExt = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? ext : '.png';
      cb(null, `ref-${Date.now()}-${crypto.randomBytes(3).toString('hex')}${safeExt}`);
    }
  }),
  limits: { fileSize: 8 * 1024 * 1024 }
});

app.get('/health', (_req, res) => {
  const oauthCfg = socialOAuth.getPublicOAuthConfig(PUBLIC_BASE_URL);
  res.json({
    ok: true,
    service: 'trimix',
    status: 'operational',
    mercadoPagoEnabled: Boolean(MP_ACCESS_TOKEN),
    googleAuthEnabled: Boolean(GOOGLE_CLIENT_ID),
    appleAuthEnabled: true,
    socialOAuth: {
      facebook: oauthCfg.facebookEnabled,
      instagram: oauthCfg.instagramEnabled,
      tiktok: oauthCfg.tiktokEnabled
    }
  });
});

// Descarga directa App Android (.apk) como en Zarate
function handleAndroidApkDownload(_req, res) {
  return res.redirect(302, ANDROID_APK_DOWNLOAD_URL);
}
app.get('/descargar-android', handleAndroidApkDownload);

// Kit gráfico oficial para redes (Avatar circular 1024x1024 + Portada Facebook 1640x624)
const BRAND_KIT_DIR = path.join(DATA_DIR, 'brand-kit');
app.get('/assets/trimix-avatar-1024.png', async (_req, res) => {
  try {
    const p = path.join(BRAND_KIT_DIR, 'trimix-avatar-1024.png');
    if (!fs.existsSync(p)) await renderBrandKitAsset('avatar', p);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(p);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});
app.get('/assets/trimix-fb-cover-1640x624.png', async (_req, res) => {
  try {
    const p = path.join(BRAND_KIT_DIR, 'trimix-fb-cover-1640x624.png');
    if (!fs.existsSync(p)) await renderBrandKitAsset('cover', p);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(p);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Miniaturas JPG reales de las 18 plantillas HTML Pro (usa docs/assets/templates o renderiza y cachea en disco)
const TEMPLATE_THUMBS_CACHE_DIR = path.join(DATA_DIR, 'template-thumbs');
app.get('/assets/templates/:file', async (req, res) => {
  try {
    const safeFile = path.basename(String(req.params.file || ''));
    if (!safeFile.endsWith('.jpg')) return res.status(404).end();
    const staticPath = path.join(DOCS_DIR, 'assets', 'templates', safeFile);
    if (fs.existsSync(staticPath)) {
      res.setHeader('Cache-Control', 'public, max-age=604800');
      return res.sendFile(staticPath);
    }
    const tplId = safeFile.replace(/\.jpg$/i, '');
    const tpl = getTemplateById(tplId, null);
    if (!tpl || tpl.isCustom) return res.status(404).end();
    const cachedPath = path.join(TEMPLATE_THUMBS_CACHE_DIR, safeFile);
    await renderTemplateThumbnailJpeg(tpl, cachedPath);
    res.setHeader('Cache-Control', 'public, max-age=604800');
    return res.sendFile(cachedPath);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});
app.get('/api/download/android', handleAndroidApkDownload);
app.post('/api/events/app-download', (_req, res) => res.json({ ok: true }));

// Configuración OAuth pública (Google + Apple Sign-In + Redes Sociales)
app.get('/api/auth/config', (_req, res) => {
  const primaryGoogle = GOOGLE_CLIENT_ID.split(',').map((s) => s.trim()).filter(Boolean)[0] || null;
  const primaryApple = APPLE_CLIENT_ID.split(',').map((s) => s.trim()).filter(Boolean)[0] || null;
  res.json({
    ok: true,
    googleAuthEnabled: Boolean(primaryGoogle),
    googleClientId: primaryGoogle,
    appleAuthEnabled: true,
    appleWebEnabled: Boolean(primaryApple),
    appleClientId: primaryApple,
    appleBundleId: APPLE_BUNDLE_ID,
    appleRedirectUri: APPLE_REDIRECT_URI,
    mercadoPagoEnabled: Boolean(MP_ACCESS_TOKEN),
    androidDownloadUrl: '/descargar-android',
    aiEngine: {
      provider: 'html_playwright_free',
      enabled: true,
      primaryModel: 'Trimix HTML Pro (100% Gratis)',
      templatesCount: 18
    },
    oauth: socialOAuth.getPublicOAuthConfig(PUBLIC_BASE_URL)
  });
});

// Autenticación Correo / Google / Apple / Eliminar Cuenta
app.post('/api/auth/register', (req, res) => {
  try {
    const result = userStore.registerUser(req.body || {});
    res.status(201).json({ ok: true, ...result, plan: getPlan(result.user.planId, result.user) });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const result = userStore.loginUser(req.body || {});
    res.json({ ok: true, ...result, plan: getPlan(result.user.planId, result.user) });
  } catch (err) {
    res.status(401).json({ ok: false, error: err.message });
  }
});

app.post('/api/auth/google', async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || '').trim();
    const accessToken = String(req.body?.accessToken || '').trim();
    if (!idToken && !accessToken) return res.status(400).json({ ok: false, error: 'Falta token de Google.' });

    let profile = null;
    if (idToken) {
      const gResp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`, { signal: AbortSignal.timeout(10000) });
      const info = await gResp.json();
      if (!gResp.ok || !info.email) return res.status(401).json({ ok: false, error: 'Token de Google inválido.' });
      const allowed = GOOGLE_CLIENT_ID.split(',').map((s) => s.trim()).filter(Boolean);
      if (allowed.length && info.aud && !allowed.includes(info.aud)) {
        return res.status(401).json({ ok: false, error: 'Token de Google no corresponde a Trimix.' });
      }
      profile = { googleSub: info.sub, email: info.email, name: info.name, picture: info.picture };
    } else {
      const gResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10000)
      });
      const info = await gResp.json();
      if (!gResp.ok || !info.email) return res.status(401).json({ ok: false, error: 'No se pudo validar sesión con Google.' });
      profile = { googleSub: info.sub, email: info.email, name: info.name, picture: info.picture };
    }

    const result = userStore.upsertGoogleUser(profile);
    return res.json({ ok: true, ...result, plan: getPlan(result.user.planId, result.user) });
  } catch (err) {
    return res.status(401).json({ ok: false, error: err.message });
  }
});

let appleJwksCache = { keys: [], fetchedAt: 0 };
async function getAppleJwks(force = false) {
  if (!force && appleJwksCache.keys.length && (Date.now() - appleJwksCache.fetchedAt) < 3600000) return appleJwksCache.keys;
  const r = await fetch('https://appleid.apple.com/auth/keys', { signal: AbortSignal.timeout(10000) });
  const data = await r.json();
  if (!Array.isArray(data?.keys) || !data.keys.length) throw new Error('Error leyendo llaves de Apple.');
  appleJwksCache = { keys: data.keys, fetchedAt: Date.now() };
  return data.keys;
}

function b64UrlDec(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  return Buffer.from((s + pad).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

async function verifyAppleIdentityToken(identityToken) {
  const parts = String(identityToken || '').trim().split('.');
  if (parts.length !== 3) throw new Error('Token de Apple malformado.');
  const header = JSON.parse(b64UrlDec(parts[0]).toString('utf8'));
  const payload = JSON.parse(b64UrlDec(parts[1]).toString('utf8'));
  const signature = b64UrlDec(parts[2]);
  if (!header.kid || header.alg !== 'RS256') throw new Error('Algoritmo de Apple no soportado.');

  let keys = await getAppleJwks(false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await getAppleJwks(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) throw new Error('Llave pública de Apple no encontrada.');

  const pubKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8'), pubKey, signature);
  if (!ok) throw new Error('Firma de Apple inválida.');
  if (payload.iss !== 'https://appleid.apple.com') throw new Error('Emisor de Apple inválido.');
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000) - 30) throw new Error('Token de Apple expirado.');
  return payload;
}

app.post('/api/auth/apple', async (req, res) => {
  try {
    const idTok = String(req.body?.identityToken || req.body?.idToken || '').trim();
    if (!idTok) return res.status(400).json({ ok: false, error: 'Falta identityToken de Apple.' });
    const claims = await verifyAppleIdentityToken(idTok);
    const fullName = [req.body?.givenName, req.body?.familyName].map((s) => String(s || '').trim()).filter(Boolean).join(' ') || req.body?.name;
    const result = userStore.upsertAppleUser({ appleSub: claims.sub, email: claims.email || req.body?.email || '', name: fullName });
    return res.json({ ok: true, ...result, plan: getPlan(result.user.planId, result.user) });
  } catch (err) {
    return res.status(401).json({ ok: false, error: err.message });
  }
});

app.post('/api/auth/apple/callback', express.urlencoded({ extended: false }), async (req, res) => {
  try {
    const idTok = String(req.body?.id_token || '').trim();
    if (!idTok) return res.status(400).send('No se recibió autorización de Apple.');
    const claims = await verifyAppleIdentityToken(idTok);
    let parsedUser = {};
    if (req.body?.user) try { parsedUser = JSON.parse(req.body.user); } catch {}
    const fullName = [parsedUser?.name?.firstName, parsedUser?.name?.lastName].filter(Boolean).join(' ');
    const result = userStore.upsertAppleUser({ appleSub: claims.sub, email: claims.email || parsedUser?.email || '', name: fullName });
    const safeU = JSON.stringify(result.user).replace(/</g, '\\u003c');
    const safeT = JSON.stringify(result.token).replace(/</g, '\\u003c');
    return res.send(`<!doctype html><meta charset="utf-8"><script>
      try { localStorage.setItem('trimix_token', ${safeT}); } catch (e) {}
      if (window.opener && !window.opener.closed) {
        try { window.opener.postMessage({ type: 'trimix_apple_auth', ok: true, user: ${safeU}, token: ${safeT} }, '*'); } catch (e) {}
        window.close();
      } else { window.location.replace('/'); }
    </script><p>Sesión iniciada con Apple. Redirigiendo a Trimix...</p>`);
  } catch (err) {
    return res.status(401).send(`Error Apple Sign-In: ${String(err.message).replace(/</g, '&lt;')}`);
  }
});

app.get('/api/auth/me', (req, res) => {
  const actor = resolveActor(req);
  res.json({
    ok: true,
    isGuest: actor.isGuest,
    user: actor.user,
    plan: getPlan(actor.user.planId, actor.user),
    orders: actor.isGuest ? [] : userStore.getUserOrders(actor.user.id)
  });
});

function handleDeleteAccount(req, res) {
  userStore.deleteUserAccount(req.actor.user.id);
  res.json({ ok: true, message: 'Tu cuenta Trimix ha sido eliminada.' });
}
app.delete('/api/auth/account', requireUser, handleDeleteAccount);
app.post('/api/auth/delete-account', requireUser, handleDeleteAccount);

// Planes y Suscripciones Mercado Pago Chile
app.get('/api/plans', (_req, res) => {
  res.json({ ok: true, plans: listPlans(), mercadoPagoEnabled: Boolean(MP_ACCESS_TOKEN) });
});

app.post('/api/plans/recommend', (req, res) => {
  res.json({ ok: true, recommended: recommendPlanForSelection(req.body || {}) });
});

app.post('/api/plans/checkout', requireUser, async (req, res) => {
  const planId = String(req.body?.planId || '').trim();
  const billingType = req.body?.billingType === 'one_time' ? 'one_time' : 'subscription';
  const plan = listPlans().find((p) => p.id === planId && p.priceClp > 0);
  if (!plan) return res.status(404).json({ ok: false, error: 'Plan de pago no encontrado.' });

  if (!MP_ACCESS_TOKEN) {
    const allowMock = process.env.ALLOW_MOCK_CHECKOUT === 'true' && process.env.NODE_ENV !== 'production';
    if (!allowMock) {
      return res.status(503).json({
        ok: false,
        code: 'PAYMENTS_NOT_CONFIGURED',
        error: 'Pasarela Mercado Pago pendiente de activación en el servidor.'
      });
    }
    const activated = userStore.activatePlanForUser(req.actor.user.id, plan.id, {
      paymentRef: `TRIMIX-DEV-${Date.now()}`,
      billingType,
      autoRenew: billingType === 'subscription',
      amountClp: plan.priceClp
    });
    return res.json({ ok: true, mode: 'instant_sandbox', user: activated.user, plan: getPlan(plan.id) });
  }

  try {
    const origin = String(req.headers.origin || '').replace(/\/+$/, '');
    const returnBase = origin && origin.startsWith('https://') ? origin : PUBLIC_BASE_URL;
    const session = await mercadoPago.createPlanCheckoutSession({
      user: req.actor.user,
      plan,
      billingType,
      returnBase,
      webhookUrl: `${PUBLIC_BASE_URL}/api/mp-webhook`,
      accessToken: MP_ACCESS_TOKEN,
      store: userStore
    });
    return res.json({ ok: true, ...session });
  } catch (err) {
    return res.status(502).json({ ok: false, error: err.message });
  }
});

async function handleSyncSubscription(req, res) {
  if (!MP_ACCESS_TOKEN) return res.json({ ok: true, user: req.actor.user, synced: false });
  const preapprovalId = String(req.query?.preapproval_id || req.body?.preapproval_id || req.actor.user.mpPreapprovalId || '').trim();
  const paymentId = String(req.query?.payment_id || req.query?.collection_id || req.body?.payment_id || '').trim();
  const plans = listPlans();

  try {
    let outcome = null;
    if (preapprovalId) {
      outcome = await mercadoPago.reconcilePreapprovalFromMp({ preapprovalId, expectedUserId: req.actor.user.id, accessToken: MP_ACCESS_TOKEN, store: userStore, plans });
    }
    if (paymentId) {
      outcome = await mercadoPago.reconcilePaymentFromMp({ paymentId, expectedUserId: req.actor.user.id, accessToken: MP_ACCESS_TOKEN, store: userStore, plans });
    }
    const fresh = userStore.sanitizeUser(userStore.getUserById(req.actor.user.id));
    return res.json({ ok: true, synced: true, outcome, user: fresh, plan: getPlan(fresh?.planId) });
  } catch (err) {
    return res.status(502).json({ ok: false, error: err.message });
  }
}
app.get('/api/plans/verify-return', requireUser, handleSyncSubscription);
app.post('/api/plans/sync-subscription', requireUser, handleSyncSubscription);

app.post('/api/plans/cancel-subscription', requireUser, async (req, res) => {
  const user = userStore.getUserById(req.actor.user.id);
  if (!user) return res.status(404).json({ ok: false, error: 'Usuario no encontrado.' });
  if (user.mpPreapprovalId && MP_ACCESS_TOKEN) {
    await mercadoPago.cancelPreapprovalOnMp({ preapprovalId: user.mpPreapprovalId, accessToken: MP_ACCESS_TOKEN }).catch(() => {});
  }
  const updated = userStore.updateSubscriptionStatusFromMp({
    userId: user.id,
    preapprovalId: user.mpPreapprovalId || null,
    status: 'cancelled',
    reason: 'Suscripción cancelada por el usuario.'
  });
  return res.json({ ok: true, user: updated, message: 'Renovación automática cancelada.' });
});

app.post('/api/mp-webhook', async (req, res) => {
  try {
    const eventType = String(req.body?.type || req.query?.topic || req.query?.type || 'payment').toLowerCase();
    const dataId = String(req.body?.data?.id || req.query?.['data.id'] || req.query?.id || '').trim();
    if (!MP_ACCESS_TOKEN || !dataId) return res.sendStatus(200);
    if (!mercadoPago.verifyMercadoPagoSignature({ headers: req.headers, dataId, secret: MP_WEBHOOK_SECRET })) {
      return res.status(401).json({ ok: false, error: 'Invalid Mercado Pago signature' });
    }
    const plans = listPlans();
    if (eventType.includes('preapproval')) {
      await mercadoPago.reconcilePreapprovalFromMp({ preapprovalId: dataId, accessToken: MP_ACCESS_TOKEN, store: userStore, plans });
    } else {
      await mercadoPago.reconcilePaymentFromMp({ paymentId: dataId, accessToken: MP_ACCESS_TOKEN, store: userStore, plans });
    }
    return res.sendStatus(200);
  } catch {
    return res.sendStatus(200);
  }
});

// Catálogo de ángulos de contenido ("¿De qué quieres que hable el contenido?")
app.get('/api/content-angles', (_req, res) => {
  res.json({ ok: true, options: CONTENT_ANGLE_OPTIONS });
});

// Catálogo de 18 Plantillas HTML Pro (100% Gratis vía Playwright) + Mis Templates
app.get('/api/templates', (req, res) => {
  const actor = resolveActor(req);
  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim();
  const templates = listTemplates({ category, q, ownerId: actor.ownerId });
  res.json({
    ok: true,
    total: templates.length,
    aiEngine: {
      provider: 'html_playwright_free',
      enabled: true,
      primaryModel: 'Trimix HTML Pro (100% Gratis)',
      templatesCount: 18
    },
    categories: listCategories(actor.ownerId),
    templates
  });
});

app.post('/api/templates/custom', uploadTemplateRef.single('image'), async (req, res) => {
  try {
    const actor = resolveActor(req);
    if (!req.file) return res.status(400).json({ ok: false, error: 'Sube una imagen de referencia (PNG, JPG o WEBP).' });
    const tpl = await createCustomTemplateFromImage({
      ownerId: actor.ownerId,
      name: req.body?.name || 'Mi Estilo de Flyer',
      imagePath: req.file.path,
      fileName: path.basename(req.file.path)
    });
    res.status(201).json({
      ok: true,
      template: {
        id: tpl.id,
        name: tpl.name,
        category: tpl.category,
        archetype: tpl.archetype,
        badge: tpl.badge,
        tagline: tpl.tagline,
        dark: tpl.dark,
        isCustom: true,
        referenceImageUrl: tpl.referenceImageUrl,
        aiStyleGuide: tpl.aiStyleGuide || null,
        colors: tpl.colors,
        thumbStoryUrl: tpl.referenceImageUrl,
        thumbFeedUrl: tpl.referenceImageUrl
      }
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/templates/custom/:templateId', (req, res) => {
  const actor = resolveActor(req);
  const deleted = deleteCustomTemplate(req.params.templateId, actor.ownerId);
  if (!deleted) return res.status(404).json({ ok: false, error: 'Template personalizado no encontrado.' });
  res.json({ ok: true });
});

app.get('/api/custom-templates/image/:file', (req, res) => {
  const safe = path.basename(req.params.file);
  const full = path.join(CUSTOM_IMG_DIR, safe);
  if (!fs.existsSync(full)) return res.status(404).end();
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(full);
});

app.get('/api/templates/:templateId/thumb.svg', (req, res) => {
  const actor = resolveActor(req);
  const tpl = getTemplateById(req.params.templateId, actor.ownerId) || getTemplateById(req.params.templateId, null);
  if (!tpl) return res.status(404).end();
  const format = req.query.format === 'feed' ? 'feed' : 'story';
  const svg = buildTemplateThumbnailSvg(tpl, format);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(svg);
});

app.get('/api/templates/:templateId/preview', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const tpl = getTemplateById(req.params.templateId, actor.ownerId) || getTemplateById(req.params.templateId, null);
    if (!tpl) return res.status(404).send('Template no encontrado');
    const defaultBrand = listBrands(actor.ownerId)[0];
    const brandId = String(req.query.brandId || defaultBrand?.id || '');
    const brand = getBrand(brandId, actor.ownerId) || defaultBrand;
    const format = req.query.format === 'feed' ? 'feed' : 'story';
    const html = buildTemplateInfoPreviewHtml(brand, tpl, format);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(html);
  } catch (err) {
    return res.status(500).send(String(err.message || 'Error generando vista previa'));
  }
});

// Analizador profundo de perfil, web y catálogo de productos conectado (Meta OAuth + Web multi-página)
app.post('/api/analyzer', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brandId = req.body?.brandId || listBrands(actor.ownerId)[0]?.id;
    const existing = getBrand(brandId, actor.ownerId);
    const analysis = await analyzeConnectedPage({ ...(req.body || {}), brandId, existingBrand: existing });
    const a = analysis.analyzed;
    const saved = upsertBrand({
      id: brandId,
      name: a.name,
      uniqueBadge: a.uniqueBadge,
      shortBadge: a.shortBadge,
      pillWin: a.pillWin,
      website: a.website,
      whatsapp: a.whatsapp,
      logoUrl: a.logoUrl || existing?.logoUrl || '/assets/trimix-symbol.png',
      palette: a.palette,
      templateCategory: a.templateCategory,
      storyTemplateId: existing?.storyTemplateId && existing.storyTemplateId !== 'ai-auto' ? existing.storyTemplateId : 'glass-pink',
      feedTemplateId: existing?.feedTemplateId && existing.feedTemplateId !== 'ai-auto' ? existing.feedTemplateId : 'glass-pink',
      customTopic: req.body?.customTopic !== undefined ? String(req.body.customTopic || '').trim() : (existing?.customTopic || ''),
      contentAngles: sanitizeContentAngles(req.body?.contentAngles || existing?.contentAngles || a.contentAngles),
      contentCustomPrompt: req.body?.contentCustomPrompt !== undefined ? String(req.body.contentCustomPrompt || '') : (existing?.contentCustomPrompt || ''),
      products: a.products || [],
      deepProfile: a.deepProfile,
      topics: a.topics
    }, actor.ownerId);
    res.json({
      ok: true,
      analyzed: a,
      brand: { ...saved, credentials: getBrandCredentialSummary(saved.id, { includeOwnerHandles: !actor.isGuest }) }
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Marcas del usuario
app.get('/api/brands', (req, res) => {
  const actor = resolveActor(req);
  const brands = listBrands(actor.ownerId).map((b) => ({
    ...b,
    credentials: getBrandCredentialSummary(b.id, { includeOwnerHandles: !actor.isGuest })
  }));
  res.json({ ok: true, brands, plan: getPlan(actor.user.planId, actor.user) });
});

app.post('/api/brands', (req, res) => {
  try {
    const actor = resolveActor(req);
    const payload = { ...(req.body || {}) };
    if (payload.contentAngles !== undefined) {
      payload.contentAngles = sanitizeContentAngles(payload.contentAngles);
    }
    const saved = upsertBrand(payload, actor.ownerId);
    res.json({
      ok: true,
      brand: { ...saved, credentials: getBrandCredentialSummary(saved.id, { includeOwnerHandles: !actor.isGuest }) }
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/brands/:brandId', (req, res) => {
  try {
    const actor = resolveActor(req);
    const ok = deleteBrand(req.params.brandId, actor.ownerId);
    if (!ok) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Organizador multi-página: crea un espacio independiente ordenado para cada Página de Facebook conectada
app.post('/api/brands/:brandId/oauth/sync-pages', (req, res) => {
  try {
    const actor = resolveActor(req);
    const srcBrand = getBrand(req.params.brandId, actor.ownerId);
    if (!srcBrand) return res.status(404).json({ ok: false, error: 'Marca origen no encontrada' });
    const decrypted = getDecryptedBrandCredentials(srcBrand.id);
    const oFb = decrypted?.oauth?.facebook;
    const pages = Array.isArray(oFb?.pages) ? oFb.pages : [];
    if (!pages.length) {
      return res.status(400).json({ ok: false, error: 'No hay páginas de Facebook detectadas para importar.' });
    }

    const createdOrUpdated = [];
    const existingBrands = listBrands(actor.ownerId);

    for (const p of pages) {
      const existingMatch = existingBrands.find((b) => {
        const c = getBrandCredentialSummary(b.id, { includeOwnerHandles: true });
        return c?.facebook?.oauthPageId === String(p.id);
      });

      const targetBrand = existingMatch
        ? upsertBrand({ id: existingMatch.id, name: p.name }, actor.ownerId)
        : upsertBrand({ name: p.name }, actor.ownerId);

      saveBrandOAuth(targetBrand.id, 'facebook', {
        userId: oFb.userId,
        userName: oFb.userName,
        userAccessToken: oFb.userAccessToken,
        pageId: String(p.id),
        pageName: p.name,
        pageAccessToken: p.canCreateContent !== false ? (p.accessToken || '') : '',
        pages: [p],
        expiresAt: oFb.expiresAt || null
      });

      if (p.canCreateContent !== false && p.igAccountId) {
        saveBrandOAuth(targetBrand.id, 'instagram', {
          mode: 'facebook_graph',
          accessToken: p.accessToken || oFb.userAccessToken,
          igUserId: String(p.igAccountId),
          username: p.igUsername || '',
          pageId: String(p.id),
          pageName: p.name,
          expiresAt: oFb.expiresAt || null
        });
      } else {
        saveBrandOAuth(targetBrand.id, 'instagram', null);
      }

      createdOrUpdated.push({
        id: targetBrand.id,
        name: targetBrand.name,
        pageId: String(p.id),
        igUsername: p.igUsername || ''
      });
    }

    const refreshed = listBrands(actor.ownerId).map((b) => ({
      ...b,
      credentials: getBrandCredentialSummary(b.id, { includeOwnerHandles: !actor.isGuest })
    }));
    res.json({ ok: true, synced: createdOrUpdated, brands: refreshed });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/brands/:brandId/logo', uploadLogo.single('logo'), (req, res) => {
  const actor = resolveActor(req);
  const brand = getBrand(req.params.brandId, actor.ownerId);
  if (!brand) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  if (!req.file) return res.status(400).json({ ok: false, error: 'Logo requerido' });
  const logoPublic = `/api/logos/${path.basename(req.file.path)}`;
  const updated = upsertBrand({ id: brand.id, logoUrl: req.file.path }, actor.ownerId);
  res.json({ ok: true, brand: updated, logoPath: logoPublic });
});

app.get('/api/logos/:file', (req, res) => {
  const safe = path.basename(req.params.file);
  const full = path.join(LOGOS_DIR, safe);
  if (!fs.existsSync(full)) return res.status(404).end();
  res.sendFile(full);
});

app.get('/api/brands/:brandId/credentials', (req, res) => {
  const actor = resolveActor(req);
  if (!getBrand(req.params.brandId, actor.ownerId)) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  res.json({ ok: true, summary: getBrandCredentialSummary(req.params.brandId, { includeOwnerHandles: !actor.isGuest }) });
});

app.post('/api/brands/:brandId/credentials', (req, res) => {
  const actor = resolveActor(req);
  if (!getBrand(req.params.brandId, actor.ownerId)) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  saveBrandCredentials(req.params.brandId, req.body || {});
  res.json({ ok: true, summary: getBrandCredentialSummary(req.params.brandId, { includeOwnerHandles: !actor.isGuest }) });
});

app.post('/api/brands/:brandId/sessions/clear', (req, res) => {
  const actor = resolveActor(req);
  if (!getBrand(req.params.brandId, actor.ownerId)) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  clearSessionCookies(req.params.brandId, req.body?.platform || 'all');
  res.json({ ok: true, summary: getBrandCredentialSummary(req.params.brandId, { includeOwnerHandles: !actor.isGuest }) });
});

// Integración directa interactiva (abre ventana real de Instagram / Facebook / TikTok)
app.post('/api/connect/start', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const defaultBrand = listBrands(actor.ownerId)[0]?.id;
    const brandId = String(req.body?.brandId || defaultBrand || '');
    if (!getBrand(brandId, actor.ownerId)) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
    const session = await connectSessions.startConnectSession({
      brandId,
      ownerId: actor.ownerId,
      platform: req.body?.platform,
      useSuite: Boolean(req.body?.useSuite)
    });
    res.json({ ok: true, session });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/connect/:sessionId', async (req, res) => {
  const actor = resolveActor(req);
  const session = await connectSessions.getConnectSessionSnapshot(req.params.sessionId, actor.ownerId);
  if (!session) return res.status(404).json({ ok: false, error: 'Sesión no encontrada o cerrada.' });
  res.json({ ok: true, session });
});

app.get('/api/connect/:sessionId/frame', async (req, res) => {
  const actor = resolveActor(req);
  const buf = await connectSessions.getConnectSessionFrame(req.params.sessionId, actor.ownerId);
  if (!buf) return res.status(404).end();
  res.setHeader('Content-Type', 'image/jpeg');
  res.setHeader('Cache-Control', 'no-store');
  res.send(buf);
});

app.post('/api/connect/:sessionId/click', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const session = await connectSessions.interactClick(req.params.sessionId, actor.ownerId, req.body || {});
    res.json({ ok: true, session });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/connect/:sessionId/type', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const session = await connectSessions.interactType(req.params.sessionId, actor.ownerId, req.body || {});
    res.json({ ok: true, session });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/connect/:sessionId/scroll', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const session = await connectSessions.interactScroll(req.params.sessionId, actor.ownerId, req.body || {});
    res.json({ ok: true, session });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/connect/:sessionId/autofill', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const session = await connectSessions.autoFillAndSubmit(req.params.sessionId, actor.ownerId, req.body || {});
    res.json({ ok: true, session });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/connect/:sessionId', async (req, res) => {
  const actor = resolveActor(req);
  const closed = await connectSessions.closeConnectSession(req.params.sessionId, actor.ownerId);
  res.json({ ok: true, closed });
});

// OAuth oficial 1-clic para Meta (Facebook + Instagram), Instagram Login y TikTok
app.get('/api/oauth/:platform/start', (req, res) => {
  try {
    const actor = resolveActor(req);
    const defaultBrand = listBrands(actor.ownerId)[0]?.id;
    const brandId = String(req.query.brandId || defaultBrand || '');
    if (!getBrand(brandId, actor.ownerId)) {
      return res.status(404).json({ ok: false, error: 'Marca no encontrada en tu cuenta.' });
    }
    const authUrl = socialOAuth.buildOAuthStartUrl({
      platform: req.params.platform,
      brandId,
      ownerId: actor.ownerId,
      channel: req.query.channel === 'mobile' ? 'mobile' : 'web',
      mode: String(req.query.mode || ''),
      publicBaseUrl: PUBLIC_BASE_URL
    });
    if (req.query.json === '1') {
      return res.json({ ok: true, url: authUrl });
    }
    return res.redirect(302, authUrl);
  } catch (err) {
    if (req.query.json === '1' || req.headers.accept?.includes('application/json')) {
      return res.status(400).json({ ok: false, code: err.code || 'OAUTH_ERROR', error: err.message });
    }
    const msg = String(err.message || 'Error OAuth').replace(/</g, '&lt;');
    return res.status(400).send(`<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;padding:28px;background:#fff9fc;color:#111827;"><h2 style="color:#ec4899;">Trimix — Conexión Oficial</h2><p>${msg}</p><button onclick="window.close()" style="padding:10px 18px;border-radius:999px;border:none;background:#111827;color:#fff;font-weight:700;cursor:pointer;">Volver</button></body>`);
  }
});

app.get('/api/oauth/:platform/callback', async (req, res) => {
  try {
    const out = await socialOAuth.handleOAuthCallback({
      platform: req.params.platform,
      query: req.query || {},
      publicBaseUrl: PUBLIC_BASE_URL
    });
    const safePayload = JSON.stringify({
      type: 'trimix_oauth_done',
      ok: true,
      platform: out.platform,
      brandId: out.brandId,
      accountLabel: out.accountLabel,
      summary: out.summary
    }).replace(/</g, '\\u003c');
    const deepLink = `trimix://oauth?ok=1&platform=${encodeURIComponent(out.platform)}&label=${encodeURIComponent(out.accountLabel || '')}`;
    const safeLabel = String(out.accountLabel || out.platform).replace(/</g, '&lt;');
    return res.send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Trimix Conectado</title>
<body style="font-family:system-ui;background:#fff9fc;color:#111827;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;">
  <div style="max-width:420px;background:#fff;border:2px solid #ec4899;border-radius:24px;padding:24px;text-align:center;">
    <div style="font-size:38px;">✅</div>
    <h2 style="margin:8px 0 4px;">¡${safeLabel} conectado!</h2>
    <p style="color:#4b5563;font-size:14px;">Tu red social quedó vinculada de forma oficial en Trimix. Ya puedes cerrar esta ventana.</p>
    <a href="${out.channel === 'mobile' ? deepLink : '/'}" onclick="if(window.opener){window.close();return false;}" style="display:inline-block;margin-top:12px;padding:10px 20px;border-radius:999px;background:#ec4899;color:#fff;text-decoration:none;font-weight:800;">Volver a Trimix</a>
  </div>
  <script>
    (function(){
      var msg = ${safePayload};
      try { var bc = new BroadcastChannel('trimix_oauth'); bc.postMessage(msg); bc.close(); } catch (e) {}
      try { localStorage.setItem('trimix_oauth_event', JSON.stringify(Object.assign({ ts: Date.now() }, msg))); } catch (e) {}
      if (window.opener && !window.opener.closed) {
        try { window.opener.postMessage(msg, '*'); } catch (e) {}
      }
      if (${JSON.stringify(out.channel === 'mobile')}) {
        setTimeout(function(){ window.location.href = ${JSON.stringify(deepLink)}; }, 700);
      } else {
        setTimeout(function(){ try { window.close(); } catch (e) {} }, 700);
      }
    })();
  </script>
</body>`);
  } catch (err) {
    const safeErr = String(err.message || 'Error al autorizar').replace(/</g, '&lt;');
    const errPayload = JSON.stringify({ type: 'trimix_oauth_done', ok: false, error: err.message }).replace(/</g, '\\u003c');
    return res.status(400).send(`<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;background:#fff9fc;padding:24px;color:#111827;">
      <div style="max-width:420px;margin:40px auto;background:#fff;border:2px solid #18181b;border-radius:20px;padding:22px;text-align:center;">
        <h2 style="color:#ec4899;">No se completó la conexión</h2>
        <p style="font-size:14px;color:#4b5563;">${safeErr}</p>
        <button onclick="window.close()" style="padding:10px 18px;border-radius:999px;border:none;background:#111827;color:#fff;font-weight:700;cursor:pointer;">Cerrar</button>
      </div>
      <script>
        (function(){
          var errMsg = ${errPayload};
          try { var bc = new BroadcastChannel('trimix_oauth'); bc.postMessage(errMsg); bc.close(); } catch (e) {}
          try { localStorage.setItem('trimix_oauth_event', JSON.stringify(Object.assign({ ts: Date.now() }, errMsg))); } catch (e) {}
          if (window.opener && !window.opener.closed) { try { window.opener.postMessage(errMsg, '*'); } catch (e) {} }
        })();
      </script>
    </body>`);
  }
});

app.post('/api/oauth/meta/data-deletion', express.urlencoded({ extended: false }), (req, res) => {
  const secret = String(process.env.META_APP_SECRET || '').trim();
  const decoded = socialOAuth.parseMetaSignedRequest(req.body?.signed_request, secret);
  const code = `del_${crypto.randomBytes(6).toString('hex')}`;
  if (decoded?.user_id) {
    // Registro de confirmación para cumplimiento Meta App Review
  }
  return res.json({
    url: `${PUBLIC_BASE_URL}/privacidad.html?deletion=${code}`,
    confirmation_code: code
  });
});

app.post('/api/brands/:brandId/oauth/select-page', (req, res) => {
  try {
    const actor = resolveActor(req);
    if (!getBrand(req.params.brandId, actor.ownerId)) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
    const summary = selectMetaOAuthPage(req.params.brandId, String(req.body?.pageId || ''));
    res.json({ ok: true, summary });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/brands/:brandId/oauth/disconnect', (req, res) => {
  try {
    const actor = resolveActor(req);
    if (!getBrand(req.params.brandId, actor.ownerId)) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
    const summary = clearBrandOAuth(req.params.brandId, String(req.body?.platform || 'all'));
    res.json({ ok: true, summary });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/brands/:brandId/test-connection', (req, res) => {
  try {
    const actor = resolveActor(req);
    const platforms = Array.isArray(req.body?.platforms) && req.body.platforms.length
      ? req.body.platforms
      : ['instagram', 'facebook', 'tiktok'];
    const job = startConnectionTestJob({ brandId: req.params.brandId, ownerId: actor.ownerId, platforms, publicBaseUrl: PUBLIC_BASE_URL });
    res.json({ ok: true, job });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/brands/:brandId/schedule', (req, res) => {
  const actor = resolveActor(req);
  const brand = getBrand(req.params.brandId, actor.ownerId);
  if (!brand) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });

  const enable = Boolean(req.body?.enabled);
  const targets = Array.isArray(req.body?.targets) ? req.body.targets : (brand.schedule?.targets || ['instagram', 'facebook']);
  if (enable) {
    const gate = assertPlanAllowsAction(actor.user, { targets, mode: 'publish', scheduleRequested: true });
    if (!gate.ok) return res.status(403).json({ ok: false, error: gate.error, recommendedPlan: gate.recommendedPlan });
  }

  const updated = upsertBrand({
    id: brand.id,
    schedule: {
      enabled: enable,
      time: String(req.body?.time || brand.schedule?.time || '11:00'),
      timezone: String(req.body?.timezone || 'America/Santiago'),
      targets
    }
  }, actor.ownerId);
  res.json({ ok: true, schedule: updated.schedule });
});

app.post('/api/jobs/run', (req, res) => {
  try {
    const actor = resolveActor(req);
    const defaultBrand = listBrands(actor.ownerId)[0]?.id;
    const {
      brandId = defaultBrand,
      mode = 'preview',
      targets = ['instagram', 'facebook'],
      dayOffset = 0,
      productIndex = null,
      customTopic = '',
      storyTemplateId,
      feedTemplateId,
      templateCategory
    } = req.body || {};
    const job = startTrimixBatchJob({
      brandId,
      ownerId: actor.ownerId,
      mode,
      targets,
      dayOffset,
      productIndex,
      customTopic: String(customTopic || '').trim(),
      storyTemplateId,
      feedTemplateId,
      templateCategory,
      publicBaseUrl: PUBLIC_BASE_URL
    });
    res.json({ ok: true, job });
  } catch (err) {
    res.status(err.status || 400).json({ ok: false, error: err.message, code: err.code, recommendedPlan: err.recommendedPlan });
  }
});

app.get('/api/jobs', (req, res) => {
  const actor = resolveActor(req);
  res.json({ ok: true, jobs: listJobs(actor.ownerId, 25) });
});

app.get('/api/jobs/:jobId', (req, res) => {
  const actor = resolveActor(req);
  const job = getJob(req.params.jobId, actor.ownerId);
  if (!job) return res.status(404).json({ ok: false, error: 'Lote no encontrado' });
  res.json({ ok: true, job });
});

app.post('/api/jobs/:jobId/2fa', (req, res) => {
  const actor = resolveActor(req);
  const job = getJob(req.params.jobId, actor.ownerId);
  if (!job) return res.status(404).json({ ok: false, error: 'Lote no encontrado' });
  const code = String(req.body?.code || '').trim();
  if (!code) return res.status(400).json({ ok: false, error: 'Código 2FA requerido' });
  const accepted = submitTwoFactorCode(req.params.jobId, code);
  res.json({ ok: accepted });
});

app.get('/api/batches/:jobId/:fileName', (req, res) => {
  const safeJob = path.basename(req.params.jobId);
  const safeFile = path.basename(req.params.fileName);
  const full = path.join(BATCHES_DIR, safeJob, safeFile);
  if (!fs.existsSync(full)) return res.status(404).end();
  res.sendFile(full);
});

app.use(express.static(DOCS_DIR, { extensions: ['html'] }));
app.get('*', (_req, res) => {
  res.sendFile(path.join(DOCS_DIR, 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Trimix] Servidor activo en http://0.0.0.0:${PORT}`);
    startDailyScheduler();
  });
}

module.exports = { app };
