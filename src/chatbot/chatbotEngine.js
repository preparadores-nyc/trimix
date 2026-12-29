'use strict';

const crypto = require('node:crypto');

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v22.0';

const CHATBOT_TONES = [
  { id: 'amigable', label: 'Cercano y amigable', hint: 'Cálido, cordial, claro y servicial.' },
  { id: 'profesional', label: 'Profesional y directo', hint: 'Corporativo, sobrio, preciso y respetuoso.' },
  { id: 'ventas', label: 'Vendedor consultivo', hint: 'Orientado a resolver dudas y guiar a cotizar o comprar.' },
  { id: 'soporte', label: 'Soporte técnico / ayuda', hint: 'Paso a paso, paciente y resolutivo.' }
];

const processedEventIds = new Map();
const EVENT_DEDUPE_TTL_MS = 10 * 60 * 1000;

function markEventIfNew(eventKey) {
  const key = String(eventKey || '').trim();
  if (!key) return true;
  const now = Date.now();
  if (processedEventIds.size > 800) {
    for (const [k, ts] of processedEventIds.entries()) {
      if (now - ts > EVENT_DEDUPE_TTL_MS) processedEventIds.delete(k);
    }
  }
  const prev = processedEventIds.get(key);
  if (prev && now - prev < EVENT_DEDUPE_TTL_MS) return false;
  processedEventIds.set(key, now);
  return true;
}

function getChatbotVerifyToken() {
  return String(
    process.env.META_CHATBOT_VERIFY_TOKEN ||
    process.env.META_WEBHOOK_VERIFY_TOKEN ||
    'trimix_chatbot_meta_verify_2026'
  ).trim();
}

function getChatbotMetaAppConfig(publicBaseUrl = '') {
  const base = String(publicBaseUrl || process.env.PUBLIC_BASE_URL || 'https://trimix-production.up.railway.app').replace(/\/+$/, '');
  const appId = String(process.env.META_CHATBOT_APP_ID || process.env.META_APP_ID || '').trim();
  const appSecret = String(process.env.META_CHATBOT_APP_SECRET || process.env.META_APP_SECRET || '').trim();
  const configId = String(process.env.META_CHATBOT_CONFIG_ID || process.env.META_LOGIN_CONFIG_ID || '').trim();
  const whatsappToken = String(process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || '').trim();
  return {
    appId,
    appSecret,
    configId,
    whatsappToken,
    configured: Boolean(appId && appSecret),
    dedicatedApp: Boolean(process.env.META_CHATBOT_APP_ID && process.env.META_CHATBOT_APP_SECRET),
    webhookUrl: `${base}/api/chatbot/webhook`,
    verifyToken: getChatbotVerifyToken(),
    beta: true
  };
}

function sanitizeChatbotDoc(d = {}) {
  if (!d || typeof d !== 'object') return null;
  const id = String(d.id || `cbdoc_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`).trim();
  return {
    id,
    fileName: String(d.fileName || 'conocimiento.pdf').trim(),
    storedFileName: String(d.storedFileName || '').trim(),
    numPages: Math.max(1, Number(d.numPages || 1)),
    productsCount: Math.max(0, Number(d.productsCount || 0)),
    businessSummary: String(d.businessSummary || '').slice(0, 1200),
    rawText: String(d.rawText || d.rawTextExcerpt || '').slice(0, 45000),
    products: Array.isArray(d.products) ? d.products.slice(0, 80) : [],
    uploadedAt: d.uploadedAt || new Date().toISOString()
  };
}

function sanitizeChatbotConfig(raw = {}) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const ch = (src.channels && typeof src.channels === 'object') ? src.channels : {};
  const cm = (src.comments && typeof src.comments === 'object') ? src.comments : {};
  const wa = (src.whatsappConfig && typeof src.whatsappConfig === 'object') ? src.whatsappConfig : {};
  const ms = (src.metaSubscription && typeof src.metaSubscription === 'object') ? src.metaSubscription : {};
  const st = (src.stats && typeof src.stats === 'object') ? src.stats : {};

  const toneId = CHATBOT_TONES.some((t) => t.id === src.tone) ? src.tone : 'amigable';

  const channels = {
    facebook: ch.facebook !== undefined ? Boolean(ch.facebook) : true,
    instagram: ch.instagram !== undefined ? Boolean(ch.instagram) : true,
    whatsapp: ch.whatsapp !== undefined ? Boolean(ch.whatsapp) : false
  };

  const comments = {
    enabled: Boolean(cm.enabled),
    facebook: cm.facebook !== undefined ? Boolean(cm.facebook) : true,
    instagram: cm.instagram !== undefined ? Boolean(cm.instagram) : true,
    replyInPrivateDm: Boolean(cm.replyInPrivateDm)
  };

  const knowledgeDocs = Array.isArray(src.knowledgeDocs)
    ? src.knowledgeDocs.map(sanitizeChatbotDoc).filter(Boolean).slice(0, 12)
    : [];

  const recentLogs = Array.isArray(src.recentLogs)
    ? src.recentLogs.slice(0, 25).map((l) => ({
        id: String(l?.id || ''),
        at: String(l?.at || ''),
        channel: String(l?.channel || 'facebook'),
        mode: String(l?.mode || 'dm'),
        sender: String(l?.sender || 'Cliente').slice(0, 60),
        userMessage: String(l?.userMessage || '').slice(0, 320),
        botReply: String(l?.botReply || '').slice(0, 600),
        engine: String(l?.engine || 'trimix_rag_free'),
        delivered: Boolean(l?.delivered),
        note: String(l?.note || '').slice(0, 160)
      }))
    : [];

  return {
    enabled: Boolean(src.enabled),
    channels,
    comments,
    tone: toneId,
    welcomeMessage: String(src.welcomeMessage || '').trim().slice(0, 400),
    customInstructions: String(src.customInstructions || '').trim().slice(0, 1200),
    useBrandCatalog: src.useBrandCatalog !== false,
    whatsappConfig: {
      phoneNumberId: String(wa.phoneNumberId || '').trim().slice(0, 64),
      displayPhone: String(wa.displayPhone || '').trim().slice(0, 40),
      businessAccountId: String(wa.businessAccountId || '').trim().slice(0, 64)
    },
    metaSubscription: {
      subscribed: Boolean(ms.subscribed),
      subscribedFields: Array.isArray(ms.subscribedFields) ? ms.subscribedFields.map(String) : [],
      lastCheckedAt: ms.lastCheckedAt || null,
      lastError: String(ms.lastError || '').slice(0, 240)
    },
    knowledgeDocs,
    stats: {
      totalReplies: Math.max(0, Number(st.totalReplies || 0)),
      dmReplies: Math.max(0, Number(st.dmReplies || 0)),
      commentReplies: Math.max(0, Number(st.commentReplies || 0)),
      lastReplyAt: st.lastReplyAt || null
    },
    recentLogs
  };
}

function sanitizeChatbotForClient(raw = {}) {
  const clean = sanitizeChatbotConfig(raw);
  return {
    ...clean,
    knowledgeDocs: clean.knowledgeDocs.map((d) => ({
      id: d.id,
      fileName: d.fileName,
      numPages: d.numPages,
      productsCount: d.productsCount,
      businessSummary: d.businessSummary,
      textLength: (d.rawText || '').length,
      uploadedAt: d.uploadedAt
    }))
  };
}

function tokenize(text) {
  const stop = new Set([
    'de', 'la', 'el', 'en', 'y', 'a', 'los', 'las', 'del', 'un', 'una', 'unos', 'unas',
    'por', 'para', 'con', 'sin', 'sobre', 'que', 'qué', 'como', 'cómo', 'cual', 'cuál',
    'cuales', 'cuáles', 'me', 'mi', 'tu', 'su', 'es', 'son', 'al', 'lo', 'se', 'si', 'sí',
    'no', 'hay', 'tienen', 'tiene', 'hola', 'buenas', 'buenos', 'dias', 'días', 'tardes',
    'noches', 'favor', 'gracias', 'quiero', 'necesito', 'pueden', 'puedo', 'mas', 'más'
  ]);
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s$]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stop.has(w));
}

function splitIntoChunks(text, maxLen = 420) {
  const raw = String(text || '').replace(/\r/g, '').trim();
  if (!raw) return [];
  const paragraphs = raw.split(/\n{2,}/).map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p.length >= 18);
  const chunks = [];
  for (const p of paragraphs) {
    if (p.length <= maxLen) {
      chunks.push(p);
    } else {
      const sentences = p.split(/(?<=[.!?])\s+/);
      let buf = '';
      for (const s of sentences) {
        if ((buf + ' ' + s).trim().length > maxLen && buf) {
          chunks.push(buf.trim());
          buf = s;
        } else {
          buf = (buf + ' ' + s).trim();
        }
      }
      if (buf.trim()) chunks.push(buf.trim());
    }
  }
  return chunks;
}

function collectBrandKnowledge(brand = {}) {
  const cb = sanitizeChatbotConfig(brand.chatbot);
  const products = [];
  const seenProd = new Set();
  const addProd = (p, sourceLabel) => {
    if (!p || !p.name) return;
    const key = String(p.name).toLowerCase().trim();
    if (!key || seenProd.has(key)) return;
    seenProd.add(key);
    products.push({
      name: String(p.name || '').trim(),
      price: String(p.price || '').trim(),
      summary: String(p.summary || p.description || '').trim(),
      description: String(p.description || p.summary || '').trim(),
      howToOrder: Array.isArray(p.howToOrder) ? p.howToOrder : [],
      features: Array.isArray(p.features) ? p.features : [],
      source: sourceLabel
    });
  };

  const chunks = [];
  for (const doc of cb.knowledgeDocs) {
    if (doc.businessSummary) {
      chunks.push({ text: doc.businessSummary, source: doc.fileName });
    }
    for (const c of splitIntoChunks(doc.rawText || '', 420)) {
      chunks.push({ text: c, source: doc.fileName });
    }
    for (const p of (doc.products || [])) addProd(p, doc.fileName);
  }

  if (cb.useBrandCatalog) {
    for (const p of (Array.isArray(brand.products) ? brand.products : [])) {
      addProd(p, 'Catálogo de la página');
    }
    for (const doc of (Array.isArray(brand.businessDocs) ? brand.businessDocs : [])) {
      if (doc.businessSummary) {
        chunks.push({ text: doc.businessSummary, source: doc.fileName || 'PDF Negocio' });
      }
      for (const c of splitIntoChunks(doc.rawTextExcerpt || '', 420)) {
        chunks.push({ text: c, source: doc.fileName || 'PDF Negocio' });
      }
    }
  }

  return { products, chunks, chatbot: cb };
}

function retrieveRelevantKnowledge(query, brand = {}) {
  const { products, chunks, chatbot } = collectBrandKnowledge(brand);
  const qTokens = tokenize(query);
  const qLower = String(query || '').toLowerCase();

  const scoredProducts = products.map((p) => {
    const hay = `${p.name} ${p.price} ${p.summary} ${p.description} ${(p.features || []).join(' ')} ${(p.howToOrder || []).join(' ')}`;
    const hTokens = new Set(tokenize(hay));
    let score = 0;
    for (const t of qTokens) {
      if (hTokens.has(t)) score += 3;
      else if (hay.toLowerCase().includes(t)) score += 1.5;
    }
    if (p.name && qLower.includes(p.name.toLowerCase())) score += 8;
    return { item: p, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 4);

  const scoredChunks = chunks.map((c) => {
    const cTokens = new Set(tokenize(c.text));
    let score = 0;
    for (const t of qTokens) {
      if (cTokens.has(t)) score += 2.5;
      else if (c.text.toLowerCase().includes(t)) score += 1;
    }
    return { item: c, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 4);

  return {
    matchedProducts: scoredProducts.map((x) => x.item),
    matchedChunks: scoredChunks.map((x) => x.item),
    allProducts: products,
    totalDocs: chatbot.knowledgeDocs.length + (chatbot.useBrandCatalog ? (Array.isArray(brand.businessDocs) ? brand.businessDocs.length : 0) : 0),
    chatbot
  };
}

function buildLocalFreeRagReply({ message, brand, channel = 'facebook', mode = 'dm', retrieval }) {
  const brandName = String(brand?.credentials?.facebook?.oauthPageName || brand?.name || 'nuestro equipo').trim();
  const cb = retrieval.chatbot;
  const q = String(message || '').trim();
  const qLow = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const isGreeting = /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|hi|alo|saludos)\b/.test(qLow) && q.length <= 42;
  const asksPrice = /\b(precio|valor|cuanto|cuesta|sale|tarifa|cotizar|cotizacion|promo|oferta)\b/.test(qLow);
  const asksHowTo = /\b(como|solicitar|pedir|comprar|contratar|agendar|pasos|requisitos|donde)\b/.test(qLow);
  const asksCatalog = /\b(catalogo|productos|servicios|que ofrecen|que venden|que hacen|lista|menu)\b/.test(qLow);
  const asksContact = /\b(whatsapp|telefono|numero|correo|web|pagina|link|ubicacion|contacto)\b/.test(qLow);

  const tonePrefix = cb.tone === 'profesional'
    ? `Estimado/a, gracias por contactar a ${brandName}.`
    : cb.tone === 'ventas'
      ? `¡Hola! Qué gusto saludarte desde ${brandName}.`
      : cb.tone === 'soporte'
        ? `Hola, con gusto te ayudo desde soporte de ${brandName}.`
        : `¡Hola! Gracias por escribirnos a ${brandName}.`;

  const contactBits = [];
  if (brand?.website) contactBits.push(`web: ${brand.website}`);
  if (brand?.whatsapp) contactBits.push(`WhatsApp: ${brand.whatsapp}`);
  const contactLine = contactBits.length ? ` También puedes escribirnos por ${contactBits.join(' o ')}.` : '';

  // Comentario público: siempre más breve y directo
  if (mode === 'comment') {
    if (retrieval.matchedProducts.length) {
      const p = retrieval.matchedProducts[0];
      const priceBit = p.price ? ` (${p.price})` : '';
      const shortDesc = (p.summary || p.description || '').slice(0, 120);
      return `¡Hola! Sobre ${p.name}${priceBit}: ${shortDesc || 'está disponible para solicitud inmediata.'}${cb.comments.replyInPrivateDm ? ' Te enviamos más detalles por mensaje directo.' : contactLine}`.trim();
    }
    if (asksPrice || asksCatalog) {
      const sample = retrieval.allProducts.slice(0, 2).map((p) => `${p.name}${p.price ? ` (${p.price})` : ''}`).join(', ');
      return sample
        ? `¡Hola! Gracias por comentar. Contamos con ${sample} y más opciones. Escríbenos por mensaje directo y te ayudamos enseguida.${contactLine}`
        : `¡Hola! Gracias por tu comentario en ${brandName}. Escríbenos por mensaje directo para darte toda la información al instante.${contactLine}`;
    }
    return `¡Hola! Gracias por escribir en ${brandName}. Escríbenos por mensaje directo para atender tu consulta de inmediato.${contactLine}`;
  }

  // Saludo inicial
  if (isGreeting && !retrieval.matchedProducts.length) {
    if (cb.welcomeMessage) return cb.welcomeMessage;
    const topNames = retrieval.allProducts.slice(0, 3).map((p) => `${p.name}${p.price ? ` (${p.price})` : ''}`);
    const offerPart = topNames.length ? ` Podemos ayudarte con ${topNames.join(', ')} y más.` : '';
    return `${tonePrefix}${offerPart} ¿Sobre qué producto o servicio te gustaría consultar hoy?`;
  }

  // Coincidencia directa con productos del PDF / catálogo
  if (retrieval.matchedProducts.length) {
    const primary = retrieval.matchedProducts[0];
    const parts = [];
    parts.push(`${tonePrefix}`);
    const priceTxt = primary.price ? ` — Valor: ${primary.price}` : '';
    parts.push(`Sobre **${primary.name}**${priceTxt}: ${primary.summary || primary.description || 'disponible con atención inmediata.'}`);

    if (asksHowTo && primary.howToOrder?.length) {
      parts.push(`Cómo solicitarlo: ${primary.howToOrder.slice(0, 3).join(' · ')}.`);
    } else if (primary.features?.length) {
      parts.push(`Incluye: ${primary.features.slice(0, 3).join(' · ')}.`);
    }

    if (retrieval.matchedProducts.length > 1 && (asksCatalog || asksPrice)) {
      const others = retrieval.matchedProducts.slice(1, 3).map((o) => `• ${o.name}${o.price ? ` (${o.price})` : ''}`).join('\n');
      parts.push(`Otras opciones relacionadas:\n${others}`);
    }
    parts.push(`¿Te gustaría que te ayudemos a solicitarlo ahora?${contactLine}`);
    return parts.join('\n\n').replace(/\*\*/g, '');
  }

  // Coincidencia por fragmentos del PDF
  if (retrieval.matchedChunks.length) {
    const excerpt = retrieval.matchedChunks[0].text.slice(0, 340);
    return `${tonePrefix}\n\nSegún nuestra información oficial: ${excerpt}\n\n¿Necesitas que profundice en algún detalle adicional?${contactLine}`;
  }

  // Pide catálogo o precios generales
  if ((asksCatalog || asksPrice) && retrieval.allProducts.length) {
    const list = retrieval.allProducts.slice(0, 5)
      .map((p) => `• ${p.name}${p.price ? ` — ${p.price}` : ''}`)
      .join('\n');
    return `${tonePrefix}\n\nEstos son nuestros principales productos y servicios:\n${list}\n\nDime cuál te interesa y te doy todos los detalles.${contactLine}`;
  }

  if (asksContact && contactBits.length) {
    return `${tonePrefix} Puedes contactarnos directamente por ${contactBits.join(' o ')}. ¿En qué te podemos ayudar hoy?`;
  }

  // Respuesta general cordial cuando no hay coincidencia exacta en el PDF
  const fallbackOffer = retrieval.allProducts.length
    ? ` Actualmente contamos con ${retrieval.allProducts.slice(0, 3).map((p) => p.name).join(', ')} entre otros servicios.`
    : '';
  return `${tonePrefix}${fallbackOffer} Cuéntame un poco más sobre lo que buscas para darte la respuesta exacta.${contactLine}`;
}

async function callFreeAiProvider({ systemPrompt, userPrompt, fetchImpl = fetch }) {
  // 1) Google Gemini Free Tier (prioridad #1 si GEMINI_API_KEY está configurada)
  const gemKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (gemKey) {
    for (const model of ['gemini-2.5-flash', 'gemini-2.0-flash']) {
      try {
        const res = await fetchImpl(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(gemKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
              generationConfig: { temperature: 0.35, maxOutputTokens: 320 }
            })
          }
        );
        if (res.ok) {
          const data = await res.json();
          const txt = data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || '').join('').trim();
          if (txt) return { text: txt, engine: `gemini_free:${model}` };
        }
      } catch {}
    }
  }

  // 2) Groq Free Tier (llama-3.1-8b-instant — gratis)
  const groqKey = String(process.env.GROQ_API_KEY || '').trim();
  if (groqKey) {
    try {
      const res = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          temperature: 0.35,
          max_tokens: 320,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      if (res.ok) {
        const data = await res.json();
        const txt = String(data?.choices?.[0]?.message?.content || '').trim();
        if (txt) return { text: txt, engine: 'groq_free:llama-3.1-8b' };
      }
    } catch {}
  }

  // 3) OpenRouter Free model (si está configurado)
  const orKey = String(process.env.OPENROUTER_API_KEY || '').trim();
  if (orKey) {
    try {
      const res = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${orKey}`
        },
        body: JSON.stringify({
          model: 'meta-llama/llama-3.2-3b-instruct:free',
          temperature: 0.35,
          max_tokens: 320,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      if (res.ok) {
        const data = await res.json();
        const txt = String(data?.choices?.[0]?.message?.content || '').trim();
        if (txt) return { text: txt, engine: 'openrouter_free' };
      }
    } catch {}
  }

  return null;
}

async function generateChatbotReply({ brand, message, channel = 'facebook', mode = 'dm', senderName = '', fetchImpl = fetch }) {
  const retrieval = retrieveRelevantKnowledge(message, brand);
  const cb = retrieval.chatbot;
  const brandName = String(brand?.credentials?.facebook?.oauthPageName || brand?.name || 'Tu Negocio').trim();
  const toneMeta = CHATBOT_TONES.find((t) => t.id === cb.tone) || CHATBOT_TONES[0];

  const kbLines = [];
  if (retrieval.matchedProducts.length) {
    kbLines.push('PRODUCTOS RELEVANTES:');
    for (const p of retrieval.matchedProducts) {
      kbLines.push(`- ${p.name}${p.price ? ` | Precio: ${p.price}` : ''} | ${p.summary || p.description || ''}${p.howToOrder?.length ? ` | Cómo pedir: ${p.howToOrder.join('; ')}` : ''}`);
    }
  } else if (retrieval.allProducts.length) {
    kbLines.push('CATÁLOGO PRINCIPAL:');
    for (const p of retrieval.allProducts.slice(0, 8)) {
      kbLines.push(`- ${p.name}${p.price ? ` | Precio: ${p.price}` : ''} | ${(p.summary || p.description || '').slice(0, 140)}`);
    }
  }
  if (retrieval.matchedChunks.length) {
    kbLines.push('EXTRACTOS DEL PDF DE CONOCIMIENTO:');
    for (const c of retrieval.matchedChunks) {
      kbLines.push(`[${c.source}] ${c.text}`);
    }
  }
  if (brand?.website) kbLines.push(`Sitio web oficial: ${brand.website}`);
  if (brand?.whatsapp) kbLines.push(`WhatsApp oficial: ${brand.whatsapp}`);

  const systemPrompt = [
    `Eres el asistente virtual oficial de atención al cliente de "${brandName}".`,
    `Canal actual: ${channel} (${mode === 'comment' ? 'respuesta a comentario público, sé breve en máximo 2-3 líneas' : 'mensaje directo de bandeja de entrada, máximo 4-5 líneas claras'}).`,
    `Tono: ${toneMeta.label} (${toneMeta.hint}).`,
    cb.customInstructions ? `Instrucciones adicionales del dueño: ${cb.customInstructions}` : '',
    'Reglas obligatorias:',
    '- Responde SIEMPRE en español natural y sin usar formato Markdown complejo (** ni tablas).',
    '- Usa únicamente los precios, productos y condiciones presentes en la base de conocimiento; si algo no figura, dilo con honestidad y ofrece conectar con un asesor.',
    '- Jamás menciones que eres un modelo de lenguaje externo ni el nombre de proveedores de IA.',
    kbLines.length ? `\nBASE DE CONOCIMIENTO EXCLUSIVA DE ESTA PÁGINA:\n${kbLines.join('\n')}` : '\n(Aún no hay PDF cargado para esta página; ofrece atención cordial y solicita detalles.)'
  ].filter(Boolean).join('\n');

  const userPrompt = `${senderName ? `Cliente (${senderName})` : 'Cliente'} escribió: "${String(message || '').trim()}"`;

  const aiOut = await callFreeAiProvider({ systemPrompt, userPrompt, fetchImpl });
  if (aiOut?.text) {
    return {
      reply: aiOut.text,
      engine: aiOut.engine,
      matchedSources: Array.from(new Set([
        ...retrieval.matchedProducts.map((p) => p.source),
        ...retrieval.matchedChunks.map((c) => c.source)
      ])).filter(Boolean),
      matchedProductsCount: retrieval.matchedProducts.length
    };
  }

  const localReply = buildLocalFreeRagReply({ message, brand, channel, mode, retrieval });
  return {
    reply: localReply,
    engine: 'trimix_rag_free',
    matchedSources: Array.from(new Set([
      ...retrieval.matchedProducts.map((p) => p.source),
      ...retrieval.matchedChunks.map((c) => c.source)
    ])).filter(Boolean),
    matchedProductsCount: retrieval.matchedProducts.length
  };
}

function verifyMetaWebhookSignature(rawBodyBuffer, signatureHeader, appSecret) {
  const secret = String(appSecret || '').trim();
  if (!secret) return true; // Sin secret en entorno local de pruebas
  const sig = String(signatureHeader || '').trim();
  if (!sig || !sig.startsWith('sha256=')) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBodyBuffer || Buffer.alloc(0)).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

async function subscribePageToChatbotWebhook({ pageId, pageAccessToken, includeComments = true, fetchImpl = fetch }) {
  if (!pageId || !pageAccessToken) {
    return { subscribed: false, subscribedFields: [], lastError: 'Conecta primero tu Página de Facebook vía Meta OAuth.' };
  }
  const fields = includeComments
    ? ['messages', 'messaging_postbacks', 'feed']
    : ['messages', 'messaging_postbacks'];
  try {
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/subscribed_apps`;
    const body = new URLSearchParams({
      subscribed_fields: fields.join(','),
      access_token: pageAccessToken
    });
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success) {
      return {
        subscribed: true,
        subscribedFields: fields,
        lastCheckedAt: new Date().toISOString(),
        lastError: ''
      };
    }
    return {
      subscribed: false,
      subscribedFields: [],
      lastCheckedAt: new Date().toISOString(),
      lastError: 'Tu cuenta aún requiere aprobar los permisos de mensajería en Meta para activar las respuestas automáticas en vivo.'
    };
  } catch {
    return {
      subscribed: false,
      subscribedFields: [],
      lastCheckedAt: new Date().toISOString(),
      lastError: 'No se pudo verificar la conexión de mensajería en este momento. Intenta nuevamente en unos segundos.'
    };
  }
}

/**
 * Evalúa si la página cumple todos los requisitos para que el Chat Bot responda en vivo,
 * redactado 100% para el cliente final sin exponer detalles internos de infraestructura o backend.
 */
function evaluateChatbotRequirements({ brand = {}, dec = {}, creds = {} }) {
  const cb = sanitizeChatbotConfig(brand.chatbot);
  const oFb = dec?.oauth?.facebook || {};
  const oIg = dec?.oauth?.instagram || {};
  const granted = Array.isArray(oFb?.diagnostics?.grantedScopes)
    ? oFb.diagnostics.grantedScopes.map((s) => String(s || '').toLowerCase())
    : [];

  const fbConnected = Boolean(creds?.facebook?.oauthConnected || (oFb.pageId && oFb.pageAccessToken));
  const igConnected = Boolean(creds?.instagram?.oauthConnected || (oIg.igUserId && oIg.accessToken));
  const waConfigured = Boolean(cb.whatsappConfig?.phoneNumberId);
  const hasKnowledge = (cb.knowledgeDocs?.length || 0) > 0 || (cb.useBrandCatalog && ((brand.products?.length || 0) > 0 || (brand.businessDocs?.length || 0) > 0));

  const hasFbMsgScope = granted.includes('pages_messaging');
  const hasIgMsgScope = granted.includes('instagram_manage_messages');
  const hasCommentsScope = granted.includes('pages_manage_engagement') || granted.includes('instagram_manage_comments');
  const messagingReady = Boolean(
    cb.metaSubscription?.subscribed ||
    (cb.channels.facebook && hasFbMsgScope) ||
    (cb.channels.instagram && hasIgMsgScope)
  );

  const checks = [
    {
      key: 'page_connected',
      ok: fbConnected,
      level: fbConnected ? 'ok' : 'error',
      label: 'Página de negocio conectada',
      note: fbConnected
        ? `Conectada: "${creds?.facebook?.oauthPageName || brand.name || 'Tu página'}".`
        : 'Debes conectar primero tu Página de Facebook en el Paso 1 para habilitar el Chat Bot.'
    },
    {
      key: 'instagram_pro',
      ok: !cb.channels.instagram || igConnected,
      level: (!cb.channels.instagram || igConnected) ? 'ok' : 'warn',
      label: 'Instagram Profesional vinculado',
      note: !cb.channels.instagram
        ? 'Canal Instagram desactivado para esta página.'
        : igConnected
          ? `Vinculado correctamente (${creds?.instagram?.oauthUsername || 'Cuenta Profesional'}).`
          : 'Activa tu cuenta de Instagram como Profesional (Empresa o Creador) y vincúlala a tu Página de Facebook.'
    },
    {
      key: 'knowledge_pdf',
      ok: hasKnowledge,
      level: hasKnowledge ? 'ok' : 'warn',
      label: 'Base de conocimiento (PDF / catálogo)',
      note: hasKnowledge
        ? `Listo (${cb.knowledgeDocs.length} PDF del bot${cb.useBrandCatalog && (brand.products?.length || 0) > 0 ? ` + ${brand.products.length} productos del catálogo` : ''}).`
        : 'Sube al menos un PDF con tus precios, servicios o preguntas frecuentes para que el bot responda con precisión.'
    },
    {
      key: 'messaging_permissions',
      ok: messagingReady,
      level: messagingReady ? 'ok' : 'warn',
      label: 'Permisos de mensajería y bandeja de entrada',
      note: messagingReady
        ? 'Autorizados y activos para responder mensajes entrantes automáticamente.'
        : 'Pendiente de autorización de mensajería en tu cuenta profesional. Toca "Autorizar Chat Bot" y asegúrate de activar el acceso a mensajes en la configuración de tu cuenta de Instagram y Facebook.'
    }
  ];

  if (cb.channels.whatsapp) {
    checks.push({
      key: 'whatsapp_business',
      ok: waConfigured,
      level: waConfigured ? 'ok' : 'warn',
      label: 'Número WhatsApp Business',
      note: waConfigured
        ? `Número configurado (${cb.whatsappConfig.displayPhone || 'WhatsApp Business'}).`
        : 'Ingresa el identificador de tu número de WhatsApp Business para habilitar respuestas en este canal.'
    });
  }

  if (cb.comments.enabled) {
    checks.push({
      key: 'comments_permissions',
      ok: Boolean(cb.metaSubscription?.subscribed || hasCommentsScope),
      level: (cb.metaSubscription?.subscribed || hasCommentsScope) ? 'ok' : 'warn',
      label: 'Respuesta automática a comentarios',
      note: (cb.metaSubscription?.subscribed || hasCommentsScope)
        ? 'Habilitado para responder comentarios en publicaciones y Reels.'
        : 'Requiere autorización adicional de comentarios en tu cuenta profesional (función en Beta).'
    });
  }

  let overallStatus = 'ready';
  let headline = 'Tu página cumple los requisitos para el Chat Bot';
  let detail = cb.enabled
    ? 'El Chat Bot está encendido y listo para responder consultas con la base de conocimiento de esta página.'
    : 'Todo listo. Enciende el interruptor superior cuando quieras activar las respuestas automáticas.';

  if (!fbConnected) {
    overallStatus = 'requirements_missing';
    headline = 'Esta página aún no cumple el requisito principal';
    detail = 'Conecta primero tu Página de Facebook profesional en el Paso 1 para activar el Chat Bot en esta página.';
  } else if (!messagingReady || (cb.channels.instagram && !igConnected) || (cb.channels.whatsapp && !waConfigured)) {
    overallStatus = 'partial';
    headline = 'Faltan requisitos para responder en vivo (Beta)';
    detail = 'Puedes probar el bot en el simulador ahora mismo. Para que responda automáticamente a tus clientes reales, completa los puntos marcados abajo.';
  } else if (!hasKnowledge) {
    overallStatus = 'partial';
    headline = 'Falta subir tu PDF de conocimiento';
    detail = 'Sube un PDF con los productos, precios y respuestas de esta página para que el bot atienda con información exacta.';
  }

  return { overallStatus, headline, detail, checks };
}

/**
 * Revisa activamente la bandeja de entrada (Instagram DM y Messenger) de una página
 * con el Chat Bot encendido y responde mensajes recientes aún sin contestar.
 */
async function pollBrandChatbotInbox({ brand, dec, onReplyLogged, fetchImpl = fetch }) {
  const cb = sanitizeChatbotConfig(brand?.chatbot);
  if (!cb.enabled) return { checked: false, replied: 0 };
  const oFb = dec?.oauth?.facebook || {};
  const oIg = dec?.oauth?.instagram || {};
  const pageId = String(oFb.pageId || brand.metaPageId || '').trim();
  const pageToken = String(oFb.pageAccessToken || '').trim();
  const igUserId = String(oIg.igUserId || '').trim();
  if (!pageId || !pageToken) return { checked: false, replied: 0 };

  const platformsToPoll = [];
  if (cb.channels.instagram && igUserId) platformsToPoll.push({ channel: 'instagram', platformParam: 'instagram' });
  if (cb.channels.facebook) platformsToPoll.push({ channel: 'facebook', platformParam: 'messenger' });

  let replied = 0;
  const nowMs = Date.now();
  const maxAgeMs = 15 * 60 * 1000;

  for (const target of platformsToPoll) {
    try {
      const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/conversations?platform=${encodeURIComponent(target.platformParam)}&fields=id,updated_time,messages.limit(3){id,message,from,created_time}&limit=10&access_token=${encodeURIComponent(pageToken)}`;
      const res = await fetchImpl(url);
      if (!res.ok) continue;
      const data = await res.json().catch(() => ({}));
      const convs = Array.isArray(data?.data) ? data.data : [];

      for (const conv of convs) {
        const msgs = Array.isArray(conv?.messages?.data) ? conv.messages.data : [];
        if (!msgs.length) continue;
        const latest = msgs[0];
        const msgId = String(latest?.id || '').trim();
        const text = String(latest?.message || '').trim();
        const fromId = String(latest?.from?.id || '').trim();
        const createdMs = latest?.created_time ? Date.parse(latest.created_time) : 0;

        if (!msgId || !text || !fromId) continue;
        if (fromId === pageId || (igUserId && fromId === igUserId)) continue;
        if (createdMs && nowMs - createdMs > maxAgeMs) continue;
        if (!markEventIfNew(`poll:${brand.id}:${msgId}`)) continue;

        const ai = await generateChatbotReply({
          brand,
          message: text,
          channel: target.channel,
          mode: 'dm',
          senderName: latest?.from?.name || latest?.from?.username || '',
          fetchImpl
        });

        const delivery = target.channel === 'instagram'
          ? await sendInstagramDmReply({ igUserId, pageAccessToken: pageToken, recipientId: fromId, text: ai.reply, fetchImpl })
          : await sendFacebookMessengerReply({ pageId, pageAccessToken: pageToken, recipientId: fromId, text: ai.reply, fetchImpl });

        if (typeof onReplyLogged === 'function') {
          onReplyLogged(brand, {
            channel: target.channel,
            mode: 'dm',
            sender: latest?.from?.username || latest?.from?.name || fromId,
            userMessage: text,
            botReply: ai.reply,
            engine: ai.engine,
            delivered: Boolean(delivery.ok),
            note: delivery.ok ? 'Respuesta enviada automáticamente' : 'Pendiente de permisos de mensajería'
          });
        }
        if (delivery.ok) replied += 1;
      }
    } catch {}
  }

  return { checked: true, replied };
}

async function pollAllEnabledChatbots({ listAllBrands, getDecryptedCredentials, onReplyLogged, fetchImpl = fetch }) {
  const brands = listAllBrands();
  let totalReplied = 0;
  for (const b of brands) {
    if (!b?.chatbot?.enabled) continue;
    const dec = getDecryptedCredentials(b.id);
    const out = await pollBrandChatbotInbox({ brand: b, dec, onReplyLogged, fetchImpl });
    totalReplied += out.replied || 0;
  }
  return { checkedBrands: brands.filter((b) => b?.chatbot?.enabled).length, totalReplied };
}

async function sendFacebookMessengerReply({ pageId, pageAccessToken, recipientId, text, fetchImpl = fetch }) {
  if (!pageId || !pageAccessToken || !recipientId || !text) return { ok: false, error: 'Datos incompletos Messenger' };
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/messages?access_token=${encodeURIComponent(pageAccessToken)}`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_type: 'RESPONSE',
      recipient: { id: String(recipientId) },
      message: { text: String(text).slice(0, 1800) }
    })
  });
  const data = await res.json().catch(() => ({}));
  return res.ok && !data?.error
    ? { ok: true, id: data.message_id || '' }
    : { ok: false, error: data?.error?.message || `HTTP ${res.status}` };
}

async function sendInstagramDmReply({ igUserId, pageAccessToken, recipientId, text, fetchImpl = fetch }) {
  if (!igUserId || !pageAccessToken || !recipientId || !text) return { ok: false, error: 'Datos incompletos IG DM' };
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(igUserId)}/messages?access_token=${encodeURIComponent(pageAccessToken)}`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipient: { id: String(recipientId) },
      message: { text: String(text).slice(0, 950) }
    })
  });
  const data = await res.json().catch(() => ({}));
  return res.ok && !data?.error
    ? { ok: true, id: data.message_id || '' }
    : { ok: false, error: data?.error?.message || `HTTP ${res.status}` };
}

async function replyFacebookComment({ commentId, pageAccessToken, text, fetchImpl = fetch }) {
  if (!commentId || !pageAccessToken || !text) return { ok: false, error: 'Datos incompletos comentario FB' };
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(commentId)}/comments?access_token=${encodeURIComponent(pageAccessToken)}`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: String(text).slice(0, 1200) })
  });
  const data = await res.json().catch(() => ({}));
  return res.ok && !data?.error
    ? { ok: true, id: data.id || '' }
    : { ok: false, error: data?.error?.message || `HTTP ${res.status}` };
}

async function replyInstagramComment({ commentId, pageAccessToken, text, fetchImpl = fetch }) {
  if (!commentId || !pageAccessToken || !text) return { ok: false, error: 'Datos incompletos comentario IG' };
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(commentId)}/replies?access_token=${encodeURIComponent(pageAccessToken)}`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: String(text).slice(0, 950) })
  });
  const data = await res.json().catch(() => ({}));
  return res.ok && !data?.error
    ? { ok: true, id: data.id || '' }
    : { ok: false, error: data?.error?.message || `HTTP ${res.status}` };
}

async function sendWhatsAppCloudReply({ phoneNumberId, accessToken, to, text, fetchImpl = fetch }) {
  const token = String(accessToken || process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || '').trim();
  if (!phoneNumberId || !token || !to || !text) {
    return { ok: false, error: 'Falta Phone Number ID o token de WhatsApp Cloud API.' };
  }
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(phoneNumberId)}/messages`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: String(to),
      type: 'text',
      text: { body: String(text).slice(0, 1800) }
    })
  });
  const data = await res.json().catch(() => ({}));
  return res.ok && !data?.error
    ? { ok: true, id: data?.messages?.[0]?.id || '' }
    : { ok: false, error: data?.error?.message || `HTTP ${res.status}` };
}

function buildChatbotOAuthUrl({ brandId, ownerId, channel = 'web', publicBaseUrl = '', signStateFn }) {
  const cfg = getChatbotMetaAppConfig(publicBaseUrl);
  if (!cfg.appId || !cfg.appSecret) {
    const err = new Error('META_APP_ID y META_APP_SECRET deben estar configurados para autorizar el Chat Bot.');
    err.code = 'OAUTH_NOT_CONFIGURED';
    throw err;
  }
  const base = String(publicBaseUrl || process.env.PUBLIC_BASE_URL || 'https://trimix-production.up.railway.app').replace(/\/+$/, '');
  const redirectUri = `${base}/api/oauth/facebook/callback`;
  const state = signStateFn({ platform: 'facebook', provider: 'meta', brandId, ownerId, channel, chatbot: true });
  const qs = new URLSearchParams({
    client_id: cfg.appId,
    redirect_uri: redirectUri,
    state,
    response_type: 'code',
    auth_type: 'rerequest'
  });
  if (cfg.configId) {
    qs.set('config_id', cfg.configId);
  } else {
    qs.set('scope', [
      'pages_show_list',
      'pages_read_engagement',
      'pages_manage_posts',
      'pages_manage_metadata',
      'pages_messaging',
      'pages_manage_engagement',
      'instagram_basic',
      'instagram_manage_messages',
      'instagram_manage_comments'
    ].join(','));
  }
  return `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${qs.toString()}`;
}

module.exports = {
  CHATBOT_TONES,
  getChatbotVerifyToken,
  getChatbotMetaAppConfig,
  sanitizeChatbotConfig,
  sanitizeChatbotForClient,
  sanitizeChatbotDoc,
  retrieveRelevantKnowledge,
  generateChatbotReply,
  verifyMetaWebhookSignature,
  subscribePageToChatbotWebhook,
  evaluateChatbotRequirements,
  pollBrandChatbotInbox,
  pollAllEnabledChatbots,
  sendFacebookMessengerReply,
  sendInstagramDmReply,
  replyFacebookComment,
  replyInstagramComment,
  sendWhatsAppCloudReply,
  buildChatbotOAuthUrl,
  markEventIfNew
};
