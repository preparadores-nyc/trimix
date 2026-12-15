'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DATA_DIR } = require('../vault/cryptoVault');
const { generateTrimixBatch } = require('../creative/trimixRenderer');
const { publishToMetaSuiteHeadless, publishToTikTokHeadless } = require('../rpa/socialPublisher');

const STATE_FILE = path.join(DATA_DIR, 'trimix-state.json');
const BATCHES_DIR = path.join(DATA_DIR, 'batches');

function defaultBrands() {
  return [
    {
      id: 'preparadores-nyc',
      name: 'Preparadores NYC Chile',
      shortBadge: 'ÚNICOS EN CHILE',
      uniqueBadge: 'ÚNICOS EN CHILE CON ESTE SOFTWARE',
      pillWin: '$0 adelantado · Menos de 2 min',
      website: 'preparadoresnyc.com',
      whatsapp: '+56 9 3368 6427',
      logoUrl: 'https://49659256.fs1.hubspotusercontent-na1.net/hubfs/49659256/PDFS/LOGOS%20AFP/logo%20miniatura%20preparadores%20nyc.png',
      palette: 'nycCoral',
      schedule: {
        enabled: false,
        time: '11:00',
        timezone: 'America/Santiago',
        targets: ['facebook', 'instagram', 'tiktok'],
        lastRunDate: null
      },
      topics: [
        {
          slug: 'paquete-arriendo',
          tag: 'ARRIENDOS CHILE · PACK COMPLETO',
          headline: 'Tu paquete de arriendo',
          accent: 'en menos de 2 min',
          painUser: '@buscando_depto',
          painMsg: 'Me piden mil papeles y en otros lados cobran antes.',
          painPill: 'Horas perdidas · Piden abono previo',
          winUser: '@arriendo_aprobado',
          winMsg: '¡Revisé todo gratis y lo enviaron en 2 minutos! 🙌',
          panelTitle: 'PAQUETE ARRIENDO AUTOMÁTICO',
          ctaLabel: 'VER VISTA PREVIA GRATIS',
          ctaUrl: 'preparadoresnyc.com/chile/',
          palette: 'nycRoyal',
          cards: [
            { icon: '📄', title: '6 Liquidaciones', desc: 'Cálculo legal chileno exacto', tag: 'LISTO', time: '0:30 min' },
            { icon: '🏛️', title: '12 Cotizaciones AFP', desc: 'Todas las AFP ordenadas', tag: 'PDF REAL', time: '1:10 min' },
            { icon: '✍️', title: 'Contrato + DICOM', desc: 'Listo para presentar', tag: '$0 ANTES', time: '1:45 min' }
          ]
        },
        {
          slug: 'edita-tu-documento',
          tag: 'EXCLUSIVO · CUALQUIER PDF',
          headline: 'Edita tu propio PDF',
          accent: '100% idéntico',
          painUser: '@cliente_urgente',
          painMsg: 'Al editar mi PDF se descuadra todo el formato.',
          painPill: 'Se rompen tablas y tipografías',
          winUser: '@cliente_feliz',
          winMsg: '¡Quedó idéntico al original y llegó en 2 min! ✨',
          panelTitle: 'EDITOR QUIRÚRGICO 1:1',
          ctaLabel: 'EDITAR MI PDF AHORA',
          ctaUrl: 'preparadoresnyc.com/servicios/edita-tu-documento.html',
          palette: 'nycCoral',
          cards: [
            { icon: '📎', title: 'Sube 1 a 6 archivos', desc: 'PDF multipágina o foto', tag: '24/7', time: '0:20 min' },
            { icon: '✨', title: 'Diseño 1:1 intacto', desc: 'Firmas, logos y tablas reales', tag: 'ÚNICOS', time: '1:05 min' },
            { icon: '👀', title: 'Revisas primero', desc: 'Sin transferir por adelantado', tag: '$0 ANTES', time: '1:50 min' }
          ]
        },
        {
          slug: 'carpeta-tributaria',
          tag: 'SII CHILE · EMPRESAS Y HONORARIOS',
          headline: 'Tu Carpeta Tributaria',
          accent: 'lista al instante',
          painUser: '@pyme_chile',
          painMsg: 'El banco me pide la carpeta hoy y nadie responde.',
          painPill: 'Esperas eternas · Piden depósito',
          winUser: '@empresa_ok',
          winMsg: '¡36 F29 y 3 F22 cuadrados en menos de 2 min! 🚀',
          panelTitle: 'GENERADOR TRIBUTARIO SII',
          ctaLabel: 'SOLICITAR CARPETA SII',
          ctaUrl: 'preparadoresnyc.com/servicios/carpeta-tributaria.html',
          palette: 'nycIndigo',
          cards: [
            { icon: '📊', title: '36 F29 + 3 F22', desc: 'Cuadratura mensual exacta', tag: 'EXACTO', time: '0:40 min' },
            { icon: '📑', title: 'Regular o Honorarios', desc: '1ª y 2ª Categoría Chile', tag: 'PDF REAL', time: '1:15 min' },
            { icon: '⚡', title: 'Envío automático', desc: '$0 adelantado · Ves primero', tag: '< 2 MIN', time: '1:50 min' }
          ]
        },
        {
          slug: 'cotizaciones-afp',
          tag: 'CERTIFICADO PREVISIONAL AL INSTANTE',
          headline: 'Cotizaciones AFP',
          accent: '12 meses al instante',
          painUser: '@cliente_esperando',
          painMsg: 'Llevo horas esperando mi certificado y me piden abono.',
          painPill: '8h de espera · Piden abono previo',
          winUser: '@cliente_feliz',
          winMsg: '¡Qué rápido! Revisé primero gratis y listo en 2 min 🙌',
          panelTitle: 'CERTIFICADO COTIZACIONES AFP',
          ctaLabel: 'PEDIR VISTA PREVIA GRATIS',
          ctaUrl: 'preparadoresnyc.com/servicios/certificado-cotizaciones.html',
          palette: 'nycTeal',
          cards: [
            { icon: '🏛️', title: 'Todas las AFP', desc: 'Formato corporativo Chile', tag: 'LISTO', time: '0:30 min' },
            { icon: '📅', title: 'Últimos 12 meses', desc: 'Renta y empleador al día', tag: 'EXACTO', time: '1:05 min' },
            { icon: '👁️', title: 'Revisas primero', desc: '$0 por adelantado', tag: '< 2 MIN', time: '1:45 min' }
          ]
        }
      ]
    },
    {
      id: 'mi-marca',
      name: 'Mi Negocio Pro',
      shortBadge: 'AUTOMATIZADO 24/7',
      uniqueBadge: 'ÚNICOS EN CHILE CON ESTE SOFTWARE',
      pillWin: '$0 adelantado · Menos de 2 min',
      website: 'tunegocio.cl',
      whatsapp: '+56 9 0000 0000',
      logoUrl: '',
      palette: 'nycBlue',
      schedule: {
        enabled: false,
        time: '10:30',
        timezone: 'America/Santiago',
        targets: ['facebook', 'instagram', 'tiktok'],
        lastRunDate: null
      },
      topics: [
        {
          slug: 'servicio-1',
          tag: 'SERVICIO ESTRELLA',
          headline: 'Tu servicio digital',
          accent: 'listo en minutos',
          painUser: '@cliente_actual',
          painMsg: 'En otros lados tardan días en responder.',
          painPill: 'Demoras y trámites manuales',
          winUser: '@cliente_feliz',
          winMsg: '¡Atención automática y resultado inmediato! ⭐',
          panelTitle: 'PANEL AUTOMATIZADO',
          ctaLabel: 'COTIZAR GRATIS',
          ctaUrl: 'tunegocio.cl',
          palette: 'nycBlue',
          cards: [
            { icon: '⚡', title: 'Proceso rápido', desc: 'Resultados en menos de 2 min', tag: '24/7', time: '0:30 min' },
            { icon: '🛡️', title: 'Sin pago previo', desc: 'Ves el avance primero', tag: '$0 ANTES', time: '1:00 min' },
            { icon: '📲', title: 'Todo digital', desc: 'Directo desde tu celular', tag: 'ONLINE', time: '1:45 min' }
          ]
        },
        {
          slug: 'servicio-2',
          tag: 'CALIDAD PREMIUM',
          headline: 'Resultados reales',
          accent: 'sin complicaciones',
          painUser: '@empresa_cl',
          painMsg: 'Necesito resolver esto hoy sin perder tiempo.',
          painPill: 'Filas y esperas innecesarias',
          winUser: '@cliente_pro',
          winMsg: '¡Súper simple, claro y rápido! 🚀',
          panelTitle: 'SOLUCIÓN EMPRESARIAL',
          ctaLabel: 'PROBAR AHORA',
          ctaUrl: 'tunegocio.cl',
          palette: 'nycIndigo',
          cards: [
            { icon: '✅', title: 'Cero errores', desc: 'Formato profesional limpio', tag: 'EXACTO', time: '0:35 min' },
            { icon: '👀', title: 'Vista previa', desc: 'Apruebas antes de pagar', tag: 'GRATIS', time: '1:10 min' },
            { icon: '⚡', title: 'Entrega récord', desc: 'Envío automático al instante', tag: '< 2 MIN', time: '1:50 min' }
          ]
        },
        {
          slug: 'servicio-3',
          tag: 'ATENCIÓN 24/7',
          headline: 'Tu aliado digital',
          accent: 'siempre activo',
          painUser: '@usuario_cl',
          painMsg: 'Nadie atiende fuera de horario de oficina.',
          painPill: 'Horarios limitados',
          winUser: '@cliente_247',
          winMsg: '¡Me atendió en segundos un domingo! 🙌',
          panelTitle: 'PLATAFORMA 24/7',
          ctaLabel: 'COMENZAR AHORA',
          ctaUrl: 'tunegocio.cl',
          palette: 'nycTeal',
          cards: [
            { icon: '🤖', title: '100% Automático', desc: 'Funciona día y noche', tag: '24/7', time: '0:20 min' },
            { icon: '💬', title: 'Soporte directo', desc: 'Atención clara por WhatsApp', tag: 'CHILE', time: '1:00 min' },
            { icon: '🏆', title: 'Garantía total', desc: 'Satisfacción asegurada', tag: 'TOP', time: '1:40 min' }
          ]
        }
      ]
    }
  ];
}

function readState() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BATCHES_DIR, { recursive: true });
  if (!fs.existsSync(STATE_FILE)) {
    const initial = { brands: defaultBrands(), jobs: [] };
    fs.writeFileSync(STATE_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (!Array.isArray(parsed.brands) || !parsed.brands.length) parsed.brands = defaultBrands();
    if (!Array.isArray(parsed.jobs)) parsed.jobs = [];
    return parsed;
  } catch {
    return { brands: defaultBrands(), jobs: [] };
  }
}

function writeState(state) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, STATE_FILE);
}

function listBrands() {
  return readState().brands;
}

function getBrand(brandId) {
  return listBrands().find((b) => b.id === brandId) || null;
}

function upsertBrand(payload) {
  const state = readState();
  const id = String(payload.id || payload.name || `marca-${Date.now()}`)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || `marca-${Date.now()}`;

  const idx = state.brands.findIndex((b) => b.id === id);
  const prev = idx >= 0 ? state.brands[idx] : {
    id,
    topics: defaultBrands()[1].topics,
    schedule: { enabled: false, time: '11:00', timezone: 'America/Santiago', targets: ['facebook', 'instagram', 'tiktok'], lastRunDate: null }
  };

  const merged = {
    ...prev,
    ...payload,
    id,
    schedule: {
      ...(prev.schedule || {}),
      ...(payload.schedule || {})
    },
    topics: Array.isArray(payload.topics) && payload.topics.length ? payload.topics : prev.topics
  };

  if (idx >= 0) state.brands[idx] = merged;
  else state.brands.push(merged);
  writeState(state);
  return merged;
}

function listJobs(limit = 25) {
  return readState().jobs.slice(0, limit);
}

function getJob(jobId) {
  return readState().jobs.find((j) => j.id === jobId) || null;
}

function saveJob(job) {
  const state = readState();
  const idx = state.jobs.findIndex((j) => j.id === job.id);
  if (idx >= 0) state.jobs[idx] = job;
  else state.jobs.unshift(job);
  state.jobs = state.jobs.slice(0, 40);
  writeState(state);
  return job;
}

/**
 * Ejecuta un lote completo Trimix:
 *   1. Genera 3 Historias (9:16) + 1 Flyer Feed (4:5) + 1 Video Reel MP4 (9:16)
 *   2. Si mode === 'publish', ejecuta Playwright headless oculto en FB, IG y TikTok
 */
function startTrimixBatchJob({ brandId, mode = 'preview', targets = ['facebook', 'instagram', 'tiktok'], dayOffset = 0 }) {
  const brand = getBrand(brandId);
  if (!brand) throw new Error(`Marca no encontrada: ${brandId}`);

  const jobId = `job_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const outDir = path.join(BATCHES_DIR, jobId);

  const job = {
    id: jobId,
    brandId: brand.id,
    brandName: brand.name,
    mode,
    targets,
    status: 'running',
    needs2FA: null,
    createdAt: new Date().toISOString(),
    finishedAt: null,
    logs: [`[${new Date().toISOString()}] Iniciando Trimix (${mode}) para ${brand.name}...`],
    manifest: null,
    results: null
  };
  saveJob(job);

  const appendLog = (msg) => {
    job.logs.push(`[${new Date().toLocaleTimeString('es-CL', { hour12: false })}] ${msg}`);
    saveJob(job);
  };

  setImmediate(async () => {
    try {
      const manifest = await generateTrimixBatch({
        brand,
        outDir,
        batchId: jobId,
        dayOffset,
        includeVideo: true,
        onProgress: appendLog
      });
      job.manifest = manifest;
      appendLog('Piezas generadas con éxito: 3 Historias + 1 Flyer Feed + Video Reel.');

      if (mode === 'publish') {
        const results = { meta: null, tiktok: null };

        if (targets.includes('facebook') || targets.includes('instagram')) {
          results.meta = await publishToMetaSuiteHeadless({
            brandId: brand.id,
            manifest,
            outDir,
            jobId,
            targets,
            log: appendLog,
            onNeed2FA: (platform) => {
              job.needs2FA = platform;
              job.status = 'waiting_2fa';
              saveJob(job);
            }
          });
          job.needs2FA = null;
          if (results.meta.ok) {
            appendLog(`Meta Suite OK: ${results.meta.storiesPublished} historias + 1 ${results.meta.feedType}.`);
          } else {
            appendLog(`Meta Suite aviso (${results.meta.code}): ${results.meta.message}`);
          }
        }

        if (targets.includes('tiktok')) {
          results.tiktok = await publishToTikTokHeadless({
            brandId: brand.id,
            manifest,
            outDir,
            log: appendLog
          });
          if (results.tiktok.ok) {
            appendLog('TikTok OK: Reel publicado correctamente.');
          } else {
            appendLog(`TikTok aviso (${results.tiktok.code}): ${results.tiktok.message}`);
          }
        }

        job.results = results;
        const anyError =
          (results.meta && !results.meta.ok) ||
          (results.tiktok && !results.tiktok.ok && !results.tiktok.skipped);
        job.status = anyError ? 'completed_with_warnings' : 'completed';
      } else {
        job.status = 'completed';
      }
    } catch (err) {
      appendLog(`Error fatal: ${err.message}`);
      job.status = 'failed';
    } finally {
      job.finishedAt = new Date().toISOString();
      saveJob(job);
    }
  });

  return job;
}

function getLocalClock(tz = 'America/Santiago') {
  const now = new Date();
  const dateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
  const hm = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(now);
  return { dateKey, hm };
}

let schedulerTimer = null;
function startDailyScheduler() {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(() => {
    try {
      const state = readState();
      for (const brand of state.brands) {
        const sc = brand.schedule || {};
        if (!sc.enabled || !sc.time) continue;
        const { dateKey, hm } = getLocalClock(sc.timezone || 'America/Santiago');
        if (hm === sc.time && sc.lastRunDate !== dateKey) {
          sc.lastRunDate = dateKey;
          writeState(state);
          startTrimixBatchJob({
            brandId: brand.id,
            mode: 'publish',
            targets: sc.targets || ['facebook', 'instagram', 'tiktok'],
            dayOffset: 0
          });
        }
      }
    } catch {}
  }, 30000);
}

module.exports = {
  BATCHES_DIR,
  listBrands,
  getBrand,
  upsertBrand,
  listJobs,
  getJob,
  startTrimixBatchJob,
  startDailyScheduler
};
