'use strict';

/**
 * Utilidades compartidas para las 22 plantillas Trimix 1-a-1 (cero emoticonos
 * no solicitados, ajuste inteligente de tipografía y extracción semántica).
 */

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripEmojis(str) {
  return String(str || '')
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\u200d\ufe0f]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function clampText(str, maxLen, keepEmoji = false) {
  const cleaned = keepEmoji ? String(str || '').replace(/\s+/g, ' ').trim() : stripEmojis(str);
  if (cleaned.length <= maxLen) return cleaned;
  const cut = cleaned.slice(0, maxLen);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > Math.floor(maxLen * 0.55) ? cut.slice(0, sp) : cut).trim()}`;
}

function fitFontSize(text, basePx, minPx, thresholdChars = 14) {
  const len = String(text || '').trim().length;
  if (len <= thresholdChars) return basePx;
  const ratio = thresholdChars / len;
  return Math.max(minPx, Math.round(basePx * Math.pow(ratio, 0.78)));
}

function splitThreeWords(headline, accent, fallbackA = 'CREA', fallbackB = 'TU', fallbackC = 'MARCA') {
  const words = stripEmojis(`${headline || ''} ${accent || ''}`).split(/\s+/).filter(Boolean);
  if (words.length >= 3) {
    return [words[0], words[1], words.slice(2, 4).join(' ')];
  }
  if (words.length === 2) return [words[0], words[1], fallbackC];
  if (words.length === 1) return [words[0], fallbackB, fallbackC];
  return [fallbackA, fallbackB, fallbackC];
}

function extractFlyerData({ brand, topic, productOfTheDay = null, format = 'story', slideIndex = 0, logoDataUri = '', customTopic = '' }) {
  const isStory = format !== 'feed';
  const W = 1080;
  const H = isStory ? 1920 : 1350;

  const brandName = clampText(brand?.name || 'Trimix Studio', 26);
  const rawWebsite = String(topic?.ctaUrl || productOfTheDay?.ctaUrl || brand?.website || '').trim();
  const website = rawWebsite.replace(/^https?:\/\//i, '').replace(/\/+$/, '') || 'trimix.cl';
  const whatsapp = clampText(brand?.whatsapp || '', 22);
  const price = clampText(productOfTheDay?.price || topic?.productPrice || '', 22);

  const productName = clampText(
    productOfTheDay?.name || topic?.productName || customTopic || topic?.headline || brandName,
    36
  );

  let headline = stripEmojis(topic?.headline || customTopic || productOfTheDay?.name || brandName);
  let accent = stripEmojis(topic?.accent || '');
  if (!accent && headline.includes(' ')) {
    const words = headline.split(/\s+/);
    const splitAt = Math.max(1, Math.ceil(words.length / 2));
    headline = words.slice(0, splitAt).join(' ');
    accent = words.slice(splitAt).join(' ');
  }
  headline = clampText(headline, 30);
  accent = clampText(accent || (price || 'Disponible hoy'), 30);

  const tag = clampText(
    topic?.tag || (isStory ? `DESTACADO · ${brandName}` : `OFERTA · ${brandName}`),
    30
  );

  const detail = clampText(
    topic?.detailDescription ||
    productOfTheDay?.description ||
    productOfTheDay?.summary ||
    brand?.deepProfile?.summary ||
    `Descubre ${productName} con atención directa, rápida y profesional en ${brandName}.`,
    isStory ? 128 : 104
  );

  const rawCards = Array.isArray(topic?.cards) && topic.cards.length
    ? topic.cards
    : (Array.isArray(productOfTheDay?.features) && productOfTheDay.features.length
      ? productOfTheDay.features.map((f, idx) => ({ title: clampText(f, 24), desc: clampText(f, 54), tag: `0${idx + 1}` }))
      : [
          { title: 'Atención rápida', desc: `Respuesta directa de ${brandName}`, tag: 'PRO' },
          { title: 'Calidad verificada', desc: 'Entregas claras y profesionales', tag: '100%' },
          { title: 'Proceso simple', desc: price || 'Disponible 100% online', tag: 'HOY' }
        ]);

  const bullets = rawCards.slice(0, 4).map((c) => ({
    title: clampText(c.title || '', 28),
    desc: clampText(c.desc || '', 58),
    tag: clampText(c.tag || '', 12),
    time: clampText(c.time || '2 min', 12)
  }));

  const painPoints = [
    'Procesos manuales',
    'Esperar por horas',
    'Errores y demoras',
    'Perder tiempo hoy'
  ];
  const winPoints = [
    bullets[0]?.title || productName,
    bullets[1]?.title || 'Respuesta inmediata',
    bullets[2]?.title || 'Calidad profesional',
    bullets[3]?.title || 'Listo en minutos'
  ];

  const painUser = clampText(topic?.painUser || '@cliente_esperando', 22);
  const painMsg = clampText(topic?.painMsg || `Llevo horas buscando ${productName} y nadie me responde claro.`, 72);
  const painPill = clampText(topic?.painPill || 'Sin solución · horas de espera', 34);
  const winUser = clampText(topic?.winUser || '@cliente_feliz', 22);
  const winMsg = clampText(topic?.winMsg || `Qué rápido y profesional fue pedir ${productName} aquí.`, 72);

  const cta = clampText(topic?.ctaLabel || 'SOLICITAR AHORA', 24);
  const now = new Date();
  const year = String(now.getFullYear());
  const dayNum = String(now.getDate()).padStart(2, '0');
  const monthNum = String(now.getMonth() + 1).padStart(2, '0');
  const dateBadge = `${dayNum}.${monthNum}`;

  return {
    W,
    H,
    isStory,
    slideIndex,
    brandName,
    productName,
    website,
    whatsapp,
    price,
    headline,
    accent,
    tag,
    detail,
    bullets,
    painPoints,
    winPoints,
    painUser,
    painMsg,
    painPill,
    winUser,
    winMsg,
    cta,
    logoDataUri: String(logoDataUri || '').trim(),
    year,
    dayNum,
    monthNum,
    dateBadge
  };
}

function renderBrandMark(d, { light = true, size = 46, showBox = false } = {}) {
  const color = light ? '#ffffff' : '#0f172a';
  if (d.logoDataUri) {
    return `<div style="display:inline-flex;align-items:center;gap:12px;">
      <img src="${esc(d.logoDataUri)}" alt="${esc(d.brandName)}" style="width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.24)}px;object-fit:contain;${showBox ? `background:${light ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.06)'};padding:4px;` : ''}" />
      <span style="font-weight:800;font-size:${Math.round(size * 0.50)}px;letter-spacing:0.05em;color:${color};">${esc(d.brandName)}</span>
    </div>`;
  }
  return `<div style="display:inline-flex;align-items:center;gap:12px;">
    <span style="width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.26)}px;background:linear-gradient(135deg,#ec4899,#6366f1);color:#fff;font-weight:900;font-size:${Math.round(size * 0.52)}px;display:inline-flex;align-items:center;justify-content:center;">${esc(d.brandName.charAt(0).toUpperCase())}</span>
    <span style="font-weight:800;font-size:${Math.round(size * 0.50)}px;letter-spacing:0.05em;color:${color};">${esc(d.brandName)}</span>
  </div>`;
}

function wrapHtml(d, extraFonts, styles, bodyHtml, extraScripts = '') {
  const baseFonts = 'family=Montserrat:wght@200;300;400;600;700;800;900&family=Plus+Jakarta+Sans:wght@300;400;600;700;800';
  const fontUrl = `https://fonts.googleapis.com/css2?${baseFonts}${extraFonts ? `&${extraFonts}` : ''}&display=swap`;
  const readyFallback = extraScripts ? '' : '<script>window.__TRIMIX_3D_READY__ = true;</script>';
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="${fontUrl}" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${d.W}px;
    height: ${d.H}px;
    overflow: hidden;
    font-family: "Plus Jakarta Sans", "Montserrat", system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .canvas {
    position: relative;
    width: ${d.W}px;
    height: ${d.H}px;
    overflow: hidden;
  }
  .layer-3d {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  ${styles}
</style>
</head>
<body>
  <div class="canvas">${bodyHtml}</div>
  ${extraScripts}${readyFallback}
</body>
</html>`;
}

module.exports = {
  esc,
  stripEmojis,
  clampText,
  fitFontSize,
  splitThreeWords,
  extractFlyerData,
  renderBrandMark,
  wrapHtml
};
