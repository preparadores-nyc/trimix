'use strict';

/**
 * Catálogo oficial de 22 Plantillas HTML+CSS+Canvas 3D Trimix (100% Gratis vía Playwright)
 * Convertidas 1-a-1 desde la carpeta `flyers plantillas` del usuario,
 * más la categoría `Mis Templates` para estilos personalizados.
 */

const { listCustomTemplates, getCustomTemplateById } = require('./customTemplateStore');

const TEMPLATE_CATEGORIES = [
  { id: 'glassmorphism', name: 'Glassmorphism', desc: 'Cristal esmerilado, anillos neón y volúmenes translúcidos.' },
  { id: '3d-abstracto', name: '3D & Abstracto', desc: 'Esculturas 3D, cromado iridiscente, metaballs y estética Y2K.' },
  { id: 'ofertas-social', name: 'Ofertas & Social', desc: 'Impacto comercial, cintas relámpago, órbitas y clúster 3D pop.' },
  { id: 'eventos-impacto', name: 'Eventos & Impacto', desc: 'Tipografía 3D extruida metálica y nudo cromado brutalista.' },
  { id: 'saas-comercial', name: 'SaaS & Comercial', desc: 'Conversión moderna: antes/después, señalética 3D, ruleta 3D y glow minimal.' },
  { id: 'mis-templates', name: 'Mis Templates', desc: 'Tus propios estilos personalizados subidos a Trimix.' }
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
    colors: { bg: '#041224', bg2: '#ff2f87', accent: '#ff2f87', accent2: '#ff66b2', ink: '#ffffff', muted: '#fbcfe8', border: 'rgba(255,102,178,0.45)' }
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
    colors: { bg: '#031326', bg2: '#0088ff', accent: '#00d8ff', accent2: '#0082ff', ink: '#ffffff', muted: '#bae6fd', border: 'rgba(0,210,255,0.45)' }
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
    colors: { bg: '#031522', bg2: '#28c745', accent: '#43f04d', accent2: '#1dc942', ink: '#ffffff', muted: '#bbf7d0', border: 'rgba(67,240,77,0.45)' }
  },
  {
    id: 'glass-pink-3d',
    name: 'Glass 3D Blush',
    category: 'glassmorphism',
    archetype: 'glass_blush',
    badge: '3D GLASS',
    tagline: 'Panel de cristal rosado con tipografía 3D en relieve sobre formas clay.',
    sourceFile: 'flyer glass 2.png',
    dark: false,
    colors: { bg: '#ffd1dc', bg2: '#f472b6', accent: '#ec4899', accent2: '#9d174d', ink: '#6b1144', muted: '#9d174d', border: 'rgba(255,255,255,0.75)' }
  },
  {
    id: 'glass-black',
    name: 'Glass Obsidian Shield',
    category: 'glassmorphism',
    archetype: 'glass_obsidian',
    badge: 'LUXURY',
    tagline: 'Escudo de cristal ahumado sobre negro puro con refracciones ámbar y violeta.',
    sourceFile: 'flyer glass black.png',
    dark: true,
    colors: { bg: '#020306', bg2: '#3b2d80', accent: '#f59e0b', accent2: '#6366f1', ink: '#ffffff', muted: '#cbd5e1', border: 'rgba(255,255,255,0.3)' }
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
    tagline: 'Marco octagonal de cristal biselado sobre borgoña profundo y halos fucsia.',
    sourceFile: 'flyer glass red.png',
    dark: true,
    colors: { bg: '#480018', bg2: '#b80442', accent: '#ff1e88', accent2: '#be123c', ink: '#ffffff', muted: '#fecdd3', border: 'rgba(255,220,232,0.5)' }
  },

  // 3D & Abstracto (5)
  {
    id: 'abstract-3d-coil',
    name: 'Abstract 3D Coil',
    category: '3d-abstracto',
    archetype: 'abstract_coil',
    badge: 'POSTER 3D',
    tagline: 'Tipografía Archivo Black en capas con espiral 3D arcoíris sobre púrpura.',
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
    tagline: 'Tubo fluido 3D sinuoso con luz lima y tipografía vertical monumental.',
    sourceFile: 'flyer 1.png',
    dark: false,
    colors: { bg: '#1b95ff', bg2: '#26db7c', accent: '#1976ff', accent2: '#26db7c', ink: '#ffffff', muted: '#e0ffef', border: 'rgba(255,255,255,0.4)' }
  },
  {
    id: 'trimix-y2k-3d',
    name: 'Visual Energy Y2K',
    category: '3d-abstracto',
    archetype: 'y2k_energy',
    badge: 'Y2K 3D',
    tagline: 'Estética editorial Y2K azul eléctrico, óvalo holográfico y juguetes 3D.',
    sourceFile: 'flyer trimix.png',
    dark: false,
    colors: { bg: '#2b63ff', bg2: '#f8faff', accent: '#ec4899', accent2: '#a3e635', ink: '#ffffff', muted: '#dbeafe', border: 'rgba(255,255,255,0.6)' }
  },
  {
    id: 'chrome-3d-pink',
    name: 'Chrome 3D Atelier',
    category: '3d-abstracto',
    archetype: 'chrome_pink',
    badge: 'CROMO 3D',
    tagline: 'Gradiente magenta coral con tipografía display y escultura líquida cromada.',
    sourceFile: 'flyer 3d faces.png',
    dark: true,
    colors: { bg: '#ff339c', bg2: '#312e81', accent: '#d946ef', accent2: '#06b6d4', ink: '#ffffff', muted: '#fce7f3', border: 'rgba(255,255,255,0.45)' }
  },
  {
    id: 'gradient-liquid-bf',
    name: 'Liquid Neon Promo',
    category: '3d-abstracto',
    archetype: 'liquid_promo',
    badge: 'NEÓN 3D',
    tagline: 'Metaballs 3D perlados iridiscentes y titular Nunito degradado cian-fucsia.',
    sourceFile: '8038199.jpg',
    dark: true,
    colors: { bg: '#1b0340', bg2: '#2e0768', accent: '#00f5ff', accent2: '#ff24d4', ink: '#ffffff', muted: '#e9d5ff', border: 'rgba(255,255,255,0.4)' }
  },

  // Ofertas & Social (4)
  {
    id: 'super-sale-bolt',
    name: 'Super Sale Lightning',
    category: 'ofertas-social',
    archetype: 'super_sale',
    badge: 'OFERTA',
    tagline: 'Marco relámpago 3D púrpura, dardos voladores y cintas naranjas inclinadas.',
    sourceFile: 'flyer super sale.png',
    dark: true,
    colors: { bg: '#3a0778', bg2: '#ff7b00', accent: '#ff8c00', accent2: '#38bdf8', ink: '#ffffff', muted: '#fef08a', border: 'rgba(255,165,0,0.55)' }
  },
  {
    id: 'ultimate-sale-neon',
    name: 'Ultimate Sale Orbit',
    category: 'ofertas-social',
    archetype: 'ultimate_sale',
    badge: 'PROMO PRO',
    tagline: 'Arcos tóricos 3D coral-fucsia, órbita fina y contraste Orbitron + caligrafía.',
    sourceFile: '2307_w020_n001_62b_p12_62.jpg',
    dark: true,
    colors: { bg: '#181b2c', bg2: '#2e1065', accent: '#fb923c', accent2: '#e879f9', ink: '#ffffff', muted: '#e879f9', border: 'rgba(255,255,255,0.22)' }
  },
  {
    id: 'social-media-pop',
    name: 'Social Media Pop 3D',
    category: 'ofertas-social',
    archetype: 'social_pop',
    badge: 'SOCIAL POP',
    tagline: 'Fondo mango vibrante, clúster 3D pop con sombras reales y bloque púrpura.',
    sourceFile: 'flyer social media.png',
    dark: false,
    colors: { bg: '#ffd400', bg2: '#ff9500', accent: '#520a86', accent2: '#e11d24', ink: '#ffffff', muted: '#520a86', border: 'rgba(255,255,255,0.65)' }
  },
  {
    id: 'neon-blobs-party',
    name: 'Neon Blobs Club',
    category: 'ofertas-social',
    archetype: 'neon_blobs',
    badge: 'ENERGÉTICO',
    tagline: 'Pebbles 3D aerografiados coral-fucsia-cian flotando sobre azul índigo.',
    sourceFile: 'flyer 2.png',
    dark: true,
    colors: { bg: '#1d28a0', bg2: '#13044a', accent: '#ff1e8e', accent2: '#00e5ff', ink: '#ffffff', muted: '#c7d2fe', border: 'rgba(255,255,255,0.2)' }
  },

  // Eventos & Impacto (2)
  {
    id: 'fluzzz-chrome-knot',
    name: 'Fluzzz Chrome 3D',
    category: 'eventos-impacto',
    archetype: 'chrome_knot',
    badge: 'IMPACTO',
    tagline: 'Carbón mate, tipografía Unbounded ultra-wide y nudo tórico 3D cromado.',
    sourceFile: 'flyer party 2.png',
    dark: true,
    colors: { bg: '#17171a', bg2: '#27272a', accent: '#f000b8', accent2: '#00e5ff', ink: '#ffffff', muted: '#a1a1aa', border: 'rgba(255,255,255,0.2)' }
  },
  {
    id: 'gold-stage-3d',
    name: 'Gold Stage 3D',
    category: 'eventos-impacto',
    archetype: 'gold_stage',
    badge: '3D GOLD',
    tagline: 'Tipografía 3D metálica extruida real con destellos anamórficos dorados.',
    sourceFile: 'flyer party.png',
    dark: true,
    colors: { bg: '#4d1900', bg2: '#190600', accent: '#f59e0b', accent2: '#fde047', ink: '#ffffff', muted: '#fef3c7', border: 'rgba(251,191,36,0.45)' }
  },

  // SaaS & Comercial (4 NUEVAS)
  {
    id: 'bolt-saas-glow',
    name: 'Bolt Minimal Glow',
    category: 'saas-comercial',
    archetype: 'bolt_saas',
    badge: 'SAAS PRO',
    tagline: 'Blanco minimalista con horizonte azul eléctrico y barra interactiva cristal.',
    sourceFile: 'flyer 4.jpeg',
    dark: false,
    colors: { bg: '#ffffff', bg2: '#4768ff', accent: '#1694f8', accent2: '#4f6ef7', ink: '#1f2b3d', muted: '#475569', border: 'rgba(71,104,255,0.35)' }
  },
  {
    id: 'buzz-social-proof',
    name: 'Buzz Antes y Después',
    category: 'saas-comercial',
    archetype: 'buzz_proof',
    badge: 'CONVERSIÓN',
    tagline: 'Editorial blanco con semitono coral, burbujas antes/después y bandeja UI.',
    sourceFile: 'flyer 5.jpeg',
    dark: false,
    colors: { bg: '#ffffff', bg2: '#fff1f2', accent: '#f97316', accent2: '#e11d48', ink: '#0b0b0f', muted: '#475569', border: 'rgba(249,115,22,0.35)' }
  },
  {
    id: 'signpost-choice-3d',
    name: 'Señalética 3D Decisión',
    category: 'saas-comercial',
    archetype: 'signpost_3d',
    badge: 'COMPARATIVA',
    tagline: 'Poste metálico 3D con flechas verdes vs blancas sobre violeta y azul neón.',
    sourceFile: 'flyer 6.jpeg',
    dark: true,
    colors: { bg: '#2b0f63', bg2: '#2563eb', accent: '#22e66a', accent2: '#22d3ee', ink: '#ffffff', muted: '#dbeafe', border: 'rgba(103,232,249,0.45)' }
  },
  {
    id: 'roulette-wheel-3d',
    name: 'Ruleta 3D Conversión',
    category: 'saas-comercial',
    archetype: 'roulette_3d',
    badge: 'RULETA 3D',
    tagline: 'Ruleta 3D traslúcida de 8 opciones destacando tu servicio con +$ sobre violeta.',
    sourceFile: 'flyer 7.jpeg',
    dark: true,
    colors: { bg: '#27aaf0', bg2: '#6d28d9', accent: '#38bdf8', accent2: '#9333ea', ink: '#ffffff', muted: '#e0f2fe', border: 'rgba(255,255,255,0.45)' }
  }
];

const DEFAULT_TEMPLATE_ID = 'glass-pink';
const ARCHETYPES = [...new Set(TEMPLATES.map((t) => t.archetype))];

function enrichTemplate(t) {
  const customThumb = t.convertedThumbUrl || t.referenceImageUrl || `/api/templates/${t.id}/thumb.svg?format=feed`;
  return {
    ...t,
    isCustom: Boolean(t.isCustom),
    convertedPro: Boolean(t.convertedPro || !t.isCustom),
    isHtmlTemplate: true,
    thumbStoryUrl: t.isCustom
      ? customThumb
      : `/assets/templates/${t.id}.jpg?v=2`,
    thumbFeedUrl: t.isCustom
      ? customThumb
      : `/assets/templates/${t.id}.jpg?v=2`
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

function listCategories(ownerId = 'guest', brandId = null) {
  const customCount = ownerId ? listCustomTemplates(ownerId, brandId).length : 0;
  return TEMPLATE_CATEGORIES.map((cat) => ({
    ...cat,
    count: cat.id === 'mis-templates'
      ? customCount
      : TEMPLATES.filter((t) => t.category === cat.id).length
  }));
}

function listTemplates({ category = '', q = '', ownerId = 'guest', brandId = null } = {}) {
  const customs = ownerId ? listCustomTemplates(ownerId, brandId).map((c) => enrichTemplate({ ...c, isCustom: true, category: 'mis-templates' })) : [];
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
