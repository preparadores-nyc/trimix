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
  const slice = cleaned.slice(0, maxLen);
  const sentenceEnd = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  let out = '';
  if (sentenceEnd >= Math.floor(maxLen * 0.58)) {
    out = slice.slice(0, sentenceEnd + 1).trim();
  } else {
    const sp = slice.lastIndexOf(' ');
    out = (sp > Math.floor(maxLen * 0.52) ? slice.slice(0, sp) : slice).trim();
  }
  return out
    .replace(/[,;:\-–—(·•|]+$/, '')
    .replace(/\s+(?:y|e|o|u|de|del|al|a|en|con|para|por|sin|sobre|el|la|los|las|un|una|\+\d{1,3})$/i, '')
    .replace(/\s*[·•|]\s*\d{1,3}$/i, '')
    .replace(/[,;:\-–—(·•|]+$/, '')
    .trim();
}

function formatBulletLine(b, descMax = 76) {
  const t = String(b?.title || '').trim();
  const desc = clampText(b?.desc || '', descMax);
  if (!desc) return esc(t);
  const tLow = t.toLowerCase();
  const dLow = desc.toLowerCase();
  if (!t || dLow === tLow || dLow.startsWith(tLow) || tLow.startsWith(dLow)) {
    return esc(desc.length >= t.length ? desc : t);
  }
  return `<strong>${esc(t)}</strong>: <span>${esc(desc)}</span>`;
}

function fitFontSize(text, basePx, minPx, thresholdChars = 14) {
  const clean = String(text || '').trim();
  const len = clean.length;
  const longestWord = clean.split(/\s+/).reduce((m, w) => Math.max(m, w.length), 0);
  let size = basePx;
  if (len > thresholdChars) {
    const ratio = thresholdChars / len;
    size = Math.round(basePx * Math.pow(ratio, 0.78));
  }
  const maxWordSafe = Math.max(9, Math.round(thresholdChars * 0.82));
  if (longestWord > maxWordSafe) {
    const wordFit = Math.round(basePx * (maxWordSafe / longestWord));
    size = Math.min(size, wordFit);
  }
  return Math.max(minPx, size);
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

function cleanPublicWebsite(rawUrl = '') {
  const s = String(rawUrl || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (!s || /^(?:www\.)?(?:tumarca\.cl|trimix\.cl|trimix-production\.up\.railway\.app)$/i.test(s)) return '';
  return s;
}

function cleanPublicWhatsapp(rawWa = '') {
  const s = String(rawWa || '').trim();
  if (!s || s === '+56 9 0000 0000' || s === '56900000000') return '';
  return s;
}

function extractFlyerData({ brand, topic, productOfTheDay = null, format = 'story', slideIndex = 0, logoDataUri = '', customTopic = '' }) {
  const isStory = format !== 'feed';
  const W = 1080;
  const H = isStory ? 1920 : 1350;

  const brandName = clampText(brand?.name || 'Tu Marca', 28);
  const igHandle = clampText(brand?.deepProfile?.instagramUsername || brand?.credentials?.instagram?.oauthUsername || '', 26);
  const whatsapp = clampText(cleanPublicWhatsapp(brand?.whatsapp || ''), 22);
  const realWebsite = cleanPublicWebsite(topic?.ctaUrl || productOfTheDay?.ctaUrl || brand?.website || brand?.deepProfile?.discoveredWebsite || '');
  const website = realWebsite || igHandle || whatsapp || brandName;
  const price = clampText(productOfTheDay?.price || topic?.productPrice || '', 42);
  const priceShort = clampText(
    price.replace(/\s*cat[aá]logo\s*\/.*$/i, '').replace(/\s*p[aá]gina\s+individual/i, '').trim() || price,
    24
  );

  const productName = clampText(
    productOfTheDay?.name || topic?.productName || customTopic || topic?.headline || brandName,
    42
  );

  let headline = stripEmojis(topic?.headline || customTopic || productOfTheDay?.name || brandName);
  let accent = stripEmojis(topic?.accent || '');

  if (customTopic && headline.length > 34) {
    const sepMatch = headline.match(/^(.{8,32}?)\s*(?:—|–|:|\||-)\s*(.{6,})$/);
    if (sepMatch) {
      headline = sepMatch[1].trim();
      if (!accent || accent === 'Disponible hoy') accent = sepMatch[2].trim();
    }
  }
  if (!accent && headline.includes(' ')) {
    const words = headline.split(/\s+/);
    const splitAt = Math.max(1, Math.ceil(words.length / 2));
    headline = words.slice(0, splitAt).join(' ');
    accent = words.slice(splitAt).join(' ');
  }
  headline = clampText(headline, 38);
  accent = clampText(accent || (priceShort || 'Disponible hoy'), 38);

  const tag = clampText(
    topic?.tag || (isStory ? `DESTACADO · ${brandName}` : `OFERTA · ${brandName}`),
    34
  );

  const pdfSummary = Array.isArray(brand?.businessDocs) && brand.businessDocs.length
    ? brand.businessDocs.map((doc) => doc.businessSummary).filter(Boolean).join(' ')
    : '';

  const detail = clampText(
    topic?.detailDescription ||
    productOfTheDay?.description ||
    productOfTheDay?.summary ||
    topic?.productDescription ||
    pdfSummary ||
    brand?.deepProfile?.summary ||
    `Descubre ${productName} con atención directa, rápida y profesional en ${brandName}.`,
    isStory ? 160 : 132
  );

  const rawCards = Array.isArray(topic?.cards) && topic.cards.length
    ? topic.cards
    : (Array.isArray(productOfTheDay?.features) && productOfTheDay.features.length
      ? productOfTheDay.features.map((f, idx) => ({ title: clampText(f, 30), desc: clampText(f, 76), tag: `0${idx + 1}` }))
      : [
          { title: clampText(productName, 28), desc: clampText(detail, 70), tag: '01' },
          { title: priceShort ? `Valor ${priceShort}` : `Respaldo ${brandName}`, desc: `Atención directa de ${brandName}`, tag: '02' },
          { title: 'Contacto directo', desc: website, tag: '03' }
        ]);

  const detailNorm = detail.toLowerCase();
  const seenBullets = new Set();
  const bullets = [];
  for (const c of rawCards) {
    const title = clampText(c.title || '', 34);
    const desc = clampText(c.desc || '', 78);
    const key = `${title.toLowerCase()}|${desc.toLowerCase()}`;
    if (!title && !desc) continue;
    if (seenBullets.has(key)) continue;
    if (desc && desc.length > 24 && detailNorm.includes(desc.toLowerCase()) && rawCards.length > 2 && bullets.length >= 2) {
      continue;
    }
    seenBullets.add(key);
    bullets.push({
      title,
      desc,
      tag: clampText(c.tag || '', 12),
      time: clampText(c.time || 'HOY', 12)
    });
    if (bullets.length >= 4) break;
  }

  const realBenefits = Array.isArray(productOfTheDay?.benefits) ? productOfTheDay.benefits.filter(Boolean) : [];
  const realFeatures = Array.isArray(productOfTheDay?.features) ? productOfTheDay.features.filter(Boolean) : [];
  const allProductNames = (Array.isArray(brand?.products) ? brand.products : [])
    .map((p) => clampText(p?.name || '', 18))
    .filter(Boolean);

  const painPoints = [
    clampText(topic?.painPill || 'Demoras al cotizar', 24),
    'Información poco clara',
    'Falta de seguimiento',
    'Perder tiempo buscando'
  ];
  const winPoints = [
    clampText(bullets[0]?.title || realFeatures[0] || productName, 26),
    clampText(bullets[1]?.title || realBenefits[0] || `Respaldo ${brandName}`, 26),
    clampText(bullets[2]?.title || realBenefits[1] || (price || 'Atención directa'), 26),
    clampText(bullets[3]?.title || realFeatures[2] || 'Entrega ágil hoy', 26)
  ];

  const painUser = clampText(topic?.painUser || '@cliente_esperando', 22);
  const painMsg = clampText(topic?.painMsg || `Llevo horas buscando ${productName} y nadie me responde claro.`, 78);
  const painPill = clampText(topic?.painPill || 'Sin solución · horas de espera', 34);
  const winUser = clampText(topic?.winUser || '@cliente_feliz', 22);
  const winMsg = clampText(topic?.winMsg || `Qué rápido y profesional fue pedir ${productName} en ${brandName}.`, 78);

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
    allProductNames,
    website,
    hasRealWebsite: Boolean(realWebsite),
    whatsapp,
    price,
    priceShort,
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

function renderLogoImg(d, { size = 44, radius = 12, pad = 3, bg = 'rgba(255,255,255,0.14)', border = '1px solid rgba(255,255,255,0.28)' } = {}) {
  if (!d?.logoDataUri) return '';
  return `<img src="${esc(d.logoDataUri)}" alt="${esc(d.brandName)}" style="width:${size}px;height:${size}px;border-radius:${radius}px;object-fit:contain;background:${bg};padding:${pad}px;border:${border};flex-shrink:0;vertical-align:middle;" />`;
}

function renderBrandBadgeInline(d, { size = 42, fontSize = 22, color = '#ffffff', light = true, letterSpacing = '0.12em', uppercase = true } = {}) {
  const logo = d?.logoDataUri
    ? renderLogoImg(d, {
        size,
        radius: Math.round(size * 0.24),
        pad: 4,
        bg: light ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.06)',
        border: light ? '1px solid rgba(255,255,255,0.32)' : '1px solid rgba(15,23,42,0.14)'
      })
    : '';
  return `<span style="display:inline-flex;align-items:center;justify-content:center;gap:12px;">${logo}<span style="font-size:${fontSize}px;font-weight:800;letter-spacing:${letterSpacing};${uppercase ? 'text-transform:uppercase;' : ''}color:${color};">${esc(d.brandName)}</span></span>`;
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
  .canvas * {
    overflow-wrap: break-word;
    word-wrap: break-word;
  }
  .canvas h1, .canvas h2, .canvas .hero-pill, .canvas .hero-thin, .canvas .emboss-h, .canvas .emboss-a,
  .canvas .title-top, .canvas .frost-h, .canvas .frost-a, .canvas .title, .canvas .ruby-accent,
  .canvas .bolt-headline, .canvas .h-black, .canvas .h-grad, .canvas .head-bold, .canvas .head-light,
  .canvas .big-white, .canvas .big-white-2, .canvas .hero-big, .canvas .hero-acc {
    text-wrap: balance;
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
  formatBulletLine,
  fitFontSize,
  splitThreeWords,
  cleanPublicWebsite,
  cleanPublicWhatsapp,
  extractFlyerData,
  renderLogoImg,
  renderBrandBadgeInline,
  renderBrandMark,
  wrapHtml
};
