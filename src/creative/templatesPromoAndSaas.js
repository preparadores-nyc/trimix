'use strict';

/**
 * 10 Plantillas Trimix 1-a-1: Ofertas & Social (4) + Eventos & Impacto (2) + SaaS & Comercial (4 NUEVAS)
 * + Compositor editorial limpio para Mis Templates (SIN fondo desenfocado).
 */

const { esc, clampText, formatBulletLine, renderAnglePoints, fitFontSize, renderLogoImg, renderBrandBadgeInline, renderBrandMark, wrapHtml } = require('./templateUtils');
const {
  script3dChromeKnot,
  script3dNeonPebbles,
  script3dUltimateArcs,
  script3dSocialCluster,
  script3dGoldStageTitle,
  script3dSuperSaleProps
} = require('./procedural3d');

/* ========================================================================= */
/* 13) SUPER SALE LIGHTNING (Referencia exacta: flyer super sale.png)        */
/* ========================================================================= */
function renderSuperSale(d) {
  const hSize = fitFontSize(d.headline, 124, 52, 9);
  const aSize = fitFontSize(d.accent, 112, 46, 10);
  const pSize = fitFontSize(d.price || d.cta, 52, 28, 14);

  const styles = `
    .canvas {
      background:
        radial-gradient(circle at 50% 50%, #5b14a6 0%, #3a0778 58%, #21034d 100%);
      color: #ffffff;
      display: flex; align-items: center; justify-content: center;
    }
    .sunburst {
      position: absolute; inset: -30%; z-index: 1; opacity: 0.24; pointer-events: none;
      background: repeating-conic-gradient(from 0deg, rgba(255,255,255,0.22) 0deg 8deg, transparent 8deg 20deg);
    }
    .bolt-frame { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 2; pointer-events: none; }
    .props-layer { position: absolute; inset: 0; z-index: 3; pointer-events: none; }
    .sale-core {
      position: relative; z-index: 6;
      width: 980px; display: flex; flex-direction: column; align-items: center; text-align: center;
    }
    .top-kicker {
      font-family: "Montserrat", sans-serif;
      font-size: 32px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase;
      color: #ffffff; margin-bottom: 24px;
      text-shadow: 0 4px 16px rgba(15, 0, 42, 0.55);
    }
    .ribbon {
      position: relative;
      background: linear-gradient(95deg, #ffa800 0%, #ff7b00 58%, #f95700 100%);
      transform: skewX(-10deg) rotate(-1.5deg);
      padding: 12px 46px;
      max-width: 880px;
      box-shadow: 0 24px 48px rgba(15, 2, 42, 0.52), inset 0 3px 0 rgba(255, 232, 160, 0.65);
    }
    .ribbon-1 { margin-right: 26px; }
    .ribbon-2 { margin-top: 22px; margin-left: 34px; }
    .ribbon-3 { margin-top: 26px; padding: 14px 42px; }
    .ribbon-text {
      display: block; transform: skewX(10deg);
      font-family: "Montserrat", sans-serif;
      font-weight: 900; line-height: 1.06; letter-spacing: 0.02em; text-transform: uppercase; color: #ffffff;
      text-shadow: 0 8px 0 rgba(165, 58, 0, 0.45), 0 14px 28px rgba(80, 15, 0, 0.38);
    }
    .r1-t { font-size: ${hSize}px; }
    .r2-t { font-size: ${aSize}px; }
    .r3-t { font-size: ${pSize}px; letter-spacing: 0.03em; }
    .l-bracket-tr {
      position: absolute; top: 32px; right: 24px; width: 170px; height: 150px;
      border-top: 4px solid rgba(255,255,255,0.85); border-right: 4px solid rgba(255,255,255,0.85);
      transform: skewX(-10deg); pointer-events: none;
    }
    .l-line-bl {
      margin-top: 32px; display: flex; align-items: center; gap: 24px;
      font-family: "Montserrat", sans-serif;
      font-size: 23px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase;
      color: #fde68a;
    }
    .l-line-bl::before, .l-line-bl::after {
      content: ""; width: 88px; height: 3px; background: rgba(255,255,255,0.82);
    }
  `;

  const body = `
    <div class="sunburst"></div>

    <!-- Marco 3D biselado relámpago morado sobre esquinas naranjas con semitono (exacto a flyer super sale.png) -->
    <svg class="bolt-frame" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <defs>
        <pattern id="orangeDots" width="38" height="38" patternUnits="userSpaceOnUse">
          <circle cx="19" cy="19" r="9" fill="#e65c00" opacity="0.34" />
        </pattern>
        <linearGradient id="boltOrange" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffa200" />
          <stop offset="100%" stop-color="#ff6200" />
        </linearGradient>
        <linearGradient id="boltPurple" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#9333ea" />
          <stop offset="50%" stop-color="#581c87" />
          <stop offset="100%" stop-color="#7e22ce" />
        </linearGradient>
        <filter id="boltShadow"><feDropShadow dx="0" dy="18" stdDeviation="20" flood-color="#14002e" flood-opacity="0.72" /></filter>
      </defs>
      <!-- Esquinas naranjas exteriores -->
      <path d="M0,0 L${d.W},0 L${d.W},${d.H * 0.24} L${d.W * 0.44},${d.H * 0.19} L${d.W * 0.56},${d.H * 0.04} L0,${d.H * 0.22} Z" fill="url(#boltOrange)" />
      <path d="M0,0 L${d.W},0 L${d.W},${d.H * 0.24} L${d.W * 0.44},${d.H * 0.19} L${d.W * 0.56},${d.H * 0.04} L0,${d.H * 0.22} Z" fill="url(#orangeDots)" />
      <path d="M0,${d.H} L${d.W},${d.H} L${d.W},${d.H * 0.78} L${d.W * 0.56},${d.H * 0.81} L${d.W * 0.44},${d.H * 0.96} L0,${d.H * 0.76} Z" fill="url(#boltOrange)" />
      <path d="M0,${d.H} L${d.W},${d.H} L${d.W},${d.H * 0.78} L${d.W * 0.56},${d.H * 0.81} L${d.W * 0.44},${d.H * 0.96} L0,${d.H * 0.76} Z" fill="url(#orangeDots)" />

      <!-- Borde relámpago 3D morado superior e inferior con bisel neón -->
      <path d="M-30,${d.H * 0.24} Q220,${d.H * 0.05} 565,${d.H * 0.05} L435,${d.H * 0.19} Q760,${d.H * 0.09} ${d.W + 30},${d.H * 0.16}"
            fill="none" stroke="url(#boltPurple)" stroke-width="88" stroke-linejoin="miter" filter="url(#boltShadow)" />
      <path d="M-30,${d.H * 0.24} Q220,${d.H * 0.05} 565,${d.H * 0.05} L435,${d.H * 0.19} Q760,${d.H * 0.09} ${d.W + 30},${d.H * 0.16}"
            fill="none" stroke="#d8b4fe" stroke-width="5" opacity="0.68" />

      <path d="M${d.W + 30},${d.H * 0.76} Q860,${d.H * 0.95} 515,${d.H * 0.95} L645,${d.H * 0.81} Q320,${d.H * 0.91} -30,${d.H * 0.84}"
            fill="none" stroke="url(#boltPurple)" stroke-width="88" stroke-linejoin="miter" filter="url(#boltShadow)" />
      <path d="M${d.W + 30},${d.H * 0.76} Q860,${d.H * 0.95} 515,${d.H * 0.95} L645,${d.H * 0.81} Q320,${d.H * 0.91} -30,${d.H * 0.84}"
            fill="none" stroke="#d8b4fe" stroke-width="5" opacity="0.68" />
    </svg>

    <canvas id="c3d-sale" class="props-layer"></canvas>

    <div class="sale-core" data-autofit data-autofit-maxh="${d.isStory ? 1480 : 1040}" style="overflow:hidden;">
      <div class="l-bracket-tr"></div>
      <div class="top-kicker">${renderBrandBadgeInline(d, { size: 50, fontSize: 34, color: '#ffffff', light: true, letterSpacing: '0.12em' })}</div>
      <div class="ribbon ribbon-1"><span class="ribbon-text r1-t">${esc(d.headline)}</span></div>
      <div class="ribbon ribbon-2"><span class="ribbon-text r2-t">${esc(d.accent)}</span></div>
      <div class="ribbon ribbon-3"><span class="ribbon-text r3-t">${esc(d.price || d.cta)}</span></div>
      <div style="margin-top:26px;max-width:930px;font-size:34px;line-height:1.36;font-weight:600;color:rgba(255,255,255,0.98);text-shadow:0 3px 14px rgba(15,0,42,0.62);">${esc(d.detail)}</div>
      <div style="width:100%;max-width:920px;">${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(255,255,255,0.98)', accent: '#fde047', divider: 'rgba(255,255,255,0.36)', fontSize: d.isStory ? 29 : 23, maxItems: 3, compact: true })}</div>
      <div class="l-line-bl">${esc(d.website)}${d.whatsapp && d.whatsapp !== d.website ? ` · ${esc(d.whatsapp)}` : ''}</div>
    </div>
  `;

  return wrapHtml(d, '', styles, body, script3dSuperSaleProps('c3d-sale', d.W, d.H, d.isStory));
}

/* ========================================================================= */
/* 14) ULTIMATE SALE ORBIT (Referencia exacta: 2307_w020_n001_62b_p12_62.jpg)*/
/* ========================================================================= */
function renderUltimateSale(d) {
  const hSize = fitFontSize(d.headline, 98, 48, 10);
  const aSize = fitFontSize(d.accent, 112, 52, 12);

  const styles = `
    .canvas {
      background:
        radial-gradient(circle at 18% 72%, rgba(168, 85, 247, 0.34) 0%, transparent 42%),
        radial-gradient(circle at 86% 26%, rgba(59, 130, 246, 0.34) 0%, transparent 42%),
        radial-gradient(circle at 72% 45%, rgba(236, 72, 153, 0.25) 0%, transparent 38%),
        #181b2c;
      color: #ffffff;
    }
    .circle-grid {
      position: absolute; inset: 0; z-index: 1; opacity: 0.14; pointer-events: none;
      background-image: radial-gradient(circle, transparent 62%, rgba(255,255,255,0.45) 63%, transparent 65%);
      background-size: 135px 135px;
    }
    .top-nav {
      position: absolute; top: ${d.isStory ? 76 : 48}px; left: 64px; right: 64px; z-index: 6;
      display: flex; justify-content: space-between; align-items: center;
      font-family: "Orbitron", sans-serif;
    }
    .nav-logo { font-size: 32px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: #ffffff; }
    .nav-links { display: flex; gap: 36px; font-size: 18px; font-weight: 500; letter-spacing: 0.16em; color: rgba(255,255,255,0.82); }
    .nav-links .act { border-bottom: 2px solid #ffffff; padding-bottom: 6px; color: #ffffff; }
    .center-stage {
      position: relative; z-index: 5;
      height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center;
      text-align: center; padding: 0 70px;
    }
    .orbit-svg {
      position: absolute; left: 50%; top: 47%; transform: translate(-50%, -50%);
      width: 940px; height: 420px; pointer-events: none; z-index: 4;
    }
    .futur-upper {
      position: relative; z-index: 5;
      font-family: "Orbitron", sans-serif;
      font-size: ${hSize}px; font-weight: 400; letter-spacing: 0.18em; text-transform: uppercase;
      background: linear-gradient(90deg, #ff9955 0%, #fbbf24 52%, #fb7185 100%);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      line-height: 1.05;
    }
    .script-over {
      position: relative; z-index: 6;
      margin-top: 8px;
      font-family: "Great Vibes", cursive;
      font-size: ${aSize}px; font-weight: 400; line-height: 1.04;
      color: #ffffff;
      text-shadow: 0 12px 38px rgba(10, 12, 30, 0.72), 0 0 28px rgba(255, 255, 255, 0.25);
    }
    .promo-copy {
      position: relative; z-index: 6;
      margin-top: 28px; max-width: 920px;
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: 36px; line-height: 1.38; font-weight: 600;
      color: #f0abfc;
    }
    .cta-rect {
      position: relative; z-index: 6;
      margin-top: 38px;
      background: #ffffff; color: #181b2c;
      font-family: "Orbitron", sans-serif;
      font-size: 28px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase;
      padding: 24px 56px;
      box-shadow: 0 18px 44px rgba(0,0,0,0.42);
    }
    .sub-web {
      position: relative; z-index: 6;
      margin-top: 22px; font-size: 25px; letter-spacing: 0.12em; color: rgba(255,255,255,0.86);
    }
  `;

  const body = `
    <div class="circle-grid"></div>
    <canvas id="c3d-arcs" class="layer-3d" style="z-index:2;"></canvas>

    <div class="top-nav">
      <div class="nav-logo" style="display:inline-flex;align-items:center;gap:14px;font-size:${fitFontSize(d.brandName, 30, 18, 16)}px;">${renderLogoImg(d, { size: 46, radius: 12, pad: 4 })}<span>${esc(d.brandName)}</span></div>
      <div class="nav-links" style="gap:24px;font-size:${fitFontSize(d.angleLabel, 17, 13, 18)}px;">
        <span>${esc(d.angleLabel)}</span>
        <span class="act">${esc(d.priceShort || d.price || 'HOY')}</span>
      </div>
    </div>

    <div class="center-stage">
      <!-- Órbita blanca inclinada + esfera cian brillante + destellos 4 puntas -->
      <svg class="orbit-svg" viewBox="0 0 940 420">
        <defs>
          <radialGradient id="cyanBall" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="40%" stop-color="#38bdf8" />
            <stop offset="100%" stop-color="#1d4ed8" />
          </radialGradient>
        </defs>
        <ellipse cx="470" cy="210" rx="410" ry="112" transform="rotate(-14 470 210)"
                 fill="none" stroke="rgba(255,255,255,0.82)" stroke-width="2.5" />
        <circle cx="715" cy="82" r="24" fill="url(#cyanBall)" />
        <path d="M365,32 Q367,54 388,56 Q367,58 365,80 Q363,58 342,56 Q363,54 365,32 Z" fill="#ffffff" />
        <path d="M810,230 Q812,250 832,252 Q812,254 810,274 Q808,254 788,252 Q808,250 810,230 Z" fill="#ffffff" />
        <path d="M120,285 Q124,322 162,326 Q124,330 120,368 Q116,330 78,326 Q116,322 120,285 Z" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="2" />
      </svg>

      <div data-autofit data-autofit-maxh="${d.isStory ? 1580 : 1120}" style="position:relative;z-index:6;width:100%;max-width:820px;display:flex;flex-direction:column;align-items:center;overflow:hidden;">
        <div class="futur-upper">${esc(d.headline)}</div>
        <div class="script-over">${esc(d.accent)}</div>
        <div class="promo-copy">${esc(d.detail)}</div>
        <div style="width:100%;max-width:780px;">${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(241,245,249,0.97)', accent: '#38bdf8', divider: 'rgba(255,255,255,0.3)', fontSize: d.isStory ? 29 : 23, maxItems: 3, compact: true })}</div>
        <div class="cta-rect">${esc(d.price ? `${d.cta} · ${d.priceShort || d.price}` : d.cta)}</div>
        <div class="sub-web">${esc(d.website)}${d.whatsapp && d.whatsapp !== d.website ? ` · ${esc(d.whatsapp)}` : ''}</div>
      </div>
    </div>
  `;

  return wrapHtml(d, 'family=Orbitron:wght@400;700;800&family=Great+Vibes', styles, body, script3dUltimateArcs('c3d-arcs', d.W, d.H, d.isStory));
}

/* ========================================================================= */
/* 15) SOCIAL MEDIA POP 3D (Referencia exacta: flyer social media.png)       */
/* ========================================================================= */
function renderSocialPop(d) {
  const hSize = fitFontSize(`${d.headline} ${d.accent}`, 66, 42, 16);
  const contactMain = d.whatsapp || d.price || d.cta;

  const styles = `
    .canvas {
      background: radial-gradient(circle at 50% 38%, #ffd400 0%, #ffb700 54%, #ff9500 100%);
      color: #ffffff;
    }
    .doodles { position: absolute; inset: 0; z-index: 2; opacity: 0.45; pointer-events: none; }
    .cluster-layer { position: absolute; inset: 0; z-index: 3; pointer-events: none; }
    .editorial-bot {
      position: absolute; bottom: ${d.isStory ? 56 : 36}px; left: 48px; right: 48px; z-index: 6;
      display: flex; flex-direction: column; align-items: center; text-align: center;
    }
    .split-head {
      font-family: "Montserrat", sans-serif;
      font-size: ${hSize}px; font-weight: 900; line-height: 1.04; letter-spacing: 0.01em; text-transform: uppercase;
    }
    .split-head .w { color: #ffffff; }
    .split-head .p { color: #520a86; }
    .contact-row {
      margin-top: 20px; display: flex; align-items: center; justify-content: center; gap: 36px;
    }
    .c-left { text-align: left; }
    .c-kicker {
      font-family: "Montserrat", sans-serif;
      font-size: 36px; font-weight: 600; color: #520a86; letter-spacing: 0.02em; text-transform: uppercase;
    }
    .c-big {
      font-family: "Montserrat", sans-serif;
      font-size: ${fitFontSize(contactMain, 64, 42, 13)}px; font-weight: 900; color: #520a86; line-height: 1.02;
    }
    .v-sep { width: 3px; height: 108px; background: rgba(255,255,255,0.72); }
    .c-date {
      font-family: "Montserrat", sans-serif;
      font-size: 58px; font-weight: 900; line-height: 0.94; color: #fff566; text-align: center;
    }
    .pop-desc {
      margin-top: 20px; max-width: 960px;
      font-size: 34px; line-height: 1.36; font-weight: 600; color: #ffffff;
    }
    .brand-bold {
      margin-top: 20px;
      font-family: "Montserrat", sans-serif;
      font-size: 38px; font-weight: 900; letter-spacing: 0.05em; text-transform: uppercase; color: #ffffff;
    }
    .web-frame {
      margin-top: 18px;
      padding: 12px 54px;
      border: 3px solid rgba(255,255,255,0.88);
      font-family: "Montserrat", sans-serif;
      font-size: 25px; font-weight: 600; letter-spacing: 0.14em; color: #ffffff;
    }
  `;

  const body = `
    <!-- Doodles blancos dibujados a mano alrededor del clúster 3D (idéntico a flyer social media.png) -->
    <svg class="doodles" viewBox="0 0 ${d.W} ${d.H}" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="155" cy="410" r="56" />
      <text x="155" y="428" text-anchor="middle" fill="#ffffff" stroke="none" font-size="54" font-weight="800">$</text>
      <path d="M90,640 Q120,590 165,615 Q195,580 230,615 Q260,620 250,650 L88,650 Z" />
      <path d="M715,155 Q745,105 795,125 Q835,95 875,130 Q905,138 890,168 L710,168 Z" />
      <path d="M845,255 C870,210 925,220 915,265 C910,295 875,305 875,335" stroke-width="5" />
      <circle cx="875" cy="362" r="6" fill="#ffffff" />
      <path d="M895,565 C845,515 905,470 940,515 C975,470 1035,515 985,565 L940,610 Z" />
      <ellipse cx="920" cy="690" rx="74" ry="54" />
      <path d="M265,245 Q315,215 360,245" stroke-width="5" />
    </svg>

    <canvas id="c3d-social" class="cluster-layer"></canvas>

    <div class="editorial-bot" data-autofit data-autofit-maxh="${d.isStory ? 1120 : 750}">
      <div class="split-head"><span class="w">${esc(d.headline)}</span> <span class="p">${esc(d.accent)}</span></div>

      <div class="contact-row">
        <div class="c-left">
          <div class="c-kicker">${esc(d.cta)}</div>
          <div class="c-big">${esc(contactMain)}</div>
        </div>
        <div class="v-sep"></div>
        <div class="c-date">${esc(d.dayNum)}<br/>${esc(d.monthNum)}</div>
      </div>

      <div class="pop-desc" data-autofit data-autofit-maxh="${d.isStory ? 600 : 350}" style="width:100%;overflow:hidden;">
        <div>${esc(d.detail)}</div>
        ${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(255,255,255,0.98)', accent: '#520a86', divider: 'rgba(255,255,255,0.45)', fontSize: d.isStory ? 29 : 23, maxItems: d.isStory ? 3 : 2, compact: true })}
      </div>
      <div class="brand-bold">${renderBrandBadgeInline(d, { size: 46, fontSize: 34, color: '#ffffff', light: true, letterSpacing: '0.05em' })}</div>
      <div class="web-frame">${esc(d.website)}</div>
    </div>
  `;

  return wrapHtml(d, '', styles, body, script3dSocialCluster('c3d-social', d.W, d.H, d.isStory));
}

/* ========================================================================= */
/* 16) NEON BLOBS CLUB (Referencia exacta: flyer 2.png)                      */
/* ========================================================================= */
function renderNeonBlobs(d) {
  const hSize = fitFontSize(d.headline, 92, 52, 10);
  const aSize = fitFontSize(d.accent, 64, 38, 13);

  const styles = `
    .canvas {
      background: linear-gradient(155deg, #1d28a0 0%, #171370 52%, #13044a 100%);
      color: #ffffff;
      font-family: "Montserrat", sans-serif;
    }
    .bg-wave { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; pointer-events: none; }
    .pebbles-layer { position: absolute; inset: 0; z-index: 2; pointer-events: none; }
    .top-presents {
      position: absolute; top: ${d.isStory ? 84 : 52}px; left: 0; right: 0; z-index: 6; text-align: center;
      font-size: 26px; font-weight: 300; letter-spacing: 0.24em; text-transform: uppercase;
      color: rgba(255,255,255,0.9);
    }
    .x-mark { display: block; margin-top: 18px; color: #ff5c8a; font-size: 28px; font-weight: 800; letter-spacing: 0; }
    .hero-on-blob {
      position: absolute; top: ${d.isStory ? 650 : 465}px; left: 86px; right: 86px; z-index: 6;
      text-align: center;
    }
    .blob-h {
      font-size: ${hSize}px; font-weight: 900; line-height: 0.98; text-transform: uppercase; color: #ffffff;
      text-shadow: 0 8px 24px rgba(15, 4, 58, 0.35);
    }
    .blob-a {
      margin-top: 8px;
      font-size: ${aSize}px; font-weight: 300; line-height: 1.06; letter-spacing: 0.08em; text-transform: uppercase; color: #ffffff;
    }
    .blob-year {
      margin-top: 10px;
      font-size: ${fitFontSize(d.price || d.year, 70, 32, 10)}px; font-weight: 900; line-height: 1.06; color: #ffffff;
      text-shadow: 0 8px 24px rgba(15, 4, 58, 0.35);
    }
    .lower-meta {
      position: absolute; bottom: ${d.isStory ? 116 : 92}px; left: 46px; right: 46px; z-index: 6; text-align: center;
    }
    .doors {
      font-size: 32px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: #ffffff;
    }
    .two-cols {
      margin-top: 16px; display: flex; justify-content: center; gap: 68px;
      font-size: 26px; font-weight: 300; letter-spacing: 0.06em; text-transform: uppercase; color: rgba(235, 240, 255, 0.92);
    }
    .foot-url {
      position: absolute; bottom: 52px; left: 0; right: 0; z-index: 6; text-align: center;
      font-size: 23px; font-weight: 400; letter-spacing: 0.22em; text-transform: uppercase; color: rgba(255,255,255,0.88);
    }
  `;

  const body = `
    <svg class="bg-wave" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <path d="M680,0 C510,220 790,460 440,680 C160,860 640,1040 580,${d.H} L${d.W},${d.H} L${d.W},0 Z" fill="rgba(10, 4, 52, 0.28)" />
      <!-- Acentos geométricos × y rejillas de puntos exactos de flyer 2.png -->
      <text x="145" y="${d.H * 0.24}" fill="rgba(130, 145, 255, 0.45)" font-size="24" font-weight="800" letter-spacing="10">××××</text>
      <text x="895" y="${d.H * 0.27}" fill="rgba(0, 210, 255, 0.55)" font-size="22" font-weight="800" letter-spacing="8">····</text>
      <text x="945" y="${d.H * 0.62}" fill="#00d2ff" font-size="30" font-weight="900">×</text>
      <circle cx="540" cy="${d.H * 0.69}" r="14" fill="none" stroke="rgba(165,180,252,0.45)" stroke-width="2.5" />
    </svg>

    <canvas id="c3d-pebbles" class="pebbles-layer"></canvas>

    <div class="top-presents">
      ${renderBrandBadgeInline(d, { size: 42, fontSize: 25, color: 'rgba(255,255,255,0.95)', light: true, letterSpacing: '0.2em' })}
      <span class="x-mark">×</span>
    </div>

    <div class="hero-on-blob" data-autofit data-autofit-maxh="${d.isStory ? 460 : 340}">
      <div class="blob-h">${esc(d.headline)}</div>
      <div class="blob-a">${esc(d.accent)}</div>
      <div class="blob-year">${esc(d.price || d.year)}</div>
    </div>

    <div class="lower-meta" data-autofit data-autofit-maxh="${d.isStory ? 680 : 390}" style="overflow:hidden;">
      <div class="doors">${esc(d.cta)}</div>
      <div style="margin-top:12px;font-size:33px;line-height:1.36;font-weight:600;color:rgba(241,245,255,0.98);max-width:960px;margin-left:auto;margin-right:auto;">${esc(d.detail)}</div>
      <div style="max-width:940px;margin:0 auto;">${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(235,240,255,0.97)', accent: '#38bdf8', divider: 'rgba(255,255,255,0.32)', fontSize: d.isStory ? 28 : 22, maxItems: d.isStory ? 3 : 2, compact: true })}</div>
    </div>

    <div class="foot-url">${esc(d.website)}</div>
  `;

  return wrapHtml(d, '', styles, body, script3dNeonPebbles('c3d-pebbles', d.W, d.H, d.isStory));
}

/* ========================================================================= */
/* 17) FLUZZZ CHROME 3D (Referencia exacta: flyer party 2.png)               */
/* ========================================================================= */
function renderChromeKnot(d) {
  const words = `${d.headline}`.split(/\s+/).filter(Boolean);
  const line1 = words[0] || d.brandName;
  const line2 = words.slice(1).join(' ') || d.tag.split(/\s+/)[0] || 'LIVE';
  const accWords = `${d.accent}`.split(/\s+/).filter(Boolean);
  const bot1 = accWords.slice(0, 2).join(' ') || d.brandName;
  const bot2 = accWords.slice(2).join(' ') || d.cta;

  const s1 = fitFontSize(line1, 134, 72, 7);
  const s2 = fitFontSize(line2, 134, 72, 7);
  const sb = fitFontSize(bot1, 78, 46, 11);

  const styles = `
    .canvas {
      background: #17171a;
      color: #ffffff;
    }
    .topo-svg { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; opacity: 0.24; pointer-events: none; }
    .knot-layer { position: absolute; inset: 0; z-index: 2; pointer-events: none; }
    .top-bar {
      position: absolute; top: ${d.isStory ? 62 : 42}px; left: 52px; right: 52px; z-index: 7;
      display: flex; justify-content: space-between; align-items: center;
    }
    .ticket-pill {
      padding: 12px 30px; border-radius: 999px;
      border: 2px solid rgba(255,255,255,0.68);
      font-size: 21px; font-weight: 500; color: #f4f4f5;
    }
    .social-r { display: flex; align-items: center; gap: 14px; font-size: 21px; color: #e4e4e7; }
    .soc-dot {
      width: 36px; height: 36px; border-radius: 50%; background: #ffffff; color: #17171a;
      display: inline-flex; align-items: center; justify-content: center; font-weight: 900; font-size: 16px;
    }
    .mega-top {
      position: absolute; top: ${d.isStory ? 168 : 114}px; left: 46px; right: 46px; z-index: 6;
      font-family: "Unbounded", "Syne", sans-serif; font-weight: 900; text-transform: uppercase;
      line-height: 0.96; letter-spacing: -0.02em; color: #ffffff;
      text-shadow: 0 8px 30px rgba(0, 0, 0, 0.78), 0 2px 10px rgba(0, 0, 0, 0.65);
    }
    .mega-l1 { font-size: ${s1}px; }
    .mega-l2 { font-size: ${s2}px; margin-top: 8px; }
    .mega-bot {
      position: absolute; bottom: ${d.isStory ? 590 : 385}px; left: 48px; right: 48px; z-index: 6;
      font-family: "Unbounded", "Syne", sans-serif; font-weight: 900; text-transform: uppercase;
      line-height: 1.02; color: #ffffff;
      text-shadow: 0 8px 30px rgba(0, 0, 0, 0.78), 0 2px 10px rgba(0, 0, 0, 0.65);
    }
    .mb-1 { font-size: ${sb}px; text-align: right; }
    .mb-2 { font-size: ${sb}px; margin-top: 6px; text-align: left; }
    .foot-bar {
      position: absolute; bottom: 38px; left: 44px; right: 44px; z-index: 6;
      display: flex; justify-content: space-between; align-items: flex-end; gap: 22px;
    }
    .foot-l strong { display: block; font-size: 34px; font-weight: 800; color: #ffffff; }
    .foot-l p { margin-top: 10px; font-size: 32px; line-height: 1.34; color: #f4f4f5; max-width: 860px; }
    .qr-sq {
      width: 92px; height: 92px; background: #ffffff; padding: 8px; border-radius: 6px;
      display: grid; grid-template-columns: repeat(5, 1fr); gap: 3px; flex-shrink: 0;
    }
    .qr-sq i { background: #17171a; display: block; }
    .qr-sq i.w { background: #ffffff; }
  `;

  const qr = [1,1,1,0,1, 1,0,1,1,0, 1,1,0,0,1, 0,1,1,1,0, 1,0,1,1,1];
  const body = `
    <svg class="topo-svg" viewBox="0 0 ${d.W} ${d.H}" fill="none" stroke="#ffffff" stroke-width="1.5">
      ${[140, 210, 280, 350, 420, 490].map((r, i) => `<ellipse cx="${d.W / 2}" cy="${d.H * 0.5}" rx="${r}" ry="${r * 0.78}" transform="rotate(${i * 18} ${d.W / 2} ${d.H * 0.5})" />`).join('')}
    </svg>

    <div class="top-bar">
      <div class="ticket-pill" style="display:inline-flex;align-items:center;gap:10px;">${renderLogoImg(d, { size: 32, radius: 8, pad: 3 })}<span>${esc(d.website)}</span></div>
      <div class="social-r">
        <span>${esc(d.igHandle || `@${d.brandName.toLowerCase().replace(/[^a-z0-9]/g, '')}`)}</span>
        <span class="soc-dot">f</span>
        <span class="soc-dot">ig</span>
      </div>
    </div>

    <div class="mega-top">
      <div class="mega-l1">${esc(line1)}</div>
      <div class="mega-l2">${esc(line2)}</div>
    </div>

    <canvas id="c3d-knot" class="knot-layer"></canvas>

    <div class="mega-bot">
      <div class="mb-1">${esc(bot1)}</div>
      <div class="mb-2">${esc(bot2)}</div>
    </div>

    <div class="foot-bar">
      <div class="foot-l" data-autofit data-autofit-maxh="${d.isStory ? 540 : 330}" style="flex:1;overflow:hidden;">
        <strong>${esc(d.dateBadge)} | ${esc(d.price || d.cta)} | ${esc(d.brandName)}</strong>
        <p>${esc(d.detail)}</p>
        ${renderAnglePoints(d, { ink: '#ffffff', subInk: '#f4f4f5', accent: '#ffffff', divider: 'rgba(255,255,255,0.3)', fontSize: d.isStory ? 28 : 22, maxItems: d.isStory ? 3 : 2, compact: true })}
      </div>
      <div class="qr-sq">${qr.map((b) => `<i class="${b ? '' : 'w'}"></i>`).join('')}</div>
    </div>
  `;

  return wrapHtml(d, 'family=Unbounded:wght@800;900', styles, body, script3dChromeKnot('c3d-knot', d.W, d.H, d.isStory));
}

/* ========================================================================= */
/* 18) GOLD STAGE 3D (Referencia exacta: flyer party.png)                    */
/* ========================================================================= */
function renderGoldStage(d) {
  const styles = `
    .canvas {
      background: radial-gradient(circle at 50% 42%, #8a3d00 0%, #4d1900 45%, #190600 100%);
      color: #ffffff;
    }
    .beams {
      position: absolute; inset: -15%; z-index: 1; opacity: 0.42; pointer-events: none;
      background:
        conic-gradient(from -25deg at 50% 42%,
          rgba(255,190,40,0.28) 0deg 14deg, transparent 14deg 36deg,
          rgba(255,165,20,0.22) 36deg 52deg, transparent 52deg 90deg,
          rgba(255,190,40,0.28) 90deg 108deg, transparent 108deg 145deg,
          rgba(255,165,20,0.24) 145deg 168deg, transparent 168deg 215deg,
          rgba(255,190,40,0.28) 215deg 236deg, transparent 236deg 290deg,
          rgba(255,165,20,0.22) 290deg 315deg, transparent 315deg 360deg);
    }
    .top-present {
      position: absolute; top: ${d.isStory ? 96 : 64}px; left: 0; right: 0; z-index: 6; text-align: center;
      font-family: "Montserrat", sans-serif;
      font-size: 32px; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; color: #fef3c7;
    }
    .side-specs {
      position: absolute; top: ${d.isStory ? 245 : 158}px; left: 68px; right: 68px; z-index: 6;
      display: flex; justify-content: space-between;
      font-family: "Anton", sans-serif; text-transform: uppercase;
    }
    .spec-box { line-height: 1.02; }
    .spec-box small { display: block; font-size: 38px; letter-spacing: 0.04em; color: #fef3c7; }
    .spec-box strong { display: block; font-size: 74px; letter-spacing: 0.02em; color: #ffffff; }
    .gold-emblem {
      position: absolute; left: 50%; top: ${d.isStory ? 330 : 210}px; transform: translateX(-50%);
      z-index: 2; pointer-events: none;
    }
    .title-3d-canvas { position: absolute; inset: 0; z-index: 5; pointer-events: none; }
    .stage-footer {
      position: absolute; bottom: ${d.isStory ? 44 : 30}px; left: 44px; right: 44px; z-index: 6; text-align: center;
    }
    .lineup {
      font-family: "Anton", sans-serif;
      font-size: 52px; letter-spacing: 0.05em; text-transform: uppercase; color: #ffffff;
      text-shadow: 0 6px 24px rgba(0,0,0,0.65);
    }
    .sub-lines {
      margin-top: 12px;
      font-family: "Montserrat", sans-serif;
      font-size: 32px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #fde68a;
      line-height: 1.36;
    }
  `;

  const body = `
    <div class="beams"></div>

    <div class="top-present">${renderBrandBadgeInline(d, { size: 46, fontSize: 30, color: '#fef3c7', light: true, letterSpacing: '0.2em' })}</div>

    <div class="side-specs">
      <div class="spec-box">
        <small>DISPONIBLE</small>
        <strong>${esc(d.dateBadge)}</strong>
      </div>
      <div class="spec-box" style="text-align:right;max-width:440px;">
        <small>${esc(d.price ? 'VALOR' : 'ACCESO')}</small>
        <strong style="font-size:${fitFontSize(d.priceShort || d.price || 'ONLINE', 68, 36, 9)}px;">${esc(d.priceShort || d.price || 'ONLINE')}</strong>
      </div>
    </div>

    <!-- Silueta 3D dorada retroiluminada detrás de las letras extruidas (exacto a flyer party.png) -->
    <svg class="gold-emblem" width="560" height="500" viewBox="0 0 560 500">
      <defs>
        <linearGradient id="goldFront" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fde047" />
          <stop offset="55%" stop-color="#f59e0b" />
          <stop offset="100%" stop-color="#9a3412" />
        </linearGradient>
        <linearGradient id="goldSide" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fb923c" />
          <stop offset="100%" stop-color="#7c2d12" />
        </linearGradient>
        <filter id="goldGlow"><feGaussianBlur stdDeviation="24" /></filter>
      </defs>
      <circle cx="280" cy="240" r="200" fill="#f59e0b" opacity="0.34" filter="url(#goldGlow)" />
      <!-- Arco/corona 3D extruida dorada -->
      <polygon points="280,26 510,282 475,305 280,82 85,305 50,282" fill="url(#goldSide)" />
      <polygon points="280,36 472,272 472,465 88,465 88,272" fill="url(#goldFront)" />
      <rect x="232" y="184" width="96" height="96" rx="14" fill="none" stroke="#fef08a" stroke-width="10" opacity="0.72" />
      <line x1="280" y1="184" x2="280" y2="280" stroke="#fef08a" stroke-width="8" opacity="0.72" />
      <line x1="232" y1="232" x2="328" y2="232" stroke="#fef08a" stroke-width="8" opacity="0.72" />
    </svg>

    <canvas id="c3d-gold-title" class="title-3d-canvas"></canvas>

    <div class="stage-footer" data-autofit data-autofit-maxh="${d.isStory ? 650 : 390}" style="overflow:hidden;">
      <div class="lineup">${esc(d.bullets[0]?.title || d.cta)} | ${esc(d.bullets[1]?.title || d.brandName)}</div>
      <div class="sub-lines" style="text-transform:none;letter-spacing:0.01em;font-weight:600;">
        ${esc(d.detail)}
      </div>
      <div style="max-width:960px;margin:0 auto;">${renderAnglePoints(d, { ink: '#fef3c7', subInk: 'rgba(254,243,199,0.98)', accent: '#fbbf24', divider: 'rgba(253,230,138,0.36)', fontSize: d.isStory ? 28 : 22, maxItems: d.isStory ? 3 : 2, compact: true })}</div>
      <div class="sub-lines" style="margin-top:14px;font-size:26px;">${esc(d.website)}${d.whatsapp && d.whatsapp !== d.website ? ` • ${esc(d.whatsapp)}` : ''}</div>
    </div>
  `;

  return wrapHtml(
    d,
    'family=Anton&family=Bungee',
    styles,
    body,
    script3dGoldStageTitle('c3d-gold-title', d.W, d.H, d.headline, d.accent, d.isStory)
  );
}

/* ========================================================================= */
/* 19) BOLT MINIMAL GLOW (NUEVA · Referencia exacta: flyer 4.jpeg)           */
/* ========================================================================= */
function renderBoltSaas(d) {
  const headlineFull = `${d.headline} ${d.accent}`.trim();
  const hSize = fitFontSize(headlineFull, d.isStory ? 118 : 104, 68, 22);

  const styles = `
    .canvas {
      background: #ffffff;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: ${d.isStory ? '88px 54px 68px' : '64px 54px 54px'};
      font-family: "Plus Jakarta Sans", sans-serif;
    }
    /* Resplandor inferior azul eléctrico-índigo idéntico a bolt.new (flyer 4.jpeg) */
    .blue-horizon {
      position: absolute; left: -12%; right: -12%; bottom: -8%;
      height: ${d.isStory ? '52%' : '56%'};
      background:
        radial-gradient(ellipse 68% 58% at 50% 62%, #4768ff 0%, #5c7cff 32%, rgba(96, 128, 255, 0.25) 68%, rgba(255,255,255,0) 100%);
      pointer-events: none; z-index: 1;
    }
    .bottom-navy {
      position: absolute; left: 0; right: 0; bottom: 0; height: 155px;
      background: linear-gradient(180deg, rgba(16, 36, 74, 0) 0%, rgba(16, 36, 74, 0.85) 100%);
      pointer-events: none; z-index: 2;
    }
    .top-area { position: relative; z-index: 5; }
    .bolt-brand {
      display: inline-flex; align-items: center; gap: 14px;
      font-size: 48px; font-weight: 800; font-style: italic; letter-spacing: -0.03em;
      color: #6c84d8;
    }
    .bolt-brand img {
      width: 56px; height: 56px; border-radius: 14px; object-fit: contain;
    }
    .bolt-brand .dot-ext { font-size: 28px; font-weight: 700; opacity: 0.9; }
    .bolt-headline {
      margin-top: ${d.isStory ? 66 : 40}px;
      font-size: ${hSize}px; font-weight: 700; line-height: 1.03; letter-spacing: -0.045em;
      background: linear-gradient(155deg, #4f6ef7 0%, #3746b8 32%, #1f2b3d 66%, #8896a6 100%);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      max-width: 920px;
    }
    .bolt-sub {
      margin-top: 28px; max-width: 940px;
      font-size: 40px; line-height: 1.38; font-weight: 500; color: #334155;
    }
    /* Barra de prompt cristalina interactiva inferior (idéntica a flyer 4.jpeg) */
    .prompt-glass {
      position: relative; z-index: 6;
      width: 100%;
      min-height: ${d.isStory ? 310 : 258}px;
      border-radius: 30px;
      background: linear-gradient(180deg, rgba(242,246,255,0.88) 0%, rgba(228,236,255,0.82) 100%);
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
      border: 2.5px solid rgba(255,255,255,0.92);
      box-shadow: 0 32px 84px rgba(15, 23, 66, 0.36), inset 0 2px 10px rgba(255,255,255,0.85);
      padding: 40px 44px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .prompt-text {
      font-size: 34px; font-weight: 500; color: #1e293b; letter-spacing: -0.015em; line-height: 1.35;
    }
    .prompt-bottom {
      display: flex; justify-content: space-between; align-items: center; margin-top: 32px;
    }
    .plus-mark {
      font-size: 46px; font-weight: 300; color: #1e293b; line-height: 1;
    }
    .blue-pill-cta {
      display: inline-flex; align-items: center; gap: 16px;
      background: linear-gradient(90deg, #1694f8 0%, #1078ee 100%);
      color: #ffffff;
      font-size: 30px; font-weight: 700; letter-spacing: -0.01em;
      padding: 22px 44px; border-radius: 999px;
      box-shadow: 0 14px 32px rgba(16, 120, 238, 0.42);
    }
  `;

  const body = `
    <div class="blue-horizon"></div>
    <div class="bottom-navy"></div>

    <div class="top-area" data-autofit data-autofit-maxh="${d.isStory ? 1420 : 940}" style="overflow:hidden;">
      <div class="bolt-brand">
        ${d.logoDataUri ? `<img src="${esc(d.logoDataUri)}" alt="${esc(d.brandName)}" />` : ''}
        <span>${esc(d.brandName)}</span>
        <span class="dot-ext">· ${esc(d.website)}</span>
      </div>

      <div class="bolt-headline">${esc(headlineFull)}</div>
      <div class="bolt-sub">${esc(d.detail)}</div>
      ${renderAnglePoints(d, { ink: '#0f172a', subInk: '#334155', accent: '#2563eb', divider: 'rgba(15,23,42,0.18)', fontSize: d.isStory ? 32 : 26, maxItems: 3, compact: !d.isStory })}
    </div>

    <div class="prompt-glass">
      <div class="prompt-text">Quiero ${esc(d.productName)}${d.price ? ` (${esc(d.price)})` : ''} para avanzar hoy...</div>
      <div class="prompt-bottom">
        <span class="plus-mark">+</span>
        <div class="blue-pill-cta">
          <span>${esc(d.cta)}</span>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="#ffffff"><path d="M3 20v-6l8-2-8-2V4l19 8-19 8z"/></svg>
        </div>
      </div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 20) BUZZ BEFORE/AFTER (NUEVA · Referencia exacta: flyer 5.jpeg)           */
/* ========================================================================= */
function renderBuzzProof(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 86 : 72, 48, 16);
  const aSize = fitFontSize(d.accent, d.isStory ? 74 : 64, 44, 18);

  const styles = `
    .canvas {
      background: #ffffff;
      color: #0b0b0f;
      font-family: "Plus Jakarta Sans", sans-serif;
    }
    .pink-edge-glow {
      position: absolute; right: -120px; top: 0; bottom: 0; width: 340px;
      background: linear-gradient(180deg, rgba(251,113,133,0.45) 0%, rgba(244,63,94,0.38) 55%, rgba(251,146,60,0.18) 100%);
      filter: blur(75px); pointer-events: none; z-index: 1;
    }
    .halftone-tr {
      position: absolute; top: 0; right: 0; width: 270px; height: 390px; z-index: 1; pointer-events: none;
      background-image: radial-gradient(#fb7185 5px, transparent 5.5px);
      background-size: 20px 20px;
      mask-image: linear-gradient(225deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 78%);
      -webkit-mask-image: linear-gradient(225deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 78%);
    }
    .halftone-bl {
      position: absolute; bottom: 0; left: 0; width: 250px; height: 300px; z-index: 1; pointer-events: none;
      background-image: radial-gradient(#fb7185 4.5px, transparent 5px);
      background-size: 18px 18px;
      mask-image: linear-gradient(45deg, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0) 72%);
      -webkit-mask-image: linear-gradient(45deg, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0) 72%);
    }
    .layout {
      position: relative; z-index: 4; height: 100%;
      padding: ${d.isStory ? '72px 54px 60px' : '54px 44px 48px'};
      display: ${d.isStory ? 'flex' : 'grid'};
      ${d.isStory ? 'flex-direction: column; justify-content: center; gap: 46px;' : 'grid-template-columns: 1.02fr 0.98fr; gap: 28px; align-items: center;'}
    }
    .left-col { display: flex; flex-direction: column; justify-content: center; }
    .brand-row { margin-bottom: ${d.isStory ? 26 : 26}px; }
    .h-black {
      font-size: ${hSize}px; font-weight: 800; line-height: 0.98; letter-spacing: -0.04em; color: #050508;
    }
    .h-grad {
      font-size: ${aSize}px; font-weight: 800; line-height: 1.04; letter-spacing: -0.04em;
      background: linear-gradient(95deg, #e11d48 0%, #f97316 100%);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .accent-quote {
      margin-top: ${d.isStory ? 24 : 26}px;
      padding-left: 22px; border-left: 5px solid #f97316;
      font-size: ${d.isStory ? 35 : 30}px; line-height: 1.32; font-weight: 800; color: #0b0b0f;
    }
    .accent-quote .or { color: #ea580c; }
    .cta-wrap { position: relative; margin-top: ${d.isStory ? 26 : 34}px; display: inline-flex; width: fit-content; }
    .cta-grad-btn {
      padding: ${d.isStory ? '22px 48px' : '22px 44px'}; border-radius: 18px;
      background: linear-gradient(90deg, #f97316 0%, #e11d48 100%);
      color: #ffffff;
      font-size: ${d.isStory ? 30 : 26}px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase;
      box-shadow: 0 22px 46px rgba(225, 29, 72, 0.34);
    }
    .spark-lines { position: absolute; top: -24px; right: -28px; }
    .right-col { display: flex; flex-direction: column; gap: ${d.isStory ? 20 : 18}px; position: relative; }
    .chat-card {
      position: relative;
      background: #ffffff; border-radius: 26px; padding: ${d.isStory ? '24px 30px' : '22px 24px'};
      box-shadow: 0 20px 54px rgba(15, 23, 42, 0.13);
      border: 1px solid rgba(15, 23, 42, 0.05);
      display: flex; align-items: center; gap: 20px;
    }
    .chat-card.tilted { transform: rotate(${d.isStory ? '1.2deg' : '2.2deg'}); }
    .avatar-circle {
      width: ${d.isStory ? 76 : 66}px; height: ${d.isStory ? 76 : 66}px; border-radius: 50%; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      font-size: 30px; font-weight: 800; color: #ffffff;
    }
    .av-bad { background: linear-gradient(135deg, #475569, #1e293b); }
    .av-good { background: linear-gradient(135deg, #f97316, #ec4899); }
    .chat-txt strong { display: block; font-size: ${d.isStory ? 26 : 22}px; font-weight: 800; color: #0f172a; }
    .chat-txt p { margin-top: 4px; font-size: ${d.isStory ? 28 : 22}px; line-height: 1.32; color: #334155; font-weight: 500; }
    .status-dot {
      position: absolute; top: -14px; right: -10px;
      width: 48px; height: 48px; border-radius: 50%;
      border: 4px solid #ffffff;
      display: flex; align-items: center; justify-content: center;
      color: #ffffff; font-size: 24px; font-weight: 900;
      box-shadow: 0 10px 22px rgba(0,0,0,0.18);
    }
    .dot-x { background: #ef4444; }
    .dot-ok { background: #22c55e; }
    .time-pill {
      align-self: center;
      padding: ${d.isStory ? '14px 28px' : '12px 22px'}; border-radius: 16px;
      font-size: ${d.isStory ? 24 : 19}px; font-weight: 700; color: #ffffff;
      box-shadow: 0 12px 28px rgba(0,0,0,0.16);
      text-align: center;
    }
    .pill-dark { background: #26262b; }
    .pill-dark span { color: #f87171; display: block; font-size: ${d.isStory ? 22 : 17}px; margin-top: 2px; }
    .pill-orange { background: linear-gradient(90deg, #f97316, #e11d48); }
    .inbox-card {
      margin-top: 6px;
      background: #ffffff; border-radius: 26px; padding: ${d.isStory ? '26px 32px' : '22px 24px'};
      transform: rotate(${d.isStory ? '1deg' : '2.4deg'});
      box-shadow: 0 26px 64px rgba(15, 23, 42, 0.16);
      border: 1px solid rgba(15, 23, 42, 0.06);
    }
    .inbox-head {
      display: flex; justify-content: space-between; align-items: center;
      padding-bottom: 14px; border-bottom: 1.5px solid #f1f5f9;
      font-size: ${d.isStory ? 22 : 17}px; font-weight: 800; letter-spacing: 0.06em; color: #0f172a;
    }
    .mini-dots { display: flex; gap: 8px; }
    .mini-dots i { width: 15px; height: 15px; border-radius: 50%; display: block; }
    .inbox-row {
      display: flex; justify-content: space-between; align-items: center; gap: 16px;
      padding: ${d.isStory ? '14px 0' : '11px 0'}; border-bottom: 1px solid #f1f5f9;
    }
    .inbox-row:last-child { border-bottom: none; padding-bottom: 0; }
    .inbox-row strong { display: block; font-size: ${d.isStory ? 27 : 21}px; color: #0f172a; }
    .inbox-row span { font-size: ${d.isStory ? 25 : 19}px; color: #475569; }
    .inbox-time { font-size: ${d.isStory ? 24 : 18}px; font-weight: 800; color: #475569; white-space: nowrap; }
    .scribble-svg { position: absolute; right: 14px; top: ${d.isStory ? '52%' : '44%'}; pointer-events: none; z-index: 2; }
  `;

  const body = `
    <div class="pink-edge-glow"></div>
    <div class="halftone-tr"></div>
    <div class="halftone-bl"></div>
    <!-- Garabato negro de frustración exacto de flyer 5.jpeg (detrás de las tarjetas) -->
    <svg class="scribble-svg" width="128" height="128" viewBox="0 0 120 120" fill="none" stroke="#09090b" stroke-width="1.8">
      <path d="M60,18 C95,12 108,52 94,84 C78,112 28,108 18,76 C8,42 36,12 72,22 C104,32 100,88 64,96 C26,104 16,52 44,30 C74,8 110,48 82,82 C54,114 22,74 38,44 C56,16 92,42 74,76" />
    </svg>

    <div class="layout">
      <div class="left-col" data-autofit data-autofit-maxh="${d.isStory ? 840 : 1220}" style="overflow:hidden;">
        <div class="brand-row">${renderBrandMark(d, { light: false, size: 54 })}</div>
        <div class="h-black">${esc(d.headline)}</div>
        <div class="h-grad">${esc(d.accent)}</div>

        <div class="accent-quote">
          ${esc(d.detail)} <span class="or">· ${esc(d.brandName)}</span>
        </div>
        ${d.customNote ? `<div style="margin-top:16px;font-size:${d.isStory ? 28 : 23}px;line-height:1.34;font-weight:700;color:#be185d;">${esc(d.customNote)}</div>` : ''}

        <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;margin-top:${d.isStory ? 24 : 30}px;">
          <div class="cta-wrap" style="margin-top:0;">
            <div class="cta-grad-btn">${esc(d.cta)}</div>
            <svg class="spark-lines" width="44" height="44" viewBox="0 0 44 44" fill="none" stroke="#18181b" stroke-width="3" stroke-linecap="round">
              <line x1="8" y1="22" x2="12" y2="6" />
              <line x1="18" y1="28" x2="32" y2="14" />
              <line x1="22" y1="36" x2="38" y2="34" />
            </svg>
          </div>
          <div style="font-size:${d.isStory ? 25 : 21}px;font-weight:800;letter-spacing:0.04em;color:#475569;">${esc(d.website)}${d.whatsapp && d.whatsapp !== d.website ? ` · ${esc(d.whatsapp)}` : ''}</div>
        </div>
      </div>

      <div class="right-col" data-autofit data-autofit-maxh="${d.isStory ? 1120 : 1220}">
        <!-- Antes: mensaje frustrado -->
        <div class="chat-card">
          <div class="avatar-circle av-bad">${esc(d.painUser.replace('@', '').charAt(0).toUpperCase() || 'C')}</div>
          <div class="chat-txt">
            <strong>${esc(d.painUser)}</strong>
            <p>${esc(d.painMsg)}</p>
          </div>
          <div class="status-dot dot-x">✕</div>
        </div>
        <div class="time-pill pill-dark">Sin ${esc(d.brandName)}<span>${esc(d.painPill)}</span></div>

        <!-- Después: cliente feliz -->
        <div class="chat-card tilted">
          <div class="avatar-circle av-good">${esc(d.winUser.replace('@', '').charAt(0).toUpperCase() || 'F')}</div>
          <div class="chat-txt">
            <strong>${esc(d.winUser)}</strong>
            <p>${esc(d.winMsg)}</p>
          </div>
          <div class="status-dot dot-ok">✓</div>
        </div>
        <div class="time-pill pill-orange">Con ${esc(d.brandName)} · ${esc(d.priceShort || d.price || 'respuesta inmediata')}</div>

        <!-- Tarjeta inclinada de resultados / bandeja unificada -->
        <div class="inbox-card">
          <div class="inbox-head">
            <span style="font-size:${fitFontSize(`SOLUCIÓN · ${d.brandName}`, d.isStory ? 22 : 17, 15, 24)}px;line-height:1.25;">SOLUCIÓN · ${esc(d.brandName.toUpperCase())}</span>
            <div class="mini-dots" style="flex-shrink:0;">
              <i style="background:#ec4899;"></i>
              <i style="background:#22c55e;"></i>
              <i style="background:#2563eb;"></i>
            </div>
          </div>
          ${d.bullets.slice(0, 3).map((b, i) => {
            const tClean = String(b.title || '').trim();
            const dClean = String(b.desc || '').trim();
            const tLow = tClean.toLowerCase().replace(/[.!?]+$/, '');
            const dLow = dClean.toLowerCase().replace(/[.!?]+$/, '');
            const sameOrPrefix = !dClean || dLow === tLow || dLow.startsWith(tLow) || tLow.startsWith(dLow);
            const primaryText = sameOrPrefix ? (dClean.length >= tClean.length ? dClean : tClean) : tClean;
            const secondaryText = sameOrPrefix ? `Incluido en ${d.brandName}` : dClean;
            return `
            <div class="inbox-row">
              <div style="min-width:0;flex:1;">
                <strong style="line-height:1.3;">${esc(primaryText)}</strong>
                <span style="display:block;line-height:1.35;margin-top:2px;">${esc(secondaryText)}</span>
              </div>
              <div class="inbox-time">${esc(b.time || `${i + 1} min`)}</div>
            </div>
          `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 21) 3D DIRECTION SIGNPOST (NUEVA · Referencia exacta: flyer 6.jpeg)       */
/* ========================================================================= */
function renderSignpost3d(d) {
  const hSize = fitFontSize(d.headline, 94, 58, 12);
  const aSize = fitFontSize(d.accent, 68, 44, 18);

  const styles = `
    .canvas {
      background:
        radial-gradient(circle at 50% 96%, #3b82f6 0%, #2563eb 36%, #3b1c8c 72%, #2b0f63 100%);
      color: #ffffff;
      font-family: "Plus Jakarta Sans", sans-serif;
    }
    .neon-arc-l, .neon-arc-r {
      position: absolute; border-radius: 50%; pointer-events: none; z-index: 1;
      border: 4px solid #67e8f9;
      box-shadow: 0 0 28px #22d3ee, 0 0 80px rgba(34, 211, 238, 0.72), inset 0 0 42px rgba(34, 211, 238, 0.45);
    }
    .neon-arc-r { width: 420px; height: 420px; right: -250px; top: ${d.isStory ? 180 : 90}px; }
    .neon-arc-l { width: 420px; height: 420px; left: -275px; bottom: ${d.isStory ? 260 : 120}px; }
    .dots-l, .dots-r {
      position: absolute; width: 92px; height: 220px; z-index: 1; opacity: 0.42; pointer-events: none;
      background-image: radial-gradient(#ffffff 3px, transparent 3.5px);
      background-size: 18px 18px;
    }
    .dots-l { left: 16px; top: 38%; }
    .dots-r { right: 16px; top: 54%; }
    .top-brand { position: absolute; top: ${d.isStory ? 74 : 46}px; left: 54px; z-index: 6; }
    .head-center {
      position: absolute; top: ${d.isStory ? 200 : 138}px; left: 54px; right: 54px; z-index: 6; text-align: center;
    }
    .head-bold { font-size: ${hSize}px; font-weight: 800; line-height: 1.02; letter-spacing: -0.03em; color: #ffffff; }
    .head-light { margin-top: 8px; font-size: ${aSize}px; font-weight: 300; line-height: 1.08; color: rgba(255,255,255,0.94); }

    /* Poste metálico 3D central */
    .pole-stage {
      position: absolute; left: 0; right: 0;
      top: ${d.isStory ? 465 : 345}px; bottom: 0;
      z-index: 4;
    }
    .pole-cylinder {
      position: absolute; left: 50%; top: 58px; bottom: 0; transform: translateX(-50%);
      width: 74px; border-radius: 36px 36px 0 0;
      background: linear-gradient(90deg, #94a3b8 0%, #f8fafc 28%, #ffffff 48%, #cbd5e1 72%, #64748b 100%);
      box-shadow: 0 0 40px rgba(15, 23, 66, 0.45);
      z-index: 4;
    }
    .pole-cap {
      position: absolute; top: -10px; left: 0; right: 0; height: 22px; border-radius: 50%;
      background: linear-gradient(90deg, #6d28d9, #a855f7, #4c1d95);
    }
    .pole-flare {
      position: absolute; left: 50%; top: 44px; transform: translate(-55%, -50%);
      width: 240px; height: 240px; z-index: 5; pointer-events: none;
      background: radial-gradient(circle, #ffffff 0%, rgba(165, 243, 252, 0.85) 18%, rgba(56, 189, 248, 0) 64%);
    }
    .rows-grid {
      position: relative; z-index: 6;
      padding-top: ${d.isStory ? 175 : 118}px;
      display: flex; flex-direction: column; gap: ${d.isStory ? 46 : 24}px;
    }
    .sign-row {
      display: flex; align-items: center; justify-content: center;
    }
    /* Flechas 3D verdes (izquierda = antes/problemas) */
    .arrow-left {
      position: relative; width: 446px; height: ${d.isStory ? 164 : 128}px;
      margin-right: -8px;
      background: linear-gradient(180deg, #22e66a 0%, #10c453 100%);
      clip-path: polygon(13% 0%, 100% 8%, 100% 92%, 13% 100%, 0% 50%);
      display: flex; align-items: center; gap: 14px;
      padding: 12px 20px 12px 48px;
      box-shadow: 0 18px 34px rgba(10, 12, 42, 0.45);
      transform: perspective(600px) rotateY(8deg);
    }
    .arrow-left span {
      font-size: 32px; font-weight: 800; line-height: 1.14; color: #051810;
    }
    /* Abrazadera 3D metálica púrpura */
    .bracket {
      width: 84px; height: ${d.isStory ? 116 : 94}px; border-radius: 10px;
      background: linear-gradient(90deg, #3b0764 0%, #9333ea 35%, #c084fc 52%, #6b21a8 82%, #2e1065 100%);
      box-shadow: 0 10px 24px rgba(10, 6, 36, 0.55), inset 0 2px 3px rgba(255,255,255,0.45);
      z-index: 8; flex-shrink: 0;
    }
    /* Flechas 3D blancas brillantes (derecha = beneficios con la marca) */
    .arrow-right {
      position: relative; width: 446px; height: ${d.isStory ? 164 : 128}px;
      margin-left: -8px;
      background: linear-gradient(180deg, #ffffff 0%, #dbeafe 100%);
      clip-path: polygon(0% 8%, 87% 0%, 100% 50%, 87% 100%, 0% 92%);
      display: flex; align-items: center; justify-content: space-between; gap: 14px;
      padding: 12px 46px 12px 24px;
      box-shadow: 0 18px 34px rgba(10, 12, 42, 0.42);
      transform: perspective(600px) rotateY(-8deg);
    }
    .arrow-right span {
      font-size: 32px; font-weight: 800; line-height: 1.14; color: #1d4ed8;
    }
    .icon-badge {
      width: 44px; height: 44px; border-radius: 50%; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      font-size: 22px; font-weight: 900; color: #ffffff;
      box-shadow: 0 6px 14px rgba(0,0,0,0.22);
    }
    .ic-red { background: #ef4444; }
    .ic-green { background: #22c55e; }
    .bottom-bar {
      position: absolute; bottom: ${d.isStory ? 72 : 44}px; left: 54px; right: 54px; z-index: 8;
      display: flex; justify-content: space-between; align-items: center; gap: 24px;
    }
    .pill-white {
      background: #ffffff; color: #2e1065;
      font-size: 28px; font-weight: 900; padding: 20px 42px; border-radius: 999px;
      box-shadow: 0 18px 38px rgba(10, 12, 52, 0.42);
    }
    .bot-note {
      max-width: 470px; text-align: right; font-size: 29px; line-height: 1.34; font-weight: 600;
      color: rgba(255,255,255,0.98);
    }
  `;

  const body = `
    <div class="neon-arc-r"></div>
    <div class="neon-arc-l"></div>
    <div class="dots-l"></div>
    <div class="dots-r"></div>

    <div class="top-brand">${renderBrandMark(d, { light: true, size: 52 })}</div>

    <div class="head-center">
      <div class="head-bold">${esc(d.headline)}</div>
      <div class="head-light">${esc(d.accent)}</div>
    </div>

    <div class="pole-stage">
      <div class="pole-cylinder"><div class="pole-cap"></div></div>
      <div class="pole-flare"></div>

      <div class="rows-grid">
        ${[0, 1, 2, 3].map((i) => {
          const pTxt = String(d.painPoints[i] || '').trim();
          const wTxt = String(d.winPoints[i] || '').trim();
          return `
          <div class="sign-row">
            <div class="arrow-left">
              <div class="icon-badge ic-red">✕</div>
              <span style="font-size:${fitFontSize(pTxt, 31, 21, 20)}px;">${esc(pTxt)}</span>
            </div>
            <div class="bracket"></div>
            <div class="arrow-right">
              <span style="font-size:${fitFontSize(wTxt, 31, 21, 20)}px;">${esc(wTxt)}</span>
              <div class="icon-badge ic-green">✓</div>
            </div>
          </div>
        `;
        }).join('')}
      </div>
    </div>

    <div class="bottom-bar" style="align-items:flex-end;left:42px;right:42px;bottom:${d.isStory ? 52 : 34}px;">
      <div class="pill-white" style="flex-shrink:0;font-size:32px;padding:22px 44px;">${esc(d.cta)}</div>
      <div class="bot-note" data-autofit data-autofit-maxh="${d.isStory ? 420 : 250}" style="max-width:468px;">
        <div>${esc(d.detail)}</div>
        ${d.customNote ? `<div style="margin-top:8px;font-weight:700;color:#fde68a;">${esc(d.customNote)}</div>` : ''}
        <div style="margin-top:10px;font-weight:800;letter-spacing:0.04em;color:#bae6fd;font-size:${fitFontSize(`${d.website} · ${d.whatsapp}`, 24, 17, 28)}px;">${esc(d.website)}${d.whatsapp && d.whatsapp !== d.website ? ` · ${esc(d.whatsapp)}` : ''}</div>
      </div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 22) 3D DECISION ROULETTE (NUEVA · Referencia exacta: flyer 7.jpeg)        */
/* ========================================================================= */
function renderRoulette3d(d) {
  const hSize = fitFontSize(d.headline, 92, 56, 14);
  const aSize = fitFontSize(d.accent, 84, 52, 16);

  const otherProds = (Array.isArray(d.allProductNames) ? d.allProductNames : [])
    .filter((n) => n && n.toLowerCase() !== d.productName.toLowerCase());
  const defaultAlts = [
    'Esperar más',
    'Cotizar tarde',
    'Hacerlo solo',
    'Seguir igual',
    'Improvisar',
    'Sin asesoría',
    'Postergar'
  ];
  const splitSliceLines = (txt) => {
    const words = String(txt || '').trim().split(/\s+/).filter(Boolean);
    if (words.length <= 1 || txt.length <= 13) return [txt];
    let bestSplit = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < words.length; i++) {
      const l1 = words.slice(0, i).join(' ');
      const l2 = words.slice(i).join(' ');
      const diff = Math.abs(l1.length - l2.length);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSplit = i;
      }
    }
    return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
  };
  const winBadge = d.priceShort && d.priceShort.length <= 10 ? d.priceShort : '+$';
  const fillerLabels = [...otherProds.slice(0, 4), ...defaultAlts];
  const slices = [
    { label: d.productName, badge: winBadge, win: true },
    ...Array.from({ length: 7 }, (_, i) => {
      const isCatalogItem = i < Math.min(4, otherProds.length);
      return {
        label: fillerLabels[i] || defaultAlts[i],
        badge: isCatalogItem ? 'PRO' : '-$',
        win: false
      };
    })
  ];

  // Generar 8 sectores SVG con geometría perfecta de 45 grados cada uno (sector 0 arriba centrado en -90°)
  const cx = 440, cy = 440, R = 408, rIn = 148;
  const sliceSvg = slices.map((sl, idx) => {
    const midDeg = -90 + idx * 45;
    const a1 = ((midDeg - 21.6) * Math.PI) / 180;
    const a2 = ((midDeg + 21.6) * Math.PI) / 180;
    const am = (midDeg * Math.PI) / 180;
    const x1 = cx + Math.cos(a1) * R, y1 = cy + Math.sin(a1) * R;
    const x2 = cx + Math.cos(a2) * R, y2 = cy + Math.sin(a2) * R;
    const ix2 = cx + Math.cos(a2) * rIn, iy2 = cy + Math.sin(a2) * rIn;
    const ix1 = cx + Math.cos(a1) * rIn, iy1 = cy + Math.sin(a1) * rIn;

    const lines = splitSliceLines(sl.label);
    const lblRadius = lines.length > 1 ? 326 : 342;
    const tx = cx + Math.cos(am) * lblRadius;
    const ty = cy + Math.sin(am) * lblRadius;
    const bx = cx + Math.cos(am) * 212;
    const by = cy + Math.sin(am) * 212;
    const ix = cx + Math.cos(am) * 274;
    const iy = cy + Math.sin(am) * 274;
    const rotText = midDeg + 90;
    const maxLineLen = lines.reduce((m, l) => Math.max(m, l.length), 0);
    const lblFs = fitFontSize('x'.repeat(maxLineLen), sl.win ? 22 : 19, 12, 11);
    const badgeFs = fitFontSize(sl.badge, 24, 12, 4);

    return `
      <path d="M ${ix1.toFixed(1)},${iy1.toFixed(1)} L ${x1.toFixed(1)},${y1.toFixed(1)} A ${R},${R} 0 0,1 ${x2.toFixed(1)},${y2.toFixed(1)} L ${ix2.toFixed(1)},${iy2.toFixed(1)} A ${rIn},${rIn} 0 0,0 ${ix1.toFixed(1)},${iy1.toFixed(1)} Z"
            fill="${sl.win ? 'url(#winSlice)' : 'url(#normSlice)'}"
            stroke="#ffffff" stroke-width="5.5" stroke-linejoin="round" />
      <g transform="translate(${tx.toFixed(1)},${ty.toFixed(1)}) rotate(${rotText})">
        <text x="0" y="${lines.length > 1 ? -Math.round(lblFs * 0.55) : 0}" text-anchor="middle" dominant-baseline="middle"
              fill="#ffffff" font-family="Fredoka, Plus Jakarta Sans, sans-serif"
              font-size="${lblFs}" font-weight="700">
          ${lines.map((ln, li) => `<tspan x="0" dy="${li === 0 ? 0 : Math.round(lblFs * 1.15)}">${esc(ln)}</tspan>`).join('')}
        </text>
      </g>
      <!-- Insignia 3D geométrica limpia en cada gajo -->
      <circle cx="${ix.toFixed(1)}" cy="${iy.toFixed(1)}" r="22" fill="${sl.win ? '#fde047' : 'rgba(255,255,255,0.28)'}" />
      <text x="${ix.toFixed(1)}" y="${(iy + 2).toFixed(1)}" text-anchor="middle" dominant-baseline="middle"
            fill="${sl.win ? '#3b0764' : '#ffffff'}" font-family="Plus Jakarta Sans, sans-serif"
            font-size="22" font-weight="900">${sl.win ? '★' : '•'}</text>
      <!-- Moneda morada +$ / -$ -->
      <circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="34" fill="${sl.win ? '#3b0764' : '#6d28d9'}" stroke="rgba(255,255,255,0.4)" stroke-width="2.5" />
      <text x="${bx.toFixed(1)}" y="${(by + 2).toFixed(1)}" text-anchor="middle" dominant-baseline="middle"
            fill="#ffffff" font-family="Fredoka, sans-serif" font-size="${badgeFs}" font-weight="700">${esc(sl.badge)}</text>
    `;
  }).join('');

  const styles = `
    .canvas {
      background: linear-gradient(180deg, #27aaf0 0%, #4d7ef2 52%, #6d28d9 100%);
      color: #ffffff;
      font-family: "Fredoka", "Plus Jakarta Sans", sans-serif;
    }
    .dots-top, .dots-bot {
      position: absolute; z-index: 1; opacity: 0.36; pointer-events: none;
      background-image: radial-gradient(#ffffff 3px, transparent 3.5px);
      background-size: 24px 24px;
    }
    .dots-top { top: 24px; left: 50%; transform: translateX(-50%); width: 220px; height: 110px; }
    .dots-bot { bottom: 260px; left: 32px; right: 32px; height: 210px; }
    .brand-tr { position: absolute; top: ${d.isStory ? 66 : 42}px; right: 54px; z-index: 6; }
    .wheel-stage {
      position: absolute; left: 50%; top: ${d.isStory ? 525 : 420}px;
      transform: translate(-50%, -50%) scale(${d.isStory ? 0.90 : 0.83});
      width: 880px; height: 880px; z-index: 4;
    }
    .bottom-cta-block {
      position: absolute; bottom: ${d.isStory ? 48 : 30}px; left: 42px; right: 42px; z-index: 6;
      text-align: center;
    }
    .big-white {
      font-family: "Fredoka", sans-serif;
      font-size: ${hSize}px; font-weight: 700; line-height: 0.96; color: #ffffff;
      text-shadow: 0 10px 28px rgba(34, 8, 92, 0.36);
    }
    .big-white-2 {
      font-family: "Fredoka", sans-serif;
      font-size: ${aSize}px; font-weight: 700; line-height: 1.02; color: #ffffff;
      text-shadow: 0 10px 28px rgba(34, 8, 92, 0.36);
    }
    .cyan-pill {
      display: inline-block; margin-top: 24px;
      background: linear-gradient(90deg, #38bdf8 0%, #22d3ee 100%);
      color: #ffffff;
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${fitFontSize(d.price ? `${d.cta} · ${d.priceShort || d.price}` : `${d.cta} · ${d.brandName}`, 26, 18, 26)}px; font-weight: 900; letter-spacing: 0.06em; text-transform: uppercase;
      padding: 16px 42px; border-radius: 999px;
      max-width: 900px; line-height: 1.2;
      box-shadow: 0 14px 32px rgba(15, 23, 82, 0.35);
    }
  `;

  const body = `
    <div class="dots-top"></div>
    <div class="dots-bot"></div>
    <div class="brand-tr">${renderBrandMark(d, { light: true, size: 50 })}</div>

    <div class="wheel-stage">
      <svg viewBox="0 0 880 880" width="880" height="880">
        <defs>
          <radialGradient id="winSlice" cx="50%" cy="20%" r="80%">
            <stop offset="0%" stop-color="#8ce6ff" />
            <stop offset="100%" stop-color="#48b4fa" />
          </radialGradient>
          <radialGradient id="normSlice" cx="50%" cy="50%" r="75%">
            <stop offset="0%" stop-color="rgba(165, 224, 255, 0.62)" />
            <stop offset="100%" stop-color="rgba(128, 168, 255, 0.44)" />
          </radialGradient>
          <filter id="wheelShadow"><feDropShadow dx="0" dy="26" stdDeviation="24" flood-color="#1e0b5c" flood-opacity="0.48" /></filter>
          <filter id="hubShadow"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#1e0b5c" flood-opacity="0.34" /></filter>
        </defs>

        <g filter="url(#wheelShadow)">
          <circle cx="440" cy="440" r="416" fill="rgba(255,255,255,0.22)" />
          ${sliceSvg}
        </g>

        <!-- Centro blanco 3D elevado -->
        <g filter="url(#hubShadow)">
          <circle cx="440" cy="440" r="154" fill="#f8fafc" />
          <!-- Reloj 3D morado minimalista -->
          <circle cx="440" cy="378" r="46" fill="#9333ea" />
          <circle cx="440" cy="378" r="34" fill="#ffffff" />
          <line x1="440" y1="378" x2="440" y2="358" stroke="#2563eb" stroke-width="5.5" stroke-linecap="round" />
          <line x1="440" y1="378" x2="458" y2="378" stroke="#6d28d9" stroke-width="5.5" stroke-linecap="round" />
          <circle cx="440" cy="378" r="5" fill="#1e1b4b" />
          <text x="440" y="468" text-anchor="middle" fill="#1e1b4b" font-family="Fredoka, sans-serif" font-size="31" font-weight="700">¿Qué eliges</text>
          <text x="440" y="502" text-anchor="middle" fill="#0ea5e9" font-family="Fredoka, sans-serif" font-size="32" font-weight="700">para hoy?</text>
        </g>

        <!-- Puntero 3D morado superior -->
        <path d="M396,14 Q388,2 404,2 L476,2 Q492,2 484,14 L448,74 Q440,86 432,74 Z"
              fill="#3b0764" stroke="#6d28d9" stroke-width="4" filter="url(#hubShadow)" />
      </svg>
    </div>

    <div class="bottom-cta-block" data-autofit data-autofit-maxh="${d.isStory ? 850 : 480}" style="overflow:hidden;">
      <div class="big-white">${esc(d.headline)}</div>
      <div class="big-white-2">${esc(d.accent)}</div>
      <div style="margin:14px auto 0;max-width:960px;font-family:'Plus Jakarta Sans',sans-serif;font-size:${d.isStory ? 33 : 25}px;line-height:1.34;font-weight:600;color:rgba(255,255,255,0.98);">${esc(d.detail)}</div>
      <div style="max-width:960px;margin:0 auto;">${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(255,255,255,0.98)', accent: '#fde047', divider: 'rgba(255,255,255,0.36)', fontSize: d.isStory ? 29 : 22, maxItems: d.isStory ? 3 : 2, compact: true })}</div>
      <div class="cyan-pill">${esc(d.price ? `${d.cta} · ${d.priceShort || d.price}` : `${d.cta} · ${d.brandName}`)}</div>
      <div style="margin-top:14px;font-family:'Plus Jakarta Sans',sans-serif;font-size:26px;font-weight:800;letter-spacing:0.06em;color:rgba(255,255,255,0.97);">${esc(d.website)}${d.whatsapp && d.whatsapp !== d.website ? ` · ${esc(d.whatsapp)}` : ''}</div>
    </div>
  `;

  return wrapHtml(d, 'family=Fredoka:wght@600;700', styles, body);
}

/* ========================================================================= */
/* COMPOSITOR PRO PARA "MIS TEMPLATES" (MISMO NIVEL QUE LAS 22 PLANTILLAS)   */
/* ========================================================================= */
function renderCustomEditorialStudio(d, tpl) {
  const c = tpl?.colors || {};
  const isDark = tpl?.dark !== false;
  const layoutStyle = String(tpl?.layoutStyle || '3d_glow_stage');
  const fontStyle = String(tpl?.fontStyle || 'unbounded');
  const bg = c.bg || (isDark ? '#0c0f1d' : '#f8fafc');
  const bg2 = c.bg2 || (isDark ? '#1e1b4b' : '#e2e8f0');
  const accent = c.accent || '#ec4899';
  const accent2 = c.accent2 || '#8b5cf6';
  const ink = c.ink || (isDark ? '#ffffff' : '#0f172a');
  const subInk = isDark ? 'rgba(255,255,255,0.94)' : 'rgba(15,23,42,0.88)';
  const divider = isDark ? 'rgba(255,255,255,0.24)' : 'rgba(15,23,42,0.16)';
  const glassBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.72)';
  const glassBorder = isDark ? 'rgba(255,255,255,0.26)' : 'rgba(15,23,42,0.12)';
  const useGlassPanel = layoutStyle === 'glass_panel' || layoutStyle === 'editorial_light';

  const headlineFont = fontStyle === 'playfair'
    ? '"Playfair Display", "Montserrat", serif'
    : fontStyle === 'montserrat'
      ? '"Montserrat", sans-serif'
      : '"Unbounded", "Montserrat", sans-serif';
  const googleFonts = fontStyle === 'playfair'
    ? 'family=Playfair+Display:wght@700;800;900&family=Unbounded:wght@800;900'
    : 'family=Unbounded:wght@800;900';

  // Si la plantilla personalizada tiene blueprint HTML 1-a-1 sintetizado, renderizarlo directamente con los datos vivos
  if (tpl?.customHtmlBlueprint?.styles && tpl?.customHtmlBlueprint?.body) {
    const bp = tpl.customHtmlBlueprint;
    const pointsHtml = renderAnglePoints(d, {
      ink,
      subInk,
      accent,
      divider,
      fontSize: d.isStory ? 28 : 22,
      maxItems: 3,
      compact: !d.isStory
    });
    const replacedBody = String(bp.body)
      .replace(/\{\{BRAND_MARK\}\}/g, renderBrandMark(d, { light: isDark, size: 52 }))
      .replace(/\{\{TAG\}\}/g, esc(d.tag))
      .replace(/\{\{HEADLINE\}\}/g, esc(d.headline))
      .replace(/\{\{ACCENT\}\}/g, esc(d.accent))
      .replace(/\{\{PRICE\}\}/g, esc(d.priceShort || d.price || ''))
      .replace(/\{\{DETAIL\}\}/g, esc(d.detail))
      .replace(/\{\{POINTS\}\}/g, pointsHtml)
      .replace(/\{\{CTA\}\}/g, esc(d.cta))
      .replace(/\{\{WEBSITE\}\}/g, esc(d.website))
      .replace(/\{\{WHATSAPP\}\}/g, esc(d.whatsapp || ''));
    return wrapHtml(d, googleFonts, `${bp.styles}\n.canvas { overflow: hidden; }`, replacedBody);
  }

  const hSize = fitFontSize(d.headline, d.isStory ? 104 : 84, 48, 12);
  const aSize = fitFontSize(d.accent, d.isStory ? 66 : 54, 38, 16);

  const styles = `
    .canvas {
      background:
        radial-gradient(circle at 84% 18%, ${accent}${isDark ? '52' : '2c'} 0%, transparent 48%),
        radial-gradient(circle at 14% 84%, ${accent2}${isDark ? '4a' : '28'} 0%, transparent 50%),
        linear-gradient(155deg, ${bg} 0%, ${bg2} 100%);
      color: ${ink};
      display: flex; flex-direction: column; justify-content: space-between;
      padding: ${d.isStory ? '96px 68px 82px' : '64px 62px 58px'};
      font-family: "Plus Jakarta Sans", sans-serif;
    }
    /* Elementos 3D volumétricos siempre DETRÁS del texto (z-index: 2) */
    .custom-3d-orb-a, .custom-3d-orb-b, .custom-3d-ring {
      position: absolute; pointer-events: none; z-index: 2; border-radius: 50%;
    }
    .custom-3d-orb-a {
      width: ${d.isStory ? 540 : 440}px; height: ${d.isStory ? 540 : 440}px;
      right: -170px; top: ${d.isStory ? 210 : 120}px;
      background: radial-gradient(circle at 30% 30%, #ffffff 0%, ${accent} 32%, ${accent2} 72%, transparent 100%);
      opacity: ${isDark ? 0.34 : 0.24};
      filter: blur(2px);
      box-shadow: inset -28px -28px 60px rgba(0,0,0,0.35), 0 30px 90px ${accent}55;
    }
    .custom-3d-orb-b {
      width: ${d.isStory ? 460 : 380}px; height: ${d.isStory ? 460 : 380}px;
      left: -165px; bottom: ${d.isStory ? 240 : 140}px;
      background: radial-gradient(circle at 35% 30%, #ffffff 0%, ${accent2} 36%, ${accent} 76%, transparent 100%);
      opacity: ${isDark ? 0.28 : 0.20};
      box-shadow: inset -20px -20px 52px rgba(0,0,0,0.28);
    }
    .custom-3d-ring {
      width: ${d.isStory ? 660 : 540}px; height: ${d.isStory ? 660 : 540}px;
      right: -230px; top: ${d.isStory ? 150 : 70}px;
      border: 3px solid ${accent}66;
      box-shadow: 0 0 42px ${accent}44;
    }
    .top-row, .main-copy, .bot-row { position: relative; z-index: 6; }
    .top-row {
      display: flex; justify-content: space-between; align-items: center; gap: 18px;
      padding-bottom: 22px; border-bottom: 2px solid ${divider};
    }
    .top-tag {
      font-family: "Montserrat", sans-serif;
      font-size: 21px; font-weight: 900; letter-spacing: 0.16em; text-transform: uppercase;
      padding: 10px 22px; border-radius: 999px;
      background: linear-gradient(90deg, ${accent}, ${accent2});
      color: #ffffff;
      box-shadow: 0 10px 26px ${accent}44;
      white-space: nowrap;
    }
    .main-copy {
      margin: auto 0;
      ${useGlassPanel ? `
        padding: ${d.isStory ? '44px 42px' : '34px 36px'};
        border-radius: 36px;
        background: ${glassBg};
        border: 2px solid ${glassBorder};
        backdrop-filter: blur(22px);
        box-shadow: 0 28px 70px rgba(0,0,0,${isDark ? '0.32' : '0.10'});
      ` : ''}
    }
    .hero-big {
      font-family: ${headlineFont};
      font-size: ${hSize}px; font-weight: 900; line-height: 1.02; letter-spacing: -0.025em;
      color: ${ink};
      ${isDark ? `text-shadow: 0 12px 32px rgba(0,0,0,0.42);` : ''}
    }
    .hero-acc {
      margin-top: 16px;
      font-family: "Montserrat", sans-serif;
      font-size: ${aSize}px; font-weight: 800; line-height: 1.12;
      color: ${accent};
    }
    .hero-detail {
      margin-top: 22px; max-width: 940px;
      font-size: ${d.isStory ? 38 : 30}px; line-height: 1.36; font-weight: 600; color: ${subInk};
    }
    .hero-custom-note {
      margin-top: 16px;
      font-size: ${d.isStory ? 30 : 24}px; line-height: 1.34; font-weight: 700;
      color: ${isDark ? '#fde047' : accent2};
    }
    .bot-row {
      display: flex; justify-content: space-between; align-items: center; gap: 22px;
      padding-top: 24px; border-top: 2px solid ${divider};
    }
    .cta-btn {
      padding: ${d.isStory ? '22px 44px' : '18px 36px'}; border-radius: 999px;
      background: linear-gradient(90deg, ${accent}, ${accent2});
      color: #ffffff;
      font-family: "Montserrat", sans-serif;
      font-size: ${fitFontSize(d.price ? `${d.cta} · ${d.priceShort || d.price}` : d.cta, 26, 18, 22)}px;
      font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase;
      box-shadow: 0 16px 36px ${accent}52;
      flex-shrink: 0;
    }
    .web-right {
      text-align: right; font-size: ${d.isStory ? 26 : 22}px; font-weight: 800; color: ${ink};
      min-width: 0;
    }
    .web-right small { display: block; font-size: ${d.isStory ? 22 : 19}px; font-weight: 600; opacity: 0.82; margin-top: 4px; }
  `;

  const body = `
    <div class="custom-3d-orb-a"></div>
    <div class="custom-3d-ring"></div>
    <div class="custom-3d-orb-b"></div>

    <div class="top-row">
      ${renderBrandMark(d, { light: isDark, size: 54 })}
      <div class="top-tag">${esc(d.tag)}</div>
    </div>

    <div class="main-copy" data-autofit data-autofit-maxh="${d.isStory ? 1360 : 900}" style="overflow:hidden;">
      <div class="hero-big">${esc(d.headline)}</div>
      <div class="hero-acc">${esc(d.accent)}</div>
      <div class="hero-detail">${esc(d.detail)}</div>
      ${d.customNote ? `<div class="hero-custom-note">${esc(d.customNote)}</div>` : ''}
      ${renderAnglePoints(d, { ink, subInk, accent, divider, fontSize: d.isStory ? 31 : 24, maxItems: 3, compact: !d.isStory })}
    </div>

    <div class="bot-row">
      <div class="cta-btn">${esc(d.price ? `${d.cta} · ${d.priceShort || d.price}` : d.cta)}</div>
      <div class="web-right">${esc(d.website)}<small>${esc(d.whatsapp || d.brandName)}</small></div>
    </div>
  `;

  return wrapHtml(d, googleFonts, styles, body);
}

module.exports = {
  renderSuperSale,
  renderUltimateSale,
  renderSocialPop,
  renderNeonBlobs,
  renderChromeKnot,
  renderGoldStage,
  renderBoltSaas,
  renderBuzzProof,
  renderSignpost3d,
  renderRoulette3d,
  renderCustomEditorialStudio
};
