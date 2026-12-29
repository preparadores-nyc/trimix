'use strict';

/**
 * Almacén de Plantillas de Textos Guardables a nivel de CUENTA (`ownerId`).
 * Cualquier plantilla guardada en "Ver y editar textos antes de generar" queda
 * disponible para ser invocada en CUALQUIER página/marca de esa misma cuenta.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DATA_DIR } = require('../vault/cryptoVault');

const COPY_TEMPLATES_FILE = path.join(DATA_DIR, 'trimix-copy-templates.json');

function readStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(COPY_TEMPLATES_FILE)) {
    return { templates: [] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(COPY_TEMPLATES_FILE, 'utf8'));
    return { templates: Array.isArray(parsed.templates) ? parsed.templates : [] };
  } catch {
    return { templates: [] };
  }
}

function writeStore(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${COPY_TEMPLATES_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, COPY_TEMPLATES_FILE);
}

function sanitizeSlotCopy(slot = {}) {
  const s = (slot && typeof slot === 'object') ? slot : {};
  const cards = Array.isArray(s.cards)
    ? s.cards.slice(0, 4).map((c) => ({
        title: String(c?.title || '').trim().slice(0, 140),
        desc: String(c?.desc || '').trim().slice(0, 320)
      }))
    : [];
  return {
    ...(s.index !== undefined ? { index: Number(s.index) } : {}),
    ...(s.label ? { label: String(s.label).trim().slice(0, 60) } : {}),
    ...(s.productName ? { productName: String(s.productName).trim().slice(0, 120) } : {}),
    ...(s.productPrice ? { productPrice: String(s.productPrice).trim().slice(0, 60) } : {}),
    tag: String(s.tag || '').trim().slice(0, 100),
    headline: String(s.headline || '').trim().slice(0, 140),
    accent: String(s.accent || '').trim().slice(0, 140),
    detailDescription: String(s.detailDescription || '').trim().slice(0, 500),
    ctaLabel: String(s.ctaLabel || '').trim().slice(0, 60),
    cards
  };
}

function sanitizeCopyPayload(rawCopy = {}) {
  const c = (rawCopy && typeof rawCopy === 'object') ? rawCopy : {};
  const stories = Array.isArray(c.stories)
    ? c.stories.slice(0, 20).map((st, idx) => sanitizeSlotCopy({ ...st, index: idx + 1 }))
    : [];
  const feed = c.feed && typeof c.feed === 'object' ? sanitizeSlotCopy(c.feed) : null;
  const rawReel = (c.reel && typeof c.reel === 'object') ? c.reel : null;
  const reel = rawReel
    ? {
        style: String(rawReel.style || 'flyer_sync').trim().slice(0, 40),
        scenes: Array.isArray(rawReel.scenes)
          ? rawReel.scenes.slice(0, 6).map((sc, idx) => ({
              index: idx + 1,
              kicker: String(sc?.kicker || '').trim().slice(0, 80),
              headline: String(sc?.headline || '').trim().slice(0, 140),
              body: String(sc?.body || '').trim().slice(0, 360),
              badge: String(sc?.badge || '').trim().slice(0, 80),
              captionText: String(sc?.captionText || '').trim().slice(0, 220)
            }))
          : [],
        ctaLabel: String(rawReel.ctaLabel || '').trim().slice(0, 60),
        note: String(rawReel.note || '').trim().slice(0, 260)
      }
    : null;
  const caption = String(c.caption || '').trim().slice(0, 2400);
  return { stories, feed, reel, caption };
}

function listCopyTemplates(ownerId = 'guest') {
  const store = readStore();
  return store.templates
    .filter((t) => (t.ownerId || 'guest') === ownerId)
    .sort((a, b) => Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0));
}

function getCopyTemplate(templateId, ownerId = 'guest') {
  const store = readStore();
  return store.templates.find((t) => t.id === templateId && (t.ownerId || 'guest') === ownerId) || null;
}

function saveCopyTemplate(ownerId = 'guest', { id = '', overwriteId = '', name = '', tone = '', sourceBrandName = '', copy = {} } = {}) {
  const cleanName = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!cleanName) throw new Error('Ingresa un nombre para guardar tu plantilla de textos.');
  const cleanCopy = sanitizeCopyPayload(copy);
  if (!cleanCopy.stories.length && !cleanCopy.feed && !cleanCopy.caption) {
    throw new Error('No hay textos cargados para guardar en la plantilla.');
  }

  const store = readStore();
  const now = new Date().toISOString();

  const targetId = String(overwriteId || id || '').trim();
  let idx = -1;
  if (targetId) {
    idx = store.templates.findIndex((t) => t.id === targetId && (t.ownerId || 'guest') === ownerId);
  }
  if (idx < 0 && cleanName) {
    idx = store.templates.findIndex(
      (t) => (t.ownerId || 'guest') === ownerId && String(t.name || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
  }
  if (idx >= 0) {
    store.templates[idx] = {
      ...store.templates[idx],
      name: cleanName,
      tone: String(tone || store.templates[idx].tone || '').trim().slice(0, 32),
      sourceBrandName: String(sourceBrandName || store.templates[idx].sourceBrandName || '').trim().slice(0, 80),
      storiesCount: cleanCopy.stories.length,
      copy: cleanCopy,
      updatedAt: now
    };
    writeStore(store);
    return store.templates[idx];
  }

  const record = {
    id: `ctpl_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    ownerId,
    name: cleanName,
    tone: String(tone || '').trim().slice(0, 32),
    sourceBrandName: String(sourceBrandName || '').trim().slice(0, 80),
    storiesCount: cleanCopy.stories.length,
    copy: cleanCopy,
    createdAt: now,
    updatedAt: now
  };
  store.templates.unshift(record);
  writeStore(store);
  return record;
}

function renameCopyTemplate(templateId, ownerId = 'guest', nextName = '') {
  const cleanName = String(nextName || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!cleanName) throw new Error('Ingresa un nombre válido.');
  const store = readStore();
  const idx = store.templates.findIndex((t) => t.id === templateId && (t.ownerId || 'guest') === ownerId);
  if (idx < 0) return null;
  store.templates[idx] = {
    ...store.templates[idx],
    name: cleanName,
    updatedAt: new Date().toISOString()
  };
  writeStore(store);
  return store.templates[idx];
}

function deleteCopyTemplate(templateId, ownerId = 'guest') {
  const store = readStore();
  const next = store.templates.filter((t) => !(t.id === templateId && (t.ownerId || 'guest') === ownerId));
  if (next.length === store.templates.length) return false;
  store.templates = next;
  writeStore(store);
  return true;
}

module.exports = {
  COPY_TEMPLATES_FILE,
  sanitizeCopyPayload,
  listCopyTemplates,
  getCopyTemplate,
  saveCopyTemplate,
  renameCopyTemplate,
  deleteCopyTemplate
};
