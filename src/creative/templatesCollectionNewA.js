'use strict';

/**
 * Colección Nueva A — 10 Plantillas Trimix 1-a-1 (IMG_9225 a IMG_9237)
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

function pickBullets(d, count = 3) {
  const src = Array.isArray(d.bullets) && d.bullets.length ? d.bullets : [];
  if (src.length) return src.slice(0, count);
  return [
    { title: d.headline || d.brandName, desc: d.detail || 'Calidad garantizada y atención inmediata.' },
    { title: 'Proceso 100% online', desc: 'Solicitud simple, clara y sin trámites.' },
    { title: 'Respaldo directo', desc: d.website || d.whatsapp || `Disponible hoy con ${d.brandName}.` }
  ].slice(0, count);
}

/* ========================================================================= */
/* 23) FINTECH CUPO APROBADO AZUL (Referencia 1:1 -> IMG_9225.jpeg)          */
/* ========================================================================= */
function renderFintechCupoAprobado(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 84 : 74, 44, 15);
  const aSize = fitFontSize(d.accent, d.isStory ? 86 : 76, 44, 15);
  const priceText = d.price || d.cta || 'Disponible hoy';
  const pSize = fitFontSize(priceText, d.isStory ? 84 : 76, 42, 11);
  const bullets = pickBullets(d, 3);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: radial-gradient(circle at 50% 24%, #ffffff 0%, #f1f6fe 56%, #e4eefc 100%);
      color: #0b1220;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: ${d.isStory ? '130px 68px 110px' : '74px 68px 66px'};
    }
    .geo-bg { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; pointer-events: none; }
    .stage {
      position: relative; z-index: 6; width: 100%; max-width: 920px;
      display: flex; flex-direction: column; align-items: center; text-align: center;
      gap: ${d.isStory ? '36px' : '24px'};
    }
    .brand-row { display: flex; align-items: center; justify-content: center; gap: 14px; }
    .brand-dot { width: 22px; height: 28px; border-radius: 6px 14px 14px 6px; background: #1d5bf7; flex-shrink: 0; }
    .hero-block { display: flex; flex-direction: column; align-items: center; gap: 6px; max-width: 880px; }
    .hero-light {
      font-family: "Plus Jakarta Sans", "Inter", sans-serif;
      font-size: ${hSize}px; font-weight: 300; line-height: 1.08; letter-spacing: -0.03em; color: #0f172a;
    }
    .hero-orange {
      font-family: "Plus Jakarta Sans", "Inter", sans-serif;
      font-size: ${aSize}px; font-weight: 800; line-height: 1.06; letter-spacing: -0.03em; color: #f97316;
    }
    .hero-sub {
      font-family: "Plus Jakarta Sans", "Inter", sans-serif;
      font-size: ${d.isStory ? 36 : 30}px; font-weight: 400; line-height: 1.32; color: #334155;
      max-width: 820px; margin-top: 8px;
    }
    .card-panel {
      width: 100%; background: #ffffff; border-radius: 36px;
      padding: ${d.isStory ? '44px 48px' : '34px 42px'};
      text-align: left;
      box-shadow: 0 32px 72px rgba(29, 91, 247, 0.12), 0 8px 24px rgba(15, 23, 42, 0.05);
      border: 1px solid rgba(29, 91, 247, 0.09);
      display: flex; flex-direction: column; gap: 22px;
    }
    .card-pill {
      display: inline-flex; align-self: flex-start; align-items: center;
      padding: 10px 22px; border-radius: 999px; background: #e8f0fe;
      color: #0f172a; font-size: 22px; font-weight: 700; letter-spacing: -0.01em;
    }
    .price-row { display: flex; align-items: center; flex-wrap: wrap; gap: 20px; }
    .price-big {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${pSize}px; font-weight: 800; line-height: 1.02; letter-spacing: -0.03em; color: #1d5bf7;
    }
    .status-pill {
      display: inline-flex; align-items: center; gap: 10px;
      padding: 10px 22px; border-radius: 999px; background: #eef4ff;
      color: #0f172a; font-size: 23px; font-weight: 700;
    }
    .status-dot { width: 12px; height: 12px; border-radius: 50%; background: #22c55e; }
    .ref-sub { font-size: 23px; font-weight: 500; color: #64748b; margin-top: -8px; }
    .divider { height: 1px; background: #e2e8f0; width: 100%; }
    .pts-list { display: flex; flex-direction: column; gap: 14px; }
    .pt-item {
      display: flex; align-items: flex-start; gap: 14px;
      font-size: ${d.isStory ? 26 : 23}px; line-height: 1.35; color: #1e293b;
    }
    .pt-bullet {
      width: 10px; height: 10px; border-radius: 50%; background: #1d5bf7;
      margin-top: 12px; flex-shrink: 0;
    }
    .pt-item strong { color: #0f172a; font-weight: 800; }
    .footer-line {
      font-size: 24px; font-weight: 700; color: #1d5bf7; letter-spacing: 0.01em;
      display: flex; align-items: center; gap: 16px; flex-wrap: wrap; justify-content: center;
    }
    .cta-pill {
      padding: 16px 38px; border-radius: 999px; background: #1d5bf7; color: #ffffff;
      font-size: 24px; font-weight: 800; letter-spacing: 0.03em; text-transform: uppercase;
      box-shadow: 0 14px 30px rgba(29, 91, 247, 0.28);
    }
  `;

  const body = `
    <svg class="geo-bg" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <path d="M${d.W * 0.74},-40 L${d.W * 0.74},46 Q${d.W * 0.74},154 ${d.W * 0.85},154 L${d.W + 40},154"
            fill="none" stroke="#1d5bf7" stroke-width="58" stroke-linecap="round" />
      <path d="M-40,${d.H - 135} L${d.W * 0.15},${d.H - 135} Q${d.W * 0.25},${d.H - 135} ${d.W * 0.25},${d.H - 20} L${d.W * 0.25},${d.H + 40}"
            fill="none" stroke="#1d5bf7" stroke-width="58" stroke-linecap="round" />
      <circle cx="${d.W - 86}" cy="${d.H * 0.38}" r="22" fill="#f97316" />
    </svg>
    <div class="stage">
      <div class="brand-row">
        <span class="brand-dot"></span>
        ${renderBrandMark(d, { light: false, size: 54 })}
      </div>
      <div class="hero-block">
        <div class="hero-light" data-autofit data-min-font="38">${esc(d.headline)}</div>
        ${d.accent ? `<div class="hero-orange" data-autofit data-min-font="38">${esc(d.accent)}</div>` : ''}
        ${d.detail ? `<div class="hero-sub" data-autofit data-min-font="22">${esc(d.detail)}</div>` : ''}
      </div>
      <div class="card-panel">
        <div class="card-pill">${esc(d.angleLabel || d.tag || d.brandName)}</div>
        <div class="price-row">
          <div class="price-big" data-autofit data-min-font="36">${esc(priceText)}</div>
          <div class="status-pill"><span class="status-dot"></span><span>${esc(d.cta || 'Disponible')}</span></div>
        </div>
        <div class="ref-sub">${esc(d.brandName)}${contact ? ` · ${esc(contact)}` : ''}</div>
        <div class="divider"></div>
        <div class="pts-list">
          ${bullets.map((b) => `<div class="pt-item" data-autofit data-min-font="18"><span class="pt-bullet"></span><span><strong>${esc(b.title)}${b.desc ? ': ' : ''}</strong>${esc(b.desc || '')}</span></div>`).join('')}
        </div>
      </div>
      <div class="footer-line">
        <span class="cta-pill">${esc(d.cta)}</span>
      </div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 24) LILA TARJETA 3D (Referencia 1:1 -> IMG_9226.jpeg)                     */
/* ========================================================================= */
function renderLilaTarjeta3d(d) {
  const heroVal = d.price || d.accent || d.headline;
  const hSize = fitFontSize(d.headline, d.isStory ? 74 : 62, 38, 16);
  const vSize = fitFontSize(heroVal, d.isStory ? 132 : 112, 54, 8);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: linear-gradient(160deg, #bec4f2 0%, #b4b9ea 55%, #a8aee6 100%);
      color: #140d0e;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: ${d.isStory ? '110px 68px 80px' : '68px 66px 56px'};
    }
    .phone-art {
      position: absolute; right: -40px; bottom: ${d.isStory ? '-20px' : '-35px'};
      width: ${d.isStory ? '860px' : '780px'}; height: ${d.isStory ? '720px' : '600px'};
      z-index: 2; pointer-events: none;
    }
    .top-bar {
      position: relative; z-index: 6; display: flex; justify-content: space-between; align-items: flex-start; gap: 24px;
    }
    .left-hero {
      position: relative; z-index: 6; max-width: ${d.isStory ? '920px' : '680px'};
      display: flex; flex-direction: column; gap: 16px; margin-top: ${d.isStory ? '24px' : '6px'};
    }
    .kicker-dark {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 800; line-height: 1.06; letter-spacing: -0.03em; color: #160c0e;
    }
    .mega-val {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${vSize}px; font-weight: 900; line-height: 0.96; letter-spacing: -0.04em; color: #140a0c;
    }
    .sub-clean {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${d.isStory ? 38 : 32}px; font-weight: 400; line-height: 1.28; color: #1f1722;
      max-width: ${d.isStory ? '880px' : '640px'};
    }
    .points-box {
      position: relative; z-index: 6; max-width: ${d.isStory ? '820px' : '540px'};
      margin-top: 12px; background: rgba(255,255,255,0.42); backdrop-filter: blur(8px);
      border: 1.5px solid rgba(20,12,14,0.14); border-radius: 24px; padding: 22px 26px;
    }
    .bottom-left {
      position: relative; z-index: 6; max-width: 520px; display: flex; flex-direction: column; gap: 12px;
    }
    .cta-dark {
      align-self: flex-start; padding: 16px 34px; border-radius: 999px;
      background: #140c0e; color: #ffb703; font-size: 23px; font-weight: 800;
      letter-spacing: 0.04em; text-transform: uppercase;
    }
    .legal-note { font-size: 20px; font-weight: 600; color: #262038; line-height: 1.35; }
  `;

  const body = `
    <!-- Teléfono 3D ámbar inclinado + tarjeta negra mate geométrica (1:1 a IMG_9226.jpeg, detrás del texto) -->
    <svg class="phone-art" viewBox="0 0 840 660" fill="none">
      <defs>
        <linearGradient id="amberScreen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffc300"/>
          <stop offset="100%" stop-color="#f59e0b"/>
        </linearGradient>
        <linearGradient id="darkCard" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1c191d"/>
          <stop offset="100%" stop-color="#09080a"/>
        </linearGradient>
        <filter id="dropLila" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="-18" dy="26" stdDeviation="24" flood-color="#5d629c" flood-opacity="0.45"/>
        </filter>
      </defs>
      <g transform="translate(80, 120) rotate(-32 340 240)" filter="url(#dropLila)">
        <!-- Cuerpo blanco lateral del teléfono 3D -->
        <rect x="30" y="130" width="660" height="400" rx="52" fill="#f7f2e8" stroke="#140c0e" stroke-width="8"/>
        <rect x="148" y="510" width="76" height="12" rx="6" fill="#140c0e"/>
        <!-- Pantalla ámbar superior -->
        <rect x="44" y="100" width="660" height="390" rx="48" fill="url(#amberScreen)" stroke="#140c0e" stroke-width="8"/>
        <rect x="140" y="148" width="90" height="20" rx="10" fill="none" stroke="#140c0e" stroke-width="4"/>
        <!-- Tarjeta negra geométrica saliendo del teléfono -->
        <g transform="translate(150, 26)">
          <rect x="0" y="16" width="440" height="270" rx="22" fill="#140c0e" opacity="0.28"/>
          <rect x="0" y="0" width="440" height="268" rx="22" fill="url(#darkCard)" stroke="#2f2a32" stroke-width="3"/>
          <rect x="190" y="34" width="110" height="110" rx="24" stroke="#ffffff" stroke-opacity="0.16" stroke-width="2.5"/>
          <rect x="108" y="128" width="88" height="88" rx="20" stroke="#ffffff" stroke-opacity="0.14" stroke-width="2.5"/>
          <rect x="278" y="114" width="82" height="82" rx="18" stroke="#ffffff" stroke-opacity="0.12" stroke-width="2.5"/>
          <rect x="220" y="162" width="38" height="38" rx="8" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2"/>
          <text x="34" y="56" fill="#ffffff" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="800">${esc(d.brandName)}</text>
          <text x="330" y="232" fill="#ffffff" font-family="Plus Jakarta Sans, sans-serif" font-size="28" font-weight="900" letter-spacing="2">PRO</text>
        </g>
      </g>
    </svg>

    <div class="top-bar">
      <div class="left-hero">
        <div class="kicker-dark" data-autofit data-min-font="34">${esc(d.headline)}</div>
        <div class="mega-val" data-autofit data-min-font="48">${esc(heroVal)}</div>
        ${d.accent && d.price ? `<div class="kicker-dark" style="font-size:${Math.round(hSize * 0.78)}px;" data-autofit data-min-font="30">${esc(d.accent)}</div>` : ''}
        ${d.detail ? `<div class="sub-clean" data-autofit data-min-font="22">${esc(d.detail)}</div>` : ''}
      </div>
      <div style="flex-shrink:0;">
        ${renderBrandMark(d, { light: false, size: 60 })}
      </div>
    </div>

    <div class="points-box">
      ${renderAnglePoints(d, { ink: '#140c0e', subInk: '#262038', accent: '#140c0e', divider: 'rgba(20,12,14,0.16)', maxItems: 3, fontSize: d.isStory ? 25 : 22, compact: !d.isStory })}
    </div>

    <div class="bottom-left">
      <div class="cta-dark">${esc(d.cta)}</div>
      <div class="legal-note">${esc(contact || d.brandName)}</div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 25) AMBER WORKSPACE UI (Referencia 1:1 -> IMG_9227.jpeg)                  */
/* ========================================================================= */
function renderAmberWorkspaceUi(d) {
  const hSize = fitFontSize(`${d.headline} ${d.accent}`.trim(), d.isStory ? 84 : 74, 42, 16);
  const bullets = pickBullets(d, 4);
  const highlightPrice = d.price || d.tag || '100% Online';

  const styles = `
    .canvas {
      background: linear-gradient(145deg, #f8b31e 0%, #f59e0b 60%, #e88e06 100%);
      color: #0b0f19;
      display: flex; align-items: center; justify-content: center;
      padding: ${d.isStory ? '96px 56px 96px 76px' : '58px 54px 66px 72px'};
    }
    .depth-sheet-1 {
      position: absolute; left: 32px; right: 98px; top: ${d.isStory ? '156px' : '118px'}; bottom: ${d.isStory ? '44px' : '24px'};
      background: rgba(255, 255, 255, 0.28); border-radius: 30px; z-index: 1;
    }
    .depth-sheet-2 {
      position: absolute; left: 54px; right: 76px; top: ${d.isStory ? '126px' : '88px'}; bottom: ${d.isStory ? '70px' : '44px'};
      background: rgba(255, 255, 255, 0.48); border-radius: 30px; z-index: 2;
    }
    .main-card {
      position: relative; z-index: 6; width: 100%; height: 100%;
      background: #ffffff; border-radius: 30px;
      padding: ${d.isStory ? '52px 52px 44px' : '40px 48px 34px'};
      box-shadow: 0 36px 80px rgba(140, 74, 0, 0.28);
      display: flex; flex-direction: column; justify-content: space-between; gap: ${d.isStory ? '30px' : '20px'};
      overflow: hidden;
    }
    .card-top { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
    .blue-cta {
      padding: 16px 34px; border-radius: 16px; background: #0c82f8; color: #ffffff;
      font-size: 24px; font-weight: 700; letter-spacing: -0.01em;
      box-shadow: 0 10px 24px rgba(12, 130, 248, 0.28); flex-shrink: 0;
    }
    .hero-wrap { display: flex; flex-direction: column; gap: 16px; }
    .hero-h {
      font-family: "Plus Jakarta Sans", "Inter", sans-serif;
      font-size: ${hSize}px; font-weight: 800; line-height: 1.04; letter-spacing: -0.035em; color: #0b0f19;
    }
    .sub-line {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${d.isStory ? 38 : 33}px; font-weight: 700; line-height: 1.24; color: #111827;
    }
    .sub-blue { color: #0c82f8; font-weight: 800; }
    .ice-banner {
      display: inline-flex; align-items: center; gap: 14px; align-self: flex-start;
      padding: 16px 30px; border-radius: 18px; background: #cfe1ef;
      color: #0b0f19; font-size: ${d.isStory ? 28 : 25}px; font-weight: 800; letter-spacing: -0.015em;
    }
    .mini-grid {
      display: grid; grid-template-columns: 1fr 1.25fr; gap: 18px; align-items: stretch;
      margin-top: 6px;
    }
    .ui-win {
      background: #ffffff; border: 1.5px solid #e5e7eb; border-radius: 18px;
      padding: 20px 22px; box-shadow: 0 14px 32px rgba(15, 23, 42, 0.08);
      display: flex; flex-direction: column; gap: 12px;
    }
    .win-dots { display: flex; gap: 7px; }
    .win-dots span { width: 10px; height: 10px; border-radius: 50%; background: #d1d5db; }
    .win-title { font-size: 22px; font-weight: 800; color: #0f172a; }
    .check-row {
      display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
      padding-top: 10px; border-top: 1px solid #f1f5f9;
      font-size: ${d.isStory ? 22 : 19}px; line-height: 1.3; color: #1e293b;
    }
    .done-pill {
      padding: 4px 12px; border-radius: 999px; background: #dcfce7; color: #15803d;
      font-size: 16px; font-weight: 800; flex-shrink: 0; white-space: nowrap;
    }
    .done-pill.prog { background: #dbeafe; color: #1d4ed8; }
    .card-foot {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 20px; font-weight: 700; color: #64748b; padding-top: 6px;
    }
  `;

  const body = `
    <div class="depth-sheet-1"></div>
    <div class="depth-sheet-2"></div>
    <div class="main-card">
      <div class="card-top">
        ${renderBrandMark(d, { light: false, size: 54 })}
        <div class="blue-cta">${esc(d.cta)}</div>
      </div>

      <div class="hero-wrap">
        <div class="hero-h" data-autofit data-min-font="38">${esc(d.headline)}${d.accent ? `<br/>${esc(d.accent)}` : ''}</div>
        <div class="sub-line">
          <span class="sub-blue">${esc(highlightPrice)}</span>${d.detail ? ` — ${esc(d.detail)}` : ''}
        </div>
        <div class="ice-banner">
          <span>${esc(d.angleLabel || d.tag || `Disponible en ${d.brandName}`)}</span>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="#0b0f19"><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z"/></svg>
        </div>
      </div>

      <div class="mini-grid">
        <div class="ui-win">
          <div class="win-dots"><span></span><span></span><span></span></div>
          <div class="win-title">Crecimiento activo</div>
          <svg viewBox="0 0 320 150" style="width:100%;height:${d.isStory ? '190px' : '135px'};">
            <defs>
              <linearGradient id="gArea1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.75"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0.1"/></linearGradient>
              <linearGradient id="gArea2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#84cc16" stop-opacity="0.8"/><stop offset="100%" stop-color="#84cc16" stop-opacity="0.12"/></linearGradient>
              <linearGradient id="gArea3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6366f1" stop-opacity="0.8"/><stop offset="100%" stop-color="#6366f1" stop-opacity="0.18"/></linearGradient>
            </defs>
            <line x1="16" y1="132" x2="306" y2="132" stroke="#e2e8f0" stroke-width="2"/>
            <path d="M18,132 L68,94 L126,118 L188,42 L252,58 L302,34 L302,132 Z" fill="url(#gArea1)"/>
            <path d="M18,132 L68,108 L126,124 L188,68 L252,78 L302,58 L302,132 Z" fill="url(#gArea2)"/>
            <path d="M18,132 L68,120 L126,128 L188,96 L252,102 L302,88 L302,132 Z" fill="url(#gArea3)"/>
          </svg>
          <div style="font-size:19px;font-weight:700;color:#0c82f8;">${esc(d.website || d.brandName)}</div>
        </div>

        <div class="ui-win">
          <div class="win-dots"><span></span><span></span><span></span></div>
          <div class="win-title">${esc(d.angleLabel || 'Checklist incluido')}</div>
          ${bullets.map((b, i) => `
            <div class="check-row" data-autofit data-min-font="16">
              <span><strong>${esc(b.title)}</strong>${b.desc ? ` · ${esc(b.desc)}` : ''}</span>
              <span class="done-pill ${i === bullets.length - 1 ? 'prog' : ''}">${i === bullets.length - 1 ? 'Activo' : 'Listo'}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card-foot">
        <span>${esc(d.brandName)}</span>
        <span>${esc(formatContact(d) || 'Atención directa')}</span>
      </div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 26) ARCOÍRIS CARD AZUL (Referencia 1:1 -> IMG_9228.jpeg)                  */
/* ========================================================================= */
function renderArcoirisCardAzul(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 84 : 74, 42, 16);
  const aSize = fitFontSize(d.accent || d.price, d.isStory ? 84 : 74, 42, 15);
  const bullets = pickBullets(d, 2);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: linear-gradient(180deg, #f7f9fc 0%, #eef2f8 100%);
      color: #0b1428;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '110px 64px 86px' : '64px 62px 52px'};
    }
    .arch-bg {
      position: absolute; left: 0; right: 0; bottom: ${d.isStory ? '220px' : '110px'};
      width: 100%; height: ${d.isStory ? '680px' : '540px'}; z-index: 1; pointer-events: none;
    }
    .top-block {
      position: relative; z-index: 6; width: 100%; max-width: 920px;
      display: flex; flex-direction: column; align-items: center; text-align: center; gap: 18px;
    }
    .h1-navy {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 800; line-height: 1.06; letter-spacing: -0.03em; color: #0c1730;
    }
    .h1-blue { color: #0057ff; }
    .sub-slate {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${d.isStory ? 34 : 29}px; font-weight: 500; line-height: 1.32; color: #3f4b5e;
      max-width: 840px;
    }
    .badges-row { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; margin-top: 6px; }
    .dark-chip {
      padding: 13px 26px; border-radius: 14px; background: #0a0f1c; color: #ffffff;
      font-size: 21px; font-weight: 700; display: inline-flex; align-items: center; gap: 10px;
    }
    .card-stage {
      position: relative; z-index: 6; width: 100%; max-width: 860px;
      display: flex; flex-direction: column; align-items: center; gap: 26px;
    }
    .blue-card {
      position: relative; width: ${d.isStory ? '680px' : '600px'}; min-height: ${d.isStory ? '390px' : '330px'};
      border-radius: 30px; overflow: hidden;
      background: linear-gradient(135deg, #0057ff 0%, #1d6fff 55%, #0041cc 100%);
      box-shadow: 0 34px 70px rgba(0, 87, 255, 0.34), 0 10px 24px rgba(15, 23, 42, 0.14);
      padding: 36px 40px; color: #ffffff;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .card-pattern { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0.24; pointer-events: none; }
    .card-top-row { position: relative; z-index: 3; display: flex; justify-content: space-between; align-items: center; }
    .card-chip-svg { width: 64px; height: 48px; border-radius: 10px; background: linear-gradient(135deg, #f8fafc, #cbd5e1); border: 1.5px solid #94a3b8; }
    .card-body { position: relative; z-index: 3; text-align: left; display: flex; flex-direction: column; gap: 10px; margin-top: 18px; }
    .card-item { font-size: ${d.isStory ? 25 : 22}px; font-weight: 600; line-height: 1.3; color: rgba(255,255,255,0.96); }
    .pill-float {
      background: #ffffff; border-radius: 999px; padding: 18px 34px;
      box-shadow: 0 18px 42px rgba(15, 23, 42, 0.12);
      display: inline-flex; align-items: center; gap: 14px; flex-wrap: wrap; justify-content: center;
      font-size: 25px; font-weight: 800; color: #0c1730;
    }
    .ok-circle {
      width: 34px; height: 34px; border-radius: 50%; background: #16a34a; color: #ffffff;
      display: inline-flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 900;
    }
    .green-val { color: #16a34a; }
    .foot-note {
      position: relative; z-index: 6; font-size: 21px; font-weight: 500; color: #64748b; text-align: center;
    }
  `;

  const body = `
    <!-- Arco arcoíris dorado/celeste/azul detrás de la tarjeta (1:1 a IMG_9228.jpeg) -->
    <svg class="arch-bg" viewBox="0 0 1080 560" preserveAspectRatio="none">
      <defs>
        <linearGradient id="fadeArch" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="1"/>
          <stop offset="80%" stop-color="#ffffff" stop-opacity="0.9"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </linearGradient>
        <mask id="archMask"><rect width="1080" height="560" fill="url(#fadeArch)"/></mask>
      </defs>
      <g mask="url(#archMask)">
        <path d="M110,560 A430,430 0 0 1 970,560" fill="none" stroke="#f5cb5c" stroke-width="58"/>
        <path d="M168,560 A372,372 0 0 1 912,560" fill="none" stroke="#dbeeff" stroke-width="54"/>
        <path d="M222,560 A318,318 0 0 1 858,560" fill="none" stroke="#0057ff" stroke-width="54"/>
      </g>
    </svg>

    <div class="top-block">
      ${renderBrandMark(d, { light: false, size: 56 })}
      <div class="h1-navy">
        ${esc(d.headline)}${d.accent ? `<br/><span class="h1-blue">${esc(d.accent)}</span>` : ''}
      </div>
      ${d.detail ? `<div class="sub-slate" data-autofit data-min-font="22">${esc(d.detail)}</div>` : ''}
      <div class="badges-row">
        <span class="dark-chip">${esc(d.cta)}</span>
        ${d.price ? `<span class="dark-chip" style="background:#0057ff;">${esc(d.price)}</span>` : ''}
      </div>
    </div>

    <div class="card-stage">
      <div class="blue-card">
        <svg class="card-pattern" viewBox="0 0 600 360">
          ${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${80 + (i % 3) * 210}" cy="${90 + Math.floor(i / 3) * 180}" r="74" fill="none" stroke="#ffffff" stroke-width="2" stroke-dasharray="6 8"/><circle cx="${80 + (i % 3) * 210}" cy="${90 + Math.floor(i / 3) * 180}" r="42" fill="none" stroke="#ffffff" stroke-width="1.5"/>`).join('')}
        </svg>
        <div class="card-top-row">
          <div class="card-chip-svg"></div>
          <div style="font-size:28px;font-weight:900;letter-spacing:-0.02em;">${esc(d.brandName)}</div>
        </div>
        <div class="card-body">
          ${bullets.map((b) => `<div class="card-item" data-autofit data-min-font="18"><strong>${esc(b.title)}:</strong> ${esc(b.desc || '')}</div>`).join('')}
        </div>
      </div>

      <div class="pill-float">
        <span class="ok-circle">&#10003;</span>
        <span>${esc(d.angleLabel || d.brandName)}</span>
        <span class="green-val">${esc(d.price || d.cta)}</span>
      </div>
    </div>

    <div class="foot-note">${esc(contact || `${d.brandName} · Servicio verificado`)}</div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 27) AMARILLO MONEDA 3D (Referencia 1:1 -> IMG_9229.jpeg)                  */
/* ========================================================================= */
function renderAmarilloMoneda3d(d) {
  const fullHead = `${d.headline} ${d.accent}`.trim().toUpperCase();
  const hSize = fitFontSize(fullHead, d.isStory ? 96 : 82, 46, 16);
  const bullets = pickBullets(d, 2);
  const leftVal = d.price || bullets[0]?.title || '100% ONLINE';
  const rightVal = bullets[1]?.title || d.cta || 'HOY MISMO';
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: radial-gradient(circle at 50% 48%, #fff14a 0%, #ffe600 58%, #f7d800 100%);
      color: #0b0d12;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '96px 64px 82px' : '56px 62px 48px'};
    }
    .top-bar {
      position: relative; z-index: 6; width: 100%;
      display: flex; align-items: center; justify-content: space-between; gap: 20px;
    }
    .top-cat {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: 32px; font-weight: 800; line-height: 1.08; color: #1e293b; text-align: left;
    }
    .hero-mega {
      position: relative; z-index: 6; text-align: center; max-width: 950px;
      font-family: "Montserrat", sans-serif;
      font-size: ${hSize}px; font-weight: 900; line-height: 0.96; letter-spacing: -0.03em;
      text-transform: uppercase; color: #090a0d;
    }
    .coin-stage {
      position: relative; z-index: 2; display: flex; align-items: center; justify-content: center;
      margin: ${d.isStory ? '8px 0' : '-6px 0'};
    }
    .desc-yellow {
      position: relative; z-index: 6; max-width: 880px; text-align: center;
      font-size: ${d.isStory ? 30 : 25}px; font-weight: 600; line-height: 1.32; color: #1e293b;
    }
    .split-vals {
      position: relative; z-index: 6; width: 100%; max-width: 940px;
      display: grid; grid-template-columns: 1fr 120px 1fr; align-items: center; text-align: center; gap: 10px;
    }
    .val-kicker { font-size: 20px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #1f2937; }
    .val-big {
      font-family: "Montserrat", sans-serif;
      font-size: ${fitFontSize(leftVal, 56, 30, 10)}px; font-weight: 900; line-height: 1.05; color: #0f172a;
      margin: 6px 0;
    }
    .val-sub { font-size: 20px; font-weight: 600; color: #1f2937; line-height: 1.25; }
    .cta-blue {
      position: relative; z-index: 6; padding: 20px 64px; border-radius: 999px;
      background: linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%);
      color: #ffffff; font-size: 32px; font-weight: 800; letter-spacing: 0.01em;
      box-shadow: 0 16px 34px rgba(29, 78, 216, 0.34);
    }
    .foot-bold {
      position: relative; z-index: 6; font-size: 20px; font-weight: 800; letter-spacing: 0.04em;
      text-transform: uppercase; color: #111827; text-align: center;
    }
  `;

  const body = `
    <div class="top-bar">
      <div class="top-cat">${esc(d.angleLabel || d.tag || 'DESTACADO')}</div>
      ${renderBrandMark(d, { light: false, size: 54 })}
    </div>

    <div class="hero-mega" data-autofit data-min-font="42">${esc(fullHead)}</div>

    <!-- Moneda metálica 3D plateada con brillo especular (1:1 a IMG_9229.jpeg) -->
    <div class="coin-stage">
      <svg width="${d.isStory ? 340 : 270}" height="${d.isStory ? 340 : 270}" viewBox="0 0 320 320">
        <defs>
          <linearGradient id="coinRim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f8fafc"/><stop offset="45%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/>
          </linearGradient>
          <linearGradient id="coinFace" x1="0.1" y1="0.1" x2="0.9" y2="0.9">
            <stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#e2e8f0"/><stop offset="78%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#94a3b8"/>
          </linearGradient>
          <filter id="coinSh"><feDropShadow dx="12" dy="18" stdDeviation="16" flood-color="#a16207" flood-opacity="0.35"/></filter>
        </defs>
        <g transform="rotate(-14 160 160)" filter="url(#coinSh)">
          <ellipse cx="174" cy="166" rx="116" ry="126" fill="url(#coinRim)" stroke="#64748b" stroke-width="3"/>
          <ellipse cx="154" cy="158" rx="116" ry="126" fill="url(#coinFace)" stroke="#ffffff" stroke-width="5"/>
          <ellipse cx="154" cy="158" rx="92" ry="102" fill="none" stroke="#94a3b8" stroke-width="4" opacity="0.65"/>
          <text x="154" y="206" text-anchor="middle" font-family="Montserrat, sans-serif" font-size="146" font-weight="900" fill="#cbd5e1" stroke="#64748b" stroke-width="4">$</text>
        </g>
        <!-- Destello blanco superior derecho -->
        <path d="M242,46 L250,80 L284,88 L250,96 L242,130 L234,96 L200,88 L234,80 Z" fill="#ffffff"/>
      </svg>
    </div>

    ${d.detail ? `<div class="desc-yellow" data-autofit data-min-font="20">${esc(d.detail)}</div>` : ''}

    <div class="split-vals">
      <div>
        <div class="val-kicker">${esc(d.price ? 'VALOR TRANSPARENTE' : 'BENEFICIO 1')}</div>
        <div class="val-big" data-autofit data-min-font="26">${esc(leftVal)}</div>
        <div class="val-sub" data-autofit data-min-font="16">${esc(bullets[0]?.desc || 'Disponible hoy')}</div>
      </div>
      <div style="display:flex;justify-content:center;">
        <svg width="108" height="108" viewBox="0 0 100 100"><path d="M50,4 L60,40 L96,50 L60,60 L50,96 L40,60 L4,50 L40,40 Z" fill="#ffffff"/></svg>
      </div>
      <div>
        <div class="val-kicker">${esc('INCLUYE HOY')}</div>
        <div class="val-big" data-autofit data-min-font="26">${esc(rightVal)}</div>
        <div class="val-sub" data-autofit data-min-font="16">${esc(bullets[1]?.desc || d.brandName)}</div>
      </div>
    </div>

    <div class="cta-blue">${esc(d.cta)}</div>
    <div class="foot-bold">${esc(contact || `CONSULTA HOY CON ${d.brandName}`)}</div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 28) OBSIDIAN PHONE REGALO (Referencia 1:1 -> IMG_9230.jpeg)               */
/* ========================================================================= */
function renderObsidianPhoneRegalo(d) {
  const fullHead = `${d.headline}${d.price ? ` · ${d.price}` : (d.accent ? ` ${d.accent}` : '')}`.trim();
  const hSize = fitFontSize(fullHead, d.isStory ? 74 : 64, 38, 18);
  const bullets = pickBullets(d, 2);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: radial-gradient(circle at 50% 28%, #3c342e 0%, #1d1919 52%, #070709 100%);
      color: #ffffff;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: ${d.isStory ? '86px 64px 86px' : '50px 58px 52px'};
    }
    .red-ribbon-bg { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; pointer-events: none; }
    .bottom-scrim {
      position: absolute; left: 0; right: 0; bottom: 0; height: ${d.isStory ? '52%' : '48%'};
      background: linear-gradient(180deg, rgba(5,5,8,0) 0%, rgba(5,5,8,0.84) 36%, rgba(5,5,8,0.97) 100%);
      z-index: 3; pointer-events: none;
    }
    .top-logo { position: relative; z-index: 6; display: flex; align-items: center; justify-content: space-between; }
    .phone-center {
      position: relative; z-index: 4; display: flex; justify-content: center; align-items: center;
      margin-top: ${d.isStory ? '10px' : '-10px'};
    }
    .phone-shell {
      position: relative; width: ${d.isStory ? '500px' : '440px'}; height: ${d.isStory ? '720px' : '560px'};
      border-radius: 56px; background: linear-gradient(180deg, #f8fafc 0%, #dbe4ee 100%);
      border: 14px solid #18181b;
      box-shadow: 0 34px 70px rgba(0, 0, 0, 0.72), inset 0 0 0 2px rgba(255,255,255,0.22);
      padding: 26px 26px; display: flex; flex-direction: column; align-items: center;
    }
    .phone-status {
      width: 100%; display: flex; justify-content: space-between; align-items: center;
      color: #0f172a; font-size: 20px; font-weight: 700; margin-bottom: 18px;
    }
    .phone-cam { width: 18px; height: 18px; border-radius: 50%; background: #09090b; }
    .gift-modal {
      width: 112%; margin-left: -12%; background: #ffffff; border-radius: 34px;
      padding: ${d.isStory ? '36px 32px' : '26px 26px'};
      box-shadow: 0 26px 54px rgba(0, 0, 0, 0.32);
      display: flex; flex-direction: column; align-items: center; text-align: center; gap: 16px;
      color: #0f172a;
    }
    .gift-title { font-size: ${d.isStory ? 34 : 29}px; font-weight: 400; line-height: 1.18; color: #0f172a; }
    .gift-title strong { font-weight: 800; display: block; color: #0f172a; }
    .bottom-content {
      position: relative; z-index: 6; display: flex; flex-direction: column; align-items: center;
      text-align: center; gap: 18px;
    }
    .white-hero {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 800; line-height: 1.08; letter-spacing: -0.025em;
      color: #ffffff; text-shadow: 0 6px 24px rgba(0,0,0,0.65);
    }
    .white-sub {
      font-size: ${d.isStory ? 32 : 27}px; font-weight: 500; line-height: 1.32; color: rgba(255,255,255,0.92);
      max-width: 900px;
    }
    .bottom-bar {
      width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 24px;
      margin-top: 10px; text-align: left;
    }
    .red-cta {
      padding: 20px 42px; border-radius: 999px; background: #ef0014; color: #ffffff;
      font-size: 25px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase;
      box-shadow: 0 14px 32px rgba(239, 0, 20, 0.45); flex-shrink: 0;
    }
    .legal-right { font-size: 21px; line-height: 1.35; color: rgba(255,255,255,0.86); flex: 1; }
  `;

  const body = `
    <!-- Cinta roja geométrica dinámica detrás del teléfono (1:1 a IMG_9230.jpeg) -->
    <svg class="red-ribbon-bg" viewBox="0 0 ${d.W} ${d.H}" preserveAspectRatio="none">
      <polyline points="60,${d.H * 0.78} 145,${d.H * 0.30} 825,${d.H * 0.16} ${d.W + 40},${d.H * 0.44}"
                fill="none" stroke="#ef0014" stroke-width="34" stroke-linejoin="miter"/>
      <polygon points="${d.W * 0.52},${d.H} ${d.W},${d.H * 0.78} ${d.W},${d.H * 0.92} ${d.W * 0.66},${d.H}" fill="#ef0014" opacity="0.88"/>
    </svg>
    <div class="bottom-scrim"></div>

    <div class="top-logo">
      ${renderBrandMark(d, { light: true, size: 56 })}
      <span style="padding:10px 22px;border-radius:999px;background:#ef0014;color:#fff;font-size:20px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;">${esc(d.angleLabel || d.tag || 'ESPECIAL')}</span>
    </div>

    <div class="phone-center">
      <div class="phone-shell">
        <div class="phone-status"><span>9:41</span><span class="phone-cam"></span><span>100%</span></div>
        <div class="gift-modal">
          <!-- Regalo 3D rojo brillante con lazo blanco -->
          <svg width="${d.isStory ? 180 : 148}" height="${d.isStory ? 160 : 132}" viewBox="0 0 180 160">
            <defs>
              <linearGradient id="gRedL" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff2e2e"/><stop offset="100%" stop-color="#b91c1c"/></linearGradient>
              <linearGradient id="gRedR" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#dc2626"/><stop offset="100%" stop-color="#7f1d1d"/></linearGradient>
              <linearGradient id="gRedT" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff4d4d"/><stop offset="100%" stop-color="#dc2626"/></linearGradient>
            </defs>
            <polygon points="34,62 90,82 90,146 34,124" fill="url(#gRedL)"/>
            <polygon points="90,82 146,62 146,124 90,146" fill="url(#gRedR)"/>
            <polygon points="28,50 90,32 152,50 90,72" fill="url(#gRedT)"/>
            <polygon points="56,69 70,74 70,138 56,133" fill="#ffffff" opacity="0.94"/>
            <polygon points="110,74 124,69 124,133 110,138" fill="#e2e8f0" opacity="0.94"/>
            <path d="M90,46 C64,14 42,36 74,52 M90,46 C116,14 138,36 106,52" fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round"/>
          </svg>
          <div class="gift-title" data-autofit data-min-font="20">
            <span>${esc(d.tag || 'Beneficio destacado')}</span>
            <strong>${esc(d.price || bullets[0]?.title || d.brandName)}</strong>
          </div>
        </div>
      </div>
    </div>

    <div class="bottom-content">
      <div class="white-hero" data-autofit data-min-font="34">${esc(fullHead)}</div>
      <div class="white-sub" data-autofit data-min-font="21">${esc(d.detail || bullets[0]?.desc || `Disponible hoy en ${d.brandName}.`)}</div>
      <div class="bottom-bar">
        <div class="red-cta">${esc(d.cta)}</div>
        <div class="legal-right" data-autofit data-min-font="17">
          ${bullets.map((b) => `<strong>${esc(b.title)}:</strong> ${esc(b.desc || '')}`).join(' · ')}
          ${contact ? `<br/>${esc(contact)}` : ''}
        </div>
      </div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 29) EDITORIAL ILUSTRACIÓN RETRO (Referencia 1:1 -> IMG_9232.jpeg)         */
/* ========================================================================= */
function renderEditorialIlustracionFuego(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 90 : 80, 44, 15);
  const aSize = fitFontSize(d.accent || d.price || 'Resultados reales.', d.isStory ? 90 : 80, 44, 15);
  const bullets = pickBullets(d, 3);
  const contact = [d.website, d.price, d.whatsapp].filter(Boolean).join('  ·  ');

  const styles = `
    .canvas {
      background: #ffffff;
      color: #0d1526;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: ${d.isStory ? '110px 66px 76px' : '64px 62px 50px'};
    }
    .head-block {
      position: relative; z-index: 6; text-align: center; width: 100%; max-width: 940px;
      display: flex; flex-direction: column; align-items: center; gap: 10px;
    }
    .h-dark {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${hSize}px; font-weight: 900; line-height: 1.04; letter-spacing: -0.035em; color: #0d1526;
    }
    .h-red {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${aSize}px; font-weight: 900; line-height: 1.04; letter-spacing: -0.035em; color: #e53935;
    }
    .sub-ed {
      font-size: ${d.isStory ? 30 : 25}px; font-weight: 500; line-height: 1.35; color: #475569; max-width: 820px; margin-top: 8px;
    }
    .art-stage {
      position: relative; z-index: 2; width: 100%; display: flex; justify-content: center; align-items: center;
    }
    .pts-strip {
      position: relative; z-index: 6; width: 100%; max-width: 920px;
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px;
    }
    .pt-box {
      border: 3px solid #0d1526; border-radius: 18px; padding: 18px 20px; background: #fff9f5;
      text-align: left;
    }
    .pt-box-t { font-size: 22px; font-weight: 800; color: #e53935; margin-bottom: 4px; }
    .pt-box-d { font-size: 20px; font-weight: 600; color: #0d1526; line-height: 1.3; }
    .footer-clean {
      position: relative; z-index: 6; display: flex; align-items: center; gap: 18px; flex-wrap: wrap; justify-content: center;
      font-size: 24px; font-weight: 700; color: #475569;
    }
  `;

  const body = `
    <div class="head-block">
      ${renderBrandMark(d, { light: false, size: 48 })}
      <div class="h-dark" data-autofit data-min-font="40">${esc(d.headline)}</div>
      <div class="h-red" data-autofit data-min-font="40">${esc(d.accent || d.price || 'Resultados reales.')}</div>
      ${d.detail ? `<div class="sub-ed" data-autofit data-min-font="20">${esc(d.detail)}</div>` : ''}
    </div>

    <!-- Ilustración editorial vectorial retro (estilo 1:1 a IMG_9232.jpeg: personaje en escritorio + sobres en llamas volando) -->
    <div class="art-stage">
      <svg width="${d.isStory ? 840 : 660}" height="${d.isStory ? 620 : 470}" viewBox="0 0 760 560" fill="none">
        <!-- Líneas de movimiento arqueadas rojas -->
        <path d="M580,290 C540,120 340,70 190,145" stroke="#ef4444" stroke-width="5" stroke-linecap="round" stroke-dasharray="14 14"/>
        <path d="M615,280 C595,85 385,35 245,105" stroke="#f97316" stroke-width="4" stroke-linecap="round" stroke-dasharray="10 12"/>
        <!-- Sobres en llamas volando en arco -->
        ${[
          { x: 180, y: 120, r: -28 },
          { x: 290, y: 60, r: -8 },
          { x: 425, y: 58, r: 16 },
          { x: 545, y: 120, r: 36 },
          { x: 610, y: 215, r: 62 },
          { x: 430, y: 145, r: 22 }
        ].map((e) => `
          <g transform="translate(${e.x},${e.y}) rotate(${e.r})">
            <path d="M-12,-8 C-2,-34 26,-36 38,-14 C54,-28 66,-4 52,18 L-10,18 Z" fill="#fb923c" opacity="0.9"/>
            <rect x="-26" y="-12" width="64" height="42" rx="6" fill="#ef4444" stroke="#0d1526" stroke-width="4"/>
            <path d="M-24,-10 L6,12 L36,-10" stroke="#0d1526" stroke-width="4" fill="none"/>
          </g>
        `).join('')}

        <!-- Mesa de trabajo -->
        <line x1="60" y1="530" x2="700" y2="530" stroke="#0d1526" stroke-width="6" stroke-linecap="round"/>
        <rect x="370" y="390" width="300" height="22" rx="4" fill="#ffffff" stroke="#0d1526" stroke-width="5"/>
        <rect x="415" y="412" width="18" height="118" fill="#ffffff" stroke="#0d1526" stroke-width="5"/>
        <rect x="612" y="412" width="18" height="118" fill="#ffffff" stroke="#0d1526" stroke-width="5"/>

        <!-- Laptop abierta -->
        <polygon points="480,275 660,275 635,382 460,382" fill="#ffffff" stroke="#0d1526" stroke-width="5" stroke-linejoin="round"/>
        <rect x="488" y="286" width="156" height="16" fill="#5b6ee1"/>
        <rect x="498" y="314" width="118" height="36" rx="4" stroke="#0d1526" stroke-width="4"/>
        <line x1="498" y1="314" x2="616" y2="350" stroke="#0d1526" stroke-width="3"/>
        <line x1="616" y1="314" x2="498" y2="350" stroke="#0d1526" stroke-width="3"/>
        <rect x="400" y="376" width="236" height="14" rx="5" fill="#e2e8f0" stroke="#0d1526" stroke-width="5"/>

        <!-- Mascota ejecutiva con gafas trabajando en la laptop -->
        <g>
          <!-- Cuerpo / chaqueta azul cobalto -->
          <path d="M168,370 C172,292 238,242 324,250 L380,295 L380,382 L272,398 L168,390 Z" fill="#5b6ee1" stroke="#0d1526" stroke-width="5" stroke-linejoin="round"/>
          <!-- Patas -->
          <path d="M196,392 L182,516 L246,516 L252,400" fill="#f5f3e7" stroke="#0d1526" stroke-width="5" stroke-linejoin="round"/>
          <path d="M286,396 L282,516 L346,516 L340,392" fill="#f5f3e7" stroke="#0d1526" stroke-width="5" stroke-linejoin="round"/>
          <!-- Cola animada -->
          <path d="M168,378 C118,355 104,312 114,270" stroke="#0d1526" stroke-width="6" stroke-linecap="round" fill="none"/>
          <path d="M90,305 C84,328 88,348 102,366" stroke="#0d1526" stroke-width="3.5" stroke-linecap="round" fill="none"/>
          <!-- Cabeza -->
          <path d="M312,216 C312,174 368,164 416,184 C458,202 478,244 468,280 C456,314 398,324 352,306 C322,294 312,256 312,216 Z" fill="#f5f3e7" stroke="#0d1526" stroke-width="5"/>
          <!-- Oreja azul -->
          <path d="M336,214 C312,218 294,284 314,326 C334,344 364,332 368,290 C370,252 360,214 336,214 Z" fill="#5b6ee1" stroke="#0d1526" stroke-width="5"/>
          <!-- Gafas oscuras cool -->
          <path d="M366,226 L410,226 L404,254 C398,266 374,266 368,252 Z" fill="#0d1526"/>
          <path d="M418,226 L456,226 L450,252 C444,264 424,264 418,250 Z" fill="#0d1526"/>
          <line x1="358" y1="226" x2="460" y2="226" stroke="#0d1526" stroke-width="6"/>
          <!-- Nariz -->
          <ellipse cx="472" cy="264" rx="18" ry="13" fill="#0d1526"/>
          <!-- Manos tecleando -->
          <rect x="382" y="352" width="66" height="28" rx="14" fill="#f5f3e7" stroke="#0d1526" stroke-width="5"/>
        </g>
      </svg>
    </div>

    <div class="pts-strip">
      ${bullets.map((b) => `
        <div class="pt-box">
          <div class="pt-box-t" data-autofit data-min-font="16">${esc(b.title)}</div>
          <div class="pt-box-d" data-autofit data-min-font="15">${esc(b.desc || 'Disponible hoy')}</div>
        </div>
      `).join('')}
    </div>

    <div class="footer-clean">
      <span>${esc(contact || d.brandName)}</span>
      <span style="padding:10px 24px;border-radius:999px;background:#0d1526;color:#fff;font-size:20px;">${esc(d.cta)}</span>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 30) OBSIDIAN METAL ARCOÍRIS (Referencia 1:1 -> IMG_9233.jpeg)             */
/* ========================================================================= */
function renderObsidianRainbowMetal(d) {
  const hSize = fitFontSize(`${d.headline} ${d.accent}`.trim(), d.isStory ? 84 : 74, 42, 18);
  const metricVal = d.price || '100%';
  const mSize = fitFontSize(metricVal, d.isStory ? 88 : 74, 42, 7);
  const bullets = pickBullets(d, 3);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: radial-gradient(circle at 72% 60%, #16181f 0%, #07080b 65%, #030406 100%);
      color: #ffffff;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: ${d.isStory ? '106px 66px 96px' : '64px 64px 62px'};
    }
    .coins-bg { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; pointer-events: none; }
    .top-row {
      position: relative; z-index: 6; display: flex; align-items: center; justify-content: space-between; gap: 20px;
    }
    .rainbow-pill {
      padding: 3px; border-radius: 999px;
      background: linear-gradient(90deg, #ff3b30 0%, #ffcc00 28%, #34c759 54%, #38bdf8 78%, #a855f7 100%);
      display: inline-flex;
    }
    .rainbow-pill-inner {
      background: #07080b; border-radius: 999px; padding: 12px 26px;
      font-size: 24px; font-weight: 500; color: #f8fafc; letter-spacing: 0.01em;
    }
    .hero-block {
      position: relative; z-index: 6; display: flex; flex-direction: column; gap: 24px;
      margin-top: ${d.isStory ? '30px' : '14px'};
    }
    .hero-light {
      font-family: "Plus Jakarta Sans", "Inter", sans-serif;
      font-size: ${hSize}px; font-weight: 300; line-height: 1.08; letter-spacing: -0.03em; color: #b6bcc8;
    }
    .hero-light strong { font-weight: 500; color: #ffffff; }
    .body-copy {
      font-size: ${d.isStory ? 34 : 29}px; font-weight: 400; line-height: 1.38; color: rgba(241, 245, 249, 0.9);
      max-width: 780px;
    }
    .lower-split {
      position: relative; z-index: 6; display: grid;
      grid-template-columns: ${d.isStory ? '1fr' : '1fr 1.15fr'}; gap: 28px; align-items: end;
    }
    .cta-col { display: flex; flex-direction: column; gap: 18px; align-items: flex-start; }
    .crimson-cta {
      padding: 20px 44px; border-radius: 999px; background: #e11138; color: #ffffff;
      font-size: 27px; font-weight: 700; letter-spacing: 0.01em;
      box-shadow: 0 16px 36px rgba(225, 17, 56, 0.42);
    }
    .dark-glass-card {
      background: rgba(11, 13, 18, 0.88); backdrop-filter: blur(14px);
      border: 1.5px solid rgba(255, 255, 255, 0.22); border-radius: 26px;
      padding: 30px 34px; display: flex; align-items: center; justify-content: space-between; gap: 20px;
      box-shadow: 0 24px 56px rgba(0, 0, 0, 0.65);
    }
    .glass-left { display: flex; flex-direction: column; gap: 8px; }
    .glass-eyebrow { font-size: 21px; color: #94a3b8; font-weight: 500; }
    .glass-label { font-size: 28px; color: #ffffff; font-weight: 700; line-height: 1.2; }
    .mint-num {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${mSize}px; font-weight: 700; color: #4ade80; line-height: 1; white-space: nowrap;
    }
    .pts-dark {
      position: relative; z-index: 6; border-top: 1px solid rgba(255,255,255,0.12); padding-top: 22px;
      display: flex; flex-direction: column; gap: 12px;
    }
    .foot-dark { font-size: 21px; color: #94a3b8; font-weight: 500; }
  `;

  const body = `
    <!-- Monedas metálicas oscuras 3D con brillo cromo (1:1 a IMG_9233.jpeg) -->
    <svg class="coins-bg" viewBox="0 0 ${d.W} ${d.H}">
      <defs>
        <linearGradient id="darkChrome" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#9ca3af"/><stop offset="28%" stop-color="#1f2937"/><stop offset="60%" stop-color="#6b7280"/><stop offset="100%" stop-color="#090a0d"/>
        </linearGradient>
        <radialGradient id="coinCore" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#4b5563"/><stop offset="55%" stop-color="#111318"/><stop offset="100%" stop-color="#050608"/>
        </radialGradient>
      </defs>
      <g opacity="0.85">
        <circle cx="${d.W * 0.56}" cy="12" r="88" fill="url(#coinCore)" stroke="url(#darkChrome)" stroke-width="14"/>
        <circle cx="${d.W * 0.84}" cy="${d.H * 0.58}" r="132" fill="url(#coinCore)" stroke="url(#darkChrome)" stroke-width="18"/>
        <circle cx="${d.W * 0.84}" cy="${d.H * 0.58}" r="102" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>
        <circle cx="${d.W * 0.28}" cy="${d.H * 0.94}" r="180" fill="url(#coinCore)" stroke="url(#darkChrome)" stroke-width="22"/>
        <circle cx="${d.W * 0.28}" cy="${d.H * 0.94}" r="144" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2.5"/>
      </g>
    </svg>

    <div class="top-row">
      <div class="rainbow-pill"><div class="rainbow-pill-inner">${esc(d.tag || 'Por tiempo limitado')}</div></div>
      ${renderBrandMark(d, { light: true, size: 54 })}
    </div>

    <div class="hero-block">
      <div class="hero-light">
        ${esc(d.headline)}<br/><strong>${esc(d.accent || d.brandName)}</strong>
      </div>
      ${d.detail ? `<div class="body-copy" data-autofit data-min-font="22">${esc(d.detail)}</div>` : ''}
    </div>

    <div class="pts-dark">
      ${renderAnglePoints(d, { ink: '#ffffff', subInk: 'rgba(241,245,249,0.9)', accent: '#4ade80', divider: 'rgba(255,255,255,0.14)', maxItems: 3, fontSize: d.isStory ? 26 : 23, compact: !d.isStory })}
    </div>

    <div class="lower-split">
      <div class="cta-col">
        <div class="crimson-cta">${esc(d.cta)}</div>
        ${contact ? `<div class="foot-dark">${esc(contact)}</div>` : ''}
      </div>
      <div class="dark-glass-card">
        <div class="glass-left">
          <div class="glass-eyebrow">${esc(d.angleLabel || d.brandName)}</div>
          <div class="glass-label" data-autofit data-min-font="20">${esc(bullets[0]?.title || 'Disponible hoy')}</div>
        </div>
        <div class="mint-num" data-autofit data-min-font="34">${esc(metricVal)}</div>
      </div>
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 31) COBALT B2B DASHBOARD (Referencia 1:1 -> IMG_9236.jpeg)                */
/* ========================================================================= */
function renderCobaltB2bDashboard(d) {
  const hSize = fitFontSize(d.headline, d.isStory ? 86 : 74, 42, 13);
  const aSize = fitFontSize(d.accent, d.isStory ? 84 : 72, 40, 14);
  const heroMetric = d.price || '100% PRO';
  const mSize = fitFontSize(heroMetric, d.isStory ? 84 : 74, 38, 9);
  const bullets = pickBullets(d, 4);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: radial-gradient(circle at 22% 18%, #0e52f0 0%, #073cc7 55%, #042894 100%);
      color: #ffffff;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: ${d.isStory ? '96px 60px 84px' : '54px 56px 48px'};
    }
    .top-bar {
      position: relative; z-index: 6; display: flex; align-items: center; justify-content: space-between; gap: 20px;
    }
    .para-row { display: flex; align-items: center; gap: 18px; font-size: 24px; font-weight: 700; letter-spacing: 0.28em; text-transform: uppercase; color: rgba(255,255,255,0.9); }
    .para-line { width: 110px; height: 2px; background: rgba(255,255,255,0.45); }
    .hero-b2b { position: relative; z-index: 6; margin-top: 8px; }
    .h-white {
      font-family: "Montserrat", sans-serif; font-size: ${hSize}px; font-weight: 900;
      line-height: 0.98; letter-spacing: -0.02em; text-transform: uppercase; color: #ffffff;
    }
    .h-sky {
      font-family: "Montserrat", sans-serif; font-size: ${aSize}px; font-weight: 900; font-style: italic;
      line-height: 1.02; letter-spacing: -0.02em; text-transform: uppercase; color: #a7cbff;
    }
    .mid-grid {
      position: relative; z-index: 6; display: grid;
      grid-template-columns: ${d.isStory ? '1fr' : '1.02fr 1.06fr'}; gap: 24px; align-items: center;
    }
    .left-col { display: flex; flex-direction: column; gap: 18px; }
    .navy-box {
      background: #04286e; border: 2px solid rgba(147, 197, 253, 0.52); border-radius: 24px;
      padding: 26px 28px; display: flex; flex-direction: column; gap: 8px;
      box-shadow: 0 20px 44px rgba(2, 16, 64, 0.35);
    }
    .navy-kicker { font-size: 21px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #dbeafe; }
    .navy-metric { font-family: "Montserrat", sans-serif; font-size: ${mSize}px; font-weight: 900; line-height: 1; color: #ffffff; }
    .guarantee-box {
      background: rgba(5, 42, 128, 0.6); border: 1.8px solid rgba(147, 197, 253, 0.45);
      border-radius: 20px; padding: 20px 24px;
      font-family: "Montserrat", sans-serif; font-size: 26px; font-weight: 800; line-height: 1.24;
      text-transform: uppercase; color: #ffffff;
    }
    .desc-b2b { font-size: ${d.isStory ? 26 : 22}px; line-height: 1.38; color: rgba(239, 246, 255, 0.94); }
    .laptop-mock {
      background: #0f172a; border-radius: 22px; padding: 14px;
      box-shadow: 0 26px 54px rgba(2, 12, 48, 0.55); border: 2px solid #334155;
    }
    .laptop-screen {
      background: #ffffff; border-radius: 14px; padding: 20px 22px; color: #0f172a;
      display: flex; flex-direction: column; gap: 12px;
    }
    .mac-dots { display: flex; gap: 7px; }
    .mac-dots span { width: 11px; height: 11px; border-radius: 50%; }
    .screen-title { font-size: 22px; font-weight: 800; color: #0f172a; }
    .pipe-row {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 8px 0; border-bottom: 1px solid #f1f5f9; font-size: 19px; font-weight: 600; color: #1e293b;
    }
    .pipe-badge {
      padding: 5px 12px; border-radius: 8px; background: #0d4ef2; color: #ffffff;
      font-size: 16px; font-weight: 800; flex-shrink: 0;
    }
    .cta-white-wrap { position: relative; z-index: 6; display: flex; flex-direction: column; align-items: center; gap: 12px; }
    .cta-white {
      padding: 20px 58px; border-radius: 20px; background: #ffffff; color: #073cc7;
      font-family: "Montserrat", sans-serif; font-size: 28px; font-weight: 900;
      letter-spacing: 0.04em; text-transform: uppercase;
      box-shadow: 0 18px 40px rgba(2, 18, 72, 0.35);
    }
    .foot-b2b { font-size: 20px; color: rgba(219, 234, 254, 0.88); font-weight: 600; }
  `;

  const body = `
    <div class="top-bar">
      <div class="para-row"><span>${esc(d.tag || 'PARA')}</span><span class="para-line"></span></div>
      ${renderBrandMark(d, { light: true, size: 52 })}
    </div>

    <div class="hero-b2b">
      <div class="h-white" data-autofit data-min-font="38">${esc(d.headline)}</div>
      ${d.accent ? `<div class="h-sky" data-autofit data-min-font="36">${esc(d.accent)}</div>` : ''}
    </div>

    <div class="mid-grid">
      <div class="left-col">
        <div class="navy-box">
          <div class="navy-kicker">${esc(d.angleLabel || 'DESTACADO HOY')}</div>
          <div class="navy-metric" data-autofit data-min-font="34">${esc(heroMetric)}</div>
        </div>
        <div class="guarantee-box" data-autofit data-min-font="19">${esc(bullets[0]?.title || d.brandName)}</div>
        ${d.detail ? `<div class="desc-b2b" data-autofit data-min-font="18">${esc(d.detail)}</div>` : ''}
      </div>

      <div class="laptop-mock">
        <div class="laptop-screen">
          <div class="mac-dots">
            <span style="background:#ef4444;"></span><span style="background:#f59e0b;"></span><span style="background:#22c55e;"></span>
          </div>
          <div class="screen-title">${esc(d.brandName)} · Panel</div>
          ${bullets.map((b, idx) => `
            <div class="pipe-row" data-autofit data-min-font="15">
              <span>${esc(b.title)}${b.desc ? ` — ${esc(b.desc)}` : ''}</span>
              <span class="pipe-badge">${idx === 0 && d.price ? esc(d.price) : `0${idx + 1}`}</span>
            </div>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="cta-white-wrap">
      <div class="cta-white">${esc(d.cta)} &rarr;</div>
      ${contact ? `<div class="foot-b2b">${esc(contact)}</div>` : ''}
    </div>
  `;

  return wrapHtml(d, '', styles, body);
}

/* ========================================================================= */
/* 32) ACID LIME BANDERA (Referencia 1:1 -> IMG_9237.jpeg)                   */
/* ========================================================================= */
function renderAcidLimeFlag(d) {
  const words = `${d.headline} ${d.accent}`.trim().toUpperCase().split(/\s+/).filter(Boolean);
  const lines = [];
  for (let i = 0; i < words.length; i += 2) {
    lines.push(words.slice(i, i + 2).join(' '));
  }
  const stacked = lines.slice(0, 4).join('\n');
  const hSize = fitFontSize(lines.reduce((a, b) => (a.length > b.length ? a : b), ''), d.isStory ? 132 : 112, 54, 7);
  const contact = formatContact(d);

  const styles = `
    .canvas {
      background: radial-gradient(circle at 28% 24%, #d8ff1a 0%, #c8ff00 58%, #b7f000 100%);
      color: #09090b;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: ${d.isStory ? '96px 64px 86px' : '58px 58px 54px'};
    }
    .flag-bg {
      position: absolute; right: -10px; top: ${d.isStory ? '140px' : '40px'};
      width: ${d.isStory ? '640px' : '610px'}; height: ${d.isStory ? '1400px' : '1250px'};
      z-index: 2; pointer-events: none;
    }
    .content-col {
      position: relative; z-index: 6; max-width: ${d.isStory ? '700px' : '580px'};
      display: flex; flex-direction: column; gap: ${d.isStory ? '28px' : '20px'};
    }
    .tower-title {
      font-family: "Anton", "Impact", "Montserrat", sans-serif;
      font-size: ${hSize}px; font-weight: 900; line-height: 0.90; letter-spacing: -0.015em;
      text-transform: uppercase; color: #050507; white-space: pre-line;
    }
    .sub-acid {
      font-family: "Plus Jakarta Sans", sans-serif;
      font-size: ${d.isStory ? 31 : 26}px; font-weight: 700; line-height: 1.32; color: #09090b;
      background: rgba(200, 255, 0, 0.72); border-radius: 14px; padding: 8px 0;
    }
    .pts-acid {
      background: rgba(200, 255, 0, 0.86); border-left: 6px solid #09090b;
      padding: 16px 22px; border-radius: 0 16px 16px 0;
    }
    .cta-black {
      align-self: flex-start; padding: 22px 42px; background: #09090b; color: #c8ff00;
      font-family: "Montserrat", sans-serif; font-size: 30px; font-weight: 900;
      letter-spacing: 0.04em; text-transform: uppercase;
      box-shadow: 0 14px 30px rgba(0, 0, 0, 0.25);
    }
    .foot-acid { font-size: 21px; font-weight: 800; color: #09090b; letter-spacing: 0.02em; }
  `;

  const body = `
    <!-- Mástil metálico + bandera negra ondeando con reflejos de tela (1:1 a IMG_9237.jpeg) -->
    <svg class="flag-bg" viewBox="0 0 620 1200" fill="none">
      <defs>
        <linearGradient id="poleGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#3f3f46"/><stop offset="35%" stop-color="#e4e4e7"/><stop offset="68%" stop-color="#71717a"/><stop offset="100%" stop-color="#18181b"/>
        </linearGradient>
        <linearGradient id="flagFabric" x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0%" stop-color="#18181b"/><stop offset="26%" stop-color="#050507"/><stop offset="48%" stop-color="#323238"/><stop offset="72%" stop-color="#0a0a0d"/><stop offset="100%" stop-color="#27272a"/>
        </linearGradient>
        <filter id="flagSh"><feDropShadow dx="-12" dy="22" stdDeviation="20" flood-color="#4d6600" flood-opacity="0.38"/></filter>
      </defs>
      <g filter="url(#flagSh)">
        <!-- Bandera negra ondeando -->
        <path d="M126,118 C240,164 420,170 618,220 L618,760 C460,720 315,795 182,705 Z" fill="url(#flagFabric)"/>
        <!-- Pliegues de luz en la tela -->
        <path d="M168,145 C245,330 220,520 265,718" stroke="#ffffff" stroke-opacity="0.14" stroke-width="28" stroke-linecap="round"/>
        <path d="M360,180 C410,360 390,545 450,740" stroke="#ffffff" stroke-opacity="0.11" stroke-width="34" stroke-linecap="round"/>
        <!-- Símbolo central blanco de alto impacto -->
        <text x="395" y="510" text-anchor="middle" font-family="Montserrat, sans-serif" font-size="144" font-weight="900" fill="#f4f4f0" transform="rotate(8 395 470)">${esc(d.price && d.price.length <= 7 ? d.price : '&lt;/&gt;')}</text>
      </g>
      <!-- Mástil metálico inclinado -->
      <g transform="rotate(-6 120 120)">
        <rect x="108" y="88" width="24" height="1140" fill="url(#poleGrad)"/>
        <circle cx="120" cy="72" r="24" fill="url(#poleGrad)"/>
      </g>
    </svg>

    <div class="content-col">
      ${renderBrandMark(d, { light: false, size: 52 })}
      <div class="tower-title">${esc(stacked)}</div>
      ${d.detail ? `<div class="sub-acid" data-autofit data-min-font="20">${esc(d.detail)}</div>` : ''}
      <div class="pts-acid">
        ${renderAnglePoints(d, { ink: '#050507', subInk: '#18181b', accent: '#09090b', divider: 'rgba(9,9,11,0.18)', maxItems: 3, fontSize: d.isStory ? 24 : 21, compact: !d.isStory })}
      </div>
    </div>

    <div class="content-col">
      <div class="cta-black">${esc(d.cta)}</div>
      ${contact ? `<div class="foot-acid">${esc(contact)}</div>` : ''}
    </div>
  `;

  return wrapHtml(d, 'family=Anton', styles, body);
}

module.exports = {
  renderFintechCupoAprobado,
  renderLilaTarjeta3d,
  renderAmberWorkspaceUi,
  renderArcoirisCardAzul,
  renderAmarilloMoneda3d,
  renderObsidianPhoneRegalo,
  renderEditorialIlustracionFuego,
  renderObsidianRainbowMetal,
  renderCobaltB2bDashboard,
  renderAcidLimeFlag
};
