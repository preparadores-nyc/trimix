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

function truncateClean(txt, maxLen = 110) {
  const s = String(txt || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > 20 ? cut.slice(0, sp) : cut).trim()}…`;
}

function shortProductName(name, maxLen = 44) {
  const s = String(name || 'Nuestro Servicio').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const sp = cut.lastIndexOf(' ');
  return (sp > 14 ? cut.slice(0, sp) : cut).trim();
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
  const beforeSep = clean.split(/[:–—|·]/)[0].trim();
  const base = beforeSep.length >= 6 && beforeSep.length <= 32 ? beforeSep : clean;
  if (base.length <= 32) return base;
  const cut = base.slice(0, 32);
  const sp = cut.lastIndexOf(' ');
  return (sp > 10 ? cut.slice(0, sp) : cut).trim();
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

  return {
    id: `tema-cliente-${Date.now()}`,
    name: finalName,
    summary: customNote || matched?.summary || `${cleanTopic} en ${brandName}.`,
    description: customNote || matched?.description || `${cleanTopic}. Disponible con atención rápida y directa en ${brandName}.`,
    price: finalPrice,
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

/**
 * Rota automáticamente entre los productos identificados de la página:
 * cada día del calendario habla de un producto distinto, respetando el orden
 * y las fijaciones por fecha configuradas por el usuario en `calendarConfig`.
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
 * Genera el calendario diario de lanzamientos para los próximos N días de una página.
 */
function buildProductCalendar(brand, days = 14) {
  const safeDays = Math.max(1, Math.min(31, Number(days || 14)));
  const tz = brand?.schedule?.timezone || 'America/Santiago';
  const scheduledTime = brand?.schedule?.time || '11:00';
  const scheduleEnabled = Boolean(brand?.schedule?.enabled);
  const topicMode = resolveBrandTopicMode(brand);
  const customScope = resolveBrandCustomScope(brand);
  const allProducts = Array.isArray(brand?.products) ? brand.products : [];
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

    if (topicMode === 'custom' && customScope === 'all_days' && String(brand?.customTopic || '').trim()) {
      const cp = buildCustomTopicProduct(brand, brand.customTopic);
      prodSummary = { id: cp.id, name: cp.name, price: cp.price || '', source: 'custom_all_days' };
      isOverride = true;
    } else if (topicMode === 'custom' && customScope === 'per_day') {
      const entry = resolveCustomDayEntry(brand, dateKey);
      if (entry?.productId) {
        const foundIdx = allProducts.findIndex((p) => p.id === entry.productId);
        if (foundIdx >= 0) {
          const p = allProducts[foundIdx];
          prodSummary = { id: p.id, name: p.name, price: p.price || '', source: p.source || 'pdf_catalog' };
          productIndex = foundIdx;
          isOverride = true;
        }
      } else if (entry?.text) {
        const cp = buildCustomTopicProduct(brand, entry.text);
        prodSummary = { id: cp.id, name: cp.name, price: cp.price || '', source: 'custom_per_day' };
        isOverride = true;
      }
    }

    if (!prodSummary) {
      const picked = pickProductForDay(brand, d);
      if (picked?.product) {
        prodSummary = {
          id: picked.product.id,
          name: picked.product.name,
          price: picked.product.price || '',
          source: picked.product.source || 'detected'
        };
        productIndex = picked.productIndex;
        isOverride = Boolean(picked.isOverride);
      }
    }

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
      product: prodSummary
    });
  }
  return out;
}

function buildTopicForAngle({ brand, product, angleId, customInstruction = '', slotIndex = 0 }) {
  const brandName = String(brand?.name || 'Tu Marca').trim();
  const prodName = String(product?.name || brandName).trim();
  const prodShort = shortProductName(prodName, 36);
  const domain = cleanBrandDomain(product?.ctaUrl || brand?.website || brand?.deepProfile?.discoveredWebsite || '');
  const wa = cleanBrandWhatsapp(brand?.whatsapp || '');
  const igHandle = String(brand?.deepProfile?.instagramUsername || brand?.credentials?.instagram?.oauthUsername || '').trim();
  const contactDisplay = domain || igHandle || wa || brandName;
  const price = String(product?.price || '').trim();
  const pdfSummary = Array.isArray(brand?.businessDocs) && brand.businessDocs.length
    ? brand.businessDocs.map((d) => d.businessSummary).filter(Boolean).join(' ')
    : '';
  const summary = truncateClean(
    product?.description || product?.summary || pdfSummary || brand?.deepProfile?.summary || `Conoce ${prodName} de ${brandName}: atención rápida, transparente y profesional.`,
    165
  );
  const features = Array.isArray(product?.features) && product.features.length
    ? product.features.filter(Boolean)
    : [
        summary,
        price ? `Disponible hoy con ${price}` : `Respaldo directo de ${brandName}`,
        domain ? `Disponible en ${domain}` : (wa ? `Escríbenos al ${wa}` : `Atención personalizada en ${brandName}`)
      ];
  const steps = Array.isArray(product?.howToOrder) && product.howToOrder.length >= 3
    ? product.howToOrder
    : [
        domain
          ? `Ingresa a ${domain}${wa ? ` o escríbenos al ${wa}` : ''} por "${prodShort}"`
          : `Escríbenos${wa ? ` al ${wa}` : ` por DM en ${igHandle || brandName}`} indicando "${prodShort}"`,
        'Envíanos los datos básicos o requerimientos de tu pedido',
        'Confirma los detalles y recibe tu entrega lista'
      ];
  const benefits = Array.isArray(product?.benefits) && product.benefits.length
    ? product.benefits.filter(Boolean)
    : [
        features[0] || `Calidad profesional en ${prodShort}`,
        price ? `Valor transparente: ${price}` : `Respaldo directo de ${brandName}`,
        `Contacto rápido vía ${contactDisplay}`
      ];

  const customNote = String(customInstruction || '').trim();
  const withCustom = (base) => (customNote ? truncateClean(`${base} ${customNote}`, 170) : base);

  switch (angleId) {
    case 'como_solicitar':
      return {
        slug: `como-solicitar-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'como_solicitar',
        angleLabel: 'CÓMO SOLICITAR',
        tag: `CÓMO SOLICITAR · ${brandName.toUpperCase().slice(0, 16)}`,
        headline: prodShort,
        accent: 'Cómo pedirlo en 3 pasos',
        detailDescription: withCustom(`Solicita ${prodName} en ${brandName} en minutos: ${truncateClean(steps[0], 95)}.`),
        subQuoteHtml: `Solicita <span class="hl">${prodName}</span> paso a paso en <span class="hl">${contactDisplay}</span>.`,
        painUser: '@cliente_nuevo',
        painMsg: `¿Cómo pido ${prodShort}? En otros lados es súper enredado.`,
        painPill: 'Trámites largos sin orientación',
        winUser: '@cliente_feliz',
        winMsg: `¡Seguí los 3 pasos en ${brandName} y mi ${prodShort} quedó listo rapidísimo!`,
        panelTitle: `PASO A PASO · ${prodShort.toUpperCase()}`,
        ctaLabel: 'SOLICITAR AHORA',
        ctaUrl: domain,
        palette: brand?.palette || 'nycIndigo',
        cards: [
          { icon: '1️⃣', title: '1. Inicia tu solicitud', desc: truncateClean(steps[0], 86), tag: 'PASO 1', time: 'Paso 1' },
          { icon: '2️⃣', title: '2. Envía tus datos', desc: truncateClean(steps[1], 86), tag: 'PASO 2', time: 'Paso 2' },
          { icon: '3️⃣', title: '3. Recibe tu pedido', desc: truncateClean(steps[2], 86), tag: 'LISTO', time: 'Paso 3' }
        ]
      };

    case 'precios_ofertas':
      return {
        slug: `oferta-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'precios_ofertas',
        angleLabel: 'PRECIO Y OFERTA',
        tag: `OFERTA DEL DÍA · ${brandName.toUpperCase().slice(0, 16)}`,
        headline: prodShort,
        accent: price && price.length <= 16 ? (/^\$/.test(price) ? `Desde ${price}` : `Con ${price}`) : 'Tarifas claras hoy',
        detailDescription: withCustom(summary),
        subQuoteHtml: `Aprovecha <span class="hl">${prodName}</span> ${price ? `(${price})` : 'con atención directa'} en <span class="hl">${brandName}</span>.`,
        painUser: '@cotizando_hoy',
        painMsg: `Me cobran carísimo por ${prodShort} y no explican qué incluye.`,
        painPill: 'Precios poco claros',
        winUser: '@cliente_ahorro',
        winMsg: `Excelente valor por ${prodShort} y atención transparente en ${brandName}.`,
        panelTitle: `OFERTA · ${prodShort.toUpperCase()}`,
        ctaLabel: price ? `PEDIR (${price.slice(0, 14)})` : 'COTIZAR HOY',
        ctaUrl: domain,
        palette: brand?.palette || 'nycCoral',
        cards: [
          { icon: '🏷️', title: price ? `Valor: ${price}` : makeShortBulletTitle(features[0], 'Precio claro'), desc: truncateClean(features[0], 86), tag: 'OFERTA', time: price || 'HOY' },
          { icon: '📦', title: makeShortBulletTitle(features[1] || benefits[0], 'Incluye en tu pedido'), desc: truncateClean(features[1] || summary, 86), tag: 'INCLUYE', time: '100%' },
          { icon: '⚡', title: makeShortBulletTitle(steps[0], 'Pedido directo'), desc: truncateClean(wa ? `Pídelo hoy al ${wa}${domain ? ` o en ${domain}` : ''}` : `Disponible hoy en ${contactDisplay}`, 86), tag: 'ONLINE', time: 'HOY' }
        ]
      };

    case 'preguntas_frecuentes': {
      const firstFaq = Array.isArray(brand?.deepProfile?.faqs) && brand.deepProfile.faqs[0] ? brand.deepProfile.faqs[0] : null;
      return {
        slug: `faq-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'preguntas_frecuentes',
        angleLabel: 'DUDAS FRECUENTES',
        tag: `DUDAS CLAVE · ${brandName.toUpperCase().slice(0, 16)}`,
        headline: prodShort,
        accent: 'Tus dudas resueltas',
        detailDescription: withCustom(firstFaq ? `${firstFaq.q} ${firstFaq.a}` : summary),
        subQuoteHtml: `Resuelve tus dudas sobre <span class="hl">${prodName}</span> con <span class="hl">${brandName}</span>.`,
        painUser: '@usuario_duda',
        painMsg: `¿Qué incluye ${prodShort} y cómo puedo pedirlo hoy?`,
        painPill: 'Dudas antes de pedir',
        winUser: '@cliente_seguro',
        winMsg: `Me explicaron todo clarísimo y recibí mi ${prodShort} sin problemas.`,
        panelTitle: `FAQ · ${prodShort.toUpperCase()}`,
        ctaLabel: 'CONSULTAR HOY',
        ctaUrl: domain,
        palette: brand?.palette || 'nycTeal',
        cards: [
          { icon: '❓', title: firstFaq ? makeShortBulletTitle(firstFaq.q, '¿Qué incluye?') : '¿Qué incluye?', desc: truncateClean(firstFaq?.a || features[0], 86), tag: 'INCLUYE', time: '100%' },
          { icon: '⏱️', title: '¿Cómo se entrega?', desc: truncateClean(steps[2] || features[1] || summary, 86), tag: 'ENTREGA', time: 'ÁGIL' },
          { icon: '🛡️', title: '¿Dónde solicitar?', desc: truncateClean(wa ? `WhatsApp ${wa}${domain ? ` o ${domain}` : ''}` : `Directo en ${contactDisplay}`, 86), tag: 'DIRECTO', time: 'HOY' }
        ]
      };
    }

    case 'casos_exito':
      return {
        slug: `confianza-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'casos_exito',
        angleLabel: 'CLIENTES FELICES',
        tag: `RESPALDO REAL · ${brandName.toUpperCase().slice(0, 16)}`,
        headline: prodShort,
        accent: `Recomendado en ${shortProductName(brandName, 18)}`,
        detailDescription: withCustom(summary),
        subQuoteHtml: `Clientes eligen <span class="hl">${prodName}</span> en <span class="hl">${brandName}</span>.`,
        painUser: '@buscando_calidad',
        painMsg: `¿De verdad cumplen bien con ${prodShort}?`,
        painPill: 'Malas experiencias previas',
        winUser: '@cliente_vip',
        winMsg: `100% recomendados en ${brandName}, mi ${prodShort} llegó impecable.`,
        panelTitle: `EXPERIENCIA REAL · ${brandName.toUpperCase()}`,
        ctaLabel: 'SOLICITAR HOY',
        ctaUrl: domain,
        palette: brand?.palette || 'trimixPink',
        cards: [
          { icon: '⭐', title: makeShortBulletTitle(benefits[0], 'Calidad comprobada'), desc: truncateClean(benefits[0], 86), tag: 'TOP', time: '5 ★' },
          { icon: '🛡️', title: makeShortBulletTitle(benefits[1] || features[0], 'Transparencia total'), desc: truncateClean(benefits[1] || features[0], 86), tag: 'SEGURO', time: '100%' },
          { icon: '💬', title: makeShortBulletTitle(benefits[2] || steps[0], 'Atención directa'), desc: truncateClean(benefits[2] || `Contacto en ${contactDisplay}`, 86), tag: 'DIRECTO', time: 'HOY' }
        ]
      };

    case 'beneficios_diferenciales':
      return {
        slug: `beneficios-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'beneficios_diferenciales',
        angleLabel: 'BENEFICIOS CLAVE',
        tag: `BENEFICIOS · ${brandName.toUpperCase().slice(0, 16)}`,
        headline: prodShort,
        accent: price && price.length <= 14 ? `${price} · ${shortProductName(brandName, 16)}` : `Beneficios en ${shortProductName(brandName, 16)}`,
        detailDescription: withCustom(summary),
        subQuoteHtml: `Descubre las ventajas reales de <span class="hl">${prodName}</span> en <span class="hl">${brandName}</span>.`,
        painUser: '@cliente_cansado',
        painMsg: `Siempre demoran en entregar ${prodShort} y nadie da seguimiento.`,
        painPill: 'Demoras y poca atención',
        winUser: '@cliente_pro',
        winMsg: `Con ${brandName} obtuve ${prodShort} rápido y sin complicaciones.`,
        panelTitle: `VENTAJAS · ${prodShort.toUpperCase()}`,
        ctaLabel: 'VER BENEFICIOS',
        ctaUrl: domain,
        palette: brand?.palette || 'nycRoyal',
        cards: [
          { icon: '🚀', title: makeShortBulletTitle(benefits[0], 'Ventaja principal'), desc: truncateClean(benefits[0], 86), tag: 'CLAVE', time: '01' },
          { icon: '💎', title: makeShortBulletTitle(benefits[1] || features[0], 'Calidad superior'), desc: truncateClean(benefits[1] || features[0], 86), tag: 'PRO', time: '02' },
          { icon: '🎯', title: makeShortBulletTitle(benefits[2] || steps[0], 'Proceso simple'), desc: truncateClean(benefits[2] || steps[0], 86), tag: 'SIMPLE', time: '03' }
        ]
      };

    case 'detallar_pedido':
    default:
      return {
        slug: `detalle-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        productPrice: price,
        productDescription: summary,
        angleId: 'detallar_pedido',
        angleLabel: 'DETALLE DEL PRODUCTO',
        tag: `DESTACADO · ${brandName.toUpperCase().slice(0, 18)}`,
        headline: prodShort,
        accent: price && price.length <= 16 ? `${price} · Disponible hoy` : 'Disponible online hoy',
        detailDescription: withCustom(summary),
        subQuoteHtml: `Conoce en detalle <span class="hl">${prodName}</span>: ${truncateClean(summary, 95)}`,
        painUser: '@cliente_buscando',
        painMsg: `Necesito ${prodShort} bien detallado y con atención confiable.`,
        painPill: 'Entregas incompletas',
        winUser: '@cliente_feliz',
        winMsg: `${prodShort} de ${brandName} superó mis expectativas, completísimo.`,
        panelTitle: `QUÉ INCLUYE · ${prodShort.toUpperCase()}`,
        ctaLabel: 'PEDIR AHORA',
        ctaUrl: domain,
        palette: brand?.palette || 'nycCoral',
        cards: [
          { icon: '📦', title: makeShortBulletTitle(features[0], 'Incluido en el servicio'), desc: truncateClean(features[0], 86), tag: 'INCLUYE', time: '01' },
          { icon: '✨', title: makeShortBulletTitle(features[1] || benefits[0], 'Detalle y calidad'), desc: truncateClean(features[1] || benefits[0], 86), tag: 'DETALLE', time: '02' },
          { icon: '📲', title: makeShortBulletTitle(features[2] || steps[0], 'Cómo solicitar'), desc: truncateClean(features[2] || steps[0], 86), tag: 'PEDIR', time: price ? price.slice(0, 10) : '03' }
        ]
      };
  }
}

/**
 * Construye los 3 temas de Historias + 1 tema Feed completo respetando estrictamente
 * los modos mutuamente excluyentes (NO se sobreponen):
 *   - topicMode === 'auto': rotación automática diaria de productos del catálogo (o explicitProductIndex).
 *   - topicMode === 'custom' + customScope === 'all_days': el tema/producto definido por el cliente para todos los días.
 *   - topicMode === 'custom' + customScope === 'per_day': el producto (con precio) o texto elegido para ese día específico.
 */
function buildDailyBatchForBrand(brand, dayOffset = 0, customTopicOverride = '', explicitProductIndex = null) {
  const angles = sanitizeContentAngles(brand?.contentAngles);
  const customInstruction = String(brand?.contentCustomPrompt || '').trim();
  const topicMode = resolveBrandTopicMode(brand);
  const customScope = resolveBrandCustomScope(brand);
  const allProducts = Array.isArray(brand?.products) ? brand.products : [];

  const buildFromProduct = (prod, { isCustomTopic = false, productIndex = 0, nextProduct = null } = {}) => {
    const storyAngles = [angles[0], angles[1 % angles.length], angles[2 % angles.length]];
    const storyTopics = storyAngles.map((angleId, i) =>
      buildTopicForAngle({ brand, product: prod, angleId, customInstruction, slotIndex: i })
    );
    const primaryAngle = angles.includes('detallar_pedido') ? 'detallar_pedido' : angles[0];
    const feedBase = buildTopicForAngle({ brand, product: prod, angleId: primaryAngle, customInstruction, slotIndex: 99 });
    if (angles.includes('como_solicitar') && primaryAngle !== 'como_solicitar') {
      const howStep = Array.isArray(prod.howToOrder) && prod.howToOrder[0]
        ? prod.howToOrder[0]
        : (feedBase.ctaUrl ? `Pídelo directo en ${feedBase.ctaUrl}` : `Escríbenos para solicitar ${prod.name}`);
      feedBase.cards[2] = {
        icon: '📲',
        title: 'Cómo solicitarlo hoy',
        desc: truncateClean(howStep, 86),
        tag: 'PEDIR',
        time: 'RÁPIDO'
      };
    }
    return {
      product: prod,
      productIndex,
      totalProducts: Math.max(1, allProducts.length),
      nextProduct: nextProduct || allProducts[(productIndex + 1) % Math.max(1, allProducts.length)] || prod,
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

  // Modo automático (o fallback si el día en modo per_day quedó sin configurar)
  const picked = pickProductForDay(brand, dayOffset, explicitProductIndex);
  if (!picked) {
    return null;
  }

  return buildFromProduct(picked.product, {
    isCustomTopic: false,
    productIndex: picked.productIndex,
    nextProduct: picked.nextProduct
  });
}

module.exports = {
  CONTENT_ANGLE_OPTIONS,
  DEFAULT_CONTENT_ANGLES,
  WEEKDAY_KEYS,
  sanitizeContentAngles,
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
  buildProductCalendar,
  buildCustomTopicProduct,
  buildTopicForAngle,
  buildDailyBatchForBrand
};
