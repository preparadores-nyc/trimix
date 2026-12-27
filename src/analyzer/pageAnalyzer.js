'use strict';

/**
 * Analizador profundo de perfil, sitio web y catálogo de productos/servicios:
 * 1) Lee en profundidad la Página de Facebook y/o cuenta Instagram Profesional conectada por Meta OAuth
 *    (perfil completo, categoría, bio, web, productos, ubicación, seguidores y últimos posts/captions).
 * 2) Descubre automáticamente la web de la empresa (desde campo website, bio o posts) y rastrea
 *    la portada + hasta 6 subpáginas internas de productos/servicios para extraer cada producto real.
 * 3) Extrae catálogo estructurado `products[]` (nombre, descripción detallada, precio, qué incluye,
 *    cómo solicitarlo, beneficios), ofertas, tono de voz, palabras clave y hashtags reales,
 *    y construye temas detallados por producto diario según los ángulos elegidos por el usuario.
 */

const { getDecryptedBrandCredentials } = require('../vault/cryptoVault');
const { recommendTemplatesForContext } = require('../creative/templateCatalog');
const { buildDailyBatchForBrand, sanitizeContentAngles } = require('./contentStrategy');
const { crawlSiteDeepWithPlaywright, isSocialDomain } = require('./deepPlaywrightCrawler');
const { analyzePageWithAI } = require('./aiBusinessAnalyzer');

const GRAPH_VERSION = 'v21.0';

const STOPWORDS = new Set([
  'para', 'como', 'esto', 'esta', 'este', 'estos', 'estas', 'pero', 'porque', 'desde', 'hasta',
  'entre', 'sobre', 'todo', 'toda', 'todos', 'todas', 'nuestro', 'nuestra', 'nuestros', 'nuestras',
  'tu', 'tus', 'con', 'sin', 'por', 'del', 'las', 'los', 'una', 'uno', 'unos', 'unas', 'que', 'mas',
  'más', 'muy', 'bien', 'aqui', 'aquí', 'solo', 'sólo', 'puede', 'puedes', 'tienes', 'tener', 'hacer',
  'somos', 'eres', 'estan', 'están', 'donde', 'cuando', 'también', 'tambien', 'cada', 'mejor', 'hoy',
  'ahora', 'siempre', 'the', 'and', 'for', 'with', 'your', 'from', 'that', 'this', 'http', 'https', 'www'
]);

const NOISE_HEADING_RE = /^(?:inicio|home|men[uú]|contacto|contactanos|cont[aá]ctanos|nosotros|quienes somos|qui[eé]nes somos|acerca|sobre nosotros|misi[oó]n|visi[oó]n|valores|iniciar sesi[oó]n|registrarse|crear cuenta|log\s*in|sign\s*in|sign\s*up|login|mi cuenta|carrito|checkout|buscar|privacidad|pol[ií]tica|t[eé]rminos|cookies|preguntas frecuentes|faq|testimonios|rese[nñ]as|opiniones|lo que dicen|clientes|pa[ií]s|selecciona tu pa[ií]s|bienvenido|nuevo servicio disponible|descubre|s[ií]guenos|redes sociales|ubicaci[oó]n|direcci[oó]n|horario|nuestros servicios|nuestros productos|c[oó]mo funciona|qu[eé] hacemos|paso\s*\d|elige tu servicio|completa el formulario|previsualiza|paga y recibe|vista previa protegida|tu documentaci[oó]n lista|beneficios|por qu[eé] elegirnos|garant[ií]a|soporte|facebook|instagram|tiktok|meta)/i;

const HTML_ENTITIES = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  iquest: '¿', iexcl: '¡', mdash: '—', ndash: '–', bull: '•', middot: '·',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü'
};

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try { return String.fromCodePoint(parseInt(hex, 16)); } catch { return ''; }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try { return String.fromCodePoint(parseInt(dec, 10)); } catch { return ''; }
    })
    .replace(/&([a-zA-Z]+);/g, (_full, name) => (HTML_ENTITIES[name] !== undefined ? HTML_ENTITIES[name] : ' '))
    .replace(/&;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html) {
  return decodeHtmlEntities(
    String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
}

function matchMeta(html, attrName, attrVal) {
  const re1 = new RegExp(`<meta[^>]+${attrName}=["']${attrVal}["'][^>]+content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${attrVal}["']`, 'i');
  return decodeHtmlEntities((html.match(re1)?.[1] || html.match(re2)?.[1] || '').trim());
}

function slugifyId(name, fallbackIdx = 1) {
  return String(name || `prod-${fallbackIdx}`)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || `prod-${fallbackIdx}`;
}

function cleanProductTitle(raw) {
  return decodeHtmlEntities(String(raw || ''))
    .replace(/^[\p{Emoji}\p{Extended_Pictographic}\s•·\-–—*#✓✅🔥⚡🚀💎✨📲📦🏷️]+/gu, '')
    .replace(/[|•·\-–—]\s*(?:inicio|home|chile|oficial).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyProductTitle(title) {
  const t = cleanProductTitle(title);
  if (t.length < 4 || t.length > 68) return false;
  if (/^[¿?]|[\?]$/.test(t)) return false;
  if (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+\s+[A-ZÁÉÍÓÚÑ]\.$/.test(t)) return false; // Nombre de testimonio ej. "Camila V."
  if (NOISE_HEADING_RE.test(t)) return false;
  if (/pa[ií]s\s+nos\s+visitas|desde\s+nueva\s+york\s+para|todos\s+los\s+derechos|copyright|whatsapp|instagram|facebook|tiktok|listo\s+para\s+tramitar|qued[oó]\s+como\s+necesitabas/i.test(t)) return false;
  if (/^\d+[.,]?\d*%?$/.test(t)) return false;
  return true;
}

function extractHeadings(html) {
  const out = [];
  const re = /<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/gi;
  let m;
  while ((m = re.exec(String(html || ''))) && out.length < 28) {
    const clean = stripTags(m[1]);
    if (clean.length >= 4 && clean.length <= 120) out.push(clean);
  }
  return out;
}

function extractListItems(html) {
  const out = [];
  const re = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = re.exec(String(html || ''))) && out.length < 24) {
    const clean = stripTags(m[1]);
    if (clean.length >= 12 && clean.length <= 140 && !NOISE_HEADING_RE.test(clean)) {
      out.push(clean);
    }
  }
  return out;
}

function extractParagraphs(html) {
  const out = [];
  const re = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let m;
  while ((m = re.exec(String(html || ''))) && out.length < 20) {
    const clean = stripTags(m[1]);
    if (clean.length >= 20 && clean.length <= 260 && !/cookies|copyright|derechos reservados/i.test(clean)) {
      out.push(clean);
    }
  }
  return out;
}

function extractFirstPrice(text) {
  const m = String(text || '').match(/(?:\$\s?\d{1,3}(?:[.,]\d{3})+(?:\s*CLP)?|\d{1,2}%\s*(?:dcto|descuento|off)|2x1|(?:vista\s+previa|env[ií]o|prueba)\s+gratis)/i);
  return m ? m[0].replace(/\s+/g, ' ').trim() : '';
}

function extractUrlsFromText(text) {
  const matches = String(text || '').match(/(?:https?:\/\/[^\s"'<>()]+|www\.[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s"'<>()]*)?)/gi) || [];
  const filtered = [];
  for (let u of matches) {
    u = u.replace(/[.,;:!?)]+$/, '');
    if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
    if (/facebook\.com|instagram\.com|tiktok\.com|wa\.me|whatsapp\.com|youtu\.be|youtube\.com|bit\.ly|linktr\.ee/i.test(u)) continue;
    filtered.push(u);
  }
  return [...new Set(filtered)];
}

/**
 * Extrae tarjetas de productos/servicios estructuradas desde HTML (heading + descripción + lista + precio + link).
 */
function extractStructuredProductsFromHtml(html, baseUrl) {
  const products = [];
  const seen = new Set();

  // 1) JSON-LD Product / Service / Offer
  const ldRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldm;
  while ((ldm = ldRe.exec(String(html || '')))) {
    try {
      const parsed = JSON.parse(ldm[1]);
      const items = Array.isArray(parsed) ? parsed : (Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed]);
      for (const it of items) {
        const tp = String(it?.['@type'] || '').toLowerCase();
        if (!/product|service|offer|course/.test(tp)) continue;
        const name = cleanProductTitle(it.name);
        if (!isLikelyProductTitle(name)) continue;
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const priceVal = it.offers?.price ? `$${Number(it.offers.price).toLocaleString('es-CL')}` : '';
        products.push({
          id: slugifyId(name, products.length + 1),
          name,
          summary: truncateWords(decodeHtmlEntities(it.description || ''), 140),
          description: truncateWords(decodeHtmlEntities(it.description || ''), 240),
          price: priceVal,
          features: [],
          howToOrder: [],
          benefits: [],
          ctaUrl: it.url || baseUrl,
          source: 'web_jsonld'
        });
      }
    } catch {}
  }

  // 2) Extractor anclado a encabezados h3/h4 (soporta cualquier nivel de <div> anidados y tarjetas <a>)
  const cleanHtml = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');

  const hRe = /<h([2-4])[^>]*>([\s\S]*?)<\/h\1>/gi;
  const hMatches = [];
  let hm;
  while ((hm = hRe.exec(cleanHtml))) {
    hMatches.push({
      level: Number(hm[1]),
      raw: hm[2],
      start: hm.index,
      end: hm.index + hm[0].length
    });
  }

  for (let i = 0; i < hMatches.length && products.length < 24; i++) {
    const cur = hMatches[i];
    if (cur.level === 2 && hMatches.some((x) => x.level >= 3)) continue; // si hay h3/h4, los h2 suelen ser títulos de sección
    const name = cleanProductTitle(stripTags(cur.raw));
    if (!isLikelyProductTitle(name)) continue;

    const nextHeadingStart = hMatches[i + 1] ? hMatches[i + 1].start : cleanHtml.length;
    const windowEnd = Math.min(nextHeadingStart, cur.end + 1700);
    const afterChunk = cleanHtml.slice(cur.end, windowEnd);
    const beforeChunk = cleanHtml.slice(Math.max(0, cur.start - 260), cur.start);

    const paras = extractParagraphs(afterChunk);
    const bullets = extractListItems(afterChunk).slice(0, 4);
    const plainAfter = stripTags(afterChunk);
    const price = extractFirstPrice(plainAfter) || extractFirstPrice(stripTags(beforeChunk));
    const hrefMatch = afterChunk.match(/<a[^>]+href=["']([^"'#]+)["']/i) || beforeChunk.match(/<a[^>]+href=["']([^"'#]+)["'][^>]*>$/i);
    let ctaUrl = baseUrl;
    if (hrefMatch?.[1]) {
      try { ctaUrl = new URL(hrefMatch[1], baseUrl).href; } catch {}
    }

    const desc = paras[0] || bullets.join(' · ') || '';
    if (/^["“'«]/.test(desc.trim())) continue; // Testimonio citado, no producto
    const hasActionableCardSignal = Boolean(price || hrefMatch?.[1] || bullets.length >= 2 || desc.length >= 34);
    if (!hasActionableCardSignal || (desc.length < 18 && !price && bullets.length < 2)) continue;

    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    products.push({
      id: slugifyId(name, products.length + 1),
      name,
      summary: truncateWords(desc || plainAfter, 140),
      description: truncateWords(paras.slice(0, 2).join(' ') || desc || plainAfter, 240),
      price,
      features: bullets.length ? bullets : paras.slice(0, 3).map((p) => truncateWords(p, 95)),
      howToOrder: [],
      benefits: [],
      ctaUrl,
      source: 'web_card'
    });
  }

  return products;
}

/**
 * Encuentra enlaces internos de la misma web que parezcan páginas de productos/servicios/planes/catálogo regional.
 */
function discoverProductLinksFromHtml(html, baseUrl, contextHint = '') {
  let origin = '';
  try {
    origin = new URL(baseUrl).origin;
  } catch {
    return [];
  }
  const scored = [];
  const seen = new Set([baseUrl.replace(/\/+$/, '')]);
  const aRe = /<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const lowCtx = String(contextHint || '').toLowerCase();
  let m;
  while ((m = aRe.exec(String(html || '')))) {
    const rawHref = m[1].trim();
    if (!rawHref || /^(mailto:|tel:|javascript:)/i.test(rawHref)) continue;
    let abs = '';
    let pathname = '';
    try {
      const u = new URL(rawHref, baseUrl);
      if (u.origin !== origin) continue;
      if (/\.(?:png|jpe?g|webp|svg|gif|pdf|css|js|ico|xml|zip|mp4)$/i.test(u.pathname)) continue;
      pathname = u.pathname;
      abs = `${u.origin}${u.pathname}`.replace(/\/+$/, '');
      if (seen.has(abs) || u.pathname === '/' || u.pathname === '') continue;
    } catch {
      continue;
    }
    const anchor = cleanProductTitle(stripTags(m[2]));
    const lowPath = pathname.toLowerCase();
    if (/login|signin|register|privacidad|privacy|terminos|terms|cookie|cart|carrito|checkout|wp-admin|wp-json|contact|blog\/tag/i.test(lowPath)) continue;

    let score = 0;
    const isChileBrand = /chile|\+56|\.cl\b/.test(lowCtx);
    const isOtherCountry = /^\/?(?:colombia|mexico|peru|argentina|espana)(?:\/|$)/i.test(lowPath);
    if (isChileBrand && isOtherCountry && !lowCtx.includes(lowPath.replace(/^\/+|\/.*$/g, ''))) {
      continue;
    }
    // Priorizar sub-catálogo regional que coincida con el país de la marca (ej: /chile/ si la marca menciona Chile o +56)
    if (/^\/?(?:chile|cl)\/?$/i.test(lowPath) && (isChileBrand || !/colombia|mexico|peru/.test(lowCtx))) {
      score += 10;
    } else if (isOtherCountry && lowCtx.includes(lowPath.replace(/^\/+|\/.*$/g, ''))) {
      score += 10;
    }
    if (/servici|product|catalog|tienda|shop|plan|precio|tarifa|curso|tratamiento|menu|carta|paquete|solucion|documento|liquidaci|carpeta|certificad|edita|hoja|boleta/i.test(`${lowPath} ${anchor}`)) {
      score += 5;
    }
    if (anchor.length >= 5 && anchor.length <= 55 && isLikelyProductTitle(anchor)) score += 3;
    if (score >= 3) {
      seen.add(abs);
      scored.push({ url: abs, anchor, score });
    }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 6);
}

/**
 * Extrae productos/servicios mencionados en publicaciones reales de Facebook/Instagram.
 */
function extractProductsFromMetaPosts(posts = [], domainDisplay = '') {
  const products = [];
  const seen = new Set();

  for (const p of posts) {
    const raw = String(p?.text || '').trim();
    if (raw.length < 25) continue;
    const lines = raw
      .split(/\n+/)
      .map((l) => decodeHtmlEntities(l).replace(/https?:\/\/\S+/g, '').replace(/#[\wáéíóúñ]+/gi, '').trim())
      .filter((l) => l.length >= 6);
    if (!lines.length) continue;

    // Primera línea suele ser el título del servicio/producto anunciado en el post
    const firstLine = cleanProductTitle(lines[0].replace(/^(?:nuevo|servicio|producto|promo|oferta|disponible)[:\s\-–]+/i, ''));
    const candidateName = firstLine.split(/[—–|·!?]/)[0].trim();
    if (!isLikelyProductTitle(candidateName) || candidateName.split(/\s+/).length > 8) continue;

    const key = candidateName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const bodyLines = lines.slice(1).filter((l) => l.length >= 14 && l.length <= 150);
    const bulletFeatures = bodyLines.slice(0, 3).map((l) => cleanProductTitle(l)).filter(Boolean);
    const price = extractFirstPrice(raw);

    products.push({
      id: slugifyId(candidateName, products.length + 1),
      name: candidateName,
      summary: truncateWords(bodyLines[0] || lines.join(' '), 140),
      description: truncateWords(bodyLines.slice(0, 2).join(' ') || lines.join(' '), 240),
      price,
      features: bulletFeatures,
      howToOrder: [],
      benefits: [],
      ctaUrl: domainDisplay,
      source: p.source || 'meta_post'
    });
    if (products.length >= 8) break;
  }

  return products;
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

async function safeFetchHtml(url, timeoutMs = 6500) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; TrimixBrandAnalyzer/2.5)',
        'Accept-Language': 'es-CL,es;q=0.9,en;q=0.8'
      },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) return '';
    const ct = res.headers.get('content-type') || '';
    if (ct && !/html|text/i.test(ct)) return '';
    return await res.text();
  } catch {
    return '';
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
    const pageFields = 'id,name,about,description,products,category,category_list,website,emails,phone,whatsapp_number,single_line_address,fan_count,followers_count,picture.width(512){url},cover{source}';
    let [pageRes, postsRes] = await Promise.all([
      safeFetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(oFb.pageId)}?fields=${encodeURIComponent(pageFields)}&access_token=${tok}`),
      safeFetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(oFb.pageId)}/published_posts?fields=id,message,story,created_time,full_picture&limit=18&access_token=${tok}`)
    ]);
    if (!pageRes.ok) {
      const basicFields = 'id,name,about,description,category,website,phone,fan_count,followers_count,picture.width(512){url}';
      pageRes = await safeFetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(oFb.pageId)}?fields=${encodeURIComponent(basicFields)}&access_token=${tok}`);
    }

    if (pageRes.ok && pageRes.data) {
      const d = pageRes.data;
      result.sources.push('facebook_oauth');
      result.facebook = {
        id: d.id,
        name: d.name || oFb.pageName || '',
        about: d.about || '',
        description: d.description || '',
        productsText: d.products || '',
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
      const feedRes = await safeFetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(oFb.pageId)}/feed?fields=id,message,story,created_time,full_picture&limit=18&access_token=${tok}`);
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
      safeFetchJson(`${host}/${GRAPH_VERSION}/${encodeURIComponent(oIg.igUserId)}/media?fields=id,caption,media_type,media_url,thumbnail_url,timestamp,like_count,comments_count&limit=18&access_token=${tok}`)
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

  const priceMatches = corpus.match(/(?:\$\s?\d{1,3}(?:[.,]\d{3})+|\d{1,2}%\s*(?:dcto|descuento|off)|2x1|(?:vista\s+previa|env[ií]o|prueba|evaluaci[oó]n|primera\s+clase|\d+\s*d[ií]as)\s+gratis)/gi) || [];
  const offers = [...new Set(priceMatches.map((x) => x.replace(/\s+/g, ' ').trim()))].slice(0, 6);

  const phoneMatch = corpus.match(/(?:\+?56\s?9\s?\d{4}\s?\d{4}|\+?\d{1,3}[\s-]?\d{3,4}[\s-]?\d{4})/);
  const detectedPhone = phoneMatch ? phoneMatch[0].trim() : '';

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

/**
 * Fusiona, limpia y enriquece todos los productos/servicios descubiertos (web, subpáginas, FB, IG).
 */
function mergeAndEnrichProducts({ existingProducts = [], pdfProducts = [], webProducts = [], subpageProducts = [], fbProductsText = '', postProducts = [], resolvedName, domainDisplay, summaryDesc, whatsapp, offers = [], highlights = [] }) {
  const map = new Map();
  const addProd = (p) => {
    const name = cleanProductTitle(p?.name || '');
    if (!isLikelyProductTitle(name)) return;
    const key = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    if (!key) return;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        id: p.id || slugifyId(name, map.size + 1),
        name,
        summary: p.summary || '',
        description: p.description || p.summary || '',
        price: p.price || '',
        features: Array.isArray(p.features) ? p.features.filter(Boolean).slice(0, 4) : [],
        howToOrder: Array.isArray(p.howToOrder) ? p.howToOrder.filter(Boolean).slice(0, 3) : [],
        benefits: Array.isArray(p.benefits) ? p.benefits.filter(Boolean).slice(0, 3) : [],
        ctaUrl: p.ctaUrl || domainDisplay,
        source: p.source || 'detected',
        ...(p.sourceDocId ? { sourceDocId: p.sourceDocId } : {}),
        ...(p.sourceFile ? { sourceFile: p.sourceFile } : {})
      });
    } else {
      if (!existing.description || (p.description && p.description.length > existing.description.length)) {
        existing.description = p.description;
        existing.summary = p.summary || truncateWords(p.description, 140);
      }
      if (!existing.price && p.price) existing.price = p.price;
      if (Array.isArray(p.features) && p.features.length > existing.features.length) {
        existing.features = p.features.slice(0, 4);
      }
      if (Array.isArray(p.howToOrder) && p.howToOrder.length > existing.howToOrder.length) {
        existing.howToOrder = p.howToOrder.slice(0, 3);
      }
      if (Array.isArray(p.benefits) && p.benefits.length > existing.benefits.length) {
        existing.benefits = p.benefits.slice(0, 3);
      }
      if (p.source === 'pdf_catalog' && existing.source !== 'manual') {
        existing.source = 'pdf_catalog';
        if (p.sourceDocId) existing.sourceDocId = p.sourceDocId;
        if (p.sourceFile) existing.sourceFile = p.sourceFile;
      }
    }
  };

  // Preservar productos manuales / orden previo del usuario primero, luego catálogo PDF oficial
  for (const p of existingProducts.filter((x) => x && (x.source === 'manual' || x.source === 'pdf_catalog'))) addProd(p);
  for (const p of pdfProducts) addProd(p);

  // Luego: subpáginas reales Playwright/web -> tarjetas web -> campo FB products -> posts Meta
  for (const p of subpageProducts) addProd(p);
  for (const p of webProducts) addProd(p);

  if (fbProductsText) {
    const lines = String(fbProductsText).split(/\n|,|;/).map((s) => s.trim()).filter(Boolean);
    for (const l of lines) {
      addProd({ name: l, summary: `${l} disponible en ${resolvedName}`, source: 'facebook_products' });
    }
  }

  for (const p of postProducts) addProd(p);

  // Completar cada producto con pasos de solicitud y beneficios reales si faltan
  const defaultPrice = offers[0] || '';
  const contactText = domainDisplay || whatsapp || resolvedName;
  const list = [...map.values()].slice(0, 32).map((p) => {
    const cleanUrl = String(p.ctaUrl || domainDisplay || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const price = p.price || '';
    const realDesc = p.description || p.summary || '';
    const features = p.features.length >= 2
      ? p.features
      : [
          ...p.features,
          ...(realDesc ? [truncateWords(realDesc, 95)] : []),
          ...(price ? [`Valor / promoción: ${price}`] : []),
          ...(highlights.find((h) => h.length >= 16) ? [truncateWords(highlights[0], 95)] : []),
          `Disponible directo en ${cleanUrl || contactText}`
        ].filter(Boolean).slice(0, 3);
    const howToOrder = p.howToOrder.length >= 3
      ? p.howToOrder
      : [
          cleanUrl
            ? `Ingresa a ${cleanUrl}${whatsapp ? ` o escribe al ${whatsapp}` : ''} y elige "${p.name}"`
            : `Escríbenos${whatsapp ? ` al ${whatsapp}` : ` por mensaje directo en ${resolvedName}`} por "${p.name}"`,
          'Indícanos tus datos o requerimientos para preparar tu solicitud',
          'Confirma tu pedido y recibe atención directa de nuestro equipo'
        ];
    const benefits = p.benefits.length >= 2
      ? p.benefits
      : [
          ...(realDesc ? [truncateWords(realDesc, 95)] : [`Atención dedicada en ${p.name}`]),
          price ? `Precio claro (${price}) sin sorpresas` : `Respaldo oficial de ${resolvedName}`,
          `Contacto directo vía ${whatsapp || cleanUrl || resolvedName}`
        ].slice(0, 3);
    return {
      ...p,
      price,
      summary: p.summary || truncateWords(realDesc || `${p.name} — disponible en ${resolvedName}.`, 150),
      description: realDesc || `${p.name} disponible en ${resolvedName}.`,
      features,
      howToOrder,
      benefits,
      ctaUrl: cleanUrl
    };
  });

  // Respaldo garantizado si la cuenta es nueva y no tiene web ni posts aún
  if (!list.length) {
    list.push({
      id: slugifyId(resolvedName, 1),
      name: resolvedName,
      summary: summaryDesc,
      description: summaryDesc,
      price: defaultPrice,
      features: [
        highlights[0] || truncateWords(summaryDesc, 95),
        highlights[1] || `Atención personalizada de ${resolvedName}`,
        `Contacto directo en ${contactText}${whatsapp && contactText !== whatsapp ? ` · ${whatsapp}` : ''}`
      ],
      howToOrder: [
        domainDisplay ? `Ingresa a ${domainDisplay}${whatsapp ? ` o escríbenos al ${whatsapp}` : ''}` : `Escríbenos${whatsapp ? ` al ${whatsapp}` : ` por mensaje directo en ${resolvedName}`}`,
        'Cuéntanos qué servicio o producto necesitas',
        'Recibe atención inmediata y confirmación de tu pedido'
      ],
      benefits: [
        highlights[0] || 'Atención directa y clara desde el primer mensaje',
        defaultPrice ? `Promoción disponible: ${defaultPrice}` : `Calidad y respaldo de ${resolvedName}`,
        'Proceso simple, rápido y confiable'
      ],
      ctaUrl: domainDisplay || '',
      source: 'fallback_brand'
    });
  }

  return list;
}

async function analyzeConnectedPage({ brandId = '', existingBrand = null, sourceUrl = '', platform = 'instagram', handle = '', businessName = '', niche = '', whatsapp = '', contentAngles = null, contentCustomPrompt = '', usePlaywright = true, useAi = true, fetchImpl = fetch }) {
  // 1) Lectura profunda desde páginas Meta conectadas por OAuth (FB + IG)
  const metaDeep = await fetchConnectedMetaDeepData(brandId);

  // 2) Documentos PDF de negocio ya cargados en ESTA página (fuente prioritaria de conocimiento)
  const existingDocs = Array.isArray(existingBrand?.businessDocs) ? existingBrand.businessDocs : [];
  const pdfTextCombined = existingDocs.map((d) => d.rawTextExcerpt || d.businessSummary || '').filter(Boolean).join('\n');
  const pdfProducts = existingDocs.flatMap((d) => Array.isArray(d.products) ? d.products : []);
  const pdfDetectedWeb = existingDocs.map((d) => d.detectedWebsite).find(Boolean) || '';
  const pdfDetectedWa = existingDocs.map((d) => d.detectedWhatsapp).find(Boolean) || '';

  // 3) Descubrir URL de sitio web desde campo website de FB/IG, PDFs, existingBrand.website o links en bio/posts
  const existingBrandWeb = existingBrand?.website && !/^(?:https?:\/\/)?(?:www\.)?(?:tumarca\.cl|trimix\.cl)$/i.test(String(existingBrand.website).trim())
    ? String(existingBrand.website).trim()
    : '';
  const discoveredUrlsFromBio = extractUrlsFromText([
    metaDeep?.instagram?.website,
    metaDeep?.facebook?.website,
    pdfDetectedWeb,
    metaDeep?.instagram?.biography,
    metaDeep?.facebook?.about,
    metaDeep?.facebook?.description,
    ...(metaDeep?.posts || []).slice(0, 12).map((p) => p.text)
  ].filter(Boolean).join('\n'));

  const metaWeb = metaDeep?.instagram?.website || metaDeep?.facebook?.website || discoveredUrlsFromBio[0] || pdfDetectedWeb || '';
  const effectiveSource = String(sourceUrl || metaWeb || existingBrandWeb || '').trim();
  const effectiveHandle = String(handle || metaDeep?.instagram?.username || '').trim();
  const { cleanUrl, cleanHandle } = inferBrandFromTarget({ sourceUrl: effectiveSource, platform, handle: effectiveHandle });

  let title = '';
  let description = '';
  let ogImage = '';
  let webLogoCandidate = '';
  let themeColor = '';
  let snippet = '';
  let headings = [];
  let webProducts = [];
  let subpageProducts = [];
  let crawledPagesCount = 0;
  let crawledUrls = [];
  let crawledFaqs = [];
  let crawlEngine = metaDeep?.sources?.length ? 'meta_oauth' : 'none';
  let playwrightWhatsapp = '';

  const socialFallbackUrls = [];
  if (metaDeep?.facebook?.id) socialFallbackUrls.push(`https://www.facebook.com/${metaDeep.facebook.id}`);
  if (metaDeep?.instagram?.username) {
    socialFallbackUrls.push(`https://www.instagram.com/${String(metaDeep.instagram.username).replace(/^@/, '')}/`);
  }

  let effectiveWebUrl = cleanUrl;
  const isWebSiteUrlInitial = Boolean(cleanUrl && !isSocialDomain(cleanUrl));

  // 4) Navegación profunda REAL con Playwright Chromium (renderiza SPA/JS, hace scroll y visita subpáginas)
  let pwCrawl = null;
  if (usePlaywright && (cleanUrl || (!metaDeep?.posts?.length && socialFallbackUrls.length))) {
    const contextHint = `${businessName} ${metaDeep?.facebook?.name || ''} ${whatsapp} ${metaDeep?.facebook?.phone || ''} ${existingBrand?.name || ''}`;
    pwCrawl = await crawlSiteDeepWithPlaywright({
      url: cleanUrl || socialFallbackUrls[0] || '',
      socialUrls: isWebSiteUrlInitial ? socialFallbackUrls : [],
      contextHint,
      maxSubpages: 6,
      timeoutMs: 26000
    }).catch(() => null);
  }

  if (pwCrawl?.ok && Array.isArray(pwCrawl.pages) && pwCrawl.pages.length) {
    crawlEngine = 'playwright_deep';
    crawledPagesCount = pwCrawl.pages.length;
    crawledUrls = pwCrawl.crawledUrls || [];
    playwrightWhatsapp = pwCrawl.detectedWhatsapp || '';
    webLogoCandidate = pwCrawl.logoCandidate || '';
    if (pwCrawl.primaryWebUrl) effectiveWebUrl = pwCrawl.primaryWebUrl;

    const homePage = pwCrawl.pages.find((p) => p.kind === 'web_home') || pwCrawl.pages[0];
    title = homePage.title || '';
    description = homePage.description || '';
    ogImage = homePage.ogImage || '';
    themeColor = homePage.themeColor || '';

    for (const p of pwCrawl.pages) {
      if (Array.isArray(p.headings)) {
        for (const h of p.headings) {
          if (h?.text && headings.length < 48) headings.push(h.text);
        }
      }
      if (Array.isArray(p.faqs)) {
        for (const fq of p.faqs) {
          if (crawledFaqs.length < 8) crawledFaqs.push(fq);
        }
      }
      if (p.visibleText) {
        snippet = `${snippet}\n${p.visibleText.slice(0, 2600)}`.trim().slice(0, 9500);
      }

      const domProducts = (Array.isArray(p.domCards) ? p.domCards : []).map((card, idx) => ({
        id: slugifyId(card.name, idx + 1),
        name: card.name,
        summary: truncateWords(card.description, 140),
        description: truncateWords(card.description, 240),
        price: card.price || '',
        features: Array.isArray(card.bullets) ? card.bullets.slice(0, 4) : [],
        howToOrder: [],
        benefits: [],
        ctaUrl: card.ctaUrl || p.url,
        source: 'playwright_web'
      }));
      const htmlProducts = p.html ? extractStructuredProductsFromHtml(p.html, p.url) : [];

      if (p.kind === 'web_subpage') {
        subpageProducts.push(...domProducts, ...htmlProducts);
        const subH1 = p.headings?.find((h) => h.level === 1)?.text || p.anchor || p.title || '';
        const cleanSubTitle = cleanProductTitle(subH1);
        if (domProducts.length + htmlProducts.length < 3 && isLikelyProductTitle(cleanSubTitle)) {
          subpageProducts.push({
            id: slugifyId(cleanSubTitle),
            name: cleanSubTitle,
            summary: truncateWords(p.description || p.visibleText, 140),
            description: truncateWords(p.description || p.visibleText, 240),
            price: extractFirstPrice(`${p.description} ${p.visibleText.slice(0, 1200)}`),
            features: [],
            howToOrder: [],
            benefits: [],
            ctaUrl: p.url,
            source: 'playwright_subpage'
          });
        }
      } else if (p.kind === 'web_home') {
        webProducts.push(...domProducts, ...htmlProducts);
      }
    }
  } else if (cleanUrl && !isSocialDomain(cleanUrl)) {
    // Fallback HTTP ligero solo para sitios web reales (evitar HTML de muro de login de FB/IG)
    const html = await safeFetchHtml(cleanUrl, 7500);
    if (html && !/log in to facebook|iniciar sesi[oó]n en facebook|you must log in to continue/i.test(html.slice(0, 8000))) {
      crawlEngine = 'http_fetch';
      crawledPagesCount = 1;
      crawledUrls = [cleanUrl];
      title = matchMeta(html, 'property', 'og:title') ||
        matchMeta(html, 'name', 'twitter:title') ||
        decodeHtmlEntities(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '');
      description = matchMeta(html, 'property', 'og:description') ||
        matchMeta(html, 'name', 'description') || '';
      ogImage = matchMeta(html, 'property', 'og:image') || '';
      themeColor = matchMeta(html, 'name', 'theme-color') || '';
      headings = extractHeadings(html);
      snippet = stripTags(html).slice(0, 2600);

      if (isWebSiteUrlInitial) {
        webProducts = extractStructuredProductsFromHtml(html, cleanUrl);
        const subLinks = discoverProductLinksFromHtml(html, cleanUrl, `${businessName} ${metaDeep?.facebook?.name || ''} ${whatsapp} ${metaDeep?.facebook?.phone || ''}`);
        if (subLinks.length) {
          const subResults = await Promise.all(
            subLinks.map(async (lnk) => {
              const subHtml = await safeFetchHtml(lnk.url, 5000);
              if (!subHtml) return null;
              const nestedCards = extractStructuredProductsFromHtml(subHtml, lnk.url);
              const subH1 = decodeHtmlEntities(
                stripTags((subHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '')
              );
              const subTitle = cleanProductTitle(
                subH1 ||
                lnk.anchor ||
                matchMeta(subHtml, 'property', 'og:title') ||
                decodeHtmlEntities((subHtml.match(/<title[^>]*>([^<]+)<\/title>/i) || [])[1] || '')
              );
              const subDesc = matchMeta(subHtml, 'property', 'og:description') ||
                matchMeta(subHtml, 'name', 'description') ||
                extractParagraphs(subHtml).slice(0, 2).join(' ');
              const subBullets = extractListItems(subHtml).slice(0, 4);
              const subPlain = stripTags(subHtml).slice(0, 1800);
              const subPrice = extractFirstPrice(`${subDesc} ${subPlain}`);
              const pageProduct = (nestedCards.length < 3 && isLikelyProductTitle(subTitle))
                ? {
                    id: slugifyId(subTitle),
                    name: subTitle,
                    summary: truncateWords(subDesc || subPlain, 140),
                    description: truncateWords(subDesc || subPlain, 240),
                    price: subPrice,
                    features: subBullets.length ? subBullets : extractParagraphs(subHtml).slice(0, 3).map((x) => truncateWords(x, 95)),
                    howToOrder: [],
                    benefits: [],
                    ctaUrl: lnk.url,
                    source: 'web_subpage'
                  }
                : null;
              return {
                url: lnk.url,
                pageProduct,
                nestedCards,
                subSnippet: subPlain.slice(0, 500)
              };
            })
          );
          for (const r of subResults) {
            if (!r) continue;
            crawledPagesCount += 1;
            crawledUrls.push(r.url);
            if (r.pageProduct) subpageProducts.push(r.pageProduct);
            for (const nc of r.nestedCards || []) subpageProducts.push(nc);
            if (r.subSnippet) snippet = `${snippet} ${r.subSnippet}`.slice(0, 5200);
          }
        }
      }
    }
  }
  const isWebSiteUrl = Boolean(effectiveWebUrl && !isSocialDomain(effectiveWebUrl));

  const cleanedTitleRaw = title
    .replace(/\(@[^)]+\)/g, '')
    .replace(/[•|·\-–]\s*(Instagram|TikTok|Facebook).*$/i, '')
    .replace(/^(?:iniciar sesi[oó]n|log in|login|sign in|inicio|home)\s*[-–|•:]?\s*/i, '')
    .split(/\s*[|–—]\s*/)[0]
    .trim();
  const cleanedTitle = /^(?:facebook|instagram|tiktok|log in|iniciar sesi[oó]n|error|404|403|access denied)$/i.test(cleanedTitleRaw)
    ? ''
    : cleanedTitleRaw;

  const existingValidName = existingBrand?.name && !['Tu Marca Aquí', 'Mi Marca'].includes(String(existingBrand.name).trim())
    ? String(existingBrand.name).trim()
    : '';
  const cleanUserBusinessName = businessName && !['Tu Marca Aquí', 'Mi Marca'].includes(String(businessName).trim())
    ? String(businessName).trim()
    : '';
  const resolvedName = String(
    cleanUserBusinessName ||
    metaDeep?.facebook?.name ||
    metaDeep?.instagram?.name ||
    existingValidName ||
    cleanedTitle ||
    cleanHandle ||
    'Mi Marca'
  ).slice(0, 44).trim();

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

  const domainDisplay = isWebSiteUrl
    ? effectiveWebUrl.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
    : (existingBrandWeb
      ? existingBrandWeb.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
      : (cleanHandle ? `${platform}.com/${cleanHandle}` : ''));

  const insights = extractDeepInsights({
    name: resolvedName,
    bioText: `${resolvedCategoryLabel} ${metaBioCombined} ${existingDocs.map((d) => d.businessSummary || '').join(' ')}`,
    posts: metaDeep?.posts || [],
    headings,
    fullText: `${snippet}\n${pdfTextCombined.slice(0, 4000)}`
  });

  const existingValidWa = existingBrand?.whatsapp && String(existingBrand.whatsapp).trim() !== '+56 9 0000 0000'
    ? String(existingBrand.whatsapp).trim()
    : '';
  const cleanInputWa = whatsapp && String(whatsapp).trim() !== '+56 9 0000 0000'
    ? String(whatsapp).trim()
    : '';
  const resolvedWhatsapp = String(cleanInputWa || playwrightWhatsapp || metaDeep?.facebook?.phone || pdfDetectedWa || insights.detectedPhone || existingValidWa || '').trim();
  const contextText = `${resolvedName} ${resolvedCategoryLabel} ${metaBioCombined} ${insights.keywords.join(' ')} ${snippet} ${pdfTextCombined.slice(0, 2000)}`.trim();
  const palette = pickPaletteFromContext(contextText, themeColor);

  const pdfSummaryFirst = existingDocs.map((d) => d.businessSummary).find(Boolean) || '';
  const summaryDesc = (metaBioCombined || pdfSummaryFirst)
    ? truncateWords(pdfSummaryFirst && !metaBioCombined ? pdfSummaryFirst : `${metaBioCombined}${pdfSummaryFirst ? ` · ${pdfSummaryFirst}` : ''}`, 220)
    : `Conoce los productos y servicios de ${resolvedName} con atención directa y profesional.`;

  const shortNiche = String(resolvedCategoryLabel || insights.recommendedCategory || 'MARCA AUTOMATIZADA').toUpperCase().slice(0, 28);
  const resolvedLogo = existingBrand?.logoCustom
    ? existingBrand.logoUrl
    : (metaDeep?.instagram?.avatarUrl || metaDeep?.facebook?.avatarUrl || webLogoCandidate || ogImage || existingBrand?.logoUrl || '');

  const postProducts = extractProductsFromMetaPosts(metaDeep?.posts || [], domainDisplay);

  // 5) Síntesis inteligente con IA sobre toda la evidencia de ESTA página (Meta + Playwright + PDFs de esta página)
  let aiSynthesis = null;
  if (useAi) {
    aiSynthesis = await analyzePageWithAI({
      brandName: resolvedName,
      website: domainDisplay,
      whatsapp: resolvedWhatsapp,
      metaDeep,
      crawledPages: pwCrawl?.pages || [],
      pdfDocs: existingDocs,
      existingProducts: Array.isArray(existingBrand?.products) ? existingBrand.products : [],
      fetchImpl
    }).catch(() => null);
  }

  const finalName = String(
    cleanUserBusinessName ||
    metaDeep?.facebook?.name ||
    metaDeep?.instagram?.name ||
    aiSynthesis?.businessName ||
    resolvedName
  ).slice(0, 44).trim();

  const finalDomain = cleanUserBusinessName || domainDisplay
    ? (domainDisplay || aiSynthesis?.website || '')
    : (aiSynthesis?.website || domainDisplay || '');

  const finalWhatsapp = resolvedWhatsapp || aiSynthesis?.whatsapp || '';
  const finalSummary = aiSynthesis?.businessSummary || summaryDesc;
  const finalTone = aiSynthesis?.tone || insights.tone;
  const finalOffers = aiSynthesis?.offers?.length
    ? [...new Set([...aiSynthesis.offers, ...insights.offers])].slice(0, 8)
    : insights.offers;
  const finalHashtags = aiSynthesis?.hashtags?.length
    ? [...new Set([...aiSynthesis.hashtags, ...insights.hashtags])].slice(0, 8)
    : insights.hashtags;
  const finalHighlights = aiSynthesis?.uniqueValueProps?.length
    ? [...new Set([...aiSynthesis.uniqueValueProps, ...insights.highlights])].slice(0, 6)
    : insights.highlights;
  const finalFaqs = aiSynthesis?.faqs?.length ? aiSynthesis.faqs : crawledFaqs;

  const mergedProducts = mergeAndEnrichProducts({
    existingProducts: Array.isArray(existingBrand?.products) ? existingBrand.products : [],
    pdfProducts: aiSynthesis?.products?.length ? [...aiSynthesis.products, ...pdfProducts] : pdfProducts,
    webProducts,
    subpageProducts,
    fbProductsText: metaDeep?.facebook?.productsText || '',
    postProducts,
    resolvedName: finalName,
    domainDisplay: finalDomain,
    summaryDesc: finalSummary,
    whatsapp: finalWhatsapp,
    offers: finalOffers,
    highlights: finalHighlights
  });

  // Si la IA produjo un catálogo completo y limpio (ej. desde PDF + web), priorizar su orden y textos enriquecidos
  const products = (aiSynthesis?.products?.length >= 2)
    ? mergeAndEnrichProducts({
        existingProducts: (Array.isArray(existingBrand?.products) ? existingBrand.products : []).filter((x) => x && x.source === 'manual'),
        pdfProducts: aiSynthesis.products,
        webProducts: [],
        subpageProducts: [],
        fbProductsText: '',
        postProducts: [],
        resolvedName: finalName,
        domainDisplay: finalDomain,
        summaryDesc: finalSummary,
        whatsapp: finalWhatsapp,
        offers: finalOffers,
        highlights: finalHighlights
      })
    : mergedProducts;

  const resolvedAngles = sanitizeContentAngles(contentAngles || existingBrand?.contentAngles);
  const resolvedCustomPrompt = String(contentCustomPrompt || existingBrand?.contentCustomPrompt || '').trim();

  const deepProfile = {
    analyzedAt: new Date().toISOString(),
    crawlEngine,
    aiEngine: aiSynthesis?.analysisEngine || 'none',
    aiModel: aiSynthesis?.aiModel || '',
    sources: [
      ...(metaDeep?.sources || []),
      ...(crawlEngine === 'playwright_deep' ? ['playwright_deep'] : (crawledPagesCount > 0 ? ['web_scrape'] : [])),
      ...(existingDocs.length ? ['pdf_catalog'] : []),
      ...(aiSynthesis ? [aiSynthesis.analysisEngine] : [])
    ],
    discoveredWebsite: isWebSiteUrl ? effectiveWebUrl : (finalDomain ? `https://${finalDomain}` : ''),
    crawledPagesCount,
    crawledUrls: crawledUrls.slice(0, 10),
    faqs: finalFaqs.slice(0, 6),
    pdfDocsCount: existingDocs.length,
    productsCount: products.length,
    facebookName: metaDeep?.facebook?.name || '',
    facebookCategory: metaDeep?.facebook?.category || aiSynthesis?.category || '',
    facebookFollowers: metaDeep?.facebook?.followers || 0,
    instagramUsername: metaDeep?.instagram?.username || '',
    instagramFollowers: metaDeep?.instagram?.followers || 0,
    postsAnalyzed: insights.postsAnalyzed,
    headingsAnalyzed: insights.headingsAnalyzed,
    summary: finalSummary,
    tagline: truncateWords(finalHighlights[0] || finalSummary, 110),
    tone: finalTone,
    keywords: insights.keywords,
    hashtags: finalHashtags,
    offers: finalOffers,
    highlights: finalHighlights,
    recommendedCategory: insights.recommendedCategory,
    recommendedStoryTemplateId: insights.recommendedStoryTemplateId,
    recommendedFeedTemplateId: insights.recommendedFeedTemplateId,
    recentImages: metaDeep?.recentImages || []
  };

  const draftBrand = {
    name: finalName,
    website: finalDomain,
    whatsapp: finalWhatsapp,
    palette,
    deepProfile,
    businessDocs: existingDocs,
    products,
    calendarConfig: existingBrand?.calendarConfig || {},
    contentAngles: resolvedAngles,
    contentCustomPrompt: resolvedCustomPrompt
  };
  const dailyBatch = buildDailyBatchForBrand(draftBrand, 0);
  const topics = dailyBatch ? dailyBatch.storyTopics : [];

  return {
    ok: true,
    analyzed: {
      sourceUrl: effectiveWebUrl || cleanUrl,
      platform: metaDeep?.sources?.length ? metaDeep.sources.join('+') : platform,
      name: finalName,
      description: finalSummary,
      logoUrl: resolvedLogo,
      palette,
      website: finalDomain,
      whatsapp: finalWhatsapp,
      uniqueBadge: `${finalName.toUpperCase()} · ${shortNiche}`,
      shortBadge: insights.recommendedCategory.toUpperCase(),
      pillWin: finalOffers[0] ? `${finalOffers[0]} · Rápido y directo` : 'Rápido · Simple · Sin esperas',
      templateCategory: insights.recommendedCategory,
      storyTemplateId: insights.recommendedStoryTemplateId,
      feedTemplateId: insights.recommendedFeedTemplateId,
      contentAngles: resolvedAngles,
      contentCustomPrompt: resolvedCustomPrompt,
      products,
      deepProfile,
      topics
    }
  };
}

function discoverCandidateWebUrls({ metaDeep = null, sourceUrl = '', platform = 'instagram', handle = '' } = {}) {
  const discovered = extractUrlsFromText([
    metaDeep?.instagram?.website,
    metaDeep?.facebook?.website,
    metaDeep?.instagram?.biography,
    metaDeep?.facebook?.about,
    metaDeep?.facebook?.description,
    ...(metaDeep?.posts || []).slice(0, 12).map((p) => p.text)
  ].filter(Boolean).join('\n'));
  const firstWeb = sourceUrl || metaDeep?.instagram?.website || metaDeep?.facebook?.website || discovered[0] || '';
  const { cleanUrl, cleanHandle } = inferBrandFromTarget({ sourceUrl: firstWeb, platform, handle: handle || metaDeep?.instagram?.username || '' });
  return { cleanUrl, cleanHandle, urls: discovered };
}

module.exports = {
  analyzeConnectedPage,
  fetchConnectedMetaDeepData,
  extractDeepInsights,
  extractStructuredProductsFromHtml,
  extractProductsFromHtml: extractStructuredProductsFromHtml,
  discoverProductLinksFromHtml,
  discoverCandidateWebUrls,
  extractUrlsFromText
};
