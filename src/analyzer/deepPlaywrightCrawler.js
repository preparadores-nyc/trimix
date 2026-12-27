'use strict';

/**
 * Crawler profundo con navegador real Playwright Chromium para Trimix:
 * - Navega la web oficial (renderizando React/Next/Shopify/Wix/WooCommerce),
 *   hace scroll para disparar lazy-loading y visita hasta 6 subpáginas internas
 *   clave (/servicios, /productos, /catalogo, /precios, /planes, /nosotros, /chile, etc.).
 * - Inspecciona también URLs públicas de Facebook / Instagram cuando se proveen o cuando
 *   falta contexto desde Graph API (respetando muros de login sin intentar saltarlos).
 * - Extrae HTML renderizado, texto visible completo, tarjetas de productos/servicios,
 *   precios, FAQs, WhatsApp, logotipo y enlaces internos.
 */

const fs = require('node:fs');
const { chromium } = require('playwright-core');

function detectChromiumExecutable() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome'
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

function isSocialDomain(urlStr) {
  return /(?:^https?:\/\/)?(?:www\.|m\.)?(?:facebook\.com|fb\.com|instagram\.com|tiktok\.com)/i.test(String(urlStr || ''));
}

function isLoginWallSnapshot(snap) {
  if (!snap || typeof snap !== 'object') return true;
  const finalUrl = String(snap.finalUrl || '').toLowerCase();
  const title = String(snap.title || '').toLowerCase();
  const text = String(snap.visibleText || '').toLowerCase();
  const isSoc = isSocialDomain(finalUrl);

  if (/\/accounts\/login|\/login\.php|\/checkpoint|\/r\.php|\/auth\/login|\/signin/i.test(finalUrl)) {
    return true;
  }
  if (/^(?:log in|login|iniciar sesi[oó]n|entrar|sign in|sign up|facebook\s*[–\-|]\s*(?:log in|iniciar sesi[oó]n|entra o reg[ií]strate)|instagram)$/i.test(title.trim())) {
    return true;
  }
  if (isSoc) {
    const loginSignals = [
      /log in to facebook|iniciar sesi[oó]n en facebook|entra o reg[ií]strate|create new account|crear cuenta nueva|forgot password|¿olvidaste tu contrase[nñ]a/i.test(text),
      /log in to instagram|iniciar sesi[oó]n en instagram|sign up to see photos|reg[ií]strate para ver fotos|get the instagram app|descarga la app/i.test(text),
      /log in to tiktok|iniciar sesi[oó]n en tiktok/i.test(text),
      /you must log in to continue|debes iniciar sesi[oó]n para continuar/i.test(text)
    ];
    if (loginSignals.some(Boolean)) return true;
    // Página social sin contenido real ni descripción útil
    if (text.length < 120 && !snap.description) return true;
  }
  return false;
}

function normalizeUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    return u.href;
  } catch {
    return '';
  }
}

async function extractLivePageSnapshot(page, url) {
  return page.evaluate((pageUrl) => {
    const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
    const getMeta = (sel) => {
      const el = document.querySelector(sel);
      return clean(el ? el.getAttribute('content') : '');
    };
    const resolveAbs = (href) => {
      if (!href) return '';
      try { return new URL(href, pageUrl).href; } catch { return ''; }
    };

    const title = getMeta('meta[property="og:title"]') || getMeta('meta[name="twitter:title"]') || clean(document.title);
    const description = getMeta('meta[property="og:description"]') || getMeta('meta[name="description"]');
    const ogImage = resolveAbs(getMeta('meta[property="og:image"]'));
    const themeColor = getMeta('meta[name="theme-color"]');

    // Buscar logo real del sitio en header/nav o favicon
    let logoCandidate = '';
    const logoSelectors = [
      'header img[alt*="logo" i]',
      'nav img[alt*="logo" i]',
      'img[class*="logo" i]',
      'img[id*="logo" i]',
      'header a img',
      'nav a img'
    ];
    for (const sel of logoSelectors) {
      const img = document.querySelector(sel);
      const src = img ? (img.currentSrc || img.getAttribute('src') || '') : '';
      if (src && !src.startsWith('data:image/svg') && src.length < 600) {
        logoCandidate = resolveAbs(src);
        break;
      }
    }
    if (!logoCandidate) {
      const iconEl = document.querySelector('link[rel="apple-touch-icon"], link[rel="icon"]');
      if (iconEl?.getAttribute('href')) logoCandidate = resolveAbs(iconEl.getAttribute('href'));
    }

    const headings = [];
    document.querySelectorAll('h1, h2, h3, h4').forEach((el) => {
      const txt = clean(el.innerText || el.textContent);
      if (txt.length >= 4 && txt.length <= 130 && headings.length < 40) {
        headings.push({ level: Number(el.tagName.slice(1)), text: txt });
      }
    });

    // Extraer tarjetas visibles de servicios/productos directamente del DOM renderizado
    const domCards = [];
    const seenCardTitles = new Set();
    const noiseCardRe = /^(?:inicio|home|men[uú]|contacto|cont[aá]ctanos|nosotros|qui[eé]nes somos|sobre nosotros|misi[oó]n|visi[oó]n|valores|iniciar sesi[oó]n|registrarse|crear cuenta|login|mi cuenta|carrito|checkout|privacidad|pol[ií]tica|t[eé]rminos|cookies|preguntas frecuentes|faq|testimonios|rese[nñ]as|opiniones|clientes|paso\s*\d|c[oó]mo funciona|por qu[eé] elegirnos|nuestros servicios|nuestros productos|s[ií]guenos|redes sociales|ubicaci[oó]n|direcci[oó]n|horario|env[ií]anos un mensaje|suscr[ií]bete|newsletter|derechos reservados|copyright)/i;
    const cardContainers = document.querySelectorAll('article, [class*="card" i], [class*="product" i], [class*="service" i], [class*="plan" i], [class*="offer" i], [class*="item" i], [class*="catalog" i]');
    for (const box of cardContainers) {
      if (domCards.length >= 28) break;
      if (box.closest('header, nav, footer, form')) continue;
      const h = box.querySelector('h2, h3, h4, [class*="title" i], [class*="name" i]');
      if (!h) continue;
      const name = clean(h.innerText || h.textContent);
      if (name.length < 4 || name.length > 72) continue;
      if (noiseCardRe.test(name) || /^[¿?]|\?$/.test(name)) continue;
      const key = name.toLowerCase();
      if (seenCardTitles.has(key)) continue;

      const boxText = clean(box.innerText || box.textContent);
      if (boxText.length < 24 || boxText.length > 1400) continue;

      const paragraphs = [];
      box.querySelectorAll('p').forEach((p) => {
        const pt = clean(p.innerText || p.textContent);
        if (pt.length >= 16 && pt.length <= 260 && paragraphs.length < 3) paragraphs.push(pt);
      });
      const bullets = [];
      box.querySelectorAll('li').forEach((li) => {
        const lt = clean(li.innerText || li.textContent);
        if (lt.length >= 8 && lt.length <= 140 && bullets.length < 5) bullets.push(lt);
      });
      const linkEl = box.querySelector('a[href]');
      const href = linkEl ? resolveAbs(linkEl.getAttribute('href')) : pageUrl;
      const priceMatch = boxText.match(/(?:\$\s?\d{1,3}(?:[.,]\d{3})+(?:\s*CLP)?|\d{1,2}%\s*(?:dcto|descuento|off)|2x1|(?:vista\s+previa|env[ií]o|prueba)\s+gratis)/i);
      const price = priceMatch ? clean(priceMatch[0]) : '';

      const desc = paragraphs[0] || bullets.join(' · ') || clean(boxText.replace(name, ''));
      if (/^["“'«]/.test(desc.trim())) continue;
      if (desc.length < 18 && !price && bullets.length < 2) continue;

      seenCardTitles.add(key);
      domCards.push({
        name,
        description: paragraphs.slice(0, 2).join(' ') || desc.slice(0, 240),
        bullets,
        price,
        ctaUrl: href || pageUrl
      });
    }

    // Extraer FAQs visibles
    const faqs = [];
    document.querySelectorAll('details').forEach((d) => {
      const q = clean(d.querySelector('summary')?.innerText);
      const a = clean((d.innerText || '').replace(q, ''));
      if (q.length >= 8 && a.length >= 10 && faqs.length < 8) {
        faqs.push({ q: q.slice(0, 120), a: a.slice(0, 220) });
      }
    });

    // Extraer enlaces internos y externos clave (incluye WhatsApp / redes / web)
    const links = [];
    const externalLinks = [];
    const whatsappLinks = [];
    const seenHref = new Set();
    let curOrigin = '';
    try { curOrigin = new URL(pageUrl).origin; } catch {}

    document.querySelectorAll('a[href]').forEach((a) => {
      const raw = a.getAttribute('href') || '';
      if (!raw || raw.startsWith('#') || raw.startsWith('javascript:')) return;
      const abs = resolveAbs(raw);
      if (!abs || seenHref.has(abs)) return;
      seenHref.add(abs);
      const text = clean(a.innerText || a.textContent || a.getAttribute('aria-label') || '');
      if (/wa\.me|api\.whatsapp\.com|whatsapp\.com\/send/i.test(abs)) {
        whatsappLinks.push(abs);
        return;
      }
      if (abs.startsWith('mailto:') || abs.startsWith('tel:')) {
        externalLinks.push({ url: abs, text });
        return;
      }
      try {
        const u = new URL(abs);
        if (curOrigin && u.origin === curOrigin) {
          if (links.length < 120) links.push({ url: abs, pathname: u.pathname, text });
        } else if (externalLinks.length < 40) {
          externalLinks.push({ url: abs, text });
        }
      } catch {}
    });

    const visibleText = clean(document.body?.innerText || '').slice(0, 9000);
    const html = document.documentElement ? document.documentElement.outerHTML.slice(0, 220000) : '';

    return {
      finalUrl: window.location.href || pageUrl,
      title,
      description,
      ogImage,
      themeColor,
      logoCandidate,
      headings,
      domCards,
      faqs,
      links,
      externalLinks,
      whatsappLinks,
      visibleText,
      html
    };
  }, url);
}

async function navigateAndExtract(context, url, navTimeoutMs = 9500) {
  const page = await context.newPage();
  try {
    await page.route('**/*', (route) => {
      const type = route.request().resourceType();
      const reqUrl = route.request().url();
      if (type === 'media' || type === 'font' || /google-analytics|googletagmanager|doubleclick|hotjar|clarity\.ms|connect\.facebook\.net\/.*fbevents/i.test(reqUrl)) {
        return route.abort();
      }
      return route.continue();
    });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: navTimeoutMs });
    await page.waitForLoadState('networkidle', { timeout: 3200 }).catch(() => {});
    await page.waitForTimeout(450);

    // Scroll progresivo para activar secciones lazy-loaded (SPAs, Shopify, Wix, etc.)
    await page.evaluate(async () => {
      const total = Math.min(document.body?.scrollHeight || 0, 4200);
      if (total > 600) {
        window.scrollTo(0, Math.floor(total * 0.4));
        await new Promise((r) => setTimeout(r, 180));
        window.scrollTo(0, Math.floor(total * 0.85));
        await new Promise((r) => setTimeout(r, 180));
        window.scrollTo(0, 0);
      }
    }).catch(() => {});

    const snap = await extractLivePageSnapshot(page, url);
    return snap;
  } catch {
    return null;
  } finally {
    await page.close().catch(() => {});
  }
}

function scoreInternalLinks(links = [], baseUrl = '', contextHint = '', maxLinks = 6) {
  const lowCtx = String(contextHint || '').toLowerCase();
  const isChileBrand = /chile|\+56|\.cl\b/.test(lowCtx);
  const scored = [];
  const seen = new Set();
  try {
    const u0 = new URL(baseUrl);
    seen.add(`${u0.origin}${u0.pathname}`.replace(/\/+$/, ''));
  } catch {}

  for (const item of links) {
    const raw = item?.url || '';
    if (!raw) continue;
    let abs = '';
    let pathname = '';
    try {
      const u = new URL(raw);
      if (/\.(?:png|jpe?g|webp|svg|gif|pdf|css|js|ico|xml|zip|mp4|mp3)$/i.test(u.pathname)) continue;
      pathname = u.pathname;
      abs = `${u.origin}${u.pathname}`.replace(/\/+$/, '');
      if (!abs || seen.has(abs) || pathname === '/' || pathname === '') continue;
    } catch {
      continue;
    }

    const lowPath = pathname.toLowerCase();
    const anchor = String(item.text || '').trim();
    if (/login|signin|signup|register|privacidad|privacy|terminos|terms|cookie|cart|carrito|checkout|wp-admin|wp-json|account|mi-cuenta|recuperar/i.test(lowPath)) {
      continue;
    }

    const isOtherCountry = /^\/?(?:colombia|mexico|peru|argentina|espana)(?:\/|$)/i.test(lowPath);
    if (isChileBrand && isOtherCountry && !lowCtx.includes(lowPath.replace(/^\/+|\/.*$/g, ''))) {
      continue;
    }

    let score = 0;
    if (/^\/?(?:chile|cl)\/?$/i.test(lowPath) && (isChileBrand || !/colombia|mexico|peru/.test(lowCtx))) {
      score += 12;
    } else if (isOtherCountry && lowCtx.includes(lowPath.replace(/^\/+|\/.*$/g, ''))) {
      score += 10;
    }
    if (/servici|product|catalog|tienda|shop|plan|precio|tarifa|curso|tratamiento|menu|carta|paquete|solucion|documento|liquidaci|carpeta|certificad|edita|hoja|boleta|coleccion|categoria|store|offer|promo/i.test(`${lowPath} ${anchor}`)) {
      score += 6;
    }
    if (/nosotros|about|quienes-somos|empresa|faq|preguntas|como-funciona/i.test(`${lowPath} ${anchor}`)) {
      score += 3;
    }
    if (anchor.length >= 4 && anchor.length <= 56) score += 2;

    if (score >= 3) {
      seen.add(abs);
      scored.push({ url: abs, anchor, score });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, maxLinks);
}

function extractWebsiteFromExternalLinks(externalLinks = []) {
  for (const item of externalLinks) {
    const u = String(item?.url || '');
    if (!/^https?:\/\//i.test(u)) continue;
    if (/facebook\.com|fb\.com|instagram\.com|tiktok\.com|wa\.me|whatsapp\.com|youtube\.com|youtu\.be|google\.com|apple\.com|play\.google|linktr\.ee|l\.facebook\.com|l\.instagram\.com/i.test(u)) {
      // Desenvolver redirección l.facebook.com/l.php?u=... o l.instagram.com/?u=...
      if (/l\.(?:facebook|instagram)\.com/i.test(u)) {
        try {
          const parsed = new URL(u);
          const target = parsed.searchParams.get('u');
          if (target && /^https?:\/\//i.test(target) && !isSocialDomain(target)) return target;
        } catch {}
      }
      continue;
    }
    return u;
  }
  return '';
}

function extractWhatsappFromLinks(whatsappLinks = []) {
  for (const u of whatsappLinks) {
    const m = String(u).match(/(?:wa\.me\/|phone=)(\+?\d{8,15})/i);
    if (m) {
      const digits = m[1].replace(/[^\d]/g, '');
      return digits.startsWith('56') ? `+${digits}` : `+${digits}`;
    }
  }
  return '';
}

/**
 * Ejecuta navegación profunda real con Playwright Chromium sobre la web y/o perfiles públicos.
 */
async function crawlSiteDeepWithPlaywright({
  url = '',
  socialUrls = [],
  contextHint = '',
  maxSubpages = 6,
  timeoutMs = 26000
} = {}) {
  const startTime = Date.now();
  const executablePath = detectChromiumExecutable();
  const targetUrl = normalizeUrl(url);
  const extraSocial = (Array.isArray(socialUrls) ? socialUrls : [])
    .map(normalizeUrl)
    .filter(Boolean);

  if (!targetUrl && !extraSocial.length) {
    return { ok: false, engine: 'none', pages: [], crawledUrls: [] };
  }

  let browser = null;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-blink-features=AutomationControlled'
      ]
    });

    const context = await browser.newContext({
      viewport: { width: 1366, height: 900 },
      locale: 'es-CL',
      timezoneId: 'America/Santiago',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    });

    const pages = [];
    const crawledUrls = [];
    let discoveredWebFromSocial = '';
    let primaryWebSnap = null;

    // 1) Navegar URL principal (puede ser web oficial o página pública de FB/IG)
    if (targetUrl) {
      const firstTimeout = isSocialDomain(targetUrl) ? Math.min(6000, timeoutMs) : Math.min(10000, timeoutMs);
      const snap = await navigateAndExtract(context, targetUrl, firstTimeout);
      if (snap) {
        const isSoc = isSocialDomain(snap.finalUrl || targetUrl);
        if (isSoc) {
          discoveredWebFromSocial = extractWebsiteFromExternalLinks(snap.externalLinks);
        }
        if (!isLoginWallSnapshot(snap)) {
          pages.push({ kind: isSoc ? 'social_public' : 'web_home', url: snap.finalUrl || targetUrl, ...snap });
          crawledUrls.push(snap.finalUrl || targetUrl);
          if (!isSoc) primaryWebSnap = snap;
        }
      }
    }

    // 2) Si la URL inicial era social y descubrimos la web en su bio/enlaces, navegar la web real
    if (!primaryWebSnap && discoveredWebFromSocial && (Date.now() - startTime) < timeoutMs - 5000) {
      const webSnap = await navigateAndExtract(context, discoveredWebFromSocial, 9000);
      if (webSnap && !isLoginWallSnapshot(webSnap)) {
        primaryWebSnap = webSnap;
        pages.push({ kind: 'web_home', url: webSnap.finalUrl || discoveredWebFromSocial, ...webSnap });
        crawledUrls.push(webSnap.finalUrl || discoveredWebFromSocial);
      }
    }

    // 3) Navegar subpáginas internas clave de la web oficial (hasta maxSubpages, en lotes de 2)
    if (primaryWebSnap && (Date.now() - startTime) < timeoutMs - 4000) {
      const subLinks = scoreInternalLinks(
        primaryWebSnap.links || [],
        primaryWebSnap.finalUrl || targetUrl,
        contextHint,
        maxSubpages
      );

      for (let i = 0; i < subLinks.length; i += 2) {
        if ((Date.now() - startTime) >= timeoutMs - 2500) break;
        const batch = subLinks.slice(i, i + 2);
        const batchSnaps = await Promise.all(
          batch.map(async (lnk) => {
            const rem = Math.max(3500, Math.min(8000, timeoutMs - (Date.now() - startTime) - 1000));
            const s = await navigateAndExtract(context, lnk.url, rem);
            return (s && !isLoginWallSnapshot(s)) ? { kind: 'web_subpage', anchor: lnk.anchor, url: s.finalUrl || lnk.url, ...s } : null;
          })
        );
        for (const s of batchSnaps) {
          if (s) {
            pages.push(s);
            crawledUrls.push(s.url);
          }
        }
      }
    }

    // 4) Inspeccionar hasta 1 perfil público social adicional si aporta contexto y queda tiempo (descartando muros de login)
    for (const socUrl of extraSocial.slice(0, 1)) {
      if (crawledUrls.includes(socUrl)) continue;
      if ((Date.now() - startTime) >= timeoutMs - 4000) break;
      const socSnap = await navigateAndExtract(context, socUrl, 7000);
      if (socSnap && !isLoginWallSnapshot(socSnap)) {
        pages.push({ kind: 'social_public', url: socSnap.finalUrl || socUrl, ...socSnap });
        crawledUrls.push(socSnap.finalUrl || socUrl);
      }
    }

    const detectedWhatsapp = pages
      .map((p) => extractWhatsappFromLinks(p.whatsappLinks || []))
      .find(Boolean) || '';

    const logoCandidate = (primaryWebSnap?.logoCandidate) ||
      pages.find((p) => p.kind !== 'social_public' && p.logoCandidate)?.logoCandidate ||
      pages.find((p) => p.kind !== 'social_public' && p.ogImage)?.ogImage ||
      '';

    return {
      ok: pages.length > 0,
      engine: 'playwright_deep',
      primaryWebUrl: primaryWebSnap?.finalUrl || (targetUrl && !isSocialDomain(targetUrl) ? targetUrl : discoveredWebFromSocial) || '',
      pages,
      crawledUrls: [...new Set(crawledUrls)],
      detectedWhatsapp,
      logoCandidate,
      durationMs: Date.now() - startTime
    };
  } catch (err) {
    return {
      ok: false,
      engine: 'playwright_error',
      error: err.message,
      pages: [],
      crawledUrls: []
    };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

module.exports = {
  crawlSiteDeepWithPlaywright,
  detectChromiumExecutable,
  scoreInternalLinks,
  isSocialDomain,
  isLoginWallSnapshot
};
