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
  bindBrandToMetaPage,
  getBrandCredentialSummary,
  getDecryptedBrandCredentials,
  dedupeMetaPages,
  clearSessionCookies
} = require('./vault/cryptoVault');
const socialOAuth = require('./oauth/socialOAuth');
const {
  BATCHES_DIR,
  ALLOWED_SCHEDULE_HOURS,
  sanitizeScheduleTime,
  buildFactoryDefaultsSnapshot,
  buildResetPatchForTab,
  listBrands,
  listAllBrandsInternal,
  deduplicateOwnerBrands,
  getBrand,
  upsertBrand,
  deleteBrand,
  listJobs,
  getJob,
  startTrimixBatchJob,
  startConnectionTestJob,
  startDailyScheduler
} = require('./jobs/scheduler');
const {
  CHATBOT_TONES,
  getChatbotVerifyToken,
  getChatbotMetaAppConfig,
  sanitizeChatbotConfig,
  sanitizeChatbotForClient,
  sanitizeChatbotDoc,
  getConversationThread,
  appendConversationTurn,
  generateChatbotReply,
  verifyMetaWebhookSignature,
  subscribePageToChatbotWebhook,
  evaluateChatbotRequirements,
  pollAllEnabledChatbots,
  sendFacebookMessengerReply,
  sendInstagramDmReply,
  replyFacebookComment,
  replyInstagramComment,
  sendWhatsAppCloudReply,
  buildChatbotOAuthUrl,
  markEventIfNew
} = require('./chatbot/chatbotEngine');
const {
  AD_OBJECTIVES,
  getAdsMetaAppConfig,
  sanitizeLocalAd,
  sanitizeAdsConfig,
  buildAdsOAuthUrl,
  fetchMetaAdAccounts,
  fetchMetaPageAds,
  setMetaAdStatus,
  updateMetaAd,
  deleteMetaAd,
  createMetaCampaignSimple,
  evaluateAdsRequirements
} = require('./ads/metaAdsManager');
const {
  sanitizePublishMatrix,
  sanitizeCustomReelVideo,
  sanitizeDayPlan,
  applyDayPlanToDraft,
  replicateDayPhilosophyToMonth
} = require('./analyzer/calendarDayStyleEngine');
const { listPlans, getPlan, recommendPlanForSelection, assertPlanAllowsAction } = require('./plans/planCatalog');
const userStore = require('./auth/userStore');
const mercadoPago = require('./billing/mercadoPago');
const { analyzeConnectedPage } = require('./analyzer/pageAnalyzer');
const {
  CONTENT_ANGLE_OPTIONS,
  sanitizeContentAngles,
  cleanBrandDomain,
  cleanBrandWhatsapp,
  buildBrandGroundedTopics,
  getLocalDateKey,
  organizeProductsByTheme,
  buildProductCalendar,
  buildDailyBatchForBrand
} = require('./analyzer/contentStrategy');
const { parseBusinessPdfFile, reanalyzeSavedPdfDoc } = require('./analyzer/pdfCatalogParser');
const { getAiAnalyzerStatus } = require('./analyzer/aiBusinessAnalyzer');
const {
  CUSTOM_REELS_DISK_DIR,
  buildBatchCopyDraft,
  renderBrandKitAsset,
  buildTemplateInfoPreviewHtml,
  renderTemplateThumbnailJpeg,
  resolveLogoDataUri,
  detectChromiumExecutable,
  detectFfmpegPath
} = require('./creative/trimixRenderer');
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
  renameCustomTemplate,
  deleteCustomTemplate
} = require('./creative/customTemplateStore');
const {
  listCopyTemplates,
  saveCopyTemplate,
  renameCopyTemplate,
  deleteCopyTemplate
} = require('./creative/copyTemplateStore');
const {
  PRESET_SECTIONS,
  extractSectionSnapshotFromBrand,
  buildBrandPatchFromPreset,
  listPresetTemplates,
  getPresetTemplateById,
  savePresetTemplate,
  renamePresetTemplate,
  deletePresetTemplate
} = require('./creative/presetTemplateStore');
const {
  COPY_TONE_OPTIONS,
  applyToneToDraft
} = require('./creative/copyTonePrefill');
const {
  COLOR_VARIATION_MODES,
  COLOR_VARIATION_FREQUENCIES,
  COLOR_FILL_MODES,
  CURATED_RANDOM_PALETTES,
  ensureAtLeastTwoGradientColors
} = require('./creative/colorPaletteEngine');
const {
  ALL_TEXT_SLOT_DEFS,
  inspectTemplateTextSlots
} = require('./creative/templateTextSlots');
const {
  PRODUCT_IMAGE_FRAME_MODES,
  PRODUCT_IMAGE_WRAP_MODES,
  PRODUCT_IMAGE_SIZE_OPTIONS,
  PRODUCT_IMAGE_POSITION_OPTIONS,
  PRODUCT_IMAGE_FRAME_OPTIONS,
  normalizeProductImageConfig
} = require('./creative/templateUtils');
const {
  getMediaLibrary,
  createMediaFolder,
  renameMediaFolder,
  deleteMediaFolder,
  addMediaImage,
  updateMediaImage,
  deleteMediaImage,
  isMediaFileReferenced
} = require('./creative/mediaLibraryStore');
const { submitTwoFactorCode } = require('./rpa/socialPublisher');
const connectSessions = require('./rpa/connectSessions');

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT || 3600);
const LOGOS_DIR = path.join(DATA_DIR, 'logos');
const AVATARS_DIR = path.join(DATA_DIR, 'avatars');
const PRODUCT_IMAGES_DIR = path.join(DATA_DIR, 'product-images');
const BRAND_PDFS_DIR = path.join(DATA_DIR, 'brand-pdfs');
const DOCS_DIR = path.join(__dirname, '..', 'docs');
fs.mkdirSync(LOGOS_DIR, { recursive: true });
fs.mkdirSync(AVATARS_DIR, { recursive: true });
fs.mkdirSync(PRODUCT_IMAGES_DIR, { recursive: true });
fs.mkdirSync(BRAND_PDFS_DIR, { recursive: true });
fs.mkdirSync(CUSTOM_REELS_DISK_DIR, { recursive: true });

const MP_ACCESS_TOKEN = String(process.env.MP_ACCESS_TOKEN || '').trim();
const MP_WEBHOOK_SECRET = String(process.env.MP_WEBHOOK_SECRET || '').trim();
const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();
const APPLE_CLIENT_ID = String(process.env.APPLE_CLIENT_ID || '').trim();
const APPLE_BUNDLE_ID = String(process.env.APPLE_BUNDLE_ID || 'cl.trimix.app').trim();
const PUBLIC_BASE_URL = String(process.env.PUBLIC_BASE_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : `http://localhost:${PORT}`)).replace(/\/+$/, '');
const APPLE_REDIRECT_URI = String(process.env.APPLE_REDIRECT_URI || `${PUBLIC_BASE_URL}/api/auth/apple/callback`).trim();
const ANDROID_APK_DOWNLOAD_URL = String(process.env.TRIMIX_ANDROID_APK_URL || 'https://github.com/preparadores-nyc/trimix/releases/latest/download/Trimix-Android.apk').trim();

function readMobileAppVersion() {
  try {
    const pubspecPath = path.join(__dirname, '..', 'mobile_flutter', 'pubspec.yaml');
    if (fs.existsSync(pubspecPath)) {
      const txt = fs.readFileSync(pubspecPath, 'utf8');
      const m = txt.match(/^version:\s*([0-9]+\.[0-9]+\.[0-9]+(?:\+[0-9]+)?)/m);
      if (m) return m[1].trim();
    }
  } catch {}
  return '3.22.0';
}
const MOBILE_APP_VERSION = readMobileAppVersion();

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({
  limit: '5mb',
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  }
}));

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
    return res.status(401).json({ ok: false, error: 'Inicia sesiÃ³n con Google, Apple o correo para continuar.' });
  }
  req.actor = actor;
  next();
}

const uploadReelVideo = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, CUSTOM_REELS_DISK_DIR),
    filename: (req, file, cb) => {
      const extRaw = path.extname(file.originalname || '.mp4').toLowerCase();
      const ext = ['.mp4', '.mov', '.webm', '.m4v'].includes(extRaw) ? extRaw : '.mp4';
      const safeId = String(req.params.brandId || 'reel').replace(/[^a-z0-9_-]/gi, '_');
      cb(null, `${safeId}-reel-${Date.now()}${ext}`);
    }
  }),
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const ok = /^video\//i.test(file.mimetype || '') || ['.mp4', '.mov', '.webm', '.m4v'].includes(ext);
    cb(ok ? null : new Error('Solo se permiten archivos de video MP4, MOV o WebM (máximo 10 segundos).'), ok);
  }
});

function probeVideoDurationSec(filePath) {
  return new Promise((resolve) => {
    const { execFile } = require('node:child_process');
    const ffBin = detectFfmpegPath();
    const probeBin = ffBin.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');
    execFile(probeBin, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath], { timeout: 12000 }, (err, stdout) => {
      if (!err && stdout) {
        const val = parseFloat(String(stdout).trim());
        if (Number.isFinite(val) && val > 0) return resolve(val);
      }
      // Fallback: leer duración con ffmpeg -i
      execFile(ffBin, ['-i', filePath], { timeout: 12000 }, (_e2, _so, stderr) => {
        const m = String(stderr || '').match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
        if (m) {
          const secs = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
          if (Number.isFinite(secs) && secs > 0) return resolve(secs);
        }
        resolve(null);
      });
    });
  });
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

const uploadAvatar = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, AVATARS_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '.png').toLowerCase();
      const safeExt = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? ext : '.png';
      const safeUid = String(req.actor?.user?.id || 'usr').replace(/[^a-z0-9_-]/gi, '_');
      cb(null, `avatar-${safeUid}-${Date.now()}${safeExt}`);
    }
  }),
  limits: { fileSize: 4 * 1024 * 1024 }
});

const uploadProductImage = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, PRODUCT_IMAGES_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '.jpg').toLowerCase();
      const safeExt = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? ext : '.jpg';
      const safeBid = String(req.params.brandId || 'brand').replace(/[^a-z0-9_-]/gi, '_').slice(0, 24);
      const safePid = String(req.params.productId || 'prod').replace(/[^a-z0-9_-]/gi, '_').slice(0, 24);
      cb(null, `${safeBid}-${safePid}-${Date.now()}${safeExt}`);
    }
  }),
  limits: { fileSize: 8 * 1024 * 1024 }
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

const uploadBrandPdf = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, BRAND_PDFS_DIR),
    filename: (req, file, cb) => {
      const safeBrand = String(req.params.brandId || 'marca').replace(/[^a-z0-9_-]/gi, '_').slice(0, 32);
      const base = path.basename(file.originalname || 'catalogo.pdf', path.extname(file.originalname || '.pdf'))
        .replace(/[^a-z0-9_-]/gi, '_')
        .slice(0, 36) || 'catalogo';
      cb(null, `${safeBrand}-${Date.now()}-${base}.pdf`);
    }
  }),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const okMime = /pdf/i.test(file.mimetype || '') || ext === '.pdf';
    if (!okMime) return cb(new Error('Solo se permiten archivos en formato PDF (.pdf).'));
    cb(null, true);
  },
  limits: { fileSize: 15 * 1024 * 1024 }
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
    aiAnalyzer: getAiAnalyzerStatus(),
    socialOAuth: {
      facebook: oauthCfg.facebookEnabled,
      instagram: oauthCfg.instagramEnabled,
      tiktok: oauthCfg.tiktokEnabled
    }
  });
});

// Descarga directa App Android (.apk) siempre actualizada sin caché obsoleta
function handleAndroidApkDownload(_req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const sep = ANDROID_APK_DOWNLOAD_URL.includes('?') ? '&' : '?';
  return res.redirect(302, `${ANDROID_APK_DOWNLOAD_URL}${sep}v=${encodeURIComponent(MOBILE_APP_VERSION)}`);
}
app.get('/descargar-android', handleAndroidApkDownload);

// Kit grÃ¡fico oficial para redes (Avatar circular 1024x1024 + Portada Facebook 1640x624)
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

// Miniaturas JPG reales de las 22 plantillas 1-a-1 (v2 con cache-busting limpio)
const TEMPLATE_THUMBS_CACHE_DIR = path.join(DATA_DIR, 'template-thumbs-v2');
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

// ConfiguraciÃ³n OAuth pÃºblica (Google + Apple Sign-In + Redes Sociales)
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
    androidAppVersion: MOBILE_APP_VERSION,
    aiEngine: {
      provider: 'html_playwright_free',
      enabled: true,
      primaryModel: 'Trimix HTML Pro 3D (100% Gratis)',
      templatesCount: listTemplates({ ownerId: 'guest' }).length
    },
    oauth: socialOAuth.getPublicOAuthConfig(PUBLIC_BASE_URL)
  });
});

// AutenticaciÃ³n Correo / Google / Apple / Eliminar Cuenta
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
      if (!gResp.ok || !info.email) return res.status(401).json({ ok: false, error: 'Token de Google invÃ¡lido.' });
      const knownNativeGoogleIds = [
        '3357726680-79e5vktnui4ul6pitd0i0vvteefjrn84.apps.googleusercontent.com',
        '3357726680-6he2hok3m45vlfm7g8jqju2haei721ss.apps.googleusercontent.com',
        '3357726680-g183dm43asgph3m2a8usd0ahr95ore7t.apps.googleusercontent.com',
        '3357726680-s5jhequspt93iafktnsci1uhbnmj97so.apps.googleusercontent.com',
        '3357726680-dlm2c162uijookiie08p1jrd1jq8946j.apps.googleusercontent.com',
        '3357726680-id3ut4kkmtjq1t318ant8e212gcoussp.apps.googleusercontent.com'
      ];
      const allowed = [...new Set([...GOOGLE_CLIENT_ID.split(',').map((s) => s.trim()).filter(Boolean), ...knownNativeGoogleIds])];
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
      if (!gResp.ok || !info.email) return res.status(401).json({ ok: false, error: 'No se pudo validar sesiÃ³n con Google.' });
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
  if (!jwk) throw new Error('Llave pÃºblica de Apple no encontrada.');

  const pubKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8'), pubKey, signature);
  if (!ok) throw new Error('Firma de Apple invÃ¡lida.');
  if (payload.iss !== 'https://appleid.apple.com') throw new Error('Emisor de Apple invÃ¡lido.');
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
    if (!idTok) return res.status(400).send('No se recibiÃ³ autorizaciÃ³n de Apple.');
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
    </script><p>SesiÃ³n iniciada con Apple. Redirigiendo a Trimix...</p>`);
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

// Foto de perfil de la cuenta del usuario (Web, iPhone y Android)
app.post('/api/auth/avatar', requireUser, uploadAvatar.single('avatar'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: 'Sube una imagen PNG, JPG o WEBP para tu foto de perfil.' });
    const avatarUrl = `/api/avatars/${encodeURIComponent(path.basename(req.file.path))}`;
    const user = userStore.updateUserAvatar(req.actor.user.id, avatarUrl);
    return res.json({ ok: true, avatarUrl, user });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/avatars/:file', (req, res) => {
  const safe = path.basename(String(req.params.file || ''));
  const full = path.join(AVATARS_DIR, safe);
  if (!fs.existsSync(full)) return res.status(404).end();
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.sendFile(full);
});

// Flujo Google Sign-In móvil vía navegador oficial (100% inmune a errores SHA-1 / ApiException 10 en APK Android)
const mobileGoogleAuthSessions = new Map();
function pruneMobileGoogleSessions() {
  const now = Date.now();
  for (const [k, v] of mobileGoogleAuthSessions.entries()) {
    if (now - Number(v.createdAt || 0) > 5 * 60 * 1000) mobileGoogleAuthSessions.delete(k);
  }
}

app.get('/mobile-google-auth', (req, res) => {
  pruneMobileGoogleSessions();
  const sessionId = String(req.query.session || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const primaryGoogle = GOOGLE_CLIENT_ID.split(',').map((s) => s.trim()).filter(Boolean)[0] || '';
  if (!primaryGoogle) {
    return res.status(503).send('Google Sign-In no configurado en el servidor.');
  }
  const safeSess = JSON.stringify(sessionId);
  const safeCid = JSON.stringify(primaryGoogle);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.send(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Iniciar sesión con Google · Trimix</title>
  <script src="https://accounts.google.com/gsi/client" async defer></script>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:linear-gradient(155deg,#fff5fa 0%,#f5f3ff 100%);color:#111827;padding:24px;box-sizing:border-box;}
    .card{max-width:420px;width:100%;background:#fff;border-radius:24px;padding:30px 24px;text-align:center;box-shadow:0 20px 50px rgba(236,72,153,.14);}
    h1{margin:12px 0 8px;font-size:22px;} p{margin:0 0 22px;color:#475569;font-size:14px;line-height:1.45;}
    #gBtnWrap{display:flex;justify-content:center;min-height:48px;} #status{margin-top:16px;font-size:13.5px;font-weight:600;color:#db2777;}
    .back-btn{display:none;margin-top:16px;padding:12px 24px;border-radius:999px;background:#111827;color:#fff;text-decoration:none;font-weight:700;font-size:14px;}
  </style></head><body><div class="card">
    <img src="/assets/trimix-symbol.png" width="54" height="54" alt="Trimix"/>
    <h1>Continuar con Google</h1>
    <p>Elige tu cuenta de Google para entrar automáticamente a tu app <strong>Trimix</strong>.</p>
    <div id="gBtnWrap"></div>
    <div id="status"></div>
    <a id="backBtn" class="back-btn" href="trimix://oauth">Volver a la app Trimix</a>
  </div><script>
    const SESSION_ID = ${safeSess};
    const CLIENT_ID = ${safeCid};
    async function handleCred(resp) {
      const st = document.getElementById('status');
      st.textContent = 'Validando tu cuenta...';
      try {
        const r = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: resp.credential })
        });
        const data = await r.json();
        if (!r.ok || !data.ok || !data.token) throw new Error(data.error || 'No se pudo iniciar sesión.');
        if (SESSION_ID) {
          await fetch('/api/auth/mobile-session/' + encodeURIComponent(SESSION_ID), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: data.token, user: data.user })
          });
        }
        st.textContent = '¡Listo! Volviendo a Trimix...';
        const deepUrl = 'trimix://oauth?authToken=' + encodeURIComponent(data.token);
        const btn = document.getElementById('backBtn');
        btn.href = deepUrl;
        btn.style.display = 'inline-block';
        window.location.href = deepUrl;
      } catch (e) {
        st.textContent = e.message || 'Error al iniciar sesión con Google.';
      }
    }
    window.addEventListener('load', () => {
      const tryInit = () => {
        if (!window.google?.accounts?.id) return setTimeout(tryInit, 150);
        window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: handleCred, ux_mode: 'popup' });
        window.google.accounts.id.renderButton(document.getElementById('gBtnWrap'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 290 });
      };
      tryInit();
    });
  </script></body></html>`);
});

app.post('/api/auth/mobile-session/:sessionId', (req, res) => {
  pruneMobileGoogleSessions();
  const sid = String(req.params.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const tok = String(req.body?.token || '').trim();
  if (!sid || !tok || !userStore.verifyToken(tok)) {
    return res.status(400).json({ ok: false, error: 'Sesión inválida.' });
  }
  mobileGoogleAuthSessions.set(sid, { token: tok, createdAt: Date.now() });
  return res.json({ ok: true });
});

app.get('/api/auth/mobile-session/:sessionId', (req, res) => {
  pruneMobileGoogleSessions();
  const sid = String(req.params.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const hit = mobileGoogleAuthSessions.get(sid);
  if (!hit) return res.json({ ok: true, ready: false });
  mobileGoogleAuthSessions.delete(sid);
  return res.json({ ok: true, ready: true, token: hit.token });
});

function handleDeleteAccount(req, res) {
  userStore.deleteUserAccount(req.actor.user.id);
  res.json({ ok: true, message: 'Tu cuenta Trimix ha sido eliminada.' });
}
app.delete('/api/auth/account', requireUser, handleDeleteAccount);
app.post('/api/auth/delete-account', requireUser, handleDeleteAccount);

// Planes y Suscripciones Mercado Pago Chile
app.get('/api/plans', (_req, res) => {
  res.json({
    ok: true,
    trialDays: 10,
    requiresCardForTrial: true,
    plans: listPlans(),
    mercadoPagoEnabled: Boolean(MP_ACCESS_TOKEN)
  });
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
        error: 'Pasarela Mercado Pago pendiente de activaciÃ³n en el servidor.'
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
    reason: 'SuscripciÃ³n cancelada por el usuario.'
  });
  return res.json({ ok: true, user: updated, message: 'RenovaciÃ³n automÃ¡tica cancelada.' });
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

// CatÃ¡logo de Ã¡ngulos de contenido ("Â¿De quÃ© quieres que hable el contenido?")
app.get('/api/content-angles', (_req, res) => {
  res.json({ ok: true, options: CONTENT_ANGLE_OPTIONS });
});

app.get('/api/reel-styles', (_req, res) => {
  const { REEL_STYLE_OPTIONS, REEL_PACE_OPTIONS, REEL_DURATION_OPTIONS, REEL_AUDIO_OPTIONS } = require('./creative/reelDirector');
  res.json({
    ok: true,
    styles: REEL_STYLE_OPTIONS,
    paces: REEL_PACE_OPTIONS,
    durations: REEL_DURATION_OPTIONS,
    audioModes: REEL_AUDIO_OPTIONS,
    colorVariationModes: COLOR_VARIATION_MODES,
    colorVariationFrequencies: COLOR_VARIATION_FREQUENCIES,
    colorFillModes: COLOR_FILL_MODES,
    colorPalettesCount: CURATED_RANDOM_PALETTES.length
  });
});

// Catálogo de Plantillas HTML+Canvas 3D Pro (100% Gratis vía Playwright) + Mis Plantillas por página
app.get('/api/templates', (req, res) => {
  const actor = resolveActor(req);
  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim();
  const brandId = String(req.query.brandId || '').trim() || null;
  const templates = listTemplates({ category, q, ownerId: actor.ownerId, brandId }).map((t) => ({
    ...t,
    textSlots: inspectTemplateTextSlots(t)
  }));
  res.json({
    ok: true,
    total: templates.length,
    aiEngine: {
      provider: 'html_playwright_free',
      enabled: true,
      primaryModel: 'Trimix HTML Pro 3D (100% Gratis)',
      templatesCount: listTemplates({ ownerId: 'guest' }).length
    },
    categories: listCategories(actor.ownerId, brandId),
    templates
  });
});

app.get('/api/templates/:templateId/text-slots', (req, res) => {
  const actor = resolveActor(req);
  const tpl = getTemplateById(req.params.templateId, actor.ownerId) || getTemplateById(req.params.templateId, null);
  if (!tpl) return res.status(404).json({ ok: false, error: 'Plantilla no encontrada' });
  const brandId = String(req.query.brandId || '').trim();
  const brand = !actor.isGuest && brandId ? getBrand(brandId, actor.ownerId) : null;
  const firstProd = Array.isArray(brand?.products) && brand.products.length ? brand.products[0] : null;
  const slots = inspectTemplateTextSlots(tpl, {
    hasPrice: true,
    hasProductImage: Boolean(firstProd?.imageUrl)
  });
  return res.json({ ok: true, templateId: tpl.id, templateName: tpl.name, slots });
});

app.post('/api/templates/custom', uploadTemplateRef.single('image'), async (req, res) => {
  try {
    const actor = resolveActor(req);
    if (!req.file) return res.status(400).json({ ok: false, error: 'Sube una imagen de referencia (PNG, JPG o WEBP).' });
    const brandId = String(req.body?.brandId || '').trim();
    const tpl = await createCustomTemplateFromImage({
      ownerId: actor.ownerId,
      brandId,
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
        layoutStyle: tpl.layoutStyle || '3d_glow_stage',
        badge: tpl.badge,
        tagline: tpl.tagline,
        dark: tpl.dark,
        isCustom: true,
        convertedPro: true,
        isHtmlTemplate: true,
        referenceImageUrl: tpl.referenceImageUrl,
        convertedThumbUrl: tpl.convertedThumbUrl || tpl.referenceImageUrl,
        aiStyleGuide: tpl.aiStyleGuide || null,
        colors: tpl.colors,
        thumbStoryUrl: tpl.convertedThumbUrl || tpl.referenceImageUrl,
        thumbFeedUrl: tpl.convertedThumbUrl || tpl.referenceImageUrl
      }
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.patch('/api/templates/custom/:templateId', (req, res) => {
  try {
    const actor = resolveActor(req);
    const updated = renameCustomTemplate(req.params.templateId, actor.ownerId, req.body?.name);
    if (!updated) return res.status(404).json({ ok: false, error: 'Plantilla personalizada no encontrada.' });
    res.json({ ok: true, template: updated });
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

async function buildLivePreviewHtmlForRequest(req, tpl) {
  const actor = resolveActor(req);
  const format = req.query.format === 'feed' ? 'feed' : 'story';

  let brand = null;
  if (actor.isGuest) {
    // Visitante sin iniciar sesión: JAMÁS mostrar datos de otra cuenta ni páginas guardadas
    brand = {
      id: 'guest-preview',
      name: 'Tu Negocio',
      website: '',
      whatsapp: '',
      logoUrl: '/assets/trimix-symbol.png',
      logoCustom: false,
      flyerStyleConfig: { logoVariant: 'auto', logoScale: 1.0, fontScale: 1.0 },
      products: []
    };
  } else {
    const mine = listBrands(actor.ownerId);
    const reqBrandId = String(req.query.brandId || '').trim();
    brand = (reqBrandId ? getBrand(reqBrandId, actor.ownerId) : null) || mine[0];
  }

  // Overrides opcionales en tiempo real desde la pestaña de Diseño (Web, iOS y Android)
  const fsc = {
    ...(brand?.flyerStyleConfig || {}),
    textSizes: { ...(brand?.flyerStyleConfig?.textSizes || {}) },
    colorVariation: { ...(brand?.flyerStyleConfig?.colorVariation || {}) },
    productImageConfig: { ...(brand?.flyerStyleConfig?.productImageConfig || {}) }
  };
  if (req.query.logoVariant) fsc.logoVariant = String(req.query.logoVariant);
  if (req.query.logoScale !== undefined && Number.isFinite(Number(req.query.logoScale))) fsc.logoScale = Number(req.query.logoScale);
  if (req.query.fontScale !== undefined && Number.isFinite(Number(req.query.fontScale))) fsc.fontScale = Number(req.query.fontScale);
  if (req.query.textSizes) {
    try {
      const parsedTs = JSON.parse(String(req.query.textSizes));
      if (parsedTs && typeof parsedTs === 'object') {
        fsc.textSizes = { ...fsc.textSizes, ...parsedTs };
      }
    } catch {}
  }
  if (req.query.colorMode) fsc.colorVariation.mode = String(req.query.colorMode);
  if (req.query.colorFreq) fsc.colorVariation.frequency = String(req.query.colorFreq);
  if (req.query.colorFill) fsc.colorVariation.fillMode = String(req.query.colorFill);
  if (req.query.gradColors) {
    const rawCols = String(req.query.gradColors).split(',').map((s) => s.trim()).filter(Boolean);
    if (rawCols.length) fsc.colorVariation.gradientColors = ensureAtLeastTwoGradientColors(rawCols);
  }
  if (req.query.prodImgX !== undefined && Number.isFinite(Number(req.query.prodImgX))) fsc.productImageConfig.posX = Number(req.query.prodImgX);
  if (req.query.prodImgY !== undefined && Number.isFinite(Number(req.query.prodImgY))) fsc.productImageConfig.posY = Number(req.query.prodImgY);
  if (req.query.prodImgSizePct !== undefined && Number.isFinite(Number(req.query.prodImgSizePct))) fsc.productImageConfig.sizePct = Number(req.query.prodImgSizePct);
  if (req.query.prodImgFrameMode) fsc.productImageConfig.frameMode = String(req.query.prodImgFrameMode);
  if (req.query.prodImgWrapMode) fsc.productImageConfig.wrapMode = String(req.query.prodImgWrapMode);
  if (req.query.prodImgBorderWidth !== undefined && Number.isFinite(Number(req.query.prodImgBorderWidth))) fsc.productImageConfig.borderWidth = Number(req.query.prodImgBorderWidth);
  if (req.query.prodImgBorderRadius !== undefined && Number.isFinite(Number(req.query.prodImgBorderRadius))) fsc.productImageConfig.borderRadius = Number(req.query.prodImgBorderRadius);
  if (req.query.prodImgBorderColor) fsc.productImageConfig.borderColor = String(req.query.prodImgBorderColor);
  if (req.query.prodImgSize) fsc.productImageConfig.size = String(req.query.prodImgSize);
  if (req.query.prodImgFrame) fsc.productImageConfig.frame = String(req.query.prodImgFrame);
  fsc.productImageConfig = normalizeProductImageConfig(fsc.productImageConfig, {}, format !== 'feed');

  const effectiveBrand = { ...brand, flyerStyleConfig: fsc };

  const resolveEffectiveBrandLogo = async (b, isDarkTpl) => {
    const variant = String(b?.flyerStyleConfig?.logoVariant || 'auto').toLowerCase();
    if (variant === 'none') return '';
    const lightSrc = b?.logoLightCustom && b?.logoLightUrl ? b.logoLightUrl : (b?.logoCustom && b?.logoUrl ? b.logoUrl : '');
    const darkSrc = b?.logoDarkCustom && b?.logoDarkUrl ? b.logoDarkUrl : '';
    let chosen = '';
    if (variant === 'light') chosen = lightSrc || darkSrc;
    else if (variant === 'dark') chosen = darkSrc || lightSrc;
    else chosen = isDarkTpl ? (darkSrc || lightSrc) : (lightSrc || darkSrc);
    if (!chosen || chosen === '/assets/trimix-symbol.png') return '';
    return resolveLogoDataUri(chosen);
  };

  const logoDataUri = await resolveEffectiveBrandLogo(effectiveBrand, tpl.dark !== false);
  const allProds = Array.isArray(effectiveBrand?.products) ? effectiveBrand.products : [];
  const rawDayOffset = Number(req.query.dayOffset || 0);
  const dayOffset = Number.isFinite(rawDayOffset) && rawDayOffset >= 0 ? Math.min(31, Math.floor(rawDayOffset)) : 0;
  let previewBatch = null;
  try { previewBatch = buildDailyBatchForBrand(effectiveBrand, dayOffset); } catch {}
  const reqProdId = String(req.query.productId || '').trim();
  const requestedProd = reqProdId ? allProds.find((p) => String(p?.id || '') === reqProdId) : null;
  const activeProd = (requestedProd?.imageUrl ? requestedProd : null)
    || (previewBatch?.product?.imageUrl ? previewBatch.product : null)
    || allProds.find((p) => p?.imageUrl)
    || allProds[0]
    || null;
  const productImageDataUri = activeProd?.imageUrl ? await resolveLogoDataUri(activeProd.imageUrl) : '';
  const seedSalt = Number(req.query.seedSalt || 0);
  const rawSlideIdx = Number(req.query.slideIndex || 0);
  const slideIndex = Number.isFinite(rawSlideIdx) && rawSlideIdx >= 0 ? Math.floor(rawSlideIdx) : 0;
  // Aplicar plan personalizado del día (si existe en calendarConfig.dayPlans[dateKey])
  const previewDateKey = getLocalDateKey(effectiveBrand?.schedule?.timezone || 'America/Santiago', dayOffset);
  const dayPlanForPreview = (previewDateKey && effectiveBrand?.calendarConfig?.dayPlans && effectiveBrand.calendarConfig.dayPlans[previewDateKey])
    ? effectiveBrand.calendarConfig.dayPlans[previewDateKey]
    : null;
  const dayCopySlot = dayPlanForPreview?.copyDraft
    ? (format === 'feed'
        ? dayPlanForPreview.copyDraft.feed
        : (Array.isArray(dayPlanForPreview.copyDraft.stories) ? dayPlanForPreview.copyDraft.stories[slideIndex] : null))
    : null;
  const topicOverride = dayCopySlot && typeof dayCopySlot === 'object' ? { ...dayCopySlot } : {};
  if (typeof req.query.overrideTag === 'string' && req.query.overrideTag.trim()) topicOverride.tag = req.query.overrideTag.trim();
  if (typeof req.query.overrideHeadline === 'string' && req.query.overrideHeadline.trim()) topicOverride.headline = req.query.overrideHeadline.trim();
  if (typeof req.query.overrideAccent === 'string') topicOverride.accent = req.query.overrideAccent;
  if (typeof req.query.overrideDetail === 'string' && req.query.overrideDetail.trim()) topicOverride.detailDescription = req.query.overrideDetail.trim();
  if (typeof req.query.overrideCta === 'string' && req.query.overrideCta.trim()) topicOverride.ctaLabel = req.query.overrideCta.trim();
  const hasTopicOverride = Object.keys(topicOverride).length > 0;
  const html = buildTemplateInfoPreviewHtml(
    effectiveBrand,
    tpl,
    format,
    logoDataUri,
    productImageDataUri,
    {
      seedSalt,
      slideIndex,
      dayOffset,
      productImageConfig: fsc.productImageConfig,
      ...(hasTopicOverride ? { topicOverride } : {})
    }
  );
  return { html, format };
}

// Pool ligero de Chromium compartido para renders rápidos de vista previa en vivo (iOS / Android)
let livePreviewBrowser = null;
let livePreviewIdleTimer = null;
let livePreviewQueue = Promise.resolve();

async function renderLivePreviewJpegBuffer(html, format = 'story') {
  const { chromium } = require('playwright-core');
  const task = async () => {
    if (livePreviewIdleTimer) {
      clearTimeout(livePreviewIdleTimer);
      livePreviewIdleTimer = null;
    }
    if (!livePreviewBrowser || !livePreviewBrowser.isConnected()) {
      const execPath = detectChromiumExecutable();
      livePreviewBrowser = await chromium.launch({
        headless: true,
        ...(execPath ? { executablePath: execPath } : {}),
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
      });
    }
    const page = await livePreviewBrowser.newPage({
      viewport: { width: 1080, height: format === 'feed' ? 1080 : 1920 },
      deviceScaleFactor: 0.45
    });
    try {
      await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.evaluate(async () => {
        const t0 = Date.now();
        while (!(window.__TRIMIX_3D_READY__ && window.__TRIMIX_FIT_READY__) && Date.now() - t0 < 2200) {
          await new Promise((r) => setTimeout(r, 30));
        }
        if (document.fonts && document.fonts.ready) {
          await Promise.race([document.fonts.ready.catch(() => {}), new Promise((r) => setTimeout(r, 800))]);
        }
        await Promise.all(
          Array.from(document.images || []).map((img) => (
            img.complete && img.naturalWidth > 0
              ? (typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve())
              : new Promise((res) => {
                  img.addEventListener('load', () => res(), { once: true });
                  img.addEventListener('error', () => res(), { once: true });
                  setTimeout(res, 1500);
                })
          ))
        ).catch(() => {});
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      return await page.screenshot({ type: 'jpeg', quality: 82 });
    } finally {
      await page.close().catch(() => {});
      livePreviewIdleTimer = setTimeout(() => {
        if (livePreviewBrowser) {
          livePreviewBrowser.close().catch(() => {});
          livePreviewBrowser = null;
        }
      }, 45000);
    }
  };
  const next = livePreviewQueue.then(task, task);
  livePreviewQueue = next.catch(() => {});
  return next;
}

app.get('/api/templates/:templateId/preview', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const tpl = getTemplateById(req.params.templateId, actor.ownerId) || getTemplateById(req.params.templateId, null);
    if (!tpl) return res.status(404).send('Plantilla no encontrada');
    const { html } = await buildLivePreviewHtmlForRequest(req, tpl);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(html);
  } catch (err) {
    return res.status(500).send(String(err.message || 'Error generando vista previa'));
  }
});

app.get('/api/templates/:templateId/preview-image', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const tpl = getTemplateById(req.params.templateId, actor.ownerId) || getTemplateById(req.params.templateId, null);
    if (!tpl) return res.status(404).json({ ok: false, error: 'Plantilla no encontrada' });
    const { html, format } = await buildLivePreviewHtmlForRequest(req, tpl);
    const jpegBuf = await renderLivePreviewJpegBuffer(html, format);
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(jpegBuf);
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err.message || 'Error renderizando vista previa en vivo') });
  }
});

// Analizador profundo de perfil, web, PDFs y catÃ¡logo de productos (guardado exclusivamente en esta pÃ¡gina)
app.post('/api/analyzer', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brandId = req.body?.brandId || listBrands(actor.ownerId)[0]?.id;
    const existing = getBrand(brandId, actor.ownerId);
    const useWeb = req.body?.useWeb !== false;
    const analysis = await analyzeConnectedPage({
      ...(req.body || {}),
      brandId,
      existingBrand: existing,
      usePlaywright: useWeb
    });
    const a = analysis.analyzed;
    const keepCustomLogo = Boolean(existing?.logoCustom && existing?.logoUrl);
    const nextLogoUrl = keepCustomLogo
      ? existing.logoUrl
      : (a.logoUrl || existing?.logoUrl || '/assets/trimix-symbol.png');
    const prevCal = existing?.calendarConfig || {};
    const nextCal = {
      ...prevCal,
      startDate: prevCal.startDate || getLocalDateKey(existing?.schedule?.timezone || 'America/Santiago', 0)
    };
    const typedSourceUrl = String(req.body?.sourceUrl || '').trim();
    const savedBase = upsertBrand({
      id: brandId,
      name: a.name,
      uniqueBadge: a.uniqueBadge,
      shortBadge: a.shortBadge,
      pillWin: a.pillWin,
      website: a.website,
      whatsapp: a.whatsapp,
      analysisSourceUrl: typedSourceUrl || existing?.analysisSourceUrl || a.website || '',
      analysisOptions: {
        useWeb,
        usePdf: req.body?.usePdf !== undefined ? Boolean(req.body.usePdf) : (existing?.analysisOptions?.usePdf !== false)
      },
      logoUrl: nextLogoUrl,
      logoCustom: keepCustomLogo,
      palette: a.palette,
      templateCategory: a.templateCategory,
      storyTemplateId: existing?.storyTemplateId && existing.storyTemplateId !== 'ai-auto' ? existing.storyTemplateId : 'glass-pink',
      feedTemplateId: existing?.feedTemplateId && existing.feedTemplateId !== 'ai-auto' ? existing.feedTemplateId : 'glass-pink',
      customTopic: req.body?.customTopic !== undefined ? String(req.body.customTopic || '').trim() : (existing?.customTopic || ''),
      contentAngles: sanitizeContentAngles(req.body?.contentAngles || existing?.contentAngles || a.contentAngles),
      contentCustomPrompt: req.body?.contentCustomPrompt !== undefined ? String(req.body.contentCustomPrompt || '') : (existing?.contentCustomPrompt || ''),
      businessDocs: existing?.businessDocs || [],
      calendarConfig: nextCal,
      products: a.products || [],
      deepProfile: a.deepProfile,
      topics: a.topics
    }, actor.ownerId);
    const saved = upsertBrand({
      id: savedBase.id,
      factoryDefaults: buildFactoryDefaultsSnapshot(savedBase, useWeb ? 'analyzer' : 'pdf')
    }, actor.ownerId);
    res.json({
      ok: true,
      analyzed: a,
      brand: sanitizeBrandForClient(saved, !actor.isGuest),
      calendar: buildProductCalendar(saved, 14)
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Helper para ocultar rutas internas del servidor al devolver la base de conocimiento PDF de una pÃ¡gina
function sanitizeBrandForClient(b, includeOwnerHandles = false) {
  if (!b) return b;
  const docs = Array.isArray(b.businessDocs)
    ? b.businessDocs.map(({ storedPath, ...rest }) => rest)
    : [];
  const credentials = getBrandCredentialSummary(b.id, { includeOwnerHandles });
  const hydratedMetaPageId = String(credentials?.facebook?.oauthPageId || b.metaPageId || '').trim();
  const matchedOAuthPage = hydratedMetaPageId && Array.isArray(credentials?.facebook?.oauthPages)
    ? credentials.facebook.oauthPages.find((p) => String(p.id) === hydratedMetaPageId)
    : null;
  const hydratedPortfolio = String(
    credentials?.facebook?.oauthPortfolioName ||
    matchedOAuthPage?.portfolioName ||
    b.metaPortfolioName ||
    ''
  ).trim();
  return {
    ...b,
    metaPageId: hydratedMetaPageId,
    metaPortfolioName: hydratedPortfolio,
    businessDocs: docs,
    calendar: buildProductCalendar(b, 30),
    chatbot: sanitizeChatbotForClient(b.chatbot),
    adsConfig: sanitizeAdsConfig(b.adsConfig),
    credentials
  };
}

// Marcas del usuario (cada pÃ¡gina con su propia configuraciÃ³n aislada: logo, horario, PDFs, productos y calendario)
app.get('/api/brands', (req, res) => {
  const actor = resolveActor(req);
  const brands = listBrands(actor.ownerId).map((b) => sanitizeBrandForClient(b, !actor.isGuest));
  res.json({ ok: true, brands, plan: getPlan(actor.user.planId, actor.user), aiAnalyzer: getAiAnalyzerStatus() });
});

function syncBrandIdentityFromMetaOAuth(brandId, ownerId, { forceRename = false, triggerAutoAnalyze = true } = {}) {
  const brand = getBrand(brandId, ownerId || null);
  if (!brand) return null;
  const resolvedOwner = brand.ownerId || ownerId || 'guest';
  const summary = getBrandCredentialSummary(brand.id, { includeOwnerHandles: true });
  const fbPageId = String(summary?.facebook?.oauthPageId || '').trim();
  const fbName = String(summary?.facebook?.oauthPageName || '').trim();
  const fbPortfolio = String(summary?.facebook?.oauthPortfolioName || '').trim();
  const igUser = String(summary?.instagram?.oauthUsername || '').trim();
  const isDefaultName = !brand.name || ['Tu Marca Aquí', 'Tu Marca AquÃ­', 'Mi Marca', 'Mi Página'].includes(String(brand.name).trim());
  const nextName = (forceRename || isDefaultName) && (fbName || igUser)
    ? (fbName || igUser.replace(/^@/, ''))
    : brand.name;

  const changedPage = Boolean(
    forceRename &&
    ((fbPageId && brand.metaPageId && brand.metaPageId !== fbPageId) ||
     (fbName && brand.deepProfile?.facebookName && brand.deepProfile.facebookName !== fbName))
  );
  const patch = {
    id: brand.id,
    name: nextName,
    ...(fbPageId ? { metaPageId: fbPageId } : {}),
    ...(fbPortfolio ? { metaPortfolioName: fbPortfolio } : {})
  };
  if (changedPage) {
    // Al cambiar de PÃ¡gina de Facebook dentro del mismo espacio, limpiar productos detectados de la pÃ¡gina anterior (mantener PDFs/manuales)
    patch.products = (Array.isArray(brand.products) ? brand.products : []).filter((p) => p && (p.source === 'manual' || p.source === 'pdf_catalog'));
    patch.deepProfile = null;
  }
  const draft = { ...brand, ...patch };
  const batch = buildDailyBatchForBrand(draft, 0);
  patch.topics = batch?.storyTopics?.length ? batch.storyTopics : buildBrandGroundedTopics(draft);
  const updated = upsertBrand(patch, resolvedOwner);

  const needsAutoAnalyze = triggerAutoAnalyze && (
    changedPage ||
    !Array.isArray(updated.products) ||
    updated.products.length === 0 ||
    !updated.deepProfile?.analyzedAt
  );
  if (needsAutoAnalyze) {
    setImmediate(async () => {
      try {
        const freshBrand = getBrand(updated.id, resolvedOwner);
        if (!freshBrand) return;
        const analysis = await analyzeConnectedPage({
          brandId: freshBrand.id,
          existingBrand: freshBrand,
          businessName: fbName || freshBrand.name,
          platform: summary?.instagram?.oauthConnected ? 'instagram' : 'facebook',
          handle: igUser,
          usePlaywright: true
        });
        const a = analysis?.analyzed;
        if (!a) return;
        const latest = getBrand(updated.id, resolvedOwner) || freshBrand;
        const keepCustomLogo = Boolean(latest.logoCustom && latest.logoUrl);
        upsertBrand({
          id: latest.id,
          name: a.name || latest.name,
          uniqueBadge: a.uniqueBadge,
          shortBadge: a.shortBadge,
          pillWin: a.pillWin,
          website: a.website || latest.website,
          whatsapp: a.whatsapp || latest.whatsapp,
          logoUrl: keepCustomLogo ? latest.logoUrl : (a.logoUrl || latest.logoUrl),
          logoCustom: keepCustomLogo,
          palette: a.palette || latest.palette,
          products: Array.isArray(a.products) && a.products.length ? a.products : latest.products,
          deepProfile: a.deepProfile,
          topics: Array.isArray(a.topics) && a.topics.length ? a.topics : latest.topics
        }, resolvedOwner);
      } catch {}
    });
  }
  return updated;
}

app.post('/api/brands', (req, res) => {
  try {
    const actor = resolveActor(req);
    const payload = { ...(req.body || {}) };
    if (payload.contentAngles !== undefined) {
      payload.contentAngles = sanitizeContentAngles(payload.contentAngles);
    }
    if (payload.website !== undefined) {
      payload.website = cleanBrandDomain(payload.website);
    }
    if (payload.whatsapp !== undefined) {
      payload.whatsapp = cleanBrandWhatsapp(payload.whatsapp);
    }
    const existing = payload.id ? getBrand(payload.id, actor.ownerId) : null;
    const touchesContent = ['name', 'website', 'whatsapp', 'topicMode', 'customScope', 'customTopic', 'dailyCustomTopics', 'contentAngles', 'contentCustomPrompt', 'products']
      .some((k) => payload[k] !== undefined);
    if (touchesContent && !Array.isArray(payload.topics)) {
      const draft = { ...(existing || {}), ...payload };
      const batch = buildDailyBatchForBrand(draft, 0);
      payload.topics = batch?.storyTopics?.length ? batch.storyTopics : buildBrandGroundedTopics(draft);
    }
    const saved = upsertBrand(payload, actor.ownerId);
    res.json({
      ok: true,
      brand: sanitizeBrandForClient(saved, !actor.isGuest),
      calendar: buildProductCalendar(saved, 14)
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

// Reestablecer una pestaña específica a sus valores de fábrica post-análisis (PDF / página web)
app.post('/api/brands/:brandId/reset-tab', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const tab = String(req.body?.tab || '').trim().toLowerCase();
    const patch = buildResetPatchForTab(brand, tab);
    const draft = { ...brand, ...patch };
    if (tab === 'business' || tab === 'topics') {
      const batch = buildDailyBatchForBrand(draft, 0);
      if (batch?.storyTopics?.length) patch.topics = batch.storyTopics;
      else patch.topics = buildBrandGroundedTopics(draft);
    }
    const updated = upsertBrand({ id: brand.id, ...patch }, actor.ownerId);
    return res.json({
      ok: true,
      tab,
      brand: sanitizeBrandForClient(updated, !actor.isGuest),
      calendar: buildProductCalendar(updated, 14)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

function autoIsolateAllMetaPagesForOwner({ srcBrandId, ownerId }) {
  if (!srcBrandId || !ownerId) return [];
  const dec = getDecryptedBrandCredentials(srcBrandId);
  const oFb = dec?.oauth?.facebook;
  const pages = dedupeMetaPages(Array.isArray(oFb?.pages) ? oFb.pages : []);
  if (!pages.length) return [];

  const user = ownerId === 'guest' ? null : userStore.getUserById(ownerId);
  const plan = getPlan(user?.planId || 'trial', user);
  const maxAllowed = plan.isUnlimited ? 99 : Math.max(1, Number(plan.maxBrands || 1));

  const createdOrUpdated = [];
  const seenPageIds = new Set();

  for (const p of pages) {
    const pid = String(p.id || '').trim();
    if (!pid || seenPageIds.has(pid)) continue;
    if (p.canCreateContent === false) continue;
    seenPageIds.add(pid);

    const existingBrands = listBrands(ownerId);
    const existingMatch = existingBrands.find((b) => {
      if (b.metaPageId && String(b.metaPageId) === pid) return true;
      const c = getBrandCredentialSummary(b.id, { includeOwnerHandles: true });
      return String(c?.facebook?.oauthPageId || '') === pid;
    });

    if (!existingMatch && existingBrands.length >= maxAllowed) {
      continue;
    }

    let targetBrand = null;
    try {
      targetBrand = existingMatch
        ? upsertBrand({
            id: existingMatch.id,
            name: existingMatch.name || p.name,
            metaPageId: pid,
            ...(p.portfolioName ? { metaPortfolioName: p.portfolioName } : {})
          }, ownerId)
        : upsertBrand({
            name: p.name,
            metaPageId: pid,
            metaPortfolioName: p.portfolioName || '',
            topics: buildBrandGroundedTopics({ name: p.name })
          }, ownerId);
    } catch {
      continue;
    }

    bindBrandToMetaPage(targetBrand.id, {
      sourceOAuthFb: oFb,
      chosenPage: p,
      allPages: pages
    });
    createdOrUpdated.push({
      id: targetBrand.id,
      name: targetBrand.name,
      pageId: pid,
      portfolioName: p.portfolioName || '',
      igUsername: p.igUsername || ''
    });
    syncBrandIdentityFromMetaOAuth(targetBrand.id, ownerId, { forceRename: false, triggerAutoAnalyze: true });
  }

  deduplicateOwnerBrands(ownerId);
  return createdOrUpdated;
}

// Organizador multi-página (mantenido por compatibilidad; ahora además corre automáticamente al conectar OAuth)
app.post('/api/brands/:brandId/oauth/sync-pages', (req, res) => {
  try {
    const actor = resolveActor(req);
    const srcBrand = getBrand(req.params.brandId, actor.ownerId);
    if (!srcBrand) return res.status(404).json({ ok: false, error: 'Marca origen no encontrada' });
    const synced = autoIsolateAllMetaPagesForOwner({ srcBrandId: srcBrand.id, ownerId: actor.ownerId });
    const refreshed = listBrands(actor.ownerId).map((b) => sanitizeBrandForClient(b, !actor.isGuest));
    res.json({ ok: true, synced, brands: refreshed });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/brands/:brandId/logo', uploadLogo.single('logo'), (req, res) => {
  const actor = resolveActor(req);
  const brand = getBrand(req.params.brandId, actor.ownerId);
  if (!brand) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  if (!req.file) return res.status(400).json({ ok: false, error: 'Logo requerido' });
  const variant = String(req.body?.variant || req.query?.variant || 'light').toLowerCase() === 'dark' ? 'dark' : 'light';
  const logoPublic = `/api/logos/${encodeURIComponent(path.basename(req.file.path))}`;
  const patch = variant === 'dark'
    ? {
        id: brand.id,
        logoDarkUrl: logoPublic,
        logoDarkCustom: true,
        ...(!brand.logoCustom ? { logoUrl: logoPublic, logoCustom: true } : {})
      }
    : {
        id: brand.id,
        logoUrl: logoPublic,
        logoCustom: true,
        logoLightUrl: logoPublic,
        logoLightCustom: true
      };
  const updated = upsertBrand(patch, actor.ownerId);
  res.json({
    ok: true,
    variant,
    brand: sanitizeBrandForClient(updated, !actor.isGuest),
    logoUrl: logoPublic,
    logoPath: logoPublic
  });
});

app.delete('/api/brands/:brandId/logo', (req, res) => {
  const actor = resolveActor(req);
  const brand = getBrand(req.params.brandId, actor.ownerId);
  if (!brand) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  const variant = String(req.query?.variant || req.body?.variant || 'all').toLowerCase();
  let patch;
  if (variant === 'dark') {
    patch = { id: brand.id, logoDarkUrl: '', logoDarkCustom: false };
  } else if (variant === 'light') {
    patch = {
      id: brand.id,
      logoLightUrl: '',
      logoLightCustom: false,
      logoUrl: brand.logoDarkCustom && brand.logoDarkUrl ? brand.logoDarkUrl : '/assets/trimix-symbol.png',
      logoCustom: Boolean(brand.logoDarkCustom && brand.logoDarkUrl)
    };
  } else {
    patch = {
      id: brand.id,
      logoUrl: '/assets/trimix-symbol.png',
      logoCustom: false,
      logoLightUrl: '',
      logoLightCustom: false,
      logoDarkUrl: '',
      logoDarkCustom: false
    };
  }
  const updated = upsertBrand(patch, actor.ownerId);
  res.json({
    ok: true,
    brand: sanitizeBrandForClient(updated, !actor.isGuest)
  });
});

// Documentos PDF de base de conocimiento exclusiva por pÃ¡gina (analizados con IA + tabla espacial)
function applyPdfDocToBrand({ brand, ownerId, parsedDoc, replaceDocId = null }) {
  const docRecord = {
    id: parsedDoc.id,
    brandId: brand.id,
    fileName: parsedDoc.fileName,
    storedFileName: parsedDoc.storedFileName || '',
    numPages: parsedDoc.numPages,
    textLength: parsedDoc.textLength,
    uploadedAt: parsedDoc.uploadedAt,
    analysisEngine: parsedDoc.analysisEngine || 'spatial_table_parser',
    aiModel: parsedDoc.aiModel || '',
    businessName: parsedDoc.businessName || '',
    businessSummary: parsedDoc.businessSummary || '',
    tone: parsedDoc.tone || '',
    uniqueValueProps: Array.isArray(parsedDoc.uniqueValueProps) ? parsedDoc.uniqueValueProps : [],
    rawTextExcerpt: parsedDoc.rawTextExcerpt || '',
    detectedWebsite: parsedDoc.detectedWebsite || '',
    detectedWhatsapp: parsedDoc.detectedWhatsapp || '',
    offers: Array.isArray(parsedDoc.offers) ? parsedDoc.offers : [],
    themes: Array.isArray(parsedDoc.themes) ? parsedDoc.themes : [],
    faqs: Array.isArray(parsedDoc.faqs) ? parsedDoc.faqs : [],
    productsCount: Array.isArray(parsedDoc.products) ? parsedDoc.products.length : 0,
    products: Array.isArray(parsedDoc.products) ? parsedDoc.products : []
  };

  const prevDocs = Array.isArray(brand.businessDocs) ? brand.businessDocs : [];
  // Si se re-sube un PDF con el mismo nombre o se re-analiza el mismo docId, reemplazar limpio para no arrastrar productos viejos mal leídos
  const replacedIds = new Set();
  if (replaceDocId) replacedIds.add(replaceDocId);
  for (const d of prevDocs) {
    if (d.id === docRecord.id || (d.fileName && d.fileName.toLowerCase() === docRecord.fileName.toLowerCase())) {
      replacedIds.add(d.id);
      if (d.storedFileName && d.storedFileName !== docRecord.storedFileName) {
        const oldPath = path.join(BRAND_PDFS_DIR, path.basename(d.storedFileName));
        if (fs.existsSync(oldPath)) try { fs.unlinkSync(oldPath); } catch {}
      }
    }
  }

  const keptDocs = prevDocs.filter((d) => !replacedIds.has(d.id));
  const nextDocs = [docRecord, ...keptDocs].slice(0, 12);

  // Conservar productos manuales y de otros documentos/fuentes; reemplazar los del PDF anterior reemplazado
  const prevProducts = (Array.isArray(brand.products) ? brand.products : []).filter(
    (p) => !(p && p.source === 'pdf_catalog' && (
      replacedIds.has(p.sourceDocId) ||
      (p.sourceFile && docRecord.fileName && p.sourceFile.toLowerCase() === docRecord.fileName.toLowerCase())
    ))
  );
  const byKey = new Map();
  const normKey = (name) => String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  for (const p of prevProducts) {
    const k = normKey(p.name);
    if (k) byKey.set(k, { ...p });
  }
  let addedCount = 0;
  const mergedList = [...byKey.values()];
  for (const pdfP of docRecord.products) {
    const k = normKey(pdfP.name);
    if (!k) continue;
    if (byKey.has(k)) {
      const ex = byKey.get(k);
      ex.description = pdfP.description || ex.description;
      ex.summary = pdfP.summary || ex.summary;
      if (pdfP.price) ex.price = pdfP.price;
      if (pdfP.category) ex.category = pdfP.category;
      if (Array.isArray(pdfP.features) && pdfP.features.length) {
        ex.features = [...new Set([...pdfP.features, ...(ex.features || [])])].slice(0, 4);
      }
      if (Array.isArray(pdfP.howToOrder) && pdfP.howToOrder.length) {
        ex.howToOrder = pdfP.howToOrder.slice(0, 3);
      }
      if (Array.isArray(pdfP.benefits) && pdfP.benefits.length) {
        ex.benefits = pdfP.benefits.slice(0, 3);
      }
      ex.source = 'pdf_catalog';
      ex.sourceDocId = docRecord.id;
      ex.sourceFile = docRecord.fileName;
    } else {
      const item = {
        ...pdfP,
        ctaUrl: pdfP.ctaUrl || brand.website || docRecord.detectedWebsite || ''
      };
      byKey.set(k, item);
      mergedList.push(item);
      addedCount += 1;
    }
  }

  const organizedProducts = organizeProductsByTheme(mergedList);

  const tz = brand.schedule?.timezone || 'America/Santiago';
  const nextCal = {
    ...(brand.calendarConfig || {}),
    startDate: brand.calendarConfig?.startDate || getLocalDateKey(tz, 0)
  };

  const prevDp = brand.deepProfile || {};
  const nextSources = [...new Set([
    ...(prevDp.sources || []),
    'pdf_catalog',
    ...(docRecord.analysisEngine === 'gemini_ai' || docRecord.analysisEngine === 'openai_ai' ? [docRecord.analysisEngine] : [])
  ])];
  const allThemes = [...new Set([
    ...nextDocs.flatMap((d) => Array.isArray(d.themes) ? d.themes : []),
    ...organizedProducts.map((p) => String(p.category || '').trim()).filter(Boolean),
    ...(Array.isArray(prevDp.pdfThemes) ? prevDp.pdfThemes : [])
  ])].slice(0, 16);
  const allFaqs = [
    ...nextDocs.flatMap((d) => Array.isArray(d.faqs) ? d.faqs : []),
    ...(Array.isArray(prevDp.faqs) ? prevDp.faqs : [])
  ].filter((f, idx, arr) => f && f.q && arr.findIndex((x) => x.q === f.q) === idx).slice(0, 10);
  const allSummaryParts = nextDocs.map((d) => d.businessSummary).filter(Boolean);
  const combinedSummary = allSummaryParts.length > 1
    ? allSummaryParts.slice(0, 3).join(' · ').slice(0, 460)
    : (docRecord.businessSummary || prevDp.summary || '');

  const nextDeepProfile = {
    ...prevDp,
    analyzedAt: new Date().toISOString(),
    aiEngine: docRecord.analysisEngine || prevDp.aiEngine || 'none',
    aiModel: docRecord.aiModel || prevDp.aiModel || '',
    sources: nextSources,
    pdfDocsCount: nextDocs.length,
    productsCount: organizedProducts.length,
    pdfThemes: allThemes,
    faqs: allFaqs,
    summary: combinedSummary,
    tone: docRecord.tone || prevDp.tone || '',
    offers: [...new Set([...(docRecord.offers || []), ...(prevDp.offers || [])])].slice(0, 14)
  };

  const draftBrand = {
    ...brand,
    website: cleanBrandDomain(brand.website) || cleanBrandDomain(docRecord.detectedWebsite) || '',
    whatsapp: cleanBrandWhatsapp(brand.whatsapp) || cleanBrandWhatsapp(docRecord.detectedWhatsapp) || '',
    businessDocs: nextDocs,
    products: organizedProducts,
    calendarConfig: nextCal,
    deepProfile: nextDeepProfile
  };
  const batch = buildDailyBatchForBrand(draftBrand, 0);
  const updatedBase = upsertBrand({
    id: brand.id,
    website: draftBrand.website,
    whatsapp: draftBrand.whatsapp,
    businessDocs: nextDocs,
    products: organizedProducts,
    calendarConfig: nextCal,
    deepProfile: nextDeepProfile,
    ...(batch?.storyTopics?.length ? { topics: batch.storyTopics } : {})
  }, ownerId);
  const updated = upsertBrand({
    id: updatedBase.id,
    factoryDefaults: buildFactoryDefaultsSnapshot(updatedBase, 'pdf')
  }, ownerId);

  return { docRecord, addedCount, updated };
}

app.post('/api/brands/:brandId/pdf', (req, res) => {
  uploadBrandPdf.single('pdf')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ ok: false, error: uploadErr.message || 'Error subiendo PDF.' });
    }
    try {
      const actor = resolveActor(req);
      const brand = getBrand(req.params.brandId, actor.ownerId);
      if (!brand) {
        if (req.file?.path && fs.existsSync(req.file.path)) try { fs.unlinkSync(req.file.path); } catch {}
        return res.status(404).json({ ok: false, error: 'PÃ¡gina no encontrada.' });
      }
      if (!req.file) {
        return res.status(400).json({ ok: false, error: 'Sube un archivo PDF con tus productos o descripciÃ³n del negocio.' });
      }

      const parsedDoc = await parseBusinessPdfFile(req.file.path, req.file.originalname || 'catalogo.pdf', {
        brandName: brand.name || '',
        brandWebsite: brand.website || '',
        useAi: true
      });
      const { docRecord, addedCount, updated } = applyPdfDocToBrand({
        brand,
        ownerId: actor.ownerId,
        parsedDoc
      });

      return res.status(201).json({
        ok: true,
        doc: {
          id: docRecord.id,
          fileName: docRecord.fileName,
          numPages: docRecord.numPages,
          analysisEngine: docRecord.analysisEngine,
          aiModel: docRecord.aiModel,
          productsCount: docRecord.productsCount,
          addedProductsCount: addedCount,
          businessSummary: docRecord.businessSummary,
          uploadedAt: docRecord.uploadedAt
        },
        brand: sanitizeBrandForClient(updated, !actor.isGuest),
        calendar: buildProductCalendar(updated, 14)
      });
    } catch (err) {
      if (req.file?.path && fs.existsSync(req.file.path)) try { fs.unlinkSync(req.file.path); } catch {}
      return res.status(400).json({ ok: false, error: err.message });
    }
  });
});

app.post('/api/brands/:brandId/pdf/:docId/reanalyze', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'PÃ¡gina no encontrada.' });
    const docs = Array.isArray(brand.businessDocs) ? brand.businessDocs : [];
    const target = docs.find((d) => d.id === req.params.docId);
    if (!target) return res.status(404).json({ ok: false, error: 'Documento PDF no encontrado en esta pÃ¡gina.' });

    const diskPath = target.storedFileName ? path.join(BRAND_PDFS_DIR, path.basename(target.storedFileName)) : '';
    const reparsed = await reanalyzeSavedPdfDoc(target, diskPath, {
      brandName: brand.name || '',
      brandWebsite: brand.website || '',
      useAi: true
    });
    const { docRecord, updated } = applyPdfDocToBrand({
      brand,
      ownerId: actor.ownerId,
      parsedDoc: reparsed,
      replaceDocId: target.id
    });
    return res.json({
      ok: true,
      doc: {
        id: docRecord.id,
        fileName: docRecord.fileName,
        numPages: docRecord.numPages,
        analysisEngine: docRecord.analysisEngine,
        aiModel: docRecord.aiModel,
        productsCount: docRecord.productsCount,
        businessSummary: docRecord.businessSummary,
        uploadedAt: docRecord.uploadedAt
      },
      brand: sanitizeBrandForClient(updated, !actor.isGuest),
      calendar: buildProductCalendar(updated, 14)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/brands/:brandId/pdf/:docId/download', (req, res) => {
  const actor = resolveActor(req);
  const brand = getBrand(req.params.brandId, actor.ownerId);
  if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
  const docs = Array.isArray(brand.businessDocs) ? brand.businessDocs : [];
  const target = docs.find((d) => d.id === req.params.docId);
  if (!target || !target.storedFileName) return res.status(404).json({ ok: false, error: 'Archivo PDF no disponible.' });
  const fp = path.join(BRAND_PDFS_DIR, path.basename(target.storedFileName));
  if (!fs.existsSync(fp)) return res.status(404).json({ ok: false, error: 'Archivo PDF no encontrado en disco.' });
  const disp = String(req.query.download || '') === '1' ? 'attachment' : 'inline';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${disp}; filename="${path.basename(target.fileName || 'catalogo.pdf').replace(/"/g, '')}"`);
  return res.sendFile(fp);
});

app.delete('/api/brands/:brandId/pdf/:docId', (req, res) => {
  const actor = resolveActor(req);
  const brand = getBrand(req.params.brandId, actor.ownerId);
  if (!brand) return res.status(404).json({ ok: false, error: 'PÃ¡gina no encontrada.' });
  const docs = Array.isArray(brand.businessDocs) ? brand.businessDocs : [];
  const target = docs.find((d) => d.id === req.params.docId);
  if (!target) return res.status(404).json({ ok: false, error: 'Documento PDF no encontrado.' });

  if (target.storedFileName) {
    const fp = path.join(BRAND_PDFS_DIR, path.basename(target.storedFileName));
    if (fs.existsSync(fp)) try { fs.unlinkSync(fp); } catch {}
  }

  const nextDocs = docs.filter((d) => d.id !== req.params.docId);
  const nextProducts = (Array.isArray(brand.products) ? brand.products : []).filter(
    (p) => !(p.source === 'pdf_catalog' && p.sourceDocId === req.params.docId)
  );
  const nextDeepProfile = {
    ...(brand.deepProfile || {}),
    pdfDocsCount: nextDocs.length,
    productsCount: nextProducts.length
  };
  const updated = upsertBrand({
    id: brand.id,
    businessDocs: nextDocs,
    products: nextProducts,
    deepProfile: nextDeepProfile
  }, actor.ownerId);
  res.json({
    ok: true,
    brand: { ...updated, credentials: getBrandCredentialSummary(updated.id, { includeOwnerHandles: !actor.isGuest }) },
    calendar: buildProductCalendar(updated, 14)
  });
});

// Calendario y organizador del orden diario de productos/flyers por página
app.post('/api/brands/:brandId/calendar/auto-organize', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const tz = brand.schedule?.timezone || 'America/Santiago';
    const todayKey = getLocalDateKey(tz, 0);
    const organized = organizeProductsByTheme(brand.products || []);
    const nextCal = {
      ...(brand.calendarConfig || {}),
      startDate: todayKey,
      dateOverrides: {}
    };
    const draft = { ...brand, products: organized, calendarConfig: nextCal };
    const batch = buildDailyBatchForBrand(draft, 0);
    const updated = upsertBrand({
      id: brand.id,
      products: organized,
      calendarConfig: nextCal,
      ...(batch?.storyTopics?.length ? { topics: batch.storyTopics } : {})
    }, actor.ownerId);

    return res.json({
      ok: true,
      organizedCount: organized.length,
      themes: [...new Set(organized.map((p) => p.category).filter(Boolean))],
      brand: sanitizeBrandForClient(updated, !actor.isGuest),
      calendar: buildProductCalendar(updated, 14)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/brands/:brandId/calendar', (req, res) => {
  const actor = resolveActor(req);
  const brand = getBrand(req.params.brandId, actor.ownerId);
  if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
  const days = Math.max(7, Math.min(31, Number(req.query.days || 30)));
  res.json({
    ok: true,
    brandId: brand.id,
    schedule: brand.schedule,
    calendarConfig: brand.calendarConfig,
    products: brand.products || [],
    calendar: buildProductCalendar(brand, days)
  });
});

// Contenido multimedia completo proyectado para cualquier día del calendario (Historias + Post 1:1 + Reel + Descripción)
app.get('/api/brands/:brandId/calendar/day-preview', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const rawOffset = Number(req.query.dayOffset || 0);
    const dayOffset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.min(30, Math.floor(rawOffset)) : 0;
    const cal = buildProductCalendar(brand, Math.max(dayOffset + 1, 7));
    const dayInfo = cal[dayOffset] || cal[0] || null;
    const dateKey = String(dayInfo?.date || '').trim();
    const savedDayPlan = (dateKey && brand.calendarConfig?.dayPlans && brand.calendarConfig.dayPlans[dateKey])
      ? sanitizeDayPlan(brand.calendarConfig.dayPlans[dateKey])
      : null;
    const effectiveBrand = savedDayPlan?.productId
      ? {
          ...brand,
          calendarConfig: {
            ...(brand.calendarConfig || {}),
            dateOverrides: {
              ...(brand.calendarConfig?.dateOverrides || {}),
              ...(dateKey ? { [dateKey]: savedDayPlan.productId } : {})
            }
          }
        }
      : brand;
    const rawDraft = await buildBatchCopyDraft({
      brand: effectiveBrand,
      dayOffset,
      dailyStoriesProductCount: brand.dailyStoriesProductCount || 1
    });
    const draft = applyDayPlanToDraft(rawDraft, savedDayPlan);
    const { resolveTemplateForDay } = require('./creative/templateCatalog');
    const { resolveReelStyleForDay } = require('./creative/reelDirector');
    const storyRot = resolveTemplateForDay(effectiveBrand, { format: 'story', dayOffset });
    const feedRot = resolveTemplateForDay(effectiveBrand, { format: 'feed', dayOffset });
    const reelRot = resolveReelStyleForDay(effectiveBrand, dayOffset);
    const dayStoryTplId = String(savedDayPlan?.storyTemplateId || dayInfo?.product?.preferredTemplateId || '').trim();
    const dayFeedTplId = String(savedDayPlan?.feedTemplateId || dayStoryTplId || '').trim();
    const prefStoryTpl = dayStoryTplId ? (getTemplateById(dayStoryTplId, actor.ownerId) || getTemplateById(dayStoryTplId, null)) : null;
    const prefFeedTpl = dayFeedTplId ? (getTemplateById(dayFeedTplId, actor.ownerId) || getTemplateById(dayFeedTplId, null)) : null;
    const activeStoryTpl = prefStoryTpl || storyRot.template;
    const activeFeedTpl = prefFeedTpl || feedRot.template;
    const effectiveReelStyleId = String(savedDayPlan?.reelStyle || reelRot.style || 'flyer_sync');

    return res.json({
      ok: true,
      dayOffset,
      dateKey,
      day: dayInfo,
      dayPlan: savedDayPlan,
      hasCustomDayPlan: Boolean(savedDayPlan),
      template: {
        storyId: activeStoryTpl?.id || 'glass-pink',
        storyName: activeStoryTpl?.name || 'Glass Neon Pink',
        feedId: activeFeedTpl?.id || 'glass-pink',
        feedName: activeFeedTpl?.name || 'Glass Neon Pink',
        isRotating: Boolean(!savedDayPlan?.storyTemplateId && storyRot.isRotating)
      },
      reel: {
        styleId: effectiveReelStyleId,
        styleName: savedDayPlan?.reelStyle ? effectiveReelStyleId : (reelRot.styleOption?.name || 'Sincronizado con tus Flyers'),
        durationSec: reelRot.effectiveReelConfig?.durationSec || 12,
        audioMode: reelRot.effectiveReelConfig?.audioMode || 'upbeat_pop',
        isRotating: Boolean(!savedDayPlan?.reelStyle && reelRot.isRotating)
      },
      previewUrls: {
        story1: `/api/templates/${encodeURIComponent(activeStoryTpl?.id || 'glass-pink')}/preview?format=story&slideIndex=0&dayOffset=${dayOffset}&brandId=${encodeURIComponent(brand.id)}`,
        story1Image: `/api/templates/${encodeURIComponent(activeStoryTpl?.id || 'glass-pink')}/preview-image?format=story&slideIndex=0&dayOffset=${dayOffset}&brandId=${encodeURIComponent(brand.id)}`,
        feed: `/api/templates/${encodeURIComponent(activeFeedTpl?.id || 'glass-pink')}/preview?format=feed&dayOffset=${dayOffset}&brandId=${encodeURIComponent(brand.id)}`,
        feedImage: `/api/templates/${encodeURIComponent(activeFeedTpl?.id || 'glass-pink')}/preview-image?format=feed&dayOffset=${dayOffset}&brandId=${encodeURIComponent(brand.id)}`
      },
      draft
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

// Guardar plan completo personalizado para un día concreto del calendario (producto, textos, plantilla y ajustes profundos)
app.put('/api/brands/:brandId/calendar/day-plan', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const body = req.body || {};
    const cal = buildProductCalendar(brand, 30);
    let dateKey = String(body.dateKey || '').trim();
    if (!dateKey && body.dayOffset !== undefined) {
      const idx = Math.max(0, Math.min(29, Math.floor(Number(body.dayOffset || 0))));
      dateKey = String(cal[idx]?.date || '').trim();
    }
    if (!dateKey) return res.status(400).json({ ok: false, error: 'Debes indicar la fecha o día del calendario.' });

    const cleanPlan = sanitizeDayPlan(body.dayPlan || body);
    const nextDateOverrides = { ...(brand.calendarConfig?.dateOverrides || {}) };
    if (cleanPlan.productId) nextDateOverrides[dateKey] = cleanPlan.productId;
    const nextDayPlans = {
      ...(brand.calendarConfig?.dayPlans || {}),
      [dateKey]: cleanPlan
    };
    const updated = upsertBrand({
      id: brand.id,
      calendarConfig: {
        ...(brand.calendarConfig || {}),
        dateOverrides: nextDateOverrides,
        dayPlans: nextDayPlans
      }
    }, actor.ownerId);

    return res.json({
      ok: true,
      dateKey,
      dayPlan: cleanPlan,
      brand: sanitizeBrandForClient(updated, !actor.isGuest),
      calendar: buildProductCalendar(updated, 30)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/brands/:brandId/calendar/day-plan/:dateKey', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const dateKey = String(req.params.dateKey || '').trim();
    const nextDayPlans = { ...(brand.calendarConfig?.dayPlans || {}) };
    delete nextDayPlans[dateKey];
    const updated = upsertBrand({
      id: brand.id,
      calendarConfig: {
        ...(brand.calendarConfig || {}),
        dayPlans: nextDayPlans
      }
    }, actor.ownerId);
    return res.json({
      ok: true,
      dateKey,
      brand: sanitizeBrandForClient(updated, !actor.isGuest),
      calendar: buildProductCalendar(updated, 30)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

// Analizar la filosofía de escritura, plantilla y formato de un día editado (IA gratuita / estándar gratis) y replicarla al resto del mes
app.post('/api/brands/:brandId/calendar/apply-style-to-month', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });

    const body = req.body || {};
    const cal = buildProductCalendar(brand, 30);
    const dayOffset = Math.max(0, Math.min(29, Math.floor(Number(body.dayOffset || 0))));
    const dayInfo = cal[dayOffset] || cal[0];
    const sourceDateKey = String(body.dateKey || dayInfo?.date || '').trim();
    const sourceDayPlan = sanitizeDayPlan(
      body.dayPlan || (brand.calendarConfig?.dayPlans && brand.calendarConfig.dayPlans[sourceDateKey]) || {}
    );
    const baseDraft = await buildBatchCopyDraft({
      brand,
      dayOffset,
      dailyStoriesProductCount: brand.dailyStoriesProductCount || 1
    });
    const sourceDraft = applyDayPlanToDraft(baseDraft, sourceDayPlan);
    const sourceProduct = (brand.products || []).find((p) => String(p.id) === String(sourceDayPlan.productId))
      || dayInfo?.product
      || (brand.products || [])[0]
      || { name: brand.name, price: '' };

    const result = await replicateDayPhilosophyToMonth({
      brand,
      sourceDateKey,
      sourceDayPlan,
      sourceDraft,
      sourceProduct,
      calendar: cal,
      useAi: body.useAi !== false,
      includeVisualDesign: body.includeVisualDesign !== false
    });

    // Asegurar que el día origen también quede guardado
    if (sourceDateKey) result.dayPlans[sourceDateKey] = sourceDayPlan;

    const updated = upsertBrand({
      id: brand.id,
      calendarConfig: {
        ...(brand.calendarConfig || {}),
        dayPlans: result.dayPlans
      }
    }, actor.ownerId);

    return res.json({
      ok: true,
      replicatedCount: result.replicatedCount,
      philosophy: result.philosophy,
      brand: sanitizeBrandForClient(updated, !actor.isGuest),
      calendar: buildProductCalendar(updated, 30)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/brands/:brandId/products/order', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'PÃ¡gina no encontrada.' });

    const tz = brand.schedule?.timezone || 'America/Santiago';
    const todayKey = getLocalDateKey(tz, 0);

    const prevById = new Map((Array.isArray(brand.products) ? brand.products : []).map((p) => [String(p?.id || ''), p]));
    let nextProducts = Array.isArray(brand.products) ? brand.products : [];
    if (Array.isArray(req.body?.products)) {
      nextProducts = req.body.products.map((p) => {
        const old = prevById.get(String(p?.id || ''));
        if (!old) return p;
        return {
          ...p,
          imageUrl: p.imageUrl !== undefined ? p.imageUrl : (old.imageUrl || ''),
          imageConfig: p.imageConfig !== undefined ? p.imageConfig : old.imageConfig,
          preferredTemplateId: p.preferredTemplateId !== undefined ? p.preferredTemplateId : (old.preferredTemplateId || '')
        };
      });
    } else if (Array.isArray(req.body?.productIds)) {
      const byId = new Map(nextProducts.map((p) => [String(p.id), p]));
      const ordered = [];
      for (const pid of req.body.productIds) {
        const found = byId.get(String(pid));
        if (found) {
          ordered.push(found);
          byId.delete(String(pid));
        }
      }
      for (const rest of byId.values()) ordered.push(rest);
      nextProducts = ordered;
    }

    const prevCal = brand.calendarConfig || {};
    const incomingCal = (req.body?.calendarConfig && typeof req.body.calendarConfig === 'object') ? req.body.calendarConfig : {};
    const nextCal = {
      startDate: req.body?.resetStartToday
        ? todayKey
        : (incomingCal.startDate !== undefined ? incomingCal.startDate : (prevCal.startDate || todayKey)),
      viewMode: ['week', 'two_weeks', 'month'].includes(String(incomingCal.viewMode || ''))
        ? String(incomingCal.viewMode)
        : (['week', 'two_weeks', 'month'].includes(String(prevCal.viewMode || '')) ? String(prevCal.viewMode) : 'two_weeks'),
      disabledProductIds: Array.isArray(incomingCal.disabledProductIds)
        ? incomingCal.disabledProductIds
        : (Array.isArray(prevCal.disabledProductIds) ? prevCal.disabledProductIds : []),
      dateOverrides: (incomingCal.dateOverrides && typeof incomingCal.dateOverrides === 'object')
        ? incomingCal.dateOverrides
        : (prevCal.dateOverrides || {})
    };

    const draft = { ...brand, products: nextProducts, calendarConfig: nextCal };
    const batch = buildDailyBatchForBrand(draft, 0);
    const updated = upsertBrand({
      id: brand.id,
      products: nextProducts,
      calendarConfig: nextCal,
      ...(batch?.storyTopics?.length ? { topics: batch.storyTopics } : {})
    }, actor.ownerId);

    res.json({
      ok: true,
      brand: sanitizeBrandForClient(updated, !actor.isGuest),
      calendar: buildProductCalendar(updated, 30)
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/logos/:file', (req, res) => {
  const safe = path.basename(req.params.file);
  const full = path.join(LOGOS_DIR, safe);
  if (!fs.existsSync(full)) return res.status(404).end();
  res.sendFile(full);
});

app.get('/api/product-images/:file', (req, res) => {
  const safe = path.basename(req.params.file);
  const full = path.join(PRODUCT_IMAGES_DIR, safe);
  if (!fs.existsSync(full)) return res.status(404).end();
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(full);
});

app.get('/api/flyer-customization-options', (_req, res) => {
  res.json({
    ok: true,
    productImageSizes: PRODUCT_IMAGE_SIZE_OPTIONS,
    productImagePositions: PRODUCT_IMAGE_POSITION_OPTIONS,
    productImageFrames: PRODUCT_IMAGE_FRAME_MODES,
    productImageFrameModes: PRODUCT_IMAGE_FRAME_MODES,
    productImageWrapModes: PRODUCT_IMAGE_WRAP_MODES,
    colorVariationModes: COLOR_VARIATION_MODES,
    colorVariationFrequencies: COLOR_VARIATION_FREQUENCIES,
    colorFillModes: COLOR_FILL_MODES,
    colorPalettesCount: CURATED_RANDOM_PALETTES.length,
    scheduleHours: ALLOWED_SCHEDULE_HOURS,
    allTextSlots: ALL_TEXT_SLOT_DEFS
  });
});

async function convertUploadedImageIfHeic(filePath, originalName = '') {
  let finalPath = filePath;
  try {
    const head = fs.readFileSync(finalPath).subarray(0, 32).toString('latin1');
    const isHeic = /ftyp(?:heic|heix|hevc|hevx|mif1|msf1)/i.test(head) || /\.heic$|\.heif$/i.test(String(originalName || ''));
    if (isHeic) {
      const { execFile } = require('node:child_process');
      const { detectFfmpegPath } = require('./creative/trimixRenderer');
      const jpgOut = finalPath.replace(/\.[^.]+$/, '') + '-conv.jpg';
      await new Promise((resolve, reject) => {
        execFile(detectFfmpegPath(), ['-y', '-i', finalPath, '-frames:v', '1', '-q:v', '3', jpgOut], { windowsHide: true, timeout: 20000 }, (err) => {
          if (err) reject(err); else resolve();
        });
      });
      if (fs.existsSync(jpgOut) && fs.statSync(jpgOut).size > 200) {
        try { fs.unlinkSync(finalPath); } catch {}
        finalPath = jpgOut;
      }
    }
  } catch {}
  return finalPath;
}

// ===== BIBLIOTECA DE IMÁGENES POR CARPETAS (NIVEL CUENTA) =====
app.get('/api/media-library', (req, res) => {
  try {
    const actor = resolveActor(req);
    if (actor.isGuest) return res.json({ ok: true, folders: [], images: [], totalImages: 0, unfiledCount: 0 });
    const folderId = req.query.folderId !== undefined ? String(req.query.folderId) : 'all';
    const lib = getMediaLibrary(actor.ownerId, folderId);
    return res.json({ ok: true, ...lib });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/media-library/folders', (req, res) => {
  try {
    const actor = resolveActor(req);
    if (actor.isGuest) return res.status(401).json({ ok: false, error: 'Inicia sesión para crear carpetas de imágenes.' });
    const folder = createMediaFolder(actor.ownerId, req.body?.name);
    const lib = getMediaLibrary(actor.ownerId, 'all');
    return res.json({ ok: true, folder, ...lib });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.patch('/api/media-library/folders/:folderId', (req, res) => {
  try {
    const actor = resolveActor(req);
    if (actor.isGuest) return res.status(401).json({ ok: false, error: 'Inicia sesión para renombrar carpetas.' });
    const folder = renameMediaFolder(actor.ownerId, req.params.folderId, req.body?.name);
    const lib = getMediaLibrary(actor.ownerId, 'all');
    return res.json({ ok: true, folder, ...lib });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/media-library/folders/:folderId', (req, res) => {
  try {
    const actor = resolveActor(req);
    if (actor.isGuest) return res.status(401).json({ ok: false, error: 'Inicia sesión para eliminar carpetas.' });
    deleteMediaFolder(actor.ownerId, req.params.folderId);
    const lib = getMediaLibrary(actor.ownerId, 'all');
    return res.json({ ok: true, ...lib });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/media-library/upload', uploadProductImage.single('image'), async (req, res) => {
  try {
    const actor = resolveActor(req);
    if (actor.isGuest) {
      if (req.file?.path) try { fs.unlinkSync(req.file.path); } catch {}
      return res.status(401).json({ ok: false, error: 'Inicia sesión para guardar imágenes en tu cuenta.' });
    }
    if (!req.file) return res.status(400).json({ ok: false, error: 'Selecciona una imagen (PNG, JPG, WEBP o HEIC).' });
    const finalPath = await convertUploadedImageIfHeic(req.file.path, req.file.originalname);
    const filename = path.basename(finalPath);
    const url = `/api/product-images/${encodeURIComponent(filename)}`;
    const sizeBytes = fs.existsSync(finalPath) ? fs.statSync(finalPath).size : (req.file.size || 0);
    const item = addMediaImage(actor.ownerId, {
      url,
      filename,
      originalName: String(req.body?.originalName || req.file.originalname || filename),
      folderId: String(req.body?.folderId || ''),
      mimeType: finalPath.endsWith('.jpg') ? 'image/jpeg' : (req.file.mimetype || 'image/jpeg'),
      sizeBytes
    });
    const lib = getMediaLibrary(actor.ownerId, 'all');
    return res.json({ ok: true, image: item, ...lib });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.patch('/api/media-library/images/:imageId', (req, res) => {
  try {
    const actor = resolveActor(req);
    if (actor.isGuest) return res.status(401).json({ ok: false, error: 'Inicia sesión para editar imágenes.' });
    const image = updateMediaImage(actor.ownerId, req.params.imageId, {
      folderId: req.body?.folderId,
      originalName: req.body?.originalName
    });
    const lib = getMediaLibrary(actor.ownerId, 'all');
    return res.json({ ok: true, image, ...lib });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/media-library/images/:imageId', (req, res) => {
  try {
    const actor = resolveActor(req);
    if (actor.isGuest) return res.status(401).json({ ok: false, error: 'Inicia sesión para eliminar imágenes.' });
    const removed = deleteMediaImage(actor.ownerId, req.params.imageId);
    let fname = String(removed?.filename || '');
    try { fname = decodeURIComponent(fname); } catch {}
    if (fname && !isMediaFileReferenced(fname)) {
      const full = path.join(PRODUCT_IMAGES_DIR, path.basename(fname));
      if (fs.existsSync(full)) try { fs.unlinkSync(full); } catch {}
    }
    const lib = getMediaLibrary(actor.ownerId, 'all');
    return res.json({ ok: true, removed, ...lib });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

// Foto personalizada por producto (se guarda automáticamente en la Biblioteca de Imágenes de la cuenta)
app.post('/api/brands/:brandId/products/:productId/image', uploadProductImage.single('image'), async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    if (!req.file) return res.status(400).json({ ok: false, error: 'Selecciona una imagen del producto (PNG, JPG, WEBP o HEIC).' });

    const pid = String(req.params.productId || '').trim();
    const prods = Array.isArray(brand.products) ? [...brand.products] : [];
    const idx = prods.findIndex((p) => String(p?.id || '') === pid);
    if (idx < 0) {
      try { fs.unlinkSync(req.file.path); } catch {}
      return res.status(404).json({ ok: false, error: 'Producto no encontrado en esta página.' });
    }

    const finalPath = await convertUploadedImageIfHeic(req.file.path, req.file.originalname);
    const filename = path.basename(finalPath);
    const imageUrl = `/api/product-images/${encodeURIComponent(filename)}`;
    const sizeBytes = fs.existsSync(finalPath) ? fs.statSync(finalPath).size : (req.file.size || 0);

    // Guardar automáticamente en la biblioteca de imágenes de la cuenta
    let mediaItem = null;
    if (!actor.isGuest) {
      mediaItem = addMediaImage(actor.ownerId, {
        url: imageUrl,
        filename,
        originalName: String(req.body?.originalName || prods[idx]?.name || req.file.originalname || filename),
        folderId: String(req.body?.folderId || ''),
        mimeType: finalPath.endsWith('.jpg') ? 'image/jpeg' : (req.file.mimetype || 'image/jpeg'),
        sizeBytes
      });
    }

    const prevCfg = (prods[idx].imageConfig && typeof prods[idx].imageConfig === 'object') ? prods[idx].imageConfig : {};
    const nextCfg = normalizeProductImageConfig(req.body || {}, { ...(brand.flyerStyleConfig?.productImageConfig || {}), ...prevCfg }, true);
    prods[idx] = { ...prods[idx], imageUrl, imageConfig: nextCfg };
    const updated = upsertBrand({ id: brand.id, products: prods }, actor.ownerId);
    return res.json({
      ok: true,
      imageUrl,
      mediaItem,
      product: prods[idx],
      brand: sanitizeBrandForClient(updated, !actor.isGuest)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

// Asignar una imagen ya guardada en la biblioteca de la cuenta a un producto
app.put('/api/brands/:brandId/products/:productId/image', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const pid = String(req.params.productId || '').trim();
    const prods = Array.isArray(brand.products) ? [...brand.products] : [];
    const idx = prods.findIndex((p) => String(p?.id || '') === pid);
    if (idx < 0) return res.status(404).json({ ok: false, error: 'Producto no encontrado.' });
    const imageUrl = String(req.body?.imageUrl || '').trim();
    if (!imageUrl) return res.status(400).json({ ok: false, error: 'Indica la imagen a asignar.' });
    const prevCfg = (prods[idx].imageConfig && typeof prods[idx].imageConfig === 'object') ? prods[idx].imageConfig : {};
    const nextCfg = normalizeProductImageConfig(req.body?.imageConfig || {}, { ...(brand.flyerStyleConfig?.productImageConfig || {}), ...prevCfg }, true);
    prods[idx] = { ...prods[idx], imageUrl, imageConfig: nextCfg };
    const updated = upsertBrand({ id: brand.id, products: prods }, actor.ownerId);
    return res.json({
      ok: true,
      imageUrl,
      product: prods[idx],
      brand: sanitizeBrandForClient(updated, !actor.isGuest)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

// Quitar la imagen de un producto (mantiene el archivo a salvo en la Biblioteca de la cuenta)
app.delete('/api/brands/:brandId/products/:productId/image', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const pid = String(req.params.productId || '').trim();
    const prods = Array.isArray(brand.products) ? [...brand.products] : [];
    const idx = prods.findIndex((p) => String(p?.id || '') === pid);
    if (idx < 0) return res.status(404).json({ ok: false, error: 'Producto no encontrado.' });
    const prevImg = String(prods[idx]?.imageUrl || '');
    if (prevImg.startsWith('/api/product-images/')) {
      let fname = path.basename(prevImg.split('?')[0]);
      try { fname = decodeURIComponent(fname); } catch {}
      // Solo borrar físicamente si no está guardada en la Biblioteca de Imágenes de ninguna cuenta
      if (fname && !isMediaFileReferenced(fname)) {
        const oldFile = path.join(PRODUCT_IMAGES_DIR, fname);
        if (fs.existsSync(oldFile)) try { fs.unlinkSync(oldFile); } catch {}
      }
    }
    prods[idx] = { ...prods[idx], imageUrl: '' };
    const updated = upsertBrand({ id: brand.id, products: prods }, actor.ownerId);
    return res.json({ ok: true, product: prods[idx], brand: sanitizeBrandForClient(updated, !actor.isGuest) });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

// Actualizar plantilla preferida, ajustes manuales de foto o datos de un producto específico
app.patch('/api/brands/:brandId/products/:productId', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const pid = String(req.params.productId || '').trim();
    const prods = Array.isArray(brand.products) ? [...brand.products] : [];
    const idx = prods.findIndex((p) => String(p?.id || '') === pid);
    if (idx < 0) return res.status(404).json({ ok: false, error: 'Producto no encontrado.' });
    const patch = req.body || {};
    const cur = prods[idx];
    const nextImgCfg = patch.imageConfig && typeof patch.imageConfig === 'object'
      ? normalizeProductImageConfig(patch.imageConfig, cur.imageConfig || {}, true)
      : cur.imageConfig;

    prods[idx] = {
      ...cur,
      ...(typeof patch.name === 'string' && patch.name.trim() ? { name: patch.name.trim() } : {}),
      ...(typeof patch.price === 'string' ? { price: patch.price.trim() } : {}),
      ...(typeof patch.description === 'string' ? { description: patch.description.trim(), summary: patch.description.trim() } : {}),
      ...(typeof patch.preferredTemplateId === 'string' ? { preferredTemplateId: patch.preferredTemplateId.trim() } : {}),
      ...(typeof patch.imageUrl === 'string' ? { imageUrl: patch.imageUrl.trim() } : {}),
      ...(nextImgCfg ? { imageConfig: nextImgCfg } : {})
    };
    const updated = upsertBrand({ id: brand.id, products: prods }, actor.ownerId);
    return res.json({
      ok: true,
      product: prods[idx],
      brand: sanitizeBrandForClient(updated, !actor.isGuest),
      calendar: buildProductCalendar(updated, 14)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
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

// IntegraciÃ³n directa interactiva (abre ventana real de Instagram / Facebook / TikTok)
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
  if (!session) return res.status(404).json({ ok: false, error: 'SesiÃ³n no encontrada o cerrada.' });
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
    return res.status(400).send(`<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;padding:28px;background:#fff9fc;color:#111827;"><h2 style="color:#ec4899;">Trimix â€” ConexiÃ³n Oficial</h2><p>${msg}</p><button onclick="window.close()" style="padding:10px 18px;border-radius:999px;border:none;background:#111827;color:#fff;font-weight:700;cursor:pointer;">Volver</button></body>`);
  }
});

app.get('/api/oauth/:platform/callback', async (req, res) => {
  try {
    const out = await socialOAuth.handleOAuthCallback({
      platform: req.params.platform,
      query: req.query || {},
      publicBaseUrl: PUBLIC_BASE_URL
    });
    if (out?.brandId) {
      // Si este espacio ya estaba vinculado a un metaPageId concreto que sigue presente en la cuenta,
      // mantenerlo fijado a esa misma página para no mezclar configuraciones al reconectar OAuth.
      const existingBrand = getBrand(out.brandId, null);
      const dec = getDecryptedBrandCredentials(out.brandId);
      const oFb = dec?.oauth?.facebook;
      if (existingBrand?.metaPageId && Array.isArray(oFb?.pages)) {
        const pinned = oFb.pages.find((p) => String(p.id) === String(existingBrand.metaPageId));
        if (pinned && String(oFb.pageId) !== String(pinned.id)) {
          selectMetaOAuthPage(out.brandId, String(pinned.id));
        }
      }
      syncBrandIdentityFromMetaOAuth(out.brandId, null, { forceRename: false, triggerAutoAnalyze: true });
      if (existingBrand?.ownerId) {
        // Separación 100% automática y permanente: cada Página conectada obtiene su propio espacio aislado
        try {
          autoIsolateAllMetaPagesForOwner({ srcBrandId: out.brandId, ownerId: existingBrand.ownerId });
        } catch {}
        deduplicateOwnerBrands(existingBrand.ownerId);
      }
    }
    const postSummary = out?.brandId ? getBrandCredentialSummary(out.brandId, { includeOwnerHandles: true }) : out.summary;
    const connectedPageName = String(postSummary?.facebook?.oauthPageName || out.accountLabel || out.platform || '').trim();
    const connectedPortfolioName = String(postSummary?.facebook?.oauthPortfolioName || '').trim();
    const connectedIgUsername = String(postSummary?.instagram?.oauthUsername || '').trim();
    const safePayload = JSON.stringify({
      type: 'trimix_oauth_done',
      ok: true,
      platform: out.platform,
      brandId: out.brandId,
      accountLabel: connectedPageName || out.accountLabel,
      pageName: connectedPageName,
      portfolioName: connectedPortfolioName,
      igUsername: connectedIgUsername,
      summary: postSummary || out.summary
    }).replace(/</g, '\\u003c');
    const deepLink = `trimix://oauth?ok=1&platform=${encodeURIComponent(out.platform)}&label=${encodeURIComponent(connectedPageName || out.accountLabel || '')}&portfolio=${encodeURIComponent(connectedPortfolioName)}`;
    const safeLabel = String(out.accountLabel || out.platform).replace(/</g, '&lt;');
    return res.send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Trimix Conectado</title>
<body style="font-family:system-ui;background:#fff9fc;color:#111827;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;">
  <div style="max-width:420px;background:#fff;border:2px solid #ec4899;border-radius:24px;padding:24px;text-align:center;">
    <div style="font-size:38px;">âœ…</div>
    <h2 style="margin:8px 0 4px;">Â¡${safeLabel} conectado!</h2>
    <p style="color:#4b5563;font-size:14px;">Tu red social quedÃ³ vinculada de forma oficial en Trimix. Ya puedes cerrar esta ventana.</p>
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
        <h2 style="color:#ec4899;">No se completÃ³ la conexiÃ³n</h2>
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
    // Registro de confirmaciÃ³n para cumplimiento Meta App Review
  }
  return res.json({
    url: `${PUBLIC_BASE_URL}/privacidad.html?deletion=${code}`,
    confirmation_code: code
  });
});

app.post('/api/brands/:brandId/oauth/select-page', (req, res) => {
  try {
    const actor = resolveActor(req);
    const srcBrand = getBrand(req.params.brandId, actor.ownerId);
    if (!srcBrand) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });

    const pageId = String(req.body?.pageId || '').trim();
    if (!pageId) return res.status(400).json({ ok: false, error: 'Debes indicar la página a seleccionar.' });

    const dec = getDecryptedBrandCredentials(srcBrand.id);
    const oFb = dec?.oauth?.facebook;
    const allPages = Array.isArray(oFb?.pages) ? oFb.pages : [];
    const chosen = allPages.find((p) => String(p.id) === pageId);
    if (!chosen) return res.status(400).json({ ok: false, error: 'Página de Facebook no encontrada en la sesión OAuth.' });

    const allMine = listBrands(actor.ownerId);
    const curBoundPageId = String(srcBrand.metaPageId || oFb?.pageId || '').trim();

    // 1) Si el usuario ya tiene un espacio independiente dedicado a ESTA página, cambiar a él SIN tocar el espacio anterior
    const existingForPage = allMine.find((b) => {
      if (b.id === srcBrand.id) return false;
      if (b.metaPageId && String(b.metaPageId) === pageId) return true;
      const c = getBrandCredentialSummary(b.id, { includeOwnerHandles: true });
      return String(c?.facebook?.oauthPageId || '') === pageId;
    });

    if (existingForPage) {
      const summary = bindBrandToMetaPage(existingForPage.id, {
        sourceOAuthFb: oFb,
        chosenPage: chosen,
        allPages
      });
      const updatedExisting = syncBrandIdentityFromMetaOAuth(existingForPage.id, actor.ownerId, {
        forceRename: false,
        triggerAutoAnalyze: true
      });
      const refreshedBrands = listBrands(actor.ownerId).map((b) => sanitizeBrandForClient(b, !actor.isGuest));
      return res.json({
        ok: true,
        switchedBrandId: updatedExisting.id,
        createdWorkspace: false,
        summary,
        brand: sanitizeBrandForClient(updatedExisting, !actor.isGuest),
        brands: refreshedBrands
      });
    }

    // 2) Si este espacio ya pertenece a OTRA página distinta y el plan permite múltiples páginas,
    // crear un espacio limpio 100% aislado para la nueva página (jamás sobrescribir ni mezclar el espacio anterior)
    const userPlan = getPlan(actor.user?.planId || 'trial', actor.user);
    const canCreateIsolated = Boolean(actor.ownerId === 'guest' || userPlan.isUnlimited || allMine.length < userPlan.maxBrands);
    const srcAlreadyConfiguredForOtherPage = Boolean(
      curBoundPageId &&
      curBoundPageId !== pageId &&
      (srcBrand.metaPageId === curBoundPageId ||
        srcBrand.logoCustom ||
        (Array.isArray(srcBrand.businessDocs) && srcBrand.businessDocs.length > 0) ||
        srcBrand.schedule?.enabled)
    );

    if (srcAlreadyConfiguredForOtherPage && canCreateIsolated) {
      const newBrand = upsertBrand({
        name: chosen.name,
        metaPageId: String(chosen.id),
        metaPortfolioName: String(chosen.portfolioName || ''),
        topics: buildBrandGroundedTopics({ name: chosen.name })
      }, actor.ownerId);

      const summary = bindBrandToMetaPage(newBrand.id, {
        sourceOAuthFb: oFb,
        chosenPage: chosen,
        allPages
      });
      const updatedNew = syncBrandIdentityFromMetaOAuth(newBrand.id, actor.ownerId, {
        forceRename: false,
        triggerAutoAnalyze: true
      });
      const refreshedBrands = listBrands(actor.ownerId).map((b) => sanitizeBrandForClient(b, !actor.isGuest));
      return res.json({
        ok: true,
        switchedBrandId: updatedNew.id,
        createdWorkspace: true,
        summary,
        brand: sanitizeBrandForClient(updatedNew, !actor.isGuest),
        brands: refreshedBrands
      });
    }

    // 3) Espacio nuevo sin página previa o plan de 1 página: vincular limpio sobre este espacio
    const summary = selectMetaOAuthPage(srcBrand.id, pageId);
    const updatedBrand = syncBrandIdentityFromMetaOAuth(srcBrand.id, actor.ownerId, {
      forceRename: true,
      triggerAutoAnalyze: true
    });
    const refreshedBrands = listBrands(actor.ownerId).map((b) => sanitizeBrandForClient(b, !actor.isGuest));
    return res.json({
      ok: true,
      switchedBrandId: updatedBrand.id,
      createdWorkspace: false,
      summary,
      brand: sanitizeBrandForClient(updatedBrand, !actor.isGuest),
      brands: refreshedBrands
    });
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
      time: sanitizeScheduleTime(req.body?.time || brand.schedule?.time || '11:00'),
      timezone: String(req.body?.timezone || 'America/Santiago'),
      targets
    }
  }, actor.ownerId);
  res.json({ ok: true, schedule: updated.schedule, calendar: buildProductCalendar(updated, 14) });
});

app.post('/api/jobs/preview-copy', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const defaultBrand = listBrands(actor.ownerId)[0]?.id;
    const {
      brandId = defaultBrand,
      dayOffset = 0,
      productIndex = null,
      customTopic = '',
      dailyStoriesProductCount = null
    } = req.body || {};
    const brand = getBrand(brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Marca no encontrada en tu cuenta.' });
    const draft = await buildBatchCopyDraft({
      brand,
      dayOffset: Number(dayOffset || 0),
      productIndex,
      customTopic: String(customTopic || '').trim(),
      dailyStoriesProductCount
    });
    res.json({ ok: true, draft });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Tonos disponibles y llenado sugerido inteligente para textos y descripciones
app.get('/api/copy-tones', (_req, res) => {
  res.json({ ok: true, tones: COPY_TONE_OPTIONS });
});

app.post('/api/jobs/suggest-copy', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const defaultBrand = listBrands(actor.ownerId)[0]?.id;
    const {
      brandId = defaultBrand,
      tone = 'moderno',
      dayOffset = 0,
      productIndex = null,
      customTopic = '',
      dailyStoriesProductCount = null
    } = req.body || {};
    const brand = getBrand(brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Marca no encontrada en tu cuenta.' });
    const baseDraft = await buildBatchCopyDraft({
      brand,
      dayOffset: Number(dayOffset || 0),
      productIndex,
      customTopic: String(customTopic || '').trim(),
      dailyStoriesProductCount
    });
    const draft = applyToneToDraft({ draft: baseDraft, brand, tone });
    res.json({ ok: true, tone: draft.tone, draft });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Plantillas de textos guardables a nivel de cuenta (reutilizables en cualquier página del usuario)
app.get('/api/copy-templates', (req, res) => {
  const actor = resolveActor(req);
  res.json({ ok: true, templates: listCopyTemplates(actor.ownerId) });
});

app.post('/api/copy-templates', (req, res) => {
  try {
    const actor = resolveActor(req);
    const { id, overwriteId, name, tone, sourceBrandName, copy } = req.body || {};
    const saved = saveCopyTemplate(actor.ownerId, { id, overwriteId, name, tone, sourceBrandName, copy });
    res.json({ ok: true, template: saved, templates: listCopyTemplates(actor.ownerId) });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/copy-templates/:templateId', (req, res) => {
  try {
    const actor = resolveActor(req);
    const { name, tone, sourceBrandName, copy } = req.body || {};
    const saved = saveCopyTemplate(actor.ownerId, {
      id: req.params.templateId,
      overwriteId: req.params.templateId,
      name,
      tone,
      sourceBrandName,
      copy
    });
    res.json({ ok: true, template: saved, templates: listCopyTemplates(actor.ownerId) });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.patch('/api/copy-templates/:templateId', (req, res) => {
  try {
    const actor = resolveActor(req);
    const updated = renameCopyTemplate(req.params.templateId, actor.ownerId, req.body?.name);
    if (!updated) return res.status(404).json({ ok: false, error: 'Plantilla de textos no encontrada.' });
    res.json({ ok: true, template: updated, templates: listCopyTemplates(actor.ownerId) });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/copy-templates/:templateId', (req, res) => {
  const actor = resolveActor(req);
  const deleted = deleteCopyTemplate(req.params.templateId, actor.ownerId);
  if (!deleted) return res.status(404).json({ ok: false, error: 'Plantilla de textos no encontrada.' });
  res.json({ ok: true, templates: listCopyTemplates(actor.ownerId) });
});

// Plantillas guardables por sección y Plantilla Completa de Página (a nivel cuenta, visibles en cualquier página)
app.get('/api/preset-templates', (req, res) => {
  const actor = resolveActor(req);
  const section = String(req.query.section || '').trim();
  res.json({
    ok: true,
    sections: PRESET_SECTIONS,
    presets: listPresetTemplates(actor.ownerId, section)
  });
});

app.post('/api/preset-templates', (req, res) => {
  try {
    const actor = resolveActor(req);
    const { section = 'full_page', name = '', overwriteId = '', brandId = '', sourceBrandName = '', config = null, copy = null } = req.body || {};
    let snapshot = (config && typeof config === 'object') ? config : null;
    let srcName = String(sourceBrandName || '').trim();
    if (!snapshot && brandId) {
      const b = getBrand(String(brandId), actor.ownerId);
      if (!b) return res.status(404).json({ ok: false, error: 'Página no encontrada en tu cuenta.' });
      snapshot = extractSectionSnapshotFromBrand(b, section, copy);
      if (!srcName) srcName = b.name || '';
    }
    const saved = savePresetTemplate({
      ownerId: actor.ownerId,
      section,
      name,
      overwriteId,
      sourceBrandName: srcName,
      config: snapshot || {}
    });
    return res.json({
      ok: true,
      preset: saved,
      presets: listPresetTemplates(actor.ownerId, section)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/preset-templates/:presetId', (req, res) => {
  try {
    const actor = resolveActor(req);
    const existing = getPresetTemplateById(req.params.presetId, actor.ownerId);
    if (!existing) return res.status(404).json({ ok: false, error: 'Plantilla no encontrada.' });
    const { name = existing.name, brandId = '', sourceBrandName = '', config = null, copy = null } = req.body || {};
    let snapshot = (config && typeof config === 'object') ? config : null;
    let srcName = String(sourceBrandName || existing.sourceBrandName || '').trim();
    if (!snapshot && brandId) {
      const b = getBrand(String(brandId), actor.ownerId);
      if (!b) return res.status(404).json({ ok: false, error: 'Página no encontrada en tu cuenta.' });
      snapshot = extractSectionSnapshotFromBrand(b, existing.section, copy);
      if (!srcName) srcName = b.name || '';
    }
    const saved = savePresetTemplate({
      ownerId: actor.ownerId,
      section: existing.section,
      name: name || existing.name,
      overwriteId: existing.id,
      sourceBrandName: srcName,
      config: snapshot || existing.config || {}
    });
    return res.json({
      ok: true,
      preset: saved,
      presets: listPresetTemplates(actor.ownerId, existing.section)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.patch('/api/preset-templates/:presetId', (req, res) => {
  try {
    const actor = resolveActor(req);
    const updated = renamePresetTemplate(req.params.presetId, actor.ownerId, req.body?.name || '');
    if (!updated) return res.status(404).json({ ok: false, error: 'Plantilla no encontrada.' });
    return res.json({ ok: true, preset: updated, presets: listPresetTemplates(actor.ownerId, updated.section) });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/preset-templates/:presetId', (req, res) => {
  const actor = resolveActor(req);
  const existing = getPresetTemplateById(req.params.presetId, actor.ownerId);
  const removed = deletePresetTemplate(req.params.presetId, actor.ownerId);
  if (!removed) return res.status(404).json({ ok: false, error: 'Plantilla no encontrada.' });
  return res.json({ ok: true, presets: listPresetTemplates(actor.ownerId, existing?.section || '') });
});

app.post('/api/preset-templates/:presetId/apply', (req, res) => {
  try {
    const actor = resolveActor(req);
    const preset = getPresetTemplateById(req.params.presetId, actor.ownerId);
    if (!preset) return res.status(404).json({ ok: false, error: 'Plantilla no encontrada en tu cuenta.' });
    const targetBrandId = String(req.body?.brandId || '').trim() || listBrands(actor.ownerId)[0]?.id;
    const brand = getBrand(targetBrandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página destino no encontrada.' });

    const patch = buildBrandPatchFromPreset(preset);
    const updated = upsertBrand({ id: brand.id, ...patch }, actor.ownerId);
    return res.json({
      ok: true,
      appliedSection: preset.section,
      presetName: preset.name,
      copy: preset.section === 'full_page' ? (preset.config?.copy || null) : null,
      brand: sanitizeBrandForClient(updated, !actor.isGuest),
      calendar: buildProductCalendar(updated, 14)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

// Subir o eliminar video propio para Reel (límite estricto 10 segundos; se auto-elimina del servidor tras publicarse)
app.post('/api/brands/:brandId/reel-video', uploadReelVideo.single('video'), async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) {
      if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    }
    if (!req.file) return res.status(400).json({ ok: false, error: 'Selecciona un video MP4, MOV o WebM (máximo 10 segundos).' });

    const clientDur = Number(req.body?.durationSec || 0);
    const probedDur = await probeVideoDurationSec(req.file.path);
    const effectiveDur = probedDur || (clientDur > 0 ? clientDur : 8);
    if (effectiveDur > 10.5) {
      try { fs.unlinkSync(req.file.path); } catch {}
      return res.status(400).json({
        ok: false,
        error: `Tu video dura ${effectiveDur.toFixed(1)} segundos. El límite máximo permitido para Reels personalizados es de 10 segundos.`
      });
    }

    const dateKey = String(req.body?.dateKey || '').trim();
    const meta = sanitizeCustomReelVideo({
      fileName: path.basename(req.file.filename),
      originalName: req.file.originalname || req.file.filename,
      durationSec: Math.min(10, Math.round(effectiveDur * 10) / 10),
      sizeBytes: req.file.size || 0,
      uploadedAt: new Date().toISOString()
    });

    if (dateKey) {
      const prevPlans = brand.calendarConfig?.dayPlans || {};
      const prevVid = prevPlans[dateKey]?.customReelVideo?.fileName;
      if (prevVid && prevVid !== meta.fileName) {
        const oldPath = path.join(CUSTOM_REELS_DISK_DIR, path.basename(prevVid));
        if (fs.existsSync(oldPath)) try { fs.unlinkSync(oldPath); } catch {}
      }
      const nextPlan = sanitizeDayPlan({ ...(prevPlans[dateKey] || {}), customReelVideo: meta });
      const updated = upsertBrand({
        id: brand.id,
        calendarConfig: {
          ...(brand.calendarConfig || {}),
          dayPlans: { ...prevPlans, [dateKey]: nextPlan }
        }
      }, actor.ownerId);
      return res.json({ ok: true, dateKey, customReelVideo: meta, brand: sanitizeBrandForClient(updated, !actor.isGuest) });
    }

    const prevBrandVid = brand.reelConfig?.customVideo?.fileName;
    if (prevBrandVid && prevBrandVid !== meta.fileName) {
      const oldPath = path.join(CUSTOM_REELS_DISK_DIR, path.basename(prevBrandVid));
      if (fs.existsSync(oldPath)) try { fs.unlinkSync(oldPath); } catch {}
    }
    const updated = upsertBrand({
      id: brand.id,
      reelConfig: { ...(brand.reelConfig || {}), customVideo: meta }
    }, actor.ownerId);
    return res.json({ ok: true, dateKey: '', customReelVideo: meta, brand: sanitizeBrandForClient(updated, !actor.isGuest) });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) try { fs.unlinkSync(req.file.path); } catch {}
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/brands/:brandId/reel-video', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const dateKey = String(req.query?.dateKey || req.body?.dateKey || '').trim();
    if (dateKey && brand.calendarConfig?.dayPlans?.[dateKey]) {
      const prevVid = brand.calendarConfig.dayPlans[dateKey]?.customReelVideo?.fileName;
      if (prevVid) {
        const p = path.join(CUSTOM_REELS_DISK_DIR, path.basename(prevVid));
        if (fs.existsSync(p)) try { fs.unlinkSync(p); } catch {}
      }
      const nextPlans = { ...(brand.calendarConfig.dayPlans || {}) };
      const clone = { ...nextPlans[dateKey] };
      delete clone.customReelVideo;
      nextPlans[dateKey] = clone;
      const updated = upsertBrand({ id: brand.id, calendarConfig: { ...brand.calendarConfig, dayPlans: nextPlans } }, actor.ownerId);
      return res.json({ ok: true, brand: sanitizeBrandForClient(updated, !actor.isGuest) });
    }
    const prevVid = brand.reelConfig?.customVideo?.fileName;
    if (prevVid) {
      const p = path.join(CUSTOM_REELS_DISK_DIR, path.basename(prevVid));
      if (fs.existsSync(p)) try { fs.unlinkSync(p); } catch {}
    }
    const rc = { ...(brand.reelConfig || {}) };
    delete rc.customVideo;
    const updated = upsertBrand({ id: brand.id, reelConfig: rc }, actor.ownerId);
    return res.json({ ok: true, brand: sanitizeBrandForClient(updated, !actor.isGuest) });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/jobs/run', (req, res) => {
  try {
    const actor = resolveActor(req);
    const defaultBrand = listBrands(actor.ownerId)[0]?.id;
    const {
      brandId = defaultBrand,
      mode = 'preview',
      targets = ['instagram', 'facebook'],
      publishMatrix = null,
      dayOffset = 0,
      productIndex = null,
      customTopic = '',
      customCopy = null,
      storyTemplateId,
      feedTemplateId,
      templateCategory,
      templateRotation,
      reelConfig
    } = req.body || {};
    const hasCustomTopicField = Object.prototype.hasOwnProperty.call(req.body || {}, 'customTopic');
    const job = startTrimixBatchJob({
      brandId,
      ownerId: actor.ownerId,
      mode,
      targets,
      publishMatrix: publishMatrix ? sanitizePublishMatrix(publishMatrix) : null,
      dayOffset,
      productIndex,
      ...(hasCustomTopicField ? { customTopic: String(customTopic || '').trim() } : {}),
      ...(customCopy && typeof customCopy === 'object' ? { customCopy } : {}),
      storyTemplateId,
      feedTemplateId,
      templateCategory,
      ...(templateRotation && typeof templateRotation === 'object' ? { templateRotation } : {}),
      ...(reelConfig && typeof reelConfig === 'object' ? { reelConfig } : {}),
      publicBaseUrl: PUBLIC_BASE_URL
    });
    res.json({ ok: true, job });
  } catch (err) {
    res.status(err.status || 400).json({ ok: false, error: err.message, code: err.code, recommendedPlan: err.recommendedPlan });
  }
});

app.get('/api/jobs', (req, res) => {
  const actor = resolveActor(req);
  const brandId = String(req.query.brandId || '').trim() || null;
  res.json({ ok: true, jobs: listJobs(actor.ownerId, 25, brandId) });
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
  if (!code) return res.status(400).json({ ok: false, error: 'CÃ³digo 2FA requerido' });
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

// =========================================================================
// TRIMIX CHAT BOT IA (BETA) — AUTOATENCIÓN POR PÁGINA (FB, IG, WHATSAPP + COMENTARIOS)
// =========================================================================
app.get('/api/chatbot/config', (_req, res) => {
  const meta = getChatbotMetaAppConfig(PUBLIC_BASE_URL);
  res.json({
    ok: true,
    beta: true,
    tones: CHATBOT_TONES,
    metaConfigured: meta.configured,
    whatsappCloudConfigured: Boolean(meta.whatsappToken)
  });
});

// Verificación oficial de Meta Webhook (Messenger, Instagram, Comentarios y WhatsApp)
app.get('/api/chatbot/webhook', (req, res) => {
  const mode = String(req.query['hub.mode'] || '');
  const token = String(req.query['hub.verify_token'] || '');
  const challenge = String(req.query['hub.challenge'] || '');
  if (mode === 'subscribe' && token && token === getChatbotVerifyToken()) {
    return res.status(200).send(challenge);
  }
  return res.status(403).json({ ok: false, error: 'Verify token inválido.' });
});

function appendBrandChatbotLog(brand, entry) {
  let cb = sanitizeChatbotConfig(brand.chatbot);
  if (entry.threadKey) {
    cb = appendConversationTurn(cb, entry.threadKey, {
      userMessage: entry.userMessage,
      botReply: entry.botReply,
      activeProductName: entry.activeProductName || ''
    });
  }
  const nextStats = {
    totalReplies: (cb.stats?.totalReplies || 0) + 1,
    dmReplies: (cb.stats?.dmReplies || 0) + (entry.mode === 'comment' ? 0 : 1),
    commentReplies: (cb.stats?.commentReplies || 0) + (entry.mode === 'comment' ? 1 : 0),
    lastReplyAt: new Date().toISOString()
  };
  const nextLogs = [
    {
      id: `log_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      at: new Date().toISOString(),
      ...entry
    },
    ...(cb.recentLogs || [])
  ].slice(0, 25);
  upsertBrand({
    id: brand.id,
    chatbot: { ...cb, stats: nextStats, recentLogs: nextLogs }
  }, brand.ownerId || 'guest');
}

function findBrandForMetaWebhook({ pageId = '', igUserId = '', whatsappPhoneNumberId = '' }) {
  const all = listAllBrandsInternal();
  for (const b of all) {
    const cb = sanitizeChatbotConfig(b.chatbot);
    if (!cb.enabled) continue;
    const dec = getDecryptedBrandCredentials(b.id);
    const fbPageId = String(dec?.oauth?.facebook?.pageId || b.metaPageId || '').trim();
    const bIgId = String(dec?.oauth?.instagram?.igUserId || '').trim();
    const bWaPhoneId = String(cb.whatsappConfig?.phoneNumberId || '').trim();
    if (whatsappPhoneNumberId && bWaPhoneId && bWaPhoneId === String(whatsappPhoneNumberId).trim()) {
      return { brand: b, dec, chatbot: cb };
    }
    if (pageId && fbPageId && fbPageId === String(pageId).trim()) {
      return { brand: b, dec, chatbot: cb };
    }
    if (igUserId && bIgId && bIgId === String(igUserId).trim()) {
      return { brand: b, dec, chatbot: cb };
    }
  }
  return null;
}

app.post('/api/chatbot/webhook', async (req, res) => {
  const metaCfg = getChatbotMetaAppConfig(PUBLIC_BASE_URL);
  const sig = req.headers['x-hub-signature-256'];
  if (metaCfg.appSecret && sig && !verifyMetaWebhookSignature(req.rawBody, sig, metaCfg.appSecret)) {
    return res.status(401).json({ ok: false, error: 'Firma Meta Webhook inválida.' });
  }
  const body = req.body || {};
  const objType = String(body.object || '').toLowerCase();
  const entries = Array.isArray(body.entry) ? body.entry : [];

  // Responder 200 inmediato a Meta (best practice) y procesar en segundo plano si no viene ?sync=1
  const runSync = String(req.query?.sync || '') === '1';
  const processEntries = async () => {
    const handled = [];
    for (const entry of entries) {
      const entryId = String(entry?.id || '').trim();

      // A) Facebook Messenger DMs & Instagram DMs (entry.messaging)
      const messagingEvents = Array.isArray(entry?.messaging) ? entry.messaging : [];
      for (const ev of messagingEvents) {
        if (ev?.message?.is_echo) continue;
        const text = String(ev?.message?.text || '').trim();
        const senderId = String(ev?.sender?.id || '').trim();
        const mid = String(ev?.message?.mid || `${entryId}:${senderId}:${ev?.timestamp || Date.now()}`);
        if (!text || !senderId || senderId === entryId) continue;
        if (!markEventIfNew(`dm:${mid}`)) continue;

        const isIg = objType === 'instagram';
        const match = isIg
          ? findBrandForMetaWebhook({ igUserId: entryId })
          : findBrandForMetaWebhook({ pageId: entryId });
        if (!match) continue;
        if (isIg && !match.chatbot.channels.instagram) continue;
        if (!isIg && !match.chatbot.channels.facebook) continue;

        const chName = isIg ? 'instagram' : 'facebook';
        const threadKey = `${chName}:${senderId}`;
        const savedThread = getConversationThread(match.brand, threadKey);
        const ai = await generateChatbotReply({
          brand: match.brand,
          message: text,
          channel: chName,
          mode: 'dm',
          history: savedThread.messages,
          activeProductName: savedThread.activeProductName
        });

        let delivery = { ok: false, error: 'Sin token de página' };
        const pageTok = match.dec?.oauth?.facebook?.pageAccessToken || match.dec?.oauth?.instagram?.accessToken || '';
        if (isIg) {
          delivery = await sendInstagramDmReply({
            igUserId: entryId,
            pageAccessToken: pageTok,
            recipientId: senderId,
            text: ai.reply
          });
        } else {
          delivery = await sendFacebookMessengerReply({
            pageId: entryId,
            pageAccessToken: pageTok,
            recipientId: senderId,
            text: ai.reply
          });
        }
        appendBrandChatbotLog(match.brand, {
          threadKey,
          activeProductName: ai.activeProductName || '',
          channel: chName,
          mode: 'dm',
          sender: senderId,
          userMessage: text,
          botReply: ai.reply,
          engine: ai.engine,
          delivered: Boolean(delivery.ok),
          note: delivery.ok ? 'Enviado automáticamente' : 'Pendiente de permisos de mensajería'
        });
        handled.push({ brandId: match.brand.id, channel: isIg ? 'instagram' : 'facebook', mode: 'dm', delivered: Boolean(delivery.ok) });
      }

      // B) Comentarios (FB feed / IG comments) y WhatsApp Cloud API (entry.changes)
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const chg of changes) {
        const field = String(chg?.field || '').toLowerCase();
        const val = chg?.value || {};

        // B1) WhatsApp Cloud API
        if (objType === 'whatsapp_business_account' || field === 'messages') {
          const phoneNumberId = String(val?.metadata?.phone_number_id || '').trim();
          const waMsgs = Array.isArray(val?.messages) ? val.messages : [];
          for (const wm of waMsgs) {
            const text = String(wm?.text?.body || '').trim();
            const fromPhone = String(wm?.from || '').trim();
            const wid = String(wm?.id || `${phoneNumberId}:${fromPhone}:${wm?.timestamp || Date.now()}`);
            if (!text || !fromPhone) continue;
            if (!markEventIfNew(`wa:${wid}`)) continue;

            const match = findBrandForMetaWebhook({ whatsappPhoneNumberId: phoneNumberId });
            if (!match || !match.chatbot.channels.whatsapp) continue;

            const waThreadKey = `whatsapp:${fromPhone}`;
            const waThread = getConversationThread(match.brand, waThreadKey);
            const ai = await generateChatbotReply({
              brand: match.brand,
              message: text,
              channel: 'whatsapp',
              mode: 'dm',
              history: waThread.messages,
              activeProductName: waThread.activeProductName
            });
            const delivery = await sendWhatsAppCloudReply({
              phoneNumberId,
              accessToken: metaCfg.whatsappToken || match.dec?.oauth?.facebook?.userAccessToken || '',
              to: fromPhone,
              text: ai.reply
            });
            appendBrandChatbotLog(match.brand, {
              threadKey: waThreadKey,
              activeProductName: ai.activeProductName || '',
              channel: 'whatsapp',
              mode: 'dm',
              sender: fromPhone,
              userMessage: text,
              botReply: ai.reply,
              engine: ai.engine,
              delivered: Boolean(delivery.ok),
              note: delivery.ok ? 'Enviado por WhatsApp Business' : 'Pendiente configuración WhatsApp'
            });
            handled.push({ brandId: match.brand.id, channel: 'whatsapp', mode: 'dm', delivered: Boolean(delivery.ok) });
          }
          continue;
        }

        // B2) Comentarios en Facebook Page (field === 'feed', item === 'comment', verb === 'add')
        if (field === 'feed' && val?.item === 'comment' && val?.verb === 'add') {
          const commentId = String(val?.comment_id || '').trim();
          const text = String(val?.message || '').trim();
          const fromId = String(val?.from?.id || '').trim();
          if (!commentId || !text || fromId === entryId) continue;
          if (!markEventIfNew(`fb_c:${commentId}`)) continue;

          const match = findBrandForMetaWebhook({ pageId: entryId });
          if (!match || !match.chatbot.comments.enabled || !match.chatbot.comments.facebook) continue;

          const ai = await generateChatbotReply({
            brand: match.brand,
            message: text,
            channel: 'facebook',
            mode: 'comment',
            senderName: val?.from?.name || ''
          });
          const pageTok = match.dec?.oauth?.facebook?.pageAccessToken || '';
          const delivery = await replyFacebookComment({ commentId, pageAccessToken: pageTok, text: ai.reply });
          appendBrandChatbotLog(match.brand, {
            channel: 'facebook',
            mode: 'comment',
            sender: val?.from?.name || fromId || 'Usuario',
            userMessage: text,
            botReply: ai.reply,
            engine: ai.engine,
            delivered: Boolean(delivery.ok),
            note: delivery.ok ? 'Comentario respondido en Facebook' : (delivery.error || '')
          });
          handled.push({ brandId: match.brand.id, channel: 'facebook', mode: 'comment', delivered: Boolean(delivery.ok) });
          continue;
        }

        // B3) Comentarios en Instagram Profesional (field === 'comments')
        if (field === 'comments') {
          const commentId = String(val?.id || '').trim();
          const text = String(val?.text || '').trim();
          const fromId = String(val?.from?.id || '').trim();
          if (!commentId || !text || fromId === entryId) continue;
          if (!markEventIfNew(`ig_c:${commentId}`)) continue;

          const match = findBrandForMetaWebhook({ igUserId: entryId });
          if (!match || !match.chatbot.comments.enabled || !match.chatbot.comments.instagram) continue;

          const ai = await generateChatbotReply({
            brand: match.brand,
            message: text,
            channel: 'instagram',
            mode: 'comment',
            senderName: val?.from?.username || ''
          });
          const pageTok = match.dec?.oauth?.facebook?.pageAccessToken || match.dec?.oauth?.instagram?.accessToken || '';
          const delivery = await replyInstagramComment({ commentId, pageAccessToken: pageTok, text: ai.reply });
          appendBrandChatbotLog(match.brand, {
            channel: 'instagram',
            mode: 'comment',
            sender: val?.from?.username ? `@${val.from.username}` : (fromId || 'Usuario IG'),
            userMessage: text,
            botReply: ai.reply,
            engine: ai.engine,
            delivered: Boolean(delivery.ok),
            note: delivery.ok ? 'Comentario respondido en Instagram' : (delivery.error || '')
          });
          handled.push({ brandId: match.brand.id, channel: 'instagram', mode: 'comment', delivered: Boolean(delivery.ok) });
        }
      }
    }
    return handled;
  };

  if (runSync) {
    const handled = await processEntries();
    return res.json({ ok: true, handled });
  }
  res.status(200).json({ ok: true, received: true });
  processEntries().catch((err) => console.error('[Trimix ChatBot Webhook]', err.message));
});

app.get('/api/brands/:brandId/chatbot', (req, res) => {
  const actor = resolveActor(req);
  const brand = getBrand(req.params.brandId, actor.ownerId);
  if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
  const creds = getBrandCredentialSummary(brand.id, { includeOwnerHandles: !actor.isGuest });
  const dec = getDecryptedBrandCredentials(brand.id);
  const requirements = evaluateChatbotRequirements({ brand, dec, creds });
  res.json({
    ok: true,
    beta: true,
    brandId: brand.id,
    brandName: creds?.facebook?.oauthPageName || brand.name,
    chatbot: sanitizeChatbotForClient(brand.chatbot),
    tones: CHATBOT_TONES,
    requirements,
    connection: {
      facebookConnected: Boolean(creds?.facebook?.oauthConnected),
      facebookPageId: creds?.facebook?.oauthPageId || '',
      facebookPageName: creds?.facebook?.oauthPageName || '',
      portfolioName: brand.metaPortfolioName || creds?.facebook?.oauthPortfolioName || '',
      instagramConnected: Boolean(creds?.instagram?.oauthConnected),
      instagramUsername: creds?.instagram?.oauthUsername || ''
    }
  });
});

app.put('/api/brands/:brandId/chatbot', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });

    const incoming = req.body && typeof req.body === 'object' ? req.body : {};
    const prevCb = sanitizeChatbotConfig(brand.chatbot);
    const nextCb = sanitizeChatbotConfig({
      ...prevCb,
      ...incoming,
      channels: { ...prevCb.channels, ...(incoming.channels || {}) },
      comments: { ...prevCb.comments, ...(incoming.comments || {}) },
      whatsappConfig: { ...prevCb.whatsappConfig, ...(incoming.whatsappConfig || {}) },
      knowledgeDocs: prevCb.knowledgeDocs,
      stats: prevCb.stats,
      recentLogs: prevCb.recentLogs
    });

    // Al encender el bot en una página conectada vía Meta OAuth, intentar suscribir webhook automáticamente
    if (nextCb.enabled && (!prevCb.enabled || incoming.resubscribeMeta)) {
      const dec = getDecryptedBrandCredentials(brand.id);
      const pageId = dec?.oauth?.facebook?.pageId || '';
      const pageToken = dec?.oauth?.facebook?.pageAccessToken || '';
      if (pageId && pageToken) {
        const subRes = await subscribePageToChatbotWebhook({
          pageId,
          pageAccessToken: pageToken,
          includeComments: Boolean(nextCb.comments.enabled)
        });
        nextCb.metaSubscription = subRes;
      } else {
        nextCb.metaSubscription = {
          subscribed: false,
          subscribedFields: [],
          lastCheckedAt: new Date().toISOString(),
          lastError: 'Conecta tu Página de Facebook en Paso 1 (o con el botón Conectar Chat Bot) para activar el webhook.'
        };
      }
    }

    const updated = upsertBrand({ id: brand.id, chatbot: nextCb }, actor.ownerId);
    const creds = getBrandCredentialSummary(updated.id, { includeOwnerHandles: !actor.isGuest });
    const decAfter = getDecryptedBrandCredentials(updated.id);
    const requirements = evaluateChatbotRequirements({ brand: updated, dec: decAfter, creds });
    res.json({
      ok: true,
      beta: true,
      chatbot: sanitizeChatbotForClient(updated.chatbot),
      requirements,
      brand: sanitizeBrandForClient(updated, !actor.isGuest)
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/brands/:brandId/chatbot/pdf', (req, res) => {
  uploadBrandPdf.single('pdf')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ ok: false, error: uploadErr.message || 'Error subiendo PDF para el Chat Bot.' });
    }
    try {
      const actor = resolveActor(req);
      const brand = getBrand(req.params.brandId, actor.ownerId);
      if (!brand) {
        if (req.file?.path && fs.existsSync(req.file.path)) try { fs.unlinkSync(req.file.path); } catch {}
        return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
      }
      if (!req.file) {
        return res.status(400).json({ ok: false, error: 'Selecciona un archivo PDF como base de conocimiento para el Chat Bot.' });
      }

      const parsed = await parseBusinessPdfFile(req.file.path, req.file.originalname || 'base-conocimiento.pdf', {
        brandName: brand.name || '',
        brandWebsite: brand.website || '',
        useAi: true
      });
      const newDoc = sanitizeChatbotDoc({
        id: parsed.id || `cbpdf_${Date.now()}`,
        fileName: parsed.fileName || req.file.originalname || 'conocimiento.pdf',
        storedFileName: path.basename(req.file.path),
        numPages: parsed.numPages || 1,
        productsCount: Array.isArray(parsed.products) ? parsed.products.length : 0,
        businessSummary: parsed.businessSummary || '',
        rawText: parsed.rawText || parsed.rawTextExcerpt || '',
        products: Array.isArray(parsed.products) ? parsed.products : [],
        uploadedAt: new Date().toISOString()
      });

      const prevCb = sanitizeChatbotConfig(brand.chatbot);
      const nextDocs = [newDoc, ...prevCb.knowledgeDocs.filter((d) => d.id !== newDoc.id)].slice(0, 12);
      const updated = upsertBrand({
        id: brand.id,
        chatbot: { ...prevCb, knowledgeDocs: nextDocs }
      }, actor.ownerId);

      return res.status(201).json({
        ok: true,
        doc: {
          id: newDoc.id,
          fileName: newDoc.fileName,
          numPages: newDoc.numPages,
          productsCount: newDoc.productsCount,
          businessSummary: newDoc.businessSummary,
          uploadedAt: newDoc.uploadedAt
        },
        chatbot: sanitizeChatbotForClient(updated.chatbot),
        brand: sanitizeBrandForClient(updated, !actor.isGuest)
      });
    } catch (err) {
      if (req.file?.path && fs.existsSync(req.file.path)) try { fs.unlinkSync(req.file.path); } catch {}
      return res.status(400).json({ ok: false, error: err.message });
    }
  });
});

app.get('/api/brands/:brandId/chatbot/pdf/:docId/download', (req, res) => {
  const actor = resolveActor(req);
  const brand = getBrand(req.params.brandId, actor.ownerId);
  if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
  const cb = sanitizeChatbotConfig(brand.chatbot);
  const target = cb.knowledgeDocs.find((d) => d.id === req.params.docId);
  if (!target || !target.storedFileName) return res.status(404).json({ ok: false, error: 'Archivo PDF del Chat Bot no disponible.' });
  const fp = path.join(BRAND_PDFS_DIR, path.basename(target.storedFileName));
  if (!fs.existsSync(fp)) return res.status(404).json({ ok: false, error: 'Archivo PDF no encontrado en disco.' });
  const disp = String(req.query.download || '') === '1' ? 'attachment' : 'inline';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${disp}; filename="${path.basename(target.fileName || 'conocimiento.pdf').replace(/"/g, '')}"`);
  return res.sendFile(fp);
});

app.delete('/api/brands/:brandId/chatbot/pdf/:docId', (req, res) => {
  const actor = resolveActor(req);
  const brand = getBrand(req.params.brandId, actor.ownerId);
  if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
  const prevCb = sanitizeChatbotConfig(brand.chatbot);
  const target = prevCb.knowledgeDocs.find((d) => d.id === req.params.docId);
  if (target?.storedFileName) {
    const p = path.join(BRAND_PDFS_DIR, path.basename(target.storedFileName));
    if (fs.existsSync(p)) try { fs.unlinkSync(p); } catch {}
  }
  const nextDocs = prevCb.knowledgeDocs.filter((d) => d.id !== req.params.docId);
  const updated = upsertBrand({
    id: brand.id,
    chatbot: { ...prevCb, knowledgeDocs: nextDocs }
  }, actor.ownerId);
  res.json({
    ok: true,
    chatbot: sanitizeChatbotForClient(updated.chatbot),
    brand: sanitizeBrandForClient(updated, !actor.isGuest)
  });
});

app.post('/api/brands/:brandId/chatbot/test', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const channel = ['facebook', 'instagram', 'whatsapp'].includes(String(req.body?.channel || '').toLowerCase())
      ? String(req.body.channel).toLowerCase()
      : 'facebook';
    const mode = String(req.body?.mode || '').toLowerCase() === 'comment' ? 'comment' : 'dm';
    const threadId = String(req.body?.threadId || `sim:${channel}:${mode}`).trim().slice(0, 80);

    if (req.body?.reset === true) {
      const cb = sanitizeChatbotConfig(brand.chatbot);
      const nextConvs = { ...(cb.conversations || {}) };
      delete nextConvs[threadId];
      upsertBrand({ id: brand.id, chatbot: { ...cb, conversations: nextConvs } }, actor.ownerId);
      return res.json({ ok: true, reset: true, threadId });
    }

    const message = String(req.body?.message || '').trim();
    if (!message) return res.status(400).json({ ok: false, error: 'Escribe un mensaje de prueba.' });

    const enrichedBrand = {
      ...brand,
      credentials: getBrandCredentialSummary(brand.id, { includeOwnerHandles: !actor.isGuest })
    };
    const savedThread = mode === 'comment'
      ? { activeProductName: '', messages: [] }
      : getConversationThread(brand, threadId);
    const out = await generateChatbotReply({
      brand: enrichedBrand,
      message,
      channel,
      mode,
      history: savedThread.messages,
      activeProductName: savedThread.activeProductName
    });
    if (mode !== 'comment') {
      const updatedCb = appendConversationTurn(brand.chatbot, threadId, {
        userMessage: message,
        botReply: out.reply,
        activeProductName: out.activeProductName || ''
      });
      upsertBrand({ id: brand.id, chatbot: updatedCb }, actor.ownerId);
    }
    res.json({
      ok: true,
      channel,
      mode,
      threadId,
      turnNumber: Math.floor((savedThread.messages.length / 2) + 1),
      activeProductName: out.activeProductName || '',
      reply: out.reply,
      engine: out.engine,
      matchedSources: out.matchedSources,
      matchedProductsCount: out.matchedProductsCount
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/brands/:brandId/chatbot/oauth/start', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const authUrl = buildChatbotOAuthUrl({
      brandId: brand.id,
      ownerId: actor.ownerId,
      channel: req.query.channel === 'mobile' ? 'mobile' : 'web',
      publicBaseUrl: PUBLIC_BASE_URL,
      signStateFn: socialOAuth.signOAuthState
    });
    if (req.query.json === '1') return res.json({ ok: true, url: authUrl });
    return res.redirect(302, authUrl);
  } catch (err) {
    if (req.query.json === '1' || req.headers.accept?.includes('application/json')) {
      return res.status(400).json({ ok: false, error: err.message });
    }
    return res.status(400).send(err.message);
  }
});

// =========================================================================
// TRIMIX ANUNCIOS META (BETA) — CAMPAÑAS PAGADAS POR PÁGINA (ACTIVAS / INACTIVAS)
// =========================================================================
app.get('/api/brands/:brandId/ads', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });

    const adsCfg = sanitizeAdsConfig(brand.adsConfig);
    const dec = getDecryptedBrandCredentials(brand.id);
    const userToken = dec?.oauth?.facebook?.userAccessToken || '';
    const pageId = String(dec?.oauth?.facebook?.pageId || brand.metaPageId || '').trim();
    const creds = getBrandCredentialSummary(brand.id, { includeOwnerHandles: !actor.isGuest });

    let adAccounts = [];
    let metaAds = [];
    let metaError = '';
    const isDisconnected = Boolean(adsCfg.disconnected);
    if (userToken && !isDisconnected) {
      const accRes = await fetchMetaAdAccounts({ userAccessToken: userToken });
      adAccounts = accRes.accounts || [];
      if (!accRes.ok) metaError = accRes.error || '';
      const activeActId = adsCfg.adAccountId || adAccounts[0]?.id || '';
      if (activeActId) {
        const adsRes = await fetchMetaPageAds({ userAccessToken: userToken, adAccountId: activeActId, pageId });
        if (adsRes.ok) metaAds = adsRes.ads || [];
        else if (!metaError) metaError = adsRes.error || '';
      }
    }

    const metaIds = new Set(metaAds.map((a) => a.metaAdId).filter(Boolean));
    const combined = [
      ...metaAds,
      ...(adsCfg.localAds || []).filter((la) => !la.metaAdId || !metaIds.has(la.metaAdId))
    ];
    const activeAds = combined.filter((a) => a.status === 'ACTIVE');
    const inactiveAds = combined.filter((a) => a.status !== 'ACTIVE');
    const adsConnected = Boolean(userToken && !isDisconnected && !metaError && (adAccounts.length > 0 || adsCfg.adAccountId));
    const requirements = evaluateAdsRequirements({
      brand,
      creds,
      adAccounts,
      metaConnected: Boolean(userToken && !isDisconnected),
      hasAccessError: Boolean(metaError)
    });

    return res.json({
      ok: true,
      beta: true,
      brandId: brand.id,
      brandName: creds?.facebook?.oauthPageName || brand.name,
      pageId,
      objectives: AD_OBJECTIVES,
      adsConfig: adsCfg,
      adAccounts,
      metaConnected: Boolean(userToken && !isDisconnected),
      adsConnected,
      requirements,
      ads: combined,
      activeAds,
      inactiveAds
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/brands/:brandId/ads/config', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const prev = sanitizeAdsConfig(brand.adsConfig);
    const next = sanitizeAdsConfig({
      ...prev,
      disconnected: false,
      adAccountId: req.body?.adAccountId !== undefined ? req.body.adAccountId : prev.adAccountId,
      adAccountName: req.body?.adAccountName !== undefined ? req.body.adAccountName : prev.adAccountName,
      currency: req.body?.currency !== undefined ? req.body.currency : prev.currency
    });
    const updated = upsertBrand({ id: brand.id, adsConfig: next }, actor.ownerId);
    return res.json({ ok: true, adsConfig: sanitizeAdsConfig(updated.adsConfig) });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/brands/:brandId/ads/disconnect', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    const prev = sanitizeAdsConfig(brand.adsConfig);
    const next = sanitizeAdsConfig({
      ...prev,
      adAccountId: '',
      adAccountName: '',
      disconnected: true
    });
    const updated = upsertBrand({ id: brand.id, adsConfig: next }, actor.ownerId);
    return res.json({ ok: true, adsConnected: false, adsConfig: sanitizeAdsConfig(updated.adsConfig) });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/brands/:brandId/ads', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });

    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ ok: false, error: 'Escribe un nombre para el anuncio.' });

    const adsCfg = sanitizeAdsConfig(brand.adsConfig);
    const dec = getDecryptedBrandCredentials(brand.id);
    const userToken = dec?.oauth?.facebook?.userAccessToken || '';

    let metaResult = { ok: false, metaCampaignId: '', error: '' };
    if (userToken && adsCfg.adAccountId) {
      metaResult = await createMetaCampaignSimple({
        userAccessToken: userToken,
        adAccountId: adsCfg.adAccountId,
        adInput: body
      });
    }

    const newAd = sanitizeLocalAd({
      ...body,
      metaCampaignId: metaResult.metaCampaignId || '',
      metaAdId: metaResult.metaCampaignId || '',
      source: metaResult.ok ? 'meta' : 'local',
      status: String(body.status || 'PAUSED').toUpperCase() === 'ACTIVE' ? 'ACTIVE' : 'PAUSED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    const nextLocal = [newAd, ...(adsCfg.localAds || [])].slice(0, 50);
    const updated = upsertBrand({
      id: brand.id,
      adsConfig: {
        ...adsCfg,
        lastError: metaResult.ok ? '' : (metaResult.error || adsCfg.lastError),
        localAds: nextLocal
      }
    }, actor.ownerId);

    return res.status(201).json({
      ok: true,
      ad: newAd,
      syncedToMeta: Boolean(metaResult.ok),
      metaNote: metaResult.error || '',
      adsConfig: sanitizeAdsConfig(updated.adsConfig)
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.patch('/api/brands/:brandId/ads/:adId', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });

    const adId = String(req.params.adId || '').trim();
    const body = req.body || {};
    const adsCfg = sanitizeAdsConfig(brand.adsConfig);
    const dec = getDecryptedBrandCredentials(brand.id);
    const userToken = dec?.oauth?.facebook?.userAccessToken || '';

    const existingLocal = (adsCfg.localAds || []).find((a) => a.id === adId || a.metaAdId === adId);
    const patch = {
      ...(body.name !== undefined ? { name: String(body.name || '').trim().slice(0, 120) } : {}),
      ...(body.dailyBudgetClp !== undefined ? { dailyBudgetClp: Math.max(1000, Math.min(5000000, Math.round(Number(body.dailyBudgetClp || 5000)))) } : {}),
      ...(body.durationDays !== undefined ? { durationDays: Math.max(1, Math.min(90, Math.round(Number(body.durationDays || 7)))) } : {}),
      ...(body.headline !== undefined ? { headline: String(body.headline || '').trim().slice(0, 120) } : {}),
      ...(body.primaryText !== undefined ? { primaryText: String(body.primaryText || '').trim().slice(0, 600) } : {}),
      ...(body.destinationUrl !== undefined ? { destinationUrl: String(body.destinationUrl || '').trim().slice(0, 300) } : {})
    };

    const metaAdId = existingLocal?.metaAdId || (adId.startsWith('ad_') ? '' : adId);
    let metaSync = { ok: false, error: '' };
    if (userToken && metaAdId) {
      metaSync = await updateMetaAd({
        userAccessToken: userToken,
        metaAdId,
        metaCampaignId: existingLocal?.metaCampaignId || '',
        metaAdSetId: existingLocal?.metaAdSetId || '',
        patch
      });
    }

    let updatedAd = null;
    const nextLocal = (adsCfg.localAds || []).map((a) => {
      if (a.id === adId || a.metaAdId === adId) {
        updatedAd = sanitizeLocalAd({ ...a, ...patch, updatedAt: new Date().toISOString() });
        return updatedAd;
      }
      return a;
    });
    if (!updatedAd) {
      updatedAd = sanitizeLocalAd({ id: adId, metaAdId, ...patch, source: metaAdId ? 'meta' : 'local', updatedAt: new Date().toISOString() });
      nextLocal.unshift(updatedAd);
    }

    upsertBrand({
      id: brand.id,
      adsConfig: { ...adsCfg, localAds: nextLocal }
    }, actor.ownerId);

    return res.json({
      ok: true,
      ad: updatedAd,
      syncedToMeta: Boolean(metaSync.ok),
      metaNote: metaSync.error || ''
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.patch('/api/brands/:brandId/ads/:adId/status', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });

    const adId = String(req.params.adId || '').trim();
    const nextStatus = String(req.body?.status || '').toUpperCase() === 'ACTIVE' ? 'ACTIVE' : 'PAUSED';
    const adsCfg = sanitizeAdsConfig(brand.adsConfig);
    const dec = getDecryptedBrandCredentials(brand.id);
    const userToken = dec?.oauth?.facebook?.userAccessToken || '';

    const localTarget = (adsCfg.localAds || []).find((a) => a.id === adId || a.metaAdId === adId);
    const metaIdToCall = localTarget?.metaAdId || (adId.startsWith('ad_') ? '' : adId);
    let metaSync = { ok: false, error: '' };
    if (userToken && metaIdToCall) {
      metaSync = await setMetaAdStatus({ userAccessToken: userToken, metaAdId: metaIdToCall, status: nextStatus });
    }

    const nextLocal = (adsCfg.localAds || []).map((a) =>
      (a.id === adId || a.metaAdId === adId)
        ? { ...a, status: nextStatus, effectiveStatus: nextStatus, updatedAt: new Date().toISOString() }
        : a
    );
    upsertBrand({
      id: brand.id,
      adsConfig: { ...adsCfg, localAds: nextLocal }
    }, actor.ownerId);

    return res.json({
      ok: true,
      adId,
      status: nextStatus,
      syncedToMeta: Boolean(metaSync.ok),
      metaNote: metaSync.error || ''
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/brands/:brandId/ads/:adId', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });

    const adId = String(req.params.adId || '').trim();
    const adsCfg = sanitizeAdsConfig(brand.adsConfig);
    const dec = getDecryptedBrandCredentials(brand.id);
    const userToken = dec?.oauth?.facebook?.userAccessToken || '';
    const localTarget = (adsCfg.localAds || []).find((a) => a.id === adId || a.metaAdId === adId);
    const metaIdToCall = localTarget?.metaAdId || (adId.startsWith('ad_') ? '' : adId);

    let metaSync = { ok: false, error: '' };
    if (userToken && metaIdToCall) {
      metaSync = await deleteMetaAd({ userAccessToken: userToken, metaAdId: metaIdToCall });
    }

    const nextLocal = (adsCfg.localAds || []).filter((a) => a.id !== adId && a.metaAdId !== adId);
    upsertBrand({
      id: brand.id,
      adsConfig: { ...adsCfg, localAds: nextLocal }
    }, actor.ownerId);

    return res.json({
      ok: true,
      adId,
      syncedToMeta: Boolean(metaSync.ok),
      metaNote: metaSync.error || ''
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/brands/:brandId/ads/oauth/start', (req, res) => {
  try {
    const actor = resolveActor(req);
    const brand = getBrand(req.params.brandId, actor.ownerId);
    if (!brand) return res.status(404).json({ ok: false, error: 'Página no encontrada.' });
    if (brand.adsConfig?.disconnected) {
      upsertBrand({ id: brand.id, adsConfig: { ...sanitizeAdsConfig(brand.adsConfig), disconnected: false } }, actor.ownerId);
    }
    const authUrl = buildAdsOAuthUrl({
      brandId: brand.id,
      ownerId: actor.ownerId,
      channel: req.query.channel === 'mobile' ? 'mobile' : 'web',
      publicBaseUrl: PUBLIC_BASE_URL,
      signStateFn: socialOAuth.signOAuthState
    });
    if (req.query.json === '1') return res.json({ ok: true, url: authUrl });
    return res.redirect(302, authUrl);
  } catch (err) {
    if (req.query.json === '1' || req.headers.accept?.includes('application/json')) {
      return res.status(400).json({ ok: false, error: err.message });
    }
    return res.status(400).send(err.message);
  }
});

app.use(express.static(DOCS_DIR, { extensions: ['html'] }));
app.get('*', (_req, res) => {
  res.sendFile(path.join(DOCS_DIR, 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Trimix] Servidor activo en http://0.0.0.0:${PORT}`);
    startDailyScheduler();
    // Revisión activa de bandeja de entrada (Instagram DM y Messenger) cada 60s para todas las páginas con Chat Bot encendido
    setInterval(() => {
      pollAllEnabledChatbots({
        listAllBrands: listAllBrandsInternal,
        getDecryptedCredentials: getDecryptedBrandCredentials,
        onReplyLogged: appendBrandChatbotLog
      }).catch(() => {});
    }, 60 * 1000).unref?.();
  });
}

module.exports = { app };
