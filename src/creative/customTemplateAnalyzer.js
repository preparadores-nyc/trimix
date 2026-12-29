'use strict';

/**
 * Analizador y Conversor Pro de "Mis Templates" (100% Gratis · Local Chromium Canvas).
 * Convierte cualquier flyer subido por el cliente mediante el MISMO estándar de usabilidad
 * que las 22 plantillas integradas:
 *   1) Extrae paleta real (degradado de fondo bg/bg2, acentos vibrantes accent/accent2, luminancia dark/light).
 *   2) Detecta estilo de composición y tratamiento 3D (glass_panel, 3d_glow_stage, editorial_light, bold_promo).
 *   3) Opcionalmente enriquece con IA si hay clave configurada, sin depender de cuotas.
 *   4) Renderiza miniatura convertida HD lista para la galería horizontal en Feed y Story.
 */

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { detectChromiumExecutable } = require('../analyzer/deepPlaywrightCrawler');

function rgbToHex(r, g, b) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function rgbToHsv(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h, s, v };
}

function luminance(r, g, b) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function hexToRgb(hex) {
  const m = String(hex || '').replace('#', '').match(/^([0-9a-f]{6})$/i);
  if (!m) return { r: 15, g: 23, b: 42 };
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function colorDist(a, b) {
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

function defaultVisualDna() {
  return {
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
    tagline: 'Plantilla personalizada convertida al motor Trimix Pro con tu paleta y estilo.'
  };
}

/**
 * Extrae paleta real + polaridad (oscuro/claro) + arquetipo visual desde los píxeles reales
 * de la imagen subida, usando Chromium Canvas sin costo ni límites de cuota.
 */
async function analyzeCustomTemplateImage(imagePath) {
  if (!imagePath || !fs.existsSync(imagePath)) return defaultVisualDna();

  const ext = path.extname(imagePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const dataUri = `data:${mime};base64,${fs.readFileSync(imagePath).toString('base64')}`;

  let browser = null;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: detectChromiumExecutable(),
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    const page = await browser.newPage({ viewport: { width: 240, height: 300 } });
    const stats = await page.evaluate(async (src) => {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = src;
      });
      const w = 120, h = 150;
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;

      // Muestrear zona superior (fondo 1), zona inferior (fondo 2), centro y píxeles saturados
      let topR = 0, topG = 0, topB = 0, topN = 0;
      let botR = 0, botG = 0, botB = 0, botN = 0;
      let lumSum = 0, lumN = 0;
      let edgeEnergy = 0;
      const buckets = new Map();

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const r = data[idx], g = data[idx + 1], b = data[idx + 2], a = data[idx + 3];
          if (a < 180) continue;

          const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          lumSum += lum; lumN++;

          const isEdge = x < 14 || x > w - 15 || y < 18 || y > h - 19;
          if (isEdge && y < h * 0.45) { topR += r; topG += g; topB += b; topN++; }
          if (isEdge && y > h * 0.55) { botR += r; botG += g; botB += b; botN++; }

          if (x > 0) {
            const pIdx = (y * w + (x - 1)) * 4;
            edgeEnergy += Math.abs(r - data[pIdx]) + Math.abs(g - data[pIdx + 1]) + Math.abs(b - data[pIdx + 2]);
          }

          // Quantizar en cubetas de 24 niveles para encontrar acentos dominantes
          const qr = Math.round(r / 24) * 24;
          const qg = Math.round(g / 24) * 24;
          const qb = Math.round(b / 24) * 24;
          const key = `${qr},${qg},${qb}`;
          const prev = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
          prev.r += r; prev.g += g; prev.b += b; prev.n += 1;
          buckets.set(key, prev);
        }
      }

      const palette = [...buckets.values()]
        .map((c) => ({ r: c.r / c.n, g: c.g / c.n, b: c.b / c.n, n: c.n }))
        .sort((a, b) => b.n - a.n)
        .slice(0, 48);

      return {
        avgLum: lumN ? lumSum / lumN : 0.25,
        topBg: topN ? { r: topR / topN, g: topG / topN, b: topB / topN } : { r: 15, g: 23, b: 42 },
        botBg: botN ? { r: botR / botN, g: botG / botN, b: botB / botN } : { r: 30, g: 27, b: 75 },
        edgeDensity: lumN ? edgeEnergy / (lumN * 3 * 255) : 0.08,
        palette
      };
    }, dataUri);

    const bg1 = stats.topBg;
    const bg2 = stats.botBg;
    const bgLum = (luminance(bg1.r, bg1.g, bg1.b) + luminance(bg2.r, bg2.g, bg2.b)) / 2;
    const isDark = bgLum < 0.56;

    // Elegir acento primario y secundario más vibrantes y distintos al fondo
    const scoredAccents = (stats.palette || []).map((c) => {
      const hsv = rgbToHsv(c.r, c.g, c.b);
      const distBg = Math.min(colorDist(c, bg1), colorDist(c, bg2));
      const score = (hsv.s * 2.2) * (0.4 + hsv.v * 0.6) * Math.min(1.5, distBg / 95) * Math.log2(c.n + 2);
      return { ...c, hsv, score };
    }).sort((a, b) => b.score - a.score);

    const pick1 = scoredAccents.find((c) => c.hsv.s > 0.28 && c.hsv.v > 0.25) || { r: 236, g: 72, b: 153 };
    const pick2 = scoredAccents.find((c) => c.hsv.s > 0.24 && c.hsv.v > 0.22 && colorDist(c, pick1) > 75) || {
      r: isDark ? Math.min(255, pick1.r + 50) : Math.max(0, pick1.r - 45),
      g: isDark ? Math.min(255, pick1.g + 35) : Math.max(0, pick1.g - 35),
      b: isDark ? Math.min(255, pick1.b + 75) : Math.max(0, pick1.b + 40)
    };

    const bgHex = rgbToHex(bg1.r, bg1.g, bg1.b);
    const bg2Hex = colorDist(bg1, bg2) > 22
      ? rgbToHex(bg2.r, bg2.g, bg2.b)
      : rgbToHex(
          isDark ? bg1.r + 22 : Math.max(0, bg1.r - 18),
          isDark ? bg1.g + 16 : Math.max(0, bg1.g - 14),
          isDark ? bg1.b + 38 : Math.max(0, bg1.b - 10)
        );
    const accentHex = rgbToHex(pick1.r, pick1.g, pick1.b);
    const accent2Hex = rgbToHex(pick2.r, pick2.g, pick2.b);

    // Determinar el arquetipo visual que mejor replica la energía del flyer subido
    let layoutStyle = '3d_glow_stage';
    let fontStyle = 'unbounded';
    let glassCard = true;
    if (!isDark) {
      layoutStyle = stats.edgeDensity > 0.095 ? 'bold_promo' : 'editorial_light';
      fontStyle = stats.edgeDensity > 0.095 ? 'montserrat' : 'playfair';
      glassCard = stats.edgeDensity <= 0.095;
    } else if (stats.edgeDensity > 0.11) {
      layoutStyle = 'bold_promo';
      fontStyle = 'unbounded';
      glassCard = false;
    } else if (rgbToHsv(pick1.r, pick1.g, pick1.b).s > 0.65) {
      layoutStyle = 'glass_panel';
      fontStyle = 'montserrat';
      glassCard = true;
    }

    const inkHex = isDark ? '#ffffff' : '#0f172a';
    const mutedHex = isDark ? 'rgba(241,245,249,0.88)' : '#334155';
    const borderHex = isDark ? `${accentHex}73` : `${accentHex}55`;

    const styleDesc = {
      glass_panel: 'Panel cristal glassmorphism con iluminación 3D y paleta exacta de tu referencia.',
      '3d_glow_stage': 'Composición 3D luminosa de alto contraste con tu paleta cromática real.',
      editorial_light: 'Diseño editorial luminoso de alto impacto adaptado a tu paleta clara.',
      bold_promo: 'Composición promocional energética de alto impacto con tipografía monumental.'
    }[layoutStyle];

    return {
      dark: isDark,
      layoutStyle,
      fontStyle,
      glassCard,
      colors: {
        bg: bgHex,
        bg2: bg2Hex,
        accent: accentHex,
        accent2: accent2Hex,
        ink: inkHex,
        muted: mutedHex,
        border: borderHex
      },
      tagline: styleDesc
    };
  } catch {
    return defaultVisualDna();
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

/**
 * Genera un blueprint HTML+CSS+SVG 1-a-1 fiel a la imagen subida usando IA Visión (Gemini o OpenAI)
 * cuando hay clave configurada. Usa placeholders seguros ({{BRAND_MARK}}, {{HEADLINE}}, {{ACCENT}},
 * {{PRICE}}, {{DETAIL}}, {{POINTS}}, {{CTA}}, {{WEBSITE}}, {{WHATSAPP}}) sin usar jamás la foto como fondo.
 */
async function synthesizeCustomTemplateBlueprint(imagePath) {
  if (!imagePath || !fs.existsSync(imagePath)) return null;
  const geminiKey = String(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  const openaiKey = String(process.env.OPENAI_API_KEY || '').trim();
  if (!geminiKey && !openaiKey) return null;

  const ext = path.extname(imagePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const b64 = fs.readFileSync(imagePath).toString('base64');

  const prompt = `Eres un diseñador front-end experto en recrear flyers publicitarios 1-a-1 en HTML + CSS + SVG puro.
Analiza la imagen adjunta y devuelve SOLO un JSON válido (sin markdown) con esta estructura:
{
  "styles": "CSS completo para .canvas y sus elementos internos reproduciendo exactamente colores, degradados, formas geométricas/tarjetas/bordes, tipografía, sombras, pill CTA y composición de la imagen",
  "body": "HTML+SVG limpio que replica 1-a-1 la estructura visual de la imagen usando EXACTAMENTE estos marcadores de posición: {{BRAND_MARK}}, {{TAG}}, {{HEADLINE}}, {{ACCENT}}, {{PRICE}}, {{DETAIL}}, {{POINTS}}, {{CTA}}, {{WEBSITE}}, {{WHATSAPP}}"
}
Reglas estrictas:
1. PROHIBIDO usar <img> de la foto original o background-image url() externos. Todo gráfico/forma/tarjeta/brillo debe ser CSS o SVG puro.
2. PROHIBIDO incluir <script>, onerror, onclick o JavaScript.
3. Los gráficos decorativos deben quedar DETRÁS del texto (z-index: 1 o 2) y el contenido de texto en z-index: 6.
4. Incluye {{HEADLINE}}, {{ACCENT}}, {{DETAIL}}, {{POINTS}} y {{BRAND_MARK}} siempre visibles y legibles sin texto cortado.
5. Debe adaptarse automáticamente tanto a 1080x1920 como a 1080x1080 usando flexbox/grid con padding cómodo.`;

  try {
    let parsed = null;
    if (geminiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(22000),
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mime, data: b64 } }
            ]
          }],
          generationConfig: { temperature: 0.35, responseMimeType: 'application/json' }
        })
      });
      if (resp.ok) {
        const json = await resp.json();
        const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        parsed = JSON.parse(raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim());
      }
    } else if (openaiKey) {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
        signal: AbortSignal.timeout(22000),
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.35,
          response_format: { type: 'json_object' },
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: `data:${mime};base64,${b64}` } }
            ]
          }]
        })
      });
      if (resp.ok) {
        const json = await resp.json();
        parsed = JSON.parse(json?.choices?.[0]?.message?.content || '{}');
      }
    }

    if (parsed && typeof parsed.styles === 'string' && typeof parsed.body === 'string') {
      const cleanStyles = parsed.styles.replace(/<\/?script[^>]*>/gi, '').replace(/url\s*\(\s*['"]?https?:/gi, 'none(/*');
      const cleanBody = parsed.body
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/\son[a-z]+\s*=\s*['"][^'"]*['"]/gi, '');
      if (cleanBody.includes('{{HEADLINE}}') && cleanBody.length > 80 && cleanStyles.length > 60) {
        return { styles: cleanStyles, body: cleanBody, engine: geminiKey ? 'vision_1to1' : 'vision_1to1' };
      }
    }
  } catch {}
  return null;
}

/**
 * Renderiza una miniatura convertida HD (1080x1080 cuadrado) de la plantilla del cliente
 * usando exactamente el mismo motor HTML Pro que las 41 plantillas integradas.
 */
async function renderConvertedCustomThumbnail(tpl, outThumbPath) {
  if (!tpl || !outThumbPath) return false;
  const { buildHtmlFlyer } = require('./htmlTemplates');

  const demoBrand = {
    name: tpl.name || 'Tu Marca',
    website: 'tuempresa.cl',
    whatsapp: '+56 9 1234 5678'
  };
  const demoProduct = {
    name: 'Producto Destacado',
    price: '$19.990',
    description: 'Diseño convertido al motor profesional con tu paleta, logo y textos completos.',
    features: ['Calidad HD para Story y Feed', 'Auto-ajuste sin textos cortados', 'Adaptado a tu marca'],
    ctaUrl: 'tuempresa.cl'
  };
  const demoTopic = {
    tag: tpl.badge || 'MI PLANTILLA PRO',
    headline: 'Tu Producto Estrella',
    accent: 'Estilo propio en HD',
    detailDescription: demoProduct.description,
    productName: demoProduct.name,
    productPrice: demoProduct.price,
    ctaLabel: 'SOLICITAR AHORA',
    ctaUrl: 'tuempresa.cl',
    cards: demoProduct.features.map((f, i) => ({ title: `Beneficio ${i + 1}`, desc: f }))
  };

  const html = buildHtmlFlyer({
    brand: demoBrand,
    topic: demoTopic,
    productOfTheDay: demoProduct,
    template: tpl,
    format: 'feed',
    slideIndex: 0
  });

  let browser = null;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: detectChromiumExecutable(),
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    const page = await browser.newPage({ viewport: { width: 1080, height: 1080 } });
    await page.setContent(html, { waitUntil: 'networkidle', timeout: 15000 }).catch(async () => {
      await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 15000 });
    });
    await page.waitForFunction(() => window.__TRIMIX_FIT_READY__ === true, { timeout: 3000 }).catch(() => {});
    await page.screenshot({ path: outThumbPath, type: 'jpeg', quality: 84 });
    return fs.existsSync(outThumbPath);
  } catch {
    return false;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

module.exports = {
  analyzeCustomTemplateImage,
  synthesizeCustomTemplateBlueprint,
  renderConvertedCustomThumbnail,
  hexToRgb
};
