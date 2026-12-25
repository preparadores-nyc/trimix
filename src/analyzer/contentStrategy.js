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

/**
 * Construye un producto/tema enfocado cuando el cliente escribe manualmente
 * el tema exacto sobre el que quiere que hable el flyer.
 */
function buildCustomTopicProduct(brand, customTopic) {
  const cleanTopic = String(customTopic || '').replace(/\s+/g, ' ').trim();
  if (!cleanTopic) return null;
  const brandName = String(brand?.name || 'Tu Marca').trim();
  const domain = String(brand?.website || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const wa = String(brand?.whatsapp || '').trim();
  const customNote = String(brand?.contentCustomPrompt || '').trim();
  const priceMatch = cleanTopic.match(/(?:\$\s?\d[\d.,]*|\d+%\s*(?:off|dct[oó]|descuento)|2x1|gratis)/i);
  const detectedPrice = priceMatch ? priceMatch[0].trim() : '';

  // Si coincide con algún producto real del catálogo, heredamos su precio, URL y features
  const products = Array.isArray(brand?.products) ? brand.products : [];
  const lower = cleanTopic.toLowerCase();
  const matched = products.find((p) => {
    const pn = String(p?.name || '').toLowerCase();
    return pn.length >= 4 && (lower.includes(pn) || pn.includes(lower));
  }) || null;

  return {
    id: `tema-cliente-${Date.now()}`,
    name: cleanTopic,
    summary: customNote || matched?.summary || `${cleanTopic} — disponible hoy en ${brandName}.`,
    description: customNote || matched?.description || `Destacamos: ${cleanTopic}. Atención rápida, clara y profesional con ${brandName}.`,
    price: detectedPrice || matched?.price || '',
    features: matched?.features?.length
      ? matched.features
      : [
          `Tema principal de hoy: ${cleanTopic}`,
          `Calidad profesional y respaldo directo de ${brandName}`,
          domain ? `Disponible online en ${domain}${wa ? ` y WhatsApp ${wa}` : ''}` : 'Atención rápida y personalizada'
        ],
    howToOrder: matched?.howToOrder?.length
      ? matched.howToOrder
      : [
          `Escríbenos${wa ? ` al ${wa}` : ''}${domain ? ` o entra a ${domain}` : ''} mencionando "${shortProductName(cleanTopic, 34)}"`,
          'Cuéntanos los detalles de lo que necesitas en minutos',
          'Recibe atención inmediata y confirmación de tu pedido'
        ],
    benefits: matched?.benefits?.length
      ? matched.benefits
      : [
          `Soluciones claras para ${shortProductName(cleanTopic, 34)}`,
          'Proceso simple, rápido y sin vueltas',
          `Garantía y atención directa de ${brandName}`
        ],
    ctaUrl: matched?.ctaUrl || domain,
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
  const out = [];

  for (let d = 0; d < safeDays; d++) {
    const picked = pickProductForDay(brand, d);
    const dateKey = getLocalDateKey(tz, d);
    const dt = new Date(`${dateKey}T12:00:00Z`);
    const weekday = new Intl.DateTimeFormat('es-CL', { weekday: 'short', timeZone: 'UTC' }).format(dt).replace(/\.$/, '');
    const dayLabel = new Intl.DateTimeFormat('es-CL', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(dt).replace(/\.$/, '');
    out.push({
      dayOffset: d,
      date: dateKey,
      weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
      dayLabel,
      isToday: d === 0,
      isTomorrow: d === 1,
      scheduledTime,
      scheduleEnabled,
      isOverride: Boolean(picked?.isOverride),
      productIndex: picked ? picked.productIndex : -1,
      product: picked?.product
        ? {
            id: picked.product.id,
            name: picked.product.name,
            price: picked.product.price || '',
            source: picked.product.source || 'detected'
          }
        : null
    });
  }
  return out;
}

function buildTopicForAngle({ brand, product, angleId, customInstruction = '', slotIndex = 0 }) {
  const brandName = String(brand?.name || 'Tu Marca').trim();
  const prodName = String(product?.name || brandName).trim();
  const prodShort = shortProductName(prodName, 40);
  const domain = String(product?.ctaUrl || brand?.website || 'trimix-production.up.railway.app')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const wa = String(brand?.whatsapp || '').trim();
  const price = String(product?.price || brand?.deepProfile?.offers?.[0] || '').trim();
  const pdfSummary = Array.isArray(brand?.businessDocs) && brand.businessDocs.length
    ? brand.businessDocs.map((d) => d.businessSummary).filter(Boolean).join(' ')
    : '';
  const summary = truncateClean(
    product?.description || product?.summary || pdfSummary || brand?.deepProfile?.summary || `Conoce ${prodName} de ${brandName}: atención rápida, transparente y profesional.`,
    145
  );
  const features = Array.isArray(product?.features) && product.features.length
    ? product.features
    : [
        `Atención dedicada para ${prodShort} con respaldo profesional`,
        `Entrega ágil y clara a través de ${domain}`,
        price ? `Disponible con ${price} y asesoría directa` : 'Acompañamiento personalizado de inicio a fin'
      ];
  const steps = Array.isArray(product?.howToOrder) && product.howToOrder.length >= 3
    ? product.howToOrder
    : [
        `Ingresa a ${domain} o escríbenos${wa ? ` al ${wa}` : ''} indicando "${prodShort}"`,
        'Envíanos los datos básicos o requisitos de tu pedido para prepararlo',
        'Revisa el resultado, confirma los detalles y recibe tu entrega lista'
      ];
  const benefits = Array.isArray(product?.benefits) && product.benefits.length
    ? product.benefits
    : [
        `Resultados profesionales en ${prodShort} sin pérdidas de tiempo`,
        price ? `Condiciones claras (${price}) sin sorpresas ni letra chica` : 'Proceso transparente y acompañamiento directo',
        'Atención 100% online y soporte personalizado cuando lo necesites'
      ];

  const customNote = String(customInstruction || '').trim();
  const withCustom = (base) => (customNote ? truncateClean(`${base} ${customNote}`, 155) : base);

  switch (angleId) {
    case 'como_solicitar':
      return {
        slug: `como-solicitar-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        angleId: 'como_solicitar',
        angleLabel: 'CÓMO SOLICITAR',
        tag: `CÓMO SOLICITAR · ${prodShort.toUpperCase()}`,
        headline: `Cómo pedir ${prodShort}`,
        accent: 'en 3 simples pasos',
        detailDescription: withCustom(`Solicitar ${prodName} en ${brandName} es rápido, guiado y 100% online. Sigue estos 3 pasos y recíbelo sin complicaciones.`),
        subQuoteHtml: `Solicita <span class="hl">${prodName}</span> paso a paso en <span class="hl">${domain}</span> sin filas ni demoras.`,
        painUser: '@cliente_nuevo',
        painMsg: `¿Cómo puedo pedir ${prodShort}? En otros lados es súper enredado.`,
        painPill: 'Trámites largos y cero orientación',
        winUser: '@cliente_feliz',
        winMsg: `¡Seguí los 3 pasos en ${brandName} y mi ${prodShort} quedó listo al toque! 🚀`,
        panelTitle: `PASO A PASO · ${prodShort.toUpperCase()}`,
        ctaLabel: 'SOLICITAR AHORA',
        ctaUrl: domain,
        palette: brand?.palette || 'nycIndigo',
        cards: [
          { icon: '1️⃣', title: 'Paso 1 · Inicia tu solicitud', desc: truncateClean(steps[0], 86), tag: 'PASO 1', time: '1 min' },
          { icon: '2️⃣', title: 'Paso 2 · Envía tus datos', desc: truncateClean(steps[1], 86), tag: 'PASO 2', time: 'FÁCIL' },
          { icon: '3️⃣', title: 'Paso 3 · Recibe tu pedido', desc: truncateClean(steps[2], 86), tag: 'LISTO', time: 'RÁPIDO' }
        ]
      };

    case 'precios_ofertas':
      return {
        slug: `oferta-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        angleId: 'precios_ofertas',
        angleLabel: 'PRECIO Y OFERTA',
        tag: `OFERTA DEL DÍA · ${prodShort.toUpperCase()}`,
        headline: prodShort,
        accent: price ? (/^\$/.test(price) ? `desde ${price}` : `con ${price}`) : 'al mejor valor hoy',
        detailDescription: withCustom(`${summary} Aprovecha condiciones claras, cotización transparente y respuesta inmediata para tu pedido de ${prodName}.`),
        subQuoteHtml: `Aprovecha <span class="hl">${prodName}</span> ${price ? `(${price})` : 'con cotización transparente'} directo en <span class="hl">${brandName}</span>.`,
        painUser: '@cotizando_hoy',
        painMsg: `Me cobran carísimo por ${prodShort} y ni siquiera me muestran cómo queda.`,
        painPill: 'Precios inflados y poca claridad',
        winUser: '@cliente_ahorro',
        winMsg: `¡Excelente valor por ${prodShort} y atención transparente desde el minuto uno! 💎`,
        panelTitle: `VALOR Y BENEFICIOS · ${prodShort.toUpperCase()}`,
        ctaLabel: price ? `PEDIR (${price.slice(0, 14)})` : 'COTIZAR HOY',
        ctaUrl: domain,
        palette: brand?.palette || 'nycCoral',
        cards: [
          { icon: '🏷️', title: price ? `Tarifa destacada: ${price}` : 'Precio transparente', desc: truncateClean(features[0], 86), tag: 'OFERTA', time: 'HOY' },
          { icon: '📦', title: 'Todo incluido en tu pedido', desc: truncateClean(features[1] || summary, 86), tag: 'COMPLETO', time: '100%' },
          { icon: '⚡', title: 'Cotización y entrega ágil', desc: truncateClean(wa ? `Pídelo hoy vía WhatsApp ${wa} o en ${domain}` : `Disponible hoy mismo en ${domain}`, 86), tag: 'ONLINE', time: 'AHORA' }
        ]
      };

    case 'preguntas_frecuentes':
      return {
        slug: `faq-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        angleId: 'preguntas_frecuentes',
        angleLabel: 'DUDAS FRECUENTES',
        tag: `PREGUNTAS CLAVE · ${prodShort.toUpperCase()}`,
        headline: `Dudas sobre ${prodShort}`,
        accent: 'resueltas al instante',
        detailDescription: withCustom(`¿Pensando en pedir ${prodName}? Aquí respondemos las 3 preguntas que más nos hacen nuestros clientes antes de solicitarlo.`),
        subQuoteHtml: `Resuelve todas tus dudas sobre <span class="hl">${prodName}</span> con el equipo de <span class="hl">${brandName}</span>.`,
        painUser: '@usuario_duda',
        painMsg: `¿Cuánto demora ${prodShort} y qué necesito para empezar?`,
        painPill: 'Incertidumbre antes de pedir',
        winUser: '@cliente_seguro',
        winMsg: `¡Me explicaron todo clarísimo y recibí mi ${prodShort} sin problemas! ✅`,
        panelTitle: `FAQ · ${prodShort.toUpperCase()}`,
        ctaLabel: 'RESOLVER MI DUDA',
        ctaUrl: domain,
        palette: brand?.palette || 'nycTeal',
        cards: [
          { icon: '❓', title: '¿Qué incluye exactamente?', desc: truncateClean(features[0], 86), tag: 'INCLUYE', time: '100%' },
          { icon: '⏱️', title: '¿Cómo y en cuánto se entrega?', desc: truncateClean(steps[2] || 'Proceso 100% digital con entrega ágil y verificada', 86), tag: 'ÁGIL', time: 'EXPRESS' },
          { icon: '🛡️', title: '¿Cómo puedo pedirlo hoy?', desc: truncateClean(wa ? `Escríbenos a ${wa} o ingresa a ${domain}` : `Ingresa directo a ${domain} las 24 horas`, 86), tag: 'DIRECTO', time: '24/7' }
        ]
      };

    case 'casos_exito':
      return {
        slug: `confianza-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        angleId: 'casos_exito',
        angleLabel: 'CLIENTES FELICES',
        tag: `RESPALDO REAL · ${prodShort.toUpperCase()}`,
        headline: `Por qué confían en`,
        accent: prodShort,
        detailDescription: withCustom(`Cada semana ayudamos a más clientes con ${prodName}. Calidad comprobada, atención cercana y resultados que se notan desde el primer contacto.`),
        subQuoteHtml: `Clientes satisfechos eligen <span class="hl">${prodName}</span> en <span class="hl">${brandName}</span> por calidad y rapidez.`,
        painUser: '@buscando_calidad',
        painMsg: `¿De verdad cumplen bien con ${prodShort}? He tenido malas experiencias.`,
        painPill: 'Promesas incumplidas en otros sitios',
        winUser: '@cliente_vip',
        winMsg: `¡100% recomendados! Mi ${prodShort} llegó impecable y súper rápido ⭐`,
        panelTitle: `EXPERIENCIA REAL · ${brandName.toUpperCase()}`,
        ctaLabel: 'PROBAR HOY MISMO',
        ctaUrl: domain,
        palette: brand?.palette || 'trimixPink',
        cards: [
          { icon: '⭐', title: 'Calidad verificada 5 estrellas', desc: truncateClean(benefits[0], 86), tag: '5 ★', time: 'TOP' },
          { icon: '🛡️', title: 'Compromiso y transparencia', desc: truncateClean(benefits[1] || features[0], 86), tag: 'SEGURO', time: '100%' },
          { icon: '💬', title: 'Acompañamiento real', desc: truncateClean(benefits[2] || `Soporte directo en ${domain}`, 86), tag: 'SOPORTE', time: '24/7' }
        ]
      };

    case 'beneficios_diferenciales':
      return {
        slug: `beneficios-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        angleId: 'beneficios_diferenciales',
        angleLabel: 'BENEFICIOS CLAVE',
        tag: `BENEFICIOS · ${prodShort.toUpperCase()}`,
        headline: `Lo mejor de ${prodShort}`,
        accent: `con ${shortProductName(brandName, 20)}`,
        detailDescription: withCustom(`${summary} Descubre por qué nuestra solución de ${prodName} marca la diferencia frente a las alternativas tradicionales.`),
        subQuoteHtml: `Descubre las ventajas reales de <span class="hl">${prodName}</span> junto a <span class="hl">${brandName}</span>.`,
        painUser: '@cliente_cansado',
        painMsg: `Siempre demoran días en entregar ${prodShort} y nadie da seguimiento.`,
        painPill: 'Demoras y procesos anticuados',
        winUser: '@cliente_pro',
        winMsg: `¡Con ${brandName} obtuve ${prodShort} rápido, profesional y sin estrés! ⚡`,
        panelTitle: `VENTAJAS · ${prodShort.toUpperCase()}`,
        ctaLabel: 'CONOCER BENEFICIOS',
        ctaUrl: domain,
        palette: brand?.palette || 'nycRoyal',
        cards: [
          { icon: '🚀', title: 'Ventaja #1 · Velocidad', desc: truncateClean(benefits[0], 86), tag: 'RÁPIDO', time: 'EXPRESS' },
          { icon: '💎', title: 'Ventaja #2 · Nivel Pro', desc: truncateClean(benefits[1] || features[0], 86), tag: 'PRO', time: 'TOP' },
          { icon: '🎯', title: 'Ventaja #3 · Cero fricción', desc: truncateClean(benefits[2] || steps[0], 86), tag: 'SIMPLE', time: 'ONLINE' }
        ]
      };

    case 'detallar_pedido':
    default:
      return {
        slug: `detalle-${product?.id || slotIndex}`,
        productId: product?.id || '',
        productName: prodName,
        angleId: 'detallar_pedido',
        angleLabel: 'DETALLE DEL PRODUCTO',
        tag: `PRODUCTO DEL DÍA · ${brandName.toUpperCase().slice(0, 18)}`,
        headline: prodShort,
        accent: price ? `completo · ${price}` : 'todo lo que incluye',
        detailDescription: withCustom(summary),
        subQuoteHtml: `Conoce en detalle <span class="hl">${prodName}</span>: ${truncateClean(summary, 95)}`,
        painUser: '@cliente_buscando',
        painMsg: `Necesito ${prodShort} bien detallado y no encuentro quien lo haga profesional.`,
        painPill: 'Entregas incompletas y poco claras',
        winUser: '@cliente_feliz',
        winMsg: `¡${prodShort} de ${brandName} superó mis expectativas, completísimo! 💖`,
        panelTitle: `QUÉ INCLUYE · ${prodShort.toUpperCase()}`,
        ctaLabel: 'PEDIR ESTE SERVICIO',
        ctaUrl: domain,
        palette: brand?.palette || 'nycCoral',
        cards: [
          { icon: '📦', title: 'Qué incluye tu pedido', desc: truncateClean(features[0], 86), tag: 'INCLUYE', time: '100%' },
          { icon: '✨', title: 'Detalle y calidad', desc: truncateClean(features[1] || benefits[0], 86), tag: 'DETALLE', time: 'PRO' },
          { icon: '📲', title: 'Entrega y soporte', desc: truncateClean(features[2] || steps[2], 86), tag: 'LISTO', time: price ? price.slice(0, 10) : 'ONLINE' }
        ]
      };
  }
}

/**
 * Construye los 3 temas de Historias + 1 tema Feed completo para el tema elegido por el cliente
 * o el producto del día, respetando exactamente los ángulos seleccionados por el usuario.
 */
function buildDailyBatchForBrand(brand, dayOffset = 0, customTopicOverride = '', explicitProductIndex = null) {
  const angles = sanitizeContentAngles(brand?.contentAngles);
  const customInstruction = String(brand?.contentCustomPrompt || '').trim();
  const explicitTopic = String(customTopicOverride || brand?.customTopic || '').trim();

  if (explicitTopic) {
    const customProd = buildCustomTopicProduct(brand, explicitTopic);
    const storyAngles = [angles[0], angles[1 % angles.length], angles[2 % angles.length]];
    const storyTopics = storyAngles.map((angleId, i) =>
      buildTopicForAngle({ brand, product: customProd, angleId, customInstruction, slotIndex: i })
    );
    const primaryAngle = angles.includes('detallar_pedido') ? 'detallar_pedido' : angles[0];
    const feedBase = buildTopicForAngle({ brand, product: customProd, angleId: primaryAngle, customInstruction, slotIndex: 99 });
    return {
      product: customProd,
      productIndex: 0,
      totalProducts: Math.max(1, Array.isArray(brand?.products) ? brand.products.length : 1),
      nextProduct: Array.isArray(brand?.products) && brand.products[0] ? brand.products[0] : customProd,
      isCustomTopic: true,
      angles,
      storyTopics,
      feedTopic: feedBase
    };
  }

  const picked = pickProductForDay(brand, dayOffset, explicitProductIndex);

  if (!picked) {
    return null;
  }

  const storyAngles = [];
  for (let i = 0; i < 3; i++) {
    storyAngles.push(angles[i % angles.length]);
  }
  const storyTopics = storyAngles.map((angleId, i) =>
    buildTopicForAngle({ brand, product: picked.product, angleId, customInstruction, slotIndex: i })
  );

  const primaryAngle = angles.includes('detallar_pedido') ? 'detallar_pedido' : angles[0];
  const feedBase = buildTopicForAngle({ brand, product: picked.product, angleId: primaryAngle, customInstruction, slotIndex: 99 });
  if (angles.includes('como_solicitar') && primaryAngle !== 'como_solicitar') {
    const howStep = Array.isArray(picked.product.howToOrder) && picked.product.howToOrder[0]
      ? picked.product.howToOrder[0]
      : `Pídelo directo en ${feedBase.ctaUrl}`;
    feedBase.cards[2] = {
      icon: '📲',
      title: 'Cómo solicitarlo hoy',
      desc: truncateClean(howStep, 86),
      tag: 'PEDIR',
      time: 'RÁPIDO'
    };
  }

  return {
    product: picked.product,
    productIndex: picked.productIndex,
    totalProducts: picked.totalProducts,
    nextProduct: picked.nextProduct,
    angles,
    storyTopics,
    feedTopic: feedBase
  };
}

module.exports = {
  CONTENT_ANGLE_OPTIONS,
  DEFAULT_CONTENT_ANGLES,
  sanitizeContentAngles,
  getLocalDateKey,
  diffCalendarDays,
  pickProductForDay,
  buildProductCalendar,
  buildCustomTopicProduct,
  buildTopicForAngle,
  buildDailyBatchForBrand
};
