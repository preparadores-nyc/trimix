'use strict';

/**
 * Motor Profesional de Variación de Paletas de Color (100% Gratis · Sin selector manual).
 * Solo soporta:
 *   - `original`: conserva los colores exactos originales de la plantilla.
 *   - `random` + frequency `per_piece`: asigna una paleta armonizada diferente a cada
 *     Historia, Post Cuadrado y Video Reel dentro del mismo día.
 *   - `random` + frequency `daily`: cambia 1 sola vez por día (todo el lote del día
 *     comparte la misma nueva paleta profesional, y al día siguiente cambia a otra).
 *
 * Cada paleta define dos tonos armónicos (primario + secundario) y su rotación de matiz
 * para remapeo cromático inteligente preservando luminancia, degradados, contraste y
 * protegiendo al 100% los colores originales de logos y fotos de producto.
 */

const COLOR_VARIATION_MODES = [
  { id: 'original', label: 'Colores originales de la plantilla' },
  { id: 'random', label: 'Paletas de color aleatorias (profesionales)' }
];

const COLOR_VARIATION_FREQUENCIES = [
  { id: 'per_piece', label: 'Cambiar en cada historia, post y reel del día' },
  { id: 'daily', label: 'Cambiar 1 vez al día (todo el lote del día igual, nuevo color mañana)' }
];

/**
 * 16 paletas curadas por diseñadores (tonos armónicos análogos / triádicos / lujo).
 * Cada entrada incluye:
 *  - h1, s1: tono primario (HSL grados 0..360, saturación objetivo 0..1)
 *  - h2, s2: tono secundario para degradados y acentos
 *  - bgDarkA / bgDarkB / accent / accent2: paleta exacta para Reels oscuros y marcos
 *  - bgLightA / bgLightB: paleta suave para Reels claros (paper_cut / stick_story / organic)
 */
const CURATED_RANDOM_PALETTES = [
  {
    id: 'sapphire-cyan',
    name: 'Zafiro Real & Cian',
    h1: 218, s1: 0.86, h2: 188, s2: 0.90,
    bgDarkA: '#081329', bgDarkB: '#12316b', accent: '#2563eb', accent2: '#06b6d4',
    bgLightA: '#eff6ff', bgLightB: '#dbeafe'
  },
  {
    id: 'emerald-gold',
    name: 'Esmeralda & Oro',
    h1: 158, s1: 0.80, h2: 42, s2: 0.92,
    bgDarkA: '#05221a', bgDarkB: '#0c4a38', accent: '#10b981', accent2: '#f59e0b',
    bgLightA: '#ecfdf5', bgLightB: '#d1fae5'
  },
  {
    id: 'crimson-amber',
    name: 'Rubí Carmesí & Ámbar',
    h1: 350, s1: 0.86, h2: 28, s2: 0.94,
    bgDarkA: '#260710', bgDarkB: '#661128', accent: '#e11d48', accent2: '#fb923c',
    bgLightA: '#fff1f2', bgLightB: '#ffe4e6'
  },
  {
    id: 'cosmic-violet',
    name: 'Violeta Cósmico & Fucsia',
    h1: 268, s1: 0.84, h2: 316, s2: 0.88,
    bgDarkA: '#130829', bgDarkB: '#3b1578', accent: '#8b5cf6', accent2: '#ec4899',
    bgLightA: '#f5f3ff', bgLightB: '#ede9fe'
  },
  {
    id: 'sunset-coral',
    name: 'Coral Atardecer & Magenta',
    h1: 12, s1: 0.90, h2: 334, s2: 0.86,
    bgDarkA: '#290d0b', bgDarkB: '#7a1f32', accent: '#f97316', accent2: '#f43f5e',
    bgLightA: '#fff7ed', bgLightB: '#ffedd5'
  },
  {
    id: 'teal-lime',
    name: 'Turquesa Eléctrico & Lima',
    h1: 176, s1: 0.82, h2: 86, s2: 0.84,
    bgDarkA: '#041f24', bgDarkB: '#0d4f59', accent: '#14b8a6', accent2: '#a3e635',
    bgLightA: '#f0fdfa', bgLightB: '#ccfbf1'
  },
  {
    id: 'obsidian-champagne',
    name: 'Obsidiana & Champaña Dorado',
    h1: 38, s1: 0.72, h2: 24, s2: 0.78,
    bgDarkA: '#11100e', bgDarkB: '#2b2419', accent: '#d4af37', accent2: '#f59e0b',
    bgLightA: '#fefce8', bgLightB: '#fef3c7'
  },
  {
    id: 'indigo-sky',
    name: 'Índigo Profundo & Celeste',
    h1: 238, s1: 0.82, h2: 198, s2: 0.92,
    bgDarkA: '#0b0e29', bgDarkB: '#1e2770', accent: '#4f46e5', accent2: '#38bdf8',
    bgLightA: '#eef2ff', bgLightB: '#e0e7ff'
  },
  {
    id: 'burgundy-rose',
    name: 'Burdeos Imperial & Rosa Cuarzo',
    h1: 336, s1: 0.78, h2: 356, s2: 0.84,
    bgDarkA: '#240814', bgDarkB: '#5c1434', accent: '#be185d', accent2: '#fb7185',
    bgLightA: '#fdf2f8', bgLightB: '#fce7f3'
  },
  {
    id: 'forest-mint',
    name: 'Bosque Nórdico & Menta',
    h1: 146, s1: 0.74, h2: 168, s2: 0.82,
    bgDarkA: '#071f13', bgDarkB: '#114d30', accent: '#16a34a', accent2: '#34d399',
    bgLightA: '#f0fdf4', bgLightB: '#dcfce7'
  },
  {
    id: 'cobalt-coral',
    name: 'Cobalto Editorial & Coral',
    h1: 222, s1: 0.88, h2: 10, s2: 0.88,
    bgDarkA: '#091533', bgDarkB: '#1d3b8a', accent: '#3b82f6', accent2: '#fb7185',
    bgLightA: '#eff6ff', bgLightB: '#fee2e2'
  },
  {
    id: 'plum-copper',
    name: 'Ciruela Oscura & Cobre',
    h1: 292, s1: 0.74, h2: 24, s2: 0.86,
    bgDarkA: '#1c0924', bgDarkB: '#4c185e', accent: '#a855f7', accent2: '#ea580c',
    bgLightA: '#faf5ff', bgLightB: '#ffedd5'
  },
  {
    id: 'ocean-sun',
    name: 'Océano Profundo & Sol Ámbar',
    h1: 202, s1: 0.86, h2: 44, s2: 0.94,
    bgDarkA: '#061a2b', bgDarkB: '#0c436e', accent: '#0284c7', accent2: '#fbbf24',
    bgLightA: '#f0f9ff', bgLightB: '#fef9c3'
  },
  {
    id: 'terracotta-sage',
    name: 'Terracota Editorial & Salvia',
    h1: 16, s1: 0.76, h2: 148, s2: 0.56,
    bgDarkA: '#24120c', bgDarkB: '#59291a', accent: '#c25934', accent2: '#34d399',
    bgLightA: '#faf5ef', bgLightB: '#f2e4d5'
  },
  {
    id: 'electric-orchid',
    name: 'Orquídea Neón & Cian',
    h1: 302, s1: 0.88, h2: 186, s2: 0.92,
    bgDarkA: '#1f0726', bgDarkB: '#59126b', accent: '#d946ef', accent2: '#22d3ee',
    bgLightA: '#fdf4ff', bgLightB: '#cffafe'
  },
  {
    id: 'bronze-crimson',
    name: 'Bronce Cálido & Granate',
    h1: 30, s1: 0.82, h2: 348, s2: 0.82,
    bgDarkA: '#211308', bgDarkB: '#542f12', accent: '#d97706', accent2: '#e11d48',
    bgLightA: '#fffbeb', bgLightB: '#ffe4e6'
  }
];

function sanitizeColorVariationConfig(raw = {}) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const mode = String(src.mode || '').toLowerCase() === 'random' ? 'random' : 'original';
  const frequency = String(src.frequency || '').toLowerCase() === 'daily' ? 'daily' : 'per_piece';
  const applyToReel = src.applyToReel !== false;
  return { mode, frequency, applyToReel };
}

function hashStringInt(str) {
  const s = String(str || 'trimix');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function getLocalDaySeed(timezone = 'America/Santiago', dayOffset = 0) {
  const tz = String(timezone || 'America/Santiago').trim() || 'America/Santiago';
  try {
    const dateKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
    const [y, m, d] = dateKey.split('-').map(Number);
    if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
      return Math.floor(Date.UTC(y, m - 1, d) / 86400000) + Number(dayOffset || 0);
    }
  } catch {}
  return Math.floor(Date.now() / 86400000) + Number(dayOffset || 0);
}

/**
 * Resuelve la paleta curada aleatoria para una pieza concreta o para el día completo.
 * - Si `mode === 'original'`, devuelve `null` (mantener los colores originales intactos).
 * - Si `frequency === 'daily'`, todas las piezas del mismo día reciben la MISMA paleta nueva,
 *   y al día siguiente (`dayOffset + 1`) cambia automáticamente a una paleta diferente.
 * - Si `frequency === 'per_piece'`, cada Historia (0..19), el Post Cuadrado (`slotKind='feed'`)
 *   y el Video Reel (`slotKind='reel'`) reciben una paleta estrictamente distinta ese mismo día.
 */
function resolveColorPaletteForSlot({
  brand = {},
  dayOffset = 0,
  slotIndex = 0,
  slotKind = 'story', // 'story' | 'feed' | 'reel'
  seedSalt = 0
} = {}) {
  const cfg = sanitizeColorVariationConfig(brand?.flyerStyleConfig?.colorVariation || brand?.colorVariation);
  if (cfg.mode !== 'random') return null;
  if (slotKind === 'reel' && !cfg.applyToReel) return null;

  const tz = brand?.schedule?.timezone || 'America/Santiago';
  const daySeed = getLocalDaySeed(tz, dayOffset);
  const brandHash = hashStringInt(brand?.id || brand?.name || 'trimix');
  const total = CURATED_RANDOM_PALETTES.length;
  // Paso coprimo con 16 (p.ej. 5) para recorrer todas las 16 paletas antes de repetir ninguna
  const dayBase = (brandHash + daySeed * 5 + Number(seedSalt || 0)) % total;

  if (cfg.frequency === 'daily') {
    const chosen = CURATED_RANDOM_PALETTES[((dayBase % total) + total) % total];
    return { ...chosen, frequency: 'daily', mode: 'random' };
  }

  // `per_piece`: cada Historia, el Post y el Reel tienen desplazamiento único coprimo
  let pieceOffset = Number(slotIndex || 0);
  if (slotKind === 'feed') pieceOffset = 11;
  else if (slotKind === 'reel') pieceOffset = 13;
  // Multiplicar por 3 (coprimo con 16) garantiza saltos visualmente bien contrastados entre Historia 1, 2, 3...
  const idx = (((dayBase + pieceOffset * 3) % total) + total) % total;
  const chosen = CURATED_RANDOM_PALETTES[idx];
  return { ...chosen, frequency: 'per_piece', mode: 'random' };
}

/**
 * Adapta una paleta curada para el formato de `reelDirector.js` respetando
 * si el estilo del Reel es claro (`paper_cut`, `stick_story`, `organic_lifestyle`) u oscuro.
 */
function buildReelPaletteFromVariation(variation, reelStyle = 'flyer_sync') {
  if (!variation) return null;
  const isLightReel = ['paper_cut', 'stick_story', 'organic_lifestyle'].includes(String(reelStyle || ''));
  if (isLightReel) {
    return {
      bgA: variation.bgLightA || '#faf5ef',
      bgB: variation.bgLightB || '#efe3d2',
      accent: variation.accent,
      accent2: variation.accent2,
      ink: '#18181b',
      soft: '#3f3f46'
    };
  }
  return {
    bgA: variation.bgDarkA,
    bgB: variation.bgDarkB,
    accent: variation.accent,
    accent2: variation.accent2,
    ink: '#ffffff',
    soft: 'rgba(241,245,249,0.94)'
  };
}

module.exports = {
  COLOR_VARIATION_MODES,
  COLOR_VARIATION_FREQUENCIES,
  CURATED_RANDOM_PALETTES,
  sanitizeColorVariationConfig,
  resolveColorPaletteForSlot,
  buildReelPaletteFromVariation
};
