'use strict';

/**
 * Catálogo oficial de 18 Plantillas HTML+CSS Trimix (100% Gratis vía Playwright)
 * Convertidas fielmente desde la carpeta `flyers plantillas` del usuario,
 * más la categoría `Mis Templates` para referencias personalizadas.
 */

const { listCustomTemplates, getCustomTemplateById } = require('./customTemplateStore');

const TEMPLATE_CATEGORIES = [
  { id: 'glassmorphism', name: 'Glassmorphism', desc: 'Cristal esmerilado, anillos neón y acabados translúcidos.' },
  { id: '3d-abstracto', name: '3D & Abstracto', desc: 'Formas volumétricas 3D, cromados líquidos y estética Y2K.' },
  { id: 'ofertas-social', name: 'Ofertas & Social', desc: 'Impacto comercial, promociones, ventas y alto contraste.' },
  { id: 'eventos-impacto', name: 'Eventos & Impacto', desc: 'Tipografía monumental 3D, escenarios oscuros y alto voltaje.' },
  { id: 'mis-templates', name: 'Mis Templates', desc: 'Tus propias imágenes de referencia subidas a Trimix.' }
];

const TEMPLATES = [
  // Glassmorphism (7)
  {
    id: 'glass-pink',
    name: 'Glass Neon Pink',
    category: 'glassmorphism',
    archetype: 'glass_neon',
    badge: 'GLASS',
    tagline: 'Cristal esmerilado con anillos neón rosado sobre fondo azul abisal.',
    sourceFile: 'flyer glass pink.png',
    dark: true,
    colors: { bg: '#041225', bg2: '#ff2f87', accent: '#ff2f87', accent2: '#ff66b2', ink: '#ffffff', muted: '#fbcfe8', border: 'rgba(255,102,178,0.45)' }
  },
  {
    id: 'glass-blue',
    name: 'Glass Neon Blue',
    category: 'glassmorphism',
    archetype: 'glass_neon',
    badge: 'GLASS',
    tagline: 'Cristal translúcido cian eléctrico con aros de luz azul.',
    sourceFile: 'flyer glass blue.png',
    dark: true,
    colors: { bg: '#031528', bg2: '#0088ff', accent: '#00d2ff', accent2: '#0088ff', ink: '#ffffff', muted: '#bae6fd', border: 'rgba(0,210,255,0.45)' }
  },
  {
    id: 'glass-green',
    name: 'Glass Neon Green',
    category: 'glassmorphism',
    archetype: 'glass_neon',
    badge: 'GLASS',
    tagline: 'Cristal esmeralda fosforescente con anillos neón verdes.',
    sourceFile: 'flyer glass gren.png',
    dark: true,
    colors: { bg: '#031624', bg2: '#28c745', accent: '#43f04d', accent2: '#28c745', ink: '#ffffff', muted: '#bbf7d0', border: 'rgba(67,240,77,0.45)' }
  },
  {
    id: 'glass-pink-3d',
    name: 'Glass 3D Blush',
    category: 'glassmorphism',
    archetype: 'glass_blush',
    badge: '3D GLASS',
    tagline: 'Panel de cristal rosado flotando entre formas 3D magenta y lila.',
    sourceFile: 'flyer glass 2.png',
    dark: false,
    colors: { bg: '#ffd0d9', bg2: '#f472c4', accent: '#ec4899', accent2: '#9d174d', ink: '#4a0e2e', muted: '#9d174d', border: 'rgba(255,255,255,0.75)' }
  },
  {
    id: 'glass-black',
    name: 'Glass Obsidian Shield',
    category: 'glassmorphism',
    archetype: 'glass_obsidian',
    badge: 'LUXURY',
    tagline: 'Escudo de cristal ahumado sobre negro puro con reflejos ámbar y violeta.',
    sourceFile: 'flyer glass black.png',
    dark: true,
    colors: { bg: '#030406', bg2: '#3b2d80', accent: '#f59e0b', accent2: '#7c3aed', ink: '#ffffff', muted: '#cbd5e1', border: 'rgba(255,255,255,0.3)' }
  },
  {
    id: 'glass-grey',
    name: 'Glass Frost Metal',
    category: 'glassmorphism',
    archetype: 'glass_frost',
    badge: 'CORPORATIVO',
    tagline: 'Cristal escarchado sobre volúmenes 3D metálicos azul hielo y acero.',
    sourceFile: 'flyer glass grey.png',
    dark: true,
    colors: { bg: '#1e3b68', bg2: '#07142e', accent: '#7da4cb', accent2: '#d7ecff', ink: '#ffffff', muted: '#dbeafe', border: 'rgba(255,255,255,0.45)' }
  },
  {
    id: 'glass-red',
    name: 'Glass Ruby Frame',
    category: 'glassmorphism',
    archetype: 'glass_ruby',
    badge: 'RUBY',
    tagline: 'Marco de cristal biselado sobre borgoña profundo y halos fucsia.',
    sourceFile: 'flyer glass red.png',
    dark: true,
    colors: { bg: '#4a0019', bg2: '#b50643', accent: '#ff4d94', accent2: '#be123c', ink: '#ffffff', muted: '#fecdd3', border: 'rgba(255,220,232,0.5)' }
  },

  // 3D & Abstracto (5)
  {
    id: 'abstract-3d-coil',
    name: 'Abstract 3D Coil',
    category: '3d-abstracto',
    archetype: 'abstract_coil',
    badge: 'POSTER 3D',
    tagline: 'Tipografía repetida en capas con espiral 3D multicolor sobre púrpura.',
    sourceFile: '9745865.jpg',
    dark: true,
    colors: { bg: '#1b033c', bg2: '#37076b', accent: '#00e5ff', accent2: '#ec4899', ink: '#ffffff', muted: '#e9d5ff', border: 'rgba(255,255,255,0.3)' }
  },
  {
    id: 'fluid-aqua-3d',
    name: 'Fluid Aqua 3D',
    category: '3d-abstracto',
    archetype: 'fluid_aqua',
    badge: 'FLUID 3D',
    tagline: 'Tubo fluido 3D sinuoso y esferas sobre gradiente azul cielo a menta.',
    sourceFile: 'flyer 1.png',
    dark: false,
    colors: { bg: '#2196ff', bg2: '#2ce07a', accent: '#1976ff', accent2: '#2ce07a', ink: '#ffffff', muted: '#e0ffef', border: 'rgba(255,255,255,0.4)' }
  },
  {
    id: 'trimix-y2k-3d',
    name: 'Visual Energy Y2K',
    category: '3d-abstracto',
    archetype: 'y2k_energy',
    badge: 'Y2K 3D',
    tagline: 'Estética editorial Y2K azul eléctrico con figuras 3D neón flotantes.',
    sourceFile: 'flyer trimix.png',
    dark: false,
    colors: { bg: '#2e67ff', bg2: '#f5f8ff', accent: '#ec4899', accent2: '#a3e635', ink: '#ffffff', muted: '#dbeafe', border: 'rgba(255,255,255,0.6)' }
  },
  {
    id: 'chrome-3d-pink',
    name: 'Chrome 3D Atelier',
    category: '3d-abstracto',
    archetype: 'chrome_pink',
    badge: 'CROMO 3D',
    tagline: 'Gradiente magenta coral arriba con escultura líquida cromada iridiscente.',
    sourceFile: 'flyer 3d faces.png',
    dark: true,
    colors: { bg: '#ff3d9a', bg2: '#312e81', accent: '#d946ef', accent2: '#06b6d4', ink: '#ffffff', muted: '#fce7f3', border: 'rgba(255,255,255,0.45)' }
  },
  {
    id: 'gradient-liquid-bf',
    name: 'Liquid Neon Promo',
    category: '3d-abstracto',
    archetype: 'liquid_promo',
    badge: 'NEÓN 3D',
    tagline: 'Metaballs líquidos iridiscentes lila-celeste y titular degradado neón.',
    sourceFile: '8038199.jpg',
    dark: true,
    colors: { bg: '#1b0340', bg2: '#2a075e', accent: '#00f0ff', accent2: '#ff2cd1', ink: '#ffffff', muted: '#e9d5ff', border: 'rgba(255,255,255,0.4)' }
  },

  // Ofertas & Social (4)
  {
    id: 'super-sale-bolt',
    name: 'Super Sale Lightning',
    category: 'ofertas-social',
    archetype: 'super_sale',
    badge: 'OFERTA',
    tagline: 'Marco relámpago púrpura con cintas naranjas inclinadas de máximo impacto.',
    sourceFile: 'flyer super sale.png',
    dark: true,
    colors: { bg: '#3b0a7a', bg2: '#ff7a00', accent: '#ff8c00', accent2: '#38bdf8', ink: '#ffffff', muted: '#fef08a', border: 'rgba(255,165,0,0.55)' }
  },
  {
    id: 'ultimate-sale-neon',
    name: 'Ultimate Sale Orbit',
    category: 'ofertas-social',
    archetype: 'ultimate_sale',
    badge: 'PROMO PRO',
    tagline: 'Grafito oscuro con arcos 3D coral-fucsia, órbita fina y cursiva elegante.',
    sourceFile: '2307_w020_n001_62b_p12_62.jpg',
    dark: true,
    colors: { bg: '#191c2e', bg2: '#2e1065', accent: '#fb923c', accent2: '#f472b6', ink: '#ffffff', muted: '#e879f9', border: 'rgba(255,255,255,0.22)' }
  },
  {
    id: 'social-media-pop',
    name: 'Social Media Pop 3D',
    category: 'ofertas-social',
    archetype: 'social_pop',
    badge: 'SOCIAL POP',
    tagline: 'Fondo mango vibrante con figuras 3D pop y bloque editorial púrpura-blanco.',
    sourceFile: 'flyer social media.png',
    dark: false,
    colors: { bg: '#ffbf00', bg2: '#ff8f00', accent: '#5b0e91', accent2: '#ef4444', ink: '#ffffff', muted: '#4c057a', border: 'rgba(255,255,255,0.65)' }
  },
  {
    id: 'neon-blobs-party',
    name: 'Neon Blobs Club',
    category: 'ofertas-social',
    archetype: 'neon_blobs',
    badge: 'ENERGÉTICO',
    tagline: 'Blobs degradados coral-fucsia-celeste flotando sobre azul índigo.',
    sourceFile: 'flyer 2.png',
    dark: true,
    colors: { bg: '#1b228c', bg2: '#14054d', accent: '#ff2e93', accent2: '#00d2ff', ink: '#ffffff', muted: '#c7d2fe', border: 'rgba(255,255,255,0.2)' }
  },

  // Eventos & Impacto (2)
  {
    id: 'fluzzz-chrome-knot',
    name: 'Fluzzz Chrome 3D',
    category: 'eventos-impacto',
    archetype: 'chrome_knot',
    badge: 'IMPACTO',
    tagline: 'Carbón mate con tipografía ultra-wide y nudo 3D cromado iridiscente.',
    sourceFile: 'flyer party 2.png',
    dark: true,
    colors: { bg: '#171719', bg2: '#27272a', accent: '#ec4899', accent2: '#06b6d4', ink: '#ffffff', muted: '#a1a1aa', border: 'rgba(255,255,255,0.2)' }
  },
  {
    id: 'gold-stage-3d',
    name: 'Gold Stage 3D',
    category: 'eventos-impacto',
    archetype: 'gold_stage',
    badge: '3D GOLD',
    tagline: 'Destellos dorados cinematográficos y tipografía blanca con extrusión 3D.',
    sourceFile: 'flyer party.png',
    dark: true,
    colors: { bg: '#451a03', bg2: '#1c0800', accent: '#f59e0b', accent2: '#fde047', ink: '#ffffff', muted: '#fef3c7', border: 'rgba(251,191,36,0.45)' }
  }
];

const DEFAULT_TEMPLATE_ID = 'glass-pink';
const ARCHETYPES = [...new Set(TEMPLATES.map((t) => t.archetype))];

function enrichTemplate(t) {
  return {
    ...t,
    isCustom: Boolean(t.isCustom),
    isHtmlTemplate: !t.isCustom,
    thumbStoryUrl: t.isCustom
      ? (t.referenceImageUrl || `/api/templates/${t.id}/thumb.svg?format=story`)
      : `/assets/templates/${t.id}.jpg`,
    thumbFeedUrl: t.isCustom
      ? (t.referenceImageUrl || `/api/templates/${t.id}/thumb.svg?format=feed`)
      : `/assets/templates/${t.id}.jpg`
  };
}

function getTemplateById(id, ownerId = null) {
  const clean = String(id || '').trim();
  if (!clean || clean === 'ai-auto') {
    return enrichTemplate(TEMPLATES.find((t) => t.id === DEFAULT_TEMPLATE_ID) || TEMPLATES[0]);
  }
  if (clean.startsWith('custom_')) {
    const custom = getCustomTemplateById(clean, ownerId);
    return custom ? enrichTemplate(custom) : null;
  }
  const found = TEMPLATES.find((t) => t.id === clean);
  return found ? enrichTemplate(found) : null;
}

function listCategories(ownerId = 'guest') {
  const customCount = ownerId ? listCustomTemplates(ownerId).length : 0;
  return TEMPLATE_CATEGORIES.map((cat) => ({
    ...cat,
    count: cat.id === 'mis-templates'
      ? customCount
      : TEMPLATES.filter((t) => t.category === cat.id).length
  }));
}

function listTemplates({ category = '', q = '', ownerId = 'guest' } = {}) {
  const customs = ownerId ? listCustomTemplates(ownerId).map((c) => enrichTemplate({ ...c, isCustom: true, category: 'mis-templates' })) : [];
  let items = [...TEMPLATES.map(enrichTemplate), ...customs];

  if (category && category !== 'all') {
    items = items.filter((t) => t.category === category);
  }
  if (q) {
    const needle = String(q).toLowerCase().trim();
    items = items.filter((t) =>
      t.name.toLowerCase().includes(needle) ||
      (t.tagline || '').toLowerCase().includes(needle) ||
      (t.category || '').toLowerCase().includes(needle) ||
      (t.badge || '').toLowerCase().includes(needle)
    );
  }
  return items;
}

function recommendTemplatesForContext() {
  return {
    category: 'glassmorphism',
    storyTemplateId: DEFAULT_TEMPLATE_ID,
    feedTemplateId: DEFAULT_TEMPLATE_ID,
    palette: 'trimixPink'
  };
}

function resolveTemplateForSlot(brand, format = 'story') {
  const ownerId = brand?.ownerId || null;
  const chosenId = format === 'feed'
    ? (brand?.feedTemplateId || brand?.storyTemplateId || DEFAULT_TEMPLATE_ID)
    : (brand?.storyTemplateId || brand?.feedTemplateId || DEFAULT_TEMPLATE_ID);

  const resolved = getTemplateById(chosenId, ownerId) || getTemplateById(chosenId, null);
  return resolved || enrichTemplate(TEMPLATES[0]);
}

function buildTemplateThumbnailSvg(tpl, format = 'story') {
  const W = 360;
  const H = format === 'feed' ? 450 : 640;
  const c = tpl?.colors || TEMPLATES[0].colors;
  const safeName = String(tpl?.name || 'Trimix').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const safeBadge = String(tpl?.badge || 'HTML PRO').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c.bg}"/><stop offset="100%" stop-color="${c.bg2 || c.accent}"/></linearGradient></defs>
    <rect width="${W}" height="${H}" rx="20" fill="url(#bg)"/>
    <circle cx="${W * 0.78}" cy="${H * 0.25}" r="76" fill="${c.accent}" opacity="0.35"/>
    <rect x="26" y="${H - 130}" width="${W - 52}" height="96" rx="16" fill="rgba(15,23,42,0.72)"/>
    <text x="42" y="${H - 96}" fill="${c.accent}" font-family="system-ui,sans-serif" font-size="12" font-weight="800">${safeBadge}</text>
    <text x="42" y="${H - 62}" fill="#ffffff" font-family="system-ui,sans-serif" font-size="22" font-weight="800">${safeName}</text>
  </svg>`;
}

module.exports = {
  DEFAULT_TEMPLATE_ID,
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
