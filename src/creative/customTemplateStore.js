'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium } = require('playwright-core');
const { DATA_DIR } = require('../vault/cryptoVault');

const CUSTOM_TPL_FILE = path.join(DATA_DIR, 'trimix-custom-templates.json');
const CUSTOM_IMG_DIR = path.join(DATA_DIR, 'custom-templates');

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(CUSTOM_IMG_DIR, { recursive: true });
}

function detectChromiumExecutable() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome'
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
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

function listCustomTemplates(ownerId = 'guest') {
  return readAllCustomTemplates().filter((t) => (t.ownerId || 'guest') === ownerId);
}

function getCustomTemplateById(id, ownerId = null) {
  const clean = String(id || '').trim();
  if (!clean.startsWith('custom_')) return null;
  const found = readAllCustomTemplates().find((t) => t.id === clean) || null;
  if (!found) return null;
  if (ownerId && (found.ownerId || 'guest') !== ownerId) return null;
  return found;
}

function deleteCustomTemplate(id, ownerId = 'guest') {
  const all = readAllCustomTemplates();
  const target = all.find((t) => t.id === id && (t.ownerId || 'guest') === ownerId);
  if (!target) return false;
  if (target.referenceImagePath && fs.existsSync(target.referenceImagePath)) {
    try { fs.unlinkSync(target.referenceImagePath); } catch {}
  }
  writeAllCustomTemplates(all.filter((t) => !(t.id === id && (t.ownerId || 'guest') === ownerId)));
  return true;
}

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function mixHex(hexA, hexB, weightB = 0.5) {
  const parse = (h) => {
    const clean = String(h || '#000000').replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0
    ];
  };
  const a = parse(hexA);
  const b = parse(hexB);
  return rgbToHex(
    a[0] * (1 - weightB) + b[0] * weightB,
    a[1] * (1 - weightB) + b[1] * weightB,
    a[2] * (1 - weightB) + b[2] * weightB
  );
}

/**
 * Extrae paleta dominante (bg, bg2, accent, accent2, luminancia y densidad visual)
 * directamente desde los píxeles de la imagen de referencia usando Chromium Canvas.
 */
async function analyzeReferenceImageVisuals(imagePath) {
  const fallback = {
    dark: true,
    bg: '#0f172a',
    bg2: '#1e1b4b',
    accent: '#ec4899',
    accent2: '#8b5cf6',
    suggestedArchetype: 'custom_reference',
    aspect: 0.75
  };
  if (!imagePath || !fs.existsSync(imagePath)) return fallback;

  const ext = path.extname(imagePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
  const dataUri = `data:${mime};base64,${fs.readFileSync(imagePath).toString('base64')}`;

  const browser = await chromium.launch({
    headless: true,
    executablePath: detectChromiumExecutable(),
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });

  try {
    const page = await browser.newPage({ viewport: { width: 300, height: 300 } });
    const stats = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      const W = 96;
      const H = 96;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, W, H);
      const data = ctx.getImageData(0, 0, W, H).data;

      function rgbToHsl(r, g, b) {
        r /= 255; g /= 255; b /= 255;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        let h = 0; let s = 0;
        const l = (max + min) / 2;
        if (max !== min) {
          const d = max - min;
          s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
          if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
          else if (max === g) h = ((b - r) / d + 2) / 6;
          else h = ((r - g) / d + 4) / 6;
        }
        return [h * 360, s, l];
      }

      const bgTop = [];
      const bgBot = [];
      const vibrantBuckets = new Map();
      let lumSum = 0;
      let count = 0;

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const idx = (y * W + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          if (a < 180) continue;
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          lumSum += lum;
          count += 1;

          const isEdge = y < 12 || y >= H - 12 || x < 10 || x >= W - 10;
          if (isEdge) {
            if (y < H / 2) bgTop.push([r, g, b]);
            else bgBot.push([r, g, b]);
          }

          const [h, s, l] = rgbToHsl(r, g, b);
          if (s >= 0.34 && l >= 0.18 && l <= 0.82) {
            const hBin = Math.floor(h / 20);
            const cur = vibrantBuckets.get(hBin) || { count: 0, r: 0, g: 0, b: 0, sSum: 0 };
            cur.count += 1;
            cur.r += r;
            cur.g += g;
            cur.b += b;
            cur.sSum += s;
            vibrantBuckets.set(hBin, cur);
          }
        }
      }

      const avg = (arr, def) => {
        if (!arr.length) return def;
        let r = 0; let g = 0; let b = 0;
        for (const p of arr) { r += p[0]; g += p[1]; b += p[2]; }
        return [r / arr.length, g / arr.length, b / arr.length];
      };

      const topRgb = avg(bgTop, [18, 22, 36]);
      const botRgb = avg(bgBot, topRgb);
      const topLum = (0.299 * topRgb[0] + 0.587 * topRgb[1] + 0.114 * topRgb[2]) / 255;
      const botLum = (0.299 * botRgb[0] + 0.587 * botRgb[1] + 0.114 * botRgb[2]) / 255;
      const dark = ((topLum + botLum) / 2) < 0.5;

      const sortedVibrant = [...vibrantBuckets.entries()]
        .sort((a, b) => (b[1].count * (b[1].sSum / b[1].count)) - (a[1].count * (a[1].sSum / a[1].count)))
        .map(([bin, v]) => ({ bin, rgb: [v.r / v.count, v.g / v.count, v.b / v.count], count: v.count }));

      const acc1 = sortedVibrant[0]?.rgb || (dark ? [236, 72, 153] : [37, 99, 235]);
      const acc2 = sortedVibrant.find((x) => Math.abs(x.bin - (sortedVibrant[0]?.bin ?? 0)) >= 2)?.rgb
        || sortedVibrant[1]?.rgb
        || (dark ? [56, 189, 248] : [236, 72, 153]);

      return {
        dark,
        topRgb,
        botRgb,
        acc1,
        acc2,
        avgLum: count ? lumSum / count : 0.4,
        vibrantCount: sortedVibrant.length,
        aspect: img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0.75
      };
    }, dataUri);

    const bg = rgbToHex(...stats.topRgb);
    const bg2 = rgbToHex(...stats.botRgb);
    const accent = rgbToHex(...stats.acc1);
    const accent2 = rgbToHex(...stats.acc2);

    return {
      dark: Boolean(stats.dark),
      bg,
      bg2,
      accent,
      accent2,
      suggestedArchetype: 'custom_reference',
      aspect: stats.aspect
    };
  } catch {
    return fallback;
  } finally {
    await browser.close().catch(() => {});
  }
}

/**
 * Crea un template personalizado basado en la imagen de referencia subida por el usuario
 * y lo guarda permanentemente en "Mis Templates".
 */
async function createCustomTemplateFromImage({ ownerId = 'guest', name = '', imagePath, fileName, styleMode = 'custom_reference' }) {
  ensureDirs();
  const vis = await analyzeReferenceImageVisuals(imagePath);
  const dark = vis.dark;
  const allowedArchetypes = [
    'custom_reference', 'bento_saas', 'glass_neon', 'editorial_swiss',
    'kinetic_sport', 'luxury_arch', 'brutalist_pop', 'magazine_cover',
    'split_showcase', 'minimal_clean', 'social_proof_3d'
  ];
  const archetype = allowedArchetypes.includes(styleMode) ? styleMode : 'custom_reference';

  const id = `custom_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const cleanName = String(name || 'Mi Template Personalizado').trim().slice(0, 42) || 'Mi Template Personalizado';

  const colors = dark
    ? {
        bg: mixHex(vis.bg, '#09090b', 0.25),
        bg2: mixHex(vis.bg2, '#0f172a', 0.25),
        surface: 'rgba(15, 23, 42, 0.72)',
        surface2: 'rgba(30, 41, 59, 0.82)',
        accent: vis.accent,
        accent2: vis.accent2,
        ink: '#ffffff',
        muted: '#cbd5e1',
        border: `${vis.accent}66`
      }
    : {
        bg: mixHex(vis.bg, '#ffffff', 0.22),
        bg2: mixHex(vis.bg2, '#f8fafc', 0.22),
        surface: 'rgba(255, 255, 255, 0.92)',
        surface2: mixHex(vis.accent, '#ffffff', 0.88),
        accent: vis.accent,
        accent2: vis.accent2,
        ink: '#09090b',
        muted: '#3f3f46',
        border: `${vis.accent}55`
      };

  const tpl = {
    id,
    ownerId,
    isCustom: true,
    name: cleanName,
    category: 'mis-templates',
    archetype,
    badge: 'MI TEMPLATE',
    tagline: 'Generado a partir de tu imagen de referencia (paleta + estilo visual)',
    dark,
    decor: dark ? 'mesh' : 'clean',
    referenceImageFile: fileName,
    referenceImagePath: imagePath,
    referenceImageUrl: `/api/custom-templates/image/${encodeURIComponent(fileName)}`,
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors,
    createdAt: new Date().toISOString()
  };

  const all = readAllCustomTemplates();
  all.unshift(tpl);
  writeAllCustomTemplates(all);
  return tpl;
}

module.exports = {
  CUSTOM_IMG_DIR,
  listCustomTemplates,
  getCustomTemplateById,
  deleteCustomTemplate,
  analyzeReferenceImageVisuals,
  createCustomTemplateFromImage
};
