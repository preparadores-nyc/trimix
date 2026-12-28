'use strict';

/**
 * Analizador con Inteligencia Artificial para Trimix (PDFs de negocio + Páginas Web/Meta):
 * - Usa Google Gemini (gemini-2.5-flash -> gemini-2.5-flash-lite -> gemini-2.0-flash)
 *   con soporte NATIVO multimodal para PDFs (lee tablas, columnas, precios, notas al pie e incluso PDFs escaneados).
 * - Respaldo automático con OpenAI (gpt-4o-mini) si Gemini no está configurado o supera cuota.
 * - Devuelve JSON estricto, normalizado y sin inventar datos para alimentar con 100% precisión
 *   el catálogo de productos, calendario diario, flyers, historias y captions de cada página.
 */

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const OPENAI_API_BASE = 'https://api.openai.com/v1';

function getGeminiApiKey() {
  return String(
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_AI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();
}

function getOpenAiApiKey() {
  return String(process.env.OPENAI_API_KEY || '').trim();
}

function getGeminiTextModelChain() {
  const custom = String(process.env.GEMINI_ANALYZER_MODEL || process.env.GEMINI_VISION_MODEL || '').trim();
  const defaults = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
  return custom ? [custom, ...defaults.filter((m) => m !== custom)] : defaults;
}

function getOpenAiTextModelChain() {
  const custom = String(process.env.OPENAI_ANALYZER_MODEL || '').trim();
  const defaults = ['gpt-4o-mini', 'gpt-4.1-mini'];
  return custom ? [custom, ...defaults.filter((m) => m !== custom)] : defaults;
}

function getAiAnalyzerStatus() {
  const hasGemini = Boolean(getGeminiApiKey());
  const hasOpenAi = Boolean(getOpenAiApiKey());
  return {
    enabled: hasGemini || hasOpenAi,
    provider: hasGemini ? 'gemini_ai' : (hasOpenAi ? 'openai_ai' : 'heuristic_fallback'),
    geminiEnabled: hasGemini,
    openaiEnabled: hasOpenAi,
    primaryModel: hasGemini ? getGeminiTextModelChain()[0] : (hasOpenAi ? getOpenAiTextModelChain()[0] : 'spatial-table-parser')
  };
}

function slugify(text, idx = 1) {
  return String(text || `prod-${idx}`)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42) || `prod-${idx}`;
}

function cleanStr(val, maxLen = 360) {
  const s = String(val || '').replace(/\s+/g, ' ').trim();
  if (!s || s.length <= maxLen) return s;
  // Conservar únicamente oraciones completas (nunca cortar una frase a la mitad)
  const sentences = s.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [s];
  let acc = '';
  for (const rawSent of sentences) {
    const sent = rawSent.trim();
    if (!sent) continue;
    const cand = acc ? `${acc} ${sent}` : sent;
    if (cand.length <= maxLen) {
      acc = cand;
    } else if (!acc) {
      acc = sent;
      break;
    } else {
      break;
    }
  }
  return acc.trim();
}

function cleanArrayOfStrings(arr, maxItems = 5, maxLen = 220) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const s = cleanStr(item, maxLen);
    if (s.length < 3) continue;
    const k = s.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

function parseJsonStrictOrLoose(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;
  const unwrapped = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(unwrapped);
  } catch {
    const first = unwrapped.indexOf('{');
    const last = unwrapped.lastIndexOf('}');
    if (first >= 0 && last > first) {
      try {
        return JSON.parse(unwrapped.slice(first, last + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function normalizeAiProducts(rawProducts, { defaultSource = 'ai_analysis', defaultUrl = '', docId = '', fileName = '' } = {}) {
  if (!Array.isArray(rawProducts)) return [];
  const out = [];
  const seen = new Set();

  for (let i = 0; i < rawProducts.length; i++) {
    const p = rawProducts[i];
    if (!p || typeof p !== 'object') continue;
    const name = cleanStr(p.name || p.title || '', 78);
    if (name.length < 2) continue;
    // Descartar encabezados de categoría sueltos tipo "1. Certificados y documentación personal"
    if (/^\d+\.\s+(?:certificados|informes|servicios|edici[oó]n|aplicaciones|categor[ií]a|secci[oó]n)/i.test(name)) continue;

    const key = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const description = cleanStr(p.description || p.summary || '', 320);
    const summary = cleanStr(p.summary || description || name, 165);
    const price = cleanStr(p.price || p.valor || '', 72);
    const category = cleanStr(p.category || '', 60);
    const features = cleanArrayOfStrings(p.features, 5, 130);
    const howToOrder = cleanArrayOfStrings(p.howToOrder, 4, 130);
    const benefits = cleanArrayOfStrings(p.benefits, 4, 130);
    const ctaUrl = cleanStr(p.ctaUrl || defaultUrl || '', 180)
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '');

    out.push({
      id: `${defaultSource === 'pdf_catalog' ? 'pdf' : 'ai'}-${slugify(name, out.length + 1)}`,
      name,
      ...(category ? { category } : {}),
      summary: summary || `${name}${price ? ` (${price})` : ''}`,
      description: description || summary || name,
      price,
      features,
      howToOrder,
      benefits,
      ctaUrl,
      source: defaultSource,
      ...(docId ? { sourceDocId: docId } : {}),
      ...(fileName ? { sourceFile: fileName } : {})
    });
    if (out.length >= 60) break;
  }
  return out;
}

async function callGeminiStructuredJson({ parts, fetchImpl = fetch, timeoutMs = 45000 }) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  const models = getGeminiTextModelChain();
  let lastErr = null;

  for (const model of models) {
    try {
      const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 8192,
            responseMimeType: 'application/json'
          }
        })
      });

      if (!resp.ok) {
        const errTxt = await resp.text().catch(() => '');
        lastErr = new Error(`Gemini ${model} HTTP ${resp.status}: ${errTxt.slice(0, 220)}`);
        if (resp.status === 401 || resp.status === 403) break;
        continue;
      }

      const data = await resp.json();
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || '')
        .join('')
        .trim();
      const parsed = parseJsonStrictOrLoose(text);
      if (parsed && typeof parsed === 'object') {
        return { provider: 'gemini_ai', model, data: parsed };
      }
      lastErr = new Error(`Gemini ${model} devolvió JSON inválido.`);
    } catch (err) {
      lastErr = err;
    }
  }

  return { error: lastErr?.message || 'Gemini no disponible' };
}

async function callOpenAiStructuredJson({ systemPrompt, userPrompt, fetchImpl = fetch, timeoutMs = 45000 }) {
  const apiKey = getOpenAiApiKey();
  if (!apiKey) return null;
  const models = getOpenAiTextModelChain();
  let lastErr = null;

  for (const model of models) {
    try {
      const resp = await fetchImpl(`${OPENAI_API_BASE}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });

      if (!resp.ok) {
        const errTxt = await resp.text().catch(() => '');
        lastErr = new Error(`OpenAI ${model} HTTP ${resp.status}: ${errTxt.slice(0, 220)}`);
        if (resp.status === 401 || resp.status === 403) break;
        continue;
      }

      const data = await resp.json();
      const text = data?.choices?.[0]?.message?.content || '';
      const parsed = parseJsonStrictOrLoose(text);
      if (parsed && typeof parsed === 'object') {
        return { provider: 'openai_ai', model, data: parsed };
      }
      lastErr = new Error(`OpenAI ${model} devolvió JSON inválido.`);
    } catch (err) {
      lastErr = err;
    }
  }

  return { error: lastErr?.message || 'OpenAI no disponible' };
}

/**
 * Analiza un PDF de catálogo/negocio usando IA (Gemini multimodal directo sobre PDF + respaldo OpenAI).
 */
async function analyzePdfCatalogWithAI({
  pdfBuffer = null,
  extractedText = '',
  fileName = 'catalogo.pdf',
  docId = '',
  brandName = '',
  brandWebsite = '',
  fetchImpl = fetch
} = {}) {
  if (!getGeminiApiKey() && !getOpenAiApiKey()) {
    return null;
  }

  const systemPrompt = [
    'Eres un analista comercial y experto en extracción estructurada de catálogos PDF para campañas publicitarias en español.',
    'Tu trabajo es leer el documento PDF completo con 100% precisión (incluyendo tablas, columnas, celdas multilínea, tarifas escalonadas y notas al pie) y devolver EXCLUSIVAMENTE un objeto JSON válido.',
    'REGLAS ESTRICTAS:',
    '1. Extrae TODOS los productos, servicios, paquetes o aplicaciones reales del documento. NO omitas ninguno.',
    '2. NUNCA pongas títulos de sección o categorías numeradas (como "1. Certificados y documentación personal" o "3. Servicios laborales") como si fueran productos; úsalos solo en el campo "category".',
    '3. Si existe una sub-tabla de tarifas por cantidad (ej. "Tarifas de Boletas de Honorarios Electrónicas: 1 boleta $5.000, 6 boletas $20.000..."), intégrala dentro del producto principal ("Boletas de Honorarios Electrónicas") en su campo "price" (ej. "Desde $5.000 (1 a 36 boletas)") y lista los tramos en "features", en vez de crear productos sueltos sin contexto.',
    '4. Conserva los precios EXACTOS tal como aparecen en el PDF (incluyendo rangos o "Valor a convenir por WhatsApp" / "Precio no publicado" solo si el documento dice eso).',
    '5. En "description", explica claramente qué ofrece el servicio y cómo se solicita según el documento.',
    '6. En "features" incluye 2 a 4 puntos concretos reales extraídos del documento (qué incluye, tramos de precio, documentos necesarios).',
    '7. En "howToOrder" incluye 2 a 3 pasos claros de solicitud basados en lo que dice el PDF (ej. completar formulario con nombre/RUT, subir PDF, escribir por WhatsApp).',
    '8. NO inventes precios, sitios web, teléfonos ni datos que no estén en el documento o contexto.'
  ].join('\n');

  const schemaPrompt = [
    `Archivo PDF: "${fileName}"`,
    brandName ? `Página/Marca asociada: "${brandName}"` : '',
    brandWebsite ? `Sitio web conocido: "${brandWebsite}"` : '',
    '',
    'Responde EXCLUSIVAMENTE un JSON válido con esta estructura exacta:',
    '{',
    '  "businessName": "nombre del negocio detectado en el PDF (o vacío si no aparece)",',
    '  "businessSummary": "resumen ejecutivo claro en español de 2-3 frases sobre qué ofrece el negocio según el PDF",',
    '  "detectedWebsite": "dominio/URL si aparece en el PDF, o vacío",',
    '  "detectedWhatsapp": "teléfono/WhatsApp si aparece en el PDF, o vacío",',
    '  "detectedEmail": "correo si aparece en el PDF, o vacío",',
    '  "tone": "tono de marca sugerido en español",',
    '  "uniqueValueProps": ["diferencial real 1", "diferencial real 2"],',
    '  "offers": ["precio o promo destacada 1", "..."],',
    '  "notes": "notas importantes o condiciones del catálogo",',
    '  "products": [',
    '    {',
    '      "name": "Nombre exacto del producto o servicio",',
    '      "category": "Categoría o sección del catálogo",',
    '      "summary": "Resumen corto y atractivo para flyer (máx 140 caracteres)",',
    '      "description": "Descripción completa: qué ofrece y cómo se solicita",',
    '      "price": "Precio exacto o tramo de precios tal cual el PDF",',
    '      "features": ["Qué incluye o requisito 1", "Dato clave 2", "Dato clave 3"],',
    '      "howToOrder": ["Paso 1 real según PDF", "Paso 2", "Paso 3"],',
    '      "benefits": ["Beneficio comercial 1", "Beneficio comercial 2"]',
    '    }',
    '  ]',
    '}'
  ].filter(Boolean).join('\n');

  const textExcerpt = String(extractedText || '').slice(0, 26000);
  let aiRes = null;

  // 1) Gemini multimodal nativo: enviamos el PDF binario real (si <= 12 MB) + texto estructurado
  if (getGeminiApiKey()) {
    const parts = [];
    if (Buffer.isBuffer(pdfBuffer) && pdfBuffer.length > 0 && pdfBuffer.length <= 12 * 1024 * 1024) {
      parts.push({
        inlineData: {
          mimeType: 'application/pdf',
          data: pdfBuffer.toString('base64')
        }
      });
    }
    parts.push({
      text: `${systemPrompt}\n\n${schemaPrompt}${textExcerpt ? `\n\n=== TEXTO EXTRAÍDO DEL PDF (RESPALDO DE LECTURA) ===\n${textExcerpt}` : ''}`
    });
    const gem = await callGeminiStructuredJson({ parts, fetchImpl, timeoutMs: 50000 });
    if (gem?.data) aiRes = gem;
  }

  // 2) Respaldo OpenAI con el texto tabular reconstruido
  if (!aiRes && getOpenAiApiKey() && textExcerpt.length >= 20) {
    const oai = await callOpenAiStructuredJson({
      systemPrompt,
      userPrompt: `${schemaPrompt}\n\n=== CONTENIDO DEL PDF ===\n${textExcerpt}`,
      fetchImpl,
      timeoutMs: 45000
    });
    if (oai?.data) aiRes = oai;
  }

  if (!aiRes?.data) return null;

  const d = aiRes.data;
  const products = normalizeAiProducts(d.products, {
    defaultSource: 'pdf_catalog',
    defaultUrl: d.detectedWebsite || brandWebsite || '',
    docId,
    fileName
  });

  if (!products.length) return null;

  return {
    analysisEngine: aiRes.provider,
    aiModel: aiRes.model,
    businessName: cleanStr(d.businessName || '', 60),
    businessSummary: cleanStr(d.businessSummary || '', 420),
    detectedWebsite: cleanStr(d.detectedWebsite || '', 160),
    detectedWhatsapp: cleanStr(d.detectedWhatsapp || '', 40),
    detectedEmail: cleanStr(d.detectedEmail || '', 120),
    tone: cleanStr(d.tone || '', 120),
    uniqueValueProps: cleanArrayOfStrings(d.uniqueValueProps, 6, 120),
    offers: cleanArrayOfStrings(d.offers, 10, 80),
    notes: cleanStr(d.notes || '', 300),
    products
  };
}

/**
 * Analiza con IA la información consolidada de UNA página específica (Meta OAuth + Web Playwright + PDFs de ESA página).
 */
async function analyzePageWithAI({
  brandName = '',
  website = '',
  whatsapp = '',
  metaDeep = null,
  crawledPages = [],
  pdfDocs = [],
  existingProducts = [],
  fetchImpl = fetch
} = {}) {
  if (!getGeminiApiKey() && !getOpenAiApiKey()) {
    return null;
  }

  // Construir paquete de evidencia compacto y 100% aislado a ESTA página
  const metaBlock = metaDeep
    ? {
        facebook: metaDeep.facebook ? {
          name: metaDeep.facebook.name,
          category: metaDeep.facebook.category,
          about: metaDeep.facebook.about,
          description: metaDeep.facebook.description,
          productsText: metaDeep.facebook.productsText,
          website: metaDeep.facebook.website,
          phone: metaDeep.facebook.phone
        } : null,
        instagram: metaDeep.instagram ? {
          username: metaDeep.instagram.username,
          name: metaDeep.instagram.name,
          biography: metaDeep.instagram.biography,
          website: metaDeep.instagram.website
        } : null,
        recentPosts: (metaDeep.posts || []).slice(0, 12).map((p) => cleanStr(p.text, 280))
      }
    : null;

  const webBlock = (Array.isArray(crawledPages) ? crawledPages : []).slice(0, 7).map((p) => ({
    url: p.url,
    kind: p.kind,
    title: cleanStr(p.title, 120),
    description: cleanStr(p.description, 220),
    headings: (Array.isArray(p.headings) ? p.headings : []).slice(0, 14).map((h) => cleanStr(typeof h === 'string' ? h : h?.text, 90)),
    domCards: (Array.isArray(p.domCards) ? p.domCards : []).slice(0, 14).map((c) => ({
      name: cleanStr(c.name, 70),
      price: cleanStr(c.price, 40),
      description: cleanStr(c.description, 160),
      ctaUrl: c.ctaUrl
    })),
    visibleText: cleanStr(p.visibleText, 1800)
  }));

  const pdfBlock = (Array.isArray(pdfDocs) ? pdfDocs : []).slice(0, 10).map((doc) => ({
    fileName: doc.fileName,
    businessSummary: cleanStr(doc.businessSummary, 420),
    themes: Array.isArray(doc.themes) ? doc.themes.slice(0, 12) : [],
    rawTextExcerpt: String(doc.rawTextExcerpt || '').slice(0, 14000),
    extractedProducts: (Array.isArray(doc.products) ? doc.products : []).slice(0, 60).map((p) => ({
      name: p.name,
      category: p.category || '',
      price: p.price || '',
      description: cleanStr(p.description || p.summary, 240),
      features: Array.isArray(p.features) ? p.features.slice(0, 5) : []
    }))
  }));

  const manualProducts = (Array.isArray(existingProducts) ? existingProducts : [])
    .filter((p) => p && p.source === 'manual')
    .slice(0, 15)
    .map((p) => ({ name: p.name, price: p.price || '', description: p.description || p.summary || '' }));

  const hasEvidence = Boolean(
    metaBlock ||
    webBlock.length ||
    pdfBlock.length ||
    manualProducts.length
  );
  if (!hasEvidence) return null;

  const systemPrompt = [
    'Eres un estratega de marketing y analista de negocio IA para Trimix.',
    'Analiza TODA la información real proporcionada de ESTA página específica (perfil Meta Facebook/Instagram, sitio web navegado con Playwright y base de conocimiento PDF exclusiva de esta página) y devuelve EXCLUSIVAMENTE un JSON válido.',
    'REGLAS OBLIGATORIAS:',
    '1. Si existen documentos PDF en "pdfKnowledgeBase", trátalos como la fuente MÁS CONFIABLE para la lista completa de productos/servicios, precios exactos y requisitos de solicitud, combinándola con los datos reales de la web y redes sociales.',
    '2. Elimina duplicados y filtra todo ruido (menús, "Inicio", "Contacto", "Quiénes somos", testimonios, muros de login o títulos de categoría numerados).',
    '3. Cada producto debe tener un nombre comercial claro, precio exacto (si existe en la evidencia), resumen comercial corto, descripción real, 3 bullets "features" reales, 3 pasos "howToOrder" reales y 2-3 "benefits" reales.',
    '4. Nunca inventes dominios como tumarca.cl ni teléfonos ficticios como +56 9 0000 0000.',
    '5. Toda la respuesta debe estar en español natural, profesional y listo para usarse en flyers y redes sociales.'
  ].join('\n');

  const userPrompt = [
    'Analiza los datos reales de esta página y devuelve EXCLUSIVAMENTE un JSON con esta estructura:',
    '{',
    '  "businessName": "nombre comercial exacto de la página",',
    '  "businessSummary": "resumen comercial claro en 2-3 frases",',
    '  "website": "dominio oficial sin https:// (o vacío si no existe)",',
    '  "whatsapp": "número WhatsApp real si aparece (o vacío)",',
    '  "category": "rubro/categoría principal del negocio",',
    '  "tone": "tono de voz ideal de la marca",',
    '  "uniqueValueProps": ["diferencial real 1", "diferencial real 2", "diferencial real 3"],',
    '  "offers": ["precio o gancho comercial destacado 1", "..."],',
    '  "hashtags": ["#Hashtag1", "#Hashtag2", "#Hashtag3", "#Hashtag4", "#Hashtag5"],',
    '  "faqs": [{"q": "Pregunta frecuente real", "a": "Respuesta real"}],',
    '  "products": [',
    '    {',
    '      "name": "Nombre exacto del producto/servicio",',
    '      "category": "Categoría",',
    '      "summary": "Resumen atractivo de 1 frase para flyer (máx 140 chars)",',
    '      "description": "Explicación clara de qué ofrece y cómo se solicita",',
    '      "price": "Precio exacto si existe en la evidencia, o vacío",',
    '      "features": ["Característica real 1", "Característica real 2", "Característica real 3"],',
    '      "howToOrder": ["Paso 1 real", "Paso 2 real", "Paso 3 real"],',
    '      "benefits": ["Beneficio real 1", "Beneficio real 2", "Beneficio real 3"],',
    '      "ctaUrl": "URL específica del servicio o dominio web (o vacío)"',
    '    }',
    '  ]',
    '}',
    '',
    '=== EVIDENCIA REAL DE ESTA PÁGINA ===',
    JSON.stringify({
      brandName,
      website,
      whatsapp,
      metaProfile: metaBlock,
      playwrightWebPages: webBlock,
      pdfKnowledgeBase: pdfBlock,
      manualProducts
    })
  ].join('\n');

  let aiRes = null;
  if (getGeminiApiKey()) {
    const gem = await callGeminiStructuredJson({
      parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }],
      fetchImpl,
      timeoutMs: 45000
    });
    if (gem?.data) aiRes = gem;
  }
  if (!aiRes && getOpenAiApiKey()) {
    const oai = await callOpenAiStructuredJson({
      systemPrompt,
      userPrompt,
      fetchImpl,
      timeoutMs: 45000
    });
    if (oai?.data) aiRes = oai;
  }

  if (!aiRes?.data) return null;

  const d = aiRes.data;
  const products = normalizeAiProducts(d.products, {
    defaultSource: pdfBlock.length ? 'ai_pdf_web' : 'ai_page_analysis',
    defaultUrl: d.website || website || ''
  });

  const faqs = Array.isArray(d.faqs)
    ? d.faqs
        .filter((f) => f && f.q && f.a)
        .slice(0, 6)
        .map((f) => ({ q: cleanStr(f.q, 120), a: cleanStr(f.a, 220) }))
    : [];

  const hashtags = cleanArrayOfStrings(d.hashtags, 8, 32)
    .map((h) => (h.startsWith('#') ? h : `#${h.replace(/\s+/g, '')}`));

  return {
    analysisEngine: aiRes.provider,
    aiModel: aiRes.model,
    businessName: cleanStr(d.businessName || '', 60),
    businessSummary: cleanStr(d.businessSummary || '', 360),
    website: cleanStr(d.website || '', 160).replace(/^https?:\/\//i, '').replace(/\/+$/, ''),
    whatsapp: cleanStr(d.whatsapp || '', 40),
    category: cleanStr(d.category || '', 60),
    tone: cleanStr(d.tone || '', 120),
    uniqueValueProps: cleanArrayOfStrings(d.uniqueValueProps, 6, 130),
    offers: cleanArrayOfStrings(d.offers, 8, 80),
    hashtags,
    faqs,
    products
  };
}

module.exports = {
  getAiAnalyzerStatus,
  analyzePdfCatalogWithAI,
  analyzePageWithAI,
  normalizeAiProducts,
  parseJsonStrictOrLoose
};
