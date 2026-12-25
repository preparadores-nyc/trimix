'use strict';

/**
 * Motor HTML + CSS + SVG de Plantillas Trimix (100% Gratis vía Playwright/Chromium)
 * Convierte las 18 imágenes de referencia de `flyers plantillas` en plantillas HTML dinámicas
 * de nivel agencia, adaptadas a Historias 9:16 (1080x1920) y Feed 4:5 (1080x1350).
 */

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clampText(str, maxLen) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > Math.floor(maxLen * 0.55) ? cut.slice(0, sp) : cut).trim()}…`;
}

function fitFontSize(text, basePx, minPx, thresholdChars = 14) {
  const len = String(text || '').trim().length;
  if (len <= thresholdChars) return basePx;
  const ratio = thresholdChars / len;
  return Math.max(minPx, Math.round(basePx * Math.pow(ratio, 0.72)));
}

function extractFlyerData({ brand, topic, productOfTheDay = null, format = 'story', slideIndex = 0, logoDataUri = '', customTopic = '' }) {
  const isStory = format !== 'feed';
  const W = 1080;
  const H = isStory ? 1920 : 1350;

  const brandName = clampText(brand?.name || 'Tu Marca', 28);
  const rawWebsite = String(topic?.ctaUrl || productOfTheDay?.ctaUrl || brand?.website || '').trim();
  const website = rawWebsite.replace(/^https?:\/\//i, '').replace(/\/+$/, '') || 'trimix.cl';
  const whatsapp = clampText(brand?.whatsapp || '', 24);
  const price = clampText(productOfTheDay?.price || topic?.productPrice || '', 22);

  let headline = String(topic?.headline || customTopic || productOfTheDay?.name || brandName).trim();
  let accent = String(topic?.accent || '').trim();
  if (!accent && headline.includes(' ')) {
    const words = headline.split(/\s+/);
    const splitAt = Math.max(1, Math.ceil(words.length / 2));
    headline = words.slice(0, splitAt).join(' ');
    accent = words.slice(splitAt).join(' ');
  }
  headline = clampText(headline, 34);
  accent = clampText(accent || (price || 'Disponible hoy'), 34);

  const tag = clampText(
    topic?.tag || (isStory ? `HISTORIA ${slideIndex + 1} DE 3` : 'DESTACADO DEL DÍA'),
    32
  );

  const detail = clampText(
    topic?.detailDescription ||
    productOfTheDay?.description ||
    productOfTheDay?.summary ||
    brand?.deepProfile?.summary ||
    `Descubre ${headline} con la calidad y atención directa de ${brandName}.`,
    isStory ? 130 : 105
  );

  const rawCards = Array.isArray(topic?.cards) && topic.cards.length
    ? topic.cards
    : (Array.isArray(productOfTheDay?.features) && productOfTheDay.features.length
      ? productOfTheDay.features.map((f, idx) => ({ title: `Punto ${idx + 1}`, desc: f }))
      : [
          { title: 'Calidad garantizada', desc: `Respaldo directo de ${brandName}` },
          { title: 'Atención ágil', desc: 'Respuesta rápida y 100% online' },
          { title: 'Listo para ti', desc: price || 'Consulta sin compromiso' }
        ]);

  const bullets = rawCards.slice(0, 3).map((c) => ({
    title: clampText(c.title || '', 30),
    desc: clampText(c.desc || '', 62),
    tag: clampText(c.tag || '', 12)
  }));

  const cta = clampText(topic?.ctaLabel || 'SOLICITAR AHORA', 24);
  const year = String(new Date().getFullYear());
  const dateBadge = new Date().toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' });

  return {
    W,
    H,
    isStory,
    slideIndex,
    brandName,
    website,
    whatsapp,
    price,
    headline,
    accent,
    tag,
    detail,
    bullets,
    cta,
    logoDataUri: String(logoDataUri || '').trim(),
    year,
    dateBadge
  };
}

function renderBrandMark(d, { light = true, size = 54 } = {}) {
  if (d.logoDataUri) {
    return `<div style="display:inline-flex;align-items:center;gap:14px;">
      <img src="${esc(d.logoDataUri)}" alt="${esc(d.brandName)}" style="width:${size}px;height:${size}px;border-radius:14px;object-fit:contain;background:${light ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.06)'};padding:5px;" />
      <span style="font-weight:800;font-size:${Math.round(size * 0.44)}px;letter-spacing:0.06em;text-transform:uppercase;color:${light ? '#ffffff' : '#0f172a'};">${esc(d.brandName)}</span>
    </div>`;
  }
  return `<div style="display:inline-flex;align-items:center;gap:12px;">
    <span style="width:${size}px;height:${size}px;border-radius:14px;background:linear-gradient(135deg,#ec4899,#8b5cf6);color:#fff;font-weight:900;font-size:${Math.round(size * 0.5)}px;display:inline-flex;align-items:center;justify-content:center;">${esc(d.brandName.charAt(0).toUpperCase())}</span>
    <span style="font-weight:800;font-size:${Math.round(size * 0.44)}px;letter-spacing:0.06em;text-transform:uppercase;color:${light ? '#ffffff' : '#0f172a'};">${esc(d.brandName)}</span>
  </div>`;
}

function wrapHtml(d, extraFonts, styles, bodyHtml) {
  const fontUrl = `https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;600;700;800;900&family=Plus+Jakarta+Sans:wght@400;600;700;800&family=Space+Grotesk:wght@400;600;700&${extraFonts ? `${extraFonts}&` : ''}display=swap`;
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="${fontUrl}" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${d.W}px;
    height: ${d.H}px;
    overflow: hidden;
    font-family: "Plus Jakarta Sans", "Montserrat", system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    position: relative;
    width: ${d.W}px;
    height: ${d.H}px;
    overflow: hidden;
  }
  ${styles}
</style>
</head>
<body>
  <div class="canvas">${bodyHtml}</div>
</body>
</html>`;
}

/* ========================================================================= */
/* 1, 2, 3) GLASS NEON TRIO: glass-pink, glass-blue, glass-green             */
/* (Referencia: flyer glass pink.png, flyer glass blue.png, flyer glass gren) */
/* ========================================================================= */
function renderGlassNeon(d, variant) {
  const palettes = {
    'glass-pink': {
      bg: '#041225',
      blobA: '#ff2f87',
      blobB: '#ff5263',
      blobC: '#c2185b',
      ring: '#ff66b2',
      ringGlow: 'rgba(255, 60, 155, 0.85)',
      badgeBg: '#041225',
      badgeText: '#ff62b0',
      ink: '#071528',
      cardBg: 'linear-gradient(145deg, rgba(255,140,200,0.42), rgba(255,58,138,0.22))',
      ctaBg: '#05152b',
      ctaText: '#ffffff',
      ringTop: 'left: 110px; top: ' + (d.isStory ? '220px' : '120px') + ';',
      ringBot: 'right: 95px; bottom: ' + (d.isStory ? '220px' : '115px') + ';'
    },
    'glass-blue': {
      bg: '#031528',
      blobA: '#00d2ff',
      blobB: '#0088ff',
      blobC: '#004ec4',
      ring: '#7ceeff',
      ringGlow: 'rgba(0, 224, 255, 0.88)',
      badgeBg: '#031528',
      badgeText: '#4ce2ff',
      ink: '#04182b',
      cardBg: 'linear-gradient(145deg, rgba(120,232,255,0.42), rgba(0,152,255,0.22))',
      ctaBg: '#031528',
      ctaText: '#ffffff',
      ringTop: 'left: 115px; top: ' + (d.isStory ? '230px' : '125px') + ';',
      ringBot: 'right: 90px; bottom: ' + (d.isStory ? '200px' : '105px') + ';'
    },
    'glass-green': {
      bg: '#031624',
      blobA: '#43f04d',
      blobB: '#28c745',
      blobC: '#0e7c33',
      ring: '#a5ff9c',
      ringGlow: 'rgba(72, 255, 96, 0.88)',
      badgeBg: '#041a22',
      badgeText: '#6eff73',
      ink: '#041b1e',
      cardBg: 'linear-gradient(145deg, rgba(130,255,130,0.42), rgba(40,210,75,0.22))',
      ctaBg: '#041b1e',
      ctaText: '#ffffff',
      ringTop: 'right: 115px; top: ' + (d.isStory ? '235px' : '130px') + ';',
      ringBot: 'left: 85px; bottom: ' + (d.isStory ? '210px' : '115px') + ';'
    }
  };
  const p = palettes[variant] || palettes['glass-pink'];
  const hSize = fitFontSize(d.headline, d.isStory ? 66 : 58, 40, 14);
  const aSize = fitFontSize(d.accent, d.isStory ? 54 : 46, 32, 16);

  const styles = `
    .canvas { background: ${p.bg}; display: flex; align-items: center; justify-content: center; }
    .blobs { position: absolute; inset: 0; pointer-events: none; }
    .neon-ring {
      position: absolute; border-radius: 50%;
      border: 14px solid #ffffff;
      box-shadow: 0 0 22px ${p.ring}, 0 0 65px ${p.ringGlow}, inset 0 0 22px ${p.ringGlow};
      z-index: 4;
    }
    .ring-a { width: ${d.isStory ? 290 : 250}px; height: ${d.isStory ? 290 : 250}px; ${p.ringTop} }
    .ring-b { width: ${d.isStory ? 235 : 210}px; height: ${d.isStory ? 235 : 210}px; ${p.ringBot} }
    .glass-card {
      position: relative; z-index: 3;
      width: 770px;
      min-height: ${d.isStory ? 1360 : 1020}px;
      border-radius: 56px;
      background: ${p.cardBg};
      backdrop-filter: blur(36px) saturate(145%);
      -webkit-backdrop-filter: blur(36px) saturate(145%);
      border: 2.5px solid rgba(255,255,255,0.52);
      box-shadow: 0 40px 100px rgba(0,0,0,0.52), inset 0 2px 18px rgba(255,255,255,0.36);
      padding: ${d.isStory ? '86px 64px 72px' : '58px 56px 52px'};
      display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center;
    }
    .micro-tag {
      font-size: 18px; font-weight: 800; letter-spacing: 0.34em; text-transform: uppercase;
      color: ${p.ink}; opacity: 0.85;
    }
    .headline-pill {
      margin-top: 22px;
      background: ${p.badgeBg};
      color: ${p.badgeText};
      font-family: "Montserrat", sans-serif;
      font-size: ${hSize}px;
      font-weight: 900;
      letter-spacing: 0.03em;
      line-height: 1.08;
      padding: 18px 34px;
      border-radius: 24px;
      text-transform: uppercase;
      max-width: 100%;
    }
    .accent-thin {
      margin-top: 16px;
      font-family: "Montserrat", sans-serif;
      font-size: ${aSize}px;
      font-weight: 300;
      letter-spacing: 0.02em;
      line-height: 1.15;
      color: ${p.ink};
    }
    .dots { margin-top: 18px; font-size: 28px; letter-spacing: 14px; color: ${p.ink}; font-weight: 900; }
    .detail-copy {
      margin-top: 22px; font-size: 25px; line-height: 1.48; font-weight: 600;
      color: ${p.ink}; max-width: 590px;
    }
    .bullets {
      width: 100%; margin-top: ${d.isStory ? 34 : 22}px;
      display: flex; flex-direction: column; gap: 14px; text-align: left;
    }
    .b-row {
      background: rgba(255,255,255,0.36);
      border: 1.5px solid rgba(255,255,255,0.52);
      border-radius: 22px;
      padding: ${d.isStory ? '22px 26px' : '16px 22px'};
      color: ${p.ink};
    }
    .b-row strong { display: block; font-size: 23px; font-weight: 800; }
    .b-row span { display: block; font-size: 19px; font-weight: 500; opacity: 0.88; margin-top: 4px; }
    .cta-box {
      width: 100%; margin-top: ${d.isStory ? 34 : 22}px;
      display: flex; flex-direction: column; align-items: center; gap: 14px;
    }
    .cta-btn {
      background: ${p.ctaBg}; color: ${p.ctaText};
      font-size: 26px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase;
      padding: 22px 46px; border-radius: 999px;
      box-shadow: 0 16px 36px rgba(0,0,0,0.28);
    }
    .foot-meta { font-size: 20px; font-weight: 700; color: ${p.ink}; opacity: 0.9; }
  `;

  const body = `
    <svg class="blobs" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <defs>
        <radialGradient id="g1" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stop-color="${p.blobA}" />
          <stop offset="55%" stop-color="${p.blobB}" />
          <stop offset="100%" stop-color="${p.blobC}" />
        </radialGradient>
        <radialGradient id="g2" cx="65%" cy="65%" r="65%">
          <stop offset="0%" stop-color="${p.blobB}" />
          <stop offset="100%" stop-color="${p.blobC}" />
        </radialGradient>
      </defs>
      <path d="M120,${Math.round(d.H * 0.28)} C-40,${Math.round(d.H * 0.42)} 20,${Math.round(d.H * 0.72)} 280,${Math.round(d.H * 0.78)} C560,${Math.round(d.H * 0.86)} 860,${Math.round(d.H * 0.74)} 960,${Math.round(d.H * 0.56)} C1060,${Math.round(d.H * 0.36)} 940,${Math.round(d.H * 0.16)} 700,${Math.round(d.H * 0.17)} C460,${Math.round(d.H * 0.18)} 260,${Math.round(d.H * 0.14)} 120,${Math.round(d.H * 0.28)} Z" fill="url(#g1)" opacity="0.96"/>
      <ellipse cx="${Math.round(d.W * 0.62)}" cy="${Math.round(d.H * 0.68)}" rx="390" ry="300" fill="url(#g2)" opacity="0.88"/>
      <circle cx="${Math.round(d.W * 0.35)}" cy="${Math.round(d.H * 0.82)}" r="210" fill="${p.blobA}" opacity="0.72"/>
    </svg>

    <div class="neon-ring ring-a"></div>
    <div class="neon-ring ring-b"></div>

    <div class="glass-card">
      <div>${renderBrandMark(d, { light: false, size: 52 })}</div>
      <div style="width:100%;margin-top:${d.isStory ? 28 : 16}px;">
        <div class="micro-tag">· ${esc(d.tag)} ·</div>
        <div class="headline-pill">${esc(d.headline)}</div>
        <div class="accent-thin">${esc(d.accent)}</div>
        <div class="dots">•••</div>
        <p class="detail-copy">${esc(d.detail)}</p>
      </div>
      <div class="bullets">
        ${d.bullets.map((b) => `<div class="b-row"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
      <div class="cta-box">
        <div class="cta-btn">${esc(d.cta)}${d.price ? ` · ${esc(d.price)}` : ''}</div>
        <div class="foot-meta">${esc(d.website)}${d.whatsapp ? ` · ${esc(d.whatsapp)}` : ''}</div>
      </div>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 4) GLASS 3D BLUSH (Referencia: flyer glass 2.png)                         */
/* ========================================================================= */
function renderGlassPink3D(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 74 : 64, 44, 12);
  const aSize = fitFontSize(d.accent, d.isStory ? 44 : 38, 28, 18);
  const styles = `
    .canvas {
      background: radial-gradient(circle at 28% 20%, #ffd0d9 0%, #ffb5d5 44%, #f472c4 85%, #d946a8 100%);
      display: flex; align-items: center; justify-content: center;
    }
    .shapes { position: absolute; inset: 0; }
    .frost-panel {
      position: relative; z-index: 3;
      width: 720px; min-height: ${d.isStory ? 1320 : 1000}px;
      border-radius: 46px;
      background: linear-gradient(155deg, rgba(255,245,252,0.52) 0%, rgba(255,190,230,0.28) 100%);
      backdrop-filter: blur(30px) saturate(140%);
      -webkit-backdrop-filter: blur(30px) saturate(140%);
      border: 3px solid rgba(255,255,255,0.72);
      box-shadow: 0 36px 90px rgba(157, 23, 77, 0.28), inset 0 3px 24px rgba(255,255,255,0.68);
      padding: ${d.isStory ? '84px 58px 66px' : '56px 50px 48px'};
      display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center;
    }
    .h1 {
      font-family: "Montserrat", sans-serif; font-size: ${hSize}px; font-weight: 900;
      text-transform: uppercase; color: #ffffff; line-height: 1.03; letter-spacing: -0.02em;
      text-shadow: 0 6px 24px rgba(157,23,77,0.34);
    }
    .h2 {
      margin-top: 12px; font-family: "Montserrat", sans-serif; font-size: ${aSize}px; font-weight: 800;
      text-transform: uppercase; color: rgba(255,255,255,0.95); letter-spacing: 0.04em;
      text-shadow: 0 4px 16px rgba(157,23,77,0.25);
    }
    .detail { margin-top: 22px; font-size: 24px; line-height: 1.5; color: #581236; font-weight: 600; max-width: 560px; }
    .cards { width: 100%; display: flex; flex-direction: column; gap: 14px; margin-top: 24px; text-align: left; }
    .c-item {
      background: rgba(255,255,255,0.52); border: 1.5px solid rgba(255,255,255,0.8);
      border-radius: 22px; padding: ${d.isStory ? '22px 24px' : '16px 20px'}; color: #4a0e2e;
    }
    .c-item strong { display: block; font-size: 22px; font-weight: 800; }
    .c-item span { display: block; font-size: 18px; opacity: 0.85; margin-top: 4px; }
    .pill-cta {
      margin-top: 26px; padding: 20px 48px; border-radius: 999px;
      background: rgba(255,255,255,0.44); border: 2px solid rgba(255,255,255,0.85);
      color: #ffffff; font-size: 26px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase;
      text-shadow: 0 3px 12px rgba(157,23,77,0.35);
      box-shadow: 0 14px 30px rgba(157,23,77,0.22);
    }
    .foot { margin-top: 14px; font-size: 20px; font-weight: 700; color: #6d1843; }
  `;
  const body = `
    <svg class="shapes" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <defs>
        <radialGradient id="p3a" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#f5c6e0"/><stop offset="55%" stop-color="#a8648f"/><stop offset="100%" stop-color="#581c5c"/>
        </radialGradient>
        <radialGradient id="p3b" cx="30%" cy="28%" r="70%">
          <stop offset="0%" stop-color="#f48fb1"/><stop offset="55%" stop-color="#c2185b"/><stop offset="100%" stop-color="#56003a"/>
        </radialGradient>
        <radialGradient id="p3c" cx="40%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#ffd1dc"/><stop offset="60%" stop-color="#d85b8e"/><stop offset="100%" stop-color="#801348"/>
        </radialGradient>
        <filter id="softBlur"><feGaussianBlur stdDeviation="8"/></filter>
      </defs>
      <ellipse cx="220" cy="60" rx="260" ry="200" fill="url(#p3a)"/>
      <ellipse cx="940" cy="70" rx="280" ry="170" transform="rotate(24 940 70)" fill="url(#p3a)"/>
      <path d="M-60,${Math.round(d.H * 0.42)} C140,${Math.round(d.H * 0.24)} 220,${Math.round(d.H * 0.42)} 60,${Math.round(d.H * 0.56)} C-40,${Math.round(d.H * 0.65)} -90,${Math.round(d.H * 0.54)} -60,${Math.round(d.H * 0.42)} Z" fill="url(#p3b)"/>
      <path d="M1140,${Math.round(d.H * 0.34)} C900,${Math.round(d.H * 0.36)} 920,${Math.round(d.H * 0.58)} 740,${Math.round(d.H * 0.62)} C640,${Math.round(d.H * 0.65)} 740,${Math.round(d.H * 0.76)} 940,${Math.round(d.H * 0.66)} C1080,${Math.round(d.H * 0.58)} 1180,${Math.round(d.H * 0.52)} 1140,${Math.round(d.H * 0.34)} Z" fill="url(#p3b)"/>
      <circle cx="230" cy="${Math.round(d.H * 0.80)}" r="240" fill="url(#p3b)"/>
      <ellipse cx="930" cy="${Math.round(d.H * 0.94)}" rx="280" ry="190" fill="url(#p3c)"/>
    </svg>
    <div class="frost-panel">
      <div>${renderBrandMark(d, { light: false, size: 50 })}</div>
      <div style="width:100%;">
        <div class="h1">${esc(d.headline)}</div>
        <div class="h2">${esc(d.accent)}</div>
        <p class="detail">${esc(d.detail)}</p>
      </div>
      <div class="cards">
        ${d.bullets.map((b) => `<div class="c-item"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
      <div style="display:flex;flex-direction:column;align-items:center;">
        <svg width="120" height="44" viewBox="0 0 120 44" fill="none" style="opacity:.88;margin-bottom:10px;">
          <path d="M18 36 C26 10, 94 10, 102 36" stroke="#fff" stroke-width="2.5"/>
          <line x1="20" y1="14" x2="100" y2="14" stroke="#fff" stroke-width="2"/>
          <circle cx="20" cy="14" r="5" fill="#fff"/><circle cx="60" cy="14" r="6" fill="#fff"/><circle cx="100" cy="14" r="5" fill="#fff"/>
          <circle cx="18" cy="36" r="5" stroke="#fff" stroke-width="2.5"/><circle cx="102" cy="36" r="5" stroke="#fff" stroke-width="2.5"/>
        </svg>
        <div class="pill-cta">${esc(d.cta)}</div>
        <div class="foot">${esc(d.website)}${d.whatsapp ? ` · ${esc(d.whatsapp)}` : ''}</div>
      </div>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 5) GLASS OBSIDIAN SHIELD (Referencia: flyer glass black.png)              */
/* ========================================================================= */
function renderGlassBlack(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 66 : 56, 40, 14);
  const styles = `
    .canvas {
      background: #030406;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '130px 70px 120px' : '74px 64px 66px'};
      color: #ffffff;
    }
    .grid-lines {
      position: absolute; left: 0; top: 0; width: 420px; height: 55%;
      background-image: repeating-linear-gradient(90deg, rgba(148,163,184,0.16) 0 1px, transparent 1px 28px);
      mask-image: linear-gradient(180deg, rgba(0,0,0,0.8), transparent);
      -webkit-mask-image: linear-gradient(180deg, rgba(0,0,0,0.8), transparent);
    }
    .side-aura {
      position: absolute; right: -120px; top: -80px; bottom: -80px; width: 380px;
      background: linear-gradient(180deg, #6d28d9 0%, #3b2d80 35%, #ca8a04 68%, #451a03 100%);
      filter: blur(80px); opacity: 0.9;
    }
    .head { position: relative; z-index: 3; text-align: center; }
    .sub-k { font-size: 20px; letter-spacing: 0.28em; text-transform: uppercase; color: #cbd5e1; font-weight: 600; }
    .main-t { margin-top: 12px; font-family: "Montserrat", sans-serif; font-size: ${hSize}px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; line-height: 1.08; }
    .shield-wrap {
      position: relative; z-index: 3; width: 790px;
      min-height: ${d.isStory ? 1160 : 880}px;
      border-radius: 76px 76px 395px 395px;
      background:
        radial-gradient(circle at 86% 8%, rgba(251,191,36,0.62) 0%, transparent 34%),
        radial-gradient(circle at 22% 84%, rgba(245,158,11,0.58) 0%, transparent 34%),
        radial-gradient(circle at 46% 96%, rgba(99,102,241,0.72) 0%, transparent 38%),
        linear-gradient(160deg, rgba(255,255,255,0.22) 0%, rgba(30,32,40,0.55) 48%, rgba(15,17,24,0.82) 100%);
      backdrop-filter: blur(32px);
      border: 3px solid rgba(255,255,255,0.34);
      box-shadow: 0 38px 90px rgba(0,0,0,0.85), inset 0 8px 30px rgba(255,255,255,0.28);
      padding: ${d.isStory ? '86px 78px 150px' : '56px 68px 110px'};
      display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center;
    }
    .accent-gold { font-size: 38px; font-weight: 800; color: #fde68a; line-height: 1.18; }
    .detail-dark { margin-top: 18px; font-size: 24px; line-height: 1.5; color: #e2e8f0; max-width: 580px; }
    .rows { width: 100%; display: flex; flex-direction: column; gap: 14px; margin-top: 24px; text-align: left; }
    .row {
      background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.16);
      border-radius: 18px; padding: ${d.isStory ? '22px 26px' : '16px 22px'};
    }
    .row strong { display: block; font-size: 22px; color: #ffffff; }
    .row span { display: block; font-size: 18px; color: #cbd5e1; margin-top: 4px; }
    .cta-dark {
      margin-top: 24px; padding: 20px 44px; border-radius: 999px;
      background: linear-gradient(90deg, #f59e0b, #fbbf24); color: #09090b;
      font-size: 24px; font-weight: 900; letter-spacing: 0.06em; text-transform: uppercase;
    }
    .foot-bar {
      position: relative; z-index: 3; width: 760px; padding: 18px 30px;
      border-radius: 999px; border: 1.5px solid rgba(255,255,255,0.28);
      display: flex; justify-content: space-between; align-items: center; font-size: 20px; color: #e2e8f0;
    }
  `;
  const body = `
    <div class="grid-lines"></div>
    <div class="side-aura"></div>
    <div class="head">
      <div class="sub-k">${esc(d.brandName)} · ${esc(d.tag)}</div>
      <div class="main-t">${esc(d.headline)}</div>
    </div>
    <div class="shield-wrap">
      <div>
        <div class="accent-gold">${esc(d.accent)}</div>
        <p class="detail-dark">${esc(d.detail)}</p>
      </div>
      <div class="rows">
        ${d.bullets.map((b) => `<div class="row"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
      <div class="cta-dark">${esc(d.cta)}${d.price ? ` · ${esc(d.price)}` : ''}</div>
    </div>
    <div class="foot-bar">
      <strong>${esc(d.website)}</strong>
      <span>${esc(d.whatsapp || d.brandName)}</span>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 6) GLASS FROST METAL (Referencia: flyer glass grey.png)                   */
/* ========================================================================= */
function renderGlassGrey(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 82 : 70, 48, 12);
  const styles = `
    .canvas {
      background: linear-gradient(155deg, #d7ecff 0%, #7da4cb 34%, #1e3b68 68%, #07142e 100%);
      display: flex; align-items: center; justify-content: center;
    }
    .geo { position: absolute; inset: 0; }
    .frost-sq {
      position: relative; z-index: 3;
      width: 820px; min-height: ${d.isStory ? 1320 : 1010}px;
      border-radius: 52px;
      background: linear-gradient(145deg, rgba(255,255,255,0.22) 0%, rgba(15,35,66,0.34) 100%);
      backdrop-filter: blur(36px) saturate(120%);
      -webkit-backdrop-filter: blur(36px) saturate(120%);
      border: 2px solid rgba(255,255,255,0.52);
      box-shadow: 0 38px 90px rgba(3, 14, 34, 0.5);
      padding: ${d.isStory ? '82px 66px 72px' : '56px 56px 50px'};
      color: #ffffff;
      display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center;
    }
    .kicker { font-size: 24px; font-weight: 600; color: rgba(255,255,255,0.88); }
    .big { margin-top: 16px; font-size: ${hSize}px; font-weight: 800; line-height: 1.05; letter-spacing: -0.025em; }
    .outline-pill {
      margin-top: 26px; padding: 16px 42px; border-radius: 999px;
      border: 2.5px solid rgba(255,255,255,0.82); font-size: 28px; font-weight: 600; color: #ffffff;
    }
    .detail-g { margin-top: 24px; font-size: 24px; line-height: 1.5; color: rgba(255,255,255,0.92); max-width: 640px; }
    .grid-b { width: 100%; display: flex; flex-direction: column; gap: 14px; margin-top: 26px; text-align: left; }
    .gb {
      background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.28);
      border-radius: 20px; padding: ${d.isStory ? '22px 26px' : '16px 22px'};
    }
    .gb strong { display: block; font-size: 22px; color: #fff; }
    .gb span { display: block; font-size: 18px; color: #dbeafe; margin-top: 4px; }
    .bottom-pill {
      margin-top: 26px; display: inline-flex; align-items: center; gap: 14px; font-size: 22px; font-weight: 600;
    }
    .bottom-pill b { background: #ffffff; color: #0b1f3f; padding: 8px 18px; border-radius: 999px; font-weight: 800; }
  `;
  const body = `
    <svg class="geo" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="met1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#eaf5ff"/><stop offset="45%" stop-color="#365c8c"/><stop offset="100%" stop-color="#08152b"/>
        </linearGradient>
        <linearGradient id="met2" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#071329"/><stop offset="55%" stop-color="#2b4f82"/><stop offset="100%" stop-color="#d8ecff"/>
        </linearGradient>
      </defs>
      <ellipse cx="170" cy="240" rx="220" ry="120" transform="rotate(42 170 240)" fill="url(#met1)"/>
      <polygon points="880,120 1090,620 820,1220 560,720" fill="url(#met2)"/>
      <circle cx="210" cy="${d.H - 220}" r="250" fill="url(#met1)"/>
    </svg>
    <div class="frost-sq">
      <div>${renderBrandMark(d, { light: true, size: 50 })}</div>
      <div style="width:100%;">
        <div class="kicker">${esc(d.tag)}</div>
        <div class="big">${esc(d.headline)}</div>
        <div class="outline-pill">${esc(d.accent)}</div>
        <p class="detail-g">${esc(d.detail)}</p>
      </div>
      <div class="grid-b">
        ${d.bullets.map((b) => `<div class="gb"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
      <div class="bottom-pill">
        <b>${esc(d.cta)}</b>
        <span>${esc(d.website)}${d.whatsapp ? ` · ${esc(d.whatsapp)}` : ''}</span>
      </div>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 7) GLASS RUBY FRAME (Referencia: flyer glass red.png)                     */
/* ========================================================================= */
function renderGlassRed(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 66 : 56, 40, 14);
  const styles = `
    .canvas {
      background: radial-gradient(circle at 46% 52%, #b50643 0%, #660024 52%, #360013 100%);
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '130px 64px 120px' : '70px 60px 62px'};
      color: #ffffff;
    }
    .bg-svg { position: absolute; inset: 0; }
    .top-hd { position: relative; z-index: 3; text-align: center; }
    .top-hd small { display: block; font-size: 20px; letter-spacing: 0.24em; text-transform: uppercase; color: #fecdd3; font-weight: 700; }
    .top-hd h1 { margin-top: 10px; font-family: "Montserrat", sans-serif; font-size: ${hSize}px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.04em; line-height: 1.06; }
    .ruby-glass {
      position: relative; z-index: 3; width: 780px; min-height: ${d.isStory ? 1240 : 940}px;
      background: linear-gradient(155deg, rgba(255,180,205,0.24) 0%, rgba(120,0,42,0.34) 100%);
      backdrop-filter: blur(28px);
      border: 4px solid rgba(255,220,232,0.58);
      border-radius: 54px;
      box-shadow: 0 34px 90px rgba(40,0,14,0.65), inset 0 0 38px rgba(255,175,205,0.24);
      padding: ${d.isStory ? '78px 60px 68px' : '52px 54px 48px'};
      display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center;
    }
    .accent-r { font-size: 42px; font-weight: 800; color: #ffe4e6; line-height: 1.15; }
    .detail-r { margin-top: 18px; font-size: 24px; line-height: 1.5; color: #fff1f2; opacity: 0.94; max-width: 600px; }
    .list-r { width: 100%; display: flex; flex-direction: column; gap: 14px; margin-top: 24px; text-align: left; }
    .item-r {
      background: rgba(255,255,255,0.12); border: 1.5px solid rgba(255,228,236,0.32);
      border-radius: 20px; padding: ${d.isStory ? '22px 26px' : '16px 22px'};
    }
    .item-r strong { display: block; font-size: 22px; color: #fff; }
    .item-r span { display: block; font-size: 18px; color: #fecdd3; margin-top: 4px; }
    .cta-r {
      margin-top: 24px; background: #ffffff; color: #881337;
      font-size: 25px; font-weight: 900; padding: 20px 48px; border-radius: 999px;
      text-transform: uppercase; letter-spacing: 0.05em;
    }
    .foot-r { margin-top: 14px; font-size: 20px; color: #fecdd3; font-weight: 600; }
  `;
  const body = `
    <svg class="bg-svg" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <defs>
        <radialGradient id="rb1" cx="40%" cy="40%" r="60%">
          <stop offset="0%" stop-color="#ff4d94"/><stop offset="65%" stop-color="#d8004f"/><stop offset="100%" stop-color="#5a0020" stop-opacity="0"/>
        </radialGradient>
        <filter id="rbBlur"><feGaussianBlur stdDeviation="20"/></filter>
      </defs>
      <circle cx="880" cy="${d.isStory ? 440 : 280}" r="175" fill="url(#rb1)" filter="url(#rbBlur)"/>
      <circle cx="190" cy="${d.H - (d.isStory ? 330 : 220)}" r="185" fill="url(#rb1)" filter="url(#rbBlur)"/>
    </svg>
    <div class="top-hd">
      <small>${esc(d.brandName)} · ${esc(d.tag)}</small>
      <h1>${esc(d.headline)}</h1>
    </div>
    <div class="ruby-glass">
      <div>${renderBrandMark(d, { light: true, size: 48 })}</div>
      <div>
        <div class="accent-r">${esc(d.accent)}</div>
        <p class="detail-r">${esc(d.detail)}</p>
      </div>
      <div class="list-r">
        ${d.bullets.map((b) => `<div class="item-r"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
      <div>
        <div class="cta-r">${esc(d.cta)}${d.price ? ` · ${esc(d.price)}` : ''}</div>
        <div class="foot-r">${esc(d.website)}${d.whatsapp ? ` · ${esc(d.whatsapp)}` : ''}</div>
      </div>
    </div>
    <div style="height:8px;"></div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 8) ABSTRACT 3D COIL (Referencia: abstract-3d-poster-template/9745865.jpg) */
/* ========================================================================= */
function renderAbstract3DCoil(d) {
  const word = clampText(d.headline.split(' ')[0] || d.brandName, 11).toUpperCase();
  const stackSize = fitFontSize(word, 128, 86, 8);
  const styles = `
    .canvas {
      background:
        radial-gradient(circle at 12% 76%, rgba(217, 70, 239, 0.56) 0%, transparent 45%),
        radial-gradient(circle at 86% 18%, rgba(124, 58, 237, 0.42) 0%, transparent 44%),
        linear-gradient(160deg, #1b033c 0%, #37076b 55%, #190236 100%);
      color: #ffffff;
      padding: ${d.isStory ? '110px 76px 110px' : '64px 72px 62px'};
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .ed-top { text-align: center; position: relative; z-index: 4; }
    .ed-top-title { font-size: 24px; font-weight: 800; letter-spacing: 0.55em; text-transform: uppercase; padding-bottom: 14px; border-bottom: 1.5px solid rgba(255,255,255,0.45); }
    .ed-top-sub { margin-top: 12px; font-size: 16px; letter-spacing: 0.45em; text-transform: uppercase; opacity: 0.85; }
    .center-stage { position: relative; flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; margin: 18px 0; }
    .side-txt { position: absolute; top: 50%; font-size: 17px; font-weight: 700; letter-spacing: 0.24em; text-transform: uppercase; opacity: 0.8; }
    .side-l { left: -66px; transform: translateY(-50%) rotate(-90deg); }
    .side-r { right: -66px; transform: translateY(-50%) rotate(90deg); }
    .stack-words {
      position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; line-height: 0.92;
      font-family: "Montserrat", sans-serif; font-weight: 900; font-size: ${stackSize}px; letter-spacing: 0.04em;
    }
    .w-solid { color: #ffffff; }
    .w-out { color: transparent; -webkit-text-stroke: 2px rgba(255,255,255,0.62); }
    .coil-svg { position: absolute; z-index: 2; width: ${d.isStory ? 640 : 500}px; height: auto; filter: drop-shadow(0 28px 46px rgba(10,0,28,0.68)); pointer-events: none; }
    .info-overlay {
      position: relative; z-index: 4; width: 100%; margin-top: ${d.isStory ? 40 : 20}px;
      background: rgba(15, 4, 36, 0.72); backdrop-filter: blur(16px);
      border: 1.5px solid rgba(255,255,255,0.24); border-radius: 26px;
      padding: ${d.isStory ? '30px 36px' : '22px 28px'}; text-align: center;
    }
    .info-overlay h2 { font-size: 38px; font-weight: 900; line-height: 1.12; }
    .info-overlay p { margin-top: 10px; font-size: 21px; color: #e9d5ff; line-height: 1.45; }
    .chips { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; margin-top: 16px; }
    .chip { background: rgba(255,255,255,0.14); border: 1px solid rgba(255,255,255,0.28); padding: 9px 18px; border-radius: 999px; font-size: 18px; font-weight: 700; }
    .ed-foot { position: relative; z-index: 4; text-align: center; }
    .ed-foot-brand { font-size: 22px; font-weight: 800; letter-spacing: 0.34em; text-transform: uppercase; padding-bottom: 14px; border-bottom: 1.5px solid rgba(255,255,255,0.45); }
    .ed-foot-meta { margin-top: 14px; font-size: 20px; color: #e9d5ff; display: flex; justify-content: space-between; align-items: center; }
  `;
  const body = `
    <div class="ed-top">
      <div class="ed-top-title">${esc(d.brandName)}</div>
      <div class="ed-top-sub">${esc(d.tag)} · ${esc(d.year)}</div>
    </div>
    <div class="center-stage">
      <div class="side-txt side-l">${esc(d.website)}</div>
      <div class="side-txt side-r">${esc(d.price || d.dateBadge)}</div>
      <div class="stack-words">
        <span class="w-solid">${esc(word)}</span>
        <span class="w-out">${esc(word)}</span>
        <span class="w-solid">${esc(word)}</span>
        <span class="w-out">${esc(word)}</span>
        <span class="w-solid">${esc(word)}</span>
        ${d.isStory ? `<span class="w-out">${esc(word)}</span><span class="w-solid">${esc(word)}</span>` : ''}
      </div>
      <svg class="coil-svg" viewBox="0 0 500 620" fill="none">
        <defs>
          <linearGradient id="cA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#00e5ff"/><stop offset="45%" stop-color="#7c3aed"/><stop offset="100%" stop-color="#ec4899"/>
          </linearGradient>
          <linearGradient id="cB" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#22d3ee"/><stop offset="50%" stop-color="#34d399"/><stop offset="100%" stop-color="#a855f7"/>
          </linearGradient>
          <linearGradient id="cC" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#a3e635"/><stop offset="50%" stop-color="#f43f5e"/><stop offset="100%" stop-color="#facc15"/>
          </linearGradient>
        </defs>
        <path d="M135 120 C135 45, 365 45, 365 130 C365 215, 110 210, 110 305 C110 400, 390 385, 390 480 C390 565, 185 570, 185 520" stroke="url(#cA)" stroke-width="110" stroke-linecap="round"/>
        <path d="M140 245 C220 185, 380 230, 360 320 C340 405, 125 385, 145 480" stroke="url(#cB)" stroke-width="96" stroke-linecap="round" opacity="0.92"/>
        <path d="M145 450 C175 370, 390 390, 370 500 C355 570, 220 580, 210 535" stroke="url(#cC)" stroke-width="92" stroke-linecap="round"/>
        <path d="M62 82 L72 52 L82 82 L112 92 L82 102 L72 132 L62 102 L32 92 Z" fill="#ffffff"/>
        <path d="M430 535 L437 512 L444 535 L467 542 L444 549 L437 572 L430 549 L407 542 Z" fill="#ffffff"/>
      </svg>
      <div class="info-overlay">
        <h2>${esc(d.headline)} · ${esc(d.accent)}</h2>
        <p>${esc(d.detail)}</p>
        <div class="chips">
          ${d.bullets.map((b) => `<span class="chip">${esc(b.title)}</span>`).join('')}
        </div>
      </div>
    </div>
    <div class="ed-foot">
      <div class="ed-foot-brand">${esc(d.cta)}${d.price ? ` · ${esc(d.price)}` : ''}</div>
      <div class="ed-foot-meta">
        <span>${esc(d.website)}</span>
        <span>${esc(d.whatsapp || d.brandName)}</span>
      </div>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 9) FLUID AQUA 3D (Referencia: flyer 1.png)                                */
/* ========================================================================= */
function renderFluidAqua3D(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 96 : 80, 54, 12);
  const styles = `
    .canvas {
      background: linear-gradient(125deg, #2196ff 0%, #26c6da 48%, #2ce07a 100%);
      color: #ffffff;
      padding: ${d.isStory ? '120px 72px 110px' : '72px 64px 64px'};
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .tube-bg { position: absolute; inset: 0; }
    .top-bar { position: relative; z-index: 3; display: flex; justify-content: space-between; align-items: center; }
    .top-tag { font-size: 24px; font-weight: 300; letter-spacing: 0.16em; opacity: 0.9; }
    .hero-block { position: relative; z-index: 3; margin: auto 0; }
    .big-w {
      font-family: "Montserrat", sans-serif; font-size: ${hSize}px; font-weight: 900; line-height: 0.98;
      letter-spacing: -0.03em; text-shadow: 0 14px 36px rgba(0, 75, 120, 0.28);
    }
    .sub-w { margin-top: 18px; font-size: 40px; font-weight: 800; color: #e0ffef; }
    .desc-w { margin-top: 20px; font-size: 25px; line-height: 1.5; max-width: 780px; font-weight: 600; }
    .cards-aq { position: relative; z-index: 3; display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 30px; }
    .card-aq {
      background: rgba(255,255,255,0.18); backdrop-filter: blur(18px);
      border: 1.5px solid rgba(255,255,255,0.45); border-radius: 24px; padding: 24px;
    }
    .card-aq strong { display: block; font-size: 21px; font-weight: 800; }
    .card-aq span { display: block; font-size: 17px; opacity: 0.92; margin-top: 6px; line-height: 1.4; }
    .foot-aq {
      position: relative; z-index: 3; display: flex; justify-content: space-between; align-items: center; gap: 16px;
      margin-top: 28px;
    }
    .cta-aq {
      background: #ffffff; color: #0b4f6c; font-size: 25px; font-weight: 900; padding: 20px 42px;
      border-radius: 999px; box-shadow: 0 18px 38px rgba(0,65,95,0.22); text-transform: uppercase;
    }
    .meta-aq { text-align: right; font-size: 22px; font-weight: 700; }
  `;
  const body = `
    <svg class="tube-bg" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="aqTube" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#3bf4ff"/><stop offset="48%" stop-color="#1976ff"/><stop offset="100%" stop-color="#1fe066"/>
        </linearGradient>
        <radialGradient id="aqBall" cx="32%" cy="28%" r="68%">
          <stop offset="0%" stop-color="#6ff7ff"/><stop offset="60%" stop-color="#1d85ff"/><stop offset="100%" stop-color="#1250a8"/>
        </radialGradient>
        <filter id="aqShadow"><feDropShadow dx="14" dy="26" stdDeviation="24" flood-color="#065f46" flood-opacity="0.34"/></filter>
      </defs>
      <path d="M180,${Math.round(d.H * 0.25)} C180,${Math.round(d.H * 0.65)} 310,${Math.round(d.H * 0.72)} 340,${Math.round(d.H * 0.42)} C370,${Math.round(d.H * 0.16)} 520,${Math.round(d.H * 0.20)} 500,${Math.round(d.H * 0.56)} C480,${Math.round(d.H * 0.84)} 760,${Math.round(d.H * 0.82)} 840,${Math.round(d.H * 0.58)} C910,${Math.round(d.H * 0.40)} 740,${Math.round(d.H * 0.36)} 780,${Math.round(d.H * 0.24)}" stroke="url(#aqTube)" stroke-width="190" stroke-linecap="round" fill="none" filter="url(#aqShadow)"/>
      <circle cx="90" cy="${Math.round(d.H * 0.38)}" r="66" fill="url(#aqBall)"/>
      <circle cx="940" cy="${Math.round(d.H * 0.46)}" r="72" fill="url(#aqBall)"/>
      <circle cx="340" cy="${Math.round(d.H * 0.84)}" r="46" fill="url(#aqBall)"/>
    </svg>
    <div class="top-bar">
      ${renderBrandMark(d, { light: true, size: 54 })}
      <div class="top-tag">${esc(d.tag)}</div>
    </div>
    <div class="hero-block">
      <div class="big-w">${esc(d.headline)}</div>
      <div class="sub-w">${esc(d.accent)}${d.price ? ` · ${esc(d.price)}` : ''}</div>
      <p class="desc-w">${esc(d.detail)}</p>
      <div class="cards-aq">
        ${d.bullets.map((b) => `<div class="card-aq"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
    </div>
    <div class="foot-aq">
      <div class="cta-aq">${esc(d.cta)}</div>
      <div class="meta-aq">${esc(d.website)}<br/>${esc(d.whatsapp || d.brandName)}</div>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 10) VISUAL ENERGY Y2K (Referencia: flyer trimix.png)                      */
/* ========================================================================= */
function renderTrimixY2K(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 96 : 82, 54, 10);
  const styles = `
    .canvas {
      background: linear-gradient(180deg, #2e67ff 0%, #5b8cff 34%, #c4d7ff 70%, #f5f8ff 100%);
      padding: ${d.isStory ? '96px 64px 96px' : '54px 58px 54px'};
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .y2k-top { position: relative; z-index: 4; display: flex; justify-content: space-between; align-items: flex-start; color: #ffffff; }
    .y2k-micro { font-size: 16px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.92; }
    .y2k-title {
      position: relative; z-index: 4; margin-top: 12px; color: #ffffff;
      font-family: "Syne", "Montserrat", sans-serif; font-size: ${hSize}px; font-weight: 800;
      line-height: 0.98; letter-spacing: -0.02em; text-transform: uppercase;
    }
    .capsule-word {
      display: inline-flex; align-items: center; gap: 14px; margin-top: 10px;
    }
    .neon-pill {
      display: inline-block; height: ${Math.round(hSize * 0.62)}px; width: 240px; border-radius: 999px;
      background: linear-gradient(90deg, #ff2ea6 0%, #8b5cf6 35%, #a3e635 68%, #ffffff 100%);
      padding: 12px; vertical-align: middle;
    }
    .neon-pill-in { width: 100%; height: 100%; border-radius: 999px; background: #2e67ff; }
    .url-bar {
      position: relative; z-index: 4; margin-top: 18px; display: inline-flex; align-items: center;
      border: 2px solid rgba(255,255,255,0.85); border-radius: 999px; padding: 10px 26px;
      color: #ffffff; font-size: 20px; font-weight: 700; width: fit-content;
    }
    .stage-y2k { position: relative; flex: 1; display: flex; align-items: center; justify-content: center; margin: 16px 0; }
    .y2k-shapes { position: absolute; inset: -30px; width: calc(100% + 60px); height: calc(100% + 60px); }
    .y2k-card {
      position: relative; z-index: 4; width: 100%; max-width: 820px;
      background: rgba(255,255,255,0.88); backdrop-filter: blur(20px);
      border: 2.5px solid #ffffff; border-radius: 34px;
      padding: ${d.isStory ? '38px 42px' : '26px 32px'};
      box-shadow: 0 28px 64px rgba(37, 99, 235, 0.22);
      color: #0f172a;
    }
    .y2k-card h3 { font-size: 32px; font-weight: 900; color: #1d4ed8; }
    .y2k-card p { margin-top: 10px; font-size: 22px; line-height: 1.48; color: #334155; }
    .y2k-list { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 20px; }
    .y2k-li { background: #eff6ff; border-radius: 18px; padding: 16px; }
    .y2k-li strong { display: block; font-size: 19px; color: #1e3a8a; }
    .y2k-li span { display: block; font-size: 16px; color: #475569; margin-top: 4px; }
    .y2k-foot { position: relative; z-index: 4; display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; }
    .y2k-foot-big {
      font-family: "Syne", "Montserrat", sans-serif; font-size: ${d.isStory ? 44 : 38}px; font-weight: 800;
      color: #2563eb; line-height: 1.06; text-transform: uppercase; max-width: 660px;
    }
    .y2k-cta {
      background: linear-gradient(120deg, #ec4899, #8b5cf6); color: #ffffff;
      font-size: 24px; font-weight: 900; padding: 20px 36px; border-radius: 999px;
      text-transform: uppercase; white-space: nowrap;
      box-shadow: 0 16px 34px rgba(236,72,153,0.34);
    }
  `;
  const body = `
    <div>
      <div class="y2k-top">
        <div class="y2k-micro">${esc(d.brandName)}</div>
        <div class="y2k-micro">${esc(d.tag)}</div>
        <div class="y2k-micro">${esc(d.year)}</div>
      </div>
      <div class="y2k-title">${esc(d.headline)}</div>
      <div class="capsule-word">
        <span class="neon-pill"><span class="neon-pill-in" style="display:block;"></span></span>
        <span class="y2k-title" style="margin:0;font-size:${Math.round(hSize * 0.72)}px;">${esc(d.accent)}</span>
      </div>
      <div class="url-bar">Visita: ${esc(d.website)}${d.whatsapp ? ` · ${esc(d.whatsapp)}` : ''}</div>
    </div>
    <div class="stage-y2k">
      <svg class="y2k-shapes" viewBox="0 0 960 660" fill="none">
        <defs>
          <radialGradient id="yPink" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#ff85d0"/><stop offset="65%" stop-color="#ec4899"/><stop offset="100%" stop-color="#9d174d"/></radialGradient>
          <radialGradient id="yPurp" cx="30%" cy="30%" r="70%"><stop offset="0%" stop-color="#c4b5fd"/><stop offset="60%" stop-color="#6d28d9"/><stop offset="100%" stop-color="#2e1065"/></radialGradient>
          <radialGradient id="yLime" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#d9f99d"/><stop offset="65%" stop-color="#65a30d"/><stop offset="100%" stop-color="#365314"/></radialGradient>
        </defs>
        <circle cx="130" cy="90" r="68" stroke="url(#yPink)" stroke-width="46"/>
        <circle cx="800" cy="115" r="105" fill="url(#yPink)"/>
        <circle cx="860" cy="390" r="52" stroke="url(#yLime)" stroke-width="34"/>
        <circle cx="170" cy="545" r="115" fill="url(#yPurp)"/>
        <circle cx="810" cy="560" r="44" stroke="url(#yPink)" stroke-width="28"/>
        <path d="M90 310 L112 240 L134 310 L204 332 L134 354 L112 424 L90 354 L20 332 Z" fill="#ffffff" opacity="0.9"/>
        <path d="M845 250 L862 200 L879 250 L929 267 L879 284 L862 334 L845 284 L795 267 Z" fill="#ffffff" opacity="0.9"/>
      </svg>
      <div class="y2k-card">
        <h3>${esc(d.price ? `${d.price} · ${d.brandName}` : d.brandName)}</h3>
        <p>${esc(d.detail)}</p>
        <div class="y2k-list">
          ${d.bullets.map((b) => `<div class="y2k-li"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
        </div>
      </div>
    </div>
    <div class="y2k-foot">
      <div class="y2k-foot-big">${esc(d.accent)}<br/>${esc(d.brandName)}</div>
      <div class="y2k-cta">${esc(d.cta)}</div>
    </div>
  `;
  return wrapHtml(d, 'family=Syne:wght@700;800', styles, body);
}

/* ========================================================================= */
/* 11) CHROME 3D ATELIER (Referencia: flyer 3d faces.png)                    */
/* ========================================================================= */
function renderChrome3DPink(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 92 : 76, 52, 12);
  const styles = `
    .canvas {
      background: linear-gradient(155deg, #d946ef 0%, #ff3d9a 45%, #ff6b6b 78%, #312e81 100%);
      color: #ffffff;
      padding: ${d.isStory ? '96px 68px 92px' : '58px 62px 54px'};
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .chrome-wave { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: 52%; z-index: 1; }
    .top-rule {
      position: relative; z-index: 3; display: flex; align-items: center; gap: 22px;
      font-size: 24px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase;
    }
    .rule-line { flex: 1; height: 3px; background: rgba(255,255,255,0.85); }
    .title-area { position: relative; z-index: 3; text-align: center; margin-top: 20px; }
    .title-area h1 {
      font-family: "Space Grotesk", "Montserrat", sans-serif; font-size: ${hSize}px; font-weight: 800;
      line-height: 1.02; text-transform: uppercase; letter-spacing: 0.02em;
    }
    .mid-rule {
      position: relative; z-index: 3; display: flex; align-items: center; gap: 22px; margin-top: 24px;
      font-size: 32px; font-weight: 900;
    }
    .glass-box-ch {
      position: relative; z-index: 3; margin: auto 0;
      background: rgba(15, 12, 34, 0.56); backdrop-filter: blur(22px);
      border: 1.5px solid rgba(255,255,255,0.36); border-radius: 30px;
      padding: ${d.isStory ? '36px 40px' : '26px 32px'};
    }
    .glass-box-ch p { font-size: 24px; line-height: 1.5; color: #f8fafc; }
    .ch-bullets { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 20px; }
    .ch-b { background: rgba(255,255,255,0.12); border-radius: 18px; padding: 18px; }
    .ch-b strong { display: block; font-size: 20px; color: #ffffff; }
    .ch-b span { display: block; font-size: 16px; color: #f1f5f9; opacity: 0.88; margin-top: 4px; }
    .bot-rule {
      position: relative; z-index: 3; display: flex; justify-content: space-between; align-items: flex-end;
      padding-bottom: 18px; border-bottom: 3px solid #ffffff; font-size: 24px; font-weight: 700;
    }
  `;
  const body = `
    <svg class="chrome-wave" viewBox="0 0 1080 960" preserveAspectRatio="none">
      <defs>
        <linearGradient id="chr1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f8fafc"/><stop offset="28%" stop-color="#8b5cf6"/><stop offset="56%" stop-color="#06b6d4"/><stop offset="82%" stop-color="#312e81"/><stop offset="100%" stop-color="#f472b6"/>
        </linearGradient>
        <linearGradient id="chr2" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ffffff"/><stop offset="35%" stop-color="#94a3b8"/><stop offset="70%" stop-color="#4c1d95"/><stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
      </defs>
      <path d="M0,260 C240,60 440,340 700,120 C880,-30 980,140 1080,180 L1080,960 L0,960 Z" fill="url(#chr1)"/>
      <path d="M0,480 C300,260 540,620 820,380 C940,280 1020,360 1080,410 L1080,960 L0,960 Z" fill="url(#chr2)" opacity="0.72"/>
      <ellipse cx="420" cy="480" rx="220" ry="150" fill="url(#chr1)" opacity="0.65"/>
    </svg>
    <div>
      <div class="top-rule">
        <span>${esc(d.brandName)}</span>
        <span class="rule-line"></span>
        <span>${esc(d.year)}</span>
      </div>
      <div class="title-area">
        <h1>${esc(d.headline)}<br/>${esc(d.accent)}</h1>
      </div>
      <div class="mid-rule">
        <span>${esc(d.price || d.dateBadge)}</span>
        <span class="rule-line"></span>
        <span>${esc(d.cta)}</span>
      </div>
    </div>
    <div class="glass-box-ch">
      <p>${esc(d.detail)}</p>
      <div class="ch-bullets">
        ${d.bullets.map((b) => `<div class="ch-b"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
    </div>
    <div class="bot-rule">
      <span>${esc(d.whatsapp || d.tag)}</span>
      <span style="text-align:right;"><small style="display:block;font-size:18px;opacity:.85;">Más info</small>${esc(d.website)}</span>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 12) LIQUID NEON PROMO (Referencia: gradient-black-friday.../8038199.jpg)  */
/* ========================================================================= */
function renderLiquidNeonPromo(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 96 : 82, 54, 11);
  const aSize = fitFontSize(d.accent, d.isStory ? 96 : 82, 54, 11);
  const styles = `
    .canvas {
      background: linear-gradient(160deg, #1b0340 0%, #2a075e 52%, #180238 100%);
      color: #ffffff;
      padding: ${d.isStory ? '115px 76px 115px' : '68px 68px 64px'};
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .meta-svg { position: absolute; inset: 0; }
    .top-st { position: relative; z-index: 3; }
    .hero-bf { position: relative; z-index: 3; max-width: 720px; }
    .bf-k { font-size: 28px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #e9d5ff; }
    .bf-h1 { margin-top: 8px; font-family: "Montserrat", sans-serif; font-size: ${hSize}px; font-weight: 900; line-height: 0.98; text-transform: uppercase; color: #ffffff; }
    .bf-h2 {
      font-family: "Montserrat", sans-serif; font-size: ${aSize}px; font-weight: 900; line-height: 1.02; text-transform: uppercase;
      background: linear-gradient(90deg, #00f0ff 0%, #818cf8 45%, #ff2cd1 100%);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .bf-pill {
      display: inline-block; margin-top: 22px; padding: 14px 36px; border-radius: 999px;
      border: 3px solid #ffffff; font-size: 28px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase;
    }
    .bf-cards {
      position: relative; z-index: 3; margin-top: 30px; display: flex; flex-direction: column; gap: 14px; max-width: 720px;
    }
    .bf-c {
      background: rgba(255,255,255,0.08); backdrop-filter: blur(16px);
      border: 1.5px solid rgba(196,181,253,0.3); border-radius: 20px; padding: ${d.isStory ? '22px 26px' : '16px 22px'};
    }
    .bf-c strong { display: block; font-size: 22px; color: #ffffff; }
    .bf-c span { display: block; font-size: 18px; color: #ddd6fe; margin-top: 4px; }
    .bf-foot { position: relative; z-index: 3; max-width: 640px; }
    .bf-foot p { font-size: 21px; line-height: 1.5; color: #e9d5ff; }
    .bf-foot strong { display: block; margin-top: 14px; font-size: 24px; color: #ffffff; }
  `;
  const body = `
    <svg class="meta-svg" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <defs>
        <radialGradient id="mb1" cx="30%" cy="28%" r="72%">
          <stop offset="0%" stop-color="#ffffff"/><stop offset="40%" stop-color="#d8b4fe"/><stop offset="76%" stop-color="#67e8f9"/><stop offset="100%" stop-color="#7c3aed"/>
        </radialGradient>
        <radialGradient id="mb2" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#f5d0fe"/><stop offset="48%" stop-color="#818cf8"/><stop offset="100%" stop-color="#38bdf8"/>
        </radialGradient>
      </defs>
      <path d="M710,160 C830,100 980,220 930,360 C890,470 1010,560 960,670 C900,790 740,720 740,590 C740,480 610,430 620,300 C630,210 650,190 710,160 Z" fill="url(#mb1)"/>
      <circle cx="980" cy="110" r="145" fill="url(#mb2)"/>
      <circle cx="920" cy="${Math.round(d.H * 0.62)}" r="150" fill="url(#mb1)" opacity="0.92"/>
      <ellipse cx="80" cy="${Math.round(d.H * 0.66)}" rx="150" ry="170" fill="url(#mb2)" opacity="0.88"/>
      <circle cx="770" cy="${Math.round(d.H * 0.86)}" r="210" fill="url(#mb1)" opacity="0.85"/>
      <circle cx="320" cy="${Math.round(d.H * 0.16)}" r="54" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>
      <circle cx="940" cy="${Math.round(d.H * 0.80)}" r="62" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>
    </svg>
    <div class="top-st">${renderBrandMark(d, { light: true, size: 52 })}</div>
    <div class="hero-bf">
      <div class="bf-k">${esc(d.tag)}</div>
      <div class="bf-h1">${esc(d.headline)}</div>
      <div class="bf-h2">${esc(d.accent)}</div>
      <div class="bf-pill">${esc(d.price ? `${d.cta} · ${d.price}` : d.cta)}</div>
      <div class="bf-cards">
        ${d.bullets.map((b) => `<div class="bf-c"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
    </div>
    <div class="bf-foot">
      <p>${esc(d.detail)}</p>
      <strong>${esc(d.website)}${d.whatsapp ? ` · ${esc(d.whatsapp)}` : ''}</strong>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 13) SUPER SALE LIGHTNING (Referencia: flyer super sale.png)               */
/* ========================================================================= */
function renderSuperSaleBolt(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 104 : 88, 56, 9);
  const aSize = fitFontSize(d.accent, d.isStory ? 96 : 82, 52, 10);
  const styles = `
    .canvas {
      background:
        repeating-conic-gradient(from 0deg at 50% 50%, #3b0a7a 0deg 10deg, #4b1296 10deg 20deg);
      color: #ffffff;
      padding: ${d.isStory ? '130px 64px 120px' : '76px 60px 70px'};
      display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center;
    }
    .bolt-svg { position: absolute; inset: 0; }
    .z3 { position: relative; z-index: 3; width: 100%; display: flex; flex-direction: column; align-items: center; }
    .k-sale { font-size: 28px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: #fef08a; }
    .ribbon {
      margin-top: 18px;
      background: linear-gradient(90deg, #ff9900 0%, #ff5e00 100%);
      padding: 16px 48px;
      transform: skewX(-10deg);
      box-shadow: 0 18px 40px rgba(0,0,0,0.42);
      max-width: 94%;
    }
    .ribbon span {
      display: block; transform: skewX(10deg);
      font-family: "Montserrat", sans-serif; font-weight: 900; text-transform: uppercase; line-height: 1.02;
    }
    .r1 span { font-size: ${hSize}px; }
    .r2 span { font-size: ${aSize}px; }
    .r3 { padding: 14px 40px; margin-top: 20px; }
    .r3 span { font-size: 40px; letter-spacing: 0.04em; }
    .sale-cards {
      margin-top: ${d.isStory ? 44 : 26}px; width: 88%; display: flex; flex-direction: column; gap: 14px; text-align: left;
    }
    .sc {
      background: rgba(24, 5, 58, 0.72); border: 2px solid rgba(255, 165, 0, 0.55);
      border-radius: 20px; padding: ${d.isStory ? '22px 26px' : '15px 22px'};
    }
    .sc strong { display: block; font-size: 22px; color: #fde047; }
    .sc span { display: block; font-size: 18px; color: #f3e8ff; margin-top: 4px; }
    .foot-sale { font-size: 23px; font-weight: 800; color: #ffffff; text-shadow: 0 3px 12px rgba(0,0,0,0.5); }
  `;
  const body = `
    <svg class="bolt-svg" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="boltOr" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#ff8c00"/><stop offset="100%" stop-color="#ff5500"/></linearGradient>
        <linearGradient id="boltPu" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#9333ea"/><stop offset="100%" stop-color="#4c1d95"/></linearGradient>
      </defs>
      <path d="M0,0 L1080,0 L1080,140 C860,60 660,120 420,160 L520,40 L180,160 L0,110 Z" fill="url(#boltOr)"/>
      <path d="M0,${d.H} L1080,${d.H} L1080,${d.H - 130} C820,${d.H - 60} 580,${d.H - 120} 360,${d.H - 150} L480,${d.H - 40} L160,${d.H - 140} L0,${d.H - 95} Z" fill="url(#boltOr)"/>
      <path d="M0,130 Q300,30 560,120 L480,210 Q820,80 1080,180" stroke="url(#boltPu)" stroke-width="58" fill="none"/>
      <path d="M0,${d.H - 120} Q320,${d.H - 40} 610,${d.H - 160} L530,${d.H - 220} Q840,${d.H - 90} 1080,${d.H - 170}" stroke="url(#boltPu)" stroke-width="58" fill="none"/>
      <polygon points="180,240 245,320 200,300 175,355" fill="#ff7a00"/>
      <polygon points="880,260 940,210 915,310 895,270" fill="#ff7a00"/>
      <ellipse cx="950" cy="${Math.round(d.H * 0.56)}" rx="115" ry="42" transform="rotate(28 950 ${Math.round(d.H * 0.56)})" fill="#38bdf8"/>
      <ellipse cx="140" cy="${Math.round(d.H * 0.72)}" rx="100" ry="38" transform="rotate(-30 140 ${Math.round(d.H * 0.72)})" fill="#fb923c"/>
    </svg>
    <div class="z3">${renderBrandMark(d, { light: true, size: 52 })}</div>
    <div class="z3">
      <div class="k-sale">${esc(d.tag)}</div>
      <div class="ribbon r1"><span>${esc(d.headline)}</span></div>
      <div class="ribbon r2"><span>${esc(d.accent)}</span></div>
      <div class="ribbon r3"><span>${esc(d.price || d.cta)}</span></div>
      <div class="sale-cards">
        ${d.bullets.map((b) => `<div class="sc"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
    </div>
    <div class="z3">
      <div class="foot-sale">${esc(d.website)}${d.whatsapp ? ` · ${esc(d.whatsapp)}` : ''}</div>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 14) ULTIMATE SALE ORBIT (Referencia: modern-gradient-sale-banner.../2307) */
/* ========================================================================= */
function renderUltimateSaleNeon(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 72 : 64, 42, 12);
  const aSize = fitFontSize(d.accent, d.isStory ? 116 : 96, 62, 10);
  const styles = `
    .canvas {
      background:
        radial-gradient(circle at 20% 72%, rgba(168,85,247,0.34) 0%, transparent 45%),
        radial-gradient(circle at 86% 24%, rgba(59,130,246,0.32) 0%, transparent 46%),
        #191c2e;
      color: #ffffff;
      padding: ${d.isStory ? '110px 72px 110px' : '64px 66px 64px'};
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .orb-svg { position: absolute; inset: 0; }
    .nav-row { position: relative; z-index: 3; display: flex; justify-content: space-between; align-items: center; }
    .nav-links { display: flex; gap: 26px; font-size: 16px; letter-spacing: 0.2em; text-transform: uppercase; color: #cbd5e1; }
    .center-u { position: relative; z-index: 3; text-align: center; margin: auto 0; }
    .u-gold {
      font-family: "Space Grotesk", sans-serif; font-size: ${hSize}px; font-weight: 500;
      letter-spacing: 0.24em; text-transform: uppercase; color: #fb923c; line-height: 1.08;
    }
    .u-script {
      font-family: "Great Vibes", cursive; font-size: ${aSize}px; font-weight: 400; color: #ffffff;
      line-height: 1.0; margin-top: -12px; text-shadow: 0 12px 34px rgba(0,0,0,0.45);
    }
    .u-desc { margin: 22px auto 0; max-width: 680px; font-size: 23px; line-height: 1.5; color: #e879f9; font-weight: 500; }
    .u-bullets {
      margin: 28px auto 0; max-width: 780px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; text-align: left;
    }
    .u-b {
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.16);
      border-radius: 18px; padding: 18px;
    }
    .u-b strong { display: block; font-size: 20px; color: #ffffff; }
    .u-b span { display: block; font-size: 16px; color: #cbd5e1; margin-top: 5px; }
    .u-cta {
      display: inline-block; margin-top: 32px; background: #ffffff; color: #191c2e;
      font-family: "Space Grotesk", sans-serif; font-size: 24px; font-weight: 700;
      letter-spacing: 0.18em; text-transform: uppercase; padding: 20px 50px;
    }
    .u-foot { position: relative; z-index: 3; display: flex; justify-content: space-between; font-size: 20px; color: #cbd5e1; }
  `;
  const body = `
    <svg class="orb-svg" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="uOr" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fde047"/><stop offset="50%" stop-color="#fb923c"/><stop offset="100%" stop-color="#f43f5e"/></linearGradient>
        <linearGradient id="uPk" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#f472b6"/><stop offset="55%" stop-color="#a855f7"/><stop offset="100%" stop-color="#3b82f6"/></linearGradient>
        <radialGradient id="uBl" cx="35%" cy="30%" r="65%"><stop offset="0%" stop-color="#93c5fd"/><stop offset="60%" stop-color="#2563eb"/><stop offset="100%" stop-color="#1e1b4b"/></radialGradient>
      </defs>
      <g stroke="rgba(255,255,255,0.06)" stroke-width="1.5" fill="none">
        <circle cx="180" cy="400" r="95"/><circle cx="370" cy="400" r="95"/><circle cx="560" cy="400" r="95"/><circle cx="750" cy="400" r="95"/><circle cx="940" cy="400" r="95"/>
        <circle cx="180" cy="600" r="95"/><circle cx="370" cy="600" r="95"/><circle cx="560" cy="600" r="95"/><circle cx="750" cy="600" r="95"/><circle cx="940" cy="600" r="95"/>
      </g>
      <path d="M90,460 A210,210 0 0,1 390,260" stroke="url(#uOr)" stroke-width="64" stroke-linecap="round" fill="none"/>
      <circle cx="120" cy="${Math.round(d.H * 0.72)}" r="54" fill="url(#uOr)"/>
      <path d="M970,${Math.round(d.H * 0.45)} A210,210 0 0,1 740,${Math.round(d.H * 0.76)}" stroke="url(#uPk)" stroke-width="68" stroke-linecap="round" fill="none"/>
      <circle cx="960" cy="${Math.round(d.H * 0.66)}" r="150" stroke="url(#uOr)" stroke-width="48" fill="none" opacity="0.88"/>
      <ellipse cx="540" cy="${Math.round(d.H * 0.44)}" rx="390" ry="95" transform="rotate(-14 540 ${Math.round(d.H * 0.44)})" stroke="rgba(255,255,255,0.75)" stroke-width="2" fill="none"/>
      <circle cx="780" cy="${Math.round(d.H * 0.36)}" r="26" fill="url(#uBl)"/>
      <path d="M845 ${Math.round(d.H * 0.48)} L855 ${Math.round(d.H * 0.48) - 26} L865 ${Math.round(d.H * 0.48)} L891 ${Math.round(d.H * 0.48) + 10} L865 ${Math.round(d.H * 0.48) + 20} L855 ${Math.round(d.H * 0.48) + 46} L845 ${Math.round(d.H * 0.48) + 20} L819 ${Math.round(d.H * 0.48) + 10} Z" fill="#ffffff"/>
    </svg>
    <div class="nav-row">
      ${renderBrandMark(d, { light: true, size: 48 })}
      <div class="nav-links"><span>${esc(d.tag)}</span><span>${esc(d.price || d.year)}</span></div>
    </div>
    <div class="center-u">
      <div class="u-gold">${esc(d.headline)}</div>
      <div class="u-script">${esc(d.accent)}</div>
      <p class="u-desc">${esc(d.detail)}</p>
      <div class="u-bullets">
        ${d.bullets.map((b) => `<div class="u-b"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
      <div class="u-cta">${esc(d.cta)}</div>
    </div>
    <div class="u-foot">
      <span>${esc(d.website)}</span>
      <span>${esc(d.whatsapp || d.brandName)}</span>
    </div>
  `;
  return wrapHtml(d, 'family=Great+Vibes', styles, body);
}

/* ========================================================================= */
/* 15) SOCIAL MEDIA POP 3D (Referencia: flyer social media.png)              */
/* ========================================================================= */
function renderSocialMediaPop(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 66 : 56, 38, 16);
  const styles = `
    .canvas {
      background: linear-gradient(180deg, #ffbf00 0%, #ffa000 58%, #ff8f00 100%);
      padding: ${d.isStory ? '100px 72px 96px' : '58px 66px 56px'};
      display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center;
    }
    .pop-hero { position: relative; width: 100%; height: ${d.isStory ? 760 : 500}px; display: flex; align-items: center; justify-content: center; }
    .pop-title {
      font-family: "Montserrat", sans-serif; font-size: ${hSize}px; font-weight: 900; text-transform: uppercase;
      line-height: 1.05; color: #ffffff;
    }
    .pop-title b { color: #5b0e91; }
    .pop-split {
      margin-top: 22px; display: flex; align-items: center; justify-content: center; gap: 28px;
      border-top: 2px solid rgba(255,255,255,0.45); border-bottom: 2px solid rgba(255,255,255,0.45);
      padding: 20px 16px; width: 100%;
    }
    .pop-left { text-align: right; flex: 1.3; }
    .pop-left small { display: block; font-size: 26px; font-weight: 700; color: #5b0e91; text-transform: uppercase; }
    .pop-left strong { display: block; font-size: 46px; font-weight: 900; color: #4c057a; margin-top: 4px; }
    .pop-div { width: 3px; height: 96px; background: rgba(255,255,255,0.75); }
    .pop-right { text-align: left; flex: 0.7; font-size: 56px; font-weight: 900; line-height: 0.95; color: #fef08a; }
    .pop-desc { margin-top: 20px; font-size: 23px; line-height: 1.48; color: #fffbeb; font-weight: 600; max-width: 820px; }
    .pop-pills { margin-top: 20px; display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
    .pop-pill { background: rgba(91,14,145,0.16); color: #3b0764; border-radius: 999px; padding: 10px 22px; font-size: 20px; font-weight: 800; }
    .pop-cta { margin-top: 22px; font-size: 36px; font-weight: 900; color: #ffffff; letter-spacing: 0.05em; text-transform: uppercase; }
    .pop-url { margin-top: 14px; border: 2.5px solid #ffffff; padding: 12px 38px; font-size: 24px; font-weight: 700; color: #ffffff; letter-spacing: 0.14em; }
  `;
  const body = `
    <div style="width:100%;display:flex;justify-content:space-between;align-items:center;">
      ${renderBrandMark(d, { light: false, size: 50 })}
      <span style="font-size:20px;font-weight:800;color:#4c057a;text-transform:uppercase;">${esc(d.tag)}</span>
    </div>
    <div class="pop-hero">
      <svg viewBox="0 0 820 560" style="width:100%;height:100%;max-width:820px;">
        <defs>
          <radialGradient id="sOr" cx="35%" cy="30%" r="68%"><stop offset="0%" stop-color="#ff8a00"/><stop offset="70%" stop-color="#ea3800"/><stop offset="100%" stop-color="#9a1b00"/></radialGradient>
          <linearGradient id="sVi" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#8b5cf6"/><stop offset="100%" stop-color="#4338ca"/></linearGradient>
          <linearGradient id="sPu" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#a21caf"/><stop offset="100%" stop-color="#581c87"/></linearGradient>
          <radialGradient id="sGr" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#a3e635"/><stop offset="100%" stop-color="#15803d"/></radialGradient>
        </defs>
        <circle cx="430" cy="235" r="158" stroke="url(#sOr)" stroke-width="34" fill="none"/>
        <polygon points="180,290 420,120 430,415" fill="url(#sVi)"/>
        <polygon points="365,355 565,320 620,440 535,535 385,525 320,435" fill="url(#sPu)"/>
        <circle cx="525" cy="340" r="88" fill="url(#sOr)"/>
        <rect x="460" y="130" width="150" height="125" rx="22" transform="rotate(-14 535 190)" fill="#ef4444"/>
        <path d="M535 212 C515 195 505 178 518 168 C528 160 535 170 535 174 C535 170 542 160 552 168 C565 178 555 195 535 212 Z" fill="#ffffff" transform="rotate(-14 535 190)"/>
        <circle cx="295" cy="280" r="56" fill="#facc15"/>
        <circle cx="277" cy="272" r="6" fill="#422006"/><circle cx="313" cy="272" r="6" fill="#422006"/>
        <path d="M276 294 Q295 312 314 294" stroke="#422006" stroke-width="6" stroke-linecap="round" fill="none"/>
        <circle cx="235" cy="450" r="52" fill="url(#sGr)"/>
        <path d="M212 450 L228 466 L260 432" stroke="#ffffff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </svg>
    </div>
    <div style="width:100%;">
      <div class="pop-title">${esc(d.headline)} <b>${esc(d.accent)}</b></div>
      <div class="pop-split">
        <div class="pop-left">
          <small>${esc(d.cta)}</small>
          <strong>${esc(d.whatsapp || d.brandName)}</strong>
        </div>
        <div class="pop-div"></div>
        <div class="pop-right">${esc(d.price || d.dateBadge)}</div>
      </div>
      <p class="pop-desc">${esc(d.detail)}</p>
      <div class="pop-pills">
        ${d.bullets.map((b) => `<span class="pop-pill">✓ ${esc(b.title)}</span>`).join('')}
      </div>
      <div class="pop-cta">${esc(d.brandName)}</div>
      <div style="display:flex;justify-content:center;"><div class="pop-url">${esc(d.website)}</div></div>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 16) NEON BLOBS CLUB (Referencia: flyer 2.png)                             */
/* ========================================================================= */
function renderNeonBlobsParty(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 84 : 72, 46, 12);
  const styles = `
    .canvas {
      background: linear-gradient(155deg, #1b228c 0%, #240f78 52%, #14054d 100%);
      color: #ffffff;
      padding: ${d.isStory ? '115px 72px 108px' : '64px 64px 60px'};
      display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center;
    }
    .club-svg { position: absolute; inset: 0; }
    .z3 { position: relative; z-index: 3; width: 100%; }
    .club-top { font-size: 24px; letter-spacing: 0.24em; text-transform: uppercase; font-weight: 500; opacity: 0.92; }
    .club-x { margin-top: 10px; color: #ff5ca8; font-size: 24px; font-weight: 800; }
    .club-hero { margin: auto 0; padding: 36px 24px; }
    .club-h1 { font-family: "Montserrat", sans-serif; font-size: ${hSize}px; font-weight: 900; text-transform: uppercase; line-height: 1.02; text-shadow: 0 10px 30px rgba(0,0,0,0.3); }
    .club-h2 { margin-top: 8px; font-family: "Montserrat", sans-serif; font-size: ${Math.round(hSize * 0.7)}px; font-weight: 300; letter-spacing: 0.06em; text-transform: uppercase; }
    .club-year { margin-top: 10px; font-size: 56px; font-weight: 900; }
    .club-info { margin-top: ${d.isStory ? 46 : 24}px; }
    .club-cta { font-size: 32px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
    .club-cols { margin-top: 18px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
    .club-col { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.16); border-radius: 18px; padding: 18px; text-align: left; }
    .club-col strong { display: block; font-size: 20px; color: #ffffff; }
    .club-col span { display: block; font-size: 16px; color: #c7d2fe; margin-top: 4px; }
    .club-url { font-size: 22px; letter-spacing: 0.16em; text-transform: uppercase; opacity: 0.92; }
  `;
  const body = `
    <svg class="club-svg" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="nb1" x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stop-color="#ff5d73"/><stop offset="45%" stop-color="#ff2e93"/><stop offset="85%" stop-color="#4f46e5"/><stop offset="100%" stop-color="#06b6d4"/>
        </linearGradient>
        <linearGradient id="nb2" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ff3d9a"/><stop offset="65%" stop-color="#6366f1"/><stop offset="100%" stop-color="#00d2ff"/>
        </linearGradient>
      </defs>
      <ellipse cx="180" cy="60" rx="220" ry="120" transform="rotate(-24 180 60)" fill="url(#nb2)"/>
      <ellipse cx="940" cy="240" rx="190" ry="110" transform="rotate(-48 940 240)" fill="url(#nb2)"/>
      <path d="M170,${Math.round(d.H * 0.42)} C140,${Math.round(d.H * 0.28)} 480,${Math.round(d.H * 0.26)} 740,${Math.round(d.H * 0.36)} C960,${Math.round(d.H * 0.44)} 960,${Math.round(d.H * 0.62)} 760,${Math.round(d.H * 0.65)} C520,${Math.round(d.H * 0.68)} 200,${Math.round(d.H * 0.56)} 170,${Math.round(d.H * 0.42)} Z" fill="url(#nb1)"/>
      <ellipse cx="220" cy="${Math.round(d.H * 0.55)}" rx="155" ry="70" transform="rotate(-24 220 ${Math.round(d.H * 0.55)})" fill="url(#nb2)"/>
      <ellipse cx="110" cy="${Math.round(d.H * 0.78)}" rx="125" ry="68" fill="url(#nb2)"/>
      <ellipse cx="890" cy="${Math.round(d.H * 0.94)}" rx="240" ry="120" transform="rotate(14 890 ${Math.round(d.H * 0.94)})" fill="url(#nb1)"/>
      <ellipse cx="140" cy="${Math.round(d.H * 0.96)}" rx="240" ry="115" fill="url(#nb1)"/>
    </svg>
    <div class="z3">
      <div class="club-top">${esc(d.brandName)} PRESENTA</div>
      <div class="club-x">×</div>
    </div>
    <div class="z3 club-hero">
      <div class="club-h1">${esc(d.headline)}</div>
      <div class="club-h2">${esc(d.accent)}</div>
      <div class="club-year">${esc(d.price || d.year)}</div>
      <div class="club-info">
        <div class="club-cta">${esc(d.cta)}</div>
        <div class="club-cols">
          ${d.bullets.map((b) => `<div class="club-col"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
        </div>
      </div>
    </div>
    <div class="z3">
      <div class="club-url">${esc(d.website)}${d.whatsapp ? ` · ${esc(d.whatsapp)}` : ''}</div>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 17) FLUZZZ CHROME 3D (Referencia: flyer party 2.png)                      */
/* ========================================================================= */
function renderFluzzzChromeKnot(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 114 : 94, 58, 9);
  const aSize = fitFontSize(d.accent, d.isStory ? 74 : 62, 42, 14);
  const styles = `
    .canvas {
      background: #171719;
      color: #ffffff;
      padding: ${d.isStory ? '96px 64px 92px' : '54px 58px 54px'};
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .topo-bg { position: absolute; inset: 0; opacity: 0.16; }
    .fz-top { position: relative; z-index: 3; display: flex; justify-content: space-between; align-items: center; }
    .fz-pill { border: 2px solid rgba(255,255,255,0.75); border-radius: 999px; padding: 10px 26px; font-size: 20px; font-weight: 600; }
    .fz-h1 {
      position: relative; z-index: 3; margin-top: 22px;
      font-family: "Syne", "Montserrat", sans-serif; font-size: ${hSize}px; font-weight: 800;
      text-transform: uppercase; line-height: 0.94; letter-spacing: -0.02em;
    }
    .knot-stage { position: relative; z-index: 2; flex: 1; display: flex; align-items: center; justify-content: center; }
    .fz-sub {
      position: relative; z-index: 3; text-align: right;
      font-family: "Syne", "Montserrat", sans-serif; font-size: ${aSize}px; font-weight: 800;
      text-transform: uppercase; line-height: 1.0;
    }
    .fz-bullets { position: relative; z-index: 3; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 22px; }
    .fz-b { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.14); border-radius: 16px; padding: 16px; }
    .fz-b strong { display: block; font-size: 19px; color: #ffffff; }
    .fz-b span { display: block; font-size: 15px; color: #a1a1aa; margin-top: 4px; }
    .fz-foot { position: relative; z-index: 3; display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; margin-top: 24px; }
    .fz-foot strong { display: block; font-size: 26px; }
    .fz-foot p { margin-top: 6px; font-size: 18px; color: #a1a1aa; max-width: 720px; }
    .qr-box { width: 92px; height: 92px; background: #ffffff; border-radius: 10px; padding: 8px; flex-shrink: 0; }
  `;
  const body = `
    <svg class="topo-bg" viewBox="0 0 ${d.W} ${d.H}" fill="none">
      <ellipse cx="540" cy="${Math.round(d.H * 0.5)}" rx="460" ry="260" stroke="#fff" stroke-width="1.5"/>
      <ellipse cx="540" cy="${Math.round(d.H * 0.5)}" rx="390" ry="330" stroke="#fff" stroke-width="1.5"/>
      <ellipse cx="540" cy="${Math.round(d.H * 0.5)}" rx="520" ry="420" stroke="#fff" stroke-width="1.5"/>
    </svg>
    <div>
      <div class="fz-top">
        <div class="fz-pill">${esc(d.website)}</div>
        <div style="font-size:21px;font-weight:700;opacity:.9;">${esc(d.brandName)}</div>
      </div>
      <div class="fz-h1">${esc(d.headline)}</div>
    </div>
    <div class="knot-stage">
      <svg viewBox="0 0 760 560" style="width:${d.isStory ? 840 : 680}px;height:auto;filter:drop-shadow(0 30px 60px rgba(0,0,0,0.7));">
        <defs>
          <radialGradient id="kn1" cx="32%" cy="28%" r="70%"><stop offset="0%" stop-color="#ffffff"/><stop offset="28%" stop-color="#f472b6"/><stop offset="65%" stop-color="#d946ef"/><stop offset="100%" stop-color="#581c87"/></radialGradient>
          <linearGradient id="kn2" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#67e8f9"/><stop offset="50%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#9333ea"/></linearGradient>
          <linearGradient id="kn3" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fef08a"/><stop offset="55%" stop-color="#84cc16"/><stop offset="100%" stop-color="#9333ea"/></linearGradient>
        </defs>
        <path d="M120 320 C40 160, 260 110, 390 250" stroke="url(#kn3)" stroke-width="120" stroke-linecap="round" fill="none"/>
        <path d="M260 120 C480 60, 690 200, 620 350 C570 460, 390 420, 370 330" stroke="url(#kn2)" stroke-width="135" stroke-linecap="round" fill="none"/>
        <path d="M160 360 C160 200, 560 190, 530 370 C505 510, 200 500, 160 360 Z" fill="url(#kn1)"/>
        <ellipse cx="290" cy="305" rx="90" ry="44" transform="rotate(-18 290 305)" fill="#ffffff" opacity="0.52"/>
      </svg>
    </div>
    <div>
      <div class="fz-sub">${esc(d.accent)}</div>
      <div class="fz-bullets">
        ${d.bullets.map((b) => `<div class="fz-b"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
      <div class="fz-foot">
        <div>
          <strong>${esc(d.cta)}${d.price ? ` · ${esc(d.price)}` : ''}${d.whatsapp ? ` · ${esc(d.whatsapp)}` : ''}</strong>
          <p>${esc(d.detail)}</p>
        </div>
        <div class="qr-box">
          <svg viewBox="0 0 24 24" fill="#171719"><rect x="1" y="1" width="7" height="7"/><rect x="16" y="1" width="7" height="7"/><rect x="1" y="16" width="7" height="7"/><rect x="10" y="10" width="4" height="4"/><rect x="16" y="16" width="3" height="7"/><rect x="20" y="16" width="3" height="3"/><rect x="10" y="18" width="4" height="5"/></svg>
        </div>
      </div>
    </div>
  `;
  return wrapHtml(d, 'family=Syne:wght@700;800', styles, body);
}

/* ========================================================================= */
/* 18) GOLD STAGE 3D (Referencia: flyer party.png)                           */
/* ========================================================================= */
function renderGoldStage3D(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 116 : 98, 60, 9);
  const aSize = fitFontSize(d.accent, d.isStory ? 108 : 92, 56, 10);
  const styles = `
    .canvas {
      background:
        repeating-linear-gradient(135deg, rgba(251,146,60,0.16) 0 85px, rgba(69,26,3,0.4) 85px 170px),
        radial-gradient(circle at 50% 42%, #b45309 0%, #451a03 65%, #1c0800 100%);
      color: #ffffff;
      padding: ${d.isStory ? '115px 68px 110px' : '64px 62px 62px'};
      display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center;
    }
    .flare {
      position: absolute; height: 6px; border-radius: 999px;
      background: linear-gradient(90deg, transparent, #fde047, #ffffff, #fde047, transparent);
      box-shadow: 0 0 42px 12px rgba(251,191,36,0.72);
    }
    .z3 { position: relative; z-index: 3; width: 100%; }
    .g-pres { font-size: 26px; font-weight: 800; letter-spacing: 0.24em; text-transform: uppercase; color: #fef3c7; }
    .g-meta-row { margin-top: 26px; display: flex; justify-content: space-between; align-items: flex-start; text-align: left; }
    .g-meta-col small { display: block; font-size: 22px; font-weight: 800; color: #fde68a; letter-spacing: 0.06em; text-transform: uppercase; }
    .g-meta-col strong { display: block; font-size: 52px; font-weight: 900; line-height: 1.02; color: #ffffff; }
    .extrude {
      font-family: "Montserrat", sans-serif; font-weight: 900; text-transform: uppercase; line-height: 0.96; color: #ffffff;
      text-shadow:
        0 4px 0 #e2e8f0,
        0 8px 0 #cbd5e1,
        0 12px 0 #94a3b8,
        0 16px 0 #64748b,
        0 24px 40px rgba(0,0,0,0.68);
    }
    .ex1 { font-size: ${hSize}px; }
    .ex2 { font-size: ${aSize}px; margin-top: 10px; }
    .g-cards { margin-top: 34px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
    .g-c {
      background: rgba(28, 8, 0, 0.62); border: 1.5px solid rgba(251, 191, 36, 0.45);
      border-radius: 18px; padding: 18px; text-align: left;
    }
    .g-c strong { display: block; font-size: 20px; color: #fde047; }
    .g-c span { display: block; font-size: 16px; color: #fef3c7; margin-top: 4px; }
    .g-foot-cta { font-size: 36px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; color: #fef08a; }
    .g-foot-sub { margin-top: 10px; font-size: 21px; font-weight: 700; letter-spacing: 0.08em; color: #fffbeb; opacity: 0.92; }
  `;
  const body = `
    <div class="flare" style="left:120px;right:120px;top:${d.isStory ? 890 : 620}px;"></div>
    <div class="flare" style="left:220px;right:220px;top:${d.isStory ? 1140 : 795}px;"></div>
    <div class="z3">
      <div class="g-pres">• ${esc(d.brandName)} •</div>
      <div class="g-meta-row">
        <div class="g-meta-col"><small>${esc(d.tag)}</small><strong>${esc(d.dateBadge)}</strong></div>
        <div class="g-meta-col" style="text-align:right;"><small>PRECIO / OFERTA</small><strong>${esc(d.price || 'HOY')}</strong></div>
      </div>
    </div>
    <div class="z3" style="margin:auto 0;">
      <svg viewBox="0 0 360 220" style="width:${d.isStory ? 340 : 250}px;margin-bottom:-24px;filter:drop-shadow(0 20px 30px rgba(0,0,0,0.45));">
        <defs><linearGradient id="gRoof" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fde047"/><stop offset="100%" stop-color="#ea580c"/></linearGradient></defs>
        <polygon points="180,14 335,148 292,148 292,212 68,212 68,148 25,148" fill="url(#gRoof)"/>
        <rect x="150" y="108" width="60" height="58" rx="6" fill="#fef08a" opacity="0.72"/>
      </svg>
      <div class="extrude ex1">${esc(d.headline)}</div>
      <div class="extrude ex2">${esc(d.accent)}</div>
      <div class="g-cards">
        ${d.bullets.map((b) => `<div class="g-c"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
    </div>
    <div class="z3">
      <div class="g-foot-cta">${esc(d.cta)}</div>
      <div class="g-foot-sub">${esc(d.website)}${d.whatsapp ? ` • ${esc(d.whatsapp)}` : ''}</div>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* RESPLADO GRATUITO PARA "MIS TEMPLATES" (CUANDO EL USUARIO SUBE UNA FOTO)  */
/* ========================================================================= */
function renderCustomReferenceBackdrop(d, tpl) {
  const refSrc = tpl?.referenceImageDataUri || tpl?.referenceImageUrl || '';
  const hSize = fitFontSize(d.headline, d.isStory ? 74 : 62, 42, 13);
  const styles = `
    .canvas { background: #0f172a; color: #ffffff; display: flex; align-items: center; justify-content: center; padding: 64px; }
    .bg-img { position: absolute; inset: -30px; width: calc(100% + 60px); height: calc(100% + 60px); object-fit: cover; filter: blur(18px) brightness(0.68) saturate(1.25); }
    .scrim { position: absolute; inset: 0; background: linear-gradient(165deg, rgba(15,23,42,0.28) 0%, rgba(15,23,42,0.72) 100%); }
    .card {
      position: relative; z-index: 3; width: 100%; max-width: 840px; min-height: ${d.isStory ? 1320 : 980}px;
      background: rgba(15, 23, 42, 0.56); backdrop-filter: blur(28px);
      border: 2px solid rgba(255,255,255,0.34); border-radius: 46px;
      padding: ${d.isStory ? '74px 60px 66px' : '52px 52px 48px'};
      display: flex; flex-direction: column; justify-content: space-between;
    }
    h1 { font-size: ${hSize}px; font-weight: 900; line-height: 1.05; margin-top: 18px; }
    .acc { font-size: 40px; font-weight: 800; color: #f472b6; margin-top: 10px; }
    .desc { font-size: 24px; line-height: 1.5; color: #e2e8f0; margin-top: 18px; }
    .rows { display: flex; flex-direction: column; gap: 14px; margin-top: 24px; }
    .r { background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2); border-radius: 20px; padding: 20px 24px; }
    .r strong { display: block; font-size: 22px; }
    .r span { display: block; font-size: 18px; color: #cbd5e1; margin-top: 4px; }
    .foot { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-top: 24px; }
    .btn { background: linear-gradient(120deg, #ec4899, #8b5cf6); padding: 20px 40px; border-radius: 999px; font-size: 24px; font-weight: 900; text-transform: uppercase; }
  `;
  const body = `
    ${refSrc ? `<img class="bg-img" src="${esc(refSrc)}" alt="" />` : ''}
    <div class="scrim"></div>
    <div class="card">
      <div>${renderBrandMark(d, { light: true, size: 52 })}</div>
      <div>
        <div style="font-size:20px;letter-spacing:.2em;text-transform:uppercase;color:#fbcfe8;font-weight:700;">${esc(d.tag)}</div>
        <h1>${esc(d.headline)}</h1>
        <div class="acc">${esc(d.accent)}</div>
        <p class="desc">${esc(d.detail)}</p>
      </div>
      <div class="rows">
        ${d.bullets.map((b) => `<div class="r"><strong>${esc(b.title)}</strong><span>${esc(b.desc)}</span></div>`).join('')}
      </div>
      <div class="foot">
        <div class="btn">${esc(d.cta)}${d.price ? ` · ${esc(d.price)}` : ''}</div>
        <div style="text-align:right;font-size:20px;color:#e2e8f0;"><strong>${esc(d.website)}</strong><br/>${esc(d.whatsapp)}</div>
      </div>
    </div>
  `;
  return wrapHtml(d, '', styles, body);
}

const TEMPLATE_RENDERERS = {
  'glass-pink': (d) => renderGlassNeon(d, 'glass-pink'),
  'glass-blue': (d) => renderGlassNeon(d, 'glass-blue'),
  'glass-green': (d) => renderGlassNeon(d, 'glass-green'),
  'glass-pink-3d': renderGlassPink3D,
  'glass-black': renderGlassBlack,
  'glass-grey': renderGlassGrey,
  'glass-red': renderGlassRed,
  'abstract-3d-coil': renderAbstract3DCoil,
  'fluid-aqua-3d': renderFluidAqua3D,
  'trimix-y2k-3d': renderTrimixY2K,
  'chrome-3d-pink': renderChrome3DPink,
  'gradient-liquid-bf': renderLiquidNeonPromo,
  'super-sale-bolt': renderSuperSaleBolt,
  'ultimate-sale-neon': renderUltimateSaleNeon,
  'social-media-pop': renderSocialMediaPop,
  'neon-blobs-party': renderNeonBlobsParty,
  'fluzzz-chrome-knot': renderFluzzzChromeKnot,
  'gold-stage-3d': renderGoldStage3D
};

function buildHtmlFlyer({ brand, topic, productOfTheDay = null, template = null, format = 'story', slideIndex = 0, logoDataUri = '', customTopic = '' }) {
  const data = extractFlyerData({ brand, topic, productOfTheDay, format, slideIndex, logoDataUri, customTopic });
  const id = String(template?.id || 'glass-pink').trim();
  if (template?.isCustom) {
    return renderCustomReferenceBackdrop(data, template);
  }
  const fn = TEMPLATE_RENDERERS[id] || TEMPLATE_RENDERERS['glass-pink'];
  return fn(data);
}

module.exports = {
  TEMPLATE_RENDERERS,
  extractFlyerData,
  buildHtmlFlyer
};
