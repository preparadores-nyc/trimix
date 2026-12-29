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

const PRODUCT_IMAGE_FRAME_MODES = [
  { id: 'framed', label: 'Con marco (grosor ajustable)' },
  { id: 'feathered', label: 'Sin marco (borde difuminado)' },
  { id: 'none', label: 'Sin marco (eliminación completa)' }
];

const PRODUCT_IMAGE_WRAP_MODES = [
  { id: 'tight', label: 'Ajuste estrecho (contenido pegado a la imagen)' },
  { id: 'front', label: 'Al frente (delante de los elementos)' }
];

const PRODUCT_IMAGE_SIZE_OPTIONS = [
  { id: 'compact', label: 'Compacta (26%)', storyPx: 280, feedPx: 240, pct: 26 },
  { id: 'medium', label: 'Mediana equilibrada (36%)', storyPx: 388, feedPx: 345, pct: 36 },
  { id: 'large', label: 'Grande protagonista (48%)', storyPx: 518, feedPx: 454, pct: 48 },
  { id: 'hero', label: 'Escaparate XL (60%)', storyPx: 648, feedPx: 540, pct: 60 }
];

// Mantener alias por compatibilidad con versiones anteriores, sin opciones de posición fijas
const PRODUCT_IMAGE_POSITION_OPTIONS = [];
const PRODUCT_IMAGE_FRAME_OPTIONS = PRODUCT_IMAGE_FRAME_MODES;

function normalizeProductImageConfig(raw = {}, base = {}, isStory = true) {
  const b = (base && typeof base === 'object') ? base : {};
  const r = (raw && typeof raw === 'object') ? raw : {};
  const merged = { ...b, ...r };

  // Migrar posición legada solo si todavía no existen posX/posY manuales
  let defaultPosX = 50;
  let defaultPosY = isStory ? 24 : 50;
  const legacyPos = String(merged.position || '');
  if (merged.posX === undefined && merged.posY === undefined && legacyPos) {
    if (legacyPos === 'top_center') { defaultPosX = 50; defaultPosY = isStory ? 22 : 24; }
    else if (legacyPos === 'bottom_feature') { defaultPosX = 50; defaultPosY = isStory ? 76 : 74; }
    else if (legacyPos === 'right_showcase') { defaultPosX = 74; defaultPosY = 50; }
    else if (legacyPos === 'left_showcase') { defaultPosX = 26; defaultPosY = 50; }
    else if (legacyPos === 'center_float') { defaultPosX = 50; defaultPosY = 48; }
  }

  let defaultSizePct = isStory ? 36 : 34;
  if (merged.sizePct === undefined && merged.size) {
    const foundSz = PRODUCT_IMAGE_SIZE_OPTIONS.find((o) => o.id === String(merged.size));
    if (foundSz) defaultSizePct = foundSz.pct;
  }

  let frameMode = String(merged.frameMode || '').toLowerCase();
  if (!['framed', 'feathered', 'none'].includes(frameMode)) {
    const legacyFrame = String(merged.frame || '').toLowerCase();
    if (legacyFrame === 'clean_cutout' || legacyFrame === 'none') frameMode = 'none';
    else if (legacyFrame === 'feathered') frameMode = 'feathered';
    else frameMode = 'framed';
  }

  const posXRaw = Number(merged.posX);
  const posYRaw = Number(merged.posY);
  const sizePctRaw = Number(merged.sizePct);
  const bwRaw = Number(merged.borderWidth);
  const brRaw = Number(merged.borderRadius);

  const posX = Number.isFinite(posXRaw) ? Math.max(8, Math.min(92, Math.round(posXRaw))) : defaultPosX;
  const posY = Number.isFinite(posYRaw) ? Math.max(10, Math.min(88, Math.round(posYRaw))) : defaultPosY;
  const sizePct = Number.isFinite(sizePctRaw) ? Math.max(16, Math.min(72, Math.round(sizePctRaw))) : defaultSizePct;
  const borderWidth = Number.isFinite(bwRaw) ? Math.max(0, Math.min(24, Math.round(bwRaw))) : 6;
  const borderRadius = Number.isFinite(brRaw) ? Math.max(0, Math.min(50, Math.round(brRaw))) : 20;
  const borderColor = /^#[0-9a-fA-F]{3,6}$/.test(String(merged.borderColor || '').trim())
    ? String(merged.borderColor).trim()
    : '#ffffff';
  const wrapMode = String(merged.wrapMode || '').toLowerCase() === 'front' ? 'front' : 'tight';

  return {
    posX,
    posY,
    sizePct,
    frameMode,
    wrapMode,
    borderWidth,
    borderRadius,
    borderColor
  };
}

function stripEmojis(str) {
  return String(str || '')
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\u200d\ufe0f]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function clampText(str, maxLen, keepEmoji = false) {
  const cleaned = keepEmoji ? String(str || '').replace(/\s+/g, ' ').trim() : stripEmojis(str);
  if (!cleaned || cleaned.length <= maxLen) return cleaned;

  // Regla absoluta: NUNCA cortar una palabra ni una oración a la mitad.
  // Conservamos tantas oraciones completas como quepan en maxLen; si la primera oración
  // completa excede maxLen, la conservamos entera para que el motor DOM auto-fit ajuste la tipografía.
  const sentences = cleaned.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [cleaned];
  let complete = '';
  for (const rawSent of sentences) {
    const sent = rawSent.trim();
    if (!sent) continue;
    const cand = complete ? `${complete} ${sent}` : sent;
    if (cand.length <= maxLen) {
      complete = cand;
    } else if (!complete) {
      complete = sent;
      break;
    } else {
      break;
    }
  }
  return complete.trim();
}

function formatBulletLine(b, descMax = 175) {
  const t = String(b?.title || '').trim();
  const desc = clampText(b?.desc || '', descMax);
  if (!desc) return esc(t);
  const tLow = t.toLowerCase().replace(/[.!?]+$/, '');
  const dLow = desc.toLowerCase().replace(/[.!?]+$/, '');
  if (!t || dLow === tLow || dLow.startsWith(tLow) || tLow.startsWith(dLow)) {
    return esc(desc.length >= t.length ? desc : t);
  }
  return `<strong>${esc(t)}</strong>: <span>${esc(desc)}</span>`;
}

/**
 * Renderiza el bloque editorial adaptado al enfoque elegido (Detalle, Paso a paso,
 * Beneficios, Precios/Ofertas, FAQ o Prueba social) + Indicaciones adicionales completas.
 * Sin tablas pesadas ni cortes a mitad de oración; compatible con el motor DOM auto-fit.
 */
function renderAnglePoints(d, {
  ink = '#ffffff',
  subInk = 'rgba(255,255,255,0.88)',
  accent = '#f472b6',
  divider = 'rgba(255,255,255,0.22)',
  fontSize = 19,
  maxItems = 3,
  compact = false,
  align = 'left'
} = {}) {
  const items = Array.isArray(d?.bullets) ? d.bullets.slice(0, maxItems) : [];
  const customNote = String(d?.customNote || '').trim();
  if (!items.length && !customNote) return '';

  const isSteps = d?.angleId === 'como_solicitar';
  const isFaq = d?.angleId === 'preguntas_frecuentes';
  const descLimit = compact ? 260 : 320;

  const rowsHtml = items.map((b, idx) => {
    const desc = clampText(b.desc || '', descLimit);
    const title = String(b.title || '').trim();
    const tLow = title.toLowerCase().replace(/[.!?]+$/, '');
    const dLow = desc.toLowerCase().replace(/[.!?]+$/, '');
    const redundant = !title || dLow === tLow || dLow.startsWith(tLow) || tLow.startsWith(dLow);

    if (isSteps) {
      const text = redundant ? esc(desc.length >= title.length ? desc : title) : `<strong style="color:${ink};">${esc(title)}:</strong> ${esc(desc)}`;
      return `<div class="af-item" style="display:flex;align-items:flex-start;gap:12px;font-size:${fontSize}px;line-height:1.34;color:${subInk};text-align:${align};">
        <span style="flex-shrink:0;font-weight:900;color:${accent};font-size:${Math.max(18, fontSize - 2)}px;margin-top:1px;">0${idx + 1}</span>
        <span>${text}</span>
      </div>`;
    }
    if (isFaq) {
      return `<div class="af-item" style="font-size:${fontSize}px;line-height:1.34;color:${subInk};text-align:${align};">
        <strong style="display:block;color:${ink};">${esc(title || 'Consulta clave')}</strong>
        <span>${esc(desc)}</span>
      </div>`;
    }
    const lineHtml = redundant
      ? esc(desc.length >= title.length ? desc : title)
      : `<strong style="color:${ink};">${esc(title)}:</strong> ${esc(desc)}`;
    return `<div class="af-item" style="display:flex;align-items:flex-start;gap:10px;font-size:${fontSize}px;line-height:1.34;color:${subInk};text-align:${align};">
      <span style="flex-shrink:0;color:${accent};font-weight:900;">—</span>
      <span>${lineHtml}</span>
    </div>`;
  }).join('');

  const noteHtml = customNote
    ? `<div class="af-note" style="margin-top:${compact ? 12 : 16}px;padding-left:16px;border-left:5px solid ${accent};font-size:${Math.max(22, fontSize)}px;line-height:1.34;font-weight:700;color:${ink};text-align:${align};">${esc(customNote)}</div>`
    : '';

  return `<div class="af-points" style="width:100%;margin-top:${compact ? 18 : 24}px;padding-top:${compact ? 16 : 20}px;border-top:2px solid ${divider};display:flex;flex-direction:column;gap:${compact ? 11 : 14}px;">
    ${rowsHtml}
    ${noteHtml}
  </div>`;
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
  const hWords = stripEmojis(headline || '').split(/\s+/).filter(Boolean);
  const aWords = stripEmojis(accent || '').split(/\s+/).filter(Boolean);
  // Si el titular ya tiene 3+ palabras (ej. "Certificado de Antecedentes" o "Paquete Premium de Arriendo"),
  // distribuir TODAS las palabras del titular en 3 líneas sin descartar ninguna palabra.
  const src = hWords.length >= 3 ? hWords : [...hWords, ...aWords];
  if (src.length >= 3) {
    const c1 = Math.ceil(src.length / 3);
    const c2 = Math.ceil((src.length - c1) / 2);
    return [
      src.slice(0, c1).join(' '),
      src.slice(c1, c1 + c2).join(' '),
      src.slice(c1 + c2).join(' ')
    ];
  }
  if (src.length === 2) return [src[0], src[1], fallbackC];
  if (src.length === 1) return [src[0], fallbackB, fallbackC];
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

function extractFlyerData({
  brand,
  topic,
  productOfTheDay = null,
  format = 'story',
  slideIndex = 0,
  logoDataUri = '',
  customTopic = '',
  productImageDataUri = '',
  productImageConfig = null,
  colorPaletteVariation = null
}) {
  const isStory = format !== 'feed';
  const W = 1080;
  const H = isStory ? 1920 : 1080; // Post cuadrado 1:1 (1080x1080) e Historia vertical 9:16 (1080x1920)
  const fsc = (brand?.flyerStyleConfig && typeof brand.flyerStyleConfig === 'object') ? brand.flyerStyleConfig : {};
  const logoVariant = ['auto', 'light', 'dark', 'none'].includes(String(fsc.logoVariant || '').toLowerCase())
    ? String(fsc.logoVariant).toLowerCase()
    : 'auto';
  const rawLogoScale = Number(fsc.logoScale);
  const logoScale = Number.isFinite(rawLogoScale) ? Math.max(0.6, Math.min(1.8, rawLogoScale)) : 1.0;
  const rawFontScale = Number(fsc.fontScale);
  const fontScale = Number.isFinite(rawFontScale) ? Math.max(0.75, Math.min(1.45, rawFontScale)) : 1.0;
  const clampTxtScale = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0.55, Math.min(1.85, Math.round(n * 100) / 100)) : 1.0;
  };
  const rawTs = (fsc.textSizes && typeof fsc.textSizes === 'object') ? fsc.textSizes : {};
  const textSizes = {
    brand: clampTxtScale(rawTs.brand),
    tag: clampTxtScale(rawTs.tag),
    title: clampTxtScale(rawTs.title),
    accent: clampTxtScale(rawTs.accent),
    price: clampTxtScale(rawTs.price),
    detail: clampTxtScale(rawTs.detail),
    points: clampTxtScale(rawTs.points),
    bubble: clampTxtScale(rawTs.bubble),
    cta: clampTxtScale(rawTs.cta),
    footer: clampTxtScale(rawTs.footer)
  };
  const baseProdImgCfg = (fsc.productImageConfig && typeof fsc.productImageConfig === 'object') ? fsc.productImageConfig : {};
  const overrideProdImgCfg = (productImageConfig && typeof productImageConfig === 'object')
    ? productImageConfig
    : ((topic?.productImageConfig && typeof topic.productImageConfig === 'object')
      ? topic.productImageConfig
      : ((productOfTheDay?.imageConfig && typeof productOfTheDay.imageConfig === 'object') ? productOfTheDay.imageConfig : {}));
  const resolvedProductImageConfig = normalizeProductImageConfig(overrideProdImgCfg, baseProdImgCfg, isStory);

  const brandName = clampText(brand?.name || 'Tu Marca', 52);
  const igHandle = clampText(brand?.deepProfile?.instagramUsername || brand?.credentials?.instagram?.oauthUsername || '', 36);
  const whatsapp = clampText(cleanPublicWhatsapp(brand?.whatsapp || ''), 28);
  const realWebsite = cleanPublicWebsite(topic?.ctaUrl || productOfTheDay?.ctaUrl || brand?.website || brand?.deepProfile?.discoveredWebsite || '');
  const website = realWebsite || igHandle || whatsapp || brandName;
  const price = clampText(productOfTheDay?.price || topic?.productPrice || '', 72);
  const priceShortRaw = price.replace(/\s*cat[aá]logo\s*\/.*$/i, '').replace(/\s*p[aá]gina\s+individual/i, '').trim() || price;
  const priceTokenMatch = priceShortRaw.match(/\$\s?\d{1,3}(?:[.,]\d{3})+(?:\s*CLP)?|\$\s?\d[\d.,]*|\d+%\s*OFF/i);
  const priceShort = priceShortRaw.length <= 22 ? priceShortRaw : (priceTokenMatch ? priceTokenMatch[0].trim() : priceShortRaw);

  const productName = clampText(
    productOfTheDay?.name || topic?.productName || customTopic || topic?.headline || brandName,
    84
  );

  let headline = stripEmojis(topic?.headline || customTopic || productOfTheDay?.name || brandName);
  let accent = stripEmojis(topic?.accent || '');

  if (customTopic && headline.length > 36) {
    const sepMatch = headline.match(/^(.{8,36}?)\s*(?:—|–|:|\||-)\s*(.{6,})$/);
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
  headline = clampText(headline, 84);
  accent = clampText(accent || (priceShort || 'Disponible hoy'), 76);

  const angleId = String(topic?.angleId || 'detallar_pedido').trim();
  const angleLabel = clampText(topic?.angleLabel || 'DETALLE DEL PRODUCTO', 44);
  const customNote = clampText(topic?.customNote || brand?.contentCustomPrompt || '', 340);

  const tag = clampText(
    topic?.tag || (isStory ? `DESTACADO · ${brandName}` : `OFERTA · ${brandName}`),
    68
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
    isStory ? 420 : 340
  );

  const rawCards = Array.isArray(topic?.cards) && topic.cards.length
    ? topic.cards
    : (Array.isArray(productOfTheDay?.features) && productOfTheDay.features.length
      ? productOfTheDay.features.map((f, idx) => ({ title: `Detalle ${idx + 1}`, desc: clampText(f, 260), tag: `0${idx + 1}` }))
      : [
          { title: productName, desc: detail, tag: '01' },
          { title: priceShort ? `Valor ${priceShort}` : `Respaldo ${brandName}`, desc: `Atención directa de ${brandName}.`, tag: '02' },
          { title: 'Contacto directo', desc: website, tag: '03' }
        ]);

  const detailNorm = detail.toLowerCase();
  const seenBullets = new Set();
  const bullets = [];
  for (const c of rawCards) {
    const title = clampText(c.title || '', 96);
    const desc = clampText(c.desc || '', 280);
    const key = `${title.toLowerCase()}|${desc.toLowerCase()}`;
    if (!title && !desc) continue;
    if (seenBullets.has(key)) continue;
    // Evitar repetir en bullet exactamente el mismo párrafo que ya está en detail (salvo en FAQ / Paso a paso)
    if (angleId !== 'como_solicitar' && angleId !== 'preguntas_frecuentes' && desc && desc.length > 28 && detailNorm.includes(desc.toLowerCase()) && rawCards.length > 2) {
      continue;
    }
    seenBullets.add(key);
    bullets.push({
      title,
      desc,
      tag: clampText(c.tag || '', 22),
      time: clampText(c.time || 'HOY', 22)
    });
    if (bullets.length >= 4) break;
  }
  if (!bullets.length && rawCards.length) {
    for (const c of rawCards.slice(0, 3)) {
      bullets.push({
        title: clampText(c.title || '', 96),
        desc: clampText(c.desc || '', 280),
        tag: clampText(c.tag || '', 22),
        time: clampText(c.time || 'HOY', 22)
      });
    }
  }

  const realBenefits = Array.isArray(productOfTheDay?.benefits) ? productOfTheDay.benefits.filter(Boolean) : [];
  const realFeatures = Array.isArray(productOfTheDay?.features) ? productOfTheDay.features.filter(Boolean) : [];
  const allProductNames = (Array.isArray(brand?.products) ? brand.products : [])
    .map((p) => clampText(p?.name || '', 36))
    .filter(Boolean);

  const painPoints = [
    clampText(topic?.painPill || 'Demoras al cotizar', 44),
    'Información poco clara',
    'Falta de seguimiento',
    'Perder tiempo buscando'
  ];
  const winCandidates = [
    bullets[0]?.title || realFeatures[0] || productName,
    bullets[1]?.title || realBenefits[0] || `Respaldo ${brandName}`,
    bullets[2]?.title || realBenefits[1] || (priceShort ? `Valor ${priceShort}` : 'Atención directa'),
    bullets[3]?.title || (priceShort ? `Valor claro: ${priceShort}` : '') || realBenefits[2] || 'Entrega ágil hoy',
    `Respaldo ${brandName}`,
    'Proceso 100% online',
    'Atención directa hoy'
  ];
  const winPoints = [];
  const seenWin = new Set();
  for (const cand of winCandidates) {
    const clean = clampText(cand, 44);
    const k = clean.toLowerCase();
    if (!clean || seenWin.has(k)) continue;
    seenWin.add(k);
    winPoints.push(clean);
    if (winPoints.length >= 4) break;
  }

  const painUser = clampText(topic?.painUser || '@cliente_esperando', 28);
  const painMsg = clampText(topic?.painMsg || `Llevo horas buscando ${productName} y nadie me responde claro.`, 160);
  const painPill = clampText(topic?.painPill || 'Sin solución · horas de espera', 56);
  const winUser = clampText(topic?.winUser || '@cliente_feliz', 28);
  const winMsg = clampText(topic?.winMsg || `Qué rápido y profesional fue pedir ${productName} en ${brandName}.`, 160);

  const cta = clampText(topic?.ctaLabel || 'SOLICITAR AHORA', 30);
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
    igHandle,
    productName,
    allProductNames,
    website,
    hasRealWebsite: Boolean(realWebsite),
    whatsapp,
    price,
    priceShort,
    angleId,
    angleLabel,
    customNote,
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
    logoDataUri: logoVariant === 'none' ? '' : String(logoDataUri || '').trim(),
    logoVariant,
    logoScale,
    fontScale,
    textSizes,
    productImageDataUri: String(productImageDataUri || '').trim(),
    productImageConfig: resolvedProductImageConfig,
    colorPaletteVariation: (colorPaletteVariation && typeof colorPaletteVariation === 'object') ? colorPaletteVariation : null,
    year,
    dayNum,
    monthNum,
    dateBadge
  };
}

function renderLogoImg(d, { size = 44, radius = 12, pad = 3, bg = 'rgba(255,255,255,0.14)', border = '1px solid rgba(255,255,255,0.28)' } = {}) {
  if (!d?.logoDataUri || d?.logoVariant === 'none') return '';
  const sc = Number.isFinite(Number(d?.logoScale)) ? Number(d.logoScale) : 1.0;
  const effSize = Math.max(24, Math.round(size * sc));
  return `<img class="trimix-brand-logo" data-preserve-color="1" src="${esc(d.logoDataUri)}" alt="${esc(d.brandName)}" style="width:${effSize}px;height:${effSize}px;border-radius:${Math.round(radius * sc)}px;object-fit:contain;background:${bg};padding:${pad}px;border:${border};flex-shrink:0;vertical-align:middle;" />`;
}

function renderBrandBadgeInline(d, { size = 42, fontSize = 22, color = '#ffffff', light = true, letterSpacing = '0.12em', uppercase = true } = {}) {
  const logo = d?.logoDataUri && d?.logoVariant !== 'none'
    ? renderLogoImg(d, {
        size,
        radius: Math.round(size * 0.24),
        pad: 4,
        bg: light ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.06)',
        border: light ? '1px solid rgba(255,255,255,0.32)' : '1px solid rgba(15,23,42,0.14)'
      })
    : '';
  return `<span data-text-role="brand" style="display:inline-flex;align-items:center;justify-content:center;gap:12px;">${logo}<span data-text-role="brand" style="font-size:${fontSize}px;font-weight:800;letter-spacing:${letterSpacing};${uppercase ? 'text-transform:uppercase;' : ''}color:${color};">${esc(d.brandName)}</span></span>`;
}

function renderBrandMark(d, { light = true, size = 46, showBox = false } = {}) {
  const color = light ? '#ffffff' : '#0f172a';
  const sc = Number.isFinite(Number(d?.logoScale)) ? Number(d.logoScale) : 1.0;
  const effSize = Math.max(26, Math.round(size * sc));
  const textPx = Math.max(18, Math.round(size * 0.50 * Math.min(1.25, Math.max(0.85, sc))));
  if (d?.logoVariant === 'none') {
    return `<div data-text-role="brand" style="display:inline-flex;align-items:center;gap:10px;">
      <span data-text-role="brand" style="font-weight:800;font-size:${textPx}px;letter-spacing:0.05em;color:${color};">${esc(d.brandName)}</span>
    </div>`;
  }
  if (d.logoDataUri) {
    return `<div data-text-role="brand" style="display:inline-flex;align-items:center;gap:12px;">
      <img class="trimix-brand-logo" data-preserve-color="1" src="${esc(d.logoDataUri)}" alt="${esc(d.brandName)}" style="width:${effSize}px;height:${effSize}px;border-radius:${Math.round(effSize * 0.24)}px;object-fit:contain;${showBox ? `background:${light ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.06)'};padding:4px;` : ''}" />
      <span data-text-role="brand" style="font-weight:800;font-size:${textPx}px;letter-spacing:0.05em;color:${color};">${esc(d.brandName)}</span>
    </div>`;
  }
  return `<div data-text-role="brand" style="display:inline-flex;align-items:center;gap:12px;">
    <span data-preserve-color="1" style="width:${effSize}px;height:${effSize}px;border-radius:${Math.round(effSize * 0.26)}px;background:linear-gradient(135deg,#ec4899,#6366f1);color:#fff;font-weight:900;font-size:${Math.round(effSize * 0.52)}px;display:inline-flex;align-items:center;justify-content:center;">${esc(d.brandName.charAt(0).toUpperCase())}</span>
    <span data-text-role="brand" style="font-weight:800;font-size:${textPx}px;letter-spacing:0.05em;color:${color};">${esc(d.brandName)}</span>
  </div>`;
}

function buildAutoFitRuntimeScript(fontScale = 1.0, textSizes = null) {
  const safeFs = Number.isFinite(Number(fontScale)) ? Math.max(0.65, Math.min(1.65, Number(fontScale))) : 1.0;
  const ts = (textSizes && typeof textSizes === 'object') ? textSizes : {};
  const clampTs = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0.55, Math.min(1.85, Math.round(n * 100) / 100)) : 1.0;
  };
  const safeTs = {
    brand: clampTs(ts.brand),
    tag: clampTs(ts.tag),
    title: clampTs(ts.title),
    accent: clampTs(ts.accent),
    price: clampTs(ts.price),
    detail: clampTs(ts.detail),
    points: clampTs(ts.points),
    bubble: clampTs(ts.bubble),
    cta: clampTs(ts.cta),
    footer: clampTs(ts.footer)
  };
  return `<script>
(function(){
  var USER_FONT_SCALE = ${safeFs};
  var USER_TEXT_SIZES = ${JSON.stringify(safeTs)};
  var USER_LOGO_SCALE = 1.0;
  function classifyTextRole(el, fs, canvasH) {
    var explicit = el.getAttribute && el.getAttribute('data-text-role');
    if (explicit) return explicit;
    var pRole = el.closest && el.closest('[data-text-role]');
    if (pRole && pRole.getAttribute('data-text-role')) return pRole.getAttribute('data-text-role');
    var chain = '';
    var cur = el;
    for (var depth = 0; cur && depth < 3; depth++) {
      if (cur.className && typeof cur.className === 'string') chain += ' ' + cur.className.toLowerCase();
      if (cur.tagName) chain += ' ' + cur.tagName.toLowerCase();
      cur = cur.parentElement;
    }
    var txt = (el.textContent || '').trim();
    var rect = el.getBoundingClientRect ? el.getBoundingClientRect() : { top: 0, bottom: 0 };
    var relY = canvasH > 0 ? (rect.top / canvasH) : 0.5;
    if (/\\b(brand|brand-name|logo-txt|top-brand|mark-name|hdr-brand)\\b/.test(chain)) return 'brand';
    if (/\\b(price|precio|offer-num|valor|cost|monto|discount|promo-num)\\b/.test(chain) || (/^\\$\\s?\\d|\\d+%\\s*off/i.test(txt) && txt.length <= 28)) return 'price';
    if (/\\b(foot|footer|web|domain|contact|whatsapp|url|handle|bottom-url)\\b/.test(chain) || (relY >= 0.86 && (/\\.[a-z]{2,}|\\+56|@|whatsapp/i.test(txt)))) return 'footer';
    if (/\\b(cta|btn|button|action|pill-cta)\\b/.test(chain)) return 'cta';
    if (/\\b(bubble|chat|msg|pain|win|versus|vs-row|vs-col|cmp|quote-card|review|social-card|sign-txt)\\b/.test(chain)) return 'bubble';
    if (/\\b(af-item|af-points|af-note|pt-|chk-|bullet|step-|card-item|feat|li|list|check-item|item-row)\\b/.test(chain)) return 'points';
    if (/\\b(tag|kicker|eyebrow|pill-top|badge|cat-badge|date-badge|top-pill|chip)\\b/.test(chain) || (relY <= 0.16 && fs <= 28 && txt.length <= 42)) return 'tag';
    if (/\\b(accent|sub-h|subtitle|ruby-accent|hero-acc|frost-a|emboss-a|h-grad|head-light|big-white-2)\\b/.test(chain)) return 'accent';
    if (/\\b(detail|desc|body|copy|summary|quote|sub-text|p-|lead|intro)\\b/.test(chain)) return 'detail';
    if (/\\b(h1|h2|hero|title|headline|big-white|emboss-h|frost-h|bolt-headline|head-bold|tower|h-black|hero-big)\\b/.test(chain) || fs >= 48) return 'title';
    if (relY <= 0.12 && fs <= 34) return 'brand';
    if (relY >= 0.88) return 'footer';
    if (fs >= 32) return 'accent';
    if (fs >= 21) return 'detail';
    return 'points';
  }
  function captureBaseMetrics() {
    var canvas = document.querySelector('.canvas');
    if (!canvas) return;
    var canvasH = canvas.clientHeight || 1920;
    var els = canvas.querySelectorAll('h1, h2, h3, h4, p, div, span, strong, small, li, a, b, em, button');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.dataset.baseFs) continue;
      var hasDirectText = false;
      for (var c = 0; c < el.childNodes.length; c++) {
        if (el.childNodes[c].nodeType === 3 && el.childNodes[c].nodeValue.trim().length > 0) {
          hasDirectText = true; break;
        }
      }
      if (!hasDirectText) continue;
      var cs = window.getComputedStyle(el);
      var fs = parseFloat(cs.fontSize);
      if (fs && fs >= 10) {
        el.dataset.baseFs = String(fs);
        el.dataset.resolvedRole = classifyTextRole(el, fs, canvasH);
      }
    }
    var logos = canvas.querySelectorAll('img.trimix-brand-logo');
    for (var j = 0; j < logos.length; j++) {
      var lg = logos[j];
      if (!lg.dataset.baseW) {
        var lcs = window.getComputedStyle(lg);
        lg.dataset.baseW = String(parseFloat(lcs.width) || 46);
        lg.dataset.baseH = String(parseFloat(lcs.height) || 46);
      }
    }
  }
  function hasExplicitUserScaling() {
    if (Math.abs(USER_FONT_SCALE - 1) >= 0.02) return true;
    var keys = Object.keys(USER_TEXT_SIZES);
    for (var i = 0; i < keys.length; i++) {
      if (Math.abs((USER_TEXT_SIZES[keys[i]] || 1) - 1) >= 0.02) return true;
    }
    return false;
  }
  function applyUserFontScale() {
    captureBaseMetrics();
    var canvas = document.querySelector('.canvas');
    if (!canvas) return;
    var els = canvas.querySelectorAll('[data-base-fs]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var baseFs = parseFloat(el.dataset.baseFs);
      if (!baseFs) continue;
      var role = el.dataset.resolvedRole || 'detail';
      var roleMult = USER_TEXT_SIZES[role] || 1.0;
      var combined = Math.max(0.50, Math.min(2.15, USER_FONT_SCALE * roleMult));
      el.style.fontSize = Math.max(11, Math.round(baseFs * combined * 10) / 10) + 'px';
    }
    if (Math.abs(USER_LOGO_SCALE - 1) >= 0.02) {
      var logos = canvas.querySelectorAll('img.trimix-brand-logo[data-base-w]');
      for (var j = 0; j < logos.length; j++) {
        var lg = logos[j];
        var bw = parseFloat(lg.dataset.baseW) || 46;
        var bh = parseFloat(lg.dataset.baseH) || 46;
        lg.style.width = Math.max(20, Math.round(bw * USER_LOGO_SCALE)) + 'px';
        lg.style.height = Math.max(20, Math.round(bh * USER_LOGO_SCALE)) + 'px';
      }
    }
  }
  function resetPhotoLayoutAdaptations() {
    var adapted = document.querySelectorAll('[data-trimix-photo-adapted="1"]');
    for (var i = 0; i < adapted.length; i++) {
      var el = adapted[i];
      el.style.paddingTop = el.dataset.origPadTop || '';
      el.style.paddingBottom = el.dataset.origPadBottom || '';
      el.style.paddingLeft = el.dataset.origPadLeft || '';
      el.style.paddingRight = el.dataset.origPadRight || '';
      el.style.marginTop = el.dataset.origMarTop || '';
      el.style.marginLeft = el.dataset.origMarLeft || '';
      el.style.maxWidth = el.dataset.origMaxWidth || '';
      el.style.transform = el.dataset.origTransform || '';
      el.style.justifyContent = el.dataset.origJustify || '';
      el.style.rowGap = el.dataset.origRowGap || '';
      el.removeAttribute('data-trimix-photo-adapted');
    }
  }
  function saveOrigLayout(el) {
    if (el.getAttribute('data-trimix-photo-adapted') === '1') return;
    el.dataset.origPadTop = el.style.paddingTop || '';
    el.dataset.origPadBottom = el.style.paddingBottom || '';
    el.dataset.origPadLeft = el.style.paddingLeft || '';
    el.dataset.origPadRight = el.style.paddingRight || '';
    el.dataset.origMarTop = el.style.marginTop || '';
    el.dataset.origMarLeft = el.style.marginLeft || '';
    el.dataset.origMaxWidth = el.style.maxWidth || '';
    el.dataset.origTransform = el.style.transform || '';
    el.dataset.origJustify = el.style.justifyContent || '';
    el.dataset.origRowGap = el.style.rowGap || '';
    el.setAttribute('data-trimix-photo-adapted', '1');
  }
  function rectsOverlap(a, b, margin) {
    var m = margin || 0;
    return !(a.right + m <= b.left || a.left - m >= b.right || a.bottom + m <= b.top || a.top - m >= b.bottom);
  }
  function adaptLayoutToProductPhoto() {
    resetPhotoLayoutAdaptations();
    var canvas = document.querySelector('.canvas');
    var photoWrap = document.querySelector('.trimix-product-photo-wrap');
    if (!canvas || !photoWrap) return;
    var wrapMode = photoWrap.getAttribute('data-wrap-mode') || 'tight';
    if (wrapMode === 'front') {
      // Modo "Al frente": colocar la imagen por delante de los elementos sin mover el diseño
      photoWrap.style.zIndex = '65';
      return;
    }
    photoWrap.style.zIndex = '24';
    var cr = canvas.getBoundingClientRect();
    var W = cr.width || 1080;
    var H = cr.height || 1920;
    var pr = photoWrap.getBoundingClientRect();
    if (pr.width < 10 || pr.height < 10) return;

    var pLeft = pr.left - cr.left;
    var pTop = pr.top - cr.top;
    var pRight = pr.right - cr.left;
    var pBottom = pr.bottom - cr.top;
    var pCx = (pLeft + pRight) / 2;
    var pCy = (pTop + pBottom) / 2;
    var relX = pCx / W;
    var relY = pCy / H;
    // Ajuste estrecho: margen mínimo ultra-pegado (8px) para optimización máxima del espacio
    var GAP = 8;

    // 1. Adaptar contenedores de flujo principales ([data-autofit], main, .content, .body, .wrap, .inner, .card-wrap)
    var primaryContainers = canvas.querySelectorAll('[data-autofit], main, .content, .body, .wrap, .inner, .stack, .hero-wrap, .center-col, .main-col');
    var adaptedPrimary = false;
    for (var i = 0; i < primaryContainers.length; i++) {
      var fn = primaryContainers[i];
      if (fn.closest && fn.closest('.trimix-product-photo-wrap')) continue;
      if (fn.contains(photoWrap)) continue;
      var fr = fn.getBoundingClientRect();
      var fBox = { left: fr.left - cr.left, top: fr.top - cr.top, right: fr.right - cr.left, bottom: fr.bottom - cr.top };
      var pBox = { left: pLeft, top: pTop, right: pRight, bottom: pBottom };
      if (!rectsOverlap(pBox, fBox, 4)) continue;
      saveOrigLayout(fn);
      adaptedPrimary = true;

      var freeLeft = pLeft;
      var freeRight = W - pRight;
      var freeTop = pTop;
      var freeBottom = H - pBottom;
      var cs = window.getComputedStyle(fn);
      var curPT = parseFloat(cs.paddingTop) || 0;
      var curPB = parseFloat(cs.paddingBottom) || 0;
      var curPL = parseFloat(cs.paddingLeft) || 0;
      var curPR = parseFloat(cs.paddingRight) || 0;
      var curRowGap = parseFloat(cs.rowGap) || 0;
      if (curRowGap > 14) {
        fn.style.rowGap = Math.max(10, Math.round(curRowGap * 0.72)) + 'px';
      }

      if (relY <= 0.42 && (pRight - pLeft) >= W * 0.34) {
        var neededTop = Math.max(curPT, Math.round(pBottom - fBox.top + GAP));
        fn.style.paddingTop = neededTop + 'px';
        fn.style.justifyContent = 'flex-start';
      } else if (relY >= 0.62 && (pRight - pLeft) >= W * 0.34) {
        var neededBottom = Math.max(curPB, Math.round(fBox.bottom - pTop + GAP));
        fn.style.paddingBottom = neededBottom + 'px';
        fn.style.justifyContent = 'flex-start';
      } else if (relX < 0.45 && freeRight >= 240) {
        var neededLeft = Math.max(curPL, Math.round(pRight - fBox.left + GAP));
        fn.style.paddingLeft = neededLeft + 'px';
      } else if (relX > 0.55 && freeLeft >= 240) {
        var neededRight = Math.max(curPR, Math.round(fBox.right - pLeft + GAP));
        fn.style.paddingRight = neededRight + 'px';
      } else if (freeBottom >= freeTop) {
        var pushD = Math.max(curPT, Math.round(pBottom - fBox.top + GAP));
        fn.style.paddingTop = pushD + 'px';
        fn.style.justifyContent = 'flex-start';
      } else {
        var pushU = Math.max(curPB, Math.round(fBox.bottom - pTop + GAP));
        fn.style.paddingBottom = pushU + 'px';
        fn.style.justifyContent = 'flex-start';
      }
    }

    // 2. Segunda pasada de protección sobre bloques directos de texto/tarjetas/CTA que aún toquen la foto
    var directBlocks = Array.prototype.slice.call(canvas.children).filter(function(ch) {
      if (ch === photoWrap) return false;
      var tag = (ch.tagName || '').toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CANVAS' || tag === 'SVG') return false;
      if (ch.classList && (ch.classList.contains('layer-3d') || ch.classList.contains('bg') || ch.classList.contains('bg-glow') || ch.classList.contains('orb'))) return false;
      return (ch.textContent || '').trim().length > 0;
    });
    var pBox2 = { left: pLeft, top: pTop, right: pRight, bottom: pBottom };

    for (var j = 0; j < directBlocks.length; j++) {
      var blk = directBlocks[j];
      if (blk.getAttribute('data-trimix-photo-adapted') === '1') continue;
      var br = blk.getBoundingClientRect();
      // Si es un wrapper de pantalla completa, inspeccionar sus hijos directos con texto
      if (br.width > W * 0.85 && br.height > H * 0.72) {
        var innerKids = Array.prototype.slice.call(blk.children);
        for (var m = 0; m < innerKids.length; m++) {
          var kid = innerKids[m];
          if (kid === photoWrap || kid.contains(photoWrap)) continue;
          if ((kid.textContent || '').trim().length === 0) continue;
          var kr = kid.getBoundingClientRect();
          var kBox = { left: kr.left - cr.left, top: kr.top - cr.top, right: kr.right - cr.left, bottom: kr.bottom - cr.top };
          if (!rectsOverlap(pBox2, kBox, 10)) continue;
          saveOrigLayout(kid);
          var kCy = (kBox.top + kBox.bottom) / 2;
          if (relX < 0.44 && (W - pRight) >= 260) {
            kid.style.marginLeft = Math.max(0, Math.round(pRight - kBox.left + GAP)) + 'px';
            kid.style.maxWidth = Math.max(220, Math.round(W - pRight - GAP * 2)) + 'px';
          } else if (relX > 0.56 && pLeft >= 260) {
            kid.style.maxWidth = Math.max(220, Math.round(pLeft - kBox.left - GAP)) + 'px';
          } else if (kCy < pCy && pTop >= 120) {
            var dyUp = Math.round(kBox.bottom - pTop + GAP);
            if (dyUp > 0) kid.style.transform = 'translateY(-' + Math.min(dyUp, Math.max(0, Math.round(kBox.top - 24))) + 'px)';
          } else {
            var dyDown = Math.round(pBottom - kBox.top + GAP);
            if (dyDown > 0) kid.style.marginTop = dyDown + 'px';
          }
        }
        continue;
      }
      var bBox = { left: br.left - cr.left, top: br.top - cr.top, right: br.right - cr.left, bottom: br.bottom - cr.top };
      if (!rectsOverlap(pBox2, bBox, 10)) continue;
      saveOrigLayout(blk);
      var bCy = (bBox.top + bBox.bottom) / 2;
      if (relX < 0.44 && (W - pRight) >= 260) {
        blk.style.marginLeft = Math.max(0, Math.round(pRight - bBox.left + GAP)) + 'px';
        blk.style.maxWidth = Math.max(220, Math.round(W - pRight - GAP * 2)) + 'px';
      } else if (relX > 0.56 && pLeft >= 260) {
        blk.style.maxWidth = Math.max(220, Math.round(pLeft - bBox.left - GAP)) + 'px';
      } else if (bCy < pCy) {
        var shiftUp = Math.min(Math.round(bBox.bottom - pTop + GAP), Math.max(0, Math.round(bBox.top - 24)));
        if (shiftUp > 0) blk.style.transform = 'translateY(-' + shiftUp + 'px)';
      } else {
        var shiftDown = Math.min(Math.round(pBottom - bBox.top + GAP), Math.max(0, Math.round(H - bBox.bottom - 24)));
        if (shiftDown > 0) blk.style.transform = 'translateY(' + shiftDown + 'px)';
      }
    }
    if (!adaptedPrimary) {
      // Garantizar z-index adecuado para que texto crítico nunca quede sepultado
      photoWrap.style.zIndex = '18';
    }
  }
  function applyLiveProductImageConfig(pic) {
    var wrap = document.querySelector('.trimix-product-photo-wrap');
    if (!wrap || !pic || typeof pic !== 'object') return;
    var canvas = document.querySelector('.canvas');
    var W = (canvas && canvas.clientWidth) || 1080;
    var H = (canvas && canvas.clientHeight) || 1920;
    var posX = Math.max(8, Math.min(92, Number(pic.posX != null ? pic.posX : 50)));
    var posY = Math.max(10, Math.min(88, Number(pic.posY != null ? pic.posY : 24)));
    var sizePct = Math.max(16, Math.min(72, Number(pic.sizePct != null ? pic.sizePct : 36)));
    var frameMode = ['framed', 'feathered', 'none'].indexOf(String(pic.frameMode || '')) >= 0 ? String(pic.frameMode) : 'framed';
    var wrapMode = String(pic.wrapMode || '') === 'front' ? 'front' : 'tight';
    var borderWidth = Math.max(0, Math.min(24, Number(pic.borderWidth != null ? pic.borderWidth : 6)));
    var borderRadius = Math.max(0, Math.min(50, Number(pic.borderRadius != null ? pic.borderRadius : 20)));
    var borderColor = String(pic.borderColor || '#ffffff');
    var boxW = Math.round((W * sizePct) / 100);
    var boxH = Math.min(Math.round(H * 0.48), boxW);
    wrap.setAttribute('data-wrap-mode', wrapMode);
    wrap.style.left = posX + '%';
    wrap.style.top = posY + '%';
    wrap.style.transform = 'translate(-50%, -50%)';
    wrap.style.width = boxW + 'px';
    wrap.style.height = boxH + 'px';
    wrap.style.zIndex = wrapMode === 'front' ? '65' : '24';
    var frameBox = wrap.querySelector('.trimix-photo-frame-box');
    var img = wrap.querySelector('img.trimix-product-photo');
    if (frameBox && img) {
      var radPx = borderRadius >= 50 ? '50%' : Math.round((Math.min(boxW, boxH) * borderRadius) / 100) + 'px';
      if (frameMode === 'none') {
        frameBox.style.border = 'none';
        frameBox.style.padding = '0';
        frameBox.style.background = 'transparent';
        frameBox.style.boxShadow = 'none';
        frameBox.style.borderRadius = radPx;
        img.style.webkitMaskImage = 'none';
        img.style.maskImage = 'none';
        img.style.borderRadius = radPx;
        img.style.objectFit = 'contain';
        img.style.background = 'transparent';
      } else if (frameMode === 'feathered') {
        frameBox.style.border = 'none';
        frameBox.style.padding = '0';
        frameBox.style.background = 'transparent';
        frameBox.style.boxShadow = 'none';
        frameBox.style.borderRadius = '0';
        var featherMask = 'radial-gradient(ellipse 68% 68% at 50% 50%, #000 52%, rgba(0,0,0,0.72) 72%, rgba(0,0,0,0.22) 88%, transparent 100%)';
        img.style.webkitMaskImage = featherMask;
        img.style.maskImage = featherMask;
        img.style.borderRadius = '0';
        img.style.objectFit = 'cover';
        img.style.background = 'transparent';
      } else {
        frameBox.style.border = borderWidth + 'px solid ' + borderColor;
        frameBox.style.padding = '0';
        frameBox.style.background = 'rgba(255,255,255,0.08)';
        frameBox.style.boxShadow = '0 22px 48px rgba(0,0,0,0.34)';
        frameBox.style.borderRadius = radPx;
        img.style.webkitMaskImage = 'none';
        img.style.maskImage = 'none';
        img.style.borderRadius = 'inherit';
        img.style.objectFit = 'cover';
        img.style.background = 'rgba(255,255,255,0.92)';
      }
    }
    adaptLayoutToProductPhoto();
  }
  function runAutoFit(skipShrinkForUser) {
    applyUserFontScale();
    adaptLayoutToProductPhoto();
    var userTouched = skipShrinkForUser || hasExplicitUserScaling();
    var nodes = document.querySelectorAll('[data-autofit]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var maxH = Number(el.getAttribute('data-autofit-maxh') || 0);
      // Si el cliente agrandó textos manualmente, darle más holgura vertical para que SÍ se note el aumento
      var allowance = userTouched ? 1.24 : 1.0;
      var scale = 1;
      for (var step = 0; step < (userTouched ? 10 : 24); step++) {
        var limitH = (maxH > 0 ? maxH : el.clientHeight) * allowance;
        var limitW = el.clientWidth;
        var overflowY = limitH > 0 && (el.scrollHeight > limitH + 6);
        var overflowX = limitW > 0 && (el.scrollWidth > limitW + 6);
        if (!overflowY && !overflowX) break;
        scale = Math.max(userTouched ? 0.80 : 0.54, scale * 0.95);
        var kids = el.querySelectorAll('div, p, span, strong, small, li');
        for (var k = 0; k < kids.length; k++) {
          var child = kids[k];
          var curFs = parseFloat(window.getComputedStyle(child).fontSize) || 24;
          var nextFs = Math.max(15, Math.round(curFs * 0.95 * 10) / 10);
          child.style.fontSize = nextFs + 'px';
        }
      }
    }
    window.__TRIMIX_FIT_READY__ = true;
  }
  window.addEventListener('message', function(ev) {
    var msg = ev && ev.data;
    if (!msg || msg.type !== 'trimix-live-style') return;
    if (typeof msg.fontScale === 'number') USER_FONT_SCALE = Math.max(0.65, Math.min(1.65, msg.fontScale));
    if (msg.textSizes && typeof msg.textSizes === 'object') {
      Object.keys(USER_TEXT_SIZES).forEach(function(k) {
        if (typeof msg.textSizes[k] === 'number') {
          USER_TEXT_SIZES[k] = Math.max(0.55, Math.min(1.85, msg.textSizes[k]));
        }
      });
    }
    if (typeof msg.logoScale === 'number') {
      USER_LOGO_SCALE = Math.max(0.6, Math.min(1.8, msg.logoScale));
    }
    applyUserFontScale();
    if (msg.productImageConfig && typeof msg.productImageConfig === 'object') {
      applyLiveProductImageConfig(msg.productImageConfig);
    }
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function(){ requestAnimationFrame(function(){ runAutoFit(false); }); }).catch(function(){ runAutoFit(false); });
  } else {
    requestAnimationFrame(function(){ runAutoFit(false); });
  }
})();
</script>`;
}

function renderProductPhotoShowcaseHtml(d) {
  if (!d?.productImageDataUri) return '';
  const isStory = Boolean(d.isStory);
  const cfg = normalizeProductImageConfig(d.productImageConfig, {}, isStory);
  const W = d.W || 1080;
  const H = d.H || (isStory ? 1920 : 1080);

  const boxW = Math.round((W * cfg.sizePct) / 100);
  const boxH = Math.min(Math.round(H * 0.48), boxW);
  const radCss = cfg.borderRadius >= 50
    ? '50%'
    : `${Math.round((Math.min(boxW, boxH) * cfg.borderRadius) / 100)}px`;

  let frameBoxStyle = '';
  let imgStyle = '';

  if (cfg.frameMode === 'none') {
    // Eliminación completa del marco: sin borde, sin fondo, sin sombra
    frameBoxStyle = `width:100%;height:100%;border:none;padding:0;background:transparent;box-shadow:none;border-radius:${radCss};overflow:hidden;`;
    imgStyle = `width:100%;height:100%;object-fit:contain;border-radius:${radCss};background:transparent;display:block;`;
  } else if (cfg.frameMode === 'feathered') {
    // Sin marco con borde difuminado suave hacia el fondo del flyer
    const mask = 'radial-gradient(ellipse 68% 68% at 50% 50%, #000 52%, rgba(0,0,0,0.72) 72%, rgba(0,0,0,0.22) 88%, transparent 100%)';
    frameBoxStyle = 'width:100%;height:100%;border:none;padding:0;background:transparent;box-shadow:none;border-radius:0;overflow:visible;';
    imgStyle = `width:100%;height:100%;object-fit:cover;background:transparent;display:block;-webkit-mask-image:${mask};mask-image:${mask};`;
  } else {
    // Con marco y grosor de borde personalizable (0..24px)
    frameBoxStyle = `width:100%;height:100%;border:${cfg.borderWidth}px solid ${esc(cfg.borderColor)};padding:0;background:rgba(255,255,255,0.08);box-shadow:0 22px 48px rgba(0,0,0,0.34);border-radius:${radCss};overflow:hidden;`;
    imgStyle = 'width:100%;height:100%;object-fit:cover;border-radius:inherit;background:rgba(255,255,255,0.92);display:block;';
  }

  return `<div class="trimix-product-photo-wrap" data-preserve-color="1" data-frame-mode="${esc(cfg.frameMode)}" data-wrap-mode="${esc(cfg.wrapMode)}" style="position:absolute;left:${cfg.posX}%;top:${cfg.posY}%;transform:translate(-50%,-50%);width:${boxW}px;height:${boxH}px;z-index:${cfg.wrapMode === 'front' ? 65 : 24};opacity:1;visibility:visible;pointer-events:none;">
    <div class="trimix-photo-frame-box" style="position:relative;${frameBoxStyle}">
      <img class="trimix-product-photo" data-preserve-color="1" src="${esc(d.productImageDataUri)}" alt="${esc(d.productName || 'Producto')}" style="${imgStyle}" />
    </div>
  </div>`;
}

function buildColorPaletteRemapRuntimeScript(variation) {
  if (!variation) return '';
  const isRandom = variation.mode === 'random';
  const isCustomGradient = variation.mode === 'custom_gradient';
  const fillMode = variation.fillMode === 'solid'
    ? 'solid'
    : (variation.fillMode === 'gradient_transparent' ? 'gradient_transparent' : 'gradient');
  const enforceMinTwo = fillMode === 'gradient' && (variation.enforceMinTwoColors !== false);
  const gradColors = Array.isArray(variation.gradientColors) ? variation.gradientColors.filter(Boolean) : [];
  if (!isRandom && !isCustomGradient && fillMode !== 'solid' && fillMode !== 'gradient_transparent' && !enforceMinTwo) return '';
  const payload = {
    id: variation.id || (fillMode === 'solid' ? 'original-solid' : (fillMode === 'gradient_transparent' ? 'original-gradient-transparent' : 'original-gradient')),
    name: variation.name || (fillMode === 'solid' ? 'Color fijo' : (fillMode === 'gradient_transparent' ? 'Degradado color a transparente' : 'Degradado color a color')),
    mode: isRandom ? 'random' : (isCustomGradient ? 'custom_gradient' : 'original'),
    fillMode,
    enforceMinTwo,
    gradientColors: gradColors,
    accent: variation.accent || '',
    h1: Number(variation.h1 || 218),
    s1: Number(variation.s1 || 0.84),
    h2: Number(variation.h2 || 188),
    s2: Number(variation.s2 || 0.88),
    h3: Number(variation.h3 || variation.h2 || 245),
    s3: Number(variation.s3 || variation.s2 || 0.82),
    solidDark: variation.solidDark || variation.bgDarkA || '',
    solidLight: variation.solidLight || variation.bgLightA || ''
  };
  return `<script>
(function(){
  var PAL_VAR = ${JSON.stringify(payload)};
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    var m = l - c / 2;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }
  function shortestHueDiff(a, b) {
    return ((b - a + 540) % 360) - 180;
  }
  function remapRgb(r, g, b, a, dominantHue) {
    if (PAL_VAR.mode !== 'random' && PAL_VAR.mode !== 'custom_gradient') return null;
    var hsl = rgbToHsl(r, g, b);
    var h = hsl[0], s = hsl[1], l = hsl[2];
    if (s < 0.12 || l > 0.96 || l < 0.04) return null;
    var delta = shortestHueDiff(dominantHue, h);
    var absDelta = Math.abs(delta);
    var targetH, targetS;
    if (PAL_VAR.fillMode === 'solid') {
      targetH = PAL_VAR.h1;
      targetS = Math.max(0.18, Math.min(0.92, s * 0.60 + PAL_VAR.s1 * 0.40));
    } else if (delta < -25 && absDelta > 40) {
      var m3 = Math.min(1, absDelta / 120);
      targetH = PAL_VAR.h1 + shortestHueDiff(PAL_VAR.h1, PAL_VAR.h3) * m3;
      targetS = Math.max(0.18, Math.min(0.96, s * 0.62 + (PAL_VAR.s1 * (1 - m3) + PAL_VAR.s3 * m3) * 0.38));
    } else {
      var mix = Math.min(1, absDelta / 110);
      targetH = PAL_VAR.h1 + shortestHueDiff(PAL_VAR.h1, PAL_VAR.h2) * mix;
      targetS = Math.max(0.18, Math.min(0.96, s * 0.62 + (PAL_VAR.s1 * (1 - mix) + PAL_VAR.s2 * mix) * 0.38));
    }
    var rgb = hslToRgb(targetH, targetS, l);
    return a !== undefined && a !== null && a < 0.999
      ? 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + a + ')'
      : 'rgb(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ')';
  }
  function remapColorString(str, dominantHue) {
    if (!str || str === 'none' || str === 'transparent') return null;
    if (PAL_VAR.mode !== 'random' && PAL_VAR.mode !== 'custom_gradient') return null;
    var changed = false;
    var out = String(str).replace(/rgba?\\(\\s*(\\d+(?:\\.\\d+)?)\\s*,\\s*(\\d+(?:\\.\\d+)?)\\s*,\\s*(\\d+(?:\\.\\d+)?)(?:\\s*,\\s*(\\d+(?:\\.\\d+)?))?\\s*\\)/g, function(m, r, g, b, a) {
      var mapped = remapRgb(Number(r), Number(g), Number(b), a !== undefined ? Number(a) : null, dominantHue);
      if (!mapped) return m;
      changed = true;
      return mapped;
    });
    return changed ? out : null;
  }
  function extractFirstOpaqueColor(bgImg, fallbackBg) {
    var src = (bgImg && bgImg !== 'none' ? bgImg : '') + ' ' + (fallbackBg || '');
    var m = src.match(/rgba?\\(\\s*(\\d+(?:\\.\\d+)?)\\s*,\\s*(\\d+(?:\\.\\d+)?)\\s*,\\s*(\\d+(?:\\.\\d+)?)(?:\\s*,\\s*(\\d+(?:\\.\\d+)?))?\\s*\\)/g) || [];
    for (var i = 0; i < m.length; i++) {
      var nums = m[i].match(/[\\d.]+/g);
      if (!nums || nums.length < 3) continue;
      var alpha = nums.length >= 4 ? Number(nums[3]) : 1;
      if (alpha >= 0.75) return [Number(nums[0]), Number(nums[1]), Number(nums[2])];
    }
    return null;
  }
  function detectDominantHue(canvas) {
    var buckets = new Array(12).fill(0);
    var all = [canvas].concat(Array.prototype.slice.call(canvas.querySelectorAll('*')));
    for (var i = 0; i < Math.min(all.length, 180); i++) {
      var el = all[i];
      if (el.closest && el.closest('[data-preserve-color="1"]')) continue;
      if (el.tagName === 'IMG') continue;
      var cs = window.getComputedStyle(el);
      var sample = (cs.backgroundImage && cs.backgroundImage !== 'none' ? cs.backgroundImage : '') + ' ' + cs.backgroundColor + ' ' + cs.color;
      var matches = sample.match(/rgba?\\(\\s*\\d+\\s*,\\s*\\d+\\s*,\\s*\\d+(?:\\s*,\\s*[\\d.]+)?\\s*\\)/g) || [];
      for (var j = 0; j < matches.length; j++) {
        var nums = matches[j].match(/[\\d.]+/g);
        if (!nums || nums.length < 3) continue;
        var hsl = rgbToHsl(Number(nums[0]), Number(nums[1]), Number(nums[2]));
        if (hsl[1] >= 0.18 && hsl[2] > 0.07 && hsl[2] < 0.93) {
          var bIdx = Math.floor(((hsl[0] % 360) + 360) % 360 / 30) % 12;
          buckets[bIdx] += hsl[1];
        }
      }
    }
    var bestIdx = 0, bestVal = -1;
    for (var k = 0; k < 12; k++) {
      if (buckets[k] > bestVal) { bestVal = buckets[k]; bestIdx = k; }
    }
    return bestVal > 0 ? bestIdx * 30 + 15 : 330;
  }
  function applyPaletteRemap() {
    var canvas = document.querySelector('.canvas');
    if (!canvas) return;
    var domHue = detectDominantHue(canvas);
    var hueDelta = Math.round(shortestHueDiff(domHue, PAL_VAR.h1));
    var nodes = [canvas].concat(Array.prototype.slice.call(canvas.querySelectorAll('*')));
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.closest && el.closest('[data-preserve-color="1"]')) continue;
      var tag = (el.tagName || '').toUpperCase();
      if (tag === 'IMG' || tag === 'SCRIPT' || tag === 'STYLE') continue;
      if (tag === 'CANVAS' && el.classList.contains('layer-3d')) {
        if (PAL_VAR.mode === 'random' || PAL_VAR.mode === 'custom_gradient') {
          el.style.filter = 'hue-rotate(' + hueDelta + 'deg) saturate(1.06)';
        }
        if (PAL_VAR.fillMode === 'solid') {
          el.style.opacity = '0.35';
        }
        continue;
      }
      var cs = window.getComputedStyle(el);
      if (PAL_VAR.fillMode === 'solid' && cs.backgroundImage && /gradient\\(/i.test(cs.backgroundImage) && !/url\\(/i.test(cs.backgroundImage)) {
        var firstRgb = extractFirstOpaqueColor(cs.backgroundImage, cs.backgroundColor);
        if (firstRgb) {
          var hsl0 = rgbToHsl(firstRgb[0], firstRgb[1], firstRgb[2]);
          if (el === canvas && PAL_VAR.mode === 'random' && (PAL_VAR.solidDark || PAL_VAR.solidLight)) {
            el.style.backgroundImage = 'none';
            el.style.backgroundColor = hsl0[2] < 0.52 ? PAL_VAR.solidDark : PAL_VAR.solidLight;
          } else {
            var mappedSolid = PAL_VAR.mode === 'random'
              ? remapRgb(firstRgb[0], firstRgb[1], firstRgb[2], null, domHue)
              : null;
            el.style.backgroundImage = 'none';
            el.style.backgroundColor = mappedSolid || ('rgb(' + firstRgb[0] + ', ' + firstRgb[1] + ', ' + firstRgb[2] + ')');
          }
        }
      } else {
        var bgImg = remapColorString(cs.backgroundImage, domHue);
        if (bgImg) el.style.backgroundImage = bgImg;
        var bgCol = remapColorString(cs.backgroundColor, domHue);
        if (bgCol) el.style.backgroundColor = bgCol;
      }
      var col = remapColorString(cs.color, domHue);
      if (col) el.style.color = col;
      var bCol = remapColorString(cs.borderColor, domHue);
      if (bCol) el.style.borderColor = bCol;
      var bSh = remapColorString(cs.boxShadow, domHue);
      if (bSh) el.style.boxShadow = bSh;
      var tSh = remapColorString(cs.textShadow, domHue);
      if (tSh) el.style.textShadow = tSh;
      if (tag === 'STOP') {
        var sc = remapColorString(cs.stopColor, domHue);
        if (sc) el.style.stopColor = sc;
      } else if (tag === 'PATH' || tag === 'CIRCLE' || tag === 'RECT' || tag === 'POLYGON' || tag === 'ELLIPSE' || tag === 'LINE') {
        var fl = remapColorString(cs.fill, domHue);
        if (fl) el.style.fill = fl;
        var st = remapColorString(cs.stroke, domHue);
        if (st) el.style.stroke = st;
      }
    }
    function hexToRgbTriplet(hex) {
      var h = String(hex || '').replace('#', '').trim();
      if (h.length === 3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
      if (h.length !== 6) return null;
      return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)];
    }
    // Modo degradado: color a transparente (fade suave del color principal hacia transparente)
    if (PAL_VAR.fillMode === 'gradient_transparent') {
      var ctCs = window.getComputedStyle(canvas);
      var origRgb = extractFirstOpaqueColor(ctCs.backgroundImage, ctCs.backgroundColor);
      var isDarkCanvas = origRgb ? (rgbToHsl(origRgb[0], origRgb[1], origRgb[2])[2] < 0.52) : true;
      var fadeHex = (Array.isArray(PAL_VAR.gradientColors) && PAL_VAR.gradientColors[0]) || PAL_VAR.accent || '';
      var fadeRgb = hexToRgbTriplet(fadeHex) || (PAL_VAR.mode === 'random' ? hslToRgb(PAL_VAR.h1, Math.max(0.55, PAL_VAR.s1), isDarkCanvas ? 0.36 : 0.62) : (origRgb || [236, 72, 153]));
      canvas.style.backgroundColor = isDarkCanvas ? '#0b0f1a' : '#ffffff';
      canvas.style.backgroundImage = 'linear-gradient(155deg, rgba(' + fadeRgb[0] + ',' + fadeRgb[1] + ',' + fadeRgb[2] + ',0.92) 0%, rgba(' + fadeRgb[0] + ',' + fadeRgb[1] + ',' + fadeRgb[2] + ',0.38) 54%, rgba(' + fadeRgb[0] + ',' + fadeRgb[1] + ',' + fadeRgb[2] + ',0) 100%)';
    } else if (PAL_VAR.fillMode === 'gradient' && PAL_VAR.enforceMinTwo) {
      // Garantizar que en modo degradado color a otro color el fondo principal tenga SIEMPRE al menos 2 colores distintos
      var cCs = window.getComputedStyle(canvas);
      var hasCustomCols = Array.isArray(PAL_VAR.gradientColors) && PAL_VAR.gradientColors.length >= 2;
      if (PAL_VAR.mode === 'custom_gradient' && hasCustomCols) {
        canvas.style.backgroundImage = 'linear-gradient(135deg, ' + PAL_VAR.gradientColors.join(', ') + ')';
      } else if (!cCs.backgroundImage || cCs.backgroundImage === 'none' || !/gradient\\(/i.test(cCs.backgroundImage)) {
        if (hasCustomCols) {
          canvas.style.backgroundImage = 'linear-gradient(135deg, ' + PAL_VAR.gradientColors.join(', ') + ')';
        } else {
          var baseRgb = extractFirstOpaqueColor('', cCs.backgroundColor);
          if (baseRgb) {
            var baseHsl = rgbToHsl(baseRgb[0], baseRgb[1], baseRgb[2]);
            var secondHue = (baseHsl[0] + 42) % 360;
            var secondLight = baseHsl[2] < 0.5 ? Math.min(0.45, baseHsl[2] + 0.16) : Math.max(0.74, baseHsl[2] - 0.12);
            var secondSat = Math.max(0.32, Math.min(0.88, baseHsl[1] + 0.18));
            var secRgb = hslToRgb(secondHue, secondSat, secondLight);
            canvas.style.backgroundImage = 'linear-gradient(135deg, rgb(' + baseRgb[0] + ',' + baseRgb[1] + ',' + baseRgb[2] + ') 0%, rgb(' + secRgb[0] + ',' + secRgb[1] + ',' + secRgb[2] + ') 100%)';
          }
        }
      }
    }
    window.__TRIMIX_PALETTE_APPLIED__ = PAL_VAR.id + ':' + PAL_VAR.fillMode;
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyPaletteRemap);
  } else {
    applyPaletteRemap();
  }
})();
</script>`;
}

function wrapHtml(d, extraFonts, styles, bodyHtml, extraScripts = '') {
  const baseFonts = 'family=Montserrat:wght@200;300;400;600;700;800;900&family=Plus+Jakarta+Sans:wght@300;400;600;700;800';
  const fontUrl = `https://fonts.googleapis.com/css2?${baseFonts}${extraFonts ? `&${extraFonts}` : ''}&display=swap`;
  const readyFallback = extraScripts ? '' : '<script>window.__TRIMIX_3D_READY__ = true;</script>';
  const productPhotoOverlay = renderProductPhotoShowcaseHtml(d);
  const paletteScript = buildColorPaletteRemapRuntimeScript(d?.colorPaletteVariation);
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
    z-index: 1;
    pointer-events: none;
  }
  ${styles}
</style>
</head>
<body>
  <div class="canvas">${bodyHtml}${productPhotoOverlay}</div>
  ${extraScripts}${readyFallback}${paletteScript}${buildAutoFitRuntimeScript(d?.fontScale, d?.textSizes)}
</body>
</html>`;
}

module.exports = {
  PRODUCT_IMAGE_FRAME_MODES,
  PRODUCT_IMAGE_WRAP_MODES,
  PRODUCT_IMAGE_SIZE_OPTIONS,
  PRODUCT_IMAGE_POSITION_OPTIONS,
  PRODUCT_IMAGE_FRAME_OPTIONS,
  normalizeProductImageConfig,
  esc,
  stripEmojis,
  clampText,
  formatBulletLine,
  renderAnglePoints,
  fitFontSize,
  splitThreeWords,
  cleanPublicWebsite,
  cleanPublicWhatsapp,
  extractFlyerData,
  renderLogoImg,
  renderBrandBadgeInline,
  renderBrandMark,
  renderProductPhotoShowcaseHtml,
  buildColorPaletteRemapRuntimeScript,
  wrapHtml
};
