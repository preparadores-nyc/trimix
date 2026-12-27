'use strict';

/**
 * 12 Plantillas Trimix 1-a-1: Glassmorphism (7) + 3D & Abstracto (5)
 * Fieles 1 a 1 a cada flyer original de referencia (sin cuadros genéricos ni emojis).
 */

const { esc, clampText, formatBulletLine, renderAnglePoints, fitFontSize, splitThreeWords, renderLogoImg, renderBrandBadgeInline, wrapHtml } = require('./templateUtils');
const {
  script3dRainbowCoil,
  script3dFluidAqua,
  script3dPearlescentMetaballs,
  script3dLiquidChromeWave,
  script3dClayBlush,
  script3dMetalMonoliths,
  script3dY2kToys
} = require('./procedural3d');

/* ========================================================================= */
/* 1, 2, 3) GLASS NEON TRIO: glass-pink, glass-blue, glass-green             */
/* Referencias exactas: flyer glass pink.png, blue.png, gren.png             */
/* ========================================================================= */
function renderGlassNeon(d, variant) {
  const cfg = {
    'glass-pink': {
      bg: '#041224',
      cA: '#ff2f87',
      cB: '#ff5263',
      cC: '#c0145c',
      ringCore: '#ffffff',
      ringGlow1: '#ff6ec7',
      ringGlow2: 'rgba(255, 42, 138, 0.92)',
      pillBg: '#041224',
      pillInk: '#ff66b5',
      ink: '#051529',
      glassGrad: 'linear-gradient(155deg, rgba(255,155,212,0.44) 0%, rgba(255,62,150,0.22) 55%, rgba(255,110,188,0.34) 100%)',
      ringAPos: `left: 96px; top: ${d.isStory ? 285 : 155}px;`,
      ringBPos: `right: 92px; bottom: ${d.isStory ? 285 : 140}px;`
    },
    'glass-blue': {
      bg: '#031326',
      cA: '#00d8ff',
      cB: '#0082ff',
      cC: '#0044ba',
      ringCore: '#ffffff',
      ringGlow1: '#70eeff',
      ringGlow2: 'rgba(0, 200, 255, 0.92)',
      pillBg: '#031326',
      pillInk: '#4ee6ff',
      ink: '#04172b',
      glassGrad: 'linear-gradient(155deg, rgba(135,238,255,0.44) 0%, rgba(0,145,255,0.22) 55%, rgba(92,222,255,0.32) 100%)',
      ringAPos: `left: 98px; top: ${d.isStory ? 290 : 160}px;`,
      ringBPos: `right: 90px; bottom: ${d.isStory ? 275 : 135}px;`
    },
    'glass-green': {
      bg: '#031522',
      cA: '#43f04d',
      cB: '#1dc942',
      cC: '#0a7a30',
      ringCore: '#ffffff',
      ringGlow1: '#9cff8f',
      ringGlow2: 'rgba(67, 240, 77, 0.92)',
      pillBg: '#031820',
      pillInk: '#6dff75',
      ink: '#041a1e',
      glassGrad: 'linear-gradient(155deg, rgba(152,255,148,0.44) 0%, rgba(34,205,72,0.22) 55%, rgba(105,245,115,0.32) 100%)',
      ringAPos: `right: 96px; top: ${d.isStory ? 290 : 160}px;`,
      ringBPos: `left: 92px; bottom: ${d.isStory ? 275 : 135}px;`
    }
  }[variant] || {};

  const hSize = fitFontSize(d.headline, 84, 48, 13);
  const aSize = fitFontSize(d.accent, 66, 40, 15);
  const pSize = fitFontSize(d.price || d.cta, 40, 26, 18);

  const styles = `
    .canvas { background: ${cfg.bg}; display: flex; align-items: center; justify-content: center; }
    .bg-blobs { position: absolute; inset: 0; pointer-events: none; }
    .neon-ring {
      position: absolute; border-radius: 50%;
      border: 15px solid ${cfg.ringCore};
      box-shadow:
        0 0 14px ${cfg.ringCore},
        0 0 34px ${cfg.ringGlow1},
        0 0 85px ${cfg.ringGlow2},
        0 0 140px ${cfg.ringGlow2},
        inset 0 0 28px ${cfg.ringGlow2};
      z-index: 2;
      pointer-events: none;
    }
    .ring-a { width: 320px; height: 320px; ${cfg.ringAPos} }
    .ring-b { width: 235px; height: 235px; ${cfg.ringBPos} }
    .glass-panel {
      position: relative; z-index: 5;
      width: 920px;
      height: ${d.isStory ? 1600 : 1140}px;
      border-radius: 52px;
      background: ${cfg.glassGrad};
      backdrop-filter: blur(42px) saturate(160%);
      -webkit-backdrop-filter: blur(42px) saturate(160%);
      border: 2px solid rgba(255,255,255,0.58);
      box-shadow:
        0 45px 110px rgba(0,0,0,0.58),
        inset 0 2px 20px rgba(255,255,255,0.45),
        inset 0 -2px 24px rgba(255,255,255,0.16);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: ${d.isStory ? '72px 54px 186px' : '50px 50px 154px'}; text-align: center;
      overflow: hidden;
    }
    .glass-sheen {
      position: absolute; inset: 0; pointer-events: none;
      background: linear-gradient(125deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.03) 38%, rgba(255,255,255,0) 60%, rgba(255,255,255,0.12) 100%);
    }
    .micro-kicker {
      position: relative; z-index: 2;
      font-family: "Montserrat", sans-serif;
      font-size: 20px; font-weight: 800; letter-spacing: 0.42em; text-transform: uppercase;
      color: ${cfg.ink}; opacity: 0.9;
    }
    .hero-pill {
      position: relative; z-index: 2;
      margin-top: 26px;
      background: ${cfg.pillBg};
      color: ${cfg.pillInk};
      font-family: "Montserrat", sans-serif;
      font-size: ${hSize}px; font-weight: 900; letter-spacing: 0.06em; line-height: 1.05;
      padding: 20px 44px; border-radius: 26px; text-transform: uppercase;
      box-shadow: 0 20px 44px rgba(0,0,0,0.34);
      max-width: 100%;
    }
    .hero-thin {
      position: relative; z-index: 2;
      margin-top: 22px;
      font-family: "Montserrat", sans-serif;
      font-size: ${aSize}px; font-weight: 200; letter-spacing: 0.03em; line-height: 1.1;
      color: ${cfg.ink};
    }
    .three-dots {
      position: relative; z-index: 2;
      margin-top: 28px; display: flex; gap: 18px; align-items: center; justify-content: center;
    }
    .three-dots i { width: 10px; height: 10px; border-radius: 50%; background: ${cfg.ink}; display: block; }
    .sub-editorial {
      position: relative; z-index: 2;
      margin-top: 28px; max-width: 790px;
      font-size: 36px; line-height: 1.38; font-weight: 600; color: ${cfg.ink}; opacity: 0.96;
    }
    .key-lines {
      position: relative; z-index: 2;
      margin-top: 28px; width: 100%; max-width: 520px;
      display: flex; flex-direction: column; gap: 10px;
      border-top: 1.5px solid rgba(5,21,41,0.22);
      padding-top: 20px; text-align: left;
    }
    .key-line {
      font-size: 20px; line-height: 1.35; font-weight: 700; color: ${cfg.ink}; opacity: 0.92;
    }
    .key-line span { font-weight: 500; opacity: 0.85; }
    .foot-clean {
      position: absolute; bottom: 52px; left: 54px; right: 54px; z-index: 2;
      display: flex; flex-direction: column; align-items: center; gap: 10px;
    }
    .foot-price {
      font-family: "Montserrat", sans-serif;
      font-size: ${pSize}px; font-weight: 900; letter-spacing: 0.06em; text-transform: uppercase; color: ${cfg.ink};
      max-width: 440px; line-height: 1.25;
    }
    .foot-web {
      font-family: "Montserrat", sans-serif;
      font-size: 26px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: ${cfg.ink}; opacity: 0.92;
      max-width: 760px; line-height: 1.35;
    }
  `;

  const body = `
    <svg class="bg-blobs" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <defs>
        <radialGradient id="gn1" cx="38%" cy="32%" r="65%">
          <stop offset="0%" stop-color="${cfg.cA}" />
          <stop offset="68%" stop-color="${cfg.cB}" />
          <stop offset="100%" stop-color="${cfg.cC}" />
        </radialGradient>
        <radialGradient id="gn2" cx="65%" cy="62%" r="65%">
          <stop offset="0%" stop-color="${cfg.cB}" />
          <stop offset="100%" stop-color="${cfg.cC}" />
        </radialGradient>
      </defs>
      <!-- Masa orgánica fluida exactamente detrás del panel de cristal -->
      <path d="M210,${d.H * 0.28} C75,${d.H * 0.36} 65,${d.H * 0.56} 215,${d.H * 0.63} C150,${d.H * 0.78} 290,${d.H * 0.90} 455,${d.H * 0.85} C560,${d.H * 0.94} 785,${d.H * 0.84} 810,${d.H * 0.69} C965,${d.H * 0.64} 970,${d.H * 0.44} 825,${d.H * 0.38} C895,${d.H * 0.22} 720,${d.H * 0.11} 540,${d.H * 0.18} C420,${d.H * 0.12} 280,${d.H * 0.18} 210,${d.H * 0.28} Z" fill="url(#gn1)" />
      <path d="M295,${d.H * 0.44} C155,${d.H * 0.52} 195,${d.H * 0.76} 395,${d.H * 0.80} C570,${d.H * 0.85} 875,${d.H * 0.72} 885,${d.H * 0.54} C895,${d.H * 0.38} 690,${d.H * 0.30} 510,${d.H * 0.35} Z" fill="url(#gn2)" opacity="0.65" />
    </svg>

    <div class="neon-ring ring-a"></div>
    <div class="neon-ring ring-b"></div>

    <div class="glass-panel">
      <div class="glass-sheen"></div>
      <div class="micro-kicker">${renderBrandBadgeInline(d, { size: 52, fontSize: 28, color: cfg.ink, light: false, letterSpacing: '0.16em' })}</div>
      <div data-autofit data-autofit-maxh="${d.isStory ? 1240 : 810}" style="position:relative;z-index:2;width:100%;display:flex;flex-direction:column;align-items:center;overflow:hidden;">
        <div class="hero-pill">${esc(d.headline)}</div>
        <div class="hero-thin">${esc(d.accent)}</div>
        <div class="three-dots"><i></i><i></i><i></i></div>
        <div class="sub-editorial">${esc(d.detail)}</div>
        ${renderAnglePoints(d, { ink: cfg.ink, subInk: cfg.ink, accent: cfg.ink, divider: 'rgba(5,21,41,0.28)', fontSize: d.isStory ? 31 : 25, maxItems: 3, compact: !d.isStory })}
      </div>
      <div class="foot-clean">
        ${d.price ? `<div class="foot-price">${esc(d.price)}</div>` : `<div class="foot-price">${esc(d.cta)}</div>`}
        <div class="foot-web">${esc(d.website)}${d.whatsapp && d.whatsapp !== d.website ? `<br/>${esc(d.whatsapp)}` : ''}</div>
      </div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 4) GLASS 3D BLUSH (Referencia exacta: flyer glass 2.png)                  */
/* ========================================================================= */
function renderGlassBlush(d) {
  const hSize = fitFontSize(d.headline, 92, 48, 9);
  const aSize = fitFontSize(d.accent, 56, 32, 13);
  const pSize = fitFontSize(d.price || d.cta, 36, 22, 14);

  const styles = `
    .canvas {
      background: linear-gradient(155deg, #ffd1dc 0%, #f99fd2 48%, #f472b6 100%);
      display: flex; align-items: center; justify-content: center;
    }
    .glass-slab {
      position: relative; z-index: 5;
      width: 900px;
      height: ${d.isStory ? 1600 : 1140}px;
      border-radius: 48px;
      background: linear-gradient(160deg, rgba(255,244,248,0.52) 0%, rgba(255,186,222,0.30) 55%, rgba(255,212,235,0.44) 100%);
      backdrop-filter: blur(30px) saturate(145%);
      -webkit-backdrop-filter: blur(30px) saturate(145%);
      border: 3px solid rgba(255,255,255,0.82);
      box-shadow:
        0 38px 95px rgba(122, 14, 78, 0.34),
        inset 0 0 36px rgba(255,255,255,0.62),
        inset 0 3px 10px rgba(255,255,255,0.92);
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '72px 54px 64px' : '52px 48px 48px'};
      text-align: center;
    }
    /* Tipografía 3D blanca en relieve idéntica a GLASS MORPHISM en flyer glass 2.png */
    .emboss-h {
      font-family: "Anton", "Archivo Black", sans-serif;
      font-size: ${hSize}px; line-height: 0.98; letter-spacing: 0.04em; text-transform: uppercase;
      color: #fff6fa;
      text-shadow:
        0 2px 0 rgba(255,255,255,0.95),
        0 6px 14px rgba(162, 24, 98, 0.28),
        0 14px 28px rgba(130, 16, 82, 0.22);
    }
    .emboss-a {
      margin-top: 14px;
      font-family: "Anton", "Archivo Black", sans-serif;
      font-size: ${aSize}px; line-height: 1.05; letter-spacing: 0.06em; text-transform: uppercase;
      color: #fff4fa;
      text-shadow:
        0 1px 0 rgba(255,255,255,0.92),
        0 5px 12px rgba(162, 24, 98, 0.25);
    }
    .blush-detail {
      margin-top: 26px; max-width: 780px;
      font-size: 36px; line-height: 1.38; font-weight: 600;
      color: #6b1144;
    }
    .bezier-emblem {
      margin: 18px 0;
      display: flex; flex-direction: column; align-items: center; gap: 14px;
    }
    .brand-label {
      font-family: "Montserrat", sans-serif;
      font-size: 20px; font-weight: 800; letter-spacing: 0.26em; text-transform: uppercase;
      color: #7a174f; opacity: 0.88;
    }
    .frosted-pill {
      padding: 18px 42px; border-radius: 999px;
      background: linear-gradient(180deg, rgba(255,255,255,0.44), rgba(255,210,234,0.28));
      border: 2px solid rgba(255,255,255,0.75);
      box-shadow: 0 12px 30px rgba(131, 24, 67, 0.22), inset 0 2px 8px rgba(255,255,255,0.7);
      font-family: "Anton", sans-serif;
      font-size: ${pSize}px; letter-spacing: 0.06em; text-transform: uppercase;
      color: #ffffff;
      text-shadow: 0 3px 10px rgba(157, 23, 77, 0.35);
      max-width: 500px; line-height: 1.15;
    }
    .web-min {
      margin-top: 16px;
      font-size: 19px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;
      color: #701a4a; opacity: 0.85;
    }
  `;

  const body = `
    <canvas id="c3d-clay" class="layer-3d"></canvas>
    <div class="glass-slab">
      <div data-autofit data-autofit-maxh="${d.isStory ? 1140 : 730}" style="width:100%;display:flex;flex-direction:column;align-items:center;overflow:hidden;">
        <div class="emboss-h">${esc(d.headline)}</div>
        <div class="emboss-a">${esc(d.accent)}</div>
        <div class="blush-detail">${esc(d.detail)}</div>
        ${renderAnglePoints(d, { ink: '#580b37', subInk: '#6b1144', accent: '#9d174d', divider: 'rgba(107,17,68,0.28)', fontSize: d.isStory ? 30 : 24, maxItems: 3, compact: !d.isStory })}
      </div>

      <div class="bezier-emblem">
        ${d.logoDataUri
          ? renderLogoImg(d, { size: 70, radius: 18, pad: 7, bg: 'rgba(255,255,255,0.52)', border: '2px solid rgba(255,255,255,0.85)' })
          : `<svg width="140" height="58" viewBox="0 0 160 72" fill="none">
          <line x1="20" y1="16" x2="140" y2="16" stroke="rgba(255,255,255,0.88)" stroke-width="3" />
          <path d="M26,56 C38,14 122,14 134,56" stroke="rgba(255,255,255,0.92)" stroke-width="3" fill="none" />
          <circle cx="20" cy="16" r="6" fill="#fff" />
          <circle cx="140" cy="16" r="6" fill="#fff" />
          <circle cx="80" cy="16" r="8" fill="#fff" />
          <circle cx="26" cy="56" r="6" fill="none" stroke="#fff" stroke-width="3" />
          <circle cx="134" cy="56" r="6" fill="none" stroke="#fff" stroke-width="3" />
        </svg>`}
        <div class="brand-label">${esc(d.brandName)}</div>
      </div>

      <div>
        <div class="frosted-pill">${esc(d.price || d.cta)}</div>
        <div class="web-min">${esc(d.website)}${d.whatsapp && d.whatsapp !== d.website ? ` · ${esc(d.whatsapp)}` : ''}</div>
      </div>
    </div>
  `;

  return wrapHtml(d, 'family=Anton', styles, body, script3dClayBlush('c3d-clay', d.W, d.H, d.isStory));
}

/* ========================================================================= */
/* 5) GLASS OBSIDIAN SHIELD (Referencia exacta: flyer glass black.png)       */
/* ========================================================================= */
function renderGlassBlack(d) {
  const hSize = fitFontSize(d.headline, 72, 42, 13);
  const aSize = fitFontSize(d.accent, 52, 34, 15);

  const styles = `
    .canvas {
      background: #020306;
      display: flex; flex-direction: column; align-items: center;
      padding: ${d.isStory ? '115px 60px 80px' : '64px 56px 52px'};
    }
    .pinstripes {
      position: absolute; top: 0; left: 0; width: 420px; height: ${d.isStory ? 900 : 620}px;
      background: repeating-linear-gradient(90deg, rgba(120,190,255,0.14) 0px, rgba(120,190,255,0.14) 1.5px, transparent 1.5px, transparent 24px);
      mask-image: linear-gradient(180deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0) 95%);
      -webkit-mask-image: linear-gradient(180deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0) 95%);
      pointer-events: none;
    }
    .right-beam {
      position: absolute; right: -90px; top: -60px; width: 420px; height: ${d.H + 120}px;
      background: linear-gradient(180deg, #6d28d9 0%, #4338ca 34%, #d97706 68%, #020306 100%);
      filter: blur(78px); opacity: 0.72; pointer-events: none;
    }
    .header {
      position: relative; z-index: 4; text-align: center;
    }
    .sub-top {
      font-family: "Montserrat", sans-serif;
      font-size: 23px; font-weight: 400; letter-spacing: 0.24em; text-transform: uppercase;
      color: rgba(255,255,255,0.78);
    }
    .title-top {
      margin-top: 14px;
      font-family: "Montserrat", sans-serif;
      font-size: ${hSize}px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase;
      color: #ffffff;
    }
    .shield-wrap {
      position: relative; z-index: 3;
      margin-top: ${d.isStory ? 44 : 28}px;
      width: 940px;
      height: ${d.isStory ? 1520 : 1080}px;
      display: flex; align-items: center; justify-content: center;
    }
    .shield-svg {
      position: absolute; inset: 0; width: 100%; height: 100%;
    }
    .shield-content {
      position: relative; z-index: 5;
      width: 790px; height: 90%;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      text-align: center; padding: 20px 20px;
    }
    .shield-accent {
      font-family: "Montserrat", sans-serif;
      font-size: ${aSize}px; font-weight: 800; line-height: 1.12;
      background: linear-gradient(90deg, #ffffff 0%, #fde68a 52%, #c4b5fd 100%);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .shield-detail {
      margin-top: 24px; font-size: 36px; line-height: 1.4; font-weight: 500;
      color: rgba(241, 245, 249, 0.95); max-width: 750px;
    }
    .shield-divider {
      margin: 34px 0; width: 88px; height: 2px;
      background: linear-gradient(90deg, transparent, #f59e0b, #a78bfa, transparent);
    }
    .shield-price {
      font-family: "Montserrat", sans-serif;
      font-size: ${fitFontSize(d.price || '', 42, 24, 14)}px; font-weight: 900; letter-spacing: 0.03em; color: #ffffff;
      max-width: 480px; line-height: 1.2;
    }
    .shield-cta {
      margin-top: 28px;
      padding: 18px 46px; border-radius: 999px;
      border: 1.5px solid rgba(255,255,255,0.45);
      background: rgba(255,255,255,0.08);
      font-family: "Montserrat", sans-serif;
      font-size: 21px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: #ffffff;
    }
    .shield-web {
      margin-top: 22px; font-size: 19px; letter-spacing: 0.16em; text-transform: uppercase;
      color: rgba(255,255,255,0.68);
    }
  `;

  const body = `
    <div class="pinstripes"></div>
    <div class="right-beam"></div>

    <div class="header">
      <div class="sub-top">${renderBrandBadgeInline(d, { size: 40, fontSize: 22, color: 'rgba(255,255,255,0.88)', light: true, letterSpacing: '0.2em' })}</div>
      <div class="title-top">${esc(d.headline)}</div>
    </div>

    <div class="shield-wrap">
      <!-- Escudo de cristal ahumado 3D con refracción ámbar + violeta + brillo especular exacto -->
      <svg class="shield-svg" viewBox="0 0 720 960" preserveAspectRatio="none">
        <defs>
          <clipPath id="shieldClip">
            <path d="M120,24 L600,24 Q690,24 690,114 L690,565 Q690,855 360,936 Q30,855 30,565 L30,114 Q30,24 120,24 Z" />
          </clipPath>
          <linearGradient id="shieldRim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95" />
            <stop offset="28%" stop-color="#f59e0b" stop-opacity="0.72" />
            <stop offset="56%" stop-color="#94a3b8" stop-opacity="0.45" />
            <stop offset="82%" stop-color="#6366f1" stop-opacity="0.88" />
            <stop offset="100%" stop-color="#fde68a" stop-opacity="0.85" />
          </linearGradient>
          <radialGradient id="refrAmberTop" cx="84%" cy="10%" r="36%">
            <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.92" />
            <stop offset="55%" stop-color="#d97706" stop-opacity="0.32" />
            <stop offset="100%" stop-color="#000000" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="refrGoldBot" cx="20%" cy="76%" r="38%">
            <stop offset="0%" stop-color="#fef3c7" stop-opacity="0.95" />
            <stop offset="38%" stop-color="#f59e0b" stop-opacity="0.62" />
            <stop offset="100%" stop-color="#000000" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="refrIndigoBot" cx="46%" cy="92%" r="36%">
            <stop offset="0%" stop-color="#4f46e5" stop-opacity="0.95" />
            <stop offset="55%" stop-color="#312e81" stop-opacity="0.42" />
            <stop offset="100%" stop-color="#000000" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="topSpec" cx="28%" cy="4%" r="42%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.82" />
            <stop offset="45%" stop-color="#cbd5e1" stop-opacity="0.18" />
            <stop offset="100%" stop-color="#000000" stop-opacity="0" />
          </radialGradient>
          <filter id="blurHeavy"><feGaussianBlur stdDeviation="26" /></filter>
        </defs>

        <!-- Cuerpo de cristal ahumado con refracciones cromáticas internas -->
        <g clip-path="url(#shieldClip)">
          <rect x="0" y="0" width="720" height="960" fill="rgba(22, 24, 30, 0.78)" />
          <rect x="0" y="0" width="720" height="960" fill="url(#refrAmberTop)" filter="url(#blurHeavy)" />
          <rect x="0" y="0" width="720" height="960" fill="url(#refrGoldBot)" filter="url(#blurHeavy)" />
          <rect x="0" y="0" width="720" height="960" fill="url(#refrIndigoBot)" filter="url(#blurHeavy)" />
          <rect x="0" y="0" width="720" height="960" fill="url(#topSpec)" />
          <!-- Viñeta oscura central para nitidez editorial -->
          <ellipse cx="360" cy="460" rx="260" ry="340" fill="rgba(6,8,14,0.62)" filter="url(#blurHeavy)" />
        </g>

        <!-- Doble borde biselado especular 3D -->
        <path d="M120,24 L600,24 Q690,24 690,114 L690,565 Q690,855 360,936 Q30,855 30,565 L30,114 Q30,24 120,24 Z"
              fill="none" stroke="url(#shieldRim)" stroke-width="10" opacity="0.92" />
        <path d="M126,34 L594,34 Q678,34 678,118 L678,562 Q678,842 360,922 Q42,842 42,562 L42,118 Q42,34 126,34 Z"
              fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2" />
      </svg>

      <div class="shield-content" data-autofit data-autofit-maxh="${d.isStory ? 1375 : 980}" style="overflow:hidden;">
        <div class="shield-accent">${esc(d.accent)}</div>
        <div class="shield-detail">${esc(d.detail)}</div>
        ${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(241,245,249,0.96)', accent: '#fde68a', divider: 'rgba(255,255,255,0.26)', fontSize: d.isStory ? 30 : 24, maxItems: 3, compact: !d.isStory })}
        <div class="shield-divider"></div>
        ${d.price ? `<div class="shield-price">${esc(d.price)}</div>` : ''}
        <div class="shield-cta">${esc(d.cta)}</div>
        <div class="shield-web">${esc(d.website)}${d.whatsapp && d.whatsapp !== d.website ? ` · ${esc(d.whatsapp)}` : ''}</div>
      </div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 6) GLASS FROST METAL (Referencia exacta: flyer glass grey.png)            */
/* ========================================================================= */
function renderGlassGrey(d) {
  const hSize = fitFontSize(d.headline, 92, 52, 11);
  const aSize = fitFontSize(d.accent, 84, 48, 12);

  const styles = `
    .canvas {
      background: linear-gradient(155deg, #c6e2f8 0%, #6f94bc 48%, #0a1c3f 100%);
      display: flex; align-items: center; justify-content: center;
    }
    .frost-square {
      position: relative; z-index: 5;
      width: 950px;
      height: ${d.isStory ? 1600 : 1140}px;
      border-radius: 56px;
      background: linear-gradient(150deg, rgba(255,255,255,0.20) 0%, rgba(16,38,76,0.24) 55%, rgba(255,255,255,0.12) 100%);
      backdrop-filter: blur(38px) saturate(130%);
      -webkit-backdrop-filter: blur(38px) saturate(130%);
      border: 2px solid rgba(255,255,255,0.52);
      box-shadow: 0 40px 100px rgba(3, 14, 38, 0.45), inset 0 1px 18px rgba(255,255,255,0.42);
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '72px 54px 64px' : '50px 52px 50px'};
      text-align: center;
    }
    .top-kicker {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: 30px; font-weight: 700; letter-spacing: 0.02em; color: rgba(255,255,255,0.92);
    }
    .center-hero {
      display: flex; flex-direction: column; align-items: center;
    }
    .frost-h {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 800; line-height: 1.04; letter-spacing: -0.025em;
      color: #ffffff;
      text-shadow: 0 8px 28px rgba(4, 18, 48, 0.25);
    }
    .frost-a {
      margin-top: 8px;
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${aSize}px; font-weight: 800; line-height: 1.06; letter-spacing: -0.025em;
      color: #ffffff;
    }
    .outline-capsule {
      margin-top: 34px;
      padding: 18px 44px; border-radius: 999px;
      border: 2px solid rgba(255,255,255,0.78);
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${fitFontSize(d.price || d.cta, 28, 19, 18)}px; font-weight: 600; letter-spacing: 0.01em; color: #ffffff;
      max-width: 640px; line-height: 1.25;
    }
    .frost-detail {
      margin-top: 26px; max-width: 820px;
      font-size: 36px; line-height: 1.4; font-weight: 500; color: rgba(236, 245, 255, 0.96);
    }
    .eps-footer {
      display: inline-flex; align-items: center; gap: 16px;
    }
    .white-chip {
      background: #ffffff; color: #0b1f44;
      font-family: "Montserrat", sans-serif;
      font-size: 22px; font-weight: 900; letter-spacing: 0.04em; text-transform: uppercase;
      padding: 10px 22px; border-radius: 999px;
    }
    .eps-text {
      font-size: 25px; font-weight: 600; color: #ffffff; letter-spacing: 0.02em;
    }
  `;

  const body = `
    <canvas id="c3d-metal" class="layer-3d"></canvas>
    <div class="frost-square">
      <div class="top-kicker">${renderBrandBadgeInline(d, { size: 46, fontSize: 28, color: 'rgba(255,255,255,0.94)', light: true, letterSpacing: '0.04em', uppercase: false })}</div>

      <div class="center-hero" data-autofit data-autofit-maxh="${d.isStory ? 1280 : 860}" style="width:100%;overflow:hidden;">
        <div class="frost-h">${esc(d.headline)}</div>
        <div class="frost-a">${esc(d.accent)}</div>
        <div class="outline-capsule">${esc(d.price || d.cta)}</div>
        <div class="frost-detail">${esc(d.detail)}</div>
        ${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(236,245,255,0.97)', accent: '#bae6fd', divider: 'rgba(255,255,255,0.32)', fontSize: d.isStory ? 31 : 25, maxItems: 3, compact: !d.isStory })}
      </div>

      <div class="eps-footer">
        <span class="white-chip">${esc(d.cta)}</span>
        <span class="eps-text">${esc(d.website)}</span>
      </div>
    </div>
  `;

  return wrapHtml(d, '', styles, body, script3dMetalMonoliths('c3d-metal', d.W, d.H, d.isStory));
}

/* ========================================================================= */
/* 7) GLASS RUBY FRAME (Referencia exacta: flyer glass red.png)              */
/* ========================================================================= */
function renderGlassRed(d) {
  const hSize = fitFontSize(d.headline, 70, 42, 13);
  const aSize = fitFontSize(d.accent, 64, 38, 14);

  const styles = `
    .canvas {
      background: #480018;
      display: flex; flex-direction: column; align-items: center;
      padding: ${d.isStory ? '110px 60px 80px' : '62px 54px 52px'};
    }
    .ruby-halo {
      position: absolute; left: 50%; top: 56%; transform: translate(-50%, -50%);
      width: 940px; height: ${d.isStory ? 1240 : 940}px; border-radius: 50%;
      background: radial-gradient(circle, #ff166c 0%, #b80442 42%, #480018 76%);
      filter: blur(55px); opacity: 0.92; pointer-events: none;
    }
    .gem-a, .gem-b {
      position: absolute; z-index: 2; border-radius: 50%;
      background: radial-gradient(circle at 38% 35%, #ffc2e2 0%, #ff1e88 45%, #880036 100%);
      filter: blur(18px); opacity: 0.92; pointer-events: none;
    }
    .gem-a { width: 220px; height: 220px; right: 85px; top: ${d.isStory ? 350 : 210}px; }
    .gem-b { width: 235px; height: 235px; left: 75px; bottom: ${d.isStory ? 195 : 100}px; }
    .header { position: relative; z-index: 5; text-align: center; }
    .kicker {
      font-family: "Montserrat", sans-serif;
      font-size: 22px; font-weight: 700; letter-spacing: 0.28em; text-transform: uppercase;
      color: rgba(255, 224, 236, 0.9);
    }
    .title {
      margin-top: 12px;
      font-family: "Montserrat", sans-serif;
      font-size: ${hSize}px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; color: #ffffff;
    }
    .frame-wrap {
      position: relative; z-index: 4;
      margin-top: ${d.isStory ? 44 : 26}px;
      width: 940px; height: ${d.isStory ? 1520 : 1090}px;
      display: flex; align-items: center; justify-content: center;
    }
    .frame-svg { position: absolute; inset: 0; width: 100%; height: 100%; }
    .frame-inner {
      position: relative; z-index: 6;
      width: 680px; text-align: center;
      display: flex; flex-direction: column; align-items: center; gap: 20px;
    }
    .ruby-accent {
      font-family: "Montserrat", sans-serif;
      font-size: ${aSize}px; font-weight: 900; line-height: 1.06; color: #ffffff;
      text-shadow: 0 10px 30px rgba(72, 0, 24, 0.55);
    }
    .ruby-detail {
      font-size: 36px; line-height: 1.4; font-weight: 500; color: rgba(255, 236, 242, 0.96);
    }
    .ruby-price {
      font-family: "Montserrat", sans-serif;
      font-size: ${fitFontSize(d.price || '', 42, 24, 14)}px; font-weight: 900; color: #ffd4e5; letter-spacing: 0.03em;
      max-width: 480px; line-height: 1.2;
    }
    .ruby-cta {
      padding: 18px 48px; border-radius: 999px;
      background: rgba(255,255,255,0.16);
      border: 2px solid rgba(255,220,235,0.75);
      font-family: "Montserrat", sans-serif;
      font-size: 22px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: #ffffff;
    }
    .ruby-web {
      font-size: 20px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; color: rgba(255,224,236,0.84);
    }
  `;

  const body = `
    <div class="ruby-halo"></div>
    <div class="gem-a"></div>
    <div class="gem-b"></div>

    <div class="header">
      <div class="kicker">${renderBrandBadgeInline(d, { size: 40, fontSize: 22, color: 'rgba(255,224,236,0.94)', light: true, letterSpacing: '0.22em' })}</div>
      <div class="title">${esc(d.headline)}</div>
    </div>

    <div class="frame-wrap">
      <!-- Marco octagonal con muescas laterales y doble bisel cristalino (idéntico a flyer glass red.png) -->
      <svg class="frame-svg" viewBox="0 0 720 960" preserveAspectRatio="none">
        <defs>
          <linearGradient id="rubyFill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="rgba(255,170,205,0.34)" />
            <stop offset="50%" stop-color="rgba(165,12,68,0.22)" />
            <stop offset="100%" stop-color="rgba(255,150,195,0.38)" />
          </linearGradient>
          <linearGradient id="rubyBevel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="rgba(255,255,255,0.88)" />
            <stop offset="50%" stop-color="rgba(255,190,215,0.45)" />
            <stop offset="100%" stop-color="rgba(255,255,255,0.92)" />
          </linearGradient>
        </defs>
        <path d="M126,24 L594,24 L688,116 L688,334 L636,386 L636,574 L688,626 L688,844 L594,936 L126,936 L32,844 L32,626 L84,574 L84,386 L32,334 L32,116 Z"
              fill="url(#rubyFill)" stroke="url(#rubyBevel)" stroke-width="18" stroke-linejoin="round" opacity="0.72" />
        <path d="M134,42 L586,42 L670,124 L670,326 L618,378 L618,582 L670,634 L670,836 L586,918 L134,918 L50,836 L50,634 L102,582 L102,378 L50,326 L50,124 Z"
              fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="3" stroke-linejoin="round" />
      </svg>

      <div class="frame-inner" data-autofit data-autofit-maxh="${d.isStory ? 1320 : 930}" style="overflow:hidden;">
        <div class="ruby-accent">${esc(d.accent)}</div>
        <div class="ruby-detail">${esc(d.detail)}</div>
        ${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(255,240,245,0.97)', accent: '#ffd4e5', divider: 'rgba(255,220,235,0.36)', fontSize: d.isStory ? 30 : 24, maxItems: 3, compact: !d.isStory })}
        ${d.price ? `<div class="ruby-price">${esc(d.price)}</div>` : ''}
        <div class="ruby-cta">${esc(d.cta)}</div>
        <div class="ruby-web">${esc(d.website)}${d.whatsapp && d.whatsapp !== d.website ? ` · ${esc(d.whatsapp)}` : ''}</div>
      </div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 8) ABSTRACT 3D COIL (Referencia exacta: 9745865.jpg — Fuente: Archivo!)   */
/* ========================================================================= */
function renderAbstractCoil(d) {
  const heroWord = String(d.productName || d.headline || d.brandName).replace(/\s+/g, ' ').trim().toUpperCase();
  const rowSize = fitFontSize(heroWord, 118, 42, 10);
  const rows = [true, false, true, false, true, false, true];

  const styles = `
    .canvas {
      background:
        radial-gradient(circle at 14% 78%, rgba(192, 38, 211, 0.52) 0%, transparent 46%),
        radial-gradient(circle at 86% 14%, rgba(126, 34, 206, 0.48) 0%, transparent 44%),
        linear-gradient(160deg, #1b033c 0%, #2c0758 52%, #170233 100%);
      color: #ffffff;
      font-family: "Archivo", "Montserrat", sans-serif;
    }
    /* Textura sutil de grano editorial tipo póster impreso */
    .grain {
      position: absolute; inset: 0; opacity: 0.14; pointer-events: none;
      background-image: radial-gradient(rgba(255,255,255,0.45) 1px, transparent 0);
      background-size: 18px 18px;
    }
    .top-bar {
      position: absolute; top: ${d.isStory ? 84 : 52}px; left: 76px; right: 76px; z-index: 7; text-align: center;
    }
    .top-brand {
      font-size: 27px; font-weight: 800; letter-spacing: 0.44em; text-transform: uppercase; color: #ffffff;
    }
    .rule { height: 2px; background: rgba(255,255,255,0.78); margin: 16px 0 12px; }
    .top-sub {
      font-size: 19px; font-weight: 500; letter-spacing: 0.56em; text-transform: uppercase; color: rgba(255,255,255,0.85);
    }
    .side-l, .side-r {
      position: absolute; top: 50%; z-index: 7;
      font-size: 20px; font-weight: 700; letter-spacing: 0.24em; text-transform: uppercase;
      color: rgba(255,255,255,0.86);
    }
    .side-l { left: 46px; transform: translateY(-50%) rotate(-90deg); transform-origin: left center; }
    .side-r { right: 46px; transform: translateY(-50%) rotate(90deg); transform-origin: right center; }
    .kicker-mid {
      position: absolute; top: ${d.isStory ? 290 : 178}px; left: 0; right: 0; text-align: center; z-index: 7;
      font-size: 21px; font-weight: 600; letter-spacing: 0.34em; text-transform: uppercase; color: rgba(255,255,255,0.9);
    }
    .stack-wrap {
      position: absolute; left: 86px; right: 86px;
      top: ${d.isStory ? 360 : 230}px;
      display: flex; flex-direction: column; align-items: center;
      z-index: 6;
    }
    .stack-row {
      font-family: "Archivo", sans-serif;
      font-size: ${rowSize}px; font-weight: 900; line-height: ${d.isStory ? 1.06 : 0.96};
      letter-spacing: 0.02em; text-transform: uppercase; text-align: center;
      max-width: 100%;
    }
    .stack-row.solid {
      color: #ffffff;
      text-shadow: 0 6px 26px rgba(15, 2, 42, 0.78), 0 2px 8px rgba(15, 2, 42, 0.65);
    }
    .stack-row.outline {
      color: rgba(255,255,255,0.12);
      -webkit-text-stroke: 2px rgba(255,255,255,0.88);
      text-shadow: 0 4px 18px rgba(15, 2, 42, 0.6);
    }
    .coil-layer { position: absolute; inset: 0; z-index: 2; pointer-events: none; }
    .star { position: absolute; z-index: 3; pointer-events: none; }
    .star-a { left: 96px; top: ${d.isStory ? 295 : 180}px; }
    .star-b { right: 64px; bottom: ${d.isStory ? 720 : 470}px; }
    .footer-block {
      position: absolute; bottom: ${d.isStory ? 48 : 30}px; left: 46px; right: 46px; z-index: 8; text-align: center;
    }
    .foot-title {
      font-size: 35px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: #ffffff; line-height: 1.22;
    }
    .foot-desc {
      margin: 0 auto; max-width: 960px;
      font-size: 34px; line-height: 1.38; font-weight: 600; color: rgba(243, 232, 255, 0.97);
    }
  `;

  const body = `
    <div class="grain"></div>
    <div class="top-bar">
      <div class="top-brand">${renderBrandBadgeInline(d, { size: 42, fontSize: 26, color: '#ffffff', light: true, letterSpacing: '0.32em' })}</div>
      <div class="rule"></div>
      <div class="top-sub">${esc(d.tag)} · ${esc(d.year)}</div>
    </div>

    <div class="side-l">${esc(d.website)}</div>
    <div class="side-r">${esc(d.price || d.dateBadge)}</div>

    <div class="kicker-mid">${esc(d.cta)}</div>

    <svg class="star star-a" width="76" height="76" viewBox="0 0 80 80">
      <path d="M40,0 Q43,37 80,40 Q43,43 40,80 Q37,43 0,40 Q37,37 40,0 Z" fill="#ffffff" />
    </svg>
    <svg class="star star-b" width="54" height="54" viewBox="0 0 80 80">
      <path d="M40,0 Q43,37 80,40 Q43,43 40,80 Q37,43 0,40 Q37,37 40,0 Z" fill="#ffffff" />
    </svg>

    <div class="stack-wrap">
      ${rows.map((solid) => `<div class="stack-row ${solid ? 'solid' : 'outline'}">${esc(heroWord)}</div>`).join('')}
    </div>

    <canvas id="c3d-coil" class="coil-layer"></canvas>

    <div class="footer-block" data-autofit data-autofit-maxh="${d.isStory ? 690 : 430}" style="overflow:hidden;">
      <div class="foot-title">${esc(d.headline)} · ${esc(d.accent)}</div>
      <div class="rule"></div>
      <div class="foot-desc">${esc(d.detail)}</div>
      ${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(243,232,255,0.97)', accent: '#f0abfc', divider: 'rgba(255,255,255,0.34)', fontSize: d.isStory ? 29 : 23, maxItems: d.isStory ? 3 : 2, compact: true })}
    </div>
  `;

  return wrapHtml(d, 'family=Archivo:wght@400;600;700;800;900', styles, body, script3dRainbowCoil('c3d-coil', d.W, d.H, d.isStory));
}

/* ========================================================================= */
/* 9) FLUID AQUA 3D (Referencia exacta: flyer 1.png)                         */
/* ========================================================================= */
function renderFluidAqua(d) {
  const [w1, w2, w3] = splitThreeWords(d.headline, d.accent, 'CREA', 'TU', 'MARCA');
  const s1 = fitFontSize(w1, 148, 86, 7);
  const s2 = fitFontSize(w2, 148, 86, 7);
  const s3 = fitFontSize(w3, 148, 86, 7);

  const styles = `
    .canvas {
      background: linear-gradient(125deg, #1b95ff 0%, #1eaef0 46%, #26db7c 100%);
      color: #ffffff;
    }
    .top-left {
      position: absolute; top: 64px; left: 64px; z-index: 6;
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: 32px; font-weight: 800; line-height: 1.18; color: #ffffff;
    }
    .top-left span { display: block; font-size: 22px; font-weight: 500; opacity: 0.9; margin-top: 6px; }
    .top-right {
      position: absolute; top: 68px; right: 64px; z-index: 6;
      font-family: "Montserrat", sans-serif;
      font-size: 28px; font-weight: 200; letter-spacing: 0.16em; text-transform: uppercase; color: #ffffff;
    }
    /* Tipografía monumental vertical rotada -90deg recorriendo las curvas del tubo 3D */
    .v-word {
      position: absolute; z-index: 5;
      font-family: "Plus Jakarta Sans", sans-serif;
      font-weight: 800; color: #ffffff; letter-spacing: -0.02em; line-height: 0.9;
      transform: rotate(-90deg);
      transform-origin: left bottom;
      text-shadow: 0 10px 28px rgba(0, 62, 138, 0.28);
      white-space: nowrap;
    }
    .vw1 { font-size: ${s1}px; left: 256px; top: ${d.isStory ? 1080 : 830}px; }
    .vw2 { font-size: ${s2}px; left: 530px; top: ${d.isStory ? 1110 : 855}px; }
    .vw3 { font-size: ${s3}px; left: 790px; top: ${d.isStory ? 1140 : 880}px; }
    .bottom-strip {
      position: absolute; bottom: 44px; left: 46px; right: 46px; z-index: 8;
      display: flex; justify-content: space-between; align-items: flex-end;
    }
    .b-desc { max-width: 740px; font-size: 34px; line-height: 1.34; font-weight: 600; color: rgba(255,255,255,0.98); text-shadow: 0 3px 16px rgba(0, 48, 108, 0.52); }
    .b-cta {
      font-family: "Montserrat", sans-serif;
      font-size: 24px; font-weight: 900; letter-spacing: 0.1em; text-transform: uppercase;
      padding: 16px 34px; border-radius: 999px; background: rgba(255,255,255,0.22);
      border: 2px solid rgba(255,255,255,0.65); color: #ffffff;
    }
  `;

  const body = `
    <canvas id="c3d-aqua" class="layer-3d"></canvas>
    <div class="top-left">${renderBrandBadgeInline(d, { size: 44, fontSize: 30, color: '#ffffff', light: true, letterSpacing: '0.02em', uppercase: false })}<span>${esc(d.price || d.tag)}</span></div>
    <div class="top-right">${esc(d.website)}</div>

    <div class="v-word vw1">${esc(w1)}</div>
    <div class="v-word vw2">${esc(w2)}</div>
    <div class="v-word vw3">${esc(w3)}</div>

    <div class="bottom-strip" style="align-items:flex-end;gap:22px;">
      <div class="b-desc" data-autofit data-autofit-maxh="${d.isStory ? 660 : 380}" style="max-width:740px;overflow:hidden;">
        <div><strong>${esc(d.productName)}</strong>${d.price ? ` · ${esc(d.price)}` : ''} — ${esc(d.detail)}</div>
        ${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(255,255,255,0.98)', accent: '#fef08a', divider: 'rgba(255,255,255,0.38)', fontSize: d.isStory ? 29 : 23, maxItems: d.isStory ? 3 : 2, compact: true })}
      </div>
      <div class="b-cta" style="flex-shrink:0;">${esc(d.cta)}</div>
    </div>
  `;

  return wrapHtml(d, '', styles, body, script3dFluidAqua('c3d-aqua', d.W, d.H, d.isStory));
}

/* ========================================================================= */
/* 10) VISUAL ENERGY Y2K (Referencia exacta: flyer trimix.png)               */
/* ========================================================================= */
function renderY2kEnergy(d) {
  const line1Full = String(d.headline || d.productName || d.brandName).replace(/\s+/g, ' ').trim().toUpperCase();
  const line2Full = String(d.accent || d.priceShort || d.cta).replace(/\s+/g, ' ').trim().toUpperCase();
  const topSize = fitFontSize(line1Full, 92, 38, 12);
  const botSize = fitFontSize(line2Full, 68, 30, 14);

  const styles = `
    .canvas {
      background: linear-gradient(180deg, #2b63ff 0%, #3a72ff 54%, #dce9ff 79%, #f8faff 92%, #ffffff 100%);
      color: #ffffff;
    }
    .micro-row {
      position: absolute; top: 36px; left: 48px; right: 48px; z-index: 7;
      display: flex; justify-content: space-between; align-items: flex-start;
      font-family: "Space Grotesk", sans-serif;
      font-size: 16px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
    }
    .hero-block {
      position: absolute; top: 96px; left: 44px; right: 44px; z-index: 7;
    }
    .y2k-line1 {
      display: flex; align-items: center; justify-content: space-between; gap: 20px;
    }
    .y2k-word1 {
      font-family: "Unbounded", "Syne", sans-serif;
      font-size: ${topSize}px; font-weight: 900; line-height: 1.02; letter-spacing: -0.02em;
      color: #ffffff;
      text-shadow: 0 6px 24px rgba(15, 35, 120, 0.45);
      flex: 1;
    }
    .qr-mini {
      width: 92px; height: 92px; padding: 8px; flex-shrink: 0;
      border: 3px solid #ffffff; border-radius: 8px;
      display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px;
    }
    .qr-mini i { background: #ffffff; display: block; border-radius: 1px; }
    .qr-mini i.e { background: transparent; }
    .y2k-line2 {
      margin-top: 14px; display: flex; align-items: center; gap: 18px;
      font-family: "Unbounded", "Syne", sans-serif;
      font-size: ${botSize}px; font-weight: 900; line-height: 1.04; color: #ffffff;
      text-shadow: 0 6px 22px rgba(15, 35, 120, 0.42);
    }
    /* Óvalo hueco holográfico rosa-cian-lima (firma icónica de flyer trimix.png) */
    .holo-pill-o {
      width: 118px; flex-shrink: 0; height: 56px;
      border-radius: 999px;
      padding: 12px;
      background: linear-gradient(90deg, #ff2eb9 0%, #38bdf8 35%, #a3e635 72%, #ffffff 100%);
      display: flex; align-items: center; justify-content: center;
    }
    .holo-pill-o span {
      width: 100%; height: 100%; border-radius: 999px; background: #2f68ff; display: block;
    }
    .url-bar-row {
      margin-top: 22px; display: flex; align-items: center; justify-content: space-between; gap: 20px;
    }
    .url-pill {
      flex: 1; padding: 10px 26px; border-radius: 999px;
      border: 2px solid rgba(255,255,255,0.85);
      font-size: 18px; font-weight: 600; letter-spacing: 0.04em; color: #ffffff;
    }
    .url-note { font-size: 18px; font-weight: 700; text-align: right; color: #ffffff; }
    .v-margin-l, .v-margin-r {
      position: absolute; top: 52%; z-index: 6;
      font-size: 16px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;
      color: rgba(255,255,255,0.88);
    }
    .v-margin-l { left: 26px; transform: translateY(-50%) rotate(90deg); transform-origin: left center; }
    .v-margin-r { right: 26px; transform: translateY(-50%) rotate(-90deg); transform-origin: right center; }
    .bottom-editorial {
      position: absolute; bottom: 52px; left: 48px; right: 48px; z-index: 7;
      display: flex; justify-content: space-between; align-items: flex-end; gap: 24px;
    }
    .b-left {
      max-width: 900px;
      font-family: "Unbounded", sans-serif;
      font-size: ${d.isStory ? 48 : 38}px; font-weight: 800; line-height: 1.1;
      text-transform: uppercase; color: #2b5dff;
    }
    .b-left small {
      display: block; margin-top: 14px;
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: 34px; font-weight: 600; line-height: 1.34; text-transform: none; color: #1e3a8a;
    }
    .b-right-vert {
      writing-mode: vertical-rl; transform: rotate(180deg);
      font-family: "Unbounded", sans-serif;
      font-size: 28px; font-weight: 900; letter-spacing: 0.06em; text-transform: uppercase;
      color: #2b5dff;
    }
  `;

  const qrBits = [1,1,1,0,1, 1,0,1,1,0, 1,1,0,1,1, 0,1,1,0,1, 1,0,1,1,1];
  const body = `
    <canvas id="c3d-y2k" class="layer-3d"></canvas>

    <div class="micro-row">
      <div style="display:flex;align-items:center;gap:10px;">${renderLogoImg(d, { size: 40, radius: 10, pad: 4 })}<div>${esc(d.brandName)}<br/>EDICIÓN ${esc(d.year)}</div></div>
      <div>${esc(d.angleLabel)}</div>
      <div style="text-align:right;">${esc(d.priceShort || d.cta)}</div>
    </div>

    <div class="hero-block" data-autofit data-autofit-maxh="${d.isStory ? 420 : 320}">
      <div class="y2k-line1">
        <div class="y2k-word1">${esc(line1Full)}</div>
        <div class="qr-mini">${qrBits.map((b) => `<i class="${b ? '' : 'e'}"></i>`).join('')}</div>
      </div>
      <div class="y2k-line2">
        <div class="holo-pill-o"><span></span></div>
        <span style="flex:1;">${esc(line2Full)}</span>
      </div>
      <div class="url-bar-row">
        <div class="url-pill">visita nuestra web: ${esc(d.website)}</div>
        <div class="url-note">${esc(d.whatsapp || d.brandName)}</div>
      </div>
    </div>

    <div class="v-margin-l">${esc(d.brandName)} · ${esc(d.tag)}</div>
    <div class="v-margin-r">${esc(d.website)} · ${esc(d.cta)}</div>

    <div class="bottom-editorial">
      <div class="b-left" data-autofit data-autofit-maxh="${d.isStory ? 700 : 410}" style="overflow:hidden;">
        ${esc(d.headline)} · ${esc(d.accent)}
        <small>${esc(d.detail)}</small>
        ${renderAnglePoints(d, { ink: '#1e3a8a', subInk: '#1e40af', accent: '#2b5dff', divider: 'rgba(43,93,255,0.3)', fontSize: d.isStory ? 29 : 23, maxItems: d.isStory ? 3 : 2, compact: true })}
      </div>
      <div class="b-right-vert">${esc(d.cta)}</div>
    </div>
  `;

  return wrapHtml(d, 'family=Unbounded:wght@700;800;900&family=Space+Grotesk:wght@600;700', styles, body, script3dY2kToys('c3d-y2k', d.W, d.H, d.isStory));
}

/* ========================================================================= */
/* 11) CHROME 3D ATELIER (Referencia exacta: flyer 3d faces.png)             */
/* ========================================================================= */
function renderChromePink(d) {
  // Estilizar letras seleccionadas con grosor "quirky" grueso idéntico a HOW TO MAKE SIMPLE 3D SHAPES
  const quirky = (str) => esc(str).replace(/[OAM3P]/gi, (ch) => `<span class="q-thick">${ch}</span>`);
  const fullLines = [
    String(d.headline || '').toUpperCase(),
    String(d.accent || '').toUpperCase(),
    String(d.priceShort || d.price || d.cta || '').toUpperCase()
  ];
  const longestHeroLine = fullLines.reduce((m, s) => (s.length > m.length ? s : m), '');
  const hSize = fitFontSize(longestHeroLine, d.isStory ? 96 : 82, 42, 12);

  const styles = `
    .canvas {
      background: linear-gradient(150deg, #ff6c63 0%, #ff339c 46%, #d926ef 82%, #9333ea 100%);
      color: #ffffff;
    }
    .top-rule-bar {
      position: absolute; top: ${d.isStory ? 66 : 42}px; left: 54px; right: 54px; z-index: 6;
      display: flex; align-items: center; gap: 28px;
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: 30px; font-weight: 400; letter-spacing: 0.04em; text-transform: uppercase;
    }
    .rule-line { flex: 1; height: 3px; background: rgba(255,255,255,0.88); }
    .hero-quirky {
      position: absolute; top: ${d.isStory ? 172 : 114}px; left: 48px; right: 48px; z-index: 6;
      text-align: center;
      font-family: "Fredoka", "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 500; line-height: 1.06; letter-spacing: 0.03em; color: #ffffff;
    }
    .hero-quirky .q-thick {
      font-weight: 700;
      -webkit-text-stroke: 4px #ffffff;
      letter-spacing: 0.04em;
    }
    .mid-rule-bar {
      position: absolute; top: ${d.isStory ? 620 : 445}px; left: 54px; right: 54px; z-index: 6;
      display: flex; align-items: center; gap: 32px;
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: 40px; font-weight: 800; letter-spacing: 0.03em;
    }
    .chrome-layer { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 2; pointer-events: none; }
    .foot-bar {
      position: absolute; bottom: 44px; left: 54px; right: 54px; z-index: 6;
    }
    .foot-cols {
      display: flex; justify-content: space-between; align-items: flex-end;
      padding-bottom: 18px;
      border-bottom: 3px solid rgba(255,255,255,0.9);
      text-shadow: 0 3px 14px rgba(10, 4, 30, 0.72);
    }
    .f-left { font-size: 27px; font-weight: 700; }
    .f-right { text-align: right; font-size: 24px; font-weight: 500; }
    .f-right strong { display: block; font-size: 27px; font-weight: 800; margin-top: 2px; }
  `;

  const body = `
    <div class="top-rule-bar">
      <span>${renderBrandBadgeInline(d, { size: 44, fontSize: 28, color: '#ffffff', light: true, letterSpacing: '0.04em' })}</span>
      <div class="rule-line"></div>
      <span>${esc(d.year)}</span>
    </div>

    <div class="hero-quirky" data-autofit data-autofit-maxh="${d.isStory ? 410 : 300}" style="overflow:hidden;">
      <div>${quirky(fullLines[0])}</div>
      <div>${quirky(fullLines[1])}</div>
      <div>${quirky(fullLines[2])}</div>
    </div>

    <div class="mid-rule-bar">
      <span>${esc(d.dateBadge)}</span>
      <div class="rule-line"></div>
      <span style="font-size:${fitFontSize(d.whatsapp || d.angleLabel, 36, 20, 14)}px;">${esc(d.whatsapp || d.angleLabel)}</span>
    </div>

    <canvas id="c3d-chrome" class="chrome-layer"></canvas>

    <div class="foot-bar">
      <div class="foot-cols" style="align-items:flex-end;gap:24px;">
        <div class="f-left" data-autofit data-autofit-maxh="${d.isStory ? 620 : 370}" style="max-width:740px;font-size:33px;line-height:1.34;overflow:hidden;">
          <div>${esc(d.detail)}</div>
          ${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(255,255,255,0.97)', accent: '#fde68a', divider: 'rgba(255,255,255,0.38)', fontSize: d.isStory ? 28 : 22, maxItems: d.isStory ? 3 : 2, compact: true })}
        </div>
        <div class="f-right" style="flex-shrink:0;">Más info<strong>${esc(d.website)}</strong></div>
      </div>
    </div>
  `;

  return wrapHtml(d, 'family=Fredoka:wght@500;600;700', styles, body, script3dLiquidChromeWave('c3d-chrome', d.W, d.H, d.isStory));
}

/* ========================================================================= */
/* 12) LIQUID NEON PROMO (Referencia exacta: 8038199.jpg — Fuente: Nunito!)  */
/* ========================================================================= */
function renderLiquidPromo(d) {
  const hSize = fitFontSize(d.headline, 114, 62, 10);
  const aSize = fitFontSize(d.accent, 114, 62, 10);

  const styles = `
    .canvas {
      background: radial-gradient(circle at 22% 38%, #2e0768 0%, #1b0340 58%, #13012e 100%);
      color: #ffffff;
      font-family: "Nunito", "Montserrat", sans-serif;
    }
    .deco-svg { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; pointer-events: none; }
    .meta-layer { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 2; opacity: 0.82; pointer-events: none; }
    .top-brand {
      position: absolute; top: ${d.isStory ? 96 : 64}px; left: 74px; z-index: 6;
      font-size: 32px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
      color: rgba(255,255,255,0.92);
      text-shadow: 0 3px 14px rgba(15, 2, 42, 0.85);
    }
    .hero-left {
      position: absolute; top: ${d.isStory ? 395 : 275}px; left: 54px; max-width: 920px; z-index: 6;
      text-shadow: 0 4px 18px rgba(15, 2, 42, 0.9), 0 1px 4px rgba(15, 2, 42, 0.92);
    }
    .lead-in {
      font-size: 34px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #ffffff;
    }
    .title-white {
      margin-top: 8px;
      font-size: ${hSize}px; font-weight: 900; line-height: 0.94; letter-spacing: -0.01em;
      text-transform: uppercase; color: #ffffff;
    }
    .title-grad {
      margin-top: 6px;
      font-size: ${aSize}px; font-weight: 900; line-height: 0.96; letter-spacing: -0.01em;
      text-transform: uppercase;
      background: linear-gradient(90deg, #00f5ff 0%, #3b82f6 38%, #a855f7 68%, #ff24d4 100%);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      text-shadow: none;
      filter: drop-shadow(0 4px 16px rgba(15, 2, 42, 0.85));
    }
    .pill-outline {
      display: inline-block; margin-top: 26px;
      padding: 16px 36px; border-radius: 999px;
      border: 3px solid rgba(255,255,255,0.9);
      font-size: ${fitFontSize(d.price || d.cta, 28, 19, 18)}px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: #ffffff;
      max-width: 680px; line-height: 1.25;
    }
    .bottom-left {
      position: absolute; bottom: ${d.isStory ? 64 : 44}px; left: 54px; right: 54px; max-width: 970px; z-index: 6;
      text-shadow: 0 3px 16px rgba(15, 2, 42, 0.95), 0 1px 4px rgba(15, 2, 42, 0.95);
    }
    .bot-desc {
      font-size: 34px; line-height: 1.38; font-weight: 600; color: rgba(243, 232, 255, 0.98);
    }
    .bot-web {
      margin-top: 22px;
      font-size: 32px; font-weight: 800; letter-spacing: 0.04em; color: #ffffff;
    }
  `;

  const dotGrid = (ox, oy, cols, rows) => {
    let out = '';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        out += `<circle cx="${ox + c * 32}" cy="${oy + r * 32}" r="3.5" fill="rgba(255,255,255,0.52)" />`;
      }
    }
    return out;
  };

  const body = `
    <svg class="deco-svg" viewBox="0 0 ${d.W} ${d.H}">
      ${dotGrid(390, 46, 5, 4)}
      ${dotGrid(38, d.H - 420, 3, 5)}
      ${dotGrid(d.W - 180, d.H - 180, 4, 3)}
      <!-- Líneas orgánicas finas y aros huecos idénticos a 8038199.jpg -->
      <path d="M0,340 Q260,260 360,120 T620,0" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="2" />
      <path d="M0,${d.H * 0.72} Q220,${d.H * 0.62} 310,${d.H * 0.74} T120,${d.H}" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="2" />
      <path d="M${d.W},${d.H * 0.72} Q${d.W - 220},${d.H * 0.76} ${d.W - 190},${d.H * 0.92} T${d.W - 120},${d.H}" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="2" />
      <circle cx="315" cy="340" r="22" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="2" />
      <circle cx="290" cy="${d.H * 0.78}" r="36" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="2" />
      <circle cx="945" cy="${d.H * 0.85}" r="42" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="2" />
    </svg>

    <canvas id="c3d-meta" class="meta-layer"></canvas>

    <div class="top-brand">${renderBrandBadgeInline(d, { size: 48, fontSize: 30, color: 'rgba(255,255,255,0.95)', light: true, letterSpacing: '0.06em' })}</div>

    <div class="hero-left" data-autofit data-autofit-maxh="${d.isStory ? 620 : 480}">
      <div class="lead-in">${esc(d.tag)}</div>
      <div class="title-white">${esc(d.headline)}</div>
      <div class="title-grad">${esc(d.accent)}</div>
      <div class="pill-outline">${esc(d.price || d.cta)}</div>
    </div>

    <div class="bottom-left" data-autofit data-autofit-maxh="${d.isStory ? 760 : 470}" style="max-width:970px;overflow:hidden;">
      <div class="bot-desc">${esc(d.detail)}</div>
      ${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(243,232,255,0.98)', accent: '#38bdf8', divider: 'rgba(255,255,255,0.32)', fontSize: d.isStory ? 29 : 23, maxItems: 3, compact: true })}
      <div class="bot-web">${esc(d.website)}${d.whatsapp && d.whatsapp !== d.website ? ` · ${esc(d.whatsapp)}` : ''}</div>
    </div>
  `;

  return wrapHtml(d, 'family=Nunito:wght@400;700;800;900', styles, body, script3dPearlescentMetaballs('c3d-meta', d.W, d.H, d.isStory));
}

module.exports = {
  renderGlassNeon,
  renderGlassBlush,
  renderGlassBlack,
  renderGlassGrey,
  renderGlassRed,
  renderAbstractCoil,
  renderFluidAqua,
  renderY2kEnergy,
  renderChromePink,
  renderLiquidPromo
};
