'use strict';

require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const multer = require('multer');
const {
  DATA_DIR,
  saveBrandCredentials,
  getBrandCredentialSummary,
  clearSessionCookies
} = require('./vault/cryptoVault');
const {
  BATCHES_DIR,
  listBrands,
  getBrand,
  upsertBrand,
  listJobs,
  getJob,
  startTrimixBatchJob,
  startDailyScheduler
} = require('./jobs/scheduler');
const { listPlans, getPlan, recommendPlanForSelection, assertPlanAllowsAction } = require('./plans/planCatalog');
const { registerUser, loginUser, verifyToken, getUserById, sanitizeUser, updateUserPlan } = require('./auth/userStore');
const { analyzeConnectedPage } = require('./analyzer/pageAnalyzer');
const { submitTwoFactorCode } = require('./rpa/socialPublisher');

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT || 3600);
const LOGOS_DIR = path.join(DATA_DIR, 'logos');
const DOCS_DIR = path.join(__dirname, '..', 'docs');
fs.mkdirSync(LOGOS_DIR, { recursive: true });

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
  const auth = verifyToken(req.headers.authorization || '');
  if (auth?.sub) {
    const user = getUserById(auth.sub);
    if (user) return { ownerId: user.id, user: sanitizeUser(user), isGuest: false };
  }
  return {
    ownerId: 'guest',
    user: { id: 'guest', name: 'Visitante', planId: 'trial', usage: { month: new Date().toISOString().slice(0, 7), batches: 0 } },
    isGuest: true
  };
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

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'trimix', status: 'operational' });
});

// Planes comerciales y recomendación dinámica
app.get('/api/plans', (_req, res) => {
  res.json({ ok: true, plans: listPlans() });
});

app.post('/api/plans/recommend', (req, res) => {
  const rec = recommendPlanForSelection(req.body || {});
  res.json({ ok: true, recommended: rec });
});

// Registro / Login de clientes Trimix
app.post('/api/auth/register', (req, res) => {
  try {
    const result = registerUser(req.body || {});
    res.json({ ok: true, ...result, plan: getPlan(result.user.planId) });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const result = loginUser(req.body || {});
    res.json({ ok: true, ...result, plan: getPlan(result.user.planId) });
  } catch (err) {
    res.status(401).json({ ok: false, error: err.message });
  }
});

app.get('/api/auth/me', (req, res) => {
  const actor = resolveActor(req);
  res.json({
    ok: true,
    isGuest: actor.isGuest,
    user: actor.user,
    plan: getPlan(actor.user.planId)
  });
});

app.post('/api/auth/plan', (req, res) => {
  const actor = resolveActor(req);
  if (actor.isGuest) return res.status(401).json({ ok: false, error: 'Inicia sesión o crea tu cuenta gratis para activar un plan.' });
  try {
    const user = updateUserPlan(actor.user.id, req.body?.planId);
    res.json({ ok: true, user, plan: getPlan(user.planId) });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Analizador automático de página / perfil conectado
app.post('/api/analyzer', async (req, res) => {
  try {
    const actor = resolveActor(req);
    const analysis = await analyzeConnectedPage(req.body || {});
    const brandId = req.body?.brandId || listBrands(actor.ownerId)[0]?.id;
    const saved = upsertBrand({
      id: brandId,
      name: analysis.analyzed.name,
      uniqueBadge: analysis.analyzed.uniqueBadge,
      shortBadge: analysis.analyzed.shortBadge,
      pillWin: analysis.analyzed.pillWin,
      website: analysis.analyzed.website,
      whatsapp: analysis.analyzed.whatsapp,
      logoUrl: analysis.analyzed.logoUrl || '/assets/trimix-symbol.png',
      palette: analysis.analyzed.palette,
      topics: analysis.analyzed.topics
    }, actor.ownerId);
    res.json({ ok: true, analyzed: analysis.analyzed, brand: saved });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Marcas del usuario
app.get('/api/brands', (req, res) => {
  const actor = resolveActor(req);
  const brands = listBrands(actor.ownerId).map((b) => ({
    ...b,
    credentials: getBrandCredentialSummary(b.id)
  }));
  res.json({ ok: true, brands, plan: getPlan(actor.user.planId) });
});

app.post('/api/brands', (req, res) => {
  try {
    const actor = resolveActor(req);
    const saved = upsertBrand(req.body || {}, actor.ownerId);
    res.json({ ok: true, brand: { ...saved, credentials: getBrandCredentialSummary(saved.id) } });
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
  res.json({ ok: true, summary: getBrandCredentialSummary(req.params.brandId) });
});

app.post('/api/brands/:brandId/credentials', (req, res) => {
  const actor = resolveActor(req);
  if (!getBrand(req.params.brandId, actor.ownerId)) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  const summary = saveBrandCredentials(req.params.brandId, req.body || {});
  res.json({ ok: true, summary });
});

app.post('/api/brands/:brandId/sessions/clear', (req, res) => {
  const actor = resolveActor(req);
  if (!getBrand(req.params.brandId, actor.ownerId)) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  clearSessionCookies(req.params.brandId, req.body?.platform || 'all');
  res.json({ ok: true, summary: getBrandCredentialSummary(req.params.brandId) });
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

// Ejecución de generación y publicación
app.post('/api/jobs/run', (req, res) => {
  try {
    const actor = resolveActor(req);
    const defaultBrand = listBrands(actor.ownerId)[0]?.id;
    const { brandId = defaultBrand, mode = 'preview', targets = ['instagram', 'facebook'], dayOffset = 0 } = req.body || {};
    const job = startTrimixBatchJob({ brandId, ownerId: actor.ownerId, mode, targets, dayOffset });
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
