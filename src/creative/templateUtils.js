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

function extractFlyerData({ brand, topic, productOfTheDay = null, format = 'story', slideIndex = 0, logoDataUri = '', customTopic = '' }) {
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
    return Number.isFinite(n) ? Math.max(0.70, Math.min(1.60, Math.round(n * 100) / 100)) : 1.0;
  };
  const rawTs = (fsc.textSizes && typeof fsc.textSizes === 'object') ? fsc.textSizes : {};
  const textSizes = {
    title: clampTxtScale(rawTs.title),
    accent: clampTxtScale(rawTs.accent),
    detail: clampTxtScale(rawTs.detail),
    points: clampTxtScale(rawTs.points),
    cta: clampTxtScale(rawTs.cta)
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
  return `<img src="${esc(d.logoDataUri)}" alt="${esc(d.brandName)}" style="width:${effSize}px;height:${effSize}px;border-radius:${Math.round(radius * sc)}px;object-fit:contain;background:${bg};padding:${pad}px;border:${border};flex-shrink:0;vertical-align:middle;" />`;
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
  return `<span style="display:inline-flex;align-items:center;justify-content:center;gap:12px;">${logo}<span style="font-size:${fontSize}px;font-weight:800;letter-spacing:${letterSpacing};${uppercase ? 'text-transform:uppercase;' : ''}color:${color};">${esc(d.brandName)}</span></span>`;
}

function renderBrandMark(d, { light = true, size = 46, showBox = false } = {}) {
  const color = light ? '#ffffff' : '#0f172a';
  const sc = Number.isFinite(Number(d?.logoScale)) ? Number(d.logoScale) : 1.0;
  const effSize = Math.max(26, Math.round(size * sc));
  const textPx = Math.max(18, Math.round(size * 0.50 * Math.min(1.25, Math.max(0.85, sc))));
  if (d?.logoVariant === 'none') {
    return `<div style="display:inline-flex;align-items:center;gap:10px;">
      <span style="font-weight:800;font-size:${textPx}px;letter-spacing:0.05em;color:${color};">${esc(d.brandName)}</span>
    </div>`;
  }
  if (d.logoDataUri) {
    return `<div style="display:inline-flex;align-items:center;gap:12px;">
      <img src="${esc(d.logoDataUri)}" alt="${esc(d.brandName)}" style="width:${effSize}px;height:${effSize}px;border-radius:${Math.round(effSize * 0.24)}px;object-fit:contain;${showBox ? `background:${light ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.06)'};padding:4px;` : ''}" />
      <span style="font-weight:800;font-size:${textPx}px;letter-spacing:0.05em;color:${color};">${esc(d.brandName)}</span>
    </div>`;
  }
  return `<div style="display:inline-flex;align-items:center;gap:12px;">
    <span style="width:${effSize}px;height:${effSize}px;border-radius:${Math.round(effSize * 0.26)}px;background:linear-gradient(135deg,#ec4899,#6366f1);color:#fff;font-weight:900;font-size:${Math.round(effSize * 0.52)}px;display:inline-flex;align-items:center;justify-content:center;">${esc(d.brandName.charAt(0).toUpperCase())}</span>
    <span style="font-weight:800;font-size:${textPx}px;letter-spacing:0.05em;color:${color};">${esc(d.brandName)}</span>
  </div>`;
}

function buildAutoFitRuntimeScript(fontScale = 1.0, textSizes = null) {
  const safeFs = Number.isFinite(Number(fontScale)) ? Math.max(0.75, Math.min(1.45, Number(fontScale))) : 1.0;
  const ts = (textSizes && typeof textSizes === 'object') ? textSizes : {};
  const clampTs = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0.70, Math.min(1.60, Math.round(n * 100) / 100)) : 1.0;
  };
  const safeTs = {
    title: clampTs(ts.title),
    accent: clampTs(ts.accent),
    detail: clampTs(ts.detail),
    points: clampTs(ts.points),
    cta: clampTs(ts.cta)
  };
  return `<script>
(function(){
  var USER_FONT_SCALE = ${safeFs};
  var USER_TEXT_SIZES = ${JSON.stringify(safeTs)};
  function classifyTextRole(el, fs) {
    var chain = '';
    var cur = el;
    for (var depth = 0; cur && depth < 3; depth++) {
      if (cur.className && typeof cur.className === 'string') chain += ' ' + cur.className.toLowerCase();
      if (cur.tagName) chain += ' ' + cur.tagName.toLowerCase();
      cur = cur.parentElement;
    }
    if (/\\b(cta|btn|button|action|foot|web|domain|contact|whatsapp|url)\\b/.test(chain)) return 'cta';
    if (/\\b(af-item|af-points|af-note|pt-|chk-|bullet|step-|card-item|feat|vs-row|li|list)\\b/.test(chain)) return 'points';
    if (/\\b(accent|price|sub|kicker|tag|pill|badge|ruby-accent|hero-acc|frost-a|emboss-a|h-grad)\\b/.test(chain)) return 'accent';
    if (/\\b(detail|desc|body|copy|summary|quote|sub-text|p-)\\b/.test(chain)) return 'detail';
    if (/\\b(h1|h2|hero|title|headline|big-white|emboss-h|frost-h|bolt-headline|head-bold|tower|h-black)\\b/.test(chain) || fs >= 48) return 'title';
    if (fs >= 32) return 'accent';
    if (fs >= 22) return 'detail';
    return 'points';
  }
  function applyUserFontScale() {
    var anyCustom = Math.abs(USER_FONT_SCALE - 1) >= 0.02 ||
      Math.abs(USER_TEXT_SIZES.title - 1) >= 0.02 ||
      Math.abs(USER_TEXT_SIZES.accent - 1) >= 0.02 ||
      Math.abs(USER_TEXT_SIZES.detail - 1) >= 0.02 ||
      Math.abs(USER_TEXT_SIZES.points - 1) >= 0.02 ||
      Math.abs(USER_TEXT_SIZES.cta - 1) >= 0.02;
    if (!anyCustom) return;
    var canvas = document.querySelector('.canvas');
    if (!canvas) return;
    var els = canvas.querySelectorAll('h1, h2, h3, p, div, span, strong, small, li, a');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var hasDirectText = false;
      for (var c = 0; c < el.childNodes.length; c++) {
        if (el.childNodes[c].nodeType === 3 && el.childNodes[c].nodeValue.trim().length > 0) {
          hasDirectText = true; break;
        }
      }
      if (!hasDirectText) continue;
      var cs = window.getComputedStyle(el);
      var fs = parseFloat(cs.fontSize);
      if (fs && fs >= 12) {
        var role = classifyTextRole(el, fs);
        var roleMult = USER_TEXT_SIZES[role] || 1.0;
        var combined = Math.max(0.65, Math.min(1.85, USER_FONT_SCALE * roleMult));
        if (Math.abs(combined - 1) >= 0.02) {
          el.style.fontSize = Math.max(13, Math.round(fs * combined * 10) / 10) + 'px';
        }
      }
    }
  }
  function runAutoFit() {
    applyUserFontScale();
    var nodes = document.querySelectorAll('[data-autofit]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var maxH = Number(el.getAttribute('data-autofit-maxh') || 0);
      var scale = 1;
      for (var step = 0; step < 24; step++) {
        var limitH = maxH > 0 ? maxH : el.clientHeight;
        var limitW = el.clientWidth;
        var overflowY = limitH > 0 && (el.scrollHeight > limitH + 2);
        var overflowX = limitW > 0 && (el.scrollWidth > limitW + 2);
        if (!overflowY && !overflowX) break;
        scale = Math.max(0.54, scale * 0.94);
        var kids = el.querySelectorAll('div, p, span, strong, small, li');
        for (var k = 0; k < kids.length; k++) {
          var child = kids[k];
          if (!child.dataset.origFs) {
            var cs = window.getComputedStyle(child);
            child.dataset.origFs = parseFloat(cs.fontSize) || 26;
            child.dataset.origMt = parseFloat(cs.marginTop) || 0;
            child.dataset.origGap = parseFloat(cs.gap) || 0;
            child.dataset.origPadT = parseFloat(cs.paddingTop) || 0;
            child.dataset.origPadB = parseFloat(cs.paddingBottom) || 0;
          }
          var nextFs = Math.max(17, Math.round(Number(child.dataset.origFs) * scale * 10) / 10);
          child.style.fontSize = nextFs + 'px';
          if (Number(child.dataset.origMt) > 6) {
            child.style.marginTop = Math.max(4, Math.round(Number(child.dataset.origMt) * scale)) + 'px';
          }
          if (Number(child.dataset.origGap) > 4) {
            child.style.gap = Math.max(3, Math.round(Number(child.dataset.origGap) * scale)) + 'px';
          }
          if (Number(child.dataset.origPadT) > 10) {
            child.style.paddingTop = Math.max(6, Math.round(Number(child.dataset.origPadT) * scale)) + 'px';
          }
          if (Number(child.dataset.origPadB) > 10) {
            child.style.paddingBottom = Math.max(6, Math.round(Number(child.dataset.origPadB) * scale)) + 'px';
          }
        }
      }
    }
    window.__TRIMIX_FIT_READY__ = true;
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function(){ requestAnimationFrame(runAutoFit); }).catch(runAutoFit);
  } else {
    requestAnimationFrame(runAutoFit);
  }
})();
</script>`;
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
    z-index: 1;
    pointer-events: none;
  }
  ${styles}
</style>
</head>
<body>
  <div class="canvas">${bodyHtml}</div>
  ${extraScripts}${readyFallback}${buildAutoFitRuntimeScript(d?.fontScale, d?.textSizes)}
</body>
</html>`;
}

module.exports = {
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
  wrapHtml
};
