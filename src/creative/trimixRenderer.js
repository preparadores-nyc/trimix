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
const { resolveTemplateForSlot } = require('./templateCatalog');
const { buildDailyBatchForBrand } = require('../analyzer/contentStrategy');
const { generateFlyerWithNanoBanana, hasAnyAiImageKey, getAiEngineStatus } = require('./nanoBananaEngine');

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
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
    'C:\\Users\\Telucci\\.gemini\\antigravity\\brain\\81fc6b1d-ec5b-40da-9fee-a62e2b0bb201\\scratch\\videogen\\node_modules\\ffmpeg-static\\ffmpeg.exe'
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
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
  if (fs.existsSync(src)) {
    const ext = path.extname(src).toLowerCase() === '.png' ? 'png' : 'jpeg';
    const dataUri = `data:image/${ext};base64,${fs.readFileSync(src).toString('base64')}`;
    logoCache.set(src, dataUri);
    return dataUri;
  }
  try {
    const r = await fetch(src, { signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const ct = r.headers.get('content-type') || 'image/png';
      const buf = Buffer.from(await r.arrayBuffer());
      const dataUri = `data:${ct};base64,${buf.toString('base64')}`;
      if (logoCache.size > 20) logoCache.clear();
      logoCache.set(src, dataUri);
      return dataUri;
    }
  } catch {}
  return '';
}

function buildCaption(brand, topic, productOfTheDay = null, angles = []) {
  const domain = String(topic.ctaUrl || productOfTheDay?.ctaUrl || brand.website || 'trimix-production.up.railway.app')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const prodName = productOfTheDay?.name || topic.productName || `${topic.headline || ''} ${topic.accent || ''}`.trim();
  const prodSlugTag = `#${String(prodName).replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ]/g, '').slice(0, 24)}`;
  const brandTag = `#${String(brand.name || 'Trimix').replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ]/g, '').slice(0, 22)}`;

  const realTags = Array.isArray(brand.deepProfile?.hashtags) && brand.deepProfile.hashtags.length
    ? [...new Set([prodSlugTag, ...brand.deepProfile.hashtags.slice(0, 6)])].slice(0, 7).join(' ')
    : `${prodSlugTag} ${brandTag} #OfertasChile #ServiciosOnline #EmprendimientoChile #CalidadGarantizada`;

  const features = Array.isArray(productOfTheDay?.features) && productOfTheDay.features.length
    ? productOfTheDay.features.slice(0, 4)
    : (Array.isArray(topic.cards) ? topic.cards.map((c) => `${c.title}: ${c.desc}`) : []);

  const steps = Array.isArray(productOfTheDay?.howToOrder) && productOfTheDay.howToOrder.length
    ? productOfTheDay.howToOrder.slice(0, 3)
    : [];

  const price = productOfTheDay?.price || topic.productPrice || '';
  const priceLine = price ? `🏷️ ¡Atención! Disponible hoy con ${price} 🔥` : '';
  const introDesc = productOfTheDay?.description || topic.detailDescription || topic.productDescription || brand.deepProfile?.summary || '';
  const includeHowTo = !angles.length || angles.includes('como_solicitar') || steps.length > 0;

  return [
    `🔥✨ ¡HOY DESTACAMOS: ${prodName.toUpperCase()}! 🚀`,
    `💥 ${topic.headline} — ${topic.accent} | ${brand.name}`,
    '',
    introDesc ? `💡 ${introDesc}` : '',
    priceLine,
    '',
    features.length ? '📦✨ ¿QUÉ INCLUYE Y POR QUÉ TE VA A ENCANTAR?' : '',
    ...features.map((f, idx) => `${['⚡', '💎', '✅', '🎯'][idx % 4]} ${f}`),
    '',
    (includeHowTo && steps.length) ? '📲🙌 ¿CÓMO SOLICITARLO? ¡En 3 pasos súper simples!' : '',
    ...(includeHowTo ? steps.map((s, idx) => `${['1️⃣', '2️⃣', '3️⃣'][idx] || '👉'} ${s}`) : []),
    '',
    '🚀 ¡No lo dejes pasar! Haz tu solicitud hoy mismo 👇',
    `🌐 Web directa: https://${domain}`,
    brand.whatsapp ? `💬 WhatsApp directo: ${brand.whatsapp} 📲` : '',
    '❤️ Guarda este post, compártelo con quien lo necesite y escríbenos ahora mismo ✨🔥',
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

function clampWords(str, maxLen = 40) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const sp = cut.lastIndexOf(' ');
  return (sp > 14 ? cut.slice(0, sp) : cut).trim();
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

function selectBatchTopics(brand, dayOffset = 0, productIndex = null, customTopic = '') {
  const explicitTopic = String(customTopic || brand?.customTopic || '').trim();

  // Prioridad 0: Tema específico elegido manualmente por el cliente
  if (explicitTopic) {
    const daily = buildDailyBatchForBrand(brand, 0, explicitTopic);
    if (daily && daily.storyTopics?.length) {
      return {
        storyTopics: daily.storyTopics,
        feedTopic: daily.feedTopic,
        featuredProduct: {
          index: 0,
          total: daily.totalProducts,
          id: daily.product.id,
          name: explicitTopic,
          price: daily.product.price || '',
          url: daily.product.ctaUrl || brand.website || '',
          nextProductName: daily.nextProduct?.name || '',
          isCustomTopic: true
        },
        productOfTheDay: daily.product,
        angles: daily.angles,
        customTopic: explicitTopic
      };
    }
  }

  // Prioridad 1: Catálogo real de productos con rotación diaria + ángulos elegidos por el usuario
  if (Array.isArray(brand.products) && brand.products.length) {
    const effectiveOffset = (productIndex !== null && productIndex !== undefined && Number.isFinite(Number(productIndex)))
      ? (Math.abs(Math.floor(Number(productIndex))) - (Math.floor(Date.now() / 86400000) % brand.products.length) + brand.products.length)
      : Number(dayOffset || 0);
    const daily = buildDailyBatchForBrand(brand, effectiveOffset, '');
    if (daily && daily.storyTopics?.length) {
      const featuredProduct = {
        index: daily.productIndex,
        total: daily.totalProducts,
        id: daily.product.id,
        name: daily.product.name,
        price: daily.product.price || '',
        url: daily.product.ctaUrl || brand.website || '',
        nextProductName: daily.nextProduct?.name || '',
        isCustomTopic: false
      };
      return {
        storyTopics: daily.storyTopics,
        feedTopic: daily.feedTopic,
        featuredProduct,
        productOfTheDay: daily.product,
        angles: daily.angles,
        customTopic: ''
      };
    }
  }

  // Fallback si la marca aún no tiene catálogo analizado
  const topics = Array.isArray(brand.topics) && brand.topics.length ? brand.topics : [];
  if (!topics.length) {
    throw new Error('La marca no tiene tema ni productos configurados. Escribe un tema o analiza tu página.');
  }
  const daySeed = Math.floor(Date.now() / 86400000) + Number(dayOffset || 0);
  const featuredIdx = (productIndex !== null && productIndex !== undefined && Number.isFinite(Number(productIndex)))
    ? Math.abs(Math.floor(Number(productIndex))) % topics.length
    : Math.abs(daySeed) % topics.length;
  const nextIdx = (featuredIdx + 1) % topics.length;
  const featured = topics[featuredIdx];
  const nextTopic = topics[nextIdx];

  const storyTopics = buildDailyStoryAngles(featured, brand);
  const feedTopic = featured;
  const featuredProduct = {
    index: featuredIdx,
    total: topics.length,
    name: featured.productName || `${featured.headline || ''} ${featured.accent || ''}`.trim(),
    price: featured.productPrice || '',
    url: featured.productUrl || featured.ctaUrl || brand.website || '',
    nextProductName: nextTopic.productName || `${nextTopic.headline || ''} ${nextTopic.accent || ''}`.trim(),
    isCustomTopic: false
  };

  return { storyTopics, feedTopic, featuredProduct, productOfTheDay: null, angles: brand.contentAngles || [], customTopic: '' };
}

/**
 * Vista previa de referencia HTML ligera para inspeccionar un template subido en "Mis Templates"
 * (NO se usa para los flyers finales, que se generan con IA Google Nano Banana).
 */
function buildTemplateInfoPreviewHtml(brand, tpl, format = 'story') {
  const isStory = format !== 'feed';
  const W = 1080;
  const H = isStory ? 1920 : 1350;
  const guide = tpl?.aiStyleGuide || {};
  const refImg = tpl?.referenceImageUrl || '';
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{width:${W}px;height:${H}px;overflow:hidden;font-family:system-ui,-apple-system,sans-serif;background:#09090b;color:#fff;}
    .wrap{position:relative;width:100%;height:100%;display:flex;flex-direction:column;justify-content:flex-end;padding:64px;}
    .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:${refImg ? '0.88' : '0.2'};}
    .scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(9,9,11,0.18) 0%,rgba(9,9,11,0.52) 55%,rgba(9,9,11,0.95) 100%);}
    .card{position:relative;z-index:2;background:rgba(15,23,42,0.88);border:2px solid rgba(236,72,153,0.7);border-radius:28px;padding:38px;backdrop-filter:blur(16px);}
    .pill{display:inline-block;background:#ec4899;color:#fff;font-size:20px;font-weight:900;padding:8px 18px;border-radius:999px;letter-spacing:1px;text-transform:uppercase;}
    h1{font-size:46px;font-weight:900;margin-top:18px;line-height:1.1;}
    p{font-size:24px;color:#e2e8f0;margin-top:14px;line-height:1.45;}
  </style></head><body>
    <div class="wrap">
      ${refImg ? `<img class="bg" src="${escapeHtml(refImg)}" alt="Referencia"/>` : ''}
      <div class="scrim"></div>
      <div class="card">
        <span class="pill">✨ GOOGLE NANO BANANA · ESTILO REFERENCIA</span>
        <h1>${escapeHtml(tpl?.name || 'Mi Template IA')}</h1>
        <p>Al generar tu lote para <strong>${escapeHtml(brand?.name || 'Tu Marca')}</strong>, Google Nano Banana elimina el contenido original de esta imagen${guide.originalSubject ? ` (${escapeHtml(guide.originalSubject)})` : ''} y regenera tus flyers en este mismo estilo profesional.</p>
      </div>
    </div>
  </body></html>`;
}

/**
 * Renderizado offline de respaldo EXCLUSIVAMENTE para tests unitarios sin GEMINI_API_KEY
 * (solo cuando process.env.TRIMIX_ALLOW_OFFLINE_RENDER === '1').
 */
async function renderOfflineTestImage({ outPath, width, height, title, subtitle, brandName }) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: detectChromiumExecutable(),
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<!doctype html><html><body style="margin:0;width:${width}px;height:${height}px;background:linear-gradient(135deg,#0f172a,#ec4899);color:#fff;font-family:system-ui;display:flex;flex-direction:column;justify-content:center;padding:80px;box-sizing:border-box;">
      <div style="font-size:28px;font-weight:800;opacity:.85;">${escapeHtml(brandName)} · TEST OFFLINE</div>
      <div style="font-size:74px;font-weight:900;margin-top:24px;line-height:1.08;">${escapeHtml(title)}</div>
      <div style="font-size:32px;margin-top:24px;opacity:.9;">${escapeHtml(subtitle)}</div>
    </body></html>`);
    await page.screenshot({ path: outPath, type: 'jpeg', quality: 90 });
  } finally {
    await browser.close().catch(() => {});
  }
}

/**
 * Genera el Video Reel MP4 (1080x1920 H.264 + AAC) directamente desde las 3 imágenes
 * de Historias generadas por IA Nano Banana con transiciones suaves (xfade).
 */
async function buildReelFromAiStories({ storyPaths, mp4Path }) {
  if (!Array.isArray(storyPaths) || storyPaths.length < 1) return null;
  const s0 = storyPaths[0];
  const s1 = storyPaths[1] || storyPaths[0];
  const s2 = storyPaths[2] || storyPaths[1] || storyPaths[0];
  const ffmpegBin = detectFfmpegPath();

  await runFfmpegAsync(ffmpegBin, [
    '-y',
    '-loop', '1', '-t', '3', '-i', s0,
    '-loop', '1', '-t', '3', '-i', s1,
    '-loop', '1', '-t', '3', '-i', s2,
    '-f', 'lavfi', '-t', '8', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-filter_complex',
    '[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[v0];' +
    '[1:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[v1];' +
    '[2:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[v2];' +
    '[v0][v1]xfade=transition=slideleft:duration=0.45:offset=2.4[v01];' +
    '[v01][v2]xfade=transition=fade:duration=0.45:offset=5.0[v]',
    '-map', '[v]',
    '-map', '3:a',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-r', '30',
    '-crf', '23',
    '-c:a', 'aac',
    '-b:a', '96k',
    '-movflags', '+faststart',
    '-shortest',
    mp4Path
  ]);
  return mp4Path;
}

/**
 * Genera un lote completo Trimix con IA Google Nano Banana + FFmpeg:
 *   - 3 Historias (1080x1920 JPEG) diseñadas por IA Nano Banana
 *   - 1 Flyer Feed (1080x1350 JPEG) diseñado por IA Nano Banana
 *   - 1 Video Reel MP4 vertical (1080x1920 H.264 + AAC) animado con las 3 Historias IA
 */
async function generateTrimixBatch({
  brand,
  outDir,
  batchId,
  dayOffset = 0,
  productIndex = null,
  customTopic = '',
  includeVideo = true,
  onProgress = () => {},
  imageGenerator = null
}) {
  fs.mkdirSync(outDir, { recursive: true });
  const { storyTopics, feedTopic, featuredProduct, productOfTheDay, angles, customTopic: activeCustomTopic } =
    selectBatchTopics(brand, dayOffset, productIndex, customTopic);

  const allowOffline = process.env.TRIMIX_ALLOW_OFFLINE_RENDER === '1';
  const hasAiKey = hasAnyAiImageKey();
  const engineStatus = getAiEngineStatus();
  if (!imageGenerator && !hasAiKey && !allowOffline) {
    const err = new Error('Falta configurar GEMINI_API_KEY (Google Nano Banana con facturación) o OPENAI_API_KEY en el servidor de Trimix.');
    err.code = 'AI_IMAGE_KEY_MISSING';
    throw err;
  }

  const logoSrc = String(brand?.logoUrl || '').startsWith('/assets/')
    ? path.join(__dirname, '..', '..', 'docs', brand.logoUrl.replace(/^\/+/, ''))
    : (brand?.logoUrl || '');
  const logoDataUri = await resolveLogoDataUri(logoSrc);

  const storyTpl = resolveTemplateForSlot(brand, 'story');
  const feedTpl = resolveTemplateForSlot(brand, 'feed');
  const storyRefTpl = storyTpl?.isCustom ? storyTpl : null;
  const feedRefTpl = feedTpl?.isCustom ? feedTpl : null;

  const manifest = {
    batchId,
    brandId: brand.id,
    brandName: brand.name,
    aiEngine: hasAiKey ? engineStatus.provider : 'offline_test',
    featuredProduct,
    customTopic: activeCustomTopic || '',
    contentAngles: angles,
    createdAt: new Date().toISOString(),
    stories: [],
    feedFlyer: null,
    feedReel: null,
    caption: buildCaption(brand, feedTopic, productOfTheDay, angles),
    ctaUrl: `https://${String(feedTopic.ctaUrl || brand.website || 'trimix-production.up.railway.app').replace(/^https?:\/\//i, '')}`
  };

  if (featuredProduct.isCustomTopic) {
    onProgress(`Tema elegido por el cliente: "${featuredProduct.name}".`);
  } else {
    onProgress(`Producto destacado de hoy (${featuredProduct.index + 1}/${featuredProduct.total}): ${featuredProduct.name}${featuredProduct.price ? ` · ${featuredProduct.price}` : ''} (Mañana: ${featuredProduct.nextProductName}).`);
  }

  onProgress(
    storyRefTpl
      ? `Estilo activo: ⭐ "${storyRefTpl.name}" (Nano Banana quitará lo publicitado ahí y regenerará con tu tema).`
      : 'Estilo activo: ✨ Google Nano Banana Libre (diseño publicitario profesional creado desde cero).'
  );

  const runImage = async ({ topic, format, slideIndex, refTpl, outPath }) => {
    if (typeof imageGenerator === 'function') {
      return imageGenerator({ brand, topic, productOfTheDay, format, slideIndex, referenceTemplate: refTpl, logoDataUri, customTopic: activeCustomTopic, angles, outPath });
    }
    if (hasAiKey) {
      return generateFlyerWithNanoBanana({
        brand,
        topic,
        productOfTheDay,
        format,
        slideIndex,
        referenceTemplate: refTpl,
        logoDataUri,
        customTopic: activeCustomTopic,
        angles,
        outPath,
        onProgress
      });
    }
    await renderOfflineTestImage({
      outPath,
      width: 1080,
      height: format === 'feed' ? 1350 : 1920,
      title: `${topic.headline || ''} ${topic.accent || ''}`.trim(),
      subtitle: topic.detailDescription || brand.name,
      brandName: brand.name
    });
    return { outPath, model: 'offline_test', usedReferenceTemplate: refTpl?.id || null };
  };

  // 1) 3 Historias 9:16 con IA Nano Banana
  const storyPaths = [];
  for (let i = 0; i < storyTopics.length; i++) {
    const topic = storyTopics[i];
    const fileName = `story-${i + 1}.jpg`;
    const outPath = path.join(outDir, fileName);
    onProgress(`Generando Historia ${i + 1}/3 con IA Nano Banana (${topic.headline})...`);
    const res = await runImage({ topic, format: 'story', slideIndex: i, refTpl: storyRefTpl, outPath });
    storyPaths.push(outPath);
    manifest.stories.push({
      index: i + 1,
      slug: topic.slug || `story-${i + 1}`,
      title: `${topic.headline} ${topic.accent}`.trim(),
      templateId: storyTpl.id,
      templateName: storyTpl.name,
      aiModel: res?.model || 'nano-banana',
      fileName,
      path: outPath
    });
  }

  // 2) 1 Flyer Feed 4:5 con IA Nano Banana
  const feedOutPath = path.join(outDir, 'feed-1.jpg');
  onProgress(`Generando Flyer Feed 4:5 con IA Nano Banana (${feedTopic.headline})...`);
  const feedRes = await runImage({ topic: feedTopic, format: 'feed', slideIndex: 0, refTpl: feedRefTpl, outPath: feedOutPath });
  manifest.feedFlyer = {
    slug: feedTopic.slug || 'feed-1',
    title: `${feedTopic.headline} ${feedTopic.accent}`.trim(),
    templateId: feedTpl.id,
    templateName: feedTpl.name,
    aiModel: feedRes?.model || 'nano-banana',
    fileName: 'feed-1.jpg',
    path: feedOutPath
  };

  // 3) 1 Video Reel MP4 9:16 animado a partir de las 3 Historias IA
  if (includeVideo && storyPaths.length) {
    onProgress('Ensamblando Video Reel MP4 vertical con las 3 piezas generadas por IA...');
    const mp4Path = path.join(outDir, 'reel-1.mp4');
    try {
      await buildReelFromAiStories({ storyPaths, mp4Path });
      manifest.feedReel = {
        slug: feedTopic.slug || 'reel-1',
        title: `${feedTopic.headline} ${feedTopic.accent}`.trim(),
        fileName: 'reel-1.mp4',
        path: mp4Path,
        durationSec: 7.8
      };
    } catch (ffErr) {
      onProgress(`Aviso Reel: no se pudo ensamblar video (${ffErr.message}). Se usará el Flyer Feed.`);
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

module.exports = {
  PALETTES,
  detectChromiumExecutable,
  detectFfmpegPath,
  resolveLogoDataUri,
  selectBatchTopics,
  buildTemplateInfoPreviewHtml,
  buildCaption,
  generateTrimixBatch,
  renderBrandKitAsset
};
