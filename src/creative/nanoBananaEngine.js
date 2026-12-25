'use strict';

/**
 * Motor creativo con IA Google Gemini (Nano Banana) + respaldo automático OpenAI (gpt-image-1):
 * - Genera flyers profesionales (Historias 9:16 y Feed 4:5) con calidad de agencia publicitaria.
 * - Intenta primero Google Nano Banana (gemini-3.1-flash-image-preview -> gemini-2.5-flash-image -> gemini-3-pro-image-preview).
 * - Si Gemini devuelve HTTP 429 (límite gratuito / cuota excedida) o falla y existe OPENAI_API_KEY,
 *   cambia automáticamente a OpenAI gpt-image-1 (con edición/transferencia de estilo de la imagen
 *   de referencia + logo del cliente).
 * - Cuando el usuario sube una imagen de referencia ("Mis Templates"):
 *     1) Analiza con Gemini Vision (o OpenAI Vision de respaldo) qué se publicita originalmente
 *        para eliminarlo 100% y conservar su estilo visual, iluminación, tipografía y composición.
 *     2) Envía la imagen de referencia + logo del cliente al motor IA indicando que elimine todo
 *        el contenido/producto original y regenere un flyer nuevo en ese MISMO estilo con el tema del cliente.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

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

function hasAnyAiImageKey() {
  return Boolean(getGeminiApiKey() || getOpenAiApiKey());
}

function getAiImageProviderPreference() {
  const pref = String(process.env.AI_IMAGE_PROVIDER || 'auto').trim().toLowerCase();
  if (['auto', 'gemini', 'openai'].includes(pref)) return pref;
  return 'auto';
}

function getNanoBananaModelChain() {
  const custom = String(process.env.GEMINI_IMAGE_MODEL || '').trim();
  const defaults = [
    'gemini-3.1-flash-image-preview',
    'gemini-2.5-flash-image',
    'gemini-3-pro-image-preview'
  ];
  return custom ? [custom, ...defaults.filter((m) => m !== custom)] : defaults;
}

function getOpenAiImageModelChain() {
  const custom = String(process.env.OPENAI_IMAGE_MODEL || '').trim();
  const defaults = ['gpt-image-1', 'gpt-image-1-mini'];
  return custom ? [custom, ...defaults.filter((m) => m !== custom)] : defaults;
}

function getVisionModel() {
  return String(process.env.GEMINI_VISION_MODEL || 'gemini-2.5-flash').trim();
}

function getAiEngineStatus() {
  const geminiKey = getGeminiApiKey();
  const openaiKey = getOpenAiApiKey();
  const pref = getAiImageProviderPreference();
  const provider = pref === 'openai' || (!geminiKey && openaiKey)
    ? 'openai_gpt_image'
    : 'google_nano_banana';

  return {
    provider,
    preference: pref,
    enabled: Boolean(geminiKey || openaiKey),
    geminiEnabled: Boolean(geminiKey),
    openaiEnabled: Boolean(openaiKey),
    primaryModel: provider === 'openai_gpt_image' ? getOpenAiImageModelChain()[0] : getNanoBananaModelChain()[0],
    models: getNanoBananaModelChain(),
    openaiModels: getOpenAiImageModelChain(),
    visionModel: getVisionModel()
  };
}

function detectFfmpegBin() {
  const candidates = [
    process.env.FFMPEG_PATH,
    '/usr/bin/ffmpeg',
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
    'C:\\Users\\Telucci\\.gemini\\antigravity\\brain\\81fc6b1d-ec5b-40da-9fee-a62e2b0bb201\\scratch\\videogen\\node_modules\\ffmpeg-static\\ffmpeg.exe'
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'ffmpeg';
}

function readImageAsInlinePart(filePathOrDataUri) {
  const src = String(filePathOrDataUri || '').trim();
  if (!src) return null;

  if (src.startsWith('data:image/')) {
    const m = src.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!m) return null;
    return { inlineData: { mimeType: m[1], data: m[2] } };
  }

  if (fs.existsSync(src)) {
    const ext = path.extname(src).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
    return { inlineData: { mimeType, data: fs.readFileSync(src).toString('base64') } };
  }
  return null;
}

function readImageAsBufferAsset(filePathOrDataUri, fallbackName = 'image.png') {
  const part = readImageAsInlinePart(filePathOrDataUri);
  if (!part?.inlineData?.data) return null;
  const mimeType = part.inlineData.mimeType || 'image/png';
  const ext = mimeType.includes('png') ? '.png' : (mimeType.includes('webp') ? '.webp' : '.jpg');
  const filename = fallbackName.replace(/\.[^.]+$/, '') + ext;
  return {
    mimeType,
    filename,
    buffer: Buffer.from(part.inlineData.data, 'base64')
  };
}

function normalizeImageWithFfmpeg(inputPath, outputPath, width, height) {
  return new Promise((resolve, reject) => {
    const ffmpegBin = detectFfmpegBin();
    const vf = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
    execFile(
      ffmpegBin,
      ['-y', '-i', inputPath, '-vf', vf, '-q:v', '2', outputPath],
      { windowsHide: true, timeout: 30000 },
      (err, _stdout, stderr) => {
        if (err) reject(new Error(stderr || err.message));
        else resolve(outputPath);
      }
    );
  });
}

function parseReferenceStyleJson(rawText) {
  const cleaned = String(rawText || '').replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  if (!cleaned) return null;
  const parsed = JSON.parse(cleaned);
  return {
    originalSubject: String(parsed.originalSubject || '').slice(0, 220),
    visualStyle: String(parsed.visualStyle || '').slice(0, 260),
    layoutStructure: String(parsed.layoutStructure || '').slice(0, 260),
    colorMood: String(parsed.colorMood || '').slice(0, 180),
    typographyStyle: String(parsed.typographyStyle || '').slice(0, 180),
    analyzedAt: new Date().toISOString()
  };
}

/**
 * Analiza con Gemini Vision (o OpenAI Vision de respaldo) una imagen de flyer de referencia
 * subida por el usuario para identificar qué se publicita originalmente y su estilo visual.
 */
async function analyzeReferenceFlyerWithGemini(imagePath) {
  if (!imagePath || !fs.existsSync(imagePath)) return null;
  const imgPart = readImageAsInlinePart(imagePath);
  if (!imgPart) return null;

  const prompt = [
    'Eres un Director de Arte publicitario experto.',
    'Analiza esta imagen de flyer de referencia y responde EXCLUSIVAMENTE un objeto JSON válido (sin markdown ni texto extra) con estas claves exactas:',
    '{',
    '  "originalSubject": "breve descripción en español de qué producto, marca o texto se publicita originalmente en esta imagen (para eliminarlo por completo al recrear el estilo)",',
    '  "visualStyle": "descripción concisa del estilo visual (ej: fotografía comercial 3D con iluminación neón, editorial minimalista, póster moderno dinámico, etc.)",',
    '  "layoutStructure": "cómo están distribuidos el título, elemento visual central, detalles y llamado a la acción",',
    '  "colorMood": "ambiente cromático y contraste",',
    '  "typographyStyle": "estilo de tipografía y jerarquía visual"',
    '}'
  ].join('\n');

  const geminiKey = getGeminiApiKey();
  if (geminiKey) {
    try {
      const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(getVisionModel())}:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [imgPart, { text: prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        const rawText = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
        const parsed = parseReferenceStyleJson(rawText);
        if (parsed) return parsed;
      }
    } catch {}
  }

  const openaiKey = getOpenAiApiKey();
  if (openaiKey) {
    try {
      const dataUrl = `data:${imgPart.inlineData.mimeType};base64,${imgPart.inlineData.data}`;
      const resp = await fetch(`${OPENAI_API_BASE}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`
        },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          model: process.env.OPENAI_VISION_MODEL || 'gpt-4o-mini',
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: dataUrl } }
              ]
            }
          ]
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        const rawText = data?.choices?.[0]?.message?.content || '';
        const parsed = parseReferenceStyleJson(rawText);
        if (parsed) return parsed;
      }
    } catch {}
  }

  return null;
}

function buildNanoBananaPrompt({
  brand,
  topic,
  productOfTheDay = null,
  format = 'story',
  slideIndex = 0,
  referenceTemplate = null,
  hasLogo = false,
  customTopic = '',
  angles = []
}) {
  const isStory = format === 'story' || format === 'reel';
  const aspectLabel = isStory ? 'vertical 9:16 (Instagram/Facebook Story, 1080x1920)' : 'portrait 4:5 (Instagram/Facebook Feed Post, 1080x1350)';

  const brandName = String(brand?.name || 'Tu Marca').trim();
  const website = String(topic?.ctaUrl || productOfTheDay?.ctaUrl || brand?.website || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const whatsapp = String(brand?.whatsapp || '').trim();
  const niche = String(brand?.deepProfile?.facebookCategory || brand?.shortBadge || '').trim();
  const tone = String(brand?.deepProfile?.tone || 'Moderno, profesional, energético y confiable').trim();

  const focusName = String(customTopic || productOfTheDay?.name || topic?.productName || `${topic?.headline || ''} ${topic?.accent || ''}`).trim();
  const price = String(productOfTheDay?.price || topic?.productPrice || '').trim();
  const detailText = String(topic?.detailDescription || productOfTheDay?.description || productOfTheDay?.summary || brand?.deepProfile?.summary || '').trim();
  const cards = Array.isArray(topic?.cards) ? topic.cards.slice(0, 3) : [];
  const bullets = cards.length
    ? cards.map((c, idx) => `${idx + 1}. ${c.title}: ${c.desc}`)
    : (Array.isArray(productOfTheDay?.features) ? productOfTheDay.features.slice(0, 3).map((f, i) => `${i + 1}. ${f}`) : []);

  const customNote = String(brand?.contentCustomPrompt || '').trim();

  let slidePurpose = 'Pieza principal publicitaria completa para el Feed (atractiva, clara y vendedora).';
  if (isStory) {
    if (slideIndex === 0) slidePurpose = 'HISTORIA 1 de 3 (Gancho visual + Presentación del tema/producto y qué incluye).';
    else if (slideIndex === 1) slidePurpose = 'HISTORIA 2 de 3 (Cómo solicitar paso a paso o detalle clave con máximo valor).';
    else slidePurpose = 'HISTORIA 3 de 3 (Oferta / Beneficio diferencial + Llamado a la acción irresistible).';
  }

  const lines = [];

  if (referenceTemplate) {
    const guide = referenceTemplate.aiStyleGuide || {};
    lines.push(
      'ERES UN DIRECTOR DE ARTE Y DISEÑADOR GRÁFICO SENIOR DE AGENCIA PUBLICITARIA.',
      `TAREA CRÍTICA DE TRANSFERENCIA DE ESTILO Y REEMPLAZO DE CONTENIDO (${aspectLabel}):`,
      '- La PRIMERA imagen adjunta es ÚNICAMENTE la REFERENCIA DE ESTILO Y COMPOSICIÓN del usuario.',
      '- DEBES ELIMINAR Y QUITAR AL 100% TODO LO QUE SE PUBLICITA ORIGINALMENTE EN ESA IMAGEN DE REFERENCIA: borra por completo todos los textos originales, marcas originales, logos anteriores, productos/personas anteriores, precios anteriores, teléfonos y URLs de esa referencia.',
      guide.originalSubject
        ? `- Específicamente, NO debe quedar ningún rastro de lo que se anunciaba antes (${guide.originalSubject}).`
        : '- No copies ni dejes ningún texto, logotipo ni producto de la imagen de referencia.',
      '- CONSERVA Y REPLICA CON MÁXIMA FIDELIDAD el estilo visual, la iluminación, las texturas, la paleta/atmósfera cromática, la calidad fotográfica/3D, la energía gráfica y la composición profesional de esa imagen de referencia.',
      guide.visualStyle ? `- Estilo visual detectado de la referencia: ${guide.visualStyle}.` : '',
      guide.layoutStructure ? `- Estructura de composición: ${guide.layoutStructure}.` : '',
      '- REGENERA el flyer completo en ese MISMO estilo visual, pero publicitando EXCLUSIVAMENTE el nuevo tema/producto y la marca del cliente descritos abajo.'
    );
  } else {
    lines.push(
      'ERES UN DIRECTOR DE ARTE Y DISEÑADOR GRÁFICO SENIOR DE UNA AGENCIA CREATIVA TOP MUNDIAL.',
      `Crea un flyer publicitario ULTRA-PROFESIONAL en formato ${aspectLabel} digno de una campaña real de alto presupuesto.`,
      '- PROHIBIDO hacer diseños básicos tipo PowerPoint, diapositivas aburridas, cajas blancas planas o listas genéricas con emojis sueltos.',
      '- USA dirección de arte real: iluminación de estudio o cinematográfica, profundidad de campo, elementos gráficos 3D/fotográficos acordes al tema/producto, composición editorial audaz, tipografía publicitaria de altísimo impacto y jerarquía visual impecable.',
      '- Imagina una escena o composición visual creativa que represente directamente el tema o producto anunciado.'
    );
  }

  if (hasLogo) {
    lines.push(
      referenceTemplate
        ? '- La SEGUNDA imagen adjunta es el LOGO OFICIAL de la marca del cliente: intégralo de forma limpia, nítida y elegante en la esquina superior o pie del diseño (nunca lo deformes).'
        : '- La imagen adjunta es el LOGO OFICIAL de la marca del cliente: intégralo de forma limpia, nítida y elegante en el diseño sin deformarlo.'
    );
  }

  lines.push(
    '',
    '=== CONTENIDO REAL QUE DEBE COMUNICAR ESTE FLYER (EN ESPAÑOL PERFECTO, SIN FALTAS DE ORTOGRAFÍA) ===',
    `• FORMATO Y ROL: ${slidePurpose}`,
    `• MARCA DEL CLIENTE: ${brandName}${niche ? ` (${niche})` : ''}`,
    `• TEMA / PRODUCTO PRINCIPAL: ${focusName}`,
    price ? `• PRECIO / OFERTA A DESTACAR: ${price}` : '',
    `• TITULAR SUGERIDO (corto, grande y contundente): ${topic?.headline || focusName}${topic?.accent ? ` — ${topic.accent}` : ''}`,
    detailText ? `• MENSAJE CLAVE / QUÉ OFRECE: ${detailText}` : '',
    bullets.length ? `• PUNTOS CLAVE A INTEGRAR VISUALMENTE:\n  ${bullets.join('\n  ')}` : '',
    angles.length ? `• ENFOQUE PEDIDO POR EL CLIENTE: ${angles.join(', ')}` : '',
    customNote ? `• INSTRUCCIÓN EXTRA DEL CLIENTE: ${customNote}` : '',
    `• TONO VISUAL Y COMUNICACIONAL: ${tone}`,
    `• LLAMADO A LA ACCIÓN (CTA): ${topic?.ctaLabel || 'SOLICITAR AHORA'}`,
    website ? `• SITIO WEB (escrito con total exactitud): ${website}` : '',
    whatsapp ? `• WHATSAPP (escrito con total exactitud): ${whatsapp}` : '',
    '',
    'REGLAS DE CALIDAD EDITORIAL OBLIGATORIAS:',
    '1. Todo el texto visible dentro de la imagen debe estar en ESPAÑOL CORRECTO, 100% legible, con excelente contraste, sin letras repetidas ni palabras inventadas.',
    '2. Mantén el texto conciso y bien jerarquizado (titular impactante + subtítulo breve + 2 a 3 puntos limpios + CTA + web/WhatsApp). No satures la imagen con párrafos gigantes.',
    '3. Deja márgenes seguros arriba y abajo (especialmente en Historias 9:16 para que no lo tapen los botones de Instagram/Facebook).',
    '4. Acabado hiper-profesional de diseñador gráfico humano, listo para publicar inmediatamente en redes sociales.'
  );

  return lines.filter(Boolean).join('\n');
}

function classifyQuotaError(status, errText) {
  const txt = String(errText || '');
  const isQuotaZero = status === 429 && (
    /limit:\s*0\b/i.test(txt) ||
    /FreeTier/i.test(txt) ||
    /check your plan and billing details/i.test(txt) ||
    /exceeded your current quota/i.test(txt)
  );
  const retryMatch = txt.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i) || txt.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
  const retryMs = retryMatch ? Math.round(Number(retryMatch[1]) * 1000) : 0;
  return { isQuotaZero, retryMs };
}

async function callGeminiImageModel({ apiKey, model, parts, aspectRatio, fetchImpl = fetch }) {
  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
      imageConfig: { aspectRatio }
    }
  };

  let resp = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify(payload)
  });

  // Algunos modelos de imagen no aceptan "4:5" y sí aceptan "3:4" (luego recortamos exacto a 4:5 con FFmpeg)
  if (!resp.ok && resp.status === 400 && aspectRatio === '4:5') {
    const retryPayload = {
      ...payload,
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE'],
        imageConfig: { aspectRatio: '3:4' }
      }
    };
    resp = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(90000),
      body: JSON.stringify(retryPayload)
    });
  }

  // Fallback si el endpoint no soporta imageConfig (algunos previews antiguos)
  if (!resp.ok && resp.status === 400) {
    const txt = await resp.text().catch(() => '');
    if (/imageConfig|aspectRatio/i.test(txt)) {
      resp = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(90000),
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
        })
      });
    } else {
      throw new Error(`Gemini ${model} HTTP 400: ${txt.slice(0, 260)}`);
    }
  }

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const { isQuotaZero, retryMs } = classifyQuotaError(resp.status, errText);
    const err = new Error(`Gemini ${model} HTTP ${resp.status}: ${errText.slice(0, 280)}`);
    err.status = resp.status;
    err.isQuotaZero = isQuotaZero;
    err.retryMs = retryMs;
    throw err;
  }

  const data = await resp.json();
  const candParts = data?.candidates?.[0]?.content?.parts || [];
  const imgPart = candParts.find((p) => p?.inlineData?.data || p?.inline_data?.data);
  if (!imgPart) {
    const blockReason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || 'sin imagen en la respuesta';
    throw new Error(`Gemini ${model} no devolvió imagen (${blockReason})`);
  }

  const inline = imgPart.inlineData || imgPart.inline_data;
  return {
    provider: 'google_nano_banana',
    model,
    mimeType: inline.mimeType || inline.mime_type || 'image/png',
    buffer: Buffer.from(inline.data, 'base64')
  };
}

/**
 * Respaldo automático con OpenAI Image Generation (`gpt-image-1` / `gpt-image-1-mini`):
 * - Si hay imagen de referencia ("Mis Templates") o logo, usa /v1/images/edits enviando las imágenes.
 * - Si es generación libre sin imágenes adjuntas, usa /v1/images/generations.
 */
async function callOpenAiImageModel({ apiKey, model, prompt, imageAssets = [], fetchImpl = fetch }) {
  const size = '1024x1536';
  const quality = String(process.env.OPENAI_IMAGE_QUALITY || 'medium').trim();
  let resp;

  if (imageAssets.length > 0) {
    const fd = new FormData();
    fd.append('model', model);
    fd.append('prompt', prompt);
    fd.append('size', size);
    fd.append('quality', quality);
    for (const asset of imageAssets) {
      const blob = new Blob([asset.buffer], { type: asset.mimeType || 'image/png' });
      fd.append(imageAssets.length > 1 ? 'image[]' : 'image', blob, asset.filename || 'reference.png');
    }
    resp = await fetchImpl(`${OPENAI_API_BASE}/images/edits`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(110000),
      body: fd
    });
  } else {
    resp = await fetchImpl(`${OPENAI_API_BASE}/images/generations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      signal: AbortSignal.timeout(110000),
      body: JSON.stringify({
        model,
        prompt,
        size,
        quality
      })
    });
  }

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const err = new Error(`OpenAI ${model} HTTP ${resp.status}: ${errText.slice(0, 280)}`);
    err.status = resp.status;
    throw err;
  }

  const data = await resp.json();
  const item = data?.data?.[0];
  if (item?.b64_json) {
    return {
      provider: 'openai_gpt_image',
      model,
      mimeType: 'image/png',
      buffer: Buffer.from(item.b64_json, 'base64')
    };
  }
  if (item?.url) {
    const dl = await fetchImpl(item.url, { signal: AbortSignal.timeout(30000) });
    if (!dl.ok) throw new Error(`No se pudo descargar la imagen generada por OpenAI (${dl.status})`);
    return {
      provider: 'openai_gpt_image',
      model,
      mimeType: dl.headers.get('content-type') || 'image/png',
      buffer: Buffer.from(await dl.arrayBuffer())
    };
  }

  throw new Error(`OpenAI ${model} no devolvió imagen en la respuesta.`);
}

/**
 * Genera una imagen de flyer con Google Nano Banana (y respaldo automático OpenAI gpt-image-1
 * si Gemini no tiene cuota/facturación) y la guarda normalizada en JPEG exacto
 * (1080x1920 para Story/Reel, 1080x1350 para Feed).
 */
async function generateFlyerWithNanoBanana({
  brand,
  topic,
  productOfTheDay = null,
  format = 'story',
  slideIndex = 0,
  referenceTemplate = null,
  logoDataUri = '',
  customTopic = '',
  angles = [],
  outPath,
  onProgress = () => {},
  fetchImpl = fetch
}) {
  const geminiKey = getGeminiApiKey();
  const openaiKey = getOpenAiApiKey();
  const pref = getAiImageProviderPreference();

  if (!geminiKey && !openaiKey) {
    const err = new Error('Falta configurar GEMINI_API_KEY (Google Nano Banana con facturación) o OPENAI_API_KEY en el servidor de Trimix.');
    err.code = 'AI_IMAGE_KEY_MISSING';
    throw err;
  }

  const isStory = format === 'story' || format === 'reel';
  const targetW = 1080;
  const targetH = isStory ? 1920 : 1350;
  const aspectRatio = isStory ? '9:16' : '4:5';

  const parts = [];
  const imageAssets = [];
  let hasRefImg = false;
  if (referenceTemplate?.referenceImagePath) {
    const refPart = readImageAsInlinePart(referenceTemplate.referenceImagePath);
    const refAsset = readImageAsBufferAsset(referenceTemplate.referenceImagePath, 'reference.png');
    if (refPart && refAsset) {
      parts.push(refPart);
      imageAssets.push(refAsset);
      hasRefImg = true;
    }
  }

  let hasLogo = false;
  const logoPart = readImageAsInlinePart(logoDataUri);
  const logoAsset = readImageAsBufferAsset(logoDataUri, 'logo.png');
  if (logoPart && logoAsset) {
    parts.push(logoPart);
    imageAssets.push(logoAsset);
    hasLogo = true;
  }

  const prompt = buildNanoBananaPrompt({
    brand,
    topic,
    productOfTheDay,
    format,
    slideIndex,
    referenceTemplate: hasRefImg ? referenceTemplate : null,
    hasLogo,
    customTopic,
    angles
  });
  parts.push({ text: prompt });

  let generated = null;
  let lastGeminiError = null;
  let lastOpenAiError = null;

  // 1) Intentar Google Nano Banana primero (salvo que AI_IMAGE_PROVIDER=openai)
  if (geminiKey && pref !== 'openai') {
    const models = getNanoBananaModelChain();
    for (const model of models) {
      try {
        onProgress(`Imaginando y diseñando con Google Nano Banana (${model})...`);
        generated = await callGeminiImageModel({ apiKey: geminiKey, model, parts, aspectRatio, fetchImpl });
        break;
      } catch (err) {
        lastGeminiError = err;
        // Reintento corto solo si fue un rate-limit temporal (NO cuota 0 del plan gratuito)
        if (err.status === 429 && !err.isQuotaZero && err.retryMs > 0 && err.retryMs <= 12000) {
          onProgress(`Límite temporal en ${model}, reintentando en ${Math.ceil(err.retryMs / 1000)}s...`);
          await new Promise((r) => setTimeout(r, err.retryMs));
          try {
            generated = await callGeminiImageModel({ apiKey: geminiKey, model, parts, aspectRatio, fetchImpl });
            break;
          } catch (retryErr) {
            lastGeminiError = retryErr;
          }
        }
        // Si es 401/403 (clave inválida), salir del bucle Gemini y pasar a respaldo OpenAI si existe
        if (err.status === 401 || err.status === 403) break;
      }
    }
  }

  // 2) Respaldo automático con OpenAI gpt-image-1 si Gemini no tiene cuota/facturación o no está configurado
  if (!generated && openaiKey && pref !== 'gemini') {
    if (lastGeminiError) {
      onProgress('Google Nano Banana sin cuota disponible en este momento — activando respaldo automático OpenAI Image (gpt-image-1)...');
    }
    const openaiModels = getOpenAiImageModelChain();
    for (const model of openaiModels) {
      try {
        onProgress(`Diseñando flyer publicitario con OpenAI (${model})...`);
        generated = await callOpenAiImageModel({ apiKey: openaiKey, model, prompt, imageAssets, fetchImpl });
        break;
      } catch (err) {
        lastOpenAiError = err;
        if (err.status === 401 || err.status === 403) break;
      }
    }
  }

  if (!generated) {
    if (lastGeminiError && (lastGeminiError.status === 429 || lastGeminiError.isQuotaZero) && !openaiKey) {
      const err = new Error(
        'Tu clave GEMINI_API_KEY está sin cuota para generar imágenes en Google AI Studio (el nivel gratuito tiene límite 0 para Nano Banana). Activa la facturación en https://aistudio.google.com/usage o agrega OPENAI_API_KEY en Railway para usar tus créditos de OpenAI automáticamente.'
      );
      err.code = 'GEMINI_QUOTA_EXCEEDED';
      err.status = 429;
      throw err;
    }
    throw lastOpenAiError || lastGeminiError || new Error('No se pudo generar la imagen con IA.');
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const rawExt = generated.mimeType.includes('png') ? '.png' : (generated.mimeType.includes('webp') ? '.webp' : '.jpg');
  const tmpRaw = `${outPath}.raw${rawExt}`;
  fs.writeFileSync(tmpRaw, generated.buffer);

  try {
    await normalizeImageWithFfmpeg(tmpRaw, outPath, targetW, targetH);
  } catch {
    // Si FFmpeg no estuviera disponible localmente, guardamos la imagen generada directamente
    fs.copyFileSync(tmpRaw, outPath);
  } finally {
    if (fs.existsSync(tmpRaw)) {
      try { fs.unlinkSync(tmpRaw); } catch {}
    }
  }

  return {
    outPath,
    provider: generated.provider,
    model: generated.model,
    usedReferenceTemplate: hasRefImg ? referenceTemplate.id : null
  };
}

module.exports = {
  getGeminiApiKey,
  getOpenAiApiKey,
  hasAnyAiImageKey,
  getNanoBananaModelChain,
  getOpenAiImageModelChain,
  getAiEngineStatus,
  analyzeReferenceFlyerWithGemini,
  buildNanoBananaPrompt,
  generateFlyerWithNanoBanana
};
