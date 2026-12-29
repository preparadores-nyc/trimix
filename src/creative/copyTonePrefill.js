'use strict';

/**
 * Motor de Llenado Sugerido Inteligente por Tono de Comunicación (100% Gratis).
 * Permite prellenar automáticamente todos los textos de Historias (1..20), Post Cuadrado,
 * Video Reel y Descripción de publicación según el tono elegido por el cliente:
 * Moderno, Atrevido, Corporativo, Clásico, Cercano, Urgente o Elegante.
 */

const { cleanBrandDomain, cleanBrandWhatsapp } = require('../analyzer/contentStrategy');

const COPY_TONE_OPTIONS = [
  {
    id: 'moderno',
    label: 'Moderno y Fresco',
    badge: 'Tendencia',
    desc: 'Directo, dinámico y actual. Ideal para marcas digitales y redes sociales de alto alcance.'
  },
  {
    id: 'atrevido',
    label: 'Atrevido y Disruptivo',
    badge: 'Alto impacto',
    desc: 'Frases con gancho fuerte, personalidad audaz y ruptura de objeciones desde el primer segundo.'
  },
  {
    id: 'corporativo',
    label: 'Corporativo y Ejecutivo',
    badge: 'Profesional',
    desc: 'Formal, claro, estructurado y orientado a respaldo, cumplimiento y resultados medibles.'
  },
  {
    id: 'clasico',
    label: 'Clásico y Confiable',
    badge: 'Tradicional',
    desc: 'Lenguaje respetuoso, sobrio y cercano que transmite seriedad, trayectoria y garantía.'
  },
  {
    id: 'cercano',
    label: 'Cercano y Humano',
    badge: 'Empático',
    desc: 'Conversacional, cálido y amigable, como hablarle directamente a un cliente de confianza.'
  },
  {
    id: 'urgente',
    label: 'Directo / Oferta Urgente',
    badge: 'Conversión',
    desc: 'Enfocado en oportunidad inmediata, precio destacado y llamado claro a solicitar hoy mismo.'
  },
  {
    id: 'elegante',
    label: 'Elegante / Premium',
    badge: 'Editorial',
    desc: 'Estilo refinado, minimalista y aspiracional para destacar exclusividad y máximo nivel.'
  }
];

const VALID_TONE_IDS = new Set(COPY_TONE_OPTIONS.map((t) => t.id));

function normalizeToneId(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return VALID_TONE_IDS.has(s) ? s : 'moderno';
}

function buildToneVoice(toneId, { brandName, productName, price, detail, domain, whatsapp, slotIndex = 0 }) {
  const prod = String(productName || brandName || 'Nuestro servicio').trim();
  const brand = String(brandName || 'Nuestra marca').trim();
  const pr = String(price || '').trim();
  const contact = domain || whatsapp || brand;
  const cleanDetail = String(detail || '').trim();

  switch (toneId) {
    case 'atrevido': {
      const tags = [`SIN VUELTAS · ${brand.toUpperCase()}`, `LA VERDAD · ${brand.toUpperCase()}`, `HAZLO HOY · ${brand.toUpperCase()}`];
      const accents = [
        pr ? `${pr} · Sin letra chica` : 'Deja de perder tiempo',
        'Lo demás es cuento viejo',
        pr ? `Tuyo hoy por ${pr}` : 'Pídelo antes que otros'
      ];
      const ctas = ['LO QUIERO YA', 'PEDIR SIN ESPERAS', 'ACTÍVALO HOY'];
      return {
        tag: tags[slotIndex % tags.length],
        headline: prod,
        accent: accents[slotIndex % accents.length],
        detailDescription: cleanDetail
          ? `${cleanDetail} Cero trámites eternos, directo al resultado con ${brand}.`
          : `¿Cansado de esperar respuestas lentas? ${prod} en ${brand} te entrega resultados rápidos y sin excusas.`,
        ctaLabel: ctas[slotIndex % ctas.length],
        cardTitles: ['Directo al grano', 'Cero excusas ni demoras', 'Pídelo en segundos'],
        cardDescs: [
          cleanDetail || `${prod} diseñado para resolver hoy mismo sin enredos.`,
          pr ? `Precio real y transparente desde el minuto uno: ${pr}.` : `Respaldo real y respuesta rápida de ${brand}.`,
          `Escríbenos o entra a ${contact} y compruébalo hoy.`
        ],
        captionIntro: `🔥 Basta de vueltas: conoce ${prod}${pr ? ` por ${pr}` : ''} en ${brand}.`,
        captionOutro: `⚡ No lo dejes para mañana. Solicítalo ahora mismo en ${contact}.`,
        reelNote: `Sin excusas · Directo con ${brand}`
      };
    }

    case 'corporativo': {
      const tags = [`SOLUCIÓN EMPRESARIAL · ${brand.toUpperCase()}`, `ESTÁNDAR PRO · ${brand.toUpperCase()}`, `GESTIÓN OFICIAL · ${brand.toUpperCase()}`];
      const accents = [
        pr ? `Tarifa oficial ${pr}` : 'Precisión y respaldo',
        'Calidad verificada paso a paso',
        pr ? `Disponible hoy · ${pr}` : 'Atención ejecutiva directa'
      ];
      const ctas = ['SOLICITAR SERVICIO', 'COTIZAR AHORA', 'CONTACTAR EQUIPO'];
      return {
        tag: tags[slotIndex % tags.length],
        headline: prod,
        accent: accents[slotIndex % accents.length],
        detailDescription: cleanDetail
          ? `${cleanDetail} Respaldado por los estándares de calidad y cumplimiento de ${brand}.`
          : `${prod} desarrollado por ${brand} bajo un proceso claro, documentado y con atención profesional garantizada.`,
        ctaLabel: ctas[slotIndex % ctas.length],
        cardTitles: ['Alcance y entregables', 'Proceso estructurado', 'Soporte y respaldo'],
        cardDescs: [
          cleanDetail || `Especificaciones completas y claras para ${prod}.`,
          pr ? `Valor transparente y formal: ${pr}.` : `Flujo de solicitud ágil, trazable y 100% digital.`,
          `Atención ejecutiva disponible a través de ${contact}.`
        ],
        captionIntro: `💼 ${prod}${pr ? ` — Tarifa vigente: ${pr}` : ''} | ${brand}`,
        captionOutro: `📌 Solicite más información o inicie su requerimiento en ${contact}.`,
        reelNote: `Respaldo corporativo · ${brand}`
      };
    }

    case 'clasico': {
      const tags = [`CALIDAD DE SIEMPRE · ${brand.toUpperCase()}`, `CONFIANZA REAL · ${brand.toUpperCase()}`, `A TU SERVICIO · ${brand.toUpperCase()}`];
      const accents = [
        pr ? `Valor transparente: ${pr}` : 'Compromiso y seriedad',
        'Bien hecho desde el primer momento',
        pr ? `Disponible por ${pr}` : 'Atención dedicada hoy'
      ];
      const ctas = ['SOLICITAR HOY', 'CONSULTAR AHORA', 'CONOCER MÁS'];
      return {
        tag: tags[slotIndex % tags.length],
        headline: prod,
        accent: accents[slotIndex % accents.length],
        detailDescription: cleanDetail
          ? `${cleanDetail} Con la seriedad, puntualidad y trato cercano que distinguen a ${brand}.`
          : `En ${brand} cuidamos cada detalle de ${prod} para brindarte un servicio confiable, claro y oportuno.`,
        ctaLabel: ctas[slotIndex % ctas.length],
        cardTitles: ['Servicio garantizado', 'Claridad en cada paso', 'Atención personalizada'],
        cardDescs: [
          cleanDetail || `${prod} con respaldo total y cumplimiento puntual.`,
          pr ? `Precio justo y claro desde el inicio: ${pr}.` : `Acompañamiento atento de principio a fin.`,
          `Contáctanos con total confianza en ${contact}.`
        ],
        captionIntro: `✨ ${prod}${pr ? ` (${pr})` : ''} — La confianza y calidad de ${brand}.`,
        captionOutro: `🤝 Estamos para ayudarte. Visítanos o escríbenos en ${contact}.`,
        reelNote: `Calidad y respaldo · ${brand}`
      };
    }

    case 'cercano': {
      const tags = [`PENSADO PARA TI · ${brand.toUpperCase()}`, `ASÍ DE FÁCIL · ${brand.toUpperCase()}`, `TE AYUDAMOS HOY · ${brand.toUpperCase()}`];
      const accents = [
        pr ? `Solo ${pr} y listo` : 'Simple, rápido y sin estrés',
        'Te acompañamos paso a paso',
        pr ? `Disponible hoy por ${pr}` : 'Escríbenos y lo resolvemos'
      ];
      const ctas = ['ESCRÍBENOS HOY', 'QUIERO PEDIRLO', 'HABLEMOS AHORA'];
      return {
        tag: tags[slotIndex % tags.length],
        headline: prod,
        accent: accents[slotIndex % accents.length],
        detailDescription: cleanDetail
          ? `${cleanDetail} En ${brand} te lo hacemos súper fácil y te respondemos rápido para que no pierdas tiempo.`
          : `¿Necesitas ${prod}? En ${brand} te ayudamos de forma cercana, rápida y sin complicaciones.`,
        ctaLabel: ctas[slotIndex % ctas.length],
        cardTitles: ['Súper simple de pedir', 'Atención amable y rápida', 'Siempre disponibles'],
        cardDescs: [
          cleanDetail || `Te explicamos todo clarito para que tengas tu ${prod} sin estrés.`,
          pr ? `Todo transparente por ${pr}, sin sorpresas.` : `Respondemos tus dudas rápido y con buena onda.`,
          `Mándanos un mensaje o entra a ${contact} cuando quieras.`
        ],
        captionIntro: `💛 ¿Necesitas ${prod}? En ${brand} te lo hacemos súper fácil${pr ? ` por ${pr}` : ''}.`,
        captionOutro: `💬 ¿Tienes alguna duda? Escríbenos directo en ${contact}, te ayudamos al tiro.`,
        reelNote: `Atención cercana · ${brand}`
      };
    }

    case 'urgente': {
      const tags = [`DISPONIBLE HOY · ${brand.toUpperCase()}`, `OPORTUNIDAD ACTIVA · ${brand.toUpperCase()}`, `SOLICITA HOY · ${brand.toUpperCase()}`];
      const accents = [
        pr ? `HOY ${pr} · Entrega ágil` : 'Disponible ahora mismo',
        'Pídelo hoy y resuélvelo rápido',
        pr ? `Aprovecha hoy ${pr}` : 'Atención inmediata hoy'
      ];
      const ctas = ['APROVECHAR HOY', 'PEDIR AHORA MISMO', 'SOLICITAR YA'];
      return {
        tag: tags[slotIndex % tags.length],
        headline: prod,
        accent: accents[slotIndex % accents.length],
        detailDescription: cleanDetail
          ? `${cleanDetail} Atención inmediata hoy mismo a través de ${brand}.`
          : `Resuelve hoy mismo tu ${prod}${pr ? ` por ${pr}` : ''} con atención inmediata y entrega rápida en ${brand}.`,
        ctaLabel: ctas[slotIndex % ctas.length],
        cardTitles: [pr ? `Valor activo: ${pr}` : 'Disponible ahora', 'Entrega prioritaria', 'Pedido en 1 minuto'],
        cardDescs: [
          cleanDetail || `${prod} listo para solicitud inmediata hoy.`,
          `Proceso ágil sin filas ni esperas innecesarias.`,
          `Ingresa ahora a ${contact} y asegura tu atención hoy.`
        ],
        captionIntro: `🚨 ¡Disponible hoy! ${prod}${pr ? ` por ${pr}` : ''} con atención inmediata en ${brand}.`,
        captionOutro: `⏱️ Solicítalo ahora mismo en ${contact} y recíbelo sin esperas.`,
        reelNote: `Atención inmediata hoy · ${brand}`
      };
    }

    case 'elegante': {
      const tags = [`EDICIÓN SELECTA · ${brand.toUpperCase()}`, `EXCELENCIA · ${brand.toUpperCase()}`, `EXPERIENCIA PREMIUM · ${brand.toUpperCase()}`];
      const accents = [
        pr ? `${pr} · Nivel superior` : 'Diseño y detalle superior',
        'Hecho para destacar',
        pr ? `Inversión ${pr}` : 'Exclusivo para ti'
      ];
      const ctas = ['DESCUBRIR AHORA', 'RESERVAR HOY', 'VER DETALLES'];
      return {
        tag: tags[slotIndex % tags.length],
        headline: prod,
        accent: accents[slotIndex % accents.length],
        detailDescription: cleanDetail
          ? `${cleanDetail} Cuidado en cada detalle por el equipo de ${brand}.`
          : `Eleva tus expectativas con ${prod}: una experiencia impecable, precisa y distinguida de ${brand}.`,
        ctaLabel: ctas[slotIndex % ctas.length],
        cardTitles: ['Acabado impecable', 'Experiencia exclusiva', 'Atención dedicada'],
        cardDescs: [
          cleanDetail || `${prod} con estándares superiores de calidad.`,
          pr ? `Valor transparente de categoría: ${pr}.` : `Cada detalle pensado para superar tus expectativas.`,
          `Conoce más y reserva directamente en ${contact}.`
        ],
        captionIntro: `✦ ${prod}${pr ? ` · ${pr}` : ''} — La excelencia de ${brand}.`,
        captionOutro: `✧ Descubre la experiencia completa en ${contact}.`,
        reelNote: `Excelencia y detalle · ${brand}`
      };
    }

    case 'moderno':
    default: {
      const tags = [`DESTACADO HOY · ${brand.toUpperCase()}`, `100% DIGITAL · ${brand.toUpperCase()}`, `PÍDELO ONLINE · ${brand.toUpperCase()}`];
      const accents = [
        pr ? `${pr} · Ágil y 100% online` : 'Rápido, claro y digital',
        'Todo resuelto en minutos',
        pr ? `Hoy desde ${pr}` : 'Disponible online hoy'
      ];
      const ctas = ['SOLICITAR AHORA', 'EMPEZAR HOY', 'PEDIR ONLINE'];
      return {
        tag: tags[slotIndex % tags.length],
        headline: prod,
        accent: accents[slotIndex % accents.length],
        detailDescription: cleanDetail
          ? `${cleanDetail} Solicítalo fácil y rápido en ${brand}.`
          : `Descubre ${prod} en ${brand}: experiencia moderna, ágil y 100% transparente.`,
        ctaLabel: ctas[slotIndex % ctas.length],
        cardTitles: ['Qué incluye', 'Rápido y transparente', 'Solicitud 100% online'],
        cardDescs: [
          cleanDetail || `${prod} con todo lo que necesitas listo hoy.`,
          pr ? `Valor claro desde el inicio: ${pr}.` : `Proceso ágil sin trámites innecesarios.`,
          `Disponible directo en ${contact}.`
        ],
        captionIntro: `✨ ${prod}${pr ? ` — ${pr}` : ''} | ${brand} 🚀`,
        captionOutro: `📲 Solicítalo directamente en ${contact}.`,
        reelNote: `Simple, rápido y online · ${brand}`
      };
    }
  }
}

function applyToneToDraft({ draft, brand, tone = 'moderno' }) {
  const toneId = normalizeToneId(tone);
  const brandName = String(brand?.name || 'Tu Marca').trim();
  const domain = cleanBrandDomain(brand?.website || brand?.deepProfile?.discoveredWebsite || '');
  const whatsapp = cleanBrandWhatsapp(brand?.whatsapp || '');

  const rewriteSlot = (slot, idx) => {
    const productName = slot?.productName || slot?.headline || draft?.featuredProduct?.name || brandName;
    const productPrice = slot?.productPrice || draft?.featuredProduct?.price || '';
    const v = buildToneVoice(toneId, {
      brandName,
      productName,
      price: productPrice,
      detail: slot?.detailDescription || '',
      domain,
      whatsapp,
      slotIndex: idx
    });
    const baseCards = Array.isArray(slot?.cards) && slot.cards.length ? slot.cards : [{}, {}, {}];
    return {
      ...slot,
      tag: v.tag,
      headline: v.headline,
      accent: v.accent,
      detailDescription: v.detailDescription,
      ctaLabel: v.ctaLabel,
      cards: baseCards.slice(0, 3).map((c, ci) => ({
        title: v.cardTitles[ci] || c.title || `Punto ${ci + 1}`,
        desc: c.desc && c.desc.length > 18 && ci === 0 ? c.desc : (v.cardDescs[ci] || c.desc || v.detailDescription)
      }))
    };
  };

  const stories = Array.isArray(draft?.stories)
    ? draft.stories.map((st, idx) => rewriteSlot(st, idx))
    : [];

  const feed = draft?.feed ? rewriteSlot(draft.feed, 0) : null;

  const primaryVoice = buildToneVoice(toneId, {
    brandName,
    productName: draft?.featuredProduct?.name || feed?.headline || brandName,
    price: draft?.featuredProduct?.price || '',
    detail: feed?.detailDescription || '',
    domain,
    whatsapp,
    slotIndex: 0
  });

  const reel = draft?.reel
    ? {
        ...draft.reel,
        scenes: (Array.isArray(draft.reel.scenes) ? draft.reel.scenes : []).map((sc, idx) => {
          const sv = buildToneVoice(toneId, {
            brandName,
            productName: draft?.featuredProduct?.name || sc.headline || brandName,
            price: draft?.featuredProduct?.price || '',
            detail: sc.body || '',
            domain,
            whatsapp,
            slotIndex: idx
          });
          return {
            ...sc,
            kicker: sv.tag.split('·')[0].trim(),
            headline: idx === 0 ? sv.headline : (idx === 1 ? sv.accent : `Con ${brandName}`),
            body: idx === 0 ? sv.detailDescription : (sv.cardDescs[idx] || sc.body || sv.detailDescription),
            captionText: idx === 0 ? `${sv.headline} ${sv.accent}`.trim() : (sv.cardTitles[idx] || sc.captionText || sv.accent)
          };
        }),
        ctaLabel: primaryVoice.ctaLabel,
        note: primaryVoice.reelNote
      }
    : null;

  const prodSlugTag = `#${String(draft?.featuredProduct?.name || 'Servicio').replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ]/g, '').slice(0, 22)}`;
  const brandTag = `#${String(brandName).replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ]/g, '').slice(0, 20)}`;
  const hashtags = Array.isArray(brand?.deepProfile?.hashtags) && brand.deepProfile.hashtags.length
    ? [...new Set([prodSlugTag, ...brand.deepProfile.hashtags.slice(0, 5)])].join(' ')
    : `${prodSlugTag} ${brandTag} #ServiciosOnline`;

  const feedCards = feed?.cards || [];
  const caption = [
    primaryVoice.captionIntro,
    '',
    primaryVoice.detailDescription,
    '',
    ...feedCards.map((c, i) => `${['✅', '⚡', '🎯'][i % 3]} ${c.title}: ${c.desc}`),
    '',
    primaryVoice.captionOutro,
    domain ? `🌐 https://${domain}` : '',
    whatsapp ? `💬 WhatsApp: ${whatsapp}` : '',
    '',
    hashtags
  ].filter((line, i, arr) => !(line === '' && arr[i - 1] === '')).join('\n').trim();

  return {
    ...draft,
    tone: toneId,
    stories,
    feed,
    reel,
    caption
  };
}

module.exports = {
  COPY_TONE_OPTIONS,
  normalizeToneId,
  applyToneToDraft
};
