'use strict';

/**
 * Estrategia de contenido por producto diario + ángulos multi-selección
 * ("¿De qué quieres que hable el contenido?") para Trimix.
 */

const CONTENT_ANGLE_OPTIONS = [
  {
    id: 'detallar_pedido',
    label: 'Detallar cada producto / pedido',
    shortLabel: 'DETALLE DEL PRODUCTO',
    icon: '📦',
    desc: 'Explica a fondo qué incluye cada producto, sus entregables, especificaciones y ventajas.'
  },
  {
    id: 'como_solicitar',
    label: 'Cómo solicitar paso a paso',
    shortLabel: 'CÓMO SOLICITAR',
    icon: '📲',
    desc: 'Muestra paso a paso cómo pedir, cotizar o comprar sin fricción y en pocos minutos.'
  },
  {
    id: 'beneficios_diferenciales',
    label: 'Beneficios y por qué elegirnos',
    shortLabel: 'POR QUÉ ELEGIRNOS',
    icon: '🚀',
    desc: 'Resalta rapidez, garantías, calidad superior y comparativa antes vs después.'
  },
  {
    id: 'precios_ofertas',
    label: 'Precios, promos y ofertas',
    shortLabel: 'OFERTA Y VALOR',
    icon: '🏷️',
    desc: 'Destaca valores, promociones vigentes, vista previa gratis o facilidades de pago.'
  },
  {
    id: 'preguntas_frecuentes',
    label: 'Dudas frecuentes (FAQ)',
    shortLabel: 'DUDAS FRECUENTES',
    icon: '❓',
    desc: 'Responde las preguntas clave de tus clientes para eliminar objeciones de compra.'
  },
  {
    id: 'casos_exito',
    label: 'Prueba social y confianza',
    shortLabel: 'CLIENTES FELICES',
    icon: '⭐',
    desc: 'Muestra respaldo, experiencias reales de clientes y resultados verificados.'
  }
];

const DEFAULT_CONTENT_ANGLES = ['detallar_pedido', 'como_solicitar', 'beneficios_diferenciales'];

function sanitizeContentAngles(angles) {
  const validIds = new Set(CONTENT_ANGLE_OPTIONS.map((o) => o.id));
  const list = Array.isArray(angles)
    ? [...new Set(angles.map((a) => String(a || '').trim()).filter((a) => validIds.has(a)))]
    : [];
  return list.length ? list : [...DEFAULT_CONTENT_ANGLES];
}

function preserveCompleteText(txt, maxLen = 320) {
  const s = String(txt || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (s.length <= maxLen) return s;
  // Conservar únicamente oraciones completas (jamás cortar una frase o palabra a la mitad)
  const sentences = s.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [s];
  let acc = '';
  for (const rawSent of sentences) {
    const sent = rawSent.trim();
    if (!sent) continue;
    const cand = acc ? `${acc} ${sent}` : sent;
    if (cand.length <= maxLen) {
      acc = cand;
    } else if (!acc) {
      // Si la primera oración completa excede maxLen, conservarla íntegra para nunca dejar una idea inconclusa
      acc = sent;
      break;
    } else {
      break;
    }
  }
  return acc.trim();
}

function truncateClean(txt, maxLen = 260) {
  return preserveCompleteText(txt, maxLen);
}

function shortProductName(name) {
  const s = String(name || 'Nuestro Servicio').replace(/\s+/g, ' ').trim();
  return s || 'Nuestro Servicio';
}

function shortPriceToken(price, fallback = 'HOY') {
  const raw = String(price || '').replace(/\s+/g, ' ').trim();
  if (!raw) return fallback;
  if (raw.length <= 16) return raw;
  const m = raw.match(/\$\s?\d{1,3}(?:[.,]\d{3})+(?:\s*CLP)?|\$\s?\d[\d.,]*|\d+%\s*OFF/i);
  return m ? m[0].trim() : fallback;
}

function cleanBrandDomain(rawUrl = '') {
  const cleaned = String(rawUrl || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  if (!cleaned || /^(?:www\.)?(?:tumarca\.cl|trimix\.cl|trimix-production\.up\.railway\.app)$/i.test(cleaned)) {
    return '';
  }
  return cleaned;
}

function cleanBrandWhatsapp(rawWa = '') {
  const s = String(rawWa || '').trim();
  if (!s || s === '+56 9 0000 0000' || s === '56900000000') return '';
  return s;
}

function makeShortBulletTitle(text, fallback = 'Destacado') {
  const clean = String(text || '')
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\u200d\ufe0f]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return fallback;
  // Si viene con encabezado explícito antes de ":", usar ese título completo
  const sepMatch = clean.match(/^([^:–—|·]{4,36})\s*[:–—|·]\s*(.+)$/);
  if (sepMatch) return sepMatch[1].trim();
  // Jamás cortar una frase a la mitad para hacer un título: si es larga, usar la etiqueta semántica completa
  if (clean.length <= 34 && !/[,.]$/.test(clean)) return clean;
  return fallback;
}

function buildBrandGroundedTopics(brand) {
  const brandName = String(brand?.name || 'Tu Marca').trim();
  const domain = cleanBrandDomain(brand?.website || brand?.deepProfile?.discoveredWebsite || '');
  const wa = cleanBrandWhatsapp(brand?.whatsapp || '');
  const igUser = String(brand?.deepProfile?.instagramUsername || brand?.credentials?.instagram?.oauthUsername || '').trim();
  const pdfSummary = Array.isArray(brand?.businessDocs) && brand.businessDocs.length
    ? brand.businessDocs.map((d) => d.businessSummary).filter(Boolean).join(' ')
    : '';
  const summary = truncateClean(
    pdfSummary || brand?.deepProfile?.summary || `Descubre los productos y servicios de ${brandName}. Atención directa y personalizada.`,
    160
  );
  const price = String(brand?.deepProfile?.offers?.[0] || brand?.businessDocs?.[0]?.offers?.[0] || '').trim();
  const highlights = Array.isArray(brand?.deepProfile?.highlights) ? brand.deepProfile.highlights.filter(Boolean) : [];
  const contactLine = domain || igUser || wa || brandName;

  const synthProduct = {
    id: 'marca-principal',
    name: brandName,
    summary,
    description: summary,
    price,
    features: [
      highlights[0] || summary,
      highlights[1] || (price ? `Disponible con ${price}` : `Atención directa con ${brandName}`),
      domain ? `Disponible en ${domain}${wa ? ` · ${wa}` : ''}` : (wa ? `Escríbenos al ${wa}` : `Contacto directo en ${contactLine}`)
    ],
    howToOrder: [
      domain ? `Ingresa a ${domain}${wa ? ` o escribe al ${wa}` : ''}` : `Escríbenos${wa ? ` al ${wa}` : ` por DM en ${igUser || brandName}`}`,
      'Cuéntanos qué producto o servicio necesitas hoy',
      `Recibe respuesta rápida y confirmación de ${brandName}`
    ],
    benefits: [
      highlights[0] || `Respaldo y calidad directa de ${brandName}`,
      price ? `Condiciones transparentes (${price})` : 'Proceso ágil, claro y personalizado',
      `Atención directa vía ${contactLine}`
    ],
    ctaUrl: domain
  };

  const angles = sanitizeContentAngles(brand?.contentAngles);
  const customInstruction = String(brand?.contentCustomPrompt || '').trim();
  return [0, 1, 2].map((i) =>
    buildTopicForAngle({ brand, product: synthProduct, angleId: angles[i % angles.length], customInstruction, slotIndex: i })
  );
}

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function getWeekdayKeyForDate(dateKey) {
  const dt = new Date(`${String(dateKey || '').slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return 'mon';
  return WEEKDAY_KEYS[dt.getUTCDay()] || 'mon';
}

function resolveBrandTopicMode(brand) {
  const rawMode = String(brand?.topicMode || '').trim().toLowerCase();
  if (rawMode === 'auto' || rawMode === 'custom') return rawMode;
  return String(brand?.customTopic || '').trim() ? 'custom' : 'auto';
}

function resolveBrandCustomScope(brand) {
  const rawScope = String(brand?.customScope || '').trim().toLowerCase();
  return rawScope === 'per_day' ? 'per_day' : 'all_days';
}

function resolveCustomDayEntry(brand, targetDate) {
  const map = (brand?.dailyCustomTopics && typeof brand.dailyCustomTopics === 'object') ? brand.dailyCustomTopics : {};
  const wk = getWeekdayKeyForDate(targetDate);
  const raw = map[targetDate] || map[wk] || null;
  if (!raw) return null;
  if (typeof raw === 'string') {
    const t = raw.trim();
    return t ? { text: t, productId: '' } : null;
  }
  if (typeof raw === 'object') {
    const productId = String(raw.productId || '').trim();
    const text = String(raw.text || '').trim();
    if (!productId && !text) return null;
    return { productId, text };
  }
  return null;
}

/**
 * Construye un producto/tema enfocado cuando el cliente escribe manualmente
 * el tema exacto sobre el que quiere que hable el flyer.
 */
function buildCustomTopicProduct(brand, customTopic) {
  const cleanTopic = String(customTopic || '').replace(/\s+/g, ' ').trim();
  if (!cleanTopic) return null;
  const brandName = String(brand?.name || 'Tu Marca').trim();
  const domain = cleanBrandDomain(brand?.website || brand?.deepProfile?.discoveredWebsite || '');
  const wa = cleanBrandWhatsapp(brand?.whatsapp || '');
  const customNote = String(brand?.contentCustomPrompt || '').trim();
  const priceMatch = cleanTopic.match(/(?:\$\s?\d{1,3}(?:[.,]\d{3})+(?:\s*(?:CLP|USD))?|\$\s?\d[\d.,]*|\d+%\s*(?:off|dct[oó]|descuento)|2x1|(?:vista\s+previa|env[ií]o|prueba)\s+gratis)/i);
  const detectedPrice = priceMatch ? priceMatch[0].trim() : '';

  // Si coincide con algún producto real del catálogo, heredamos su precio, URL y features
  const products = Array.isArray(brand?.products) ? brand.products : [];
  const lower = cleanTopic.toLowerCase();
  const matched = products.find((p) => {
    const pn = String(p?.name || '').toLowerCase();
    return pn.length >= 4 && (lower.includes(pn) || pn.includes(lower));
  }) || null;

  // Solo limpiar el precio si viene explícitamente al final tras separador ("Producto — $10.000", "Producto · $10.000", "Producto ($10.000)")
  const trailingPriceRe = /\s*(?:[—–·|:-]|\()\s*(\$\s?\d{1,3}(?:[.,]\d{3})+(?:\s*(?:CLP|USD))?|\$\s?\d[\d.,]*)\s*\)?\s*$/i;
  const trailingMatch = cleanTopic.match(trailingPriceRe);
  const finalName = trailingMatch
    ? cleanTopic.replace(trailingPriceRe, '').trim()
    : cleanTopic;
  const finalPrice = (trailingMatch?.[1] || detectedPrice || matched?.price || '').trim();

  const fallbackImgProd = matched?.imageUrl ? matched : (products.find((p) => p?.imageUrl) || null);

  return {
    id: matched?.id || `tema-cliente-${Date.now()}`,
    name: finalName,
    summary: customNote || matched?.summary || `${cleanTopic} en ${brandName}.`,
    description: customNote || matched?.description || `${cleanTopic}. Disponible con atención rápida y directa en ${brandName}.`,
    price: finalPrice,
    imageUrl: String(matched?.imageUrl || fallbackImgProd?.imageUrl || '').trim(),
    imageConfig: (matched?.imageConfig && typeof matched.imageConfig === 'object')
      ? matched.imageConfig
      : ((fallbackImgProd?.imageConfig && typeof fallbackImgProd.imageConfig === 'object') ? fallbackImgProd.imageConfig : null),
    preferredTemplateId: String(matched?.preferredTemplateId || '').trim(),
    features: matched?.features?.length
      ? matched.features
      : [
          customNote || (finalPrice ? `Disponible hoy por ${finalPrice}` : `Disponible hoy en ${brandName}`),
          `Atención directa y profesional de ${brandName}`,
          domain ? `Solicítalo online en ${domain}${wa ? ` o al ${wa}` : ''}` : (wa ? `Escríbenos directo al ${wa}` : 'Respuesta rápida y personalizada')
        ],
    howToOrder: matched?.howToOrder?.length
      ? matched.howToOrder
      : [
          `Escríbenos${wa ? ` al ${wa}` : ''}${domain ? ` o entra a ${domain}` : ''} indicando "${shortProductName(finalName, 34)}"`,
          'Cuéntanos los detalles de lo que necesitas en minutos',
          'Recibe atención inmediata y confirmación de tu pedido'
        ],
    benefits: matched?.benefits?.length
      ? matched.benefits
      : [
          `Calidad garantizada en ${shortProductName(finalName, 34)}`,
          finalPrice ? `Valor transparente: ${finalPrice}` : 'Proceso simple, rápido y sin vueltas',
          `Respaldo directo de ${brandName}`
        ],
    ctaUrl: cleanBrandDomain(matched?.ctaUrl || '') || domain,
    source: 'client_custom_topic'
  };
}

function getLocalDateKey(tz = 'America/Santiago', dayOffset = 0) {
  const target = new Date(Date.now() + Number(dayOffset || 0) * 86400000);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(target);
  } catch {
    return target.toISOString().slice(0, 10);
  }
}

function diffCalendarDays(startDateStr, targetDateStr) {
  const s = Date.parse(`${String(startDateStr || '').slice(0, 10)}T12:00:00Z`);
  const t = Date.parse(`${String(targetDateStr || '').slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(t)) return 0;
  return Math.round((t - s) / 86400000);
}

function sanitizeDailyStoriesCount(raw) {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.max(1, Math.min(20, n));
}

/**
 * Rota automáticamente entre los productos identificados de la página:
 * cada día del calendario habla de un producto distinto (o hasta N productos diarios
 * en Historias cuando `dailyStoriesProductCount` > 1), respetando el orden y las
 * fijaciones por fecha configuradas por el usuario en `calendarConfig`.
 */
function pickProductForDay(brand, dayOffset = 0, explicitProductIndex = null) {
  const allProducts = Array.isArray(brand?.products) && brand.products.length ? brand.products : [];
  if (!allProducts.length) return null;

  const cal = brand?.calendarConfig || {};
  const disabledSet = new Set(Array.isArray(cal.disabledProductIds) ? cal.disabledProductIds : []);
  const activeProducts = allProducts.filter((p) => !disabledSet.has(p.id));
  const pool = activeProducts.length ? activeProducts : allProducts;

  if (explicitProductIndex !== null && explicitProductIndex !== undefined && Number.isFinite(Number(explicitProductIndex))) {
    const idx = ((Math.floor(Number(explicitProductIndex)) % allProducts.length) + allProducts.length) % allProducts.length;
    const nextIdx = (idx + 1) % allProducts.length;
    return {
      product: allProducts[idx],
      productIndex: idx,
      totalProducts: allProducts.length,
      nextProduct: allProducts[nextIdx] || allProducts[0],
      isOverride: false,
      targetDate: getLocalDateKey(brand?.schedule?.timezone || 'America/Santiago', dayOffset)
    };
  }

  const tz = brand?.schedule?.timezone || 'America/Santiago';
  const targetDate = getLocalDateKey(tz, dayOffset);
  const overrides = (cal.dateOverrides && typeof cal.dateOverrides === 'object') ? cal.dateOverrides : {};

  if (overrides[targetDate]) {
    const ovIdx = allProducts.findIndex((p) => p.id === overrides[targetDate]);
    if (ovIdx >= 0) {
      const nextDate = getLocalDateKey(tz, Number(dayOffset || 0) + 1);
      const nextOvIdx = overrides[nextDate] ? allProducts.findIndex((p) => p.id === overrides[nextDate]) : -1;
      const fallbackNext = pool[(pool.findIndex((p) => p.id === allProducts[ovIdx].id) + 1) % pool.length] || pool[0];
      return {
        product: allProducts[ovIdx],
        productIndex: ovIdx,
        totalProducts: allProducts.length,
        nextProduct: nextOvIdx >= 0 ? allProducts[nextOvIdx] : fallbackNext,
        isOverride: true,
        targetDate
      };
    }
  }

  let poolIdx = 0;
  if (cal.startDate && /^\d{4}-\d{2}-\d{2}$/.test(String(cal.startDate))) {
    const delta = diffCalendarDays(cal.startDate, targetDate);
    poolIdx = ((delta % pool.length) + pool.length) % pool.length;
  } else {
    const daySeed = Math.floor(Date.now() / 86400000) + Number(dayOffset || 0);
    poolIdx = Math.abs(daySeed) % pool.length;
  }

  const chosen = pool[poolIdx];
  const nextChosen = pool[(poolIdx + 1) % pool.length] || chosen;
  const realIndex = Math.max(0, allProducts.findIndex((p) => p.id === chosen.id));

  return {
    product: chosen,
    productIndex: realIndex,
    totalProducts: allProducts.length,
    nextProduct: nextChosen,
    isOverride: false,
    targetDate
  };
}

/**
 * Selecciona hasta `count` (1..20) productos para las Historias del día.
 * El producto #1 siempre coincide con `pickProductForDay` (usado también por el Post Cuadrado y el Video Reel).
 */
function pickProductsForStoriesDay(brand, dayOffset = 0, count = 1, explicitProductIndex = null) {
  const safeCount = sanitizeDailyStoriesCount(count);
  const allProducts = Array.isArray(brand?.products) && brand.products.length ? brand.products : [];
  if (!allProducts.length) return [];

  const cal = brand?.calendarConfig || {};
  const disabledSet = new Set(Array.isArray(cal.disabledProductIds) ? cal.disabledProductIds : []);
  const activeProducts = allProducts.filter((p) => !disabledSet.has(p.id));
  const pool = activeProducts.length ? activeProducts : allProducts;

  const primary = pickProductForDay(brand, dayOffset, explicitProductIndex);
  const firstProd = primary?.product || pool[0];
  const startPoolIdx = Math.max(0, pool.findIndex((p) => p.id === firstProd.id));

  const picked = [];
  for (let i = 0; i < safeCount; i++) {
    const prod = pool[(startPoolIdx + i) % pool.length];
    picked.push({
      product: prod,
      slotIndex: i,
      cyclePass: Math.floor(i / pool.length)
    });
  }
  return picked;
}

/**
 * Organiza automáticamente los productos extraídos de 1 o varios PDFs intercalando
 * sus categorías/temas (round-robin) para que no se repita la misma categoría en días
 * consecutivos y asignando un enfoque sugerido equilibrado para cada producto/día.
 */
function organizeProductsByTheme(products = []) {
  const list = Array.isArray(products) ? products.filter((p) => p && p.name) : [];
  if (list.length <= 1) return list.map((p) => ({ ...p }));

  const buckets = new Map();
  for (const p of list) {
    const rawCat = String(p.category || '').trim()
      || (p.sourceFile ? String(p.sourceFile).replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() : '')
      || 'General';
    const key = rawCat.toLowerCase();
    if (!buckets.has(key)) buckets.set(key, { label: rawCat, items: [] });
    buckets.get(key).items.push({ ...p, category: String(p.category || rawCat).trim() });
  }

  const queues = [...buckets.values()].map((b) => b.items);
  const interleaved = [];
  let added = true;
  while (added) {
    added = false;
    for (const q of queues) {
      if (q.length) {
        interleaved.push(q.shift());
        added = true;
      }
    }
  }

  const angleRotation = [
    'detallar_pedido',
    'como_solicitar',
    'beneficios_diferenciales',
    'precios_ofertas',
    'preguntas_frecuentes',
    'casos_exito'
  ];

  return interleaved.map((p, idx) => ({
    ...p,
    recommendedAngle: p.recommendedAngle || (
      p.price && idx % 3 === 1
        ? 'precios_ofertas'
        : angleRotation[idx % angleRotation.length]
    )
  }));
}

/**
 * Genera el calendario diario de lanzamientos para los próximos N días de una página,
 * indicando tema/categoría, producto con precio y enfoque editorial recomendado para cada día.
 */
function buildProductCalendar(brand, days = 14) {
  const safeDays = Math.max(1, Math.min(31, Number(days || 14)));
  const tz = brand?.schedule?.timezone || 'America/Santiago';
  const scheduledTime = brand?.schedule?.time || '11:00';
  const scheduleEnabled = Boolean(brand?.schedule?.enabled);
  const topicMode = resolveBrandTopicMode(brand);
  const customScope = resolveBrandCustomScope(brand);
  const allProducts = Array.isArray(brand?.products) ? brand.products : [];
  const activeAngles = sanitizeContentAngles(brand?.contentAngles);
  const angleById = new Map(CONTENT_ANGLE_OPTIONS.map((o) => [o.id, o]));
  const out = [];

  for (let d = 0; d < safeDays; d++) {
    const dateKey = getLocalDateKey(tz, d);
    const weekdayKey = getWeekdayKeyForDate(dateKey);
    const dt = new Date(`${dateKey}T12:00:00Z`);
    const weekday = new Intl.DateTimeFormat('es-CL', { weekday: 'short', timeZone: 'UTC' }).format(dt).replace(/\.$/, '');
    const dayLabel = new Intl.DateTimeFormat('es-CL', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(dt).replace(/\.$/, '');

    let prodSummary = null;
    let isOverride = false;
    let productIndex = -1;
    let themeLabel = '';
    let recommendedAngleId = activeAngles[d % activeAngles.length] || 'detallar_pedido';

    if (topicMode === 'custom' && customScope === 'all_days' && String(brand?.customTopic || '').trim()) {
      const cp = buildCustomTopicProduct(brand, brand.customTopic);
      prodSummary = { id: cp.id, name: cp.name, price: cp.price || '', source: 'custom_all_days' };
      themeLabel = 'Tema personalizado';
      isOverride = true;
    } else if (topicMode === 'custom' && customScope === 'per_day') {
      const entry = resolveCustomDayEntry(brand, dateKey);
      if (entry?.productId) {
        const foundIdx = allProducts.findIndex((p) => p.id === entry.productId);
        if (foundIdx >= 0) {
          const p = allProducts[foundIdx];
          prodSummary = { id: p.id, name: p.name, price: p.price || '', category: p.category || '', source: p.source || 'pdf_catalog' };
          themeLabel = p.category || (p.sourceFile ? p.sourceFile.replace(/\.pdf$/i, '') : '');
          recommendedAngleId = p.recommendedAngle || recommendedAngleId;
          productIndex = foundIdx;
          isOverride = true;
        }
      } else if (entry?.text) {
        const cp = buildCustomTopicProduct(brand, entry.text);
        prodSummary = { id: cp.id, name: cp.name, price: cp.price || '', source: 'custom_per_day' };
        themeLabel = 'Tema del día';
        isOverride = true;
      }
    }

    if (!prodSummary) {
      const picked = pickProductForDay(brand, d);
      if (picked?.product) {
        const p = picked.product;
        prodSummary = {
          id: p.id,
          name: p.name,
          price: p.price || '',
          category: p.category || '',
          source: p.source || 'detected'
        };
        themeLabel = p.category || (p.sourceFile ? p.sourceFile.replace(/\.pdf$/i, '') : '');
        recommendedAngleId = p.recommendedAngle || recommendedAngleId;
        productIndex = picked.productIndex;
        isOverride = Boolean(picked.isOverride);
      }
    }

    const angObj = angleById.get(recommendedAngleId) || CONTENT_ANGLE_OPTIONS[0];

    out.push({
      dayOffset: d,
      date: dateKey,
      weekdayKey,
      weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
      dayLabel,
      isToday: d === 0,
      isTomorrow: d === 1,
      scheduledTime,
      scheduleEnabled,
      topicMode,
      customScope,
      isOverride,
      productIndex,
      themeLabel: themeLabel || 'Catálogo general',
      recommendedAngleId: angObj.id,
      recommendedAngleLabel: angObj.shortLabel,
      product: prodSummary
    });
  }
  return out;
}

function buildTopicForAngle({ brand, product, angleId, customInstruction = '', slotIndex = 0 }) {
  const brandName = String(brand?.name || 'Tu Marca').trim();
  const prodName = String(product?.name || brandName).trim();
  const prodShort = shortProductName(prodName, 50);
  const domain = cleanBrandDomain(product?.ctaUrl || brand?.website || brand?.deepProfile?.discoveredWebsite || '');
  const wa = cleanBrandWhatsapp(brand?.whatsapp || '');
  const igHandle = String(brand?.deepProfile?.instagramUsername || brand?.credentials?.instagram?.oauthUsername || '').trim();
  const contactDisplay = domain || igHandle || wa || brandName;
  const price = String(product?.price || '').trim();
  const pdfSummary = Array.isArray(brand?.businessDocs) && brand.businessDocs.length
    ? brand.businessDocs.map((d) => d.businessSummary).filter(Boolean).join(' ')
    : '';
  const summary = preserveCompleteText(
    product?.description || product?.summary || pdfSummary || brand?.deepProfile?.summary || `Conoce ${prodName} de ${brandName}: atención rápida, transparente y profesional.`,
    320
  );
  const features = Array.isArray(product?.features) && product.features.length
    ? product.features.filter(Boolean).map((f) => preserveCompleteText(f, 180))
    : [
        summary,
        price ? `Disponible hoy con tarifa clara: ${price}.` : `Respaldo directo y atención dedicada de ${brandName}.`,
        domain ? `Solicítalo online en ${domain}${wa ? ` o vía WhatsApp ${wa}` : ''}.` : (wa ? `Escríbenos directamente al WhatsApp ${wa}.` : `Atención personalizada en ${brandName}.`)
      ];
  const steps = Array.isArray(product?.howToOrder) && product.howToOrder.length >= 3
    ? product.howToOrder.map((st) => preserveCompleteText(st, 180))
    : [
        domain
          ? `Ingresa a ${domain}${wa ? ` o escríbenos al ${wa}` : ''} y selecciona "${prodShort}".`
          : `Escríbenos${wa ? ` al ${wa}` : ` por mensaje directo en ${igHandle || brandName}`} indicando "${prodShort}".`,
        'Completa o envíanos los datos necesarios para preparar tu solicitud.',
        'Revisa la confirmación y recibe tu pedido listo sin complicaciones.'
      ];
  const benefits = Array.isArray(product?.benefits) && product.benefits.length
    ? product.benefits.filter(Boolean).map((bf) => preserveCompleteText(bf, 180))
    : [
        features[0] || `Calidad profesional en ${prodShort} con atención ágil.`,
        price ? `Condiciones claras y valor transparente: ${price}.` : `Respaldo oficial y garantía directa de ${brandName}.`,
        `Soporte cercano y contacto directo en ${contactDisplay}.`
      ];

  const customNote = preserveCompleteText(customInstruction, 220);
  const productMediaMeta = {
    preferredTemplateId: String(product?.preferredTemplateId || '').trim(),
    productImageUrl: String(product?.imageUrl || '').trim(),
    productImageConfig: (product?.imageConfig && typeof product.imageConfig === 'object') ? product.imageConfig : null
  };

  const attachProductMeta = (topicObj) => ({ ...productMediaMeta, ...topicObj });

  switch (angleId) {
    case 'como_solicitar':
      return attachProductMeta({
        slug: `como-solicitar-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'como_solicitar',
        angleLabel: 'CÓMO SOLICITAR PASO A PASO',
        customNote,
        tag: `CÓMO SOLICITAR · ${brandName.toUpperCase()}`,
        headline: prodShort,
        accent: 'Cómo solicitarlo paso a paso',
        detailDescription: `Pedir ${prodName} en ${brandName} es simple, guiado y sin fricción. Sigue estos 3 pasos para recibirlo rápido.`,
        subQuoteHtml: `Solicita <span class="hl">${prodName}</span> paso a paso en <span class="hl">${contactDisplay}</span>.`,
        painUser: '@cliente_nuevo',
        painMsg: `¿Cómo pido ${prodShort}? En otros lados es súper enredado.`,
        painPill: 'Trámites largos sin orientación',
        winUser: '@cliente_feliz',
        winMsg: `Seguí los 3 pasos en ${brandName} y mi ${prodShort} quedó listo rapidísimo.`,
        panelTitle: `PASO A PASO · ${prodShort.toUpperCase()}`,
        ctaLabel: 'SOLICITAR AHORA',
        ctaUrl: domain,
        palette: brand?.palette || 'nycIndigo',
        cards: [
          { icon: '1️⃣', title: 'Paso 1 · Inicia tu solicitud', desc: steps[0], tag: 'PASO 1', time: 'Paso 1' },
          { icon: '2️⃣', title: 'Paso 2 · Envía tus datos', desc: steps[1], tag: 'PASO 2', time: 'Paso 2' },
          { icon: '3️⃣', title: 'Paso 3 · Recibe tu entrega', desc: steps[2], tag: 'LISTO', time: 'Paso 3' }
        ]
      });

    case 'precios_ofertas':
      return attachProductMeta({
        slug: `oferta-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'precios_ofertas',
        angleLabel: 'PRECIOS Y OFERTAS',
        customNote,
        tag: `PRECIO Y VALOR · ${brandName.toUpperCase()}`,
        headline: prodShort,
        accent: price && price.length <= 22 ? (/^\$/.test(price) ? `Desde ${price}` : `Valor: ${price}`) : 'Tarifas claras y transparentes',
        detailDescription: summary,
        subQuoteHtml: `Aprovecha <span class="hl">${prodName}</span> ${price ? `(${price})` : 'con atención directa'} en <span class="hl">${brandName}</span>.`,
        painUser: '@cotizando_hoy',
        painMsg: `Me cobran de más por ${prodShort} y nunca explican qué incluye.`,
        painPill: 'Precios poco claros y letra chica',
        winUser: '@cliente_ahorro',
        winMsg: `Excelente valor por ${prodShort} y total transparencia en ${brandName}.`,
        panelTitle: `TARIFAS Y VALOR · ${prodShort.toUpperCase()}`,
        ctaLabel: price && price.length <= 14 ? `PEDIR (${price})` : 'SOLICITAR HOY',
        ctaUrl: domain,
        palette: brand?.palette || 'nycCoral',
        cards: [
          { icon: '🏷️', title: price ? `Valor: ${price}` : 'Tarifa transparente', desc: features[0], tag: 'PRECIO', time: shortPriceToken(price, 'HOY') },
          { icon: '📦', title: 'Qué incluye tu pedido', desc: features[1] || summary, tag: 'INCLUYE', time: '100%' },
          { icon: '⚡', title: 'Pedido directo hoy', desc: wa ? `Escríbenos al ${wa}${domain ? ` o ingresa a ${domain}` : ''}.` : `Disponible directamente en ${contactDisplay}.`, tag: 'ONLINE', time: 'HOY' }
        ]
      });

    case 'preguntas_frecuentes': {
      const faqs = Array.isArray(brand?.deepProfile?.faqs) ? brand.deepProfile.faqs.filter((f) => f?.q && f?.a) : [];
      const q1 = faqs[0]?.q || `¿Qué incluye ${prodShort}?`;
      const a1 = preserveCompleteText(faqs[0]?.a || features[0] || summary, 180);
      const q2 = faqs[1]?.q || '¿Cómo y cuánto demora la entrega?';
      const a2 = preserveCompleteText(faqs[1]?.a || steps[2] || 'Proceso ágil y 100% digital con confirmación directa.', 180);
      const q3 = faqs[2]?.q || (price ? '¿Cuál es su valor y cómo pedirlo?' : '¿Cómo puedo solicitarlo hoy?');
      const a3 = preserveCompleteText(faqs[2]?.a || `${price ? `Valor: ${price}. ` : ''}${steps[0]}`, 180);
      return attachProductMeta({
        slug: `faq-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'preguntas_frecuentes',
        angleLabel: 'PREGUNTAS FRECUENTES (FAQ)',
        customNote,
        tag: `DUDAS FRECUENTES · ${brandName.toUpperCase()}`,
        headline: prodShort,
        accent: 'Respondemos tus dudas clave',
        detailDescription: `Todo lo que necesitas saber antes de solicitar ${prodName} en ${brandName}, explicado de forma clara y directa.`,
        subQuoteHtml: `Resuelve tus dudas sobre <span class="hl">${prodName}</span> con <span class="hl">${brandName}</span>.`,
        painUser: '@usuario_duda',
        painMsg: `¿Qué incluye ${prodShort} y cómo puedo pedirlo hoy?`,
        painPill: 'Dudas sin responder antes de pedir',
        winUser: '@cliente_seguro',
        winMsg: `Me explicaron todo clarísimo y recibí mi ${prodShort} sin problemas.`,
        panelTitle: `FAQ · ${prodShort.toUpperCase()}`,
        ctaLabel: 'CONSULTAR HOY',
        ctaUrl: domain,
        palette: brand?.palette || 'nycTeal',
        cards: [
          { icon: '❓', title: preserveCompleteText(q1, 62), desc: a1, tag: 'FAQ 1', time: '01' },
          { icon: '⏱️', title: preserveCompleteText(q2, 62), desc: a2, tag: 'FAQ 2', time: '02' },
          { icon: '🛡️', title: preserveCompleteText(q3, 62), desc: a3, tag: 'FAQ 3', time: '03' }
        ]
      });
    }

    case 'casos_exito':
      return attachProductMeta({
        slug: `confianza-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'casos_exito',
        angleLabel: 'PRUEBA SOCIAL Y CONFIANZA',
        customNote,
        tag: `RESPALDO REAL · ${brandName.toUpperCase()}`,
        headline: prodShort,
        accent: `Por qué confían en ${brandName}`,
        detailDescription: summary,
        subQuoteHtml: `Clientes satisfechos eligen <span class="hl">${prodName}</span> en <span class="hl">${brandName}</span>.`,
        painUser: '@buscando_calidad',
        painMsg: `¿De verdad cumplen rápido y bien con ${prodShort}?`,
        painPill: 'Malas experiencias y poca confianza',
        winUser: '@cliente_verificado',
        winMsg: `100% recomendados en ${brandName}, recibí mi ${prodShort} impecable y a tiempo.`,
        panelTitle: `CONFIANZA VERIFICADA · ${brandName.toUpperCase()}`,
        ctaLabel: 'SOLICITAR HOY',
        ctaUrl: domain,
        palette: brand?.palette || 'trimixPink',
        cards: [
          { icon: '⭐', title: 'Calidad comprobada', desc: benefits[0], tag: '5 ★', time: '5 ★' },
          { icon: '🛡️', title: 'Transparencia y respaldo', desc: benefits[1] || features[0], tag: 'SEGURO', time: '100%' },
          { icon: '💬', title: 'Atención cercana y directa', desc: benefits[2] || `Soporte rápido en ${contactDisplay}.`, tag: 'DIRECTO', time: 'HOY' }
        ]
      });

    case 'beneficios_diferenciales':
      return attachProductMeta({
        slug: `beneficios-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'beneficios_diferenciales',
        angleLabel: 'BENEFICIOS Y POR QUÉ ELEGIRNOS',
        customNote,
        tag: `POR QUÉ ELEGIRNOS · ${brandName.toUpperCase()}`,
        headline: prodShort,
        accent: price && price.length <= 20 ? `${price} · Ventajas reales` : `Por qué elegir ${brandName}`,
        detailDescription: summary,
        subQuoteHtml: `Descubre las ventajas reales de <span class="hl">${prodName}</span> en <span class="hl">${brandName}</span>.`,
        painUser: '@cliente_cansado',
        painMsg: `Siempre demoran en entregar ${prodShort} y nadie da seguimiento.`,
        painPill: 'Demoras y procesos anticuados',
        winUser: '@cliente_pro',
        winMsg: `Con ${brandName} obtuve ${prodShort} rápido, claro y sin estrés.`,
        panelTitle: `BENEFICIOS · ${prodShort.toUpperCase()}`,
        ctaLabel: 'SOLICITAR AHORA',
        ctaUrl: domain,
        palette: brand?.palette || 'nycRoyal',
        cards: [
          { icon: '🚀', title: 'Rapidez y eficiencia', desc: benefits[0], tag: 'CLAVE', time: '01' },
          { icon: '💎', title: 'Calidad garantizada', desc: benefits[1] || features[0], tag: 'PRO', time: '02' },
          { icon: '🎯', title: 'Proceso simple sin fricción', desc: benefits[2] || steps[0], tag: 'SIMPLE', time: '03' }
        ]
      });

    case 'detallar_pedido':
    default:
      return attachProductMeta({
        slug: `detalle-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'detallar_pedido',
        angleLabel: 'DETALLE DEL PRODUCTO',
        customNote,
        tag: `QUÉ INCLUYE · ${brandName.toUpperCase()}`,
        headline: prodShort,
        accent: price && price.length <= 22 ? `${price} · Disponible online` : 'Todo lo que incluye tu pedido',
        detailDescription: summary,
        subQuoteHtml: `Conoce en detalle <span class="hl">${prodName}</span>: ${summary}`,
        painUser: '@cliente_buscando',
        painMsg: `Necesito ${prodShort} bien detallado y con atención confiable.`,
        painPill: 'Entregas incompletas y poco claras',
        winUser: '@cliente_feliz',
        winMsg: `${prodShort} de ${brandName} superó mis expectativas, completísimo.`,
        panelTitle: `QUÉ INCLUYE · ${prodShort.toUpperCase()}`,
        ctaLabel: 'PEDIR AHORA',
        ctaUrl: domain,
        palette: brand?.palette || 'nycCoral',
        cards: [
          { icon: '📦', title: makeShortBulletTitle(features[0], 'Qué incluye'), desc: features[0], tag: 'INCLUYE', time: '01' },
          { icon: '✨', title: makeShortBulletTitle(features[1] || benefits[0], 'Especificaciones y detalle'), desc: features[1] || benefits[0], tag: 'DETALLE', time: '02' },
          { icon: '📲', title: makeShortBulletTitle(features[2] || steps[0], 'Entrega y solicitud'), desc: features[2] || steps[0], tag: 'PEDIR', time: shortPriceToken(price, '03') }
        ]
      });
  }
}

/**
 * Construye los 3 temas de Historias + 1 tema Feed completo respetando estrictamente
 * los modos mutuamente excluyentes (NO se sobreponen):
 *   - topicMode === 'auto': rotación automática diaria de productos del catálogo (o explicitProductIndex).
 *   - topicMode === 'custom' + customScope === 'all_days': el tema/producto definido por el cliente para todos los días.
 *   - topicMode === 'custom' + customScope === 'per_day': el producto (con precio) o texto elegido para ese día específico.
 */
function buildDailyBatchForBrand(brand, dayOffset = 0, customTopicOverride = '', explicitProductIndex = null, overrideStoriesProductCount = null) {
  const angles = sanitizeContentAngles(brand?.contentAngles);
  const customInstruction = String(brand?.contentCustomPrompt || '').trim();
  const topicMode = resolveBrandTopicMode(brand);
  const customScope = resolveBrandCustomScope(brand);
  const allProducts = Array.isArray(brand?.products) ? brand.products : [];
  const dailyStoriesProductCount = sanitizeDailyStoriesCount(
    overrideStoriesProductCount !== null && overrideStoriesProductCount !== undefined
      ? overrideStoriesProductCount
      : (brand?.dailyStoriesProductCount || 1)
  );

  const buildFromProduct = (prod, { isCustomTopic = false, productIndex = 0, nextProduct = null, multiStoryProducts = null } = {}) => {
    let storyTopics;
    if (Array.isArray(multiStoryProducts) && multiStoryProducts.length > 1) {
      // Modo multi-producto diario (hasta 20 productos/día): SOLO aplica a las Historias.
      // Cada Historia destaca un producto distinto del día con su precio y enfoque asignado.
      storyTopics = multiStoryProducts.map((entry, i) => {
        const angleId = angles[(i + (entry.cyclePass || 0)) % angles.length];
        return buildTopicForAngle({ brand, product: entry.product, angleId, customInstruction, slotIndex: i });
      });
    } else {
      const storyAngles = [angles[0], angles[1 % angles.length], angles[2 % angles.length]];
      storyTopics = storyAngles.map((angleId, i) =>
        buildTopicForAngle({ brand, product: prod, angleId, customInstruction, slotIndex: i })
      );
    }
    // El Post Cuadrado (feedTopic) y el Video Reel siempre destacan 1 solo producto (el principal del día).
    const primaryAngle = angles.includes('detallar_pedido') ? 'detallar_pedido' : angles[0];
    const feedBase = buildTopicForAngle({ brand, product: prod, angleId: primaryAngle, customInstruction, slotIndex: 99 });
    if (angles.includes('como_solicitar') && primaryAngle !== 'como_solicitar') {
      const howStep = Array.isArray(prod.howToOrder) && prod.howToOrder[0]
        ? prod.howToOrder[0]
        : (feedBase.ctaUrl ? `Pídelo directo en ${feedBase.ctaUrl}` : `Escríbenos para solicitar ${prod.name}`);
      feedBase.cards[2] = {
        icon: '📲',
        title: 'Cómo solicitarlo hoy',
        desc: preserveCompleteText(howStep, 220),
        tag: 'PEDIR',
        time: 'RÁPIDO'
      };
    }
    return {
      product: prod,
      productIndex,
      totalProducts: Math.max(1, allProducts.length),
      nextProduct: nextProduct || allProducts[(productIndex + 1) % Math.max(1, allProducts.length)] || prod,
      dailyStoriesProductCount: Array.isArray(multiStoryProducts) && multiStoryProducts.length > 1 ? multiStoryProducts.length : 1,
      storyProducts: Array.isArray(multiStoryProducts) && multiStoryProducts.length > 1
        ? multiStoryProducts.map((e) => ({ id: e.product.id, name: e.product.name, price: e.product.price || '' }))
        : [{ id: prod.id, name: prod.name, price: prod.price || '' }],
      isCustomTopic,
      topicMode,
      customScope,
      angles,
      storyTopics,
      feedTopic: feedBase
    };
  };

  // Override puntual enviado en la llamada (solo cuando se especifica explícitamente)
  const overrideText = String(customTopicOverride || '').trim();
  if (overrideText) {
    const customProd = buildCustomTopicProduct(brand, overrideText);
    return buildFromProduct(customProd, { isCustomTopic: true });
  }

  // Modo personalizado (mutuamente excluyente con automático)
  if (topicMode === 'custom') {
    if (customScope === 'per_day') {
      const tz = brand?.schedule?.timezone || 'America/Santiago';
      const targetDate = getLocalDateKey(tz, dayOffset);
      const nextDate = getLocalDateKey(tz, Number(dayOffset || 0) + 1);
      const entry = resolveCustomDayEntry(brand, targetDate);
      const nextEntry = resolveCustomDayEntry(brand, nextDate);

      let nextProdObj = null;
      if (nextEntry?.productId) nextProdObj = allProducts.find((p) => p.id === nextEntry.productId) || null;
      else if (nextEntry?.text) nextProdObj = buildCustomTopicProduct(brand, nextEntry.text);

      if (entry?.productId) {
        const idx = allProducts.findIndex((p) => p.id === entry.productId);
        if (idx >= 0) {
          return buildFromProduct(allProducts[idx], { isCustomTopic: false, productIndex: idx, nextProduct: nextProdObj });
        }
      }
      if (entry?.text) {
        const customProd = buildCustomTopicProduct(brand, entry.text);
        return buildFromProduct(customProd, { isCustomTopic: true, nextProduct: nextProdObj });
      }
    } else if (String(brand?.customTopic || '').trim()) {
      const customProd = buildCustomTopicProduct(brand, brand.customTopic);
      return buildFromProduct(customProd, { isCustomTopic: true, nextProduct: customProd });
    }
  }

  // Modo automático (diferentes productos cada día; soporta hasta 20 productos diarios en Historias)
  const picked = pickProductForDay(brand, dayOffset, explicitProductIndex);
  if (!picked) {
    return null;
  }

  const multiStoryProducts = dailyStoriesProductCount > 1
    ? pickProductsForStoriesDay(brand, dayOffset, dailyStoriesProductCount, explicitProductIndex)
    : null;

  return buildFromProduct(picked.product, {
    isCustomTopic: false,
    productIndex: picked.productIndex,
    nextProduct: picked.nextProduct,
    multiStoryProducts
  });
}

module.exports = {
  CONTENT_ANGLE_OPTIONS,
  DEFAULT_CONTENT_ANGLES,
  WEEKDAY_KEYS,
  sanitizeContentAngles,
  sanitizeDailyStoriesCount,
  cleanBrandDomain,
  cleanBrandWhatsapp,
  resolveBrandTopicMode,
  resolveBrandCustomScope,
  resolveCustomDayEntry,
  getWeekdayKeyForDate,
  buildBrandGroundedTopics,
  getLocalDateKey,
  diffCalendarDays,
  pickProductForDay,
  pickProductsForStoriesDay,
  organizeProductsByTheme,
  buildProductCalendar,
  buildCustomTopicProduct,
  buildTopicForAngle,
  buildDailyBatchForBrand
};
