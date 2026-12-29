'use strict';

/**
 * Motor Profesional de Variación de Paletas de Color v4 (Flyers + Video Reels · 100% Gratis).
 * - 48 paletas curadas de estudio cubriendo todo el espectro cromático (lujo, editorial,
 *   pastel, neón, corporativo, orgánico, joya, minimalista, cálido, frío y alto impacto).
 * - Soporta estilo de relleno:
 *     * `gradient`: Degradado profesional (1, 2 o 3 tonos armónicos según la plantilla).
 *     * `solid`: Color fijo uniforme (fondo sólido limpio de alto contraste sin degradado).
 * - Soporta modo:
 *     * `original`: conserva los colores base de la plantilla (con opción de degradado o color fijo).
 *     * `random` + `per_piece`: asigna una paleta distinta a cada Historia, Post y Reel del día.
 *     * `random` + `daily`: cambia 1 sola vez al día (todo el lote del día comparte la paleta).
 * - Compatible tanto con Flyers (`flyerStyleConfig.colorVariation`) como con configuración
 *   independiente para Video Reels (`reelConfig.colorVariation`).
 */

const COLOR_VARIATION_MODES = [
  { id: 'original', label: 'Colores originales de la plantilla' },
  { id: 'random', label: 'Paletas de color aleatorias (48 paletas Pro)' }
];

const COLOR_VARIATION_FREQUENCIES = [
  { id: 'per_piece', label: 'Cambiar en cada historia, post y reel del día' },
  { id: 'daily', label: 'Cambiar 1 vez al día (todo el lote igual, nuevo color mañana)' }
];

const COLOR_FILL_MODES = [
  { id: 'gradient', label: 'Degradado: color a otro color (aleatorio 2+ colores)' },
  { id: 'gradient_transparent', label: 'Degradado: color a transparente (aleatorio)' },
  { id: 'solid', label: 'Color fijo uniforme (fondo sólido limpio)' }
];

function sanitizeHexColor(raw) {
  const s = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  }
  return '';
}

function hexToHsl(hex) {
  const c = sanitizeHexColor(hex);
  if (!c) return [268, 0.78, 0.45];
  const r = parseInt(c.slice(1, 3), 16) / 255;
  const g = parseInt(c.slice(3, 5), 16) / 255;
  const b = parseInt(c.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [((h % 360) + 360) % 360, s, l];
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Garantiza que un degradado tenga SIEMPRE al menos 2 colores distintos.
 * Si el usuario envía 0 o 1 color (o colores repetidos), calcula un 2do tono armónico complementario.
 */
function ensureAtLeastTwoGradientColors(rawColors = [], fallbackA = '#1e1b4b', fallbackB = '#ec4899') {
  const list = Array.isArray(rawColors)
    ? rawColors.map(sanitizeHexColor).filter(Boolean)
    : [];
  const unique = [];
  for (const hex of list) {
    if (!unique.includes(hex)) unique.push(hex);
    if (unique.length >= 3) break;
  }
  if (unique.length >= 2) return unique;
  if (unique.length === 1) {
    const [h, s, l] = hexToHsl(unique[0]);
    const shifted = hslToHex((h + 44) % 360, Math.max(0.55, s), l < 0.35 ? Math.min(0.62, l + 0.24) : Math.max(0.18, l - 0.18));
    return [unique[0], shifted !== unique[0] ? shifted : sanitizeHexColor(fallbackB) || '#ec4899'];
  }
  const a = sanitizeHexColor(fallbackA) || '#1e1b4b';
  const b = sanitizeHexColor(fallbackB) || '#ec4899';
  return a === b ? [a, '#06b6d4'] : [a, b];
}

/**
 * 48 paletas curadas por diseñadores (tonos análogos, complementarios divididos, triádicos,
 * lujo editorial, orgánicos, pastel y neón).
 */
const CURATED_RANDOM_PALETTES = [
  { id: 'sapphire-cyan', name: 'Zafiro Real & Cian', h1: 218, s1: 0.86, h2: 188, s2: 0.90, h3: 245, s3: 0.80, solidDark: '#0b1d45', solidLight: '#eaf2ff', bgDarkA: '#081329', bgDarkB: '#12316b', accent: '#2563eb', accent2: '#06b6d4', bgLightA: '#eff6ff', bgLightB: '#dbeafe' },
  { id: 'emerald-gold', name: 'Esmeralda & Oro', h1: 158, s1: 0.80, h2: 42, s2: 0.92, h3: 174, s3: 0.76, solidDark: '#073124', solidLight: '#ecfdf5', bgDarkA: '#05221a', bgDarkB: '#0c4a38', accent: '#10b981', accent2: '#f59e0b', bgLightA: '#ecfdf5', bgLightB: '#d1fae5' },
  { id: 'crimson-amber', name: 'Rubí Carmesí & Ámbar', h1: 350, s1: 0.86, h2: 28, s2: 0.94, h3: 332, s3: 0.82, solidDark: '#3f0b19', solidLight: '#fff1f2', bgDarkA: '#260710', bgDarkB: '#661128', accent: '#e11d48', accent2: '#fb923c', bgLightA: '#fff1f2', bgLightB: '#ffe4e6' },
  { id: 'cosmic-violet', name: 'Violeta Cósmico & Fucsia', h1: 268, s1: 0.84, h2: 316, s2: 0.88, h3: 240, s3: 0.82, solidDark: '#230d49', solidLight: '#f5f3ff', bgDarkA: '#130829', bgDarkB: '#3b1578', accent: '#8b5cf6', accent2: '#ec4899', bgLightA: '#f5f3ff', bgLightB: '#ede9fe' },
  { id: 'sunset-coral', name: 'Coral Atardecer & Magenta', h1: 12, s1: 0.90, h2: 334, s2: 0.86, h3: 34, s3: 0.92, solidDark: '#47121b', solidLight: '#fff7ed', bgDarkA: '#290d0b', bgDarkB: '#7a1f32', accent: '#f97316', accent2: '#f43f5e', bgLightA: '#fff7ed', bgLightB: '#ffedd5' },
  { id: 'teal-lime', name: 'Turquesa Eléctrico & Lima', h1: 176, s1: 0.82, h2: 86, s2: 0.84, h3: 194, s3: 0.86, solidDark: '#07353d', solidLight: '#f0fdfa', bgDarkA: '#041f24', bgDarkB: '#0d4f59', accent: '#14b8a6', accent2: '#a3e635', bgLightA: '#f0fdfa', bgLightB: '#ccfbf1' },
  { id: 'obsidian-champagne', name: 'Obsidiana & Champaña Dorado', h1: 38, s1: 0.72, h2: 24, s2: 0.78, h3: 48, s3: 0.82, solidDark: '#191510', solidLight: '#fefce8', bgDarkA: '#11100e', bgDarkB: '#2b2419', accent: '#d4af37', accent2: '#f59e0b', bgLightA: '#fefce8', bgLightB: '#fef3c7' },
  { id: 'indigo-sky', name: 'Índigo Profundo & Celeste', h1: 238, s1: 0.82, h2: 198, s2: 0.92, h3: 262, s3: 0.78, solidDark: '#14194a', solidLight: '#eef2ff', bgDarkA: '#0b0e29', bgDarkB: '#1e2770', accent: '#4f46e5', accent2: '#38bdf8', bgLightA: '#eef2ff', bgLightB: '#e0e7ff' },
  { id: 'burgundy-rose', name: 'Burdeos Imperial & Rosa Cuarzo', h1: 336, s1: 0.78, h2: 356, s2: 0.84, h3: 312, s3: 0.74, solidDark: '#3c0d22', solidLight: '#fdf2f8', bgDarkA: '#240814', bgDarkB: '#5c1434', accent: '#be185d', accent2: '#fb7185', bgLightA: '#fdf2f8', bgLightB: '#fce7f3' },
  { id: 'forest-mint', name: 'Bosque Nórdico & Menta', h1: 146, s1: 0.74, h2: 168, s2: 0.82, h3: 120, s3: 0.68, solidDark: '#0b331f', solidLight: '#f0fdf4', bgDarkA: '#071f13', bgDarkB: '#114d30', accent: '#16a34a', accent2: '#34d399', bgLightA: '#f0fdf4', bgLightB: '#dcfce7' },
  { id: 'cobalt-coral', name: 'Cobalto Editorial & Coral', h1: 222, s1: 0.88, h2: 10, s2: 0.88, h3: 204, s3: 0.84, solidDark: '#122559', solidLight: '#eff6ff', bgDarkA: '#091533', bgDarkB: '#1d3b8a', accent: '#3b82f6', accent2: '#fb7185', bgLightA: '#eff6ff', bgLightB: '#fee2e2' },
  { id: 'plum-copper', name: 'Ciruela Oscura & Cobre', h1: 292, s1: 0.74, h2: 24, s2: 0.86, h3: 318, s3: 0.78, solidDark: '#30103d', solidLight: '#faf5ff', bgDarkA: '#1c0924', bgDarkB: '#4c185e', accent: '#a855f7', accent2: '#ea580c', bgLightA: '#faf5ff', bgLightB: '#ffedd5' },
  { id: 'ocean-sun', name: 'Océano Profundo & Sol Ámbar', h1: 202, s1: 0.86, h2: 44, s2: 0.94, h3: 186, s3: 0.84, solidDark: '#092d4a', solidLight: '#f0f9ff', bgDarkA: '#061a2b', bgDarkB: '#0c436e', accent: '#0284c7', accent2: '#fbbf24', bgLightA: '#f0f9ff', bgLightB: '#fef9c3' },
  { id: 'terracotta-sage', name: 'Terracota Editorial & Salvia', h1: 16, s1: 0.76, h2: 148, s2: 0.56, h3: 32, s3: 0.70, solidDark: '#3b1c12', solidLight: '#faf5ef', bgDarkA: '#24120c', bgDarkB: '#59291a', accent: '#c25934', accent2: '#34d399', bgLightA: '#faf5ef', bgLightB: '#f2e4d5' },
  { id: 'electric-orchid', name: 'Orquídea Neón & Cian', h1: 302, s1: 0.88, h2: 186, s2: 0.92, h3: 276, s3: 0.86, solidDark: '#360c42', solidLight: '#fdf4ff', bgDarkA: '#1f0726', bgDarkB: '#59126b', accent: '#d946ef', accent2: '#22d3ee', bgLightA: '#fdf4ff', bgLightB: '#cffafe' },
  { id: 'bronze-crimson', name: 'Bronce Cálido & Granate', h1: 30, s1: 0.82, h2: 348, s2: 0.82, h3: 18, s3: 0.80, solidDark: '#361e0c', solidLight: '#fffbeb', bgDarkA: '#211308', bgDarkB: '#542f12', accent: '#d97706', accent2: '#e11d48', bgLightA: '#fffbeb', bgLightB: '#ffe4e6' },
  { id: 'arctic-slate', name: 'Pizarra Ártica & Hielo', h1: 208, s1: 0.42, h2: 192, s2: 0.78, h3: 220, s3: 0.54, solidDark: '#162330', solidLight: '#f1f5f9', bgDarkA: '#0f172a', bgDarkB: '#1e3a52', accent: '#38bdf8', accent2: '#94a3b8', bgLightA: '#f8fafc', bgLightB: '#e2e8f0' },
  { id: 'ruby-blush', name: 'Rubí Intenso & Rubor', h1: 344, s1: 0.88, h2: 326, s2: 0.78, h3: 6, s3: 0.86, solidDark: '#47091e', solidLight: '#fff0f5', bgDarkA: '#2c0512', bgDarkB: '#7a1034', accent: '#f43f5e', accent2: '#f9a8d4', bgLightA: '#fff0f5', bgLightB: '#fce7f3' },
  { id: 'matcha-cream', name: 'Matcha Zen & Crema', h1: 94, s1: 0.56, h2: 42, s2: 0.64, h3: 128, s3: 0.52, solidDark: '#1c2b14', solidLight: '#f7fee7', bgDarkA: '#121d0c', bgDarkB: '#2f4a1f', accent: '#65a30d', accent2: '#eab308', bgLightA: '#f7fee7', bgLightB: '#ecfccb' },
  { id: 'midnight-platinum', name: 'Medianoche & Platino', h1: 226, s1: 0.54, h2: 210, s2: 0.36, h3: 248, s3: 0.62, solidDark: '#111626', solidLight: '#f4f6fb', bgDarkA: '#0a0d17', bgDarkB: '#1e2742', accent: '#60a5fa', accent2: '#cbd5e1', bgLightA: '#f8fafc', bgLightB: '#e2e8f0' },
  { id: 'tangerine-berry', name: 'Mandarina Viva & Mora', h1: 24, s1: 0.94, h2: 314, s2: 0.82, h3: 356, s3: 0.88, solidDark: '#4a1b0a', solidLight: '#fff7ed', bgDarkA: '#2b0f05', bgDarkB: '#7c2d12', accent: '#fb923c', accent2: '#db2777', bgLightA: '#fff7ed', bgLightB: '#fce7f3' },
  { id: 'peacock-chartreuse', name: 'Pavo Real & Chartreuse', h1: 186, s1: 0.84, h2: 72, s2: 0.88, h3: 162, s3: 0.80, solidDark: '#062f38', solidLight: '#ecfeff', bgDarkA: '#031d24', bgDarkB: '#0b4e5c', accent: '#06b6d4', accent2: '#bef264', bgLightA: '#ecfeff', bgLightB: '#ecfccb' },
  { id: 'lavender-periwinkle', name: 'Lavanda Pastel & Bígaro', h1: 256, s1: 0.76, h2: 224, s2: 0.82, h3: 282, s3: 0.74, solidDark: '#23184a', solidLight: '#f5f3ff', bgDarkA: '#160f33', bgDarkB: '#3b287d', accent: '#a78bfa', accent2: '#60a5fa', bgLightA: '#f5f3ff', bgLightB: '#e0e7ff' },
  { id: 'espresso-caramel', name: 'Espresso & Caramelo', h1: 26, s1: 0.64, h2: 38, s2: 0.84, h3: 14, s3: 0.70, solidDark: '#261710', solidLight: '#fdf8f3', bgDarkA: '#170e09', bgDarkB: '#422719', accent: '#d97706', accent2: '#f59e0b', bgLightA: '#fdf8f3', bgLightB: '#f5e6d3' },
  { id: 'cyber-acid', name: 'Cyber Neón & Ácido', h1: 164, s1: 0.94, h2: 292, s2: 0.92, h3: 190, s3: 0.92, solidDark: '#062621', solidLight: '#ecfdf5', bgDarkA: '#031412', bgDarkB: '#0b473d', accent: '#10b981', accent2: '#e879f9', bgLightA: '#ecfdf5', bgLightB: '#fae8ff' },
  { id: 'velvet-wine', name: 'Vino Terciopelo & Oro Rosa', h1: 342, s1: 0.66, h2: 18, s2: 0.74, h3: 320, s3: 0.62, solidDark: '#2e0d18', solidLight: '#fdf2f6', bgDarkA: '#1c070e', bgDarkB: '#52172b', accent: '#e11d48', accent2: '#fda4af', bgLightA: '#fdf2f6', bgLightB: '#ffe4e6' },
  { id: 'nordic-pine', name: 'Pino Nórdico & Cobre', h1: 162, s1: 0.62, h2: 22, s2: 0.80, h3: 142, s3: 0.58, solidDark: '#0b2922', solidLight: '#f0fdfa', bgDarkA: '#061a15', bgDarkB: '#14473b', accent: '#059669', accent2: '#ea580c', bgLightA: '#f0fdfa', bgLightB: '#ffedd5' },
  { id: 'flamingo-peach', name: 'Flamenco & Durazno', h1: 348, s1: 0.86, h2: 22, s2: 0.90, h3: 332, s3: 0.82, solidDark: '#471022', solidLight: '#fff5f5', bgDarkA: '#2b0914', bgDarkB: '#7a1c3a', accent: '#fb7185', accent2: '#fdba74', bgLightA: '#fff5f5', bgLightB: '#ffedd5' },
  { id: 'petrol-amber', name: 'Petróleo & Ámbar Vivo', h1: 194, s1: 0.76, h2: 38, s2: 0.92, h3: 212, s3: 0.72, solidDark: '#0a2933', solidLight: '#f0f9ff', bgDarkA: '#06181f', bgDarkB: '#124657', accent: '#0891b2', accent2: '#f59e0b', bgLightA: '#f0f9ff', bgLightB: '#fef3c7' },
  { id: 'ultraviolet-aqua', name: 'Ultravioleta & Aqua', h1: 274, s1: 0.90, h2: 174, s2: 0.90, h3: 248, s3: 0.86, solidDark: '#230b4a', solidLight: '#f5f3ff', bgDarkA: '#13052b', bgDarkB: '#3e1482', accent: '#9333ea', accent2: '#2dd4bf', bgLightA: '#f5f3ff', bgLightB: '#ccfbf1' },
  { id: 'graphite-coral', name: 'Grafito Urbano & Coral', h1: 215, s1: 0.24, h2: 8, s2: 0.90, h3: 350, s3: 0.84, solidDark: '#1b1f27', solidLight: '#f4f4f5', bgDarkA: '#111318', bgDarkB: '#2a303c', accent: '#f97316', accent2: '#fb7185', bgLightA: '#fafafa', bgLightB: '#ffe4e6' },
  { id: 'jade-pearl', name: 'Jade Imperial & Perla', h1: 166, s1: 0.74, h2: 192, s2: 0.68, h3: 148, s3: 0.72, solidDark: '#072e27', solidLight: '#ecfdf5', bgDarkA: '#041c18', bgDarkB: '#0f5246', accent: '#10b981', accent2: '#67e8f9', bgLightA: '#ecfdf5', bgLightB: '#e0f2fe' },
  { id: 'saffron-indigo', name: 'Azafrán & Índigo Real', h1: 42, s1: 0.92, h2: 234, s2: 0.82, h3: 26, s3: 0.90, solidDark: '#3d2806', solidLight: '#fffbeb', bgDarkA: '#241703', bgDarkB: '#66430a', accent: '#eab308', accent2: '#6366f1', bgLightA: '#fffbeb', bgLightB: '#e0e7ff' },
  { id: 'cherry-vanilla', name: 'Cereza & Vainilla', h1: 354, s1: 0.86, h2: 40, s2: 0.82, h3: 336, s3: 0.80, solidDark: '#470a12', solidLight: '#fff1f2', bgDarkA: '#29050a', bgDarkB: '#7a1220', accent: '#dc2626', accent2: '#fde68a', bgLightA: '#fff1f2', bgLightB: '#fef9c3' },
  { id: 'slate-sand', name: 'Azul Acero & Arena', h1: 212, s1: 0.56, h2: 34, s2: 0.62, h3: 198, s3: 0.58, solidDark: '#162638', solidLight: '#f1f5f9', bgDarkA: '#0d1824', bgDarkB: '#24405e', accent: '#3b82f6', accent2: '#d6b588', bgLightA: '#f8fafc', bgLightB: '#f5efe6' },
  { id: 'magenta-gold', name: 'Magenta Pulso & Oro', h1: 322, s1: 0.88, h2: 44, s2: 0.94, h3: 294, s3: 0.84, solidDark: '#420a2e', solidLight: '#fdf2f8', bgDarkA: '#26051b', bgDarkB: '#731251', accent: '#ec4899', accent2: '#facc15', bgLightA: '#fdf2f8', bgLightB: '#fef9c3' },
  { id: 'moss-ochre', name: 'Musgo & Ocre Tierra', h1: 112, s1: 0.48, h2: 36, s2: 0.78, h3: 84, s3: 0.54, solidDark: '#1b2b16', solidLight: '#f7fee7', bgDarkA: '#101a0d', bgDarkB: '#2d4724', accent: '#65a30d', accent2: '#d97706', bgLightA: '#f7fee7', bgLightB: '#fef3c7' },
  { id: 'electric-blue-violet', name: 'Azul Eléctrico & Violeta', h1: 226, s1: 0.94, h2: 266, s2: 0.88, h3: 202, s3: 0.92, solidDark: '#0d1d59', solidLight: '#eff6ff', bgDarkA: '#071036', bgDarkB: '#19359e', accent: '#2563eb', accent2: '#8b5cf6', bgLightA: '#eff6ff', bgLightB: '#ede9fe' },
  { id: 'dusty-rose-mauve', name: 'Rosa Antiguo & Malva', h1: 340, s1: 0.54, h2: 296, s2: 0.46, h3: 12, s3: 0.58, solidDark: '#381926', solidLight: '#fdf2f5', bgDarkA: '#210e16', bgDarkB: '#5c2a3f', accent: '#db2777', accent2: '#c084fc', bgLightA: '#fdf2f5', bgLightB: '#f5f0ff' },
  { id: 'copper-teal', name: 'Cobre Bruñido & Turquesa', h1: 20, s1: 0.80, h2: 180, s2: 0.78, h3: 36, s3: 0.82, solidDark: '#3b1b0d', solidLight: '#fff7ed', bgDarkA: '#241007', bgDarkB: '#662f16', accent: '#ea580c', accent2: '#14b8a6', bgLightA: '#fff7ed', bgLightB: '#ccfbf1' },
  { id: 'onyx-lime', name: 'Ónix & Lima Eléctrica', h1: 82, s1: 0.88, h2: 152, s2: 0.84, h3: 64, s3: 0.90, solidDark: '#161f0a', solidLight: '#f7fee7', bgDarkA: '#0d1206', bgDarkB: '#263811', accent: '#84cc16', accent2: '#34d399', bgLightA: '#f7fee7', bgLightB: '#d1fae5' },
  { id: 'royal-rosegold', name: 'Púrpura Real & Oro Rosa', h1: 278, s1: 0.78, h2: 14, s2: 0.82, h3: 312, s3: 0.76, solidDark: '#290f45', solidLight: '#faf5ff', bgDarkA: '#170829', bgDarkB: '#471a78', accent: '#9333ea', accent2: '#fb7185', bgLightA: '#faf5ff', bgLightB: '#ffe4e6' },
  { id: 'maroon-ivory', name: 'Granate Clásico & Marfil', h1: 356, s1: 0.68, h2: 34, s2: 0.68, h3: 340, s3: 0.64, solidDark: '#380b0e', solidLight: '#fdfaf6', bgDarkA: '#210608', bgDarkB: '#5e1318', accent: '#b91c1c', accent2: '#f59e0b', bgLightA: '#fdfaf6', bgLightB: '#f5ebd8' },
  { id: 'turquoise-coral', name: 'Turquesa Caribe & Coral', h1: 174, s1: 0.86, h2: 8, s2: 0.90, h3: 194, s3: 0.84, solidDark: '#06332f', solidLight: '#f0fdfa', bgDarkA: '#031f1d', bgDarkB: '#0c5750', accent: '#0d9488', accent2: '#f97316', bgLightA: '#f0fdfa', bgLightB: '#ffedd5' },
  { id: 'charcoal-tangerine', name: 'Carbón Mate & Naranja', h1: 24, s1: 0.90, h2: 42, s2: 0.92, h3: 12, s3: 0.86, solidDark: '#1c1816', solidLight: '#fff7ed', bgDarkA: '#12100e', bgDarkB: '#2e2520', accent: '#f97316', accent2: '#fbbf24', bgLightA: '#fff7ed', bgLightB: '#fef3c7' },
  { id: 'cobalt-lemon', name: 'Cobalto Vivo & Limón', h1: 220, s1: 0.90, h2: 52, s2: 0.96, h3: 198, s3: 0.88, solidDark: '#0b1e4d', solidLight: '#eff6ff', bgDarkA: '#06112e', bgDarkB: '#133587', accent: '#2563eb', accent2: '#facc15', bgLightA: '#eff6ff', bgLightB: '#fef9c3' },
  { id: 'aubergine-mint', name: 'Berenjena & Menta Fresca', h1: 300, s1: 0.62, h2: 162, s2: 0.78, h3: 276, s3: 0.64, solidDark: '#2b0f2b', solidLight: '#fdf4ff', bgDarkA: '#1a091a', bgDarkB: '#4a194a', accent: '#c026d3', accent2: '#34d399', bgLightA: '#fdf4ff', bgLightB: '#d1fae5' },
  { id: 'sand-terracotta', name: 'Arena Cálida & Arcilla', h1: 28, s1: 0.68, h2: 12, s2: 0.78, h3: 44, s3: 0.72, solidDark: '#362112', solidLight: '#fdf8f2', bgDarkA: '#21140b', bgDarkB: '#59361e', accent: '#d97706', accent2: '#e05a3a', bgLightA: '#fdf8f2', bgLightB: '#f6e6d5' }
];

function sanitizeColorVariationConfig(raw = {}) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const mode = String(src.mode || '').toLowerCase() === 'random' ? 'random' : 'original';
  const frequency = String(src.frequency || '').toLowerCase() === 'daily' ? 'daily' : 'per_piece';
  const rawFill = String(src.fillMode || '').toLowerCase();
  const fillMode = rawFill === 'solid'
    ? 'solid'
    : (rawFill === 'gradient_transparent' ? 'gradient_transparent' : 'gradient');
  const applyToReel = src.applyToReel !== false;
  const rawGrad = Array.isArray(src.gradientColors)
    ? src.gradientColors.map(sanitizeHexColor).filter(Boolean)
    : [];
  const hasCustomGradient = (fillMode === 'gradient' || fillMode === 'gradient_transparent') && rawGrad.length > 0;
  const gradientColors = hasCustomGradient
    ? (fillMode === 'gradient_transparent' ? [rawGrad[0]] : ensureAtLeastTwoGradientColors(rawGrad))
    : [];
  return { mode, frequency, fillMode, applyToReel, gradientColors };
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
 * Resuelve la paleta curada (y modo degradado vs color fijo) para Flyers o Reels.
 * - Para `slotKind === 'reel'`: prioriza `brand.reelConfig.colorVariation` si está definido,
 *   o cae a `brand.flyerStyleConfig.colorVariation` cuando `applyToReel !== false`.
 * - Incluso con `mode === 'original'`, si `fillMode === 'solid'`, devuelve un descriptor
 *   `{ mode: 'original', fillMode: 'solid' }` para que el renderizador aplane degradados a color fijo.
 */
function resolveColorPaletteForSlot({
  brand = {},
  dayOffset = 0,
  slotIndex = 0,
  slotKind = 'story', // 'story' | 'feed' | 'reel'
  seedSalt = 0,
  overrideConfig = null
} = {}) {
  const flyerCfg = sanitizeColorVariationConfig(brand?.flyerStyleConfig?.colorVariation || brand?.colorVariation);
  let cfg = flyerCfg;
  if (overrideConfig && typeof overrideConfig === 'object') {
    cfg = sanitizeColorVariationConfig(overrideConfig);
  } else if (slotKind === 'reel') {
    const reelRaw = brand?.reelConfig?.colorVariation;
    if (reelRaw && typeof reelRaw === 'object' && (reelRaw.mode || reelRaw.fillMode)) {
      cfg = sanitizeColorVariationConfig(reelRaw);
    } else if (!flyerCfg.applyToReel) {
      return null;
    }
  }

  if (cfg.mode !== 'random') {
    if (cfg.fillMode === 'solid') {
      return {
        id: 'original-solid',
        name: 'Color fijo de la plantilla',
        mode: 'original',
        frequency: cfg.frequency,
        fillMode: 'solid'
      };
    }
    if (cfg.fillMode === 'gradient_transparent') {
      const baseCol = cfg.gradientColors && cfg.gradientColors.length ? cfg.gradientColors[0] : '';
      const [h1, s1] = baseCol ? hexToHsl(baseCol) : [322, 0.86];
      return {
        id: baseCol ? 'custom-gradient-transparent' : 'original-gradient-transparent',
        name: 'Degradado color a transparente',
        mode: baseCol ? 'custom_gradient' : 'original',
        frequency: cfg.frequency,
        fillMode: 'gradient_transparent',
        enforceMinTwoColors: false,
        gradientColors: baseCol ? [baseCol] : [],
        h1, s1, h2: h1, s2: s1, h3: h1, s3: s1,
        accent: baseCol || undefined
      };
    }
    const gradCols = cfg.gradientColors && cfg.gradientColors.length
      ? ensureAtLeastTwoGradientColors(cfg.gradientColors)
      : [];
    const [h1, s1] = gradCols.length ? hexToHsl(gradCols[0]) : [268, 0.84];
    const [h2, s2] = gradCols.length >= 2 ? hexToHsl(gradCols[1]) : [322, 0.88];
    const [h3, s3] = gradCols.length >= 3 ? hexToHsl(gradCols[2]) : [h2, s2];
    return {
      id: gradCols.length ? 'custom-gradient' : 'original-gradient',
      name: gradCols.length ? 'Degradado color a color (2+ colores)' : 'Degradado de la plantilla (color a color)',
      mode: gradCols.length ? 'custom_gradient' : 'original',
      frequency: cfg.frequency,
      fillMode: 'gradient',
      enforceMinTwoColors: true,
      gradientColors: gradCols,
      h1, s1, h2, s2, h3, s3,
      bgDarkA: gradCols[0] || undefined,
      bgDarkB: gradCols[1] || undefined,
      accent: gradCols[1] || undefined,
      accent2: gradCols[2] || gradCols[0] || undefined
    };
  }

  const tz = brand?.schedule?.timezone || 'America/Santiago';
  const daySeed = getLocalDaySeed(tz, dayOffset);
  const brandHash = hashStringInt(brand?.id || brand?.name || 'trimix');
  const total = CURATED_RANDOM_PALETTES.length; // 48
  // Paso 11 es coprimo con 48 (gcd(11,48)=1): recorre las 48 paletas sin repetir
  const dayBase = (brandHash + daySeed * 11 + Number(seedSalt || 0) * 7) % total;

  if (cfg.frequency === 'daily') {
    const chosen = CURATED_RANDOM_PALETTES[((dayBase % total) + total) % total];
    const gradCols = cfg.fillMode === 'gradient'
      ? ensureAtLeastTwoGradientColors(cfg.gradientColors.length ? cfg.gradientColors : [chosen.bgDarkA, chosen.bgDarkB, chosen.accent])
      : (cfg.fillMode === 'gradient_transparent' ? [cfg.gradientColors[0] || chosen.accent] : []);
    return { ...chosen, frequency: 'daily', mode: 'random', fillMode: cfg.fillMode, enforceMinTwoColors: cfg.fillMode === 'gradient', gradientColors: gradCols };
  }

  // `per_piece`: cada Historia, el Post y el Reel tienen desplazamiento único coprimo (7, coprimo con 48)
  let pieceOffset = Number(slotIndex || 0);
  if (slotKind === 'feed') pieceOffset = 23;
  else if (slotKind === 'reel') pieceOffset = 31;
  const idx = (((dayBase + pieceOffset * 7) % total) + total) % total;
  const chosen = CURATED_RANDOM_PALETTES[idx];
  const gradCols = cfg.fillMode === 'gradient'
    ? ensureAtLeastTwoGradientColors(cfg.gradientColors.length ? cfg.gradientColors : [chosen.bgDarkA, chosen.bgDarkB, chosen.accent])
    : (cfg.fillMode === 'gradient_transparent' ? [cfg.gradientColors[0] || chosen.accent] : []);
  return { ...chosen, frequency: 'per_piece', mode: 'random', fillMode: cfg.fillMode, enforceMinTwoColors: cfg.fillMode === 'gradient', gradientColors: gradCols };
}

/**
 * Adapta una paleta curada para `reelDirector.js` y `reelStudioEngine.js`, respetando:
 * - Estilos claros (`paper_cut`, `stick_story`, `organic_lifestyle`) vs oscuros.
 * - `gradient` (degradado color a otro color, mínimo 2 colores),
 *   `gradient_transparent` (degradado color a transparente) y `solid` (color fijo uniforme).
 */
function buildReelPaletteFromVariation(variation, reelStyle = 'flyer_sync') {
  if (!variation) return null;
  const fillMode = variation.fillMode === 'solid'
    ? 'solid'
    : (variation.fillMode === 'gradient_transparent' ? 'gradient_transparent' : 'gradient');
  const isLightReel = ['paper_cut', 'stick_story', 'organic_lifestyle'].includes(String(reelStyle || ''));

  if (fillMode === 'gradient_transparent') {
    const fadeCol = (Array.isArray(variation.gradientColors) && variation.gradientColors[0])
      || variation.accent
      || (isLightReel ? '#ec4899' : '#6366f1');
    const transparentBase = isLightReel ? '#ffffff' : '#0b0f1a';
    return {
      bgA: fadeCol,
      bgB: transparentBase,
      accent: fadeCol,
      accent2: transparentBase,
      ink: isLightReel ? '#18181b' : '#ffffff',
      soft: isLightReel ? '#3f3f46' : 'rgba(241,245,249,0.92)',
      fillMode: 'gradient_transparent',
      fadeToTransparent: true,
      gradientColors: [fadeCol],
      paletteId: variation.id || 'gradient-transparent',
      paletteName: variation.name || 'Degradado color a transparente'
    };
  }

  if (variation.mode === 'custom_gradient' && Array.isArray(variation.gradientColors) && variation.gradientColors.length >= 2) {
    const cols = ensureAtLeastTwoGradientColors(variation.gradientColors);
    return {
      bgA: cols[0],
      bgB: cols[1],
      accent: cols[1],
      accent2: cols[2] || cols[0],
      ink: '#ffffff',
      soft: 'rgba(241,245,249,0.94)',
      fillMode: 'gradient',
      gradientColors: cols,
      paletteId: 'custom-gradient',
      paletteName: 'Degradado personalizado (2+ colores)'
    };
  }
  if (variation.mode !== 'random') {
    return { fillMode, preserveBaseColors: true, enforceMinTwoColors: fillMode === 'gradient' };
  }
  if (isLightReel) {
    const bgA = fillMode === 'solid' ? (variation.solidLight || variation.bgLightA || '#faf5ef') : (variation.bgLightA || '#faf5ef');
    const [gA, gB] = fillMode === 'gradient'
      ? ensureAtLeastTwoGradientColors([bgA, variation.bgLightB || '#efe3d2'])
      : [bgA, bgA];
    return {
      bgA: gA,
      bgB: gB,
      accent: variation.accent,
      accent2: fillMode === 'solid' ? variation.accent : (variation.accent2 !== variation.accent ? variation.accent2 : gB),
      ink: '#18181b',
      soft: '#3f3f46',
      fillMode,
      gradientColors: fillMode === 'gradient' ? [gA, gB] : [],
      paletteId: variation.id,
      paletteName: variation.name
    };
  }
  const bgA = fillMode === 'solid' ? (variation.solidDark || variation.bgDarkA) : variation.bgDarkA;
  const [gA, gB] = fillMode === 'gradient'
    ? ensureAtLeastTwoGradientColors([bgA, variation.bgDarkB])
    : [bgA, bgA];
  return {
    bgA: gA,
    bgB: gB,
    accent: variation.accent,
    accent2: fillMode === 'solid' ? variation.accent : (variation.accent2 !== variation.accent ? variation.accent2 : gB),
    ink: '#ffffff',
    soft: 'rgba(241,245,249,0.94)',
    fillMode,
    gradientColors: fillMode === 'gradient' ? [gA, gB] : [],
    paletteId: variation.id,
    paletteName: variation.name
  };
}

module.exports = {
  COLOR_VARIATION_MODES,
  COLOR_VARIATION_FREQUENCIES,
  COLOR_FILL_MODES,
  CURATED_RANDOM_PALETTES,
  sanitizeHexColor,
  ensureAtLeastTwoGradientColors,
  sanitizeColorVariationConfig,
  resolveColorPaletteForSlot,
  buildReelPaletteFromVariation
};
