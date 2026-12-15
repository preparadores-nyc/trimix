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
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Trimix-Pin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: '5mb' }));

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
  res.json({
    ok: true,
    service: 'trimix',
    version: '1.0.0',
    features: ['v2.5-flyer-generator', 'mp4-reels-ffmpeg', 'aes256-vault', 'playwright-headless-publisher', 'android-web-api'],
    timestamp: new Date().toISOString()
  });
});

app.get('/api/brands', (_req, res) => {
  const brands = listBrands().map((b) => ({
    ...b,
    credentials: getBrandCredentialSummary(b.id)
  }));
  res.json({ ok: true, brands });
});

app.post('/api/brands', (req, res) => {
  try {
    const saved = upsertBrand(req.body || {});
    res.json({ ok: true, brand: { ...saved, credentials: getBrandCredentialSummary(saved.id) } });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/brands/:brandId/logo', uploadLogo.single('logo'), (req, res) => {
  const brand = getBrand(req.params.brandId);
  if (!brand) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  if (!req.file) return res.status(400).json({ ok: false, error: 'Archivo logo requerido' });
  const updated = upsertBrand({ id: brand.id, logoUrl: req.file.path });
  res.json({ ok: true, brand: updated, logoPath: `/api/logos/${path.basename(req.file.path)}` });
});

app.get('/api/logos/:file', (req, res) => {
  const safe = path.basename(req.params.file);
  const full = path.join(LOGOS_DIR, safe);
  if (!fs.existsSync(full)) return res.status(404).end();
  res.sendFile(full);
});

app.get('/api/brands/:brandId/credentials', (req, res) => {
  if (!getBrand(req.params.brandId)) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  res.json({ ok: true, summary: getBrandCredentialSummary(req.params.brandId) });
});

app.post('/api/brands/:brandId/credentials', (req, res) => {
  if (!getBrand(req.params.brandId)) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  const summary = saveBrandCredentials(req.params.brandId, req.body || {});
  res.json({ ok: true, summary });
});

app.post('/api/brands/:brandId/sessions/clear', (req, res) => {
  if (!getBrand(req.params.brandId)) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  clearSessionCookies(req.params.brandId, req.body?.platform || 'all');
  res.json({ ok: true, summary: getBrandCredentialSummary(req.params.brandId) });
});

app.post('/api/brands/:brandId/schedule', (req, res) => {
  const brand = getBrand(req.params.brandId);
  if (!brand) return res.status(404).json({ ok: false, error: 'Marca no encontrada' });
  const updated = upsertBrand({
    id: brand.id,
    schedule: {
      enabled: Boolean(req.body?.enabled),
      time: String(req.body?.time || brand.schedule?.time || '11:00'),
      timezone: String(req.body?.timezone || 'America/Santiago'),
      targets: Array.isArray(req.body?.targets) ? req.body.targets : (brand.schedule?.targets || ['facebook', 'instagram', 'tiktok'])
    }
  });
  res.json({ ok: true, schedule: updated.schedule });
});

app.post('/api/jobs/run', (req, res) => {
  try {
    const { brandId = 'preparadores-nyc', mode = 'preview', targets = ['facebook', 'instagram', 'tiktok'], dayOffset = 0 } = req.body || {};
    const job = startTrimixBatchJob({ brandId, mode, targets, dayOffset });
    res.json({ ok: true, job });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/jobs', (_req, res) => {
  res.json({ ok: true, jobs: listJobs(25) });
});

app.get('/api/jobs/:jobId', (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return res.status(404).json({ ok: false, error: 'Trabajo no encontrado' });
  res.json({ ok: true, job });
});

app.post('/api/jobs/:jobId/2fa', (req, res) => {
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
