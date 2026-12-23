'use strict';

/**
 * Analizador profundo de perfil, sitio web y catálogo real de productos/servicios:
 * 1) Lee en profundidad la Página de Facebook y/o Instagram Profesional conectada por Meta OAuth
 *    (perfil completo, categoría, bio, web, ubicación, seguidores y últimos 15-20 posts/captions).
 * 2) Investiga automáticamente si la página tiene sitio web (campo website de FB/IG, bio, about,
 *    posts recientes o link-in-bio como Linktree/Beacons) y rastrea la portada + subpáginas de
 *    catálogo/servicios/productos/país (ej. /chile/, /servicios, /productos, /tienda, /menu, /planes).
 * 3) Extrae los productos/servicios reales (nombre, descripción, precio, etiquetas, enlace CTA)
 *    vía JSON-LD + tarjetas semánticas HTML + respaldo desde posts sociales si no hay sitio web.
 * 4) Genera 1 tema completo por cada producto identificado para que Trimix hable cada día de un
 *    producto/servicio nuevo en piloto automático.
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

const IGNORED_WEB_HOSTS = /(?:facebook\.com|fb\.com|fb\.me|instagram\.com|instagr\.am|wa\.me|whatsapp\.com|api\.whatsapp\.com|t\.me|telegram\.me|twitter\.com|x\.com|tiktok\.com|youtube\.com|youtu\.be|linkedin\.com|google\.com|maps\.google|goo\.gl|apple\.com|play\.google\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|w3\.org|schema\.org)/i;
const BIO_AGGREGATOR_HOSTS = /(?:linktr\.ee|beacons\.ai|bio\.site|linkr\.bio|taplink\.cc|campsite\.bio|allmylinks\.com|hoo\.be|stan\.store|solo\.to)/i;

const NOISE_PRODUCT_HEADING = /^(?:¿?(?:qué|que)\s+hacemos|¿?(?:cómo|como)\s+funciona|nuestros?\s+(?:servicios?|productos?|planes?|clientes?|equipo|valores?)|servicios?|productos?|cat[áa]logo|contacto|cont[áa]ctanos|preguntas?\s+frecuentes?|faq|testimonios?|rese[ñn]as?|lo\s+que\s+dicen|qu[ií][ée]nes?\s+somos|sobre\s+nosotros|acerca\s+de|iniciar\s+sesi[óo]n|registrarse|mi\s+cuenta|carrito|pol[ií]tica\s+de|t[ée]rminos?\s+y|aviso\s+legal|elige\s+tu\s+servicio|completa\s+el\s+formulario|previsualiza|paga\s+y\s+recibe|paso\s*\d|¿?desde\s+qu[ée]\s+pa[ií]s|selecciona\s+tu\s+pa[ií]s|bienvenido|s[ií]guenos|redes\s+sociales|ubicaci[óo]n|horarios?|suscr[ií]bete|newsletter|blog|noticias|nuevo\s+servicio\s+disponible|somos\s+[úu]nicos|tu\s+documentaci[óo]n\s+lista|documentos?\s+en\s+menos|desde\s+nueva\s+york)/i;

const CATALOG_LINK_KEYWORDS = /(?:servicios?|services?|productos?|products?|cat[aá]logo|catalog|tienda|shop|store|collections?|colecciones?|menu|carta|planes?|plans?|precios?|pricing|tratamientos?|cursos?|propiedades?|proyectos?|soluciones?|categor[ií]as?)/i;
const PRODUCT_DETAIL_PATH = /(?:\/servicios?\/|\/services?\/|\/productos?\/|\/products?\/|\/item\/|\/p\/|\/shop\/|\/tienda\/|\/curso\/|\/tratamiento\/|\/plan\/|\.html$)/i;
const PRODUCT_CTA_VERB = /^(?:solicitar|comprar|pedir|agendar|reservar|cotizar|contratar|editar|generar|ver\s+m[aá]s|ver\s+detalle|ver\s+servicio|ver\s+producto|conocer|a[ñn]adir|agregar|empezar|obtener)/i;

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try { return String.fromCodePoint(parseInt(hex, 16)); } catch { return ' '; }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try { return String.fromCodePoint(parseInt(dec, 10)); } catch { return ' '; }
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
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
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
  while ((m = re.exec(String(html || ''))) && out.length < 24) {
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

function slugify(txt, fallback = 'producto') {
  return String(txt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || fallback;
}

function pickPaletteFromContext(text, themeColor) {
  const low = `${text} ${themeColor}`.toLowerCase();
  if (/belleza|estética|estetic|spa|moda|uñas|ropa|pink|rosa|cosmét|makeup|salon|salón/.test(low)) return 'nycCoral';
  if (/salud|clínica|clinic|dent|médic|medic|eco|natural|nutri|fit/.test(low)) return 'nycTeal';
  if (/tech|ia\b|app|soft|agencia|marketing|creative|saas|startup/.test(low)) return 'nycIndigo';
  if (/legal|inmob|corredora|abogad|finanz|empresa|contab/.test(low)) return 'nycRoyal';
  return 'nycCoral';
}

function normalizeHttpUrl(raw) {
  let s = String(raw || '').trim().replace(/[),.;!?]+$/, '');
  if (!s) return '';
  if (/^(?:mailto:|tel:|javascript:|data:|#)/i.test(s)) return '';
  if (!/^https?:\/\//i.test(s)) {
    if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/[^\s]*)?$/i.test(s)) {
      s = `https://${s}`;
    } else {
      return '';
    }
  }
  try {
    const u = new URL(s);
    if (!['http:', 'https:'].includes(u.protocol)) return '';
    return u.href;
  } catch {
    return '';
  }
}

function resolveUrlSafe(href, baseUrl) {
  const raw = String(href || '').trim();
  if (!raw || /^(?:#|mailto:|tel:|javascript:|data:)/i.test(raw)) return '';
  try {
    const u = new URL(raw, baseUrl);
    if (!['http:', 'https:'].includes(u.protocol)) return '';
    if (/\.(?:css|js|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|pdf|mp4|zip)$/i.test(u.pathname)) return '';
    return u.href;
  } catch {
    return '';
  }
}

function extractUrlsFromText(text) {
  const found = [];
  const raw = String(text || '');
  const re = /(?:https?:\/\/[^\s<>"']+|(?:www\.)?[a-z0-9][a-z0-9-]{1,61}\.(?:cl|com|net|org|io|co|ai|app|store|shop|site|me|es|pe|ar|mx)(?:\/[^\s<>"']*)?)/gi;
  let m;
  while ((m = re.exec(raw))) {
    const norm = normalizeHttpUrl(m[0]);
    if (norm) found.push(norm);
  }
  return [...new Set(found)];
}

/**
 * Descubre URLs de sitio web del negocio desde el input del usuario, campos website de Meta OAuth,
 * bios, about, descripción y últimos posts de Facebook/Instagram.
 */
function discoverCandidateWebUrls({ sourceUrl = '', platform = 'instagram', handle = '', metaDeep = null }) {
  const candidates = [];
  const pushUrl = (raw, priority = 5) => {
    const u = normalizeHttpUrl(raw);
    if (!u) return;
    try {
      const host = new URL(u).hostname.toLowerCase();
      if (IGNORED_WEB_HOSTS.test(host)) return;
      const isBio = BIO_AGGREGATOR_HOSTS.test(host);
      candidates.push({ url: u, host, isBio, priority: isBio ? priority + 1 : priority });
    } catch {}
  };

  if (sourceUrl && !/^@/.test(sourceUrl.trim())) pushUrl(sourceUrl, 1);
  if (metaDeep?.instagram?.website) pushUrl(metaDeep.instagram.website, 2);
  if (metaDeep?.facebook?.website) pushUrl(metaDeep.facebook.website, 2);
  for (const bl of metaDeep?.instagram?.bioLinks || []) pushUrl(bl, 2);

  const textSources = [
    metaDeep?.instagram?.biography,
    metaDeep?.facebook?.about,
    metaDeep?.facebook?.description,
    ...(metaDeep?.posts || []).slice(0, 20).map((p) => p.text)
  ].filter(Boolean);

  for (let i = 0; i < textSources.length; i++) {
    const urls = extractUrlsFromText(textSources[i]);
    for (const u of urls) pushUrl(u, i < 3 ? 3 : 4);
  }

  // Deduplicar conservando mayor prioridad (número menor)
  const seen = new Map();
  for (const c of candidates) {
    const key = c.url.replace(/\/+$/, '').toLowerCase();
    if (!seen.has(key) || c.priority < seen.get(key).priority) {
      seen.set(key, c);
    }
  }
  const ordered = [...seen.values()].sort((a, b) => a.priority - b.priority);
  const cleanHandle = String(handle || metaDeep?.instagram?.username || '').replace(/^@/, '').trim();
  const cleanUrl = ordered[0]?.url || (
    sourceUrl && !/^@/.test(sourceUrl.trim())
      ? normalizeHttpUrl(sourceUrl)
      : ''
  );

  return { cleanUrl, cleanHandle, candidateWebUrls: ordered };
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

async function safeFetchHtml(url, timeoutMs = 8000) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-CL,es;q=0.9,en;q=0.8'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) return null;
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (ct && !ct.includes('text/html') && !ct.includes('application/xhtml')) return null;
    const html = await res.text();
    return { url: res.url || url, html };
  } catch {
    return null;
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
        bioLinks: [],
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

function cleanProductName(raw) {
  return decodeHtmlEntities(String(raw || ''))
    .replace(/^[\p{Emoji}\u2600-\u27BF\uFE0F\s•·\-★☆✦⚡🔥💎📌✅]+/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidProductName(name) {
  const s = cleanProductName(name);
  if (s.length < 3 || s.length > 68) return false;
  if (NOISE_PRODUCT_HEADING.test(s)) return false;
  if (/^\d+$/.test(s)) return false;
  if (/[?¿]$/.test(s)) return false;
  return true;
}

function extractPriceFromText(text) {
  const m = String(text || '').match(/(?:\$\s?\d{1,3}(?:[.,]\d{3})+(?:\s*(?:CLP|USD|COP|MXN|ARS|PEN))?|(?:USD|US\$|EUR|€)\s?\d+(?:[.,]\d{1,2})?)/i);
  return m ? m[0].replace(/\s+/g, ' ').trim() : '';
}

/**
 * Extrae productos/servicios reales desde una página HTML usando:
 *  A) JSON-LD estructurado (Product, Service, Offer, MenuItem, Course, ItemList — Shopify/WooCommerce/Wix/etc.)
 *  B) Bloques semánticos de tarjeta (<h2-h4> + descripción <p> + precio + etiquetas + enlace CTA)
 */
function extractProductsFromHtml(html, pageUrl = '') {
  const products = [];
  const rawHtml = String(html || '');

  // Estrategia A: JSON-LD
  const ldRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch;
  while ((ldMatch = ldRe.exec(rawHtml))) {
    try {
      const parsed = JSON.parse(ldMatch[1]);
      const queue = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (queue.length) {
        const node = queue.shift();
        if (!node || typeof node !== 'object') continue;
        if (Array.isArray(node['@graph'])) queue.push(...node['@graph']);
        if (Array.isArray(node.itemListElement)) queue.push(...node.itemListElement);
        if (node.item && typeof node.item === 'object') queue.push(node.item);
        const typeStr = Array.isArray(node['@type']) ? node['@type'].join(' ') : String(node['@type'] || '');
        if (/(?:Product|Service|Offer|MenuItem|Course)/i.test(typeStr) && node.name) {
          const name = cleanProductName(node.name);
          if (!isValidProductName(name)) continue;
          const offersObj = Array.isArray(node.offers) ? node.offers[0] : node.offers;
          let price = '';
          if (offersObj?.price !== undefined) {
            const cur = offersObj.priceCurrency || '';
            const num = Number(offersObj.price);
            price = Number.isFinite(num)
              ? `$${num.toLocaleString('es-CL')}${cur ? ` ${cur}` : ''}`
              : `${offersObj.price} ${cur}`.trim();
          }
          products.push({
            id: slugify(name),
            name,
            description: truncateWords(decodeHtmlEntities(node.description || ''), 160),
            price,
            badges: [],
            url: resolveUrlSafe(node.url || offersObj?.url || '', pageUrl) || pageUrl,
            ctaLabel: 'VER MÁS AHORA',
            score: 8,
            source: 'web_jsonld'
          });
        }
      }
    } catch {}
  }

  // Estrategia B: Tarjetas semánticas alrededor de <h2>/<h3>/<h4>
  const cleaned = rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');

  const headingRe = /<h([2-4])[^>]*>([\s\S]*?)<\/h\1>/gi;
  const matches = [];
  let hm;
  while ((hm = headingRe.exec(cleaned))) {
    matches.push({ index: hm.index, end: headingRe.lastIndex, inner: hm[2] });
  }

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const name = cleanProductName(stripTags(cur.inner));
    if (!isValidProductName(name)) continue;

    const nextStart = matches[i + 1] ? matches[i + 1].index : cleaned.length;
    const windowEnd = Math.min(nextStart, cur.end + 1450);
    const slice = cleaned.slice(cur.end, windowEnd);

    // Descripción (<p> o primer bloque descriptivo)
    let description = '';
    const pMatches = [...slice.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)];
    for (const pm of pMatches) {
      const txt = stripTags(pm[1]);
      if (txt.length >= 20) {
        description = truncateWords(txt, 165);
        break;
      }
    }

    // Precio
    const sliceText = stripTags(slice);
    const price = extractPriceFromText(sliceText);

    // Badges/etiquetas cortas dentro de <span>
    const badges = [];
    const spanRe = /<span[^>]*>([\s\S]*?)<\/span>/gi;
    let sm;
    while ((sm = spanRe.exec(slice)) && badges.length < 3) {
      const bTxt = stripTags(sm[1]).replace(/^[✓✔★☆•·\s]+/, '').trim();
      if (bTxt.length >= 3 && bTxt.length <= 34 && bTxt.toLowerCase() !== name.toLowerCase() && !/^\$/.test(bTxt)) {
        if (!badges.includes(bTxt)) badges.push(bTxt);
      }
    }

    // Enlace CTA del producto/servicio
    let linkUrl = '';
    let ctaLabel = '';
    const aRe = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let am;
    while ((am = aRe.exec(slice))) {
      const resolved = resolveUrlSafe(am[1], pageUrl);
      const label = stripTags(am[2]);
      if (!resolved) continue;
      if (IGNORED_WEB_HOSTS.test(resolved)) continue;
      linkUrl = resolved;
      if (label.length >= 3 && label.length <= 36) ctaLabel = label.toUpperCase();
      break;
    }

    // Puntaje de confianza para distinguir productos/servicios reales de títulos decorativos
    let score = 0;
    if (price) score += 3;
    if (linkUrl && (PRODUCT_DETAIL_PATH.test(linkUrl) || PRODUCT_CTA_VERB.test(ctaLabel))) score += 3;
    else if (linkUrl) score += 1;
    if (description.length >= 28) score += 2;
    if (badges.length) score += 1;

    if (score >= 4) {
      products.push({
        id: slugify(name),
        name,
        description,
        price,
        badges,
        url: linkUrl || pageUrl,
        ctaLabel: ctaLabel || 'CONOCER MÁS',
        score,
        source: 'web_card'
      });
    }
  }

  return products;
}

/**
 * Selecciona los mejores enlaces internos de catálogo / país / servicios para rastrear.
 */
function pickSubpageLinksToCrawl(html, baseUrl, brandHint = '') {
  const hintLow = String(brandHint || '').toLowerCase();
  const baseObj = (() => { try { return new URL(baseUrl); } catch { return null; } })();
  if (!baseObj) return [];

  const isBioPage = BIO_AGGREGATOR_HOSTS.test(baseObj.hostname);
  const scored = new Map();
  const re = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const resolved = resolveUrlSafe(m[1], baseUrl);
    if (!resolved) continue;
    let u;
    try { u = new URL(resolved); } catch { continue; }
    if (IGNORED_WEB_HOSTS.test(u.hostname)) continue;
    if (u.href.replace(/\/+$/, '') === baseObj.href.replace(/\/+$/, '')) continue;

    const sameOrigin = u.hostname.replace(/^www\./, '') === baseObj.hostname.replace(/^www\./, '');
    if (!sameOrigin && !isBioPage) continue;

    const anchorText = stripTags(m[2]).toLowerCase();
    const pathLow = u.pathname.toLowerCase();
    let score = 0;

    // Coincidencia de país/región con el nombre de la marca (ej: "Preparadores NYC Chile" -> /chile/, excluyendo /colombia/)
    const countries = ['chile', 'colombia', 'mexico', 'peru', 'argentina', 'espana', 'usa', 'ecuador'];
    const matchedCountries = countries.filter((c) => hintLow.includes(c));
    for (const country of countries) {
      const linkHasCountry = pathLow.includes(`/${country}`) || anchorText.includes(country);
      if (!linkHasCountry) continue;
      if (matchedCountries.includes(country)) {
        score += 14;
      } else if (matchedCountries.length > 0) {
        score -= 20;
      }
    }

    // Rutas típicas de catálogo/servicios/productos/tienda/planes
    if (CATALOG_LINK_KEYWORDS.test(pathLow) || CATALOG_LINK_KEYWORDS.test(anchorText)) {
      score += 8;
    }

    // En Linktree / bio.site, seguir el sitio principal del negocio
    if (isBioPage && !sameOrigin) {
      score += 10;
    }

    // Evitar subpáginas legales / login / blog / contacto
    if (/(?:login|register|cart|checkout|privacy|privacidad|terminos|terms|contacto|contact|about|nosotros|blog|wp-admin|faq)/i.test(pathLow)) {
      score -= 10;
    }

    // Evitar páginas individuales si ya hay un directorio padre o priorizar directorios cortos
    const depth = u.pathname.split('/').filter(Boolean).length;
    if (depth === 1) score += 3;
    else if (depth > 3) score -= 2;

    if (score >= 6) {
      const key = u.href.replace(/\/+$/, '');
      if (!scored.has(key) || score > scored.get(key).score) {
        scored.set(key, { url: u.href, score });
      }
    }
  }

  return [...scored.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.url);
}

function deduplicateProducts(list) {
  const byKey = new Map();
  for (const item of list || []) {
    const cleanName = cleanProductName(item?.name);
    if (!isValidProductName(cleanName)) continue;
    const key = cleanName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const prev = byKey.get(key);
    if (!prev || (item.score || 0) > (prev.score || 0) || ((item.description || '').length > (prev.description || '').length)) {
      byKey.set(key, {
        id: item.id || slugify(cleanName),
        name: cleanName,
        description: item.description || prev?.description || '',
        price: item.price || prev?.price || '',
        badges: (Array.isArray(item.badges) && item.badges.length) ? item.badges : (prev?.badges || []),
        url: item.url || prev?.url || '',
        ctaLabel: item.ctaLabel || prev?.ctaLabel || 'CONOCER MÁS',
        score: Math.max(item.score || 0, prev?.score || 0),
        source: item.source || prev?.source || 'web'
      });
    }
  }
  return [...byKey.values()].slice(0, 30);
}

/**
 * Rastrea la web descubierta (portada + hasta 4 subpáginas de catálogo/país/servicios)
 * y extrae el catálogo real de productos/servicios del negocio.
 */
async function crawlWebsiteForProducts({ candidateWebUrls = [], brandHint = '' }) {
  const result = {
    primaryUrl: '',
    crawledUrls: [],
    title: '',
    description: '',
    ogImage: '',
    themeColor: '',
    headings: [],
    snippet: '',
    products: []
  };
  if (!candidateWebUrls.length) return result;

  const rootUrl = candidateWebUrls[0].url;
  const rootPage = await safeFetchHtml(rootUrl, 8000);
  if (!rootPage) return result;

  result.primaryUrl = rootPage.url;
  result.crawledUrls.push(rootPage.url);
  result.title = matchMeta(rootPage.html, 'property', 'og:title') ||
    matchMeta(rootPage.html, 'name', 'twitter:title') ||
    decodeHtmlEntities((rootPage.html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim());
  result.description = matchMeta(rootPage.html, 'property', 'og:description') ||
    matchMeta(rootPage.html, 'name', 'description') || '';
  result.ogImage = matchMeta(rootPage.html, 'property', 'og:image') || '';
  result.themeColor = matchMeta(rootPage.html, 'name', 'theme-color') || '';
  result.headings.push(...extractHeadings(rootPage.html));
  result.snippet = stripTags(rootPage.html).slice(0, 2200);

  const collectedProducts = [...extractProductsFromHtml(rootPage.html, rootPage.url)];

  // Rastrear subpáginas prioritarias (ej. /chile/, /servicios, /productos, /tienda, o web saliente de Linktree)
  const subLinks = pickSubpageLinksToCrawl(rootPage.html, rootPage.url, brandHint);
  if (subLinks.length) {
    const subPages = await Promise.all(subLinks.map((u) => safeFetchHtml(u, 7000)));
    for (const sp of subPages) {
      if (!sp) continue;
      result.crawledUrls.push(sp.url);
      result.headings.push(...extractHeadings(sp.html).slice(0, 12));
      result.snippet = `${result.snippet} ${stripTags(sp.html).slice(0, 1200)}`.slice(0, 4500);
      const subProducts = extractProductsFromHtml(sp.html, sp.url);
      collectedProducts.push(...subProducts);
    }
  }

  result.products = deduplicateProducts(collectedProducts);
  return result;
}

/**
 * Respaldo inteligente para negocios sin sitio web: identifica productos/servicios distintos
 * a partir de las publicaciones reales de Facebook/Instagram.
 */
function extractProductsFromSocialPosts(posts = [], domainDisplay = '') {
  const out = [];
  const seen = new Set();

  for (const p of posts) {
    const rawText = String(p.text || '').trim();
    if (!rawText) continue;
    const lines = rawText
      .split(/\n+/)
      .map((l) => decodeHtmlEntities(l).replace(/https?:\/\/\S+/g, '').replace(/#[\wáéíóúñ]+/gi, '').trim())
      .filter((l) => l.length >= 6);
    if (!lines.length) continue;

    // Primera línea suele ser el título/gancho del post/producto
    let titleCandidate = cleanProductName(lines[0].split(/[—–|:]|\.\s/)[0]);
    if (titleCandidate.length > 52) titleCandidate = truncateWords(titleCandidate, 48);
    if (!isValidProductName(titleCandidate)) continue;

    const key = titleCandidate.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 26);
    if (seen.has(key)) continue;
    seen.add(key);

    const descLine = lines.slice(1).find((l) => l.length >= 22) || lines[0];
    const price = extractPriceFromText(rawText);
    out.push({
      id: slugify(titleCandidate),
      name: titleCandidate,
      description: truncateWords(descLine, 155),
      price,
      badges: p.source ? [p.source === 'instagram' ? 'Instagram' : 'Facebook'] : [],
      url: domainDisplay ? `https://${domainDisplay}` : '',
      ctaLabel: 'CONSULTAR HOY',
      score: price ? 5 : 3,
      source: 'social_post'
    });
    if (out.length >= 12) break;
  }

  return out;
}

/**
 * Extrae insights reales desde el corpus completo (bio, about, posts, captions, productos, web).
 */
function extractDeepInsights({ name, bioText, posts = [], headings = [], fullText = '', products = [] }) {
  const productCorpus = products.map((p) => `${p.name} ${p.description} ${p.price}`).join('\n');
  const corpus = [bioText, productCorpus, ...posts.map((p) => p.text), ...headings, fullText].filter(Boolean).join('\n');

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

  // Frases / servicios destacados priorizando productos reales y posts de Meta
  const candidateLines = [
    ...products.map((p) => (p.description ? `${p.name}: ${p.description}` : p.name)),
    ...posts
      .slice()
      .sort((a, b) => ((b.likes || 0) + (b.comments || 0) * 2) - ((a.likes || 0) + (a.comments || 0) * 2))
      .flatMap((p) => String(p.text || '').split(/\n|[.!?]+/)),
    ...headings.filter((h) => !/pa[ií]s\s+nos\s+visitas|cookies|iniciar\s+sesi[oó]n|men[uú]/i.test(h))
  ]
    .map((l) => decodeHtmlEntities(l).replace(/https?:\/\/\S+/g, '').replace(/#[\wáéíóúñ]+/gi, '').replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 14 && l.length <= 140);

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
  else if (/legal|abogad|asesor|tributar|empresa|corporat|gestión|audit|certificado|documento|liquidaci/.test(low)) tone = 'Ejecutivo, confiable y estructurado';
  else if (/belleza|glow|piel|estética|elegancia|cuidado|exclusiv|lujo/.test(low)) tone = 'Editorial, cercano y sofisticado';
  else if (/software|ia\b|automatiz|app|plataforma|saas|piloto automático|digital/.test(low)) tone = 'Innovador, ágil y tecnológico';
  else if (/oferta|promo|envío|descuento|2x1|delivery|combo|pide hoy/.test(low)) tone = 'Comercial, directo y de alto impacto';

  const rec = recommendTemplatesForContext(`${name} ${bioText} ${productCorpus} ${keywords.join(' ')}`);

  return {
    postsAnalyzed: posts.length,
    headingsAnalyzed: headings.length,
    productsFound: products.length,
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

function splitProductHeadline(name, price = '') {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= 2) {
    return {
      headline: name,
      accent: price ? `desde ${price}` : 'disponible hoy'
    };
  }
  let mid = Math.ceil(words.length / 2);
  if (mid < words.length - 1 && /^(?:de|del|la|el|los|las|y|o|en|con|para|tu|su)$/i.test(words[mid - 1])) {
    mid += 1;
  }
  return {
    headline: words.slice(0, mid).join(' '),
    accent: price ? `${words.slice(mid).join(' ')} · ${price}` : words.slice(mid).join(' ')
  };
}

/**
 * Construye 1 tema dedicado por cada producto/servicio real identificado (para rotación diaria).
 * Si no se detectó ningún producto concreto, cae en 3 temas generales basados en los insights.
 */
function buildProductTopics({ products = [], resolvedName, domainDisplay, summaryDesc, shortNiche, palette, whatsapp, insights }) {
  const paletteCycle = [palette || 'nycCoral', 'nycIndigo', 'nycTeal', 'nycRoyal', 'trimixPink'];

  if (products.length > 0) {
    return products.map((prod, idx) => {
      const { headline, accent } = splitProductHeadline(prod.name, prod.price);
      const desc = prod.description || `Servicio destacado de ${resolvedName}: ${prod.name}.`;
      const b1 = prod.badges?.[0] || 'DESTACADO';
      const b2 = prod.badges?.[1] || (prod.price || 'DISPONIBLE');
      const prodDomain = prod.url
        ? prod.url.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
        : domainDisplay;

      // Dividir descripción larga en beneficios concretos para las 3 tarjetas del flyer
      const descParts = desc.split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.length >= 12);
      const card1Desc = truncateWords(descParts[0] || desc, 62);
      const card2Desc = truncateWords(descParts[1] || (prod.badges?.length ? prod.badges.join(' · ') : `Atención directa y verificada con ${resolvedName}`), 62);
      const card3Desc = prod.price
        ? `Valor ${prod.price} · ${whatsapp ? `WhatsApp ${whatsapp}` : `Pídelo en ${domainDisplay}`}`
        : `Solicítalo directo en ${domainDisplay}`;

      return {
        slug: `producto-${prod.id || idx + 1}`,
        productName: prod.name,
        productPrice: prod.price || '',
        productDescription: desc,
        productUrl: prod.url || `https://${domainDisplay}`,
        productBadges: prod.badges || [],
        tag: `${shortNiche} · ${b1.toUpperCase().slice(0, 18)}`,
        headline: truncateWords(headline, 28),
        accent: truncateWords(accent, 30),
        subQuoteHtml: `<span class="hl">${truncateWords(prod.name, 34)}</span> — ${truncateWords(card1Desc, 82)}`,
        painUser: '@cliente_buscando',
        painMsg: `Necesito ${truncateWords(prod.name, 30)} urgente y en otros lados tardan demasiado.`,
        painPill: 'Demoras, trámites confusos y sin garantía',
        winUser: '@cliente_feliz',
        winMsg: `¡Pedí ${truncateWords(prod.name, 26)} en ${resolvedName} y quedó listo al instante! ✨`,
        panelTitle: truncateWords(prod.name.toUpperCase(), 32),
        ctaLabel: truncateWords(prod.ctaLabel || `SOLICITAR ${prod.name.toUpperCase()}`, 26),
        ctaUrl: prodDomain,
        palette: paletteCycle[idx % paletteCycle.length],
        cards: [
          { icon: '✨', title: truncateWords(prod.name, 28), desc: card1Desc, tag: b1.toUpperCase().slice(0, 10), time: (prod.price || 'HOY').slice(0, 11) },
          { icon: '🛡️', title: truncateWords(prod.badges?.[0] || 'Calidad garantizada', 28), desc: card2Desc, tag: b2.toUpperCase().slice(0, 10), time: 'VERIFICADO' },
          { icon: '📲', title: 'Solicitud rápida', desc: truncateWords(card3Desc, 62), tag: 'ONLINE', time: '24/7' }
        ]
      };
    });
  }

  // Fallback si la página no tiene productos ni publicaciones detectables aún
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
      productName: resolvedName,
      productPrice: insights.offers[0] || '',
      productDescription: h1,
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
      productName: `Servicios ${resolvedName}`,
      productPrice: '',
      productDescription: h2,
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
      productName: `Promoción ${resolvedName}`,
      productPrice: insights.offers[0] || '',
      productDescription: h3,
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

  // 2) Descubrimiento automático de sitios web (campo website + bio + about + posts + link-in-bio)
  const { cleanUrl, cleanHandle, candidateWebUrls } = discoverCandidateWebUrls({
    sourceUrl,
    platform,
    handle,
    metaDeep
  });

  const brandHint = [
    businessName,
    metaDeep?.facebook?.name,
    metaDeep?.instagram?.name,
    metaDeep?.facebook?.address,
    existingBrand?.name
  ].filter(Boolean).join(' ');

  // 3) Rastreo multi-página del sitio web para descubrir catálogo real de productos/servicios
  const webCrawl = await crawlWebsiteForProducts({ candidateWebUrls, brandHint });

  const cleanedTitle = webCrawl.title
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

  const effectiveWebUrl = webCrawl.primaryUrl || cleanUrl;
  const domainDisplay = effectiveWebUrl
    ? effectiveWebUrl.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
    : (cleanHandle ? `${platform}.com/${cleanHandle}` : (existingBrand?.website || 'tumarca.cl'));

  // 4) Combinar productos de la web + respaldo desde posts sociales si la web no tenía catálogo
  let products = webCrawl.products || [];
  if (products.length < 3 && metaDeep?.posts?.length) {
    const socialProducts = extractProductsFromSocialPosts(metaDeep.posts, domainDisplay);
    products = deduplicateProducts([...products, ...socialProducts]);
  }

  const metaBioCombined = [
    metaDeep?.instagram?.biography,
    metaDeep?.facebook?.about,
    metaDeep?.facebook?.description,
    webCrawl.description
  ].filter(Boolean).join(' · ');

  const resolvedCategoryLabel = String(
    niche ||
    metaDeep?.facebook?.category ||
    (metaDeep?.facebook?.categories || []).join(', ') ||
    ''
  ).trim();

  const insights = extractDeepInsights({
    name: resolvedName,
    bioText: `${resolvedCategoryLabel} ${metaBioCombined}`,
    posts: metaDeep?.posts || [],
    headings: webCrawl.headings || [],
    fullText: webCrawl.snippet || '',
    products
  });

  const resolvedWhatsapp = String(whatsapp || metaDeep?.facebook?.phone || insights.detectedPhone || existingBrand?.whatsapp || '').trim();
  const contextText = `${resolvedName} ${resolvedCategoryLabel} ${metaBioCombined} ${products.map((p) => p.name).join(' ')} ${insights.keywords.join(' ')} ${webCrawl.snippet}`.trim();
  const palette = pickPaletteFromContext(contextText, webCrawl.themeColor);

  const summaryDesc = metaBioCombined
    ? truncateWords(metaBioCombined, 150)
    : `Automatiza tus publicaciones y clientes de ${resolvedName} sin esperas.`;

  const shortNiche = String(resolvedCategoryLabel || insights.recommendedCategory || 'MARCA AUTOMATIZADA').toUpperCase().slice(0, 28);
  const resolvedLogo = metaDeep?.instagram?.avatarUrl || metaDeep?.facebook?.avatarUrl || webCrawl.ogImage || '';

  const topics = buildProductTopics({
    products,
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
      ...(webCrawl.crawledUrls.length ? ['web_catalog_crawl'] : [])
    ],
    discoveredWebsite: effectiveWebUrl,
    websitesCrawled: webCrawl.crawledUrls,
    facebookName: metaDeep?.facebook?.name || '',
    facebookCategory: metaDeep?.facebook?.category || '',
    facebookFollowers: metaDeep?.facebook?.followers || 0,
    instagramUsername: metaDeep?.instagram?.username || '',
    instagramFollowers: metaDeep?.instagram?.followers || 0,
    postsAnalyzed: insights.postsAnalyzed,
    headingsAnalyzed: insights.headingsAnalyzed,
    productsFound: products.length,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price || '',
      description: truncateWords(p.description || '', 110),
      url: p.url || '',
      source: p.source || 'web'
    })),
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
      sourceUrl: effectiveWebUrl,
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
      products: deepProfile.products,
      deepProfile,
      topics
    }
  };
}

module.exports = {
  analyzeConnectedPage,
  fetchConnectedMetaDeepData,
  discoverCandidateWebUrls,
  crawlWebsiteForProducts,
  extractProductsFromHtml,
  extractProductsFromSocialPosts,
  extractDeepInsights
};