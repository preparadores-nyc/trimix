'use strict';

/**
 * Director de Reels con Prompt Personalizado y 6 Estilos Visuales Independientes (100% Gratis).
 * Permite que el cliente defina el estilo del Video Reel (Animación 2D, Papel Recortado,
 * Tipografía Cinética 3D Neón, Stick Story, Editorial Minimalista o Sincronizado con Flyers)
 * y escriba un prompt libre con las características del video — incluso completamente
 * independiente de la plantilla de flyer que esté usando.
 */

const { cleanPublicWebsite, cleanPublicWhatsapp, stripEmojis } = require('./templateUtils');
const { buildReelPaletteFromVariation, sanitizeColorVariationConfig } = require('./colorPaletteEngine');

const REEL_STYLE_OPTIONS = [
  {
    id: 'spokesperson_pro',
    name: 'Presentador Hablando (Explicando Producto)',
    badge: 'Persona Estudio HD',
    desc: 'Presentador profesional en set de estudio hablando con sincronización labial, gestos naturales, tarjeta flotante del producto y subtítulos sincronizados.',
    independent: true
  },
  {
    id: 'flyer_sync',
    name: 'Sincronizado con tus Flyers',
    badge: 'Flyer + Motion',
    desc: 'Anima tus 3 Historias con zoom Ken Burns, resortes, subtítulos cinéticos y cierre CTA.',
    independent: false
  },
  {
    id: 'cinema_3d',
    name: 'Animación 3D Cinematográfica',
    badge: '3D Pixar',
    desc: 'Mundo 3D real con personaje estilizado, puertas mágicas iluminadas, cámara de cine, partículas y cierre con fuegos artificiales.',
    independent: true
  },
  {
    id: 'corporate_exec',
    name: 'Corporativo Ejecutivo Pro',
    badge: 'Corporativo',
    desc: 'Estética empresarial azul marino y dorado con indicadores animados, barras de progreso y presentación ejecutiva de alto nivel.',
    independent: true
  },
  {
    id: 'energetic_promo',
    name: 'Energético / Promo Alto Voltaje',
    badge: 'Energético',
    desc: 'Rayos cinéticos, estallidos de color, tipografía de alto impacto y ritmo veloz diseñado para ventas y ofertas.',
    independent: true
  },
  {
    id: 'gothic_dark',
    name: 'Gótico Oscuro / Dark Luxury',
    badge: 'Gótico',
    desc: 'Atmósfera dramática obsidiana y carmesí con arcos góticos iluminados, brasas doradas flotantes y tipografía editorial clásica.',
    independent: true
  },
  {
    id: 'cyber_futuristic',
    name: 'Futurista Cyber / Tech HUD',
    badge: 'Futurista',
    desc: 'Escáner holográfico, paneles HUD luminosos, perspectiva geométrica sci-fi y brillo cian-magenta de última generación.',
    independent: true
  },
  {
    id: 'organic_lifestyle',
    name: 'Lifestyle Orgánico / Cálido',
    badge: 'Lifestyle',
    desc: 'Luz natural cálida, formas orgánicas suaves, tarjetas de estudio modernas y narrativa cercana de marca.',
    independent: true
  },
  {
    id: 'animation_2d',
    name: 'Animación 2D / Explicativo',
    badge: 'Animación',
    desc: 'Personaje 2D animado, íconos ilustrados en movimiento, fondos vibrantes y tarjetas explicativas (independiente del flyer).',
    independent: true
  },
  {
    id: 'paper_cut',
    name: 'Papel Recortado (Paper Cut)',
    badge: 'Artesanal 3D',
    desc: 'Capas de papel texturizado con sombras reales, cintas doradas y sellos animados estilo estudio.',
    independent: true
  },
  {
    id: 'kinetic_neon',
    name: 'Tipografía Cinética Neón',
    badge: 'Viral Alto Impacto',
    desc: 'Fondo oscuro con ondas neón al ritmo de la música, tipografía gigante y alto contraste para retención máxima.',
    independent: true
  },
  {
    id: 'stick_story',
    name: 'Stick Story (Paso a Paso)',
    badge: 'Storytelling',
    desc: 'Personaje ilustrado expresivo que cuenta problema → solución paso a paso → resultado feliz.',
    independent: true
  },
  {
    id: 'minimal_luxury',
    name: 'Editorial Minimalista / Premium',
    badge: 'Elegante',
    desc: 'Estética de revista limpia, líneas geométricas animadas, luz cálida y ritmo cinematográfico.',
    independent: true
  }
];

const REEL_PACE_OPTIONS = [
  { id: 'energetic', label: 'Energético (rápido)', durationSec: 9.0 },
  { id: 'balanced', label: 'Equilibrado (estándar)', durationSec: 12.0 },
  { id: 'cinematic', label: 'Cinematográfico (pausado)', durationSec: 16.0 }
];

const REEL_DURATION_OPTIONS = [
  { sec: 8, label: '8 segundos (impacto rápido)' },
  { sec: 10, label: '10 segundos (ágil)' },
  { sec: 12, label: '12 segundos (estándar Reels)' },
  { sec: 15, label: '15 segundos (detallado)' },
  { sec: 20, label: '20 segundos (storytelling)' },
  { sec: 30, label: '30 segundos (explicación completa)' }
];

const REEL_AUDIO_OPTIONS = [
  { id: 'upbeat_pop', label: 'Pop Energético / Comercial (122 BPM)' },
  { id: 'electronic_trap', label: 'Electrónica / Trap Viral (128 BPM)' },
  { id: 'cinematic_epic', label: 'Cinematográfico / Épico (92 BPM)' },
  { id: 'lofi_chill', label: 'Lo-Fi / Chill Elegante (84 BPM)' },
  { id: 'corporate_clean', label: 'Corporativo / Tech Limpio (112 BPM)' },
  { id: 'latin_urban', label: 'Urbano / Ritmo Latino (98 BPM)' },
  { id: 'silent', label: 'Sin música (solo texto y subtítulos)' }
];

const VALID_STYLE_IDS = new Set(REEL_STYLE_OPTIONS.map((o) => o.id));
const VALID_PACE_IDS = new Set(REEL_PACE_OPTIONS.map((o) => o.id));
const VALID_AUDIO_IDS = new Set([...REEL_AUDIO_OPTIONS.map((o) => o.id), 'music_sfx', 'music_soft']);

function normalizeAudioModeId(raw) {
  const s = String(raw || '').trim();
  if (s === 'music_sfx') return 'upbeat_pop';
  if (s === 'music_soft') return 'lofi_chill';
  return VALID_AUDIO_IDS.has(s) ? s : 'upbeat_pop';
}

function computeRotationDayIndex(timezone = 'America/Santiago', dayOffset = 0) {
  const tz = String(timezone || 'America/Santiago').trim() || 'America/Santiago';
  try {
    const dateKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
    const [y, m, d] = dateKey.split('-').map(Number);
    if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
      return Math.floor(Date.UTC(y, m - 1, d) / 86400000) + Number(dayOffset || 0);
    }
  } catch {}
  return Math.floor(Date.now() / 86400000) + Number(dayOffset || 0);
}

function sanitizeReelRotation(raw = {}) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const enabled = Boolean(src.enabled);
  const styles = [...new Set(
    (Array.isArray(src.styles) ? src.styles : [])
      .map((s) => String(s || '').trim())
      .filter((s) => VALID_STYLE_IDS.has(s))
  )];
  return { enabled, styles };
}

function sanitizeReelConfig(raw = {}) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const style = VALID_STYLE_IDS.has(String(src.style || '').trim()) ? String(src.style).trim() : 'flyer_sync';
  const pace = VALID_PACE_IDS.has(String(src.pace || '').trim()) ? String(src.pace).trim() : 'balanced';
  const audioMode = normalizeAudioModeId(src.audioMode || src.musicStyle);
  const rawDur = Number(src.durationSec);
  const paceDef = (REEL_PACE_OPTIONS.find((p) => p.id === pace) || REEL_PACE_OPTIONS[1]).durationSec;
  const durationSec = Number.isFinite(rawDur) && rawDur >= 6 && rawDur <= 35
    ? Math.round(rawDur * 10) / 10
    : paceDef;
  const prompt = String(src.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 600);
  const showCaptions = src.showCaptions !== false;
  const rotation = sanitizeReelRotation(src.rotation);
  const colorVariation = sanitizeColorVariationConfig(src.colorVariation);
  return { style, pace, durationSec, audioMode, prompt, showCaptions, rotation, colorVariation };
}

function resolveReelStyleForDay(brandOrReelConfig = {}, dayOffset = 0, timezone = '') {
  const isBrand = Boolean(brandOrReelConfig && (brandOrReelConfig.reelConfig || brandOrReelConfig.schedule || brandOrReelConfig.id));
  const cfg = sanitizeReelConfig(isBrand ? brandOrReelConfig.reelConfig : brandOrReelConfig);
  const tz = timezone || (isBrand ? brandOrReelConfig?.schedule?.timezone : '') || 'America/Santiago';

  if (cfg.rotation && cfg.rotation.enabled) {
    const pool = cfg.rotation.styles.length ? cfg.rotation.styles : REEL_STYLE_OPTIONS.map((o) => o.id);
    const dayIdx = computeRotationDayIndex(tz, dayOffset);
    const idx = ((dayIdx % pool.length) + pool.length) % pool.length;
    const nextIdx = (idx + 1) % pool.length;
    const style = pool[idx];
    const nextStyle = pool[nextIdx];
    const styleOption = REEL_STYLE_OPTIONS.find((o) => o.id === style) || REEL_STYLE_OPTIONS[0];
    const nextStyleOption = REEL_STYLE_OPTIONS.find((o) => o.id === nextStyle) || styleOption;
    return {
      style,
      styleOption,
      nextStyle,
      nextStyleOption,
      isRotating: true,
      poolSize: pool.length,
      poolIndex: idx,
      poolIds: pool,
      effectiveReelConfig: { ...cfg, style }
    };
  }

  const styleOption = REEL_STYLE_OPTIONS.find((o) => o.id === cfg.style) || REEL_STYLE_OPTIONS[0];
  return {
    style: cfg.style,
    styleOption,
    nextStyle: cfg.style,
    nextStyleOption: styleOption,
    isRotating: false,
    poolSize: 1,
    poolIndex: 0,
    poolIds: [cfg.style],
    effectiveReelConfig: cfg
  };
}

function detectPropFromText(text = '', fallback = 'sparkle') {
  const low = String(text || '').toLowerCase();
  if (/minut|r[aá]pid|hora|tiempo|reloj|express|al instante|inmediat|2 min/.test(low)) return 'clock';
  if (/precio|\$|gratis|adelantado|dinero|ahorr|oferta|promo|dcto|valor|pesos|clp/.test(low)) return 'money';
  if (/certificad|document|pdf|contrato|liquidaci|informe|archivo|papel|planilla/.test(low)) return 'doc';
  if (/whatsapp|celular|online|web|app|tel[eé]fono|mensaje|digital|click|clic/.test(low)) return 'phone';
  if (/cohete|impuls|crece|ventas|viral|despeg|éxito|exito|resultados/.test(low)) return 'rocket';
  if (/paso|solicitar|pedir|c[oó]mo|f[aá]cil|simple|gu[ií]a|lista/.test(low)) return 'check';
  if (/calidad|garant|confianza|clientes|estrellas|[uú]nicos|respaldo|seguro/.test(low)) return 'star';
  return fallback;
}

function detectMoodPalette(prompt = '', style = 'animation_2d') {
  const low = String(prompt || '').toLowerCase();
  if (/dorado|lujo|gold|premium|elegante|negro/.test(low)) {
    return { bgA: '#11131c', bgB: '#1f1b2e', accent: '#f59e0b', accent2: '#fde047', ink: '#ffffff', soft: 'rgba(255,255,255,0.88)' };
  }
  if (/verde|salud|natural|eco|fresco/.test(low)) {
    return { bgA: '#064e3b', bgB: '#0f766e', accent: '#34d399', accent2: '#fde047', ink: '#ffffff', soft: 'rgba(236,253,245,0.92)' };
  }
  if (/azul|corporativ|confianza|tecnolog|software/.test(low)) {
    return { bgA: '#0f172a', bgB: '#1e3a8a', accent: '#38bdf8', accent2: '#f472b6', ink: '#ffffff', soft: 'rgba(224,242,254,0.92)' };
  }
  if (/rojo|urgente|oferta|fuego|impacto/.test(low)) {
    return { bgA: '#450a0a', bgB: '#991b1b', accent: '#fb923c', accent2: '#fde047', ink: '#ffffff', soft: 'rgba(255,241,242,0.94)' };
  }
  if (/rosa|pink|energ|juvenil|divertid|vibrant/.test(low)) {
    return { bgA: '#3b0764', bgB: '#be185d', accent: '#f472b6', accent2: '#fde047', ink: '#ffffff', soft: 'rgba(253,242,248,0.94)' };
  }

  // Paletas signature por defecto para cada estilo independiente
  const defaults = {
    spokesperson_pro: { bgA: '#0b1020', bgB: '#1c2541', accent: '#ec4899', accent2: '#38bdf8', ink: '#ffffff', soft: 'rgba(241,245,249,0.94)' },
    corporate_exec: { bgA: '#081426', bgB: '#102a4c', accent: '#d4af37', accent2: '#38bdf8', ink: '#ffffff', soft: 'rgba(226,232,240,0.92)' },
    energetic_promo: { bgA: '#2b061e', bgB: '#831843', accent: '#ff2f87', accent2: '#facc15', ink: '#ffffff', soft: 'rgba(255,255,255,0.96)' },
    gothic_dark: { bgA: '#07060b', bgB: '#1e0b16', accent: '#b91c1c', accent2: '#e5c17b', ink: '#f8f5f0', soft: 'rgba(235,225,212,0.90)' },
    cyber_futuristic: { bgA: '#040814', bgB: '#0f172a', accent: '#06b6d4', accent2: '#e879f9', ink: '#f8fafc', soft: 'rgba(207,250,254,0.94)' },
    organic_lifestyle: { bgA: '#faf5ef', bgB: '#efe3d2', accent: '#c26d43', accent2: '#2f6f5e', ink: '#1f2421', soft: '#4a4a44' },
    cinema_3d: { bgA: '#16113a', bgB: '#4c1d95', accent: '#38bdf8', accent2: '#fbbf24', ink: '#ffffff', soft: 'rgba(224,242,254,0.94)' },
    animation_2d: { bgA: '#1d4ed8', bgB: '#7c3aed', accent: '#ff3b9a', accent2: '#fde047', ink: '#ffffff', soft: 'rgba(255,255,255,0.94)' },
    paper_cut: { bgA: '#f7efe3', bgB: '#ebd9c0', accent: '#d93829', accent2: '#d97706', ink: '#1c1917', soft: '#44403c' },
    kinetic_neon: { bgA: '#070914', bgB: '#1e103c', accent: '#ff2f87', accent2: '#00f5ff', ink: '#ffffff', soft: 'rgba(241,245,249,0.92)' },
    stick_story: { bgA: '#fffbeb', bgB: '#fef3c7', accent: '#ea580c', accent2: '#2563eb', ink: '#111827', soft: '#374151' },
    minimal_luxury: { bgA: '#0f1117', bgB: '#1a1d28', accent: '#e5c17b', accent2: '#f472b6', ink: '#f8fafc', soft: 'rgba(226,232,240,0.88)' },
    flyer_sync: { bgA: '#090b14', bgB: '#1e1b4b', accent: '#ff2f87', accent2: '#fbbf24', ink: '#ffffff', soft: 'rgba(255,255,255,0.92)' }
  };
  return defaults[style] || defaults.animation_2d;
}

function splitPromptClauses(prompt) {
  const clean = stripEmojis(String(prompt || '')).replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  // Separar por oraciones o delimitadores explícitos respetando siempre frases completas
  const parts = clean
    .split(/(?<=[.!?])\s+|\s*[\n;|]\s*/)
    .map((s) => s
      .replace(/^(?:luego|despu[eé]s|adem[aá]s|finalmente|y\s+al\s+final|por\s+[uú]ltimo)[,\s]+/i, '')
      .replace(/^(?:haz|crea|genera|quiero)\s+(?:un\s+|una\s+)?(?:video|reel|animaci[oó]n)\s+(?:de\s+|con\s+|sobre\s+|que\s+|explicando\s+)?/i, '')
      .replace(/^(?:destaca|muestra|explica|invita\s+a)\s+(?:que\s+)?/i, '')
      .trim()
    )
    .map((s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : ''))
    .filter((s) => s.length >= 6);
  return parts.length ? parts : [clean];
}

function buildLocalStoryboard({ brand, productOfTheDay, featuredProduct, feedTopic, storyTopics, reelConfig, colorPaletteVariation = null }) {
  const cfg = sanitizeReelConfig(reelConfig);
  const paceObj = REEL_PACE_OPTIONS.find((p) => p.id === cfg.pace) || REEL_PACE_OPTIONS[1];
  const brandName = stripEmojis(brand?.name || 'Tu Marca');
  const productName = stripEmojis(productOfTheDay?.name || featuredProduct?.name || feedTopic?.headline || brandName);
  const price = stripEmojis(productOfTheDay?.price || featuredProduct?.price || feedTopic?.productPrice || '');
  const website = cleanPublicWebsite(feedTopic?.ctaUrl || productOfTheDay?.ctaUrl || brand?.website || '');
  const whatsapp = cleanPublicWhatsapp(brand?.whatsapp || '');
  const ctaLabel = stripEmojis(feedTopic?.ctaLabel || 'SOLICITAR AHORA').toUpperCase();
  const basePalette = detectMoodPalette(cfg.prompt, cfg.style);
  const varPalette = buildReelPaletteFromVariation(colorPaletteVariation, cfg.style);
  const palette = varPalette
    ? (varPalette.preserveBaseColors
      ? {
          ...basePalette,
          bgB: varPalette.fillMode === 'solid' ? basePalette.bgA : basePalette.bgB,
          fillMode: varPalette.fillMode
        }
      : varPalette)
    : { ...basePalette, fillMode: cfg.colorVariation?.fillMode === 'solid' ? 'solid' : 'gradient' };
  if (palette.fillMode === 'solid') {
    palette.bgB = palette.bgA;
  }

  const clauses = splitPromptClauses(cfg.prompt);
  const feat0 = stripEmojis(productOfTheDay?.features?.[0] || storyTopics?.[0]?.cards?.[0]?.desc || feedTopic?.detailDescription || `Conoce ${productName} en ${brandName}.`);
  const feat1 = stripEmojis(productOfTheDay?.features?.[1] || productOfTheDay?.howToOrder?.[0] || storyTopics?.[1]?.cards?.[0]?.desc || 'Proceso 100% online y sin complicaciones.');
  const benefit0 = stripEmojis(brand?.contentCustomPrompt || productOfTheDay?.benefits?.[0] || storyTopics?.[2]?.cards?.[0]?.desc || `Atención directa y respaldo oficial de ${brandName}.`);

  const hasPrompt = clauses.length > 0;
  // PRIORIDAD ABSOLUTA #1 AL PROMPT DEL CLIENTE: si escribió indicaciones, ellas mandan en titulares, cuerpos y subtítulos
  const s1Body = hasPrompt ? clauses[0] : (feedTopic?.detailDescription || feat0);
  const s2Body = hasPrompt ? (clauses[1] || clauses[0]) : feat1;
  const s3Body = hasPrompt ? (clauses[2] || clauses[clauses.length - 1]) : benefit0;

  const hookHeadline = hasPrompt
    ? (clauses[0].length <= 52 ? clauses[0] : clauses[0].split(/[,.;]/)[0].trim().slice(0, 52) || productName)
    : productName;

  const s2Headline = hasPrompt && clauses[1]
    ? (clauses[1].length <= 46 ? clauses[1] : `${productName}${price ? ` · ${price}` : ''}`)
    : (price ? `${productName} · ${price}` : 'Qué incluye y cómo pedirlo');

  const s3Headline = hasPrompt && clauses[2]
    ? (clauses[2].length <= 46 ? clauses[2] : `Con ${brandName}`)
    : `Con ${brandName}`;

  const scenes = [
    {
      kicker: stripEmojis(hasPrompt ? 'TU HISTORIA HOY' : (storyTopics?.[0]?.angleLabel || 'DESTACADO HOY')).toUpperCase(),
      headline: hookHeadline,
      body: s1Body,
      badge: price ? `VALOR ${price}` : brandName.toUpperCase(),
      prop: detectPropFromText(`${cfg.prompt} ${productName} ${s1Body}`, 'rocket'),
      captionText: hasPrompt ? clauses[0] : `${productName}${price ? ` ${price}` : ''}`
    },
    {
      kicker: stripEmojis(hasPrompt ? 'DETALLE CLAVE' : (storyTopics?.[1]?.angleLabel || 'CÓMO FUNCIONA')).toUpperCase(),
      headline: s2Headline,
      body: s2Body,
      badge: 'PASO A PASO',
      prop: detectPropFromText(`${cfg.prompt} ${s2Body} ${feat1}`, 'check'),
      captionText: s2Body
    },
    {
      kicker: stripEmojis(hasPrompt ? 'RESULTADO REAL' : (storyTopics?.[2]?.angleLabel || 'POR QUÉ ELEGIRNOS')).toUpperCase(),
      headline: s3Headline,
      body: s3Body,
      badge: 'DISPONIBLE HOY',
      prop: detectPropFromText(`${cfg.prompt} ${s3Body} ${benefit0}`, 'star'),
      captionText: s3Body
    }
  ];

  return {
    ...cfg,
    durationSec: cfg.durationSec || paceObj.durationSec,
    palette,
    scenes,
    endCard: {
      brandName,
      productName,
      price,
      ctaLabel,
      website,
      whatsapp,
      note: stripEmojis(hasPrompt ? clauses[0] : (brand?.contentCustomPrompt || ''))
    },
    directedBy: hasPrompt ? 'prompt_priority_director' : 'local_director'
  };
}

/**
 * Si el cliente escribió un prompt libre y hay IA configurada, arma un guion de 3 escenas + CTA
 * completamente adaptado a la indicación del cliente; si no, usa el director local 100% gratis.
 */
async function buildReelStoryboard({
  brand = {},
  productOfTheDay = null,
  featuredProduct = null,
  feedTopic = null,
  storyTopics = [],
  reelConfig = null,
  colorPaletteVariation = null,
  allowAi = true
} = {}) {
  const cfg = sanitizeReelConfig(reelConfig || brand?.reelConfig || {});
  const local = buildLocalStoryboard({ brand, productOfTheDay, featuredProduct, feedTopic, storyTopics, reelConfig: cfg, colorPaletteVariation });

  if (!allowAi || !cfg.prompt || cfg.prompt.length < 10) {
    return local;
  }

  const geminiKey = String(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  const openaiKey = String(process.env.OPENAI_API_KEY || '').trim();
  if (!geminiKey && !openaiKey) return local;

  const sysPrompt = `Eres director creativo de Reels verticales (Instagram/Facebook, 9:16).
El cliente dio una indicación personalizada para su Video Reel en estilo "${cfg.style}".
Devuelve SOLO JSON válido con esta estructura exacta (sin markdown):
{
  "scenes": [
    { "kicker": "texto corto 2-4 palabras", "headline": "titular completo potente (<=48 chars)", "body": "oración completa clara sin cortar (<=140 chars)", "badge": "etiqueta corta (<=22 chars)", "prop": "clock|money|doc|phone|rocket|check|star", "captionText": "frase corta de alto impacto para subtítulos (5-9 palabras)" },
    { ... },
    { ... }
  ],
  "ctaLabel": "LLAMADO A LA ACCIÓN CORTO"
}
Reglas estrictas:
- Todo en español natural y persuasivo.
- CERO frases cortadas ni puntos suspensivos.
- Respeta 100% lo que pidió el cliente en su prompt del Reel, usando los datos reales de su negocio/producto.`;

  const userPrompt = JSON.stringify({
    promptCliente: cfg.prompt,
    estiloVideo: cfg.style,
    marca: local.endCard.brandName,
    producto: local.endCard.productName,
    precio: local.endCard.price,
    web: local.endCard.website,
    whatsapp: local.endCard.whatsapp,
    indicacionNegocio: brand?.contentCustomPrompt || '',
    detallesProducto: productOfTheDay?.features || []
  });

  try {
    let parsed = null;
    if (geminiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${sysPrompt}\n\nDatos:\n${userPrompt}` }] }],
          generationConfig: { temperature: 0.55, responseMimeType: 'application/json' }
        })
      });
      if (resp.ok) {
        const json = await resp.json();
        const rawTxt = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const clean = rawTxt.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        parsed = JSON.parse(clean);
      }
    } else if (openaiKey) {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.55,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      if (resp.ok) {
        const json = await resp.json();
        parsed = JSON.parse(json?.choices?.[0]?.message?.content || '{}');
      }
    }

    if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length >= 3) {
      const validProps = new Set(['clock', 'money', 'doc', 'phone', 'rocket', 'check', 'star']);
      const mergedScenes = [0, 1, 2].map((i) => {
        const aiS = parsed.scenes[i] || {};
        const fbS = local.scenes[i];
        return {
          kicker: stripEmojis(aiS.kicker || fbS.kicker).toUpperCase(),
          headline: stripEmojis(aiS.headline || fbS.headline),
          body: stripEmojis(aiS.body || fbS.body),
          badge: stripEmojis(aiS.badge || fbS.badge).toUpperCase(),
          prop: validProps.has(String(aiS.prop || '')) ? String(aiS.prop) : fbS.prop,
          captionText: stripEmojis(aiS.captionText || aiS.body || fbS.captionText)
        };
      });
      return {
        ...local,
        scenes: mergedScenes,
        endCard: {
          ...local.endCard,
          ctaLabel: stripEmojis(parsed.ctaLabel || local.endCard.ctaLabel).toUpperCase()
        },
        directedBy: 'ai_director'
      };
    }
  } catch {
    // Fallback silencioso al director local determinístico
  }

  return local;
}

module.exports = {
  REEL_STYLE_OPTIONS,
  REEL_PACE_OPTIONS,
  REEL_DURATION_OPTIONS,
  REEL_AUDIO_OPTIONS,
  computeRotationDayIndex,
  sanitizeReelRotation,
  sanitizeReelConfig,
  resolveReelStyleForDay,
  buildLocalStoryboard,
  buildReelStoryboard
};
