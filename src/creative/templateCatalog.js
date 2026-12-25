'use strict';

/**
 * Catálogo limpio de templates Trimix (IA Nano Banana):
 * Se eliminaron las plantillas HTML estáticas antiguas; únicamente se conservan
 * los templates subidos por cada usuario ("Mis Templates") + el modo libre
 * automático con IA Google Nano Banana ("ai-auto").
 */

const { listCustomTemplates, getCustomTemplateById } = require('./customTemplateStore');

const AI_AUTO_TEMPLATE = {
  id: 'ai-auto',
  name: 'IA Nano Banana Libre',
  category: 'mis-templates',
  archetype: 'nano_banana_auto',
  badge: 'IA GOOGLE',
  tagline: 'Google Nano Banana imagina y diseña flyers profesionales desde cero según tu marca y tema.',
  isCustom: false,
  isAiAuto: true,
  dark: true,
  colors: {
    bg: '#0f172a',
    bg2: '#1e1b4b',
    accent: '#ec4899',
    accent2: '#8b5cf6',
    ink: '#ffffff',
    muted: '#cbd5e1',
    border: 'rgba(236,72,153,0.4)'
  }
};

const TEMPLATE_CATEGORIES = [
  {
    id: 'mis-templates',
    name: 'Mis Templates',
    icon: '⭐',
    desc: 'Tus flyers de referencia subidos. Nano Banana quita lo publicitado ahí y regenera tu contenido en ese mismo estilo.'
  }
];

const ARCHETYPES = ['nano_banana_auto', 'nano_banana_reference'];

// Sin plantillas fijas predefinidas: solo los templates que haya subido el usuario.
const TEMPLATES = [];

function getTemplateById(id, ownerId = null) {
  const clean = String(id || '').trim();
  if (!clean || clean === 'ai-auto') return AI_AUTO_TEMPLATE;
  if (clean.startsWith('custom_')) {
    return getCustomTemplateById(clean, ownerId);
  }
  return null;
}

function listCategories(ownerId = 'guest') {
  const customCount = ownerId ? listCustomTemplates(ownerId).length : 0;
  return [
    {
      ...TEMPLATE_CATEGORIES[0],
      count: customCount
    }
  ];
}

function listTemplates({ q = '', ownerId = 'guest' } = {}) {
  const customs = ownerId ? listCustomTemplates(ownerId) : [];
  let items = customs.slice();
  if (q) {
    const needle = String(q).toLowerCase().trim();
    items = items.filter((t) =>
      t.name.toLowerCase().includes(needle) ||
      (t.tagline || '').toLowerCase().includes(needle) ||
      (t.aiStyleGuide?.visualStyle || '').toLowerCase().includes(needle)
    );
  }
  return items.map((t) => ({
    id: t.id,
    name: t.name,
    category: 'mis-templates',
    archetype: t.archetype || 'nano_banana_reference',
    badge: t.badge || 'MI TEMPLATE IA',
    tagline: t.tagline || '',
    dark: Boolean(t.dark),
    isCustom: true,
    referenceImageUrl: t.referenceImageUrl || '',
    aiStyleGuide: t.aiStyleGuide || null,
    colors: t.colors || AI_AUTO_TEMPLATE.colors,
    thumbStoryUrl: t.referenceImageUrl || `/api/templates/${t.id}/thumb.svg?format=story`,
    thumbFeedUrl: t.referenceImageUrl || `/api/templates/${t.id}/thumb.svg?format=feed`,
    createdAt: t.createdAt
  }));
}

function recommendTemplatesForContext() {
  return {
    category: 'mis-templates',
    storyTemplateId: 'ai-auto',
    feedTemplateId: 'ai-auto',
    palette: 'trimixPink'
  };
}

/**
 * Resuelve el template activo para un slot:
 * - Si la marca tiene seleccionado un template subido por el usuario (`custom_*`) y existe, lo devuelve.
 * - De lo contrario devuelve `AI_AUTO_TEMPLATE` (diseño profesional creado con IA Nano Banana desde cero).
 */
function resolveTemplateForSlot(brand, format = 'story') {
  const ownerId = brand?.ownerId || null;
  const chosenId = format === 'feed'
    ? (brand?.feedTemplateId || brand?.storyTemplateId || 'ai-auto')
    : (brand?.storyTemplateId || brand?.feedTemplateId || 'ai-auto');

  if (chosenId && String(chosenId).startsWith('custom_')) {
    const custom = getCustomTemplateById(chosenId, ownerId) || getCustomTemplateById(chosenId, null);
    if (custom) return custom;
  }
  return AI_AUTO_TEMPLATE;
}

function buildTemplateThumbnailSvg(tpl, format = 'story') {
  const isStory = format !== 'feed';
  const W = 240;
  const H = isStory ? 380 : 300;
  const c = tpl?.colors || AI_AUTO_TEMPLATE.colors;
  const label = String(tpl?.name || 'IA Nano Banana').replace(/[<>&"]/g, '').slice(0, 26);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c.bg || '#0f172a'}"/>
        <stop offset="100%" stop-color="${c.bg2 || '#1e1b4b'}"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <circle cx="${W - 30}" cy="44" r="56" fill="${c.accent || '#ec4899'}" opacity="0.28"/>
    <circle cx="32" cy="${H - 40}" r="62" fill="${c.accent2 || '#8b5cf6'}" opacity="0.24"/>
    <rect x="20" y="${Math.round(H * 0.36)}" width="${W - 40}" height="74" rx="14" fill="rgba(255,255,255,0.08)" stroke="${c.accent || '#ec4899'}" stroke-width="1.5"/>
    <text x="${W / 2}" y="${Math.round(H * 0.36) + 34}" fill="#ffffff" font-family="system-ui, sans-serif" font-size="14" font-weight="800" text-anchor="middle">✨ ${label}</text>
    <text x="${W / 2}" y="${Math.round(H * 0.36) + 56}" fill="#f472b6" font-family="system-ui, sans-serif" font-size="11" font-weight="700" text-anchor="middle">Google Nano Banana IA</text>
  </svg>`;
}

module.exports = {
  AI_AUTO_TEMPLATE,
  TEMPLATE_CATEGORIES,
  ARCHETYPES,
  TEMPLATES,
  getTemplateById,
  listCategories,
  listTemplates,
  recommendTemplatesForContext,
  resolveTemplateForSlot,
  buildTemplateThumbnailSvg
};
