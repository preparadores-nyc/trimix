'use strict';

/**
 * Colección Nueva B — 9 Plantillas Trimix 1-a-1 (IMG_9238 a IMG_9246)
 * Convertidas 100% en código HTML + CSS + SVG + 3D procedural (Gratis vía Chromium).
 * Adaptables a Story 9:16 y Feed 4:5, tipografía móvil legible, cero cortes y gráficos detrás del texto.
 */

const {
  esc,
  renderAnglePoints,
  fitFontSize,
  renderBrandMark,
  wrapHtml
} = require('./templateUtils');

function formatContact(d) {
  return [...new Set([d.website, d.whatsapp].map((s) => String(s || '').trim()).filter(Boolean))].join('  ·  ');
}

function pickBullets(d, count = 4) {
  const src = Array.isArray(d.bullets) && d.bullets.length ? d.bullets : [];
  if (src.length) return src.slice(0, count);
  return [
    { title: 'Atención directa', desc: 'Respuesta rápida sin esperas innecesarias.' },
    { title: 'Calidad verificada', desc: `Respaldo oficial de ${d.brandName}.` },
    { title: 'Proceso 100% online', desc: 'Desde tu celular en pocos minutos.' },
    { title: 'Precio claro', desc: d.price || 'Sin cobros sorpresa ni letra chica.' }
  ].slice(0, count);
}

/* ========================================================================= */
/* 33) CÓMIC EDITORIAL OFERTA (Referencia 1:1 -> IMG_9238.jpeg)              */
/* ========================================================================= */
function renderComicDuoShowcase(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 96 : 84, 46, 14);
  const aSize = fitFontSize(d.accent || d.price || 'sin complicaciones!', d.isStory ? 96 : 84, 46, 14);
  const bullets = pickBullets(d, 3);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: linear-gradient(180deg, #eceef2 0%, #ffffff 18%, #ffffff 100%);
      color: #0e1726;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '108px 64px 80px' : '60px 60px 50px'};
    }
    .head-comic {
      position: relative; z-index: 6; text-align: center; width: 100%; max-width: 940px;
      display: flex; flex-direction: column; align-items: center; gap: 10px;
    }
    .comic-dark {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 900; line-height: 1.03; letter-spacing: -0.035em; color: #0e1726;
    }
    .comic-coral {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${aSize}px; font-weight: 900; line-height: 1.03; letter-spacing: -0.035em; color: #ea3829;
    }
    .comic-sub {
      font-size: ${d.isStory ? 30 : 25}px; font-weight: 600; color: #334155; line-height: 1.34; max-width: 840px; margin-top: 6px;
    }
    .scene-wrap { position: relative; z-index: 2; width: 100%; display: flex; justify-content: center; }
    .comic-cards {
      position: relative; z-index: 6; width: 100%; max-width: 920px;
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px;
    }
    .c-tile {
      background: #f8faff; border: 3px solid #0e1726; border-radius: 18px; padding: 18px 20px;
      box-shadow: 0 6px 0 #0e1726;
    }
    .c-tile-h { font-size: 21px; font-weight: 900; color: #4f46e5; margin-bottom: 4px; }
    .c-tile-p { font-size: 19px; font-weight: 600; color: #0e1726; line-height: 1.3; }
    .foot-comic {
      position: relative; z-index: 6; width: 100%; max-width: 920px;
      display: flex; align-items: center; justify-content: space-between; gap: 18px; flex-wrap: wrap;
    }
    .cta-coral {
      padding: 16px 38px; border-radius: 999px; background: #ea3829; color: #ffffff;
      font-size: 24px; font-weight: 900; letter-spacing: 0.03em; text-transform: uppercase;
      border: 3px solid #0e1726; box-shadow: 0 6px 0 #0e1726;
    }
  `;

  const body = `
    <div class="head-comic">
      ${renderBrandMark(d, { light: false, size: 48 })}
      <div class="comic-dark" data-autofit data-min-font="42">${esc(d.headline)}</div>
      <div class="comic-coral" data-autofit data-min-font="42">${esc(d.accent || d.price || 'Antes de pagar!')}</div>
      ${d.detail ? `<div class="comic-sub" data-autofit data-min-font="20">${esc(d.detail)}</div>` : ''}
    </div>

    <!-- Escena cómic vectorial limpia (1:1 a IMG_9238.jpeg: esquina de ladrillo + cliente sonriente + asesor revelando beneficios) -->
    <div class="scene-wrap">
      <svg width="${d.isStory ? 840 : 660}" height="${d.isStory ? 590 : 450}" viewBox="0 0 780 540" fill="none">
        <!-- Esquina de pared de ladrillos minimalista -->
        <path d="M180,105 L380,45 L580,115" stroke="#0e1726" stroke-width="4"/>
        <line x1="380" y1="20" x2="380" y2="495" stroke="#0e1726" stroke-width="4"/>
        <path d="M180,155 L380,95 L560,155 M180,205 L380,145 L540,200 M220,395 L380,445 M220,445 L380,495" stroke="#0e1726" stroke-width="3.5" opacity="0.72"/>
        <!-- Cliente sonriente izquierda entregando tarjeta/web -->
        <g>
          <path d="M90,340 C98,270 156,256 218,284 L268,318 L244,378 L156,374 C118,370 92,358 90,340 Z" fill="#cbd5e1" stroke="#0e1726" stroke-width="5"/>
          <circle cx="204" cy="206" r="56" fill="#fef3c7" stroke="#0e1726" stroke-width="5"/>
          <path d="M148,194 C150,136 226,118 264,158 C258,186 244,196 228,188 C206,174 174,186 168,214 Z" fill="#1e1b4b" stroke="#0e1726" stroke-width="4"/>
          <circle cx="206" cy="204" r="5" fill="#0e1726"/><circle cx="234" cy="202" r="5" fill="#0e1726"/>
          <path d="M198,228 C208,244 234,244 244,226" stroke="#0e1726" stroke-width="4.5" stroke-linecap="round"/>
          <!-- Tarjeta web en mano -->
          <g transform="translate(242,276) rotate(-14)">
            <rect x="0" y="0" width="128" height="84" rx="8" fill="#ffffff" stroke="#0e1726" stroke-width="4.5"/>
            <rect x="0" y="0" width="128" height="18" rx="6" fill="#5b6ee1"/>
            <rect x="12" y="28" width="104" height="28" rx="4" stroke="#0e1726" stroke-width="3"/>
          </g>
        </g>
        <!-- Asesor ejecutivo con abrigo azul revelando ofertas encendidas -->
        <g>
          <!-- Abrigo abierto -->
          <polygon points="396,216 490,192 612,196 670,262 710,456 368,456" fill="#1e1b4b" stroke="#0e1726" stroke-width="5" stroke-linejoin="round"/>
          <!-- Traje central azul -->
          <path d="M460,210 L585,210 L602,388 L565,500 L526,500 L516,410 L504,500 L465,500 L446,388 Z" fill="#5b6ee1" stroke="#0e1726" stroke-width="5" stroke-linejoin="round"/>
          <!-- Solapas / corbata -->
          <polygon points="496,210 522,265 548,210" fill="#ffffff" stroke="#0e1726" stroke-width="4"/>
          <polygon points="516,220 528,220 532,274 522,292 512,274" fill="#0e1726"/>
          <!-- Ofertas en fuego dentro del abrigo -->
          ${[
            { x: 392, y: 315 }, { x: 432, y: 318 }, { x: 392, y: 398 }, { x: 436, y: 398 },
            { x: 602, y: 292 }, { x: 642, y: 298 }, { x: 616, y: 382 }, { x: 658, y: 382 }
          ].map((f) => `
            <g transform="translate(${f.x},${f.y})">
              <path d="M0,18 C-4,-8 14,-24 18,-4 C24,-22 36,-4 30,18 Z" fill="#facc15"/>
              <rect x="0" y="14" width="34" height="24" rx="4" fill="#ef4444" stroke="#0e1726" stroke-width="3"/>
              <path d="M2,16 L17,28 L32,16" stroke="#0e1726" stroke-width="2.5"/>
            </g>
          `).join('')}
          <!-- Cabeza con gafas cool -->
          <ellipse cx="516" cy="140" rx="68" ry="64" fill="#fef3c7" stroke="#0e1726" stroke-width="5"/>
          <path d="M558,118 C584,118 614,194 592,240 C570,256 544,238 548,186 Z" fill="#5b6ee1" stroke="#0e1726" stroke-width="5"/>
          <rect x="462" y="120" width="44" height="28" rx="10" fill="#1e1b4b"/>
          <rect x="514" y="120" width="44" height="28" rx="10" fill="#1e1b4b"/>
          <ellipse cx="446" cy="152" rx="17" ry="12" fill="#0e1726"/>
          <path d="M472,174 C490,186 520,186 534,170" stroke="#0e1726" stroke-width="4.5" stroke-linecap="round"/>
        </g>
      </svg>
    </div>

    <div class="comic-cards">
      ${bullets.map((b) => `
        <div class="c-tile">
          <div class="c-tile-h" data-autofit data-min-font="16">${esc(b.title)}</div>
          <div class="c-tile-p" data-autofit data-min-font="15">${esc(b.desc || 'Incluido')}</div>
        </div>
      `).join('')}
    </div>

    <div class="foot-comic">
      <div style="font-size:22px;font-weight:800;color:#334155;">${esc(contact || d.brandName)}</div>
      <div class="cta-coral">${esc(d.cta)}</div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 34) VERSUS ROJO VS MENTA (Referencia 1:1 -> IMG_9239.jpeg)                */
/* ========================================================================= */
function renderVersusRojoMenta(d) {
  const bullets = pickBullets(d, 5);
  const redPoints = [
    'Procesos lentos y demoras innecesarias',
    'Falta de claridad en precios y tiempos',
    'Respuestas tardías sin seguimiento',
    'Trabajo manual que hace perder clientes',
    'Sin garantía ni soporte directo'
  ].slice(0, Math.max(4, bullets.length));
  const rightTitle = d.price || 'Sin esperas';
  const rSize = fitFontSize(rightTitle, d.isStory ? 66 : 58, 34, 10);
  const lSize = fitFontSize('Lo tradicional', d.isStory ? 54 : 46, 30, 12);

  const styles = `
    .canvas {
      display: grid; grid-template-columns: 1fr 1fr;
      background: #daf7e7;
    }
    .col-red {
      background: linear-gradient(180deg, #dc2c28 0%, #c8221e 100%);
      color: #ffffff;
      padding: ${d.isStory ? '110px 44px 190px 52px' : '64px 40px 150px 48px'};
      display: flex; flex-direction: column; gap: ${d.isStory ? '30px' : '22px'};
    }
    .col-mint {
      background: linear-gradient(180deg, #dcf8e9 0%, #ccf2df 100%);
      color: #0b1220;
      padding: ${d.isStory ? '110px 48px 190px 44px' : '64px 46px 150px 42px'};
      display: flex; flex-direction: column; gap: ${d.isStory ? '30px' : '22px'};
    }
    .badge-icon {
      width: 62px; height: 62px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      font-size: 32px; font-weight: 900;
    }
    .icon-x { background: #ffffff; color: #dc2c28; }
    .icon-ok { background: #10a362; color: #ffffff; }
    .col-h-red {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${lSize}px; font-weight: 900; line-height: 1.05; letter-spacing: -0.03em; color: #ffffff;
    }
    .col-sub-red { font-size: 30px; font-weight: 700; color: rgba(255,255,255,0.92); margin-top: -10px; }
    .col-h-mint {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${rSize}px; font-weight: 900; line-height: 1.04; letter-spacing: -0.03em; color: #090d16;
    }
    .col-sub-mint { font-size: 30px; font-weight: 800; color: #0f172a; margin-top: -10px; }
    .vs-list { display: flex; flex-direction: column; gap: ${d.isStory ? '24px' : '18px'}; margin-top: 8px; }
    .vs-item {
      display: flex; align-items: flex-start; gap: 14px;
      font-size: ${d.isStory ? 28 : 24}px; font-weight: 600; line-height: 1.32;
    }
    .mark-x { font-weight: 900; color: rgba(255,255,255,0.9); font-size: 26px; flex-shrink: 0; }
    .mark-ok { font-weight: 900; color: #109e65; font-size: 26px; flex-shrink: 0; }
    .floating-cta {
      position: absolute; left: 50%; bottom: ${d.isStory ? '96px' : '68px'}; transform: translateX(-50%);
      z-index: 8; padding: 24px 60px; border-radius: 999px;
      background: #0b0f16; color: #ffffff;
      font-family: "Plus Jakarta Sans", sans-serif; font-size: 30px; font-weight: 800;
      box-shadow: 0 22px 44px rgba(0, 0, 0, 0.34); white-space: nowrap;
    }
    .vs-contact-bar {
      position: absolute; left: 50%; bottom: ${d.isStory ? '36px' : '20px'}; transform: translateX(-50%);
      z-index: 8; padding: 8px 22px; border-radius: 999px;
      background: rgba(255, 255, 255, 0.92); color: #0b1220;
      font-size: 20px; font-weight: 800; white-space: nowrap;
      box-shadow: 0 6px 18px rgba(15, 23, 42, 0.14);
    }
    .sticker-badge {
      position: absolute; right: 34px; bottom: 26px; z-index: 8;
      background: #ffffff; color: #090d16; border-radius: 18px;
      padding: 14px 24px; transform: rotate(-6deg);
      box-shadow: 0 14px 32px rgba(15, 23, 42, 0.16);
      font-size: 22px; font-weight: 900; text-align: center; line-height: 1.15; text-transform: uppercase;
    }
  `;

  const contact = formatContact(d);
  const body = `
    <div class="col-red">
      <div class="badge-icon icon-x">&times;</div>
      <div class="col-h-red" data-autofit data-min-font="28">Opción<br/>tradicional</div>
      <div class="col-sub-red">Lo que te frena</div>
      <div class="vs-list">
        ${redPoints.map((pt) => `<div class="vs-item" data-autofit data-min-font="18"><span class="mark-x">&times;</span><span>${esc(pt)}</span></div>`).join('')}
      </div>
    </div>

    <div class="col-mint">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div class="badge-icon icon-ok">&#10003;</div>
        ${renderBrandMark(d, { light: false, size: 40 })}
      </div>
      <div class="col-h-mint" data-autofit data-min-font="28">${esc(rightTitle)}</div>
      <div class="col-sub-mint" data-autofit data-min-font="20">${esc(d.headline)}${d.accent ? ` · ${esc(d.accent)}` : ''}</div>
      <div class="vs-list">
        ${bullets.map((b) => `<div class="vs-item" data-autofit data-min-font="18"><span class="mark-ok">&#10003;</span><span><strong>${esc(b.title)}</strong>${b.desc ? `: ${esc(b.desc)}` : ''}</span></div>`).join('')}
      </div>
    </div>

    <div class="floating-cta">${esc(d.cta)}</div>
    ${contact ? `<div class="vs-contact-bar">${esc(contact)}</div>` : ''}
    <div class="sticker-badge">${esc(d.price || d.tag || 'HOY ACTIVO')}</div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 35) PASTEL AURORA CHECKLIST (Referencia 1:1 -> IMG_9240.jpeg)             */
/* ========================================================================= */
function renderPastelAuroraChecklist(d) {
  const hSize = fitFontSize(`${d.headline} ${d.price || d.accent}`.trim(), d.isStory ? 84 : 74, 42, 18);
  const bullets = pickBullets(d, 4);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background:
        radial-gradient(circle at 6% 24%, rgba(254, 215, 170, 0.55) 0%, transparent 42%),
        radial-gradient(circle at 92% 8%, rgba(196, 181, 253, 0.55) 0%, transparent 44%),
        radial-gradient(circle at 86% 78%, rgba(199, 210, 254, 0.62) 0%, transparent 46%),
        linear-gradient(180deg, #fafbfe 0%, #f3f5fc 100%);
      color: #0b0f19;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: ${d.isStory ? '104px 68px 86px' : '62px 66px 54px'};
    }
    .top-wrap { position: relative; z-index: 6; display: flex; flex-direction: column; gap: 18px; }
    .eyebrow-violet {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: 24px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: #635bff;
      margin-top: 8px;
    }
    .hero-aurora {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 800; line-height: 1.07; letter-spacing: -0.035em; color: #090d16;
    }
    .grad-price {
      background: linear-gradient(90deg, #ff7b54 0%, #d946ef 48%, #38bdf8 100%);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      font-weight: 900;
    }
    .sub-aurora {
      font-size: ${d.isStory ? 35 : 30}px; font-weight: 500; line-height: 1.35; color: #273244; max-width: 920px;
    }
    .white-checklist {
      position: relative; z-index: 6; background: rgba(255, 255, 255, 0.96);
      border-radius: 34px; padding: ${d.isStory ? '44px 46px' : '34px 40px'};
      box-shadow: 0 28px 66px rgba(99, 91, 255, 0.11), 0 6px 20px rgba(15, 23, 42, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.9);
      display: flex; flex-direction: column; gap: ${d.isStory ? '26px' : '20px'};
    }
    .chk-row {
      display: flex; align-items: flex-start; gap: 20px;
      font-size: ${d.isStory ? 30 : 26}px; font-weight: 600; line-height: 1.32; color: #0f172a;
    }
    .chk-badge {
      width: 44px; height: 44px; border-radius: 50%; flex-shrink: 0; margin-top: 2px;
      background: linear-gradient(135deg, #fb923c 0%, #f472b6 55%, #818cf8 100%);
      display: flex; align-items: center; justify-content: center; color: #ffffff; font-size: 24px; font-weight: 900;
    }
    .bottom-cta-block { position: relative; z-index: 6; display: flex; flex-direction: column; gap: 20px; align-items: flex-start; }
    .sunset-cta {
      padding: 24px 48px; border-radius: 999px;
      background: linear-gradient(90deg, #facc15 0%, #fb923c 55%, #f97316 100%);
      color: #0b0f19; font-family: "Plus Jakarta Sans", sans-serif;
      font-size: 31px; font-weight: 800; letter-spacing: -0.01em;
      box-shadow: 0 18px 40px rgba(249, 115, 22, 0.32);
    }
    .foot-soft { font-size: 22px; font-weight: 500; color: #64748b; line-height: 1.4; }
  `;

  const body = `
    <div class="top-wrap">
      ${renderBrandMark(d, { light: false, size: 52 })}
      <div class="eyebrow-violet">${esc(d.angleLabel || d.tag || 'PLAN DESTACADO')}</div>
      <div class="hero-aurora">
        ${esc(d.headline)}${d.price ? `<br/>desde <span class="grad-price">${esc(d.price)}</span>` : (d.accent ? `<br/><span class="grad-price">${esc(d.accent)}</span>` : '')}
      </div>
      ${d.detail ? `<div class="sub-aurora" data-autofit data-min-font="22">${esc(d.detail)}</div>` : ''}
    </div>

    <div class="white-checklist">
      ${bullets.map((b) => `
        <div class="chk-row" data-autofit data-min-font="19">
          <span class="chk-badge">&#10003;</span>
          <span><strong>${esc(b.title)}</strong>${b.desc ? ` — ${esc(b.desc)}` : ''}</span>
        </div>
      `).join('')}
    </div>

    <div class="bottom-cta-block">
      <div class="sunset-cta">${esc(d.cta)} &rarr;</div>
      <div class="foot-soft">${esc(contact || `${d.brandName} · Atención directa y transparente`)}</div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 36) FINTECH COMPARATIVA CARDS (Referencia 1:1 -> IMG_9241.jpeg)           */
/* ========================================================================= */
function renderFintechComparativaCards(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 84 : 74, 42, 16);
  const bullets = pickBullets(d, 3);
  const brandPrice = d.price || bullets[0]?.title || 'Mejor opción';
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: linear-gradient(180deg, #f5f7fb 0%, #eef2f7 100%);
      color: #0b1428;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '106px 60px 80px' : '58px 58px 48px'};
    }
    .ribbon-behind {
      position: absolute; left: 40px; right: 40px; bottom: ${d.isStory ? '220px' : '110px'};
      height: 260px; z-index: 1; pointer-events: none;
    }
    .head-center {
      position: relative; z-index: 6; text-align: center; width: 100%; max-width: 940px;
      display: flex; flex-direction: column; align-items: center; gap: 16px;
    }
    .h-comp {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 900; line-height: 1.06; letter-spacing: -0.03em; color: #0c1730;
    }
    .h-comp span { color: #0057ff; }
    .sub-comp { font-size: ${d.isStory ? 33 : 28}px; font-weight: 500; color: #475569; line-height: 1.32; max-width: 840px; }
    .cards-pair {
      position: relative; z-index: 6; width: 100%; max-width: 960px;
      display: grid; grid-template-columns: 1fr 1fr; gap: 26px; align-items: stretch;
    }
    .c-card {
      background: #ffffff; border-radius: 30px; padding: ${d.isStory ? '38px 34px' : '30px 30px'};
      box-shadow: 0 24px 54px rgba(15, 23, 42, 0.08);
      display: flex; flex-direction: column; gap: 22px; text-align: left;
    }
    .c-card.featured {
      border: 3.5px solid #0057ff;
      box-shadow: 0 28px 64px rgba(0, 87, 255, 0.16);
    }
    .c-head { display: flex; align-items: center; gap: 14px; font-size: 25px; font-weight: 800; color: #0f172a; }
    .c-ico {
      width: 52px; height: 52px; border-radius: 14px; background: #f1f5f9;
      display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 900; color: #475569;
    }
    .c-ico.blue { background: #0057ff; color: #ffffff; }
    .c-lbl { font-size: 18px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #64748b; margin-bottom: 4px; }
    .c-val-muted { font-size: 36px; font-weight: 800; color: #0f172a; line-height: 1.15; }
    .c-val-hero { font-size: ${fitFontSize(brandPrice, 54, 30, 10)}px; font-weight: 900; color: #0057ff; line-height: 1.08; }
    .c-detail { font-size: 22px; font-weight: 600; color: #334155; line-height: 1.32; }
    .c-detail.blue { color: #0057ff; font-weight: 800; }
    .foot-legal {
      position: relative; z-index: 6; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 14px;
    }
    .cta-blue-pill {
      padding: 18px 46px; border-radius: 999px; background: #0057ff; color: #ffffff;
      font-size: 25px; font-weight: 800; box-shadow: 0 14px 32px rgba(0, 87, 255, 0.28);
    }
    .legal-sm { font-size: 20px; color: #64748b; max-width: 880px; line-height: 1.38; }
  `;

  const body = `
    <svg class="ribbon-behind" viewBox="0 0 1000 260" preserveAspectRatio="none">
      <rect x="60" y="30" width="880" height="44" rx="22" fill="#22c55e" opacity="0.22"/>
      <rect x="140" y="96" width="720" height="44" rx="22" fill="#0057ff" opacity="0.24"/>
    </svg>

    <div class="head-center">
      ${renderBrandMark(d, { light: false, size: 54 })}
      <div class="h-comp">
        ${esc(d.headline)}<br/><span>${esc(d.accent || d.price || 'Mucho más valor')}</span>
      </div>
      ${d.detail ? `<div class="sub-comp" data-autofit data-min-font="20">${esc(d.detail)}</div>` : ''}
    </div>

    <div class="cards-pair">
      <div class="c-card">
        <div class="c-head"><span class="c-ico">VS</span><span>Opción tradicional</span></div>
        <div>
          <div class="c-lbl">TIEMPO DE ESPERA</div>
          <div class="c-val-muted">Días hábiles</div>
        </div>
        <div>
          <div class="c-lbl">PROCESO</div>
          <div class="c-val-muted" style="font-size:30px;">Manual y lento</div>
        </div>
        <div>
          <div class="c-lbl">SOPORTE</div>
          <div class="c-detail">Limitado y sin claridad</div>
        </div>
      </div>

      <div class="c-card featured">
        <div class="c-head"><span class="c-ico blue">&#10003;</span><span>${esc(d.brandName)}</span></div>
        <div>
          <div class="c-lbl">${esc(d.angleLabel || 'PROPUESTA')}</div>
          <div class="c-val-hero" data-autofit data-min-font="26">${esc(brandPrice)}</div>
        </div>
        <div>
          <div class="c-lbl">INCLUYE</div>
          <div class="c-detail" data-autofit data-min-font="18">${esc(bullets[0]?.desc || 'Proceso simple y transparente')}</div>
        </div>
        <div>
          <div class="c-lbl">VENTAJA CLAVE</div>
          <div class="c-detail blue" data-autofit data-min-font="18">${esc(bullets[1]?.title || 'Entrega rápida y garantizada')}</div>
        </div>
      </div>
    </div>

    <div class="foot-legal">
      <div class="cta-blue-pill">${esc(d.cta)}</div>
      <div class="legal-sm">${esc(contact || `${d.brandName} · Información transparente y actualizada`)}</div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 37) LAVANDA ESTILO MODERNO (Referencia 1:1 -> IMG_9242.jpeg)              */
/* ========================================================================= */
function renderLavandaEstiloPos(d) {
  const hSize = fitFontSize(`${d.headline} ${d.accent}`.trim(), d.isStory ? 90 : 80, 44, 15);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: linear-gradient(155deg, #e5caff 0%, #f1deff 55%, #e8ceff 100%);
      color: #160a24;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: ${d.isStory ? '106px 68px 84px' : '62px 66px 54px'};
    }
    .lifestyle-art {
      position: absolute; right: -20px; bottom: ${d.isStory ? '80px' : '24px'};
      width: ${d.isStory ? '780px' : '700px'}; height: ${d.isStory ? '640px' : '540px'};
      z-index: 2; pointer-events: none;
    }
    .top-content {
      position: relative; z-index: 6; max-width: ${d.isStory ? '920px' : '760px'};
      display: flex; flex-direction: column; align-items: flex-start; gap: 22px;
    }
    .hero-plum {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 800; line-height: 1.03; letter-spacing: -0.035em; color: #160926;
    }
    .sub-plum {
      font-size: ${d.isStory ? 35 : 30}px; font-weight: 500; line-height: 1.32; color: #2b1844; max-width: 780px;
    }
    .outline-cta {
      padding: 18px 40px; border-radius: 999px;
      border: 3px solid #7c2ae8; background: rgba(255,255,255,0.45);
      color: #6d28d9; font-size: 27px; font-weight: 800;
    }
    .pts-lilac {
      position: relative; z-index: 6; max-width: ${d.isStory ? '760px' : '520px'};
      background: rgba(255,255,255,0.58); backdrop-filter: blur(10px);
      border: 1.5px solid rgba(124, 42, 232, 0.22); border-radius: 26px; padding: 24px 28px;
    }
    .foot-lav {
      position: relative; z-index: 6; max-width: 520px;
      display: flex; flex-direction: column; gap: 10px;
      font-size: 21px; font-weight: 600; color: #3b2059;
    }
  `;

  const body = `
    <!-- Composición lifestyle lavanda 3D (vaso púrpura, terminal POS, teléfono amarillo con confirmación y gafas — 1:1 a IMG_9242.jpeg) -->
    <svg class="lifestyle-art" viewBox="0 0 740 580" fill="none">
      <defs>
        <linearGradient id="cupGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a855f7"/><stop offset="100%" stop-color="#6d28d9"/></linearGradient>
        <filter id="lavSh"><feDropShadow dx="16" dy="22" stdDeviation="16" flood-color="#581c87" flood-opacity="0.28"/></filter>
      </defs>
      <!-- Vaso de café púrpura 3D -->
      <g transform="translate(510, 120)" filter="url(#lavSh)">
        <ellipse cx="95" cy="245" rx="68" ry="22" fill="#581c87" opacity="0.28"/>
        <path d="M24,62 L166,62 L144,238 C140,254 50,254 46,238 Z" fill="url(#cupGrad)"/>
        <ellipse cx="95" cy="54" rx="82" ry="30" fill="#c084fc" stroke="#e9d5ff" stroke-width="3"/>
        <ellipse cx="95" cy="48" rx="62" ry="20" fill="#a855f7"/>
      </g>
      <!-- Terminal POS blanco -->
      <g transform="translate(275, 165) rotate(-18)" filter="url(#lavSh)">
        <rect x="0" y="0" width="165" height="240" rx="28" fill="#f8fafc" stroke="#cbd5e1" stroke-width="3"/>
        <rect x="20" y="88" width="125" height="64" rx="10" fill="#334155"/>
        <rect x="22" y="24" width="32" height="12" rx="4" fill="#22c55e"/>
        <rect x="64" y="24" width="32" height="12" rx="4" fill="#cbd5e1"/>
        <rect x="106" y="24" width="32" height="12" rx="4" fill="#ef4444"/>
      </g>
      <!-- Teléfono amarillo mostrando tarjeta morada confirmada -->
      <g transform="translate(365, 310) rotate(-22)" filter="url(#lavSh)">
        <rect x="0" y="0" width="175" height="270" rx="28" fill="#fde047" stroke="#eab308" stroke-width="5"/>
        <rect x="10" y="10" width="155" height="250" rx="22" fill="#ffffff"/>
        <rect x="20" y="26" width="135" height="82" rx="14" fill="#7c2ae8"/>
        <text x="32" y="56" fill="#ffffff" font-family="Plus Jakarta Sans, sans-serif" font-size="14" font-weight="800">${esc(d.brandName)}</text>
        <circle cx="88" cy="152" r="22" fill="#e0f2fe" stroke="#38bdf8" stroke-width="3"/>
        <path d="M78,152 L85,159 L98,145" stroke="#0284c7" stroke-width="4" stroke-linecap="round"/>
      </g>
      <!-- Gafas moradas translúcidas -->
      <g transform="translate(120, 415) rotate(12)" filter="url(#lavSh)">
        <rect x="0" y="0" width="84" height="58" rx="22" fill="#9333ea" fill-opacity="0.55" stroke="#6b21a8" stroke-width="6"/>
        <rect x="108" y="0" width="84" height="58" rx="22" fill="#9333ea" fill-opacity="0.55" stroke="#6b21a8" stroke-width="6"/>
        <path d="M84,22 Q96,12 108,22" stroke="#6b21a8" stroke-width="6" fill="none"/>
      </g>
    </svg>

    <div class="top-content">
      ${renderBrandMark(d, { light: false, size: 54 })}
      <div class="hero-plum">
        ${esc(d.headline)}${d.accent ? `<br/>${esc(d.accent)}` : ''}
      </div>
      ${d.detail ? `<div class="sub-plum" data-autofit data-min-font="22">${esc(d.detail)}</div>` : ''}
      <div class="outline-cta">${esc(d.cta)}${d.price ? ` · ${esc(d.price)}` : ''}</div>
    </div>

    <div class="pts-lilac">
      ${renderAnglePoints(d, { ink: '#160926', subInk: '#2b1844', accent: '#7c2ae8', divider: 'rgba(124,42,232,0.2)', maxItems: 3, fontSize: d.isStory ? 24 : 21, compact: !d.isStory })}
    </div>

    <div class="foot-lav">
      <span>${esc(contact || d.brandName)}</span>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 38) MIDNIGHT VIOLET HORIZON (Referencia 1:1 -> IMG_9243.jpeg)             */
/* ========================================================================= */
function renderMidnightVioletHorizon(d) {
  const hSize = fitFontSize(`${d.headline} ${d.accent}`.trim(), d.isStory ? 96 : 84, 44, 15);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background:
        radial-gradient(ellipse 90% 34% at 50% 102%, rgba(139, 92, 246, 0.52) 0%, rgba(76, 29, 149, 0.24) 48%, transparent 78%),
        linear-gradient(180deg, #020205 0%, #05030d 72%, #110626 100%);
      color: #ffffff;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: ${d.isStory ? '118px 74px 136px' : '74px 72px 104px'};
    }
    .horizon-arc {
      position: absolute; left: -12%; right: -12%; bottom: -90px; height: 220px; z-index: 2; pointer-events: none;
    }
    .top-brand { position: relative; z-index: 6; display: flex; justify-content: space-between; align-items: center; }
    .editorial-core {
      position: relative; z-index: 6; display: flex; flex-direction: column; gap: ${d.isStory ? '36px' : '26px'};
      max-width: 930px;
    }
    .h-minimal {
      font-family: "Plus Jakarta Sans", "Inter", sans-serif;
      font-size: ${hSize}px; font-weight: 300; line-height: 1.08; letter-spacing: -0.03em; color: #ffffff;
    }
    .h-minimal .violet { color: #a855f7; font-weight: 400; }
    .p-minimal {
      font-family: "Plus Jakarta Sans", "Inter", sans-serif;
      font-size: ${d.isStory ? 38 : 33}px; font-weight: 300; line-height: 1.38; color: rgba(248, 250, 252, 0.90);
      max-width: 880px;
    }
    .pts-minimal {
      position: relative; z-index: 6; border-left: 3px solid #a855f7; padding-left: 26px;
      display: flex; flex-direction: column; gap: 14px;
    }
    .foot-horizon {
      position: relative; z-index: 6; display: flex; align-items: center; justify-content: space-between; gap: 20px; flex-wrap: wrap;
    }
    .pill-violet {
      padding: 16px 38px; border-radius: 999px;
      background: linear-gradient(90deg, #7c3aed 0%, #a855f7 100%);
      color: #ffffff; font-size: 24px; font-weight: 700;
      box-shadow: 0 12px 34px rgba(168, 85, 247, 0.45);
    }
  `;

  const body = `
    <!-- Horizonte curvo luminoso violeta en el borde inferior (1:1 a IMG_9243.jpeg) -->
    <svg class="horizon-arc" viewBox="0 0 1200 220" preserveAspectRatio="none">
      <defs>
        <filter id="glowV"><feGaussianBlur stdDeviation="12"/></filter>
        <linearGradient id="arcGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#c084fc"/><stop offset="50%" stop-color="#7c3aed"/><stop offset="100%" stop-color="#e879f9"/>
        </linearGradient>
      </defs>
      <path d="M0,45 Q600,210 1200,45" fill="none" stroke="url(#arcGrad)" stroke-width="26" filter="url(#glowV)" opacity="0.9"/>
      <path d="M0,48 Q600,210 1200,48" fill="none" stroke="#f5d0fe" stroke-width="5" opacity="0.95"/>
    </svg>

    <div class="top-brand">
      ${renderBrandMark(d, { light: true, size: 54 })}
      ${d.price ? `<span style="font-size:28px;font-weight:700;color:#c084fc;">${esc(d.price)}</span>` : ''}
    </div>

    <div class="editorial-core">
      <div class="h-minimal">
        <span class="violet">${esc(d.headline)}</span>${d.accent ? ` ${esc(d.accent)}` : ''}
      </div>
      ${d.detail ? `<div class="p-minimal" data-autofit data-min-font="22">${esc(d.detail)}</div>` : ''}
    </div>

    <div class="pts-minimal">
      ${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(241,245,249,0.9)', accent: '#c084fc', divider: 'rgba(168,85,247,0.28)', maxItems: 3, fontSize: d.isStory ? 26 : 23, compact: !d.isStory })}
    </div>

    <div class="foot-horizon">
      <div class="pill-violet">${esc(d.cta)}</div>
      <div style="font-size:22px;color:rgba(226,232,240,0.84);font-weight:500;">${esc(contact || d.brandName)}</div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 39) NARANJA 3 PASOS B2B (Referencia 1:1 -> IMG_9244.jpeg)                 */
/* ========================================================================= */
function renderNaranjaTresPasos(d) {
  const fullHead = `${d.headline} ${d.accent}`.trim().toUpperCase();
  const hSize = fitFontSize(fullHead, d.isStory ? 84 : 74, 42, 16);
  const bullets = pickBullets(d, 3);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: linear-gradient(180deg, #ec7d29 0%, #e5721d 100%);
      color: #ffffff;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '104px 58px 86px' : '58px 56px 52px'};
    }
    .head-orange {
      position: relative; z-index: 6; text-align: center; max-width: 960px;
      display: flex; flex-direction: column; align-items: center; gap: 14px;
    }
    .h-white-bold {
      font-family: "Montserrat", sans-serif;
      font-size: ${hSize}px; font-weight: 900; line-height: 1.02; letter-spacing: -0.02em;
      text-transform: uppercase; color: #ffffff;
    }
    .sub-underline {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${d.isStory ? 34 : 29}px; font-weight: 700; color: #ffffff;
      border-bottom: 3.5px solid #ffffff; padding-bottom: 6px;
    }
    .steps-tray {
      position: relative; z-index: 6; width: 100%; max-width: 960px;
      background: rgba(255, 255, 255, 0.14); border-radius: 34px;
      padding: ${d.isStory ? '30px 26px' : '24px 22px'};
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px;
    }
    .step-tile {
      background: #fff3df; color: #1f1610; border-radius: 24px;
      padding: ${d.isStory ? '26px 20px' : '20px 16px'};
      display: flex; flex-direction: column; align-items: center; text-align: center; gap: 14px;
      box-shadow: 0 12px 26px rgba(145, 58, 0, 0.18);
    }
    .step-num {
      padding: 5px 14px; border-radius: 999px; background: #ea7a27; color: #ffffff;
      font-size: 16px; font-weight: 900; letter-spacing: 0.06em;
    }
    .step-title { font-size: 23px; font-weight: 900; color: #1c120b; line-height: 1.18; }
    .step-desc { font-size: 19px; font-weight: 600; color: #574132; line-height: 1.3; }
    .summary-white {
      position: relative; z-index: 6; max-width: 880px; text-align: center;
      font-size: ${d.isStory ? 32 : 27}px; font-weight: 700; line-height: 1.34; color: #ffffff;
    }
    .bottom-cta-row {
      position: relative; z-index: 6; width: 100%; max-width: 920px;
      display: flex; align-items: center; justify-content: center; gap: 28px; flex-wrap: wrap;
    }
    .white-pill-cta {
      padding: 22px 48px; border-radius: 999px; background: #ffffff; color: #111827;
      font-family: "Plus Jakarta Sans", sans-serif; font-size: 30px; font-weight: 900;
      box-shadow: 0 8px 0 rgba(120, 48, 0, 0.32), 0 18px 36px rgba(0, 0, 0, 0.18);
    }
  `;

  const stepIcons = [
    `<svg width="108" height="86" viewBox="0 0 120 96" fill="none"><rect x="8" y="10" width="104" height="70" rx="10" fill="#fffaf0" stroke="#1c120b" stroke-width="4"/><rect x="8" y="10" width="104" height="18" rx="6" fill="#ea7a27"/><circle cx="22" cy="19" r="3.5" fill="#fff"/><circle cx="34" cy="19" r="3.5" fill="#fde047"/><rect x="20" y="38" width="78" height="22" rx="6" fill="#fff" stroke="#1c120b" stroke-width="3"/><circle cx="84" cy="64" r="14" fill="#ea7a27" stroke="#1c120b" stroke-width="3"/></svg>`,
    `<svg width="108" height="86" viewBox="0 0 120 96" fill="none"><rect x="20" y="32" width="80" height="48" rx="8" fill="#fffaf0" stroke="#1c120b" stroke-width="4"/><rect x="10" y="76" width="100" height="10" rx="5" fill="#d6d3d1" stroke="#1c120b" stroke-width="3.5"/><circle cx="60" cy="24" r="18" fill="#fff" stroke="#1c120b" stroke-width="3.5"/><rect x="48" y="18" width="24" height="12" rx="6" fill="#1c120b"/><circle cx="55" cy="24" r="2.5" fill="#fff"/><circle cx="65" cy="24" r="2.5" fill="#fff"/></svg>`,
    `<svg width="108" height="86" viewBox="0 0 120 96" fill="none"><rect x="14" y="10" width="76" height="74" rx="10" fill="#fffaf0" stroke="#1c120b" stroke-width="4"/><rect x="26" y="24" width="14" height="14" rx="3" fill="#ea7a27"/><line x1="48" y1="31" x2="78" y2="31" stroke="#1c120b" stroke-width="4"/><rect x="26" y="46" width="14" height="14" rx="3" fill="#ea7a27"/><line x1="48" y1="53" x2="78" y2="53" stroke="#1c120b" stroke-width="4"/><circle cx="94" cy="54" r="18" fill="#ea7a27" stroke="#1c120b" stroke-width="3.5"/><path d="M86,54 L92,60 L103,48" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>`
  ];

  const body = `
    <div class="head-orange">
      <div class="h-white-bold" data-autofit data-min-font="38">${esc(fullHead)}</div>
      <div class="sub-underline">${esc(d.price ? `${d.angleLabel || 'Disponible'} · ${d.price}` : (d.angleLabel || 'Simple, rápido y 100% online'))}</div>
    </div>

    <div class="steps-tray">
      ${bullets.map((b, i) => `
        <div class="step-tile">
          <span class="step-num">PASO ${i + 1}</span>
          ${stepIcons[i % 3]}
          <div class="step-title" data-autofit data-min-font="16">${esc(b.title)}</div>
          <div class="step-desc" data-autofit data-min-font="14">${esc(b.desc || 'Proceso guiado')}</div>
        </div>
      `).join('')}
    </div>

    ${d.detail ? `<div class="summary-white" data-autofit data-min-font="20">${esc(d.detail)}</div>` : ''}

    <div class="bottom-cta-row">
      <div class="white-pill-cta">${esc(d.cta)}</div>
      ${renderBrandMark(d, { light: true, size: 52 })}
    </div>
    ${contact ? `<div style="position:relative;z-index:6;font-size:21px;font-weight:700;color:rgba(255,255,255,0.92);">${esc(contact)}</div>` : ''}
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 40) VIOLET IPHONE PASO (Referencia 1:1 -> IMG_9245.jpeg)                  */
/* ========================================================================= */
function renderVioletIphonePaso(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 84 : 72, 42, 16);
  const aSize = fitFontSize(d.accent || d.brandName, d.isStory ? 84 : 72, 42, 16);
  const bullets = pickBullets(d, 3);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background:
        radial-gradient(circle at 18% 12%, #e6dcff 0%, transparent 45%),
        radial-gradient(circle at 86% 84%, #ebe3ff 0%, transparent 48%),
        linear-gradient(180deg, #f8f6ff 0%, #ffffff 100%);
      color: #111322;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '96px 64px 72px' : '52px 60px 44px'};
    }
    .top-paso {
      position: relative; z-index: 6; text-align: center;
      display: flex; flex-direction: column; align-items: center; gap: 14px; max-width: 920px;
    }
    .paso-pill {
      padding: 10px 26px; border-radius: 999px; background: #e8e0ff;
      color: #5b3df5; font-size: 22px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase;
    }
    .h-dark-p {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 900; line-height: 1.04; letter-spacing: -0.035em; color: #111322;
    }
    .h-violet-p {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${aSize}px; font-weight: 900; line-height: 1.04; letter-spacing: -0.035em; color: #6d4aff;
    }
    .iphone-frame {
      position: relative; z-index: 6; width: ${d.isStory ? '740px' : '680px'};
      background: #141418; border-radius: 58px; padding: 18px;
      box-shadow: 0 36px 80px rgba(88, 60, 220, 0.22), 0 12px 26px rgba(15, 23, 42, 0.14);
    }
    .iphone-screen {
      background: #ffffff; border-radius: 44px; padding: ${d.isStory ? '28px 34px 32px' : '22px 28px 26px'};
      display: flex; flex-direction: column; gap: ${d.isStory ? '22px' : '15px'};
    }
    .ip-bar { display: flex; justify-content: space-between; align-items: center; font-size: 19px; font-weight: 800; color: #0f172a; }
    .dynamic-island { width: 136px; height: 32px; border-radius: 999px; background: #0a0a0d; }
    .seg-row {
      display: grid; grid-template-columns: 1fr 1fr; gap: 10px;
      background: #f5f3ff; border-radius: 999px; padding: 6px;
    }
    .seg-on {
      background: #6d4aff; color: #ffffff; border-radius: 999px; padding: 12px 18px;
      text-align: center; font-size: 21px; font-weight: 800;
    }
    .seg-off {
      color: #475569; padding: 12px 18px; text-align: center; font-size: 21px; font-weight: 700;
    }
    .field-lbl { font-size: 19px; font-weight: 700; color: #334155; margin-bottom: 6px; }
    .field-box {
      border: 2px solid #e2e8f0; border-radius: 16px; padding: 16px 20px;
      font-size: 23px; font-weight: 700; color: #0f172a; background: #ffffff;
    }
    .field-box.active { border-color: #7c5cff; box-shadow: 0 0 0 4px rgba(109, 74, 255, 0.12); font-weight: 500; line-height: 1.34; }
    .toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; font-size: 21px; font-weight: 700; color: #1e293b; }
    .sw-on {
      width: 58px; height: 32px; border-radius: 999px; background: #6d4aff; position: relative; flex-shrink: 0;
    }
    .sw-on::after {
      content: ""; position: absolute; right: 4px; top: 4px; width: 24px; height: 24px; border-radius: 50%; background: #ffffff;
    }
    .ip-cta {
      width: 100%; padding: 20px; border-radius: 999px; background: #6d4aff; color: #ffffff;
      text-align: center; font-size: 25px; font-weight: 800;
      box-shadow: 0 12px 28px rgba(109, 74, 255, 0.34);
    }
  `;

  const body = `
    <div class="top-paso">
      <div class="paso-pill">${esc(d.tag || 'PASO 1')}</div>
      <div class="h-dark-p" data-autofit data-min-font="38">${esc(d.headline)}</div>
      <div class="h-violet-p" data-autofit data-min-font="38">${esc(d.accent || d.brandName)}</div>
    </div>

    <div class="iphone-frame">
      <div class="iphone-screen">
        <div class="ip-bar">
          <span>12:41</span>
          <span class="dynamic-island"></span>
          <span>5G 100%</span>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
          ${renderBrandMark(d, { light: false, size: 42 })}
          <span style="font-size:19px;font-weight:700;color:#6d4aff;">${esc(d.angleLabel || 'Activo')}</span>
        </div>
        <div class="seg-row">
          <div class="seg-on">${esc(d.price || 'Disponible hoy')}</div>
          <div class="seg-off">100% Online</div>
        </div>
        <div>
          <div class="field-lbl">Servicio / Producto</div>
          <div class="field-box" data-autofit data-min-font="18">${esc(d.headline)}${d.price ? ` · ${esc(d.price)}` : ''}</div>
        </div>
        <div>
          <div class="field-lbl">Detalle</div>
          <div class="field-box active" data-autofit data-min-font="17">${esc(d.detail || bullets[0]?.desc || `Atención oficial de ${d.brandName}.`)}</div>
        </div>
        ${bullets.slice(0, 2).map((b) => `
          <div class="toggle-row" data-autofit data-min-font="16">
            <span>${esc(b.title)}${b.desc ? ` — ${esc(b.desc)}` : ''}</span>
            <span class="sw-on"></span>
          </div>
        `).join('')}
        <div class="ip-cta">${esc(d.cta)}</div>
      </div>
    </div>

    ${contact ? `<div style="position:relative;z-index:6;font-size:22px;font-weight:700;color:#5b3df5;">${esc(contact)}</div>` : ''}
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 41) CLEAN APP OFERTA 50% (Referencia 1:1 -> IMG_9246.jpeg)                */
/* ========================================================================= */
function renderCleanAppOfertaBadge(d) {
  const hSize = fitFontSize(`${d.headline} ${d.accent}`.trim(), d.isStory ? 84 : 74, 42, 16);
  const bullets = pickBullets(d, 4);
  const sealVal = d.price || 'HOY';
  const sSize = fitFontSize(sealVal, 74, 34, 6);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: radial-gradient(circle at 50% 14%, #ffffff 0%, #f1f4f8 65%, #e7ecf2 100%);
      color: #101828;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '96px 60px 76px' : '54px 58px 46px'};
    }
    .top-clean {
      position: relative; z-index: 6; text-align: center; max-width: 920px;
      display: flex; flex-direction: column; align-items: center; gap: 16px;
    }
    .h-clean {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 900; line-height: 1.05; letter-spacing: -0.035em; color: #0f172a;
    }
    .phone-stage {
      position: relative; z-index: 5; width: 100%; max-width: 920px;
      display: flex; justify-content: center; align-items: center;
      margin-top: ${d.isStory ? '14px' : '4px'};
    }
    .tilted-phone {
      position: relative; width: ${d.isStory ? '640px' : '590px'};
      background: #e2e8f0; border: 12px solid #cbd5e1; border-radius: 54px;
      padding: 14px; transform: rotate(2.5deg);
      box-shadow: -20px 36px 70px rgba(15, 23, 42, 0.16);
    }
    .phone-ui {
      background: #f8fafc; border-radius: 40px; padding: ${d.isStory ? '30px 28px' : '22px 24px'};
      display: flex; flex-direction: column; gap: 16px;
    }
    .ui-header { display: flex; justify-content: space-between; align-items: center; font-size: 26px; font-weight: 900; color: #0f172a; }
    .blue-hero-card {
      background: linear-gradient(135deg, #2563eb 0%, #3b82f6 100%);
      border-radius: 24px; padding: 24px 26px; color: #ffffff;
      display: flex; flex-direction: column; gap: 10px; text-align: left;
    }
    .blue-card-t { font-size: 26px; font-weight: 800; line-height: 1.18; }
    .blue-card-p { font-size: 21px; font-weight: 500; line-height: 1.32; color: rgba(255,255,255,0.92); }
    .tiles-2x2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .mini-tile {
      background: #ffffff; border-radius: 20px; padding: 18px 20px; text-align: left;
      box-shadow: 0 6px 18px rgba(15, 23, 42, 0.05); border: 1px solid #e2e8f0;
    }
    .mt-h { font-size: 21px; font-weight: 800; color: #0f172a; margin-bottom: 4px; }
    .mt-p { font-size: 18px; font-weight: 500; color: #475569; line-height: 1.28; }
    .offer-seal {
      position: absolute; right: ${d.isStory ? '22px' : '38px'}; top: ${d.isStory ? '-24px' : '-28px'};
      width: ${d.isStory ? '254px' : '224px'}; height: ${d.isStory ? '254px' : '224px'};
      border-radius: 50%; background: #0f242b; color: #ffffff; z-index: 9;
      display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
      padding: 18px;
      box-shadow: 0 22px 46px rgba(15, 36, 43, 0.34);
    }
    .seal-top { font-size: 19px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #94d2bd; }
    .seal-val { font-family: "Plus Jakarta Sans", sans-serif; font-size: ${sSize}px; font-weight: 900; line-height: 1.02; color: #ffffff; margin-top: 4px; }
    .foot-clean {
      position: relative; z-index: 6; display: flex; align-items: center; gap: 22px; flex-wrap: wrap; justify-content: center;
    }
    .cta-dark-clean {
      padding: 18px 44px; border-radius: 999px; background: #0f242b; color: #ffffff;
      font-size: 25px; font-weight: 800;
    }
  `;

  const body = `
    <div class="top-clean">
      ${renderBrandMark(d, { light: false, size: 52 })}
      <div class="h-clean">
        ${esc(d.headline)}${d.accent ? `<br/>${esc(d.accent)}` : ''}
      </div>
    </div>

    <div class="phone-stage">
      <div class="offer-seal">
        <span class="seal-top">${esc(d.tag || 'OFERTA ESPECIAL')}</span>
        <span class="seal-val" data-autofit data-min-font="28">${esc(sealVal)}</span>
      </div>

      <div class="tilted-phone">
        <div class="phone-ui">
          <div class="ui-header">
            <span>${esc(d.brandName)}</span>
            <span style="padding:5px 14px;border-radius:999px;background:#fee2e2;color:#dc2626;font-size:17px;">HOY</span>
          </div>
          <div class="blue-hero-card">
            <div class="blue-card-t" data-autofit data-min-font="19">${esc(d.angleLabel || 'Destacado del día')}</div>
            <div class="blue-card-p" data-autofit data-min-font="17">${esc(d.detail || `Todo organizado y listo para ti con ${d.brandName}.`)}</div>
          </div>
          <div class="tiles-2x2">
            ${bullets.map((b) => `
              <div class="mini-tile">
                <div class="mt-h" data-autofit data-min-font="16">${esc(b.title)}</div>
                <div class="mt-p" data-autofit data-min-font="14">${esc(b.desc || 'Incluido')}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>

    <div class="foot-clean">
      <div class="cta-dark-clean">${esc(d.cta)}</div>
      ${contact ? `<span style="font-size:22px;font-weight:700;color:#334155;">${esc(contact)}</span>` : ''}
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

module.exports = {
  renderComicDuoShowcase,
  renderVersusRojoMenta,
  renderPastelAuroraChecklist,
  renderFintechComparativaCards,
  renderLavandaEstiloPos,
  renderMidnightVioletHorizon,
  renderNaranjaTresPasos,
  renderVioletIphonePaso,
  renderCleanAppOfertaBadge
};
