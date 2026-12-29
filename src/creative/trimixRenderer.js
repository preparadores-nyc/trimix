'use strict';

/**
 * Renderizador Trimix AI v3.0 (Google Nano Banana + FFmpeg Reels):
 * - Genera 3 Historias (1080x1920) + 1 Flyer Feed (1080x1350) usando Google Nano Banana.
 * - Si el usuario seleccionó un template subido en "Mis Templates", Nano Banana quita lo
 *   publicitado en esa imagen de referencia y regenera el flyer en ese mismo estilo con
 *   el tema elegido o producto del día de la marca.
 * - Si no seleccionó ninguno ("ai-auto"), Nano Banana imagina y diseña un flyer
 *   publicitario profesional desde cero.
 * - Crea el Video Reel MP4 (1080x1920) animando con FFmpeg las 3 Historias generadas por IA.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { chromium } = require('playwright-core');
const { DATA_DIR } = require('../vault/cryptoVault');
const { resolveTemplateForSlot, resolveTemplateForDay, getTemplateById } = require('./templateCatalog');
const { buildDailyBatchForBrand, buildBrandGroundedTopics, cleanBrandDomain, cleanBrandWhatsapp, getLocalDateKey } = require('../analyzer/contentStrategy');
const { buildHtmlFlyer } = require('./htmlTemplates');
const { renderProReelMp4 } = require('./reelStudioEngine');
const { buildReelStoryboard, resolveReelStyleForDay } = require('./reelDirector');
const { resolveColorPaletteForSlot } = require('./colorPaletteEngine');

const DOCS_ASSETS_DIR = path.join(__dirname, '..', '..', 'docs', 'assets');
const LOGOS_DISK_DIR = path.join(DATA_DIR, 'logos');
const PRODUCT_IMAGES_DISK_DIR = path.join(DATA_DIR, 'product-images');
const CUSTOM_REELS_DISK_DIR = path.join(DATA_DIR, 'custom-reels');

const PALETTES = {
  trimixPink: { name: 'Rosado Energético 3D', a: '#ec4899', b: '#8b5cf6', dot: '#f472b6', soft: '#fdf2f8', text: '#db2777', badgeBg: '#fce7f3', badgeText: '#be185d' },
  nycCoral: { name: 'Coral Moderno', a: '#f97316', b: '#e11d48', dot: '#fb7185', soft: '#fff1f2', text: '#e11d48', badgeBg: '#ffedd5', badgeText: '#c2410c' },
  nycRoyal: { name: 'Royal Tech', a: '#2563eb', b: '#e11d48', dot: '#60a5fa', soft: '#eff6ff', text: '#1d4ed8', badgeBg: '#dbeafe', badgeText: '#1d4ed8' },
  nycBlue: { name: 'Azul Corporativo', a: '#0284c7', b: '#2563eb', dot: '#38bdf8', soft: '#f0f9ff', text: '#0369a1', badgeBg: '#e0f2fe', badgeText: '#0369a1' },
  nycIndigo: { name: 'Índigo SaaS', a: '#4f46e5', b: '#ec4899', dot: '#a78bfa', soft: '#eef2ff', text: '#4f46e5', badgeBg: '#e0e7ff', badgeText: '#4338ca' },
  nycTeal: { name: 'Verde Esmeralda', a: '#059669', b: '#0284c7', dot: '#34d399', soft: '#ecfdf5', text: '#047857', badgeBg: '#d1fae5', badgeText: '#047857' }
};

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

function detectFfmpegPath() {
  const candidates = [
    process.env.FFMPEG_PATH,
    '/usr/bin/ffmpeg',
    'C:\\ffmpeg\\bin\\ffmpeg.exe'
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  try {
    const ffStatic = require('ffmpeg-static');
    if (ffStatic && fs.existsSync(ffStatic)) return ffStatic;
  } catch {}
  return 'ffmpeg';
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const logoCache = new Map();
async function resolveLogoDataUri(logoUrlOrData) {
  const src = String(logoUrlOrData || '').trim();
  if (!src) return '';
  if (src.startsWith('data:image/')) return src;
  if (logoCache.has(src)) return logoCache.get(src);

  let localPath = '';
  const decodeSafe = (s) => {
    try { return decodeURIComponent(s); } catch { return s; }
  };
  if (src.startsWith('/api/logos/')) {
    const fileName = path.basename(decodeSafe(src.split('?')[0]));
    const cand = path.join(LOGOS_DISK_DIR, fileName);
    if (fs.existsSync(cand)) localPath = cand;
  } else if (src.startsWith('/api/product-images/')) {
    const fileName = path.basename(decodeSafe(src.split('?')[0]));
    const cand = path.join(PRODUCT_IMAGES_DISK_DIR, fileName);
    if (fs.existsSync(cand)) localPath = cand;
  } else if (src.startsWith('/assets/')) {
    const fileName = path.basename(decodeSafe(src.split('?')[0]));
    const cand = path.join(DOCS_ASSETS_DIR, fileName);
    if (fs.existsSync(cand)) localPath = cand;
  } else if (fs.existsSync(src)) {
    localPath = src;
  }

  if (localPath) {
    const extRaw = path.extname(localPath).toLowerCase();
    const mime = extRaw === '.png' ? 'image/png' : extRaw === '.webp' ? 'image/webp' : extRaw === '.svg' ? 'image/svg+xml' : 'image/jpeg';
    const dataUri = `data:${mime};base64,${fs.readFileSync(localPath).toString('base64')}`;
    logoCache.set(src, dataUri);
    return dataUri;
  }
  if (/^https?:\/\//i.test(src)) {
    try {
      const r = await fetch(src, { signal: AbortSignal.timeout(8000) });
      if (r.ok) {
        const ct = r.headers.get('content-type') || 'image/png';
        const buf = Buffer.from(await r.arrayBuffer());
        const dataUri = `data:${ct};base64,${buf.toString('base64')}`;
        if (logoCache.size > 24) logoCache.clear();
        logoCache.set(src, dataUri);
        return dataUri;
      }
    } catch {}
  }
  return '';
}

function buildCaption(brand, topic, productOfTheDay = null, angles = []) {
  const customPostDesc = String(productOfTheDay?.postDescription || brand?.productPostDescription || '').trim();
  if (customPostDesc) return customPostDesc;
  const domain = cleanBrandDomain(topic.ctaUrl || productOfTheDay?.ctaUrl || brand.website || brand.deepProfile?.discoveredWebsite || '');
  const wa = cleanBrandWhatsapp(brand.whatsapp || '');
  const prodName = String(productOfTheDay?.name || topic.productName || `${topic.headline || ''} ${topic.accent || ''}`).trim();
  const prodSlugTag = `#${String(prodName).replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ]/g, '').slice(0, 24)}`;
  const brandTag = `#${String(brand.name || 'Marca').replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ]/g, '').slice(0, 22)}`;

  const realTags = Array.isArray(brand.deepProfile?.hashtags) && brand.deepProfile.hashtags.length
    ? [...new Set([prodSlugTag, ...brand.deepProfile.hashtags.slice(0, 6)])].slice(0, 7).join(' ')
    : `${prodSlugTag} ${brandTag} #ServiciosOnline #CalidadGarantizada`;

  const features = Array.isArray(productOfTheDay?.features) && productOfTheDay.features.length
    ? productOfTheDay.features.slice(0, 4)
    : (Array.isArray(topic.cards) ? topic.cards.map((c) => `${c.title}: ${c.desc}`) : []);

  const steps = Array.isArray(productOfTheDay?.howToOrder) && productOfTheDay.howToOrder.length
    ? productOfTheDay.howToOrder.slice(0, 3)
    : [];

  const price = String(productOfTheDay?.price || topic.productPrice || '').trim();
  const introDesc = String(productOfTheDay?.description || topic.detailDescription || topic.productDescription || brand.deepProfile?.summary || '').trim();
  const includeHowTo = !angles.length || angles.includes('como_solicitar') || steps.length > 0;

  // Sin frases robóticas como "¡HOY DESTACAMOS:": habla directo del producto y su valor
  const openingTitle = price
    ? `✨ ${prodName} — ${price} 🚀`
    : `✨ ${prodName} | ${brand.name} 🚀`;

  return [
    openingTitle,
    '',
    introDesc ? `${introDesc}` : '',
    price && !introDesc.includes(price) ? `🏷️ Valor: ${price}` : '',
    '',
    features.length ? '📦 ¿Qué incluye?' : '',
    ...features.map((f, idx) => `${['⚡', '💎', '✅', '🎯'][idx % 4]} ${f}`),
    '',
    (includeHowTo && steps.length) ? '📲 ¿Cómo solicitarlo?' : '',
    ...(includeHowTo ? steps.map((s, idx) => `${['1️⃣', '2️⃣', '3️⃣'][idx] || '👉'} ${s}`) : []),
    '',
    '👇 Solicítalo directamente aquí:',
    domain ? `🌐 https://${domain}` : '',
    wa ? `💬 WhatsApp: ${wa}` : '',
    '',
    realTags
  ].filter((line, i, arr) => !(line === '' && arr[i - 1] === '')).join('\n').trim();
}

function runFfmpegAsync(ffmpegBin, args) {
  return new Promise((resolve, reject) => {
    execFile(ffmpegBin, args, { windowsHide: true, timeout: 90000 }, (err, _stdout, stderr) => {
      if (err) reject(new Error(`ffmpeg error: ${stderr || err.message}`));
      else resolve();
    });
  });
}

function clampWords(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function buildDailyStoryAngles(featured, brand) {
  const prodName = featured.productName || `${featured.headline || ''} ${featured.accent || ''}`.trim();
  const shortProd = clampWords(prodName, 40);
  const price = featured.productPrice || '';
  const desc = featured.productDescription || (featured.cards?.[0]?.desc || '');
  const baseCards = Array.isArray(featured.cards) && featured.cards.length ? featured.cards : [
    { icon: '✨', title: shortProd, desc: desc || `Servicio destacado de ${brand.name}`, tag: 'HOY', time: price || '24/7' },
    { icon: '🛡️', title: 'Calidad garantizada', desc: `Respaldo directo de ${brand.name}`, tag: 'PRO', time: '100%' },
    { icon: '📲', title: 'Atención rápida', desc: `Disponible en ${featured.ctaUrl || brand.website || 'nuestra web'}`, tag: 'ONLINE', time: 'AHORA' }
  ];

  const story1 = {
    ...featured,
    slug: `${featured.slug || 'prod'}-intro`,
    tag: `TEMA DEL DÍA · ${featured.tag || 'DESTACADO'}`,
    cards: baseCards
  };

  const story2 = {
    ...featured,
    slug: `${featured.slug || 'prod'}-beneficios`,
    tag: `QUÉ INCLUYE · ${clampWords(prodName, 26).toUpperCase()}`,
    headline: '¿Por qué elegir',
    accent: `${shortProd}?`,
    detailDescription: desc || `Descubre todo lo que incluye ${prodName} en ${brand.name}.`,
    panelTitle: `BENEFICIOS · ${clampWords(prodName, 24).toUpperCase()}`,
    cards: [
      { icon: '🎯', title: baseCards[0]?.title || shortProd, desc: baseCards[0]?.desc || desc, tag: 'INCLUIDO', time: '100%' },
      { icon: '⚡', title: baseCards[1]?.title || 'Proceso ágil', desc: baseCards[1]?.desc || `Rápido y claro con ${brand.name}`, tag: 'EXPRESS', time: 'HOY' },
      { icon: '💎', title: 'Respaldo oficial', desc: `Atención directa de ${brand.name}`, tag: 'VERIFICADO', time: '5 ★' }
    ]
  };

  const story3 = {
    ...featured,
    slug: `${featured.slug || 'prod'}-cta`,
    tag: `PÍDELO HOY · ${clampWords(brand.name, 20).toUpperCase()}`,
    headline: price ? shortProd : 'Solicita hoy',
    accent: price ? `por ${price}` : shortProd,
    detailDescription: `Disponible hoy en ${featured.ctaUrl || brand.website || brand.name}${brand.whatsapp ? ` · WhatsApp ${brand.whatsapp}` : ''}.`,
    panelTitle: `SOLICITA HOY · ${clampWords(prodName, 22).toUpperCase()}`,
    ctaLabel: featured.ctaLabel || 'SOLICITAR AHORA',
    cards: [
      { icon: '🔥', title: shortProd, desc: price ? `Precio transparente: ${price}` : 'Cotización y entrega rápida', tag: 'DISPONIBLE', time: price || 'HOY' },
      { icon: '💬', title: 'Contacto directo', desc: brand.whatsapp || `Directo en ${featured.ctaUrl || brand.website || 'web'}`, tag: 'DIRECTO', time: '24/7' },
      { icon: '🚀', title: 'Entrega ágil', desc: `Con el respaldo de ${brand.name}`, tag: 'RÁPIDO', time: 'ONLINE' }
    ]
  };

  return [story1, story2, story3];
}

function selectBatchTopics(brand, dayOffset = 0, productIndex = null, customTopic = '', overrideStoriesProductCount = null) {
  const { resolveBrandTopicMode } = require('../analyzer/contentStrategy');
  const topicMode = resolveBrandTopicMode(brand);
  const explicitOverride = String(customTopic || '').trim();

  // Prioridad 0: Override puntual enviado explícitamente en la solicitud (no sobreponer con modo automático)
  if (explicitOverride) {
    const daily = buildDailyBatchForBrand(brand, Number(dayOffset || 0), explicitOverride, null, overrideStoriesProductCount);
    if (daily && daily.storyTopics?.length) {
      return {
        storyTopics: daily.storyTopics,
        feedTopic: daily.feedTopic,
        dailyStoriesProductCount: daily.dailyStoriesProductCount || 1,
        storyProducts: daily.storyProducts || [],
        featuredProduct: {
          index: 0,
          total: daily.totalProducts,
          id: daily.product.id,
          name: daily.product.name,
          price: daily.product.price || '',
          url: daily.product.ctaUrl || brand.website || '',
          nextProductName: daily.nextProduct?.name || '',
          isCustomTopic: true
        },
        productOfTheDay: daily.product,
        angles: daily.angles,
        customTopic: explicitOverride
      };
    }
  }

  // Prioridad 1: Modo personalizado guardado en la página (todos los días o cada día específico) O catálogo real en modo automático
  const explicitIdx = (topicMode === 'auto' && productIndex !== null && productIndex !== undefined && Number.isFinite(Number(productIndex)))
    ? Number(productIndex)
    : null;
  if (topicMode === 'custom' || (Array.isArray(brand.products) && brand.products.length)) {
    const daily = buildDailyBatchForBrand(brand, Number(dayOffset || 0), '', explicitIdx, overrideStoriesProductCount);
    if (daily && daily.storyTopics?.length) {
      const featuredProduct = {
        index: daily.productIndex,
        total: daily.totalProducts,
        id: daily.product.id,
        name: daily.product.name,
        price: daily.product.price || '',
        url: daily.product.ctaUrl || brand.website || '',
        nextProductName: daily.nextProduct?.name || '',
        isCustomTopic: Boolean(daily.isCustomTopic)
      };
      return {
        storyTopics: daily.storyTopics,
        feedTopic: daily.feedTopic,
        dailyStoriesProductCount: daily.dailyStoriesProductCount || 1,
        storyProducts: daily.storyProducts || [],
        featuredProduct,
        productOfTheDay: daily.product,
        angles: daily.angles,
        customTopic: daily.isCustomTopic ? daily.product.name : ''
      };
    }
  }

  // Fallback si la marca aún no tiene catálogo analizado: nunca filtrar temas demo ("tumarca.cl" / "Resultados reales")
  const rawTopics = Array.isArray(brand.topics) && brand.topics.length ? brand.topics : [];
  const DEMO_SLUGS = new Set(['servicio-estrella', 'confianza-cliente', 'oferta-hoy']);
  const isStaleDemoTopics = rawTopics.length > 0 && rawTopics.every((t) => DEMO_SLUGS.has(t?.slug) || /tumarca\.cl/i.test(String(t?.ctaUrl || '')));
  const hasRealBrandInfo = Boolean(
    (brand?.name && !['Tu Marca Aquí', 'Mi Marca'].includes(String(brand.name).trim())) ||
    cleanBrandDomain(brand?.website) ||
    cleanBrandWhatsapp(brand?.whatsapp) ||
    (Array.isArray(brand?.businessDocs) && brand.businessDocs.length) ||
    brand?.deepProfile?.summary
  );
  const topics = (!rawTopics.length || (isStaleDemoTopics && hasRealBrandInfo))
    ? buildBrandGroundedTopics(brand)
    : rawTopics;

  const daySeed = Math.floor(Date.now() / 86400000) + Number(dayOffset || 0);
  const featuredIdx = (productIndex !== null && productIndex !== undefined && Number.isFinite(Number(productIndex)))
    ? Math.abs(Math.floor(Number(productIndex))) % topics.length
    : Math.abs(daySeed) % topics.length;
  const nextIdx = (featuredIdx + 1) % topics.length;
  const featured = topics[featuredIdx];
  const nextTopic = topics[nextIdx];

  const storyTopics = isStaleDemoTopics && hasRealBrandInfo ? topics.slice(0, 3) : buildDailyStoryAngles(featured, brand);
  const feedTopic = featured;
  const featuredProduct = {
    index: featuredIdx,
    total: topics.length,
    name: featured.productName || `${featured.headline || ''} ${featured.accent || ''}`.trim(),
    price: featured.productPrice || '',
    url: cleanBrandDomain(featured.productUrl || featured.ctaUrl || brand.website || ''),
    nextProductName: nextTopic.productName || `${nextTopic.headline || ''} ${nextTopic.accent || ''}`.trim(),
    isCustomTopic: false
  };

  return { storyTopics, feedTopic, featuredProduct, productOfTheDay: null, angles: brand.contentAngles || [], customTopic: '' };
}

function mergeBrandStyleOverride(baseBrand, overrideObj) {
  if (!overrideObj || typeof overrideObj !== 'object') return baseBrand;
  const baseFsc = (baseBrand?.flyerStyleConfig && typeof baseBrand.flyerStyleConfig === 'object')
    ? baseBrand.flyerStyleConfig
    : {};
  const mergedFsc = {
    ...baseFsc,
    ...(overrideObj.logoVariant ? { logoVariant: overrideObj.logoVariant } : {}),
    ...(overrideObj.logoScale !== undefined ? { logoScale: overrideObj.logoScale } : {}),
    ...(overrideObj.fontScale !== undefined ? { fontScale: overrideObj.fontScale } : {}),
    textSizes: {
      ...(baseFsc.textSizes || {}),
      ...(overrideObj.textSizes || {})
    },
    colorVariation: {
      ...(baseFsc.colorVariation || {}),
      ...(overrideObj.colorVariation || {})
    },
    productImageConfig: {
      ...(baseFsc.productImageConfig || {}),
      ...(overrideObj.productImageConfig || {})
    }
  };
  return {
    ...baseBrand,
    flyerStyleConfig: mergedFsc
  };
}

/**
 * Vista previa HTML real del template seleccionado con los datos reales de la marca activa.
 */
function buildTemplateInfoPreviewHtml(brand, tpl, format = 'story', resolvedLogoDataUri = '', resolvedProductImageDataUri = '', previewOpts = {}) {
  const safeBrand = brand || { name: 'Tu Marca', website: '', whatsapp: '' };
  const rawSlideIdx = Number(previewOpts?.slideIndex || 0);
  const slideIndex = Number.isFinite(rawSlideIdx) && rawSlideIdx >= 0 ? Math.floor(rawSlideIdx) : 0;
  const rawDayOffset = Number(previewOpts?.dayOffset || 0);
  const dayOffset = Number.isFinite(rawDayOffset) && rawDayOffset >= 0 ? Math.min(31, Math.floor(rawDayOffset)) : 0;
  let batch = null;
  try {
    batch = selectBatchTopics(safeBrand, dayOffset);
  } catch {}
  const baseTopic = (format === 'feed'
    ? batch?.feedTopic
    : (batch?.storyTopics?.[slideIndex] || batch?.storyTopics?.[0])) || batch?.feedTopic || {
    tag: `DESTACADO · ${safeBrand.name || 'TU MARCA'}`,
    headline: safeBrand.customTopic || safeBrand.name || 'Impulsa tu marca',
    accent: 'Disponible hoy',
    detailDescription: safeBrand.deepProfile?.summary || 'Diseño profesional adaptado a tu página.',
    ctaLabel: 'SOLICITAR AHORA',
    cards: [
      { title: 'Atención directa', desc: `Respaldo oficial de ${safeBrand.name || 'tu marca'}` },
      { title: 'Proceso claro', desc: 'Solicitud simple y rápida' },
      { title: 'Disponible hoy', desc: cleanBrandDomain(safeBrand.website) || cleanBrandWhatsapp(safeBrand.whatsapp) || 'Consulta directa' }
    ]
  };
  const sampleTopic = (previewOpts?.topicOverride && typeof previewOpts.topicOverride === 'object')
    ? applyTopicTextOverride(baseTopic, previewOpts.topicOverride)
    : baseTopic;
  let refDataUri = '';
  if (tpl?.isCustom && tpl.referenceImagePath && fs.existsSync(tpl.referenceImagePath)) {
    const ext = path.extname(tpl.referenceImagePath).toLowerCase() === '.png' ? 'png' : 'jpeg';
    refDataUri = `data:image/${ext};base64,${fs.readFileSync(tpl.referenceImagePath).toString('base64')}`;
  }
  const enrichedTpl = refDataUri ? { ...tpl, referenceImageDataUri: refDataUri } : tpl;
  const effectiveLogo = resolvedLogoDataUri || (safeBrand.logoCustom ? safeBrand.logoUrl : (safeBrand.logoUrl && safeBrand.logoUrl !== '/assets/trimix-symbol.png' ? safeBrand.logoUrl : ''));
  const seedSalt = Number(previewOpts?.seedSalt || 0);
  const previewColorVar = resolveColorPaletteForSlot({
    brand: safeBrand,
    dayOffset,
    slotIndex: format === 'feed' ? 0 : slideIndex,
    slotKind: format === 'feed' ? 'feed' : 'story',
    seedSalt: Number.isFinite(seedSalt) ? seedSalt : 0
  });
  return buildHtmlFlyer({
    brand: safeBrand,
    topic: sampleTopic,
    productOfTheDay: batch?.productOfTheDay || (Array.isArray(safeBrand.products) ? safeBrand.products[0] : null),
    template: enrichedTpl,
    format,
    slideIndex: format === 'feed' ? 0 : slideIndex,
    logoDataUri: effectiveLogo,
    customTopic: batch?.customTopic || safeBrand.customTopic || '',
    productImageDataUri: resolvedProductImageDataUri || '',
    productImageConfig: previewOpts?.productImageConfig || sampleTopic?.productImageConfig || null,
    colorPaletteVariation: previewColorVar
  });
}

async function waitForFlyerReady(page, timeoutMs = 4500) {
  await page.evaluate(async (ms) => {
    const waitReady = new Promise((resolve) => {
      if (window.__TRIMIX_3D_READY__ && window.__TRIMIX_FIT_READY__) return resolve();
      const t0 = Date.now();
      const iv = setInterval(() => {
        if ((window.__TRIMIX_3D_READY__ && window.__TRIMIX_FIT_READY__) || Date.now() - t0 > ms) {
          clearInterval(iv);
          resolve();
        }
      }, 25);
    });
    const waitImages = Promise.all(
      Array.from(document.images || []).map((img) => {
        if (img.complete && img.naturalWidth > 0) {
          return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
        }
        return new Promise((res) => {
          img.addEventListener('load', () => res(), { once: true });
          img.addEventListener('error', () => res(), { once: true });
          setTimeout(res, Math.min(2500, ms));
        });
      })
    ).catch(() => {});
    const waitFonts = document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve();
    await Promise.race([
      Promise.all([waitReady, waitImages, waitFonts]),
      new Promise((r) => setTimeout(r, ms))
    ]);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, timeoutMs);
}

async function renderHtmlToJpegWithPage(page, { html, outPath, width, height }) {
  await page.setViewportSize({ width, height });
  await page.setContent(html, { waitUntil: 'networkidle', timeout: 25000 }).catch(async () => {
    await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 25000 });
  });
  await waitForFlyerReady(page, 3000);
  await page.screenshot({ path: outPath, type: 'jpeg', quality: 93 });
  return outPath;
}

/**
 * Genera el Video Reel MP4 Pro (1080x1920 30fps H.264 High + AAC 192k + banda sonora procedural + SFX).
 * Si recibe `page` (Chromium headless), usa el motor cinético 30fps (Ken Burns, resortes, subtítulos palabra
 * por palabra en zona segura Reels y cierre CTA animado); si no, usa el fallback FFmpeg con música procedural.
 */
async function buildReelFromAiStories({
  storyPaths,
  mp4Path,
  page = null,
  brand = {},
  featuredProduct = null,
  productOfTheDay = null,
  feedTopic = null,
  storyTopics = [],
  logoDataUri = '',
  productImageDataUri = '',
  colorPaletteVariation = null,
  reelConfig = null,
  customReelCopy = null,
  onProgress = () => {}
}) {
  if (!Array.isArray(storyPaths) || storyPaths.length < 1) return null;
  const ffmpegBin = detectFfmpegPath();
  return renderProReelMp4({
    page,
    storyPaths,
    mp4Path,
    ffmpegBin,
    brand,
    featuredProduct,
    productOfTheDay,
    feedTopic,
    storyTopics,
    logoDataUri,
    productImageDataUri,
    colorPaletteVariation,
    reelConfig,
    customReelCopy,
    onProgress
  });
}

function applyTopicTextOverride(baseTopic, ov) {
  if (!ov || typeof ov !== 'object') return baseTopic;
  const next = { ...baseTopic };
  if (typeof ov.tag === 'string' && ov.tag.trim()) next.tag = ov.tag.trim();
  if (typeof ov.headline === 'string' && ov.headline.trim()) next.headline = ov.headline.trim();
  if (typeof ov.accent === 'string') next.accent = ov.accent.trim();
  if (typeof ov.detailDescription === 'string') next.detailDescription = ov.detailDescription.trim();
  if (typeof ov.ctaLabel === 'string' && ov.ctaLabel.trim()) next.ctaLabel = ov.ctaLabel.trim();
  if (Array.isArray(ov.cards) && ov.cards.length) {
    const baseCards = Array.isArray(baseTopic.cards) ? baseTopic.cards : [];
    next.cards = ov.cards.map((c, idx) => {
      const prev = baseCards[idx] || { icon: '✨', tag: 'HOY', time: '24/7' };
      return {
        ...prev,
        title: typeof c?.title === 'string' ? c.title.trim() : (prev.title || ''),
        desc: typeof c?.desc === 'string' ? c.desc.trim() : (prev.desc || '')
      };
    });
  }
  return next;
}

function serializeTopicForCopyEditor(topic, label, index = null) {
  return {
    ...(index !== null ? { index } : {}),
    label,
    productName: String(topic?.productName || '').trim(),
    productPrice: String(topic?.productPrice || '').trim(),
    tag: String(topic?.tag || '').trim(),
    headline: String(topic?.headline || '').trim(),
    accent: String(topic?.accent || '').trim(),
    detailDescription: String(topic?.detailDescription || topic?.productDescription || '').trim(),
    ctaLabel: String(topic?.ctaLabel || 'SOLICITAR AHORA').trim(),
    cards: (Array.isArray(topic?.cards) ? topic.cards : []).slice(0, 3).map((c) => ({
      title: String(c?.title || '').trim(),
      desc: String(c?.desc || '').trim()
    }))
  };
}

async function buildBatchCopyDraft({
  brand,
  dayOffset = 0,
  productIndex = null,
  customTopic = '',
  dailyStoriesProductCount = null
}) {
  const { storyTopics, feedTopic, featuredProduct, productOfTheDay, angles, dailyStoriesProductCount: activeStoryCount } =
    selectBatchTopics(brand, dayOffset, productIndex, customTopic, dailyStoriesProductCount);
  const resolvedReel = resolveReelStyleForDay(brand, dayOffset);
  const storyboard = await buildReelStoryboard({
    brand,
    productOfTheDay,
    featuredProduct,
    feedTopic,
    storyTopics: storyTopics.slice(0, 3),
    reelConfig: resolvedReel.effectiveReelConfig,
    allowAi: false
  });
  const caption = buildCaption(brand, feedTopic, productOfTheDay, angles);
  const totalStories = storyTopics.length;
  return {
    featuredProduct,
    dailyStoriesProductCount: activeStoryCount || 1,
    storiesCount: totalStories,
    stories: storyTopics.map((t, i) => serializeTopicForCopyEditor(t, `Historia ${i + 1}/${totalStories}`, i + 1)),
    feed: serializeTopicForCopyEditor(feedTopic, 'Post Cuadrado 1:1'),
    reel: {
      style: storyboard.style || 'flyer_sync',
      scenes: (storyboard.scenes || []).map((sc, i) => ({
        index: i + 1,
        kicker: String(sc?.kicker || '').trim(),
        headline: String(sc?.headline || '').trim(),
        body: String(sc?.body || '').trim(),
        badge: String(sc?.badge || '').trim(),
        captionText: String(sc?.captionText || '').trim()
      })),
      ctaLabel: String(storyboard.endCard?.ctaLabel || feedTopic?.ctaLabel || 'SOLICITAR AHORA').trim(),
      note: String(storyboard.endCard?.note || '').trim()
    },
    caption
  };
}

/**
 * Genera un lote completo Trimix 100% Gratis con Plantillas HTML+CSS+SVG + Playwright + FFmpeg:
 *   - 3 Historias (1080x1920 JPEG)
 *   - 1 Flyer Feed (1080x1350 JPEG)
 *   - 1 Video Reel MP4 vertical (1080x1920 H.264 + AAC) animado con las 3 Historias
 */
async function generateTrimixBatch({
  brand,
  outDir,
  batchId,
  dayOffset = 0,
  productIndex = null,
  customTopic = '',
  customCopy = null,
  includeVideo = true,
  onProgress = () => {},
  imageGenerator = null
}) {
  fs.mkdirSync(outDir, { recursive: true });
  // Respetar plan personalizado guardado para este día específico del calendario (si existe)
  const tz = brand?.schedule?.timezone || 'America/Santiago';
  const dateKey = getLocalDateKey(tz, dayOffset);
  const savedDayPlan = (dateKey && brand?.calendarConfig?.dayPlans && brand.calendarConfig.dayPlans[dateKey])
    ? brand.calendarConfig.dayPlans[dateKey]
    : null;
  let effectiveBrand = brand;
  let effectiveCustomCopy = customCopy;
  if (savedDayPlan && typeof savedDayPlan === 'object') {
    const ov = savedDayPlan.flyerStyleOverrides || {};
    const rOv = savedDayPlan.reelConfigOverrides || {};
    effectiveBrand = {
      ...brand,
      ...(savedDayPlan.storyTemplateId ? { storyTemplateId: savedDayPlan.storyTemplateId } : {}),
      ...(savedDayPlan.feedTemplateId ? { feedTemplateId: savedDayPlan.feedTemplateId } : {}),
      ...(savedDayPlan.storyTemplateId ? { templateRotation: { ...(brand.templateRotation || {}), enabled: false } } : {}),
      ...((savedDayPlan.reelStyle || Object.keys(rOv).length) ? {
        reelConfig: {
          ...(brand.reelConfig || {}),
          ...(savedDayPlan.reelStyle ? { style: savedDayPlan.reelStyle, rotation: { ...(brand.reelConfig?.rotation || {}), enabled: false } } : {}),
          ...(rOv.prompt !== undefined ? { prompt: rOv.prompt } : {}),
          ...(rOv.durationSec ? { durationSec: rOv.durationSec } : {}),
          ...(rOv.audioMode ? { audioMode: rOv.audioMode } : {}),
          ...(rOv.pace ? { pace: rOv.pace } : {})
        }
      } : {}),
      ...(Object.keys(ov).length ? {
        flyerStyleConfig: {
          ...(brand.flyerStyleConfig || {}),
          ...(ov.logoVariant ? { logoVariant: ov.logoVariant } : {}),
          ...(ov.logoScale ? { logoScale: ov.logoScale } : {}),
          ...(ov.fontScale ? { fontScale: ov.fontScale } : {}),
          ...(ov.colorMode ? { colorVariation: { ...(brand.flyerStyleConfig?.colorVariation || {}), mode: ov.colorMode } } : {})
        }
      } : {}),
      ...(savedDayPlan.productId ? {
        calendarConfig: {
          ...(brand.calendarConfig || {}),
          dateOverrides: { ...(brand.calendarConfig?.dateOverrides || {}), [dateKey]: savedDayPlan.productId }
        }
      } : {})
    };
    if (!effectiveCustomCopy && (savedDayPlan.copyDraft || savedDayPlan.postDescription)) {
      effectiveCustomCopy = {
        ...(savedDayPlan.copyDraft || {}),
        ...(savedDayPlan.postDescription ? { caption: savedDayPlan.postDescription } : {})
      };
    }
  }

  const selected = selectBatchTopics(effectiveBrand, dayOffset, productIndex, customTopic);
  const { featuredProduct, productOfTheDay, angles, customTopic: activeCustomTopic } = selected;
  const hasCustomCopy = Boolean(effectiveCustomCopy && typeof effectiveCustomCopy === 'object');
  const storyTopics = selected.storyTopics.map((t, i) =>
    hasCustomCopy && Array.isArray(effectiveCustomCopy.stories) && effectiveCustomCopy.stories[i]
      ? applyTopicTextOverride(t, effectiveCustomCopy.stories[i])
      : t
  );
  const feedTopic = (hasCustomCopy && effectiveCustomCopy.feed)
    ? applyTopicTextOverride(selected.feedTopic, effectiveCustomCopy.feed)
    : selected.feedTopic;
  const customReelCopy = (hasCustomCopy && effectiveCustomCopy.reel && typeof effectiveCustomCopy.reel === 'object')
    ? effectiveCustomCopy.reel
    : null;
  const finalCaption = (hasCustomCopy && typeof effectiveCustomCopy.caption === 'string' && effectiveCustomCopy.caption.trim())
    ? effectiveCustomCopy.caption.trim()
    : buildCaption(effectiveBrand, feedTopic, productOfTheDay, angles);

  const rawLogoSrc = String(brand?.logoUrl || '').trim();
  const isDefaultTrimixSymbol = !brand?.logoCustom && rawLogoSrc === '/assets/trimix-symbol.png';
  const resolveLogoPath = (src) => {
    const s = String(src || '').trim();
    if (!s || s === '/assets/trimix-symbol.png') return '';
    return s.startsWith('/assets/')
      ? path.join(__dirname, '..', '..', 'docs', s.replace(/^\/+/, ''))
      : s;
  };
  const lightLogoRaw = (brand?.logoLightCustom && brand?.logoLightUrl) ? brand.logoLightUrl : (isDefaultTrimixSymbol ? '' : rawLogoSrc);
  const darkLogoRaw = (brand?.logoDarkCustom && brand?.logoDarkUrl) ? brand.logoDarkUrl : '';
  const [lightLogoDataUri, darkLogoDataUri] = await Promise.all([
    resolveLogoDataUri(resolveLogoPath(lightLogoRaw)),
    resolveLogoDataUri(resolveLogoPath(darkLogoRaw))
  ]);
  const pickLogoForTpl = (tpl) => {
    const variant = String(brand?.flyerStyleConfig?.logoVariant || 'auto').toLowerCase();
    if (variant === 'none') return '';
    if (variant === 'light') return lightLogoDataUri || darkLogoDataUri;
    if (variant === 'dark') return darkLogoDataUri || lightLogoDataUri;
    const isDarkTpl = tpl?.dark !== false;
    return isDarkTpl ? (darkLogoDataUri || lightLogoDataUri) : (lightLogoDataUri || darkLogoDataUri);
  };
  const logoDataUri = lightLogoDataUri || darkLogoDataUri;

  const storyRot = resolveTemplateForDay(effectiveBrand, { format: 'story', dayOffset });
  const feedRot = resolveTemplateForDay(effectiveBrand, { format: 'feed', dayOffset });
  const reelRot = resolveReelStyleForDay(effectiveBrand, dayOffset);
  const attachRefData = async (tpl) => {
    if (tpl?.isCustom && tpl.referenceImagePath && fs.existsSync(tpl.referenceImagePath)) {
      const refDataUri = await resolveLogoDataUri(tpl.referenceImagePath);
      return { ...tpl, referenceImageDataUri: refDataUri };
    }
    return tpl;
  };
  const storyTpl = await attachRefData(storyRot.template);
  const feedTpl = await attachRefData(feedRot.template);

  const manifest = {
    batchId,
    brandId: brand.id,
    brandName: brand.name,
    aiEngine: 'html_playwright_free',
    featuredProduct,
    customTopic: activeCustomTopic || '',
    contentAngles: angles,
    templateRotation: {
      enabled: storyRot.isRotating,
      poolSize: storyRot.poolSize,
      poolIndex: storyRot.poolIndex,
      activeTemplateId: storyTpl.id,
      activeTemplateName: storyTpl.name,
      nextTemplateId: storyRot.nextTemplate?.id || storyTpl.id,
      nextTemplateName: storyRot.nextTemplate?.name || storyTpl.name
    },
    reelRotation: {
      enabled: reelRot.isRotating,
      poolSize: reelRot.poolSize,
      poolIndex: reelRot.poolIndex,
      activeStyle: reelRot.style,
      activeStyleName: reelRot.styleOption?.name || reelRot.style,
      nextStyle: reelRot.nextStyle,
      nextStyleName: reelRot.nextStyleOption?.name || reelRot.nextStyle
    },
    createdAt: new Date().toISOString(),
    stories: [],
    feedFlyer: null,
    feedReel: null,
    caption: finalCaption,
    ctaUrl: `https://${String(feedTopic.ctaUrl || brand.website || 'trimix-production.up.railway.app').replace(/^https?:\/\//i, '')}`
  };

  if (featuredProduct.isCustomTopic) {
    onProgress(`Tema elegido por el cliente: "${featuredProduct.name}".`);
  } else {
    onProgress(`Producto destacado de hoy (${featuredProduct.index + 1}/${featuredProduct.total}): ${featuredProduct.name}${featuredProduct.price ? ` · ${featuredProduct.price}` : ''} (Mañana: ${featuredProduct.nextProductName}).`);
  }

  if (storyRot.isRotating) {
    onProgress(`Flyer rotativo activo (${storyRot.poolIndex + 1}/${storyRot.poolSize}): hoy "${storyTpl.name}" · mañana "${storyRot.nextTemplate?.name || storyTpl.name}".`);
  } else {
    onProgress(`Plantilla visual activa: "${storyTpl.name}".`);
  }
  if (reelRot.isRotating) {
    onProgress(`Reel rotativo activo (${reelRot.poolIndex + 1}/${reelRot.poolSize}): hoy "${reelRot.styleOption?.name || reelRot.style}" · mañana "${reelRot.nextStyleOption?.name || reelRot.nextStyle}".`);
  }

  let browser = null;
  let page = null;
  const needsWebGl = String(reelRot.style || '') === 'cinema_3d';
  const ensureBrowserPage = async () => {
    if (!browser) {
      const launchArgs = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'];
      if (needsWebGl) {
        launchArgs.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist');
      }
      browser = await chromium.launch({
        headless: true,
        executablePath: detectChromiumExecutable(),
        args: launchArgs
      });
      page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    }
    return page;
  };

  const runImage = async ({ brandOverride = null, topic, format, slideIndex, tpl, outPath, productImageDataUri = '', colorPaletteVariation = null }) => {
    const effBrand = brandOverride || brand;
    const pickLogoEffective = (t) => {
      const variant = String(effBrand?.flyerStyleConfig?.logoVariant || 'auto').toLowerCase();
      if (variant === 'none') return '';
      if (variant === 'light') return lightLogoDataUri || darkLogoDataUri;
      if (variant === 'dark') return darkLogoDataUri || lightLogoDataUri;
      const isDarkTpl = t?.dark !== false;
      return isDarkTpl ? (darkLogoDataUri || lightLogoDataUri) : (lightLogoDataUri || darkLogoDataUri);
    };
    const tplLogoUri = pickLogoEffective(tpl);
    if (typeof imageGenerator === 'function') {
      return imageGenerator({ brand: effBrand, topic, productOfTheDay, format, slideIndex, template: tpl, logoDataUri: tplLogoUri, productImageDataUri, colorPaletteVariation, customTopic: activeCustomTopic, angles, outPath });
    }
    const html = buildHtmlFlyer({
      brand: effBrand,
      topic,
      productOfTheDay,
      template: tpl,
      format,
      slideIndex,
      logoDataUri: tplLogoUri,
      productImageDataUri,
      productImageConfig: effBrand?.flyerStyleConfig?.productImageConfig || topic?.productImageConfig || null,
      colorPaletteVariation,
      customTopic: activeCustomTopic
    });
    const p = await ensureBrowserPage();
    await renderHtmlToJpegWithPage(p, {
      html,
      outPath,
      width: 1080,
      height: format === 'feed' ? 1080 : 1920
    });
    return { outPath, model: `html:${tpl.id}`, templateId: tpl.id };
  };

  const resolveTemplateForProductTopic = async (topic, fallbackTpl) => {
    const prefId = String(topic?.preferredTemplateId || '').trim();
    if (!prefId || prefId === 'auto' || prefId === 'default') return fallbackTpl;
    const found = getTemplateById(prefId, brand.ownerId || null) || getTemplateById(prefId, null);
    if (!found) return fallbackTpl;
    return attachRefData(found);
  };

  const resolveProductImageForTopic = async (topic, isSingleProductBatch = false) => {
    const allProds = Array.isArray(brand?.products) ? brand.products : [];
    const byId = topic?.productId ? allProds.find((p) => String(p?.id || '') === String(topic.productId)) : null;
    const byName = !byId && topic?.productName
      ? allProds.find((p) => String(p?.name || '').trim().toLowerCase() === String(topic.productName).trim().toLowerCase())
      : null;
    const rawImg = String(
      topic?.productImageUrl ||
      byId?.imageUrl ||
      byName?.imageUrl ||
      (isSingleProductBatch ? (productOfTheDay?.imageUrl || '') : '')
    ).trim();
    if (!rawImg) return '';
    return resolveLogoDataUri(rawImg);
  };

  const storyPaths = [];
  try {
    // 1) Historias 9:16 (3 por defecto para 1 producto, o hasta 20 productos distintos al día SOLO en Historias)
    const totalStories = storyTopics.length;
    const distinctIds = new Set(storyTopics.map((t) => String(t?.productId || t?.productName || '')).filter(Boolean));
    const isSingleProductBatch = distinctIds.size <= 1;
    for (let i = 0; i < totalStories; i++) {
      const topic = storyTopics[i];
      const fileName = `story-${i + 1}.jpg`;
      const outPath = path.join(outDir, fileName);
      const slideOverride = brand?.flyerStyleConfig?.storyOverrides?.[String(i)] || null;
      const slideBrand = mergeBrandStyleOverride(brand, slideOverride);
      let effectiveStoryTpl = await resolveTemplateForProductTopic(topic, storyTpl);
      if (slideOverride?.templateId) {
        const ovTpl = getTemplateById(slideOverride.templateId, brand.ownerId || null) || getTemplateById(slideOverride.templateId, null);
        if (ovTpl) effectiveStoryTpl = await attachRefData(ovTpl);
      }
      const storyProdImgUri = await resolveProductImageForTopic(topic, isSingleProductBatch);
      const storyColorVar = resolveColorPaletteForSlot({ brand: slideBrand, dayOffset, slotIndex: i, slotKind: 'story' });
      onProgress(`Renderizando Historia ${i + 1}/${totalStories} (${effectiveStoryTpl.name}${storyColorVar ? ` · ${storyColorVar.name}` : ''} · ${topic.headline})...`);
      const res = await runImage({
        brandOverride: slideBrand,
        topic,
        format: 'story',
        slideIndex: i,
        tpl: effectiveStoryTpl,
        outPath,
        productImageDataUri: storyProdImgUri,
        colorPaletteVariation: storyColorVar
      });
      storyPaths.push(outPath);
      manifest.stories.push({
        index: i + 1,
        total: totalStories,
        slug: topic.slug || `story-${i + 1}`,
        productName: topic.productName || featuredProduct?.name || '',
        productPrice: topic.productPrice || '',
        title: `${topic.headline} ${topic.accent}`.trim(),
        templateId: effectiveStoryTpl.id,
        templateName: effectiveStoryTpl.name,
        colorPaletteName: storyColorVar?.name || 'Original',
        hasProductImage: Boolean(storyProdImgUri),
        aiModel: res?.model || `html:${effectiveStoryTpl.id}`,
        fileName,
        path: outPath
      });
    }

    // 2) 1 Post Cuadrado 1:1 (1080x1080) — siempre enfocado en 1 producto (el destacado del día)
    const feedOutPath = path.join(outDir, 'feed-1.jpg');
    const feedOverride = brand?.flyerStyleConfig?.feedOverride || null;
    const feedBrand = mergeBrandStyleOverride(brand, feedOverride);
    let effectiveFeedTpl = await resolveTemplateForProductTopic(feedTopic, feedTpl);
    if (feedOverride?.templateId) {
      const ovTpl = getTemplateById(feedOverride.templateId, brand.ownerId || null) || getTemplateById(feedOverride.templateId, null);
      if (ovTpl) effectiveFeedTpl = await attachRefData(ovTpl);
    }
    const feedProdImgUri = await resolveProductImageForTopic(feedTopic, true);
    const feedColorVar = resolveColorPaletteForSlot({ brand: feedBrand, dayOffset, slotIndex: 0, slotKind: 'feed' });
    onProgress(`Renderizando Post Cuadrado 1:1 (${effectiveFeedTpl.name}${feedColorVar ? ` · ${feedColorVar.name}` : ''} · ${feedTopic.headline})...`);
    const feedRes = await runImage({
      brandOverride: feedBrand,
      topic: feedTopic,
      format: 'feed',
      slideIndex: 0,
      tpl: effectiveFeedTpl,
      outPath: feedOutPath,
      productImageDataUri: feedProdImgUri,
      colorPaletteVariation: feedColorVar
    });
    manifest.feedFlyer = {
      slug: feedTopic.slug || 'feed-1',
      title: `${feedTopic.headline} ${feedTopic.accent}`.trim(),
      templateId: effectiveFeedTpl.id,
      templateName: effectiveFeedTpl.name,
      colorPaletteName: feedColorVar?.name || 'Original',
      hasProductImage: Boolean(feedProdImgUri),
      aiModel: feedRes?.model || `html:${effectiveFeedTpl.id}`,
      fileName: 'feed-1.jpg',
      path: feedOutPath
    };

    // 3) 1 Video Reel MP4 Pro 9:16 — si el cliente subió un video propio (máx. 10s) para este día o marca, usarlo directamente
    if (includeVideo && storyPaths.length) {
      const mp4Path = path.join(outDir, 'reel-1.mp4');
      const customVidMeta = savedDayPlan?.customReelVideo || brand?.reelConfig?.customVideo || null;
      const customVidFile = customVidMeta?.fileName ? path.join(CUSTOM_REELS_DISK_DIR, path.basename(customVidMeta.fileName)) : '';
      if (customVidFile && fs.existsSync(customVidFile)) {
        onProgress(`Usando tu video Reel personalizado (${customVidMeta.originalName || 'video.mp4'} · ${Number(customVidMeta.durationSec || 10).toFixed(1)}s)...`);
        fs.copyFileSync(customVidFile, mp4Path);
        manifest.feedReel = {
          slug: feedTopic.slug || 'reel-1',
          title: `${feedTopic.headline} ${feedTopic.accent}`.trim(),
          fileName: 'reel-1.mp4',
          path: mp4Path,
          durationSec: Math.min(10, Number(customVidMeta.durationSec || 10)),
          fps: 30,
          style: 'custom_uploaded_video',
          colorPaletteName: 'Video Propio',
          prompt: '',
          engine: 'custom_uploaded_video',
          hasAudio: true,
          isCustomUploadedVideo: true,
          customVideoFileName: path.basename(customVidMeta.fileName),
          customVideoDateKey: savedDayPlan?.customReelVideo ? dateKey : ''
        };
      } else {
        const reelColorVar = resolveColorPaletteForSlot({ brand, dayOffset, slotIndex: 0, slotKind: 'reel' });
        onProgress(`Creando Video Reel Pro vertical${reelColorVar ? ` (paleta ${reelColorVar.name})` : ''} con animaciones, subtítulos dinámicos y música...`);
        try {
          const reelInfo = await buildReelFromAiStories({
            storyPaths: storyPaths.slice(0, 3),
            mp4Path,
            page,
            brand: effectiveBrand,
            featuredProduct,
            productOfTheDay,
            feedTopic,
            storyTopics: storyTopics.slice(0, 3),
            logoDataUri,
            productImageDataUri: feedProdImgUri,
            colorPaletteVariation: reelColorVar,
            reelConfig: reelRot.effectiveReelConfig,
            customReelCopy,
            onProgress
          });
          manifest.feedReel = {
            slug: feedTopic.slug || 'reel-1',
            title: `${feedTopic.headline} ${feedTopic.accent}`.trim(),
            fileName: 'reel-1.mp4',
            path: mp4Path,
            durationSec: reelInfo?.durationSec || 12.0,
            fps: reelInfo?.fps || 30,
            style: reelInfo?.style || reelRot.style || 'flyer_sync',
            colorPaletteName: reelColorVar?.name || 'Original',
            prompt: reelInfo?.prompt || reelRot.effectiveReelConfig?.prompt || '',
            engine: reelInfo?.engine || 'trimix_pro_reel_canvas_30fps',
            hasAudio: Boolean(reelInfo?.hasAudio)
          };
        } catch (ffErr) {
          onProgress(`Aviso Reel: no se pudo ensamblar video (${ffErr.message}). Se usará el Flyer Feed.`);
        }
      }
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return manifest;
}

async function renderBrandKitAsset(kind, outPath) {
  const symbolPath = path.join(__dirname, '..', '..', 'docs', 'assets', 'trimix-symbol.png');
  const symbolB64 = fs.existsSync(symbolPath) ? fs.readFileSync(symbolPath).toString('base64') : '';
  const isCover = kind === 'cover';
  const viewport = isCover ? { width: 1640, height: 624 } : { width: 1024, height: 1024 };
  const html = isCover
    ? `<!doctype html><html><body style="margin:0;width:1640px;height:624px;display:flex;align-items:center;justify-content:center;background:linear-gradient(125deg,#0d1117 0%,#131926 55%,#1c1028 100%);color:#fff;font-family:system-ui,sans-serif;"><div style="display:flex;align-items:center;gap:48px;"><img src="data:image/png;base64,${symbolB64}" style="width:220px;height:220px;object-fit:contain;"/><div><div style="font-size:22px;color:#f472b6;font-weight:800;">TRIMIX AI · GOOGLE NANO BANANA</div><div style="font-size:58px;font-weight:900;margin-top:8px;">Marketing Social Autónomo</div></div></div></body></html>`
    : `<!doctype html><html><body style="margin:0;width:1024px;height:1024px;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle,#fff 0%,#fce7f3 100%);"><img src="data:image/png;base64,${symbolB64}" style="width:680px;height:680px;object-fit:contain;"/></body></html>`;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: detectChromiumExecutable(), args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  try {
    const page = await browser.newPage({ viewport });
    await page.setContent(html, { waitUntil: 'load', timeout: 20000 });
    await page.screenshot({ path: outPath });
  } finally {
    await browser.close().catch(() => {});
  }
  return outPath;
}

let thumbQueue = Promise.resolve();
let thumbBrowserPromise = null;
let thumbBrowserIdleTimer = null;

async function getSharedThumbBrowser() {
  clearTimeout(thumbBrowserIdleTimer);
  if (!thumbBrowserPromise) {
    thumbBrowserPromise = chromium.launch({
      headless: true,
      executablePath: detectChromiumExecutable(),
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    }).catch((err) => {
      thumbBrowserPromise = null;
      throw err;
    });
  }
  return thumbBrowserPromise;
}

function scheduleThumbBrowserClose() {
  clearTimeout(thumbBrowserIdleTimer);
  thumbBrowserIdleTimer = setTimeout(async () => {
    const bp = thumbBrowserPromise;
    thumbBrowserPromise = null;
    if (bp) {
      try {
        const b = await bp;
        await b.close();
      } catch {}
    }
  }, 6000);
}

/**
 * Renderiza y cachea en disco la miniatura JPG real (454x567) de una plantilla HTML Pro.
 * Serializado sobre un único navegador Chromium para soportar ráfagas de 18 peticiones simultáneas en Railway.
 */
function renderTemplateThumbnailJpeg(tpl, outPath) {
  const job = async () => {
    if (fs.existsSync(outPath)) return outPath;
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const logoDataUri = await resolveLogoDataUri(path.join(__dirname, '..', '..', 'docs', 'assets', 'trimix-symbol.png'));
    const sampleBrand = { name: 'Trimix Studio', website: 'trimix.cl', whatsapp: '+56 9 1234 5678' };
    const sampleTopic = buildSampleTopicForTemplate(tpl);
    const html = buildHtmlFlyer({
      brand: sampleBrand,
      topic: sampleTopic,
      template: tpl,
      format: 'feed',
      slideIndex: 0,
      logoDataUri
    });
    const browser = await getSharedThumbBrowser();
    const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 0.48 });
    try {
      await page.setContent(html, { waitUntil: 'networkidle', timeout: 25000 }).catch(async () => {
        await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 25000 });
      });
      await waitForFlyerReady(page, 2800);
      await page.screenshot({ path: outPath, type: 'jpeg', quality: 90 });
    } finally {
      await page.close().catch(() => {});
      scheduleThumbBrowserClose();
    }
    return outPath;
  };
  const next = thumbQueue.then(job, job);
  thumbQueue = next.catch(() => {});
  return next;
}

function buildSampleTopicForTemplate(tpl) {
  const presets = {
    'bolt-saas-glow': { headline: 'De una idea', accent: 'a tu marca en segundos', ctaLabel: 'Comenzar gratis', productName: 'sitio web profesional' },
    'buzz-social-proof': { headline: 'Pierdes clientes por', accent: 'responder lento', ctaLabel: 'AGENDA UNA DEMO', productName: 'respuesta automática' },
    'signpost-choice-3d': { headline: 'Tú eliges', accent: 'qué dirección tomar', ctaLabel: 'Pruébalo hoy', productName: 'servicio express' },
    'roulette-wheel-3d': { headline: 'Ya sabes', accent: 'qué te conviene', ctaLabel: 'EMPIEZA HOY', productName: 'Tu servicio Pro' },
    'super-sale-bolt': { headline: 'SUPER', accent: 'OFERTA', productPrice: '50% OFF', ctaLabel: '50% OFF' },
    'ultimate-sale-neon': { headline: 'ULTIMATE', accent: 'Sale', ctaLabel: 'VER OFERTA' },
    'gold-stage-3d': { headline: 'GRAN', accent: 'LANZAMIENTO', productPrice: '$19.990', ctaLabel: 'RESERVA HOY' },
    'fluzzz-chrome-knot': { headline: 'NUEVA', accent: 'EDICIÓN PRO', productPrice: '$19.990', ctaLabel: 'VER MÁS' },
    'abstract-3d-coil': { headline: 'IMPACTO', accent: 'NUEVA COLECCIÓN', ctaLabel: 'SOLO ESTA SEMANA' },
    'fluid-aqua-3d': { headline: 'CREA TU', accent: 'MARCA', ctaLabel: 'VER MÁS' },
    'trimix-y2k-3d': { headline: 'VISUAL', accent: 'BUENA ENERGÍA SIEMPRE', ctaLabel: 'VER MÁS' },
    'chrome-3d-pink': { headline: 'CREA TU', accent: 'ESTILO 3D', productPrice: 'ACCESO HOY', ctaLabel: 'VER MÁS' },
    'gradient-liquid-bf': { headline: 'OFERTA', accent: 'ESPECIAL', productPrice: 'HASTA 50% OFF', ctaLabel: 'HASTA 50% OFF' },
    'fintech-cupo-aprobado': { headline: 'Ya tienes tu', accent: 'beneficio pre-aprobado', productPrice: '$29.990', ctaLabel: 'Solicitar hoy' },
    'lila-tarjeta-3d': { headline: 'Quédate en', accent: 'de mantención.', productPrice: '$0', ctaLabel: 'Empezar gratis' },
    'amber-workspace-ui': { headline: 'Automatiza tu', accent: 'operación diaria', productPrice: 'Desde $19.990', ctaLabel: 'Empezar hoy' },
    'arcoiris-card-azul': { headline: 'Impulsa tu marca.', accent: 'Ahorra hasta 30%.', productPrice: '$19.990', ctaLabel: 'Ver beneficios' },
    'amarillo-moneda-3d': { headline: 'GANA MÁS', accent: 'CON TU MARCA', productPrice: 'HASTA 30%', ctaLabel: '¡Empieza ya!' },
    'obsidian-phone-regalo': { headline: 'Activa hoy', accent: 'y recibe bono gratis', productPrice: '$10.000', ctaLabel: 'ÚNETE HOY' },
    'editorial-ilustracion-fuego': { headline: 'Conecta tu negocio.', accent: 'Nosotros traemos clientes.', productPrice: '$19.990/mes', ctaLabel: 'Probar hoy' },
    'obsidian-rainbow-metal': { headline: 'Escala tu negocio', accent: 'con respaldo real.', productPrice: '+40%', ctaLabel: 'Descubre más' },
    'cobalt-b2b-dashboard': { headline: 'PARA EMPRESAS', accent: 'QUE QUIEREN CRECER', productPrice: '15K USD', ctaLabel: 'SOLICITAR DEMO' },
    'acid-lime-flag': { headline: 'ESCALA TUS', accent: 'VENTAS HOY.', productPrice: 'PRO', ctaLabel: 'VER SI CALIFICAS' },
    'comic-duo-showcase': { headline: 'Resultados antes', accent: 'de que pagues!', productPrice: 'GARANTIZADO', ctaLabel: 'QUIERO VERLO' },
    'versus-rojo-menta': { headline: 'Compara hoy', accent: 'y elige mejor', productPrice: 'Gratis', ctaLabel: 'Probar ahora' },
    'pastel-aurora-checklist': { headline: 'Tu servicio Pro,', accent: 'listo en minutos.', productPrice: '$9.990', ctaLabel: 'Pruébalo hoy' },
    'fintech-comparativa-cards': { headline: 'Mismo esfuerzo.', accent: 'Hasta 3x más valor.', productPrice: '3X MÁS', ctaLabel: 'Ver comparativa' },
    'lavanda-estilo-pos': { headline: 'Gestionar con', accent: 'estilo es fácil', productPrice: '100% Online', ctaLabel: 'Crea tu cuenta' },
    'midnight-violet-horizon': { headline: 'El futuro digital', accent: 'ya está aquí.', productPrice: '2026', ctaLabel: 'Empezar ahora' },
    'naranja-tres-pasos': { headline: 'CÓMO CONSEGUIR', accent: 'MÁS CLIENTES', productPrice: '3 PASOS', ctaLabel: 'Probar GRATIS' },
    'violet-iphone-paso': { headline: 'Crea tu pedido', accent: 'en tu tienda.', productPrice: '$19.990', ctaLabel: 'Crear ahora' },
    'clean-app-oferta-badge': { headline: 'Tu nuevo', accent: 'aliado digital', productPrice: '50% OFF', ctaLabel: 'Aprovechar hoy' }
  };
  const preset = presets[tpl?.id] || {};
  return {
    tag: tpl?.badge || 'DESTACADO HOY',
    headline: preset.headline || tpl?.name?.split(' ').slice(0, 2).join(' ') || 'Tu Marca',
    accent: preset.accent || 'Diseño exclusivo',
    productName: preset.productName || 'tu producto estrella',
    productPrice: preset.productPrice || '$19.990',
    detailDescription: 'Diseño profesional listo para publicar automáticamente en Instagram y Facebook con tu marca.',
    ctaLabel: preset.ctaLabel || 'SOLICITAR AHORA',
    cards: [
      { title: 'Atención en minutos', desc: 'Respuesta clara y directa 24/7', time: '1 min' },
      { title: 'Calidad garantizada', desc: 'Resultados consistentes siempre', time: '2 min' },
      { title: 'Entrega digital', desc: 'Sin trámites ni demoras', time: 'HOY' }
    ]
  };
}

module.exports = {
  PALETTES,
  CUSTOM_REELS_DISK_DIR,
  detectChromiumExecutable,
  detectFfmpegPath,
  resolveLogoDataUri,
  selectBatchTopics,
  buildBatchCopyDraft,
  applyTopicTextOverride,
  buildSampleTopicForTemplate,
  buildTemplateInfoPreviewHtml,
  buildCaption,
  generateTrimixBatch,
  renderBrandKitAsset,
  renderTemplateThumbnailJpeg
};
