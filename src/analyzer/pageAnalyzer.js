'use strict';

/**
 * Analizador profundo de perfil y contenido de páginas conectadas:
 * 1) Lee en profundidad la Página de Facebook y/o cuenta Instagram Profesional conectada por Meta OAuth
 *    (perfil completo, categoría, bio, web, ubicación, seguidores y últimos 15-20 posts/reels/captions).
 * 2) Complementa con inspección profunda del sitio web / URL pública (meta tags, H1-H3, precios, teléfonos, servicios).
 * 3) Extrae servicios reales, ofertas/precios, tono de voz, palabras clave, hashtags reales,
 *    recomienda automáticamente categoría y modelos de flyers, y genera 3 temas personalizados con el contenido real.
 */

const { getDecryptedBrandCredentials } = require('../vault/cryptoVault');
const { recommendTemplatesForContext } = require('../creative/templateCatalog');

const GRAPH_VERSION = 'v21.0';

const STOPWORDS = new Set([
  'para', 'como', 'esto', 'esta', 'este', 'estos', 'estas', 'pero', 'porque', 'desde', 'hasta',
  'entre', 'sobre', 'todo', 'toda', 'todos', 'todas', 'nuestro', 'nuestra', 'nuestros', 'nuestras',
  'tu', 'tus', 'con', 'sin', 'por', 'del', 'las', 'los', 'una', 'uno', 'unos', 'unas', 'que', 'mas',
  'más', 'muy', 'bien', 'aqui', 'aquí', 'solo', 'sólo', 'puede', 'puedes', 'tienes', 'tener', 'hacer',
  'somos', 'eres', 'estan', 'están', 'donde', 'cuando', 'también', 'tambien', 'cada', 'mejor', 'hoy',
  'ahora', 'siempre', 'the', 'and', 'for', 'with', 'your', 'from', 'that', 'this', 'http', 'https', 'www'
]);

const HTML_ENTITIES = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  iquest: '¿', iexcl: '¡', mdash: '—', ndash: '–', bull: '•', middot: '·',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü'
};

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-zA-Z]+);/g, (full, name) => (HTML_ENTITIES[name] !== undefined ? HTML_ENTITIES[name] : ' '))
    .replace(/&;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html) {
  return decodeHtmlEntities(
    String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
}

function matchMeta(html, attrName, attrVal) {
  const re1 = new RegExp(`<meta[^>]+${attrName}=["']${attrVal}["'][^>]+content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${attrVal}["']`, 'i');
  return decodeHtmlEntities((html.match(re1)?.[1] || html.match(re2)?.[1] || '').trim());
}

function extractHeadings(html) {
  const out = [];
  const re = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  let m;
  while ((m = re.exec(String(html || ''))) && out.length < 18) {
    const clean = stripTags(m[1]);
    if (clean.length >= 4 && clean.length <= 120) out.push(clean);
  }
  return out;
}

function truncateWords(txt, maxLen = 58) {
  const clean = String(txt || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const sp = cut.lastIndexOf(' ');
  return (sp > 18 ? cut.slice(0, sp) : cut).trim();
}

function pickPaletteFromContext(text, themeColor) {
  const low = `${text} ${themeColor}`.toLowerCase();
  if (/belleza|estética|estetic|spa|moda|uñas|ropa|pink|rosa|cosmét|makeup|salon|salón/.test(low)) return 'nycCoral';
  if (/salud|clínica|clinic|dent|médic|medic|eco|natural|nutri|fit/.test(low)) return 'nycTeal';
  if (/tech|ia\b|app|soft|agencia|marketing|creative|saas|startup/.test(low)) return 'nycIndigo';
  if (/legal|inmob|corredora|abogad|finanz|empresa|contab/.test(low)) return 'nycRoyal';
  return 'nycCoral';
}

function inferBrandFromTarget({ sourceUrl = '', platform = 'instagram', handle = '' }) {
  let cleanUrl = String(sourceUrl || '').trim();
  const cleanHandle = String(handle || '').replace(/^@/, '').trim();

  if (!cleanUrl && cleanHandle) {
    if (platform === 'instagram') cleanUrl = `https://www.instagram.com/${cleanHandle}/`;
    else if (platform === 'tiktok') cleanUrl = `https://www.tiktok.com/@${cleanHandle}`;
    else if (platform === 'facebook') cleanUrl = `https://www.facebook.com/${cleanHandle}`;
  }
  if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
    cleanUrl = `https://${cleanUrl}`;
  }

  return { cleanUrl, cleanHandle };
}

async function safeFetchJson(url, timeoutMs = 10000) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    const data = await res.json();
    return { ok: res.ok && !data?.error, data };
  } catch {
    return { ok: false, data: null };
  }
}

/**
 * Lee perfil y publicaciones reales desde Meta Graph API cuando la marca tiene OAuth conectado.
 */
async function fetchConnectedMetaDeepData(brandId) {
  if (!brandId) return null;
  const creds = getDecryptedBrandCredentials(brandId);
  const oFb = creds?.oauth?.facebook;
  const oIg = creds?.oauth?.instagram;
  if (!oFb?.pageAccessToken && !oIg?.accessToken) return null;

  const result = {
    sources: [],
    facebook: null,
    instagram: null,
    posts: [],
    recentImages: []
  };

  if (oFb?.pageId && oFb?.pageAccessToken) {
    const tok = encodeURIComponent(oFb.pageAccessToken);
    const pageFields = 'id,name,about,description,category,category_list,website,emails,phone,whatsapp_number,single_line_address,fan_count,followers_count,picture.width(512){url},cover{source}';
    const [pageRes, postsRes] = await Promise.all([
      safeFetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(oFb.pageId)}?fields=${encodeURIComponent(pageFields)}&access_token=${tok}`),
      safeFetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(oFb.pageId)}/published_posts?fields=id,message,story,created_time,full_picture&limit=15&access_token=${tok}`)
    ]);

    if (pageRes.ok && pageRes.data) {
      const d = pageRes.data;
      result.sources.push('facebook_oauth');
      result.facebook = {
        id: d.id,
        name: d.name || oFb.pageName || '',
        about: d.about || '',
        description: d.description || '',
        category: d.category || '',
        categories: Array.isArray(d.category_list) ? d.category_list.map((x) => x.name).filter(Boolean) : [],
        website: d.website || '',
        email: Array.isArray(d.emails) ? d.emails[0] || '' : '',
        phone: d.whatsapp_number || d.phone || '',
        address: d.single_line_address || '',
        followers: Number(d.followers_count || d.fan_count || 0),
        avatarUrl: d.picture?.data?.url || '',
        coverUrl: d.cover?.source || ''
      };
      if (d.cover?.source) result.recentImages.push(d.cover.source);
    }

    let rawPosts = Array.isArray(postsRes.data?.data) ? postsRes.data.data : [];
    if (!rawPosts.length) {
      const feedRes = await safeFetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(oFb.pageId)}/feed?fields=id,message,story,created_time,full_picture&limit=15&access_token=${tok}`);
      rawPosts = Array.isArray(feedRes.data?.data) ? feedRes.data.data : [];
    }
    for (const p of rawPosts) {
      const txt = String(p.message || p.story || '').trim();
      if (txt) result.posts.push({ source: 'facebook', text: txt, createdAt: p.created_time || null });
      if (p.full_picture && result.recentImages.length < 8) result.recentImages.push(p.full_picture);
    }
  }

  if (oIg?.igUserId && oIg?.accessToken) {
    const tok = encodeURIComponent(oIg.accessToken);
    const isIgLogin = oIg.mode === 'instagram_login';
    const host = isIgLogin ? 'https://graph.instagram.com' : 'https://graph.facebook.com';
    const igFields = isIgLogin
      ? 'user_id,username,name,biography,website,followers_count,media_count,profile_picture_url'
      : 'id,username,name,biography,website,followers_count,media_count,profile_picture_url';
    const [igRes, mediaRes] = await Promise.all([
      safeFetchJson(`${host}/${GRAPH_VERSION}/${encodeURIComponent(isIgLogin ? 'me' : oIg.igUserId)}?fields=${encodeURIComponent(igFields)}&access_token=${tok}`),
      safeFetchJson(`${host}/${GRAPH_VERSION}/${encodeURIComponent(oIg.igUserId)}/media?fields=id,caption,media_type,media_url,thumbnail_url,timestamp,like_count,comments_count&limit=15&access_token=${tok}`)
    ]);

    if (igRes.ok && igRes.data) {
      const d = igRes.data;
      result.sources.push('instagram_oauth');
      result.instagram = {
        id: d.id || d.user_id || oIg.igUserId,
        username: d.username ? `@${String(d.username).replace(/^@/, '')}` : (oIg.username || ''),
        name: d.name || '',
        biography: d.biography || '',
        website: d.website || '',
        followers: Number(d.followers_count || 0),
        mediaCount: Number(d.media_count || 0),
        avatarUrl: d.profile_picture_url || ''
      };
    }

    const media = Array.isArray(mediaRes.data?.data) ? mediaRes.data.data : [];
    for (const m of media) {
      const txt = String(m.caption || '').trim();
      if (txt) {
        result.posts.push({
          source: 'instagram',
          text: txt,
          likes: Number(m.like_count || 0),
          comments: Number(m.comments_count || 0),
          mediaType: m.media_type || '',
          createdAt: m.timestamp || null
        });
      }
      const pic = m.thumbnail_url || m.media_url;
      if (pic && result.recentImages.length < 8) result.recentImages.push(pic);
    }
  }

  return result.sources.length ? result : null;
}

/**
 * Extrae insights reales desde el corpus completo (bio, about, posts, captions, web headings).
 */
function extractDeepInsights({ name, bioText, posts = [], headings = [], fullText = '' }) {
  const corpus = [bioText, ...posts.map((p) => p.text), ...headings, fullText].filter(Boolean).join('\n');

  // Hashtags reales usados por la cuenta
  const tagCounts = new Map();
  const tagMatches = corpus.match(/#[a-zA-Z0-9áéíóúñÁÉÍÓÚÑ_]{2,30}/g) || [];
  for (const t of tagMatches) {
    const clean = t.trim();
    tagCounts.set(clean, (tagCounts.get(clean) || 0) + 1);
  }
  const hashtags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([tag]) => tag);

  // Precios / Promociones reales detectadas (frases completas, nunca "gratis" suelto)
  const priceMatches = corpus.match(/(?:\$\s?\d{1,3}(?:[.,]\d{3})+|\d{1,2}%\s*(?:dcto|descuento|off)|2x1|(?:vista\s+previa|env[ií]o|prueba|evaluaci[oó]n|primera\s+clase|\d+\s*d[ií]as)\s+gratis)/gi) || [];
  const offers = [...new Set(priceMatches.map((x) => x.replace(/\s+/g, ' ').trim()))].slice(0, 6);

  // Teléfonos / WhatsApp detectados en textos
  const phoneMatch = corpus.match(/(?:\+?56\s?9\s?\d{4}\s?\d{4}|\+?\d{1,3}[\s-]?\d{3,4}[\s-]?\d{4})/);
  const detectedPhone = phoneMatch ? phoneMatch[0].trim() : '';

  // Palabras clave frecuentes
  const wordCounts = new Map();
  const words = corpus
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#@][\wáéíóúñ]+/gi, ' ')
    .replace(/[^a-záéíóúñ0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  for (const w of words) {
    wordCounts.set(w, (wordCounts.get(w) || 0) + 1);
  }
  const keywords = [...wordCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([w]) => w);

  // Frases / servicios destacados extraídos priorizando posts reales de Meta sobre headings genéricos
  const candidateLines = [
    ...posts
      .slice()
      .sort((a, b) => ((b.likes || 0) + (b.comments || 0) * 2) - ((a.likes || 0) + (a.comments || 0) * 2))
      .flatMap((p) => String(p.text || '').split(/\n|[.!?]+/)),
    ...headings.filter((h) => !/pa[ií]s\s+nos\s+visitas|cookies|iniciar\s+sesi[oó]n|men[uú]/i.test(h))
  ]
    .map((l) => decodeHtmlEntities(l).replace(/https?:\/\/\S+/g, '').replace(/#[\wáéíóúñ]+/gi, '').replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 14 && l.length <= 120);

  const uniqueHighlights = [];
  const seen = new Set();
  for (const line of candidateLines) {
    const key = line.toLowerCase().slice(0, 28);
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueHighlights.push(line);
    if (uniqueHighlights.length >= 6) break;
  }

  // Tono de voz detectado
  const low = corpus.toLowerCase();
  let tone = 'Moderno, claro y orientado a conversión';
  if (/gym|entrena|fuerza|meta|supera|energía|potencia|atleta/.test(low)) tone = 'Motivador, enérgico y deportivo';
  else if (/legal|abogad|asesor|tributar|empresa|corporat|gestión|audit/.test(low)) tone = 'Ejecutivo, confiable y estructurado';
  else if (/belleza|glow|piel|estética|elegancia|cuidado|exclusiv|lujo/.test(low)) tone = 'Editorial, cercano y sofisticado';
  else if (/software|ia\b|automatiz|app|plataforma|saas|piloto automático|digital/.test(low)) tone = 'Innovador, ágil y tecnológico';
  else if (/oferta|promo|envío|descuento|2x1|delivery|combo|pide hoy/.test(low)) tone = 'Comercial, directo y de alto impacto';

  const rec = recommendTemplatesForContext(`${name} ${bioText} ${keywords.join(' ')} ${uniqueHighlights.join(' ')}`);

  return {
    postsAnalyzed: posts.length,
    headingsAnalyzed: headings.length,
    hashtags,
    offers,
    detectedPhone,
    keywords,
    highlights: uniqueHighlights,
    tone,
    recommendedCategory: rec.category,
    recommendedStoryTemplateId: rec.storyTemplateId,
    recommendedFeedTemplateId: rec.feedTemplateId,
    recommendedTemplateIds: rec.recommendedIds
  };
}

function buildSmartTopics({ resolvedName, domainDisplay, summaryDesc, shortNiche, palette, whatsapp, insights }) {
  const h1 = insights.highlights[0] || summaryDesc;
  const h2 = insights.highlights[1] || `Calidad comprobada y atención rápida con ${resolvedName}`;
  const h3 = insights.highlights[2] || `Conoce todo lo que ofrece ${resolvedName} hoy`;
  const kw1 = insights.keywords[0] ? insights.keywords[0].toUpperCase() : 'DESTACADO';
  const kw2 = insights.keywords[1] ? insights.keywords[1].toUpperCase() : 'PREMIUM';
  const offerTag = insights.offers[0] || 'HOY';

  const offerHeadlineAccent = insights.offers[0]
    ? (/^\$/.test(insights.offers[0]) ? `desde ${insights.offers[0]}` : `con ${insights.offers[0]}`)
    : 'al siguiente nivel';

  return [
    {
      slug: 'propuesta-principal',
      tag: `${shortNiche} · ${kw1}`,
      headline: truncateWords(resolvedName, 26),
      accent: offerHeadlineAccent,
      painUser: '@cliente_actual',
      painMsg: 'Busco opciones confiables pero tardan horas en responder.',
      painPill: 'Procesos lentos y poca claridad',
      winUser: '@cliente_feliz',
      winMsg: `¡Con ${resolvedName} todo fue claro, rápido y profesional! 💖`,
      panelTitle: `DESTACADO · ${resolvedName.toUpperCase()}`,
      ctaLabel: 'VER MÁS AHORA',
      ctaUrl: domainDisplay,
      palette,
      cards: [
        { icon: '⚡', title: truncateWords(insights.keywords[0] ? `Especialistas en ${insights.keywords[0]}` : 'Propuesta principal', 28), desc: truncateWords(h1, 58), tag: kw1.slice(0, 10), time: offerTag.slice(0, 10) },
        { icon: '💎', title: truncateWords(insights.keywords[1] ? `Enfoque en ${insights.keywords[1]}` : 'Calidad garantizada', 28), desc: truncateWords(h2, 58), tag: kw2.slice(0, 10), time: '24/7' },
        { icon: '📲', title: 'Atención directa', desc: `Disponible en ${domainDisplay}`, tag: 'ONLINE', time: 'AHORA' }
      ]
    },
    {
      slug: 'beneficio-clave',
      tag: `${insights.recommendedCategory.toUpperCase()} · VERIFICADO`,
      headline: 'Lo que tu marca',
      accent: 'necesita hoy',
      painUser: '@buscando_opcion',
      painMsg: 'Escribo a mil partes y nadie da información concreta.',
      painPill: 'Sin seguimiento ni respuesta rápida',
      winUser: '@recomendado_ok',
      winMsg: `¡En ${resolvedName} resolví todo en minutos! ✨`,
      panelTitle: 'POR QUÉ ELEGIRNOS',
      ctaLabel: 'SOLICITAR HOY',
      ctaUrl: domainDisplay,
      palette: 'nycIndigo',
      cards: [
        { icon: '🎯', title: 'Solución a medida', desc: truncateWords(h2, 58), tag: 'PRO', time: '100%' },
        { icon: '🛡️', title: 'Respaldo real', desc: truncateWords(h3, 58), tag: 'SEGURO', time: '5 ★' },
        { icon: '🚀', title: 'Respuesta ágil', desc: whatsapp || `Escríbenos desde ${domainDisplay}`, tag: 'DIRECTO', time: '< 2 min' }
      ]
    },
    {
      slug: 'oferta-destacada',
      tag: `EXCLUSIVO · ${resolvedName.toUpperCase().slice(0, 16)}`,
      headline: insights.offers[0] ? `Aprovecha ${insights.offers[0]}` : 'Tu mejor decisión',
      accent: 'disponible hoy',
      painUser: '@cliente_dudoso',
      painMsg: '¿De verdad cumplen tan bien como se ve?',
      painPill: 'Dudas antes de elegir',
      winUser: '@cliente_vip',
      winMsg: `¡100% real! Lo mejor de ${resolvedName} ⭐`,
      panelTitle: 'CONTACTO Y RESERVA',
      ctaLabel: 'EMPEZAR AHORA',
      ctaUrl: domainDisplay,
      palette: 'nycTeal',
      cards: [
        { icon: '🔥', title: 'Alta conversión', desc: truncateWords(h3, 58), tag: offerTag.slice(0, 10), time: 'ACTIVO' },
        { icon: '💬', title: 'Contacto directo', desc: whatsapp || 'Atención personalizada', tag: 'DIRECTO', time: '24/7' },
        { icon: '🏆', title: 'Marca verificada', desc: resolvedName, tag: 'OFICIAL', time: 'TOP' }
      ]
    }
  ];
}

async function analyzeConnectedPage({ brandId = '', existingBrand = null, sourceUrl = '', platform = 'instagram', handle = '', businessName = '', niche = '', whatsapp = '' }) {
  // 1) Lectura profunda desde páginas Meta conectadas por OAuth (FB + IG)
  const metaDeep = await fetchConnectedMetaDeepData(brandId);

  const metaWeb = metaDeep?.instagram?.website || metaDeep?.facebook?.website || '';
  const effectiveSource = String(sourceUrl || metaWeb || '').trim();
  const effectiveHandle = String(handle || metaDeep?.instagram?.username || '').trim();
  const { cleanUrl, cleanHandle } = inferBrandFromTarget({ sourceUrl: effectiveSource, platform, handle: effectiveHandle });

  let title = '';
  let description = '';
  let ogImage = '';
  let themeColor = '';
  let snippet = '';
  let headings = [];

  if (cleanUrl) {
    try {
      const res = await fetch(cleanUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; TrimixBrandAnalyzer/2.0)',
          'Accept-Language': 'es-CL,es;q=0.9,en;q=0.8'
        },
        signal: AbortSignal.timeout(7500)
      });
      if (res.ok) {
        const html = await res.text();
        title = matchMeta(html, 'property', 'og:title') ||
          matchMeta(html, 'name', 'twitter:title') ||
          (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim();
        description = matchMeta(html, 'property', 'og:description') ||
          matchMeta(html, 'name', 'description') || '';
        ogImage = matchMeta(html, 'property', 'og:image') || '';
        themeColor = matchMeta(html, 'name', 'theme-color') || '';
        headings = extractHeadings(html);
        snippet = stripTags(html).slice(0, 1800);
      }
    } catch {
      // Fallback limpio usando Meta OAuth + datos ingresados
    }
  }

  const cleanedTitle = title
    .replace(/\(@[^)]+\)/g, '')
    .replace(/[•|·\-–]\s*(Instagram|TikTok|Facebook).*$/i, '')
    .trim();

  const existingValidName = existingBrand?.name && !['Tu Marca Aquí', 'Mi Marca'].includes(String(existingBrand.name).trim())
    ? String(existingBrand.name).trim()
    : '';
  const resolvedName = String(
    businessName ||
    metaDeep?.facebook?.name ||
    metaDeep?.instagram?.name ||
    cleanedTitle ||
    cleanHandle ||
    existingValidName ||
    'Mi Marca'
  ).slice(0, 40).trim();

  const metaBioCombined = [
    metaDeep?.instagram?.biography,
    metaDeep?.facebook?.about,
    metaDeep?.facebook?.description,
    description
  ].filter(Boolean).join(' · ');

  const resolvedCategoryLabel = String(
    niche ||
    metaDeep?.facebook?.category ||
    (metaDeep?.facebook?.categories || []).join(', ') ||
    ''
  ).trim();

  const domainDisplay = cleanUrl
    ? cleanUrl.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
    : (cleanHandle ? `${platform}.com/${cleanHandle}` : (existingBrand?.website || 'tumarca.cl'));

  const insights = extractDeepInsights({
    name: resolvedName,
    bioText: `${resolvedCategoryLabel} ${metaBioCombined}`,
    posts: metaDeep?.posts || [],
    headings,
    fullText: snippet
  });

  const resolvedWhatsapp = String(whatsapp || metaDeep?.facebook?.phone || insights.detectedPhone || existingBrand?.whatsapp || '').trim();
  const contextText = `${resolvedName} ${resolvedCategoryLabel} ${metaBioCombined} ${insights.keywords.join(' ')} ${snippet}`.trim();
  const palette = pickPaletteFromContext(contextText, themeColor);

  const summaryDesc = metaBioCombined
    ? truncateWords(metaBioCombined, 150)
    : `Automatiza tus publicaciones y clientes de ${resolvedName} sin esperas.`;

  const shortNiche = String(resolvedCategoryLabel || insights.recommendedCategory || 'MARCA AUTOMATIZADA').toUpperCase().slice(0, 28);
  const resolvedLogo = metaDeep?.instagram?.avatarUrl || metaDeep?.facebook?.avatarUrl || ogImage || '';

  const topics = buildSmartTopics({
    resolvedName,
    domainDisplay,
    summaryDesc,
    shortNiche,
    palette,
    whatsapp: resolvedWhatsapp,
    insights
  });

  const deepProfile = {
    analyzedAt: new Date().toISOString(),
    sources: [
      ...(metaDeep?.sources || []),
      ...(cleanUrl && (title || description || headings.length) ? ['web_scrape'] : [])
    ],
    facebookName: metaDeep?.facebook?.name || '',
    facebookCategory: metaDeep?.facebook?.category || '',
    facebookFollowers: metaDeep?.facebook?.followers || 0,
    instagramUsername: metaDeep?.instagram?.username || '',
    instagramFollowers: metaDeep?.instagram?.followers || 0,
    postsAnalyzed: insights.postsAnalyzed,
    headingsAnalyzed: insights.headingsAnalyzed,
    summary: summaryDesc,
    tagline: truncateWords(insights.highlights[0] || summaryDesc, 110),
    tone: insights.tone,
    keywords: insights.keywords,
    hashtags: insights.hashtags,
    offers: insights.offers,
    highlights: insights.highlights,
    recommendedCategory: insights.recommendedCategory,
    recommendedStoryTemplateId: insights.recommendedStoryTemplateId,
    recommendedFeedTemplateId: insights.recommendedFeedTemplateId,
    recentImages: metaDeep?.recentImages || []
  };

  return {
    ok: true,
    analyzed: {
      sourceUrl: cleanUrl,
      platform: metaDeep?.sources?.length ? metaDeep.sources.join('+') : platform,
      name: resolvedName,
      description: summaryDesc,
      logoUrl: resolvedLogo,
      palette,
      website: domainDisplay,
      whatsapp: resolvedWhatsapp,
      uniqueBadge: `${resolvedName.toUpperCase()} · ${shortNiche}`,
      shortBadge: insights.recommendedCategory.toUpperCase(),
      pillWin: insights.offers[0] ? `${insights.offers[0]} · Rápido y directo` : 'Rápido · Simple · Sin esperas',
      templateCategory: insights.recommendedCategory,
      storyTemplateId: insights.recommendedStoryTemplateId,
      feedTemplateId: insights.recommendedFeedTemplateId,
      deepProfile,
      topics
    }
  };
}

module.exports = {
  analyzeConnectedPage,
  fetchConnectedMetaDeepData,
  extractDeepInsights
};