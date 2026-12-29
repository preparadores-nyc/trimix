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

const PRODUCT_IMAGE_SIZE_OPTIONS = [
  { id: 'compact', label: 'Compacta (acompaña textos largos)', storyPx: 270, feedPx: 220 },
  { id: 'medium', label: 'Mediana equilibrada (recomendada)', storyPx: 360, feedPx: 290 },
  { id: 'large', label: 'Grande protagonista (ideal ropa / catálogo)', storyPx: 450, feedPx: 360 },
  { id: 'hero', label: 'Escaparate XL (máximo foco visual)', storyPx: 540, feedPx: 430 }
];

const PRODUCT_IMAGE_POSITION_OPTIONS = [
  { id: 'auto', label: 'Automática (adaptada a la plantilla)' },
  { id: 'top_center', label: 'Arriba centrada (escaparate superior)' },
  { id: 'center_float', label: 'Centro flotante con sombra 3D' },
  { id: 'right_showcase', label: 'Derecha destacada (editorial)' },
  { id: 'left_showcase', label: 'Izquierda destacada' },
  { id: 'bottom_feature', label: 'Inferior sobre el botón CTA' }
];

const PRODUCT_IMAGE_FRAME_OPTIONS = [
  { id: 'card_glass', label: 'Tarjeta flotante con sombra pro' },
  { id: 'polaroid', label: 'Marco editorial limpio' },
  { id: 'clean_cutout', label: 'Sin marco (ideal PNG sin fondo)' },
  { id: 'circle_badge', label: 'Medallón circular con aro' }
];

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
  const resolvedProductImageConfig = {
    size: ['compact', 'medium', 'large', 'hero'].includes(String(overrideProdImgCfg.size || baseProdImgCfg.size || ''))
      ? String(overrideProdImgCfg.size || baseProdImgCfg.size)
      : 'medium',
    position: ['auto', 'top_center', 'center_float', 'right_showcase', 'left_showcase', 'bottom_feature'].includes(String(overrideProdImgCfg.position || baseProdImgCfg.position || ''))
      ? String(overrideProdImgCfg.position || baseProdImgCfg.position)
      : 'auto',
    frame: ['card_glass', 'polaroid', 'clean_cutout', 'circle_badge'].includes(String(overrideProdImgCfg.frame || baseProdImgCfg.frame || ''))
      ? String(overrideProdImgCfg.frame || baseProdImgCfg.frame)
      : 'card_glass'
  };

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
  function reserveSpaceForProductPhoto() {
    var photoWrap = document.querySelector('.trimix-product-photo-wrap');
    if (!photoWrap) return;
    var pos = photoWrap.getAttribute('data-photo-pos') || 'top_center';
    var pr = photoWrap.getBoundingClientRect();
    var fitNodes = document.querySelectorAll('[data-autofit]');
    for (var i = 0; i < fitNodes.length; i++) {
      var fn = fitNodes[i];
      var fr = fn.getBoundingClientRect();
      var overlaps = !(pr.right < fr.left + 8 || pr.left > fr.right - 8 || pr.bottom < fr.top + 8 || pr.top > fr.bottom - 8);
      if (!overlaps) continue;
      if (pos === 'top_center') {
        var pushDown = Math.max(0, Math.round(pr.bottom - fr.top + 24));
        if (pushDown > 0) {
          fn.style.paddingTop = pushDown + 'px';
          fn.style.justifyContent = 'flex-start';
        }
      } else if (pos === 'bottom_feature') {
        var pushUp = Math.max(0, Math.round(fr.bottom - pr.top + 24));
        if (pushUp > 0) {
          fn.style.paddingBottom = pushUp + 'px';
          fn.style.justifyContent = 'flex-start';
        }
      }
    }
  }
  function runAutoFit(skipShrinkForUser) {
    applyUserFontScale();
    reserveSpaceForProductPhoto();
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
  const cfg = d.productImageConfig || { size: 'medium', position: 'auto', frame: 'card_glass' };
  const isStory = Boolean(d.isStory);
  const sizeObj = PRODUCT_IMAGE_SIZE_OPTIONS.find((o) => o.id === cfg.size) || PRODUCT_IMAGE_SIZE_OPTIONS[1];
  const dim = isStory ? sizeObj.storyPx : sizeObj.feedPx;
  const maxW = Math.min(isStory ? 860 : 540, Math.round(dim * (cfg.frame === 'circle_badge' ? 1.0 : 1.04)));
  const maxH = Math.min(isStory ? 860 : 520, dim);

  // Posición inteligente por defecto (`auto`) adaptada a Historia 9:16 vs Post 1:1
  const effPos = cfg.position === 'auto'
    ? (isStory ? 'top_center' : 'right_showcase')
    : cfg.position;

  let posStyle = '';
  if (effPos === 'top_center') {
    posStyle = isStory
      ? 'top:165px;left:50%;transform:translateX(-50%);'
      : 'top:72px;left:50%;transform:translateX(-50%);';
  } else if (effPos === 'center_float') {
    posStyle = 'top:50%;left:50%;transform:translate(-50%,-50%);';
  } else if (effPos === 'right_showcase') {
    posStyle = isStory
      ? 'top:50%;right:44px;transform:translateY(-50%);'
      : 'top:50%;right:40px;transform:translateY(-50%);';
  } else if (effPos === 'left_showcase') {
    posStyle = isStory
      ? 'top:50%;left:44px;transform:translateY(-50%);'
      : 'top:50%;left:40px;transform:translateY(-50%);';
  } else {
    // bottom_feature (encima del pie / botón CTA, sin tapar el dominio)
    posStyle = isStory
      ? 'bottom:265px;left:50%;transform:translateX(-50%);'
      : 'bottom:165px;right:44px;';
  }

  const accent = d.colorPaletteVariation?.accent || '#ec4899';
  const accent2 = d.colorPaletteVariation?.accent2 || '#8b5cf6';
  let frameStyle = '';
  let imgStyle = `width:100%;height:100%;object-fit:contain;display:block;`;

  if (cfg.frame === 'clean_cutout') {
    frameStyle = `width:${maxW}px;height:${maxH}px;background:transparent;filter:drop-shadow(0 28px 46px rgba(0,0,0,0.48));`;
  } else if (cfg.frame === 'polaroid') {
    frameStyle = `width:${maxW}px;height:${maxH}px;background:#ffffff;padding:16px 16px 38px;border-radius:18px;box-shadow:0 28px 64px rgba(0,0,0,0.44);`;
    imgStyle = 'width:100%;height:100%;object-fit:cover;border-radius:10px;display:block;';
  } else if (cfg.frame === 'circle_badge') {
    frameStyle = `width:${maxH}px;height:${maxH}px;border-radius:50%;padding:10px;background:linear-gradient(135deg,${accent},${accent2});box-shadow:0 24px 56px rgba(0,0,0,0.45);overflow:hidden;`;
    imgStyle = 'width:100%;height:100%;object-fit:cover;border-radius:50%;background:#ffffff;display:block;';
  } else {
    // card_glass (default editorial showcase)
    frameStyle = `width:${maxW}px;height:${maxH}px;border-radius:30px;padding:14px;background:rgba(255,255,255,0.14);backdrop-filter:blur(16px);border:2px solid rgba(255,255,255,0.34);box-shadow:0 30px 68px rgba(0,0,0,0.45),0 0 0 1px rgba(0,0,0,0.12);overflow:hidden;`;
    imgStyle = 'width:100%;height:100%;object-fit:contain;border-radius:20px;background:rgba(255,255,255,0.92);display:block;';
  }

  const priceChip = d.priceShort
    ? `<div data-preserve-color="1" data-text-role="price" style="position:absolute;top:-14px;right:-10px;padding:10px 20px;border-radius:999px;background:linear-gradient(135deg,${accent},${accent2});color:#ffffff;font-weight:900;font-size:${isStory ? 26 : 22}px;letter-spacing:0.02em;box-shadow:0 12px 28px rgba(0,0,0,0.36);border:2px solid rgba(255,255,255,0.75);">${esc(d.priceShort)}</div>`
    : '';

  return `<div class="trimix-product-photo-wrap" data-preserve-color="1" data-photo-pos="${esc(effPos)}" style="position:absolute;${posStyle}z-index:48;opacity:1;visibility:visible;pointer-events:none;">
    <div style="position:relative;${frameStyle}">
      <img class="trimix-product-photo" data-preserve-color="1" src="${esc(d.productImageDataUri)}" alt="${esc(d.productName || 'Producto')}" style="${imgStyle}" />
      ${cfg.frame !== 'clean_cutout' ? priceChip : ''}
    </div>
  </div>`;
}

function buildColorPaletteRemapRuntimeScript(variation) {
  if (!variation) return '';
  const isRandom = variation.mode === 'random';
  const fillMode = variation.fillMode === 'solid' ? 'solid' : 'gradient';
  if (!isRandom && fillMode !== 'solid') return '';
  const payload = {
    id: variation.id || 'original-solid',
    name: variation.name || 'Color fijo',
    mode: isRandom ? 'random' : 'original',
    fillMode,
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
    if (PAL_VAR.mode !== 'random') return null;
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
    if (PAL_VAR.mode !== 'random') return null;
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
        if (PAL_VAR.mode === 'random') {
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
  PRODUCT_IMAGE_SIZE_OPTIONS,
  PRODUCT_IMAGE_POSITION_OPTIONS,
  PRODUCT_IMAGE_FRAME_OPTIONS,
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
