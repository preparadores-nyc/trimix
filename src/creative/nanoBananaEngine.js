'use strict';

/**
 * Motor creativo con IA Google Gemini (Nano Banana):
 * - Genera flyers profesionales (Historias 9:16 y Feed 4:5) con calidad de agencia publicitaria.
 * - Cuando el usuario sube una imagen de referencia ("Mis Templates"):
 *     1) Analiza con Gemini Vision qué se publicita originalmente (para eliminarlo 100%)
 *        y cuál es su estilo visual, iluminación, tipografía y composición.
 *     2) Envía la imagen de referencia + logo del cliente a Nano Banana indicando que
 *        elimine todo el contenido/producto original de la imagen y regenere un flyer nuevo
 *        en ese MISMO estilo pero hablando exclusivamente del tema/producto del cliente.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

function getGeminiApiKey() {
  return String(
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_AI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();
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

function getVisionModel() {
  return String(process.env.GEMINI_VISION_MODEL || 'gemini-2.5-flash').trim();
}

function getAiEngineStatus() {
  const key = getGeminiApiKey();
  return {
    provider: 'google_nano_banana',
    enabled: Boolean(key),
    primaryModel: getNanoBananaModelChain()[0],
    models: getNanoBananaModelChain(),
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

/**
 * Analiza con Gemini Vision una imagen de flyer de referencia subida por el usuario
 * para identificar:
 *  - qué se publicita originalmente (para removerlo al 100%)
 *  - el estilo gráfico, iluminación, composición, colores y tipografía
 */
async function analyzeReferenceFlyerWithGemini(imagePath) {
  const apiKey = getGeminiApiKey();
  if (!apiKey || !imagePath || !fs.existsSync(imagePath)) return null;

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

  try {
    const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(getVisionModel())}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [imgPart, { text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
      })
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const rawText = (data?.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || '')
      .join('')
      .trim();
    if (!rawText) return null;
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    return {
      originalSubject: String(parsed.originalSubject || '').slice(0, 220),
      visualStyle: String(parsed.visualStyle || '').slice(0, 260),
      layoutStructure: String(parsed.layoutStructure || '').slice(0, 260),
      colorMood: String(parsed.colorMood || '').slice(0, 180),
      typographyStyle: String(parsed.typographyStyle || '').slice(0, 180),
      analyzedAt: new Date().toISOString()
    };
  } catch {
    return null;
  }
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

async function callGeminiImageModel({ apiKey, model, parts, aspectRatio }) {
  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
      imageConfig: { aspectRatio }
    }
  };

  let resp = await fetch(url, {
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
    resp = await fetch(url, {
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
      resp = await fetch(url, {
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
    const err = new Error(`Gemini ${model} HTTP ${resp.status}: ${errText.slice(0, 280)}`);
    err.status = resp.status;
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
    model,
    mimeType: inline.mimeType || inline.mime_type || 'image/png',
    buffer: Buffer.from(inline.data, 'base64')
  };
}

/**
 * Genera una imagen de flyer con Google Nano Banana y la guarda normalizada
 * en JPEG exacto (1080x1920 para Story/Reel, 1080x1350 para Feed).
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
  onProgress = () => {}
}) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const err = new Error('Falta configurar GEMINI_API_KEY (Google Nano Banana) en el servidor de Trimix para generar flyers profesionales con IA.');
    err.code = 'GEMINI_API_KEY_MISSING';
    throw err;
  }

  const isStory = format === 'story' || format === 'reel';
  const targetW = 1080;
  const targetH = isStory ? 1920 : 1350;
  const aspectRatio = isStory ? '9:16' : '4:5';

  const parts = [];
  let hasRefImg = false;
  if (referenceTemplate?.referenceImagePath) {
    const refPart = readImageAsInlinePart(referenceTemplate.referenceImagePath);
    if (refPart) {
      parts.push(refPart);
      hasRefImg = true;
    }
  }

  let hasLogo = false;
  const logoPart = readImageAsInlinePart(logoDataUri);
  if (logoPart) {
    parts.push(logoPart);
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

  const models = getNanoBananaModelChain();
  let generated = null;
  let lastError = null;

  for (const model of models) {
    try {
      onProgress(`Imaginando y diseñando con Google Nano Banana (${model})...`);
      generated = await callGeminiImageModel({ apiKey, model, parts, aspectRatio });
      break;
    } catch (err) {
      lastError = err;
      // Si la clave es inválida (401/403), no seguir probando otros modelos
      if (err.status === 401 || err.status === 403) throw err;
    }
  }

  if (!generated) {
    throw lastError || new Error('No se pudo generar la imagen con Google Nano Banana.');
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
    model: generated.model,
    usedReferenceTemplate: hasRefImg ? referenceTemplate.id : null
  };
}

module.exports = {
  getGeminiApiKey,
  getNanoBananaModelChain,
  getAiEngineStatus,
  analyzeReferenceFlyerWithGemini,
  buildNanoBananaPrompt,
  generateFlyerWithNanoBanana
};
