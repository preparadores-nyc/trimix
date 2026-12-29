'use strict';

/**
 * Almacén a Nivel de Cuenta para Plantillas Guardables por Sección y Plantillas Completas de Página.
 * Todas las plantillas guardadas pertenecen a `ownerId` (la cuenta del cliente) y son visibles
 * e invocables desde CUALQUIER página gestionada dentro de esa misma cuenta.
 *
 * Secciones soportadas:
 *   - `topics`: Paso 3 (modo de temas, 1-20 productos diarios, tema fijo/por día, enfoques e indicaciones)
 *   - `flyer_design`: Paso 4 (plantilla fija o rotativa, logo, tamaños de textos, 48 paletas degradado/fijo, foto producto)
 *   - `reel_design`: Paso 4 (estilo Reel, rotativo, prompt, duración, ritmo, música, subtítulos, 48 paletas degradado/fijo)
 *   - `schedule`: Paso 5 (hora diaria 05:00-18:00, canales y zona horaria)
 *   - `full_page`: Paso 5 · Publicar (Plantilla Completa de Página: guarda TODA la configuración del momento)
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DATA_DIR } = require('../vault/cryptoVault');

const PRESET_TEMPLATES_FILE = path.join(DATA_DIR, 'trimix-preset-templates.json');

const PRESET_SECTIONS = [
  { id: 'topics', label: 'Temas y enfoque (Paso 3)' },
  { id: 'flyer_design', label: 'Diseño de Flyer (Paso 4)' },
  { id: 'reel_design', label: 'Video Reel (Paso 4)' },
  { id: 'schedule', label: 'Programación diaria (Paso 5)' },
  { id: 'full_page', label: 'Plantilla completa de página' }
];

const VALID_SECTION_IDS = new Set(PRESET_SECTIONS.map((s) => s.id));

function readStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(PRESET_TEMPLATES_FILE)) {
    return { presets: [] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(PRESET_TEMPLATES_FILE, 'utf8'));
    return { presets: Array.isArray(parsed?.presets) ? parsed.presets : [] };
  } catch {
    return { presets: [] };
  }
}

function writeStore(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${PRESET_TEMPLATES_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, PRESET_TEMPLATES_FILE);
}

function extractSectionSnapshotFromBrand(brand = {}, section = 'full_page', extraCopy = null) {
  const sec = VALID_SECTION_IDS.has(section) ? section : 'full_page';
  const topicsSnap = {
    topicMode: brand?.topicMode || 'auto',
    dailyStoriesProductCount: Number(brand?.dailyStoriesProductCount || 1),
    customScope: brand?.customScope || 'all_days',
    customTopic: String(brand?.customTopic || ''),
    dailyCustomTopics: (brand?.dailyCustomTopics && typeof brand.dailyCustomTopics === 'object') ? brand.dailyCustomTopics : {},
    contentAngles: Array.isArray(brand?.contentAngles) ? brand.contentAngles : ['detallar_pedido', 'como_solicitar', 'beneficios_diferenciales'],
    contentCustomPrompt: String(brand?.contentCustomPrompt || '')
  };
  const flyerSnap = {
    storyTemplateId: brand?.storyTemplateId || 'glass-pink',
    feedTemplateId: brand?.feedTemplateId || brand?.storyTemplateId || 'glass-pink',
    templateCategory: brand?.templateCategory || 'glassmorphism',
    templateRotation: (brand?.templateRotation && typeof brand.templateRotation === 'object')
      ? brand.templateRotation
      : { enabled: false, templateIds: [] },
    flyerStyleConfig: (brand?.flyerStyleConfig && typeof brand.flyerStyleConfig === 'object')
      ? JSON.parse(JSON.stringify(brand.flyerStyleConfig))
      : {}
  };
  const reelSnap = {
    reelConfig: (brand?.reelConfig && typeof brand.reelConfig === 'object')
      ? JSON.parse(JSON.stringify(brand.reelConfig))
      : {}
  };
  const scheduleSnap = {
    schedule: {
      time: String(brand?.schedule?.time || '11:00'),
      timezone: String(brand?.schedule?.timezone || 'America/Santiago'),
      targets: Array.isArray(brand?.schedule?.targets) && brand.schedule.targets.length
        ? brand.schedule.targets
        : ['instagram', 'facebook']
    }
  };

  if (sec === 'topics') return topicsSnap;
  if (sec === 'flyer_design') return flyerSnap;
  if (sec === 'reel_design') return reelSnap;
  if (sec === 'schedule') return scheduleSnap;
  return {
    topics: topicsSnap,
    flyer_design: flyerSnap,
    reel_design: reelSnap,
    schedule: scheduleSnap,
    ...(extraCopy && typeof extraCopy === 'object' ? { copy: JSON.parse(JSON.stringify(extraCopy)) } : {})
  };
}

function buildBrandPatchFromPreset(preset) {
  if (!preset || typeof preset !== 'object') return {};
  const sec = preset.section;
  const cfg = (preset.config && typeof preset.config === 'object') ? preset.config : {};

  if (sec === 'topics') {
    return {
      topicMode: cfg.topicMode,
      dailyStoriesProductCount: cfg.dailyStoriesProductCount,
      customScope: cfg.customScope,
      customTopic: cfg.customTopic,
      dailyCustomTopics: cfg.dailyCustomTopics,
      contentAngles: cfg.contentAngles,
      contentCustomPrompt: cfg.contentCustomPrompt
    };
  }
  if (sec === 'flyer_design') {
    return {
      storyTemplateId: cfg.storyTemplateId,
      feedTemplateId: cfg.feedTemplateId || cfg.storyTemplateId,
      ...(cfg.templateCategory ? { templateCategory: cfg.templateCategory } : {}),
      templateRotation: cfg.templateRotation,
      flyerStyleConfig: cfg.flyerStyleConfig
    };
  }
  if (sec === 'reel_design') {
    return {
      reelConfig: cfg.reelConfig
    };
  }
  if (sec === 'schedule') {
    const sc = cfg.schedule || cfg;
    return {
      schedule: {
        time: sc.time || '11:00',
        timezone: sc.timezone || 'America/Santiago',
        targets: Array.isArray(sc.targets) && sc.targets.length ? sc.targets : ['instagram', 'facebook']
      }
    };
  }
  // full_page: aplica todas las secciones a la vez sin sobrescribir nombre/logo/redes de la página destino
  const t = cfg.topics || {};
  const f = cfg.flyer_design || {};
  const r = cfg.reel_design || {};
  const s = (cfg.schedule && cfg.schedule.schedule) ? cfg.schedule.schedule : (cfg.schedule || {});
  return {
    ...(t.topicMode ? { topicMode: t.topicMode } : {}),
    ...(t.dailyStoriesProductCount ? { dailyStoriesProductCount: t.dailyStoriesProductCount } : {}),
    ...(t.customScope ? { customScope: t.customScope } : {}),
    ...(t.customTopic !== undefined ? { customTopic: t.customTopic } : {}),
    ...(t.dailyCustomTopics ? { dailyCustomTopics: t.dailyCustomTopics } : {}),
    ...(Array.isArray(t.contentAngles) ? { contentAngles: t.contentAngles } : {}),
    ...(t.contentCustomPrompt !== undefined ? { contentCustomPrompt: t.contentCustomPrompt } : {}),
    ...(f.storyTemplateId ? { storyTemplateId: f.storyTemplateId, feedTemplateId: f.feedTemplateId || f.storyTemplateId } : {}),
    ...(f.templateCategory ? { templateCategory: f.templateCategory } : {}),
    ...(f.templateRotation ? { templateRotation: f.templateRotation } : {}),
    ...(f.flyerStyleConfig ? { flyerStyleConfig: f.flyerStyleConfig } : {}),
    ...(r.reelConfig ? { reelConfig: r.reelConfig } : {}),
    ...(s.time ? {
      schedule: {
        time: s.time,
        timezone: s.timezone || 'America/Santiago',
        targets: Array.isArray(s.targets) && s.targets.length ? s.targets : ['instagram', 'facebook']
      }
    } : {})
  };
}

function listPresetTemplates(ownerId = 'guest', section = '') {
  const cleanOwner = String(ownerId || 'guest').trim();
  const cleanSec = String(section || '').trim();
  return readStore().presets
    .filter((p) => p.ownerId === cleanOwner && (!cleanSec || p.section === cleanSec))
    .sort((a, b) => Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0));
}

function getPresetTemplateById(presetId, ownerId = 'guest') {
  const cleanOwner = String(ownerId || 'guest').trim();
  return readStore().presets.find((p) => p.id === presetId && p.ownerId === cleanOwner) || null;
}

function savePresetTemplate({ ownerId = 'guest', section = 'full_page', name = '', sourceBrandName = '', config = {}, overwriteId = '' }) {
  const cleanOwner = String(ownerId || 'guest').trim();
  const cleanSec = VALID_SECTION_IDS.has(String(section || '').trim()) ? String(section).trim() : 'full_page';
  const secMeta = PRESET_SECTIONS.find((s) => s.id === cleanSec);
  const cleanName = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 72) || `${secMeta?.label || 'Plantilla'} ${new Date().toLocaleDateString('es-CL')}`;
  const db = readStore();
  const now = new Date().toISOString();

  // Sobreescribir plantilla existente por ID o por nombre exacto en la misma sección
  const targetId = String(overwriteId || '').trim();
  let existingIdx = -1;
  if (targetId) {
    existingIdx = db.presets.findIndex((p) => p.id === targetId && p.ownerId === cleanOwner);
  }
  if (existingIdx < 0 && cleanName) {
    existingIdx = db.presets.findIndex(
      (p) => p.ownerId === cleanOwner && p.section === cleanSec && String(p.name || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
  }
  if (existingIdx >= 0) {
    db.presets[existingIdx] = {
      ...db.presets[existingIdx],
      name: cleanName || db.presets[existingIdx].name,
      sourceBrandName: String(sourceBrandName || db.presets[existingIdx].sourceBrandName || '').trim().slice(0, 64),
      config: JSON.parse(JSON.stringify(config || {})),
      updatedAt: now
    };
    writeStore(db);
    return db.presets[existingIdx];
  }

  const entry = {
    id: `pst_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    ownerId: cleanOwner,
    section: cleanSec,
    sectionLabel: secMeta?.label || cleanSec,
    name: cleanName,
    sourceBrandName: String(sourceBrandName || '').trim().slice(0, 64),
    config: JSON.parse(JSON.stringify(config || {})),
    createdAt: now,
    updatedAt: now
  };
  db.presets.unshift(entry);
  db.presets = db.presets.slice(0, 300);
  writeStore(db);
  return entry;
}

function renamePresetTemplate(presetId, ownerId = 'guest', nextName = '') {
  const cleanOwner = String(ownerId || 'guest').trim();
  const cleanName = String(nextName || '').replace(/\s+/g, ' ').trim().slice(0, 72);
  if (!cleanName) throw new Error('Escribe un nombre válido para la plantilla.');
  const db = readStore();
  const idx = db.presets.findIndex((p) => p.id === presetId && p.ownerId === cleanOwner);
  if (idx < 0) return null;
  db.presets[idx] = { ...db.presets[idx], name: cleanName, updatedAt: new Date().toISOString() };
  writeStore(db);
  return db.presets[idx];
}

function deletePresetTemplate(presetId, ownerId = 'guest') {
  const cleanOwner = String(ownerId || 'guest').trim();
  const db = readStore();
  const before = db.presets.length;
  db.presets = db.presets.filter((p) => !(p.id === presetId && p.ownerId === cleanOwner));
  if (db.presets.length === before) return false;
  writeStore(db);
  return true;
}

module.exports = {
  PRESET_SECTIONS,
  VALID_SECTION_IDS,
  extractSectionSnapshotFromBrand,
  buildBrandPatchFromPreset,
  listPresetTemplates,
  getPresetTemplateById,
  savePresetTemplate,
  renamePresetTemplate,
  deletePresetTemplate
};
