'use strict';

/**
 * Almacén persistente de "Mis Templates" creados por cada usuario a partir de
 * una imagen de referencia.
 *
 * Al subir una imagen de referencia:
 * - Se guarda permanentemente en data/custom-templates/.
 * - Si hay GEMINI_API_KEY configurada, Gemini Vision analiza qué se publicita
 *   originalmente en esa imagen (para quitarlo al 100%) y extrae su estilo visual.
 * - Al generar flyers, Google Nano Banana toma esta imagen como referencia de estilo,
 *   elimina el contenido original y regenera el flyer con el tema/producto de la marca.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DATA_DIR } = require('../vault/cryptoVault');
const { analyzeReferenceFlyerWithGemini } = require('./nanoBananaEngine');
const { analyzeCustomTemplateImage, synthesizeCustomTemplateBlueprint, renderConvertedCustomThumbnail } = require('./customTemplateAnalyzer');

const CUSTOM_TPL_FILE = path.join(DATA_DIR, 'trimix-custom-templates.json');
const CUSTOM_IMG_DIR = path.join(DATA_DIR, 'custom-templates');

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(CUSTOM_IMG_DIR, { recursive: true });
}

function readAllCustomTemplates() {
  ensureDirs();
  if (!fs.existsSync(CUSTOM_TPL_FILE)) return [];
  try {
    const arr = JSON.parse(fs.readFileSync(CUSTOM_TPL_FILE, 'utf8'));
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function writeAllCustomTemplates(list) {
  ensureDirs();
  const tmp = `${CUSTOM_TPL_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, CUSTOM_TPL_FILE);
}

function listCustomTemplates(ownerId = 'guest', brandId = null) {
  return readAllCustomTemplates().filter((t) => {
    if ((t.ownerId || 'guest') !== ownerId) return false;
    if (brandId) {
      // Aislamiento estricto: cada página solo ve las plantillas personalizadas creadas para ELLA
      return Boolean(t.brandId) && t.brandId === brandId;
    }
    return true;
  });
}

function getCustomTemplateById(id, ownerId = null) {
  const clean = String(id || '').trim();
  if (!clean.startsWith('custom_')) return null;
  const found = readAllCustomTemplates().find((t) => t.id === clean) || null;
  if (!found) return null;
  if (ownerId && (found.ownerId || 'guest') !== ownerId) return null;
  return found;
}

function renameCustomTemplate(id, ownerId = 'guest', newName = '') {
  const cleanName = String(newName || '').trim().slice(0, 48);
  if (!cleanName) throw new Error('Escribe un nombre válido para tu plantilla.');
  const all = readAllCustomTemplates();
  const idx = all.findIndex((t) => t.id === id && (t.ownerId || 'guest') === ownerId);
  if (idx < 0) return null;
  all[idx] = { ...all[idx], name: cleanName, updatedAt: new Date().toISOString() };
  writeAllCustomTemplates(all);
  return all[idx];
}

function deleteCustomTemplate(id, ownerId = 'guest') {
  const all = readAllCustomTemplates();
  const target = all.find((t) => t.id === id && (t.ownerId || 'guest') === ownerId);
  if (!target) return false;
  if (target.referenceImagePath && fs.existsSync(target.referenceImagePath)) {
    try { fs.unlinkSync(target.referenceImagePath); } catch {}
  }
  if (target.convertedThumbPath && fs.existsSync(target.convertedThumbPath)) {
    try { fs.unlinkSync(target.convertedThumbPath); } catch {}
  }
  writeAllCustomTemplates(all.filter((t) => !(t.id === id && (t.ownerId || 'guest') === ownerId)));
  return true;
}

/**
 * Crea un template personalizado desde una imagen de referencia subida por el usuario,
 * lo convierte mediante el MISMO proceso profesional que las 22 plantillas integradas
 * (extracción cromática real, arquetipo visual, polaridad claro/oscuro y miniatura HD convertida)
 * y lo guarda en "Mis Templates".
 */
async function createCustomTemplateFromImage({ ownerId = 'guest', brandId = '', name = '', imagePath, fileName }) {
  ensureDirs();
  const id = `custom_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const cleanName = String(name || 'Mi Estilo de Flyer').trim().slice(0, 48) || 'Mi Estilo de Flyer';

  // 1) Análisis visual real + conversión 1-a-1 (paleta exacta, polaridad, composición y blueprint HTML editable)
  const [visualDna, aiStyleGuide, customHtmlBlueprint] = await Promise.all([
    analyzeCustomTemplateImage(imagePath).catch(() => null),
    analyzeReferenceFlyerWithGemini(imagePath).catch(() => null),
    synthesizeCustomTemplateBlueprint(imagePath).catch(() => null)
  ]);

  const dna = visualDna || {
    dark: true,
    layoutStyle: '3d_glow_stage',
    fontStyle: 'unbounded',
    glassCard: true,
    colors: {
      bg: '#0f172a',
      bg2: '#1e1b4b',
      accent: '#ec4899',
      accent2: '#8b5cf6',
      ink: '#ffffff',
      muted: '#cbd5e1',
      border: 'rgba(236,72,153,0.45)'
    },
    tagline: 'Plantilla personalizada convertida al motor Trimix Pro.'
  };

  const tagline = aiStyleGuide?.visualStyle
    ? aiStyleGuide.visualStyle
    : dna.tagline;

  const tpl = {
    id,
    ownerId,
    ...(brandId ? { brandId } : {}),
    isCustom: true,
    convertedPro: true,
    isHtmlTemplate: true,
    name: cleanName,
    category: 'mis-templates',
    archetype: `custom_${dna.layoutStyle || '3d_glow_stage'}`,
    layoutStyle: dna.layoutStyle || '3d_glow_stage',
    fontStyle: dna.fontStyle || 'unbounded',
    glassCard: dna.glassCard !== false,
    badge: 'MI PLANTILLA PRO',
    tagline,
    dark: dna.dark !== false,
    referenceImageFile: fileName,
    referenceImagePath: imagePath,
    referenceImageUrl: `/api/custom-templates/image/${encodeURIComponent(fileName)}`,
    aiStyleGuide: aiStyleGuide || null,
    customHtmlBlueprint: customHtmlBlueprint || null,
    colors: dna.colors,
    createdAt: new Date().toISOString()
  };

  // 2) Renderizar miniatura HD convertida usando exactamente el mismo motor HTML Pro que las 22 plantillas del sistema
  const thumbFile = `${id}-thumb.jpg`;
  const thumbPath = path.join(CUSTOM_IMG_DIR, thumbFile);
  const thumbOk = await renderConvertedCustomThumbnail(tpl, thumbPath).catch(() => false);
  if (thumbOk) {
    tpl.convertedThumbFile = thumbFile;
    tpl.convertedThumbPath = thumbPath;
    tpl.convertedThumbUrl = `/api/custom-templates/image/${encodeURIComponent(thumbFile)}`;
  }

  const all = readAllCustomTemplates();
  all.unshift(tpl);
  writeAllCustomTemplates(all);
  return tpl;
}

module.exports = {
  CUSTOM_IMG_DIR,
  listCustomTemplates,
  getCustomTemplateById,
  renameCustomTemplate,
  deleteCustomTemplate,
  createCustomTemplateFromImage
};
