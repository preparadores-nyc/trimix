'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Renderizadores HTML/CSS de alta fidelidad (1080x1920 Story/Reel y 1080x1350 Feed)
 * para los arquetipos estructurales modernos del catálogo de plantillas Trimix + custom_reference.
 * (El arquetipo `social_proof_3d` usa el motor clásico v2.5 en trimixRenderer.js).
 */

function resolveRefImageDataUri(refPath) {
  if (!refPath || !fs.existsSync(refPath)) return '';
  try {
    const ext = path.extname(refPath).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
    return `data:${mime};base64,${fs.readFileSync(refPath).toString('base64')}`;
  } catch {
    return '';
  }
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decorLayer(tpl, W, H) {
  const c = tpl.colors;
  switch (tpl.decor) {
    case 'grid':
      return `<div class="decor-layer" style="background-image:linear-gradient(${c.border} 1px,transparent 1px),linear-gradient(90deg,${c.border} 1px,transparent 1px);background-size:64px 64px;opacity:${tpl.dark ? 0.35 : 0.45};"></div>`;
    case 'dots':
      return `<div class="decor-layer" style="background-image:radial-gradient(${c.accent}55 2px,transparent 2px);background-size:34px 34px;opacity:0.4;"></div>`;
    case 'mesh':
      return `<div class="decor-layer" style="background:radial-gradient(circle at 86% 14%,${c.accent}55 0%,transparent 42%),radial-gradient(circle at 12% 84%,${c.accent2}45 0%,transparent 45%),radial-gradient(circle at 50% 50%,${c.accent}18 0%,transparent 60%);"></div>`;
    case 'diagonal':
      return `<svg class="decor-layer" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <polygon points="0,0 ${W},0 ${W},${Math.round(H * 0.24)} 0,${Math.round(H * 0.36)}" fill="${c.accent}" fill-opacity="0.14"/>
        <polygon points="${Math.round(W * 0.68)},0 ${W},0 ${W},${Math.round(H * 0.14)}" fill="${c.accent2}" fill-opacity="0.22"/>
        <polygon points="0,${Math.round(H * 0.78)} ${W},${Math.round(H * 0.66)} ${W},${H} 0,${H}" fill="${c.accent}" fill-opacity="0.16"/>
        <line x1="0" y1="${Math.round(H * 0.36)}" x2="${W}" y2="${Math.round(H * 0.24)}" stroke="${c.accent}" stroke-width="4" stroke-opacity="0.5"/>
      </svg>`;
    case 'rings':
      return `<svg class="decor-layer" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        <circle cx="${W - 80}" cy="160" r="320" fill="${c.accent}" fill-opacity="0.18"/>
        <circle cx="${W - 80}" cy="160" r="240" fill="none" stroke="${c.accent}" stroke-width="2" stroke-opacity="0.4"/>
        <circle cx="90" cy="${H - 140}" r="360" fill="${c.accent2}" fill-opacity="0.16"/>
        <circle cx="90" cy="${H - 140}" r="260" fill="none" stroke="${c.accent2}" stroke-width="2" stroke-opacity="0.35"/>
      </svg>`;
    case 'stripes':
      return `<div class="decor-layer" style="background:repeating-linear-gradient(-45deg,transparent,transparent 28px,${c.accent}12 28px,${c.accent}12 56px);"></div>`;
    case 'arch':
      return `<div class="decor-layer" style="background:radial-gradient(circle at 50% 18%,${c.accent}18 0%,transparent 52%);"></div>`;
    default:
      return `<div class="decor-layer" style="background:radial-gradient(circle at 92% 8%,${c.accent}16 0%,transparent 38%),radial-gradient(circle at 8% 92%,${c.accent2}12 0%,transparent 38%);"></div>`;
  }
}

function phaseRibbon(scenePhase, accent, inkOnAccent = '#ffffff') {
  if (!scenePhase) return '';
  const labels = {
    1: '01 · DESCUBRE EL CAMBIO',
    2: '02 · POR QUÉ ELEGIRNOS',
    3: '03 · ACTÍVALO HOY MISMO'
  };
  return `<div style="display:inline-flex;align-items:center;gap:10px;padding:10px 22px;border-radius:999px;background:${accent};color:${inkOnAccent};font-size:18px;font-weight:900;letter-spacing:1.2px;margin-bottom:18px;">⚡ ${labels[scenePhase] || ''}</div>`;
}

function brandHeaderHtml(brand, logoDataUri, tpl, compact = false) {
  const c = tpl.colors;
  const size = compact ? 54 : 64;
  return `<div class="brand-head">
    ${logoDataUri ? `<div class="logo-box" style="width:${size}px;height:${size}px;border-color:${c.border};"><img src="${logoDataUri}" alt="${esc(brand.name)}"/></div>` : `<div class="logo-monogram" style="width:${size}px;height:${size}px;background:${c.accent};color:${tpl.dark ? '#09090b' : '#ffffff'};">${esc((brand.name || 'T').slice(0, 1).toUpperCase())}</div>`}
    <div class="brand-meta">
      <div class="brand-name">${esc(brand.name || 'Trimix')}</div>
      <div class="brand-sub">${esc(brand.uniqueBadge || tpl.badge)}</div>
    </div>
  </div>`;
}

function buildBarcodeSvg(color) {
  const bars = [4, 2, 6, 2, 3, 5, 2, 4, 7, 2, 3, 2, 5, 3, 2, 6, 2, 4, 3, 5, 2, 4, 2, 6, 3, 2, 4];
  let x = 0;
  const rects = bars.map((w, i) => {
    const r = i % 2 === 0 ? `<rect x="${x}" y="0" width="${w * 3}" height="68" fill="${color}"/>` : '';
    x += w * 3 + 3;
    return r;
  }).join('');
  return `<svg width="260" height="68" viewBox="0 0 ${x} 68" xmlns="http://www.w3.org/2000/svg">${rects}</svg>`;
}

/**
 * Construye el HTML completo para cualquier arquetipo estructural moderno.
 */
function buildArchetypeHtml({ brand, topic, tpl, format = 'feed', logoDataUri = '', scenePhase = 0 }) {
  const isStory = format === 'story' || format === 'reel';
  const W = 1080;
  const H = isStory ? 1920 : 1350;
  const c = tpl.colors;
  const f = tpl.fonts || {};
  const cards = (Array.isArray(topic.cards) && topic.cards.length ? topic.cards : [
    { icon: '⚡', title: 'Respuesta rápida', desc: 'Atención clara y sin esperas', tag: 'RÁPIDO', time: '< 2 min' },
    { icon: '💎', title: 'Calidad garantizada', desc: 'Diseño y servicio profesional', tag: 'TOP', time: '24/7' },
    { icon: '📲', title: 'Directo a tu móvil', desc: 'Proceso 100% digital y simple', tag: 'ONLINE', time: 'HOY' }
  ]).slice(0, 3);

  const domain = String(topic.ctaUrl || brand.website || 'trimix-production.up.railway.app').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const wa = brand.whatsapp ? `💬 ${brand.whatsapp}` : '';
  const ctaLabel = topic.ctaLabel || 'DESCUBRIR AHORA';
  const headline = topic.headline || brand.name || 'Impulsa tu marca';
  const accentText = topic.accent || 'todos los días';
  const subDesc = topic.detailDescription || brand.deepProfile?.tagline || topic.cards?.[0]?.desc || brand.pillWin || 'Calidad, velocidad y resultados reales para tus clientes.';
  const tagText = topic.tag || tpl.badge || 'DESTACADO';
  const darkOnAccent = ['#a3e635', '#facc15', '#fef08a', '#38bdf8', '#ffffff', '#f59e0b', '#eab308'].includes(String(c.accent).toLowerCase());
  const ctaTextColor = darkOnAccent ? '#09090b' : '#ffffff';
  const padTop = isStory ? 148 : 66;
  const padBot = isStory ? 168 : 62;
  const padX = isStory ? 70 : 64;
  const titleTransform = f.upper ? 'uppercase' : 'none';
  const titleStyle = f.italic ? 'italic' : 'normal';

  const baseCss = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${c.bg}; color: ${c.ink}; font-family: ${f.body || 'system-ui, sans-serif'}; }
    .canvas {
      position: relative; width: ${W}px; height: ${H}px;
      background: linear-gradient(155deg, ${c.bg} 0%, ${c.bg2} 100%);
      padding: ${padTop}px ${padX}px ${padBot}px ${padX}px;
      display: flex; flex-direction: column; justify-content: space-between;
      overflow: hidden;
    }
    .decor-layer { position: absolute; inset: 0; z-index: 0; pointer-events: none; }
    .z2 { position: relative; z-index: 2; }
    .brand-head { display: flex; align-items: center; gap: 18px; }
    .logo-box { border-radius: 18px; overflow: hidden; border: 2px solid ${c.border}; background: #ffffff; flex-shrink: 0; display: flex; align-items: center; justify-content: center; box-shadow: 0 10px 26px rgba(0,0,0,0.16); }
    .logo-box img { width: 100%; height: 100%; object-fit: cover; }
    .logo-monogram { border-radius: 18px; display: flex; align-items: center; justify-content: center; font-size: 32px; font-weight: 900; flex-shrink: 0; }
    .brand-name { font-size: 28px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; color: ${c.ink}; line-height: 1.1; }
    .brand-sub { font-size: 16px; font-weight: 700; color: ${c.muted}; margin-top: 3px; letter-spacing: 0.6px; }
    .disp { font-family: ${f.display || 'system-ui, sans-serif'}; font-weight: ${f.weight || 900}; text-transform: ${titleTransform}; font-style: ${titleStyle}; }
    .foot-meta { display: flex; align-items: center; justify-content: space-between; gap: 18px; font-size: 22px; font-weight: 800; color: ${c.muted}; margin-top: 18px; }
    .foot-domain { color: ${c.accent}; font-weight: 900; }
    .phase-hi { outline: 3px solid ${c.accent}; transform: scale(1.02); }
  `;

  let extraCss = '';
  let innerHtml = '';

  switch (tpl.archetype) {
    // -----------------------------------------------------------------------
    // 1. BENTO SAAS (Linear / Apple / Modern Tech)
    // -----------------------------------------------------------------------
    case 'bento_saas': {
      extraCss = `
        .top-bar { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
        .pill-badge { padding: 10px 20px; border-radius: 999px; background: ${c.accent}22; border: 1.5px solid ${c.accent}; color: ${c.accent}; font-size: 17px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; }
        .hero h1 { font-size: ${isStory ? 84 : 68}px; line-height: 0.98; letter-spacing: -2.4px; color: ${c.ink}; }
        .hero h1 span { display: block; background: linear-gradient(105deg, ${c.accent}, ${c.accent2}); -webkit-background-clip: text; -webkit-text-fill-color: transparent; margin-top: 8px; }
        .hero-lead { margin-top: 22px; font-size: ${isStory ? 28 : 24}px; line-height: 1.38; color: ${c.muted}; font-weight: 500; max-width: 92%; }
        .bento-grid { display: grid; grid-template-columns: 1.25fr 0.75fr; gap: 20px; margin: ${isStory ? 26 : 18}px 0; }
        .bento-card { background: ${c.surface}; border: 1.5px solid ${c.border}; border-radius: 26px; padding: ${isStory ? 30 : 22}px; display: flex; flex-direction: column; justify-content: space-between; box-shadow: 0 20px 50px rgba(0,0,0,${tpl.dark ? 0.35 : 0.08}); }
        .bento-card.wide { grid-column: 1 / -1; flex-direction: row; align-items: center; gap: 22px; background: ${c.surface2}; }
        .bento-card.accent { background: linear-gradient(145deg, ${c.accent}26, ${c.accent2}20); border-color: ${c.accent}88; }
        .b-ico { width: 58px; height: 58px; border-radius: 16px; background: ${c.accent}24; display: flex; align-items: center; justify-content: center; font-size: 30px; flex-shrink: 0; }
        .b-tag { font-size: 14px; font-weight: 900; letter-spacing: 1.1px; color: ${c.accent}; text-transform: uppercase; }
        .b-title { font-size: ${isStory ? 28 : 24}px; font-weight: 800; color: ${c.ink}; margin-top: 10px; line-height: 1.15; }
        .b-desc { font-size: ${isStory ? 21 : 18}px; color: ${c.muted}; margin-top: 8px; line-height: 1.35; }
        .b-metric { font-size: ${isStory ? 46 : 38}px; font-weight: 900; color: ${c.accent}; letter-spacing: -1px; margin-top: 14px; }
        .cta-bar { background: linear-gradient(105deg, ${c.accent}, ${c.accent2}); color: ${ctaTextColor}; border-radius: 22px; padding: ${isStory ? 28 : 22}px 32px; display: flex; justify-content: space-between; align-items: center; font-size: 26px; font-weight: 900; letter-spacing: 0.6px; text-transform: uppercase; box-shadow: 0 18px 40px ${c.accent}44; }
      `;
      innerHtml = `
        <div class="z2 top-bar">
          ${brandHeaderHtml(brand, logoDataUri, tpl)}
          <div class="pill-badge">${esc(tagText)}</div>
        </div>
        <div class="z2 hero">
          ${phaseRibbon(scenePhase, c.accent, ctaTextColor)}
          <h1 class="disp">${esc(headline)}<span>${esc(accentText)}</span></h1>
          <p class="hero-lead">${esc(subDesc)}</p>
        </div>
        <div class="z2 bento-grid">
          <div class="bento-card ${scenePhase === 1 ? 'phase-hi' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div class="b-ico">${cards[0].icon || '⚡'}</div>
              <span class="b-tag">${esc(cards[0].tag || 'DESTACADO')}</span>
            </div>
            <div>
              <div class="b-title">${esc(cards[0].title)}</div>
              <div class="b-desc">${esc(cards[0].desc)}</div>
            </div>
          </div>
          <div class="bento-card accent ${scenePhase === 2 ? 'phase-hi' : ''}">
            <span class="b-tag">${esc(cards[1].tag || 'VELOCIDAD')}</span>
            <div class="b-metric">${esc(cards[1].time || '24/7')}</div>
            <div class="b-title" style="font-size:${isStory ? 23 : 20}px;">${esc(cards[1].title)}</div>
          </div>
          <div class="bento-card wide ${scenePhase === 3 ? 'phase-hi' : ''}">
            <div class="b-ico">${cards[2].icon || '🚀'}</div>
            <div style="flex:1;">
              <div class="b-tag">${esc(cards[2].tag || 'GARANTÍA')} · ${esc(cards[2].time || 'ACTIVO')}</div>
              <div class="b-title" style="margin-top:4px;">${esc(cards[2].title)}</div>
              <div class="b-desc" style="margin-top:4px;">${esc(cards[2].desc)}</div>
            </div>
          </div>
        </div>
        <div class="z2">
          <div class="cta-bar"><span>${esc(ctaLabel)}</span><span>→</span></div>
          <div class="foot-meta"><span class="foot-domain">🌐 ${esc(domain)}</span><span>${esc(wa || brand.shortBadge || 'TRIMIX')}</span></div>
        </div>
      `;
      break;
    }

    // -----------------------------------------------------------------------
    // 2. KINETIC SPORT (High-velocity diagonal athletic layout)
    // -----------------------------------------------------------------------
    case 'kinetic_sport': {
      extraCss = `
        .top-bar { display: flex; justify-content: space-between; align-items: center; }
        .skew-badge { background: ${c.accent}; color: ${ctaTextColor}; font-size: 19px; font-weight: 900; padding: 10px 24px; transform: skewX(-12deg); letter-spacing: 1.5px; text-transform: uppercase; }
        .hero h1 { font-size: ${isStory ? 96 : 78}px; line-height: 0.92; letter-spacing: -2px; color: ${c.ink}; }
        .hero h1 span { display: block; color: ${c.accent}; margin-top: 6px; }
        .speed-bars { display: flex; gap: 10px; margin-top: 22px; }
        .speed-bars div { height: 10px; border-radius: 3px; transform: skewX(-18deg); background: ${c.accent}; }
        .sport-list { display: flex; flex-direction: column; gap: 18px; }
        .sport-row { background: ${c.surface}; border-left: 8px solid ${c.accent}; border-radius: 14px; padding: ${isStory ? 26 : 20}px 28px; display: flex; align-items: center; gap: 22px; border-top: 1px solid ${c.border}; border-right: 1px solid ${c.border}; border-bottom: 1px solid ${c.border}; }
        .s-num { font-size: 40px; font-weight: 900; font-style: italic; color: ${c.accent}; min-width: 64px; }
        .s-title { font-size: ${isStory ? 28 : 24}px; font-weight: 900; text-transform: uppercase; color: ${c.ink}; letter-spacing: 0.5px; }
        .s-desc { font-size: ${isStory ? 21 : 18}px; color: ${c.muted}; margin-top: 4px; }
        .s-pill { margin-left: auto; padding: 8px 16px; border-radius: 6px; background: ${c.accent}22; color: ${c.accent}; font-size: 17px; font-weight: 900; white-space: nowrap; }
        .sport-cta { background: ${c.accent}; color: ${ctaTextColor}; padding: ${isStory ? 28 : 22}px 34px; border-radius: 12px; transform: skewX(-4deg); display: flex; justify-content: space-between; align-items: center; font-size: 28px; font-weight: 900; text-transform: uppercase; font-style: italic; box-shadow: 0 20px 44px ${c.accent}40; }
      `;
      innerHtml = `
        <div class="z2 top-bar">
          ${brandHeaderHtml(brand, logoDataUri, tpl)}
          <div class="skew-badge">${esc(tagText)}</div>
        </div>
        <div class="z2 hero">
          ${phaseRibbon(scenePhase, c.accent, ctaTextColor)}
          <h1 class="disp">${esc(headline)}<span>${esc(accentText)}</span></h1>
          <div class="speed-bars"><div style="width:160px;"></div><div style="width:70px;opacity:0.7;"></div><div style="width:32px;opacity:0.45;"></div></div>
        </div>
        <div class="z2 sport-list">
          ${cards.map((card, i) => `
            <div class="sport-row ${scenePhase === i + 1 ? 'phase-hi' : ''}">
              <div class="s-num">0${i + 1}</div>
              <div style="flex:1;">
                <div class="s-title">${esc(card.title)}</div>
                <div class="s-desc">${esc(card.desc)}</div>
              </div>
              <div class="s-pill">${esc(card.time || card.tag || 'PRO')}</div>
            </div>
          `).join('')}
        </div>
        <div class="z2">
          <div class="sport-cta"><span>${esc(ctaLabel)}</span><span>⚡ GO</span></div>
          <div class="foot-meta"><span class="foot-domain">${esc(domain)}</span><span>${esc(wa || 'FULL POWER')}</span></div>
        </div>
      `;
      break;
    }

    // -----------------------------------------------------------------------
    // 3. LUXURY ARCH (Beauty, Real Estate, Gourmet, Minimal Gallery)
    // -----------------------------------------------------------------------
    case 'luxury_arch': {
      extraCss = `
        .arch-frame {
          position: relative; z-index: 2; flex: 1;
          background: ${c.surface};
          border: 2px solid ${c.accent};
          border-radius: 470px 470px 28px 28px;
          padding: ${isStory ? '110px 68px 56px' : '72px 60px 44px'};
          display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center;
          box-shadow: 0 30px 70px rgba(0,0,0,${tpl.dark ? 0.45 : 0.08});
        }
        .arch-logo { width: 88px; height: 88px; border-radius: 50%; overflow: hidden; border: 2px solid ${c.accent}; background: #fff; display: flex; align-items: center; justify-content: center; }
        .arch-logo img { width: 100%; height: 100%; object-fit: cover; }
        .arch-kicker { margin-top: 18px; font-size: 18px; font-weight: 800; letter-spacing: 3.5px; text-transform: uppercase; color: ${c.accent}; }
        .arch-h1 { margin-top: 18px; font-size: ${isStory ? 76 : 62}px; line-height: 1.04; color: ${c.ink}; }
        .arch-h1 span { display: block; color: ${c.accent}; font-style: italic; margin-top: 6px; }
        .hairline { width: 140px; height: 2px; background: ${c.accent}; margin: ${isStory ? 26 : 18}px auto; opacity: 0.7; }
        .arch-desc { font-size: ${isStory ? 25 : 22}px; line-height: 1.4; color: ${c.muted}; max-width: 86%; }
        .arch-cards { width: 100%; display: flex; flex-direction: column; gap: 14px; margin: ${isStory ? 26 : 18}px 0; text-align: left; }
        .arch-item { background: ${c.surface2}; border: 1px solid ${c.border}; border-radius: 18px; padding: ${isStory ? 22 : 16}px 24px; display: flex; align-items: center; gap: 18px; }
        .arch-ico { font-size: 28px; }
        .arch-it-t { font-size: 23px; font-weight: 800; color: ${c.ink}; }
        .arch-it-d { font-size: 18px; color: ${c.muted}; margin-top: 2px; }
        .arch-cta { width: 100%; background: ${c.accent}; color: ${ctaTextColor}; border-radius: 999px; padding: ${isStory ? 25 : 20}px 32px; font-size: 23px; font-weight: 800; letter-spacing: 2px; text-transform: uppercase; }
        .arch-foot { margin-top: 16px; font-size: 20px; font-weight: 700; color: ${c.muted}; letter-spacing: 0.8px; }
      `;
      innerHtml = `
        <div class="arch-frame">
          <div style="display:flex;flex-direction:column;align-items:center;">
            ${logoDataUri ? `<div class="arch-logo"><img src="${logoDataUri}" alt="${esc(brand.name)}"/></div>` : `<div class="arch-logo" style="background:${c.accent};color:${ctaTextColor};font-size:34px;font-weight:900;">${esc((brand.name || 'T').slice(0, 1))}</div>`}
            <div class="arch-kicker">${esc(brand.name)} · ${esc(tagText)}</div>
            ${phaseRibbon(scenePhase, c.accent, ctaTextColor)}
            <h1 class="disp arch-h1">${esc(headline)}<span>${esc(accentText)}</span></h1>
            <div class="hairline"></div>
            <p class="arch-desc">${esc(subDesc)}</p>
          </div>
          <div class="arch-cards">
            ${cards.map((card, i) => `
              <div class="arch-item ${scenePhase === i + 1 ? 'phase-hi' : ''}">
                <div class="arch-ico">${card.icon || '✦'}</div>
                <div style="flex:1;">
                  <div class="arch-it-t">${esc(card.title)}</div>
                  <div class="arch-it-d">${esc(card.desc)}</div>
                </div>
                <div style="font-size:16px;font-weight:800;color:${c.accent};">${esc(card.time || card.tag || 'TOP')}</div>
              </div>
            `).join('')}
          </div>
          <div style="width:100%;">
            <div class="arch-cta">${esc(ctaLabel)}</div>
            <div class="arch-foot">${esc(domain)} ${wa ? `· ${esc(wa)}` : ''}</div>
          </div>
        </div>
      `;
      break;
    }

    // -----------------------------------------------------------------------
    // 4. BRUTALIST POP (High-CTR Energetic / Food / Streetwear / Festival)
    // -----------------------------------------------------------------------
    case 'brutalist_pop': {
      extraCss = `
        .brut-box { background: ${c.surface}; border: 5px solid ${c.border}; border-radius: 20px; box-shadow: 12px 12px 0 ${c.border}; padding: ${isStory ? 34 : 26}px; }
        .brut-sticker { display: inline-block; background: ${c.accent}; color: ${ctaTextColor}; border: 4px solid ${c.border}; box-shadow: 6px 6px 0 ${c.border}; padding: 10px 22px; font-size: 20px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; transform: rotate(-2deg); }
        .brut-h1 { font-size: ${isStory ? 88 : 70}px; line-height: 0.94; letter-spacing: -1px; color: ${c.ink}; }
        .brut-h1 span { display: inline-block; background: ${c.accent}; color: ${ctaTextColor}; padding: 6px 18px; margin-top: 12px; border: 4px solid ${c.border}; }
        .brut-cards { display: flex; flex-direction: column; gap: 18px; }
        .brut-row { background: ${c.surface2}; border: 4px solid ${c.border}; border-radius: 16px; box-shadow: 8px 8px 0 ${c.border}; padding: ${isStory ? 22 : 18}px 24px; display: flex; align-items: center; gap: 18px; }
        .brut-ico { width: 58px; height: 58px; border-radius: 12px; background: ${c.surface}; border: 3px solid ${c.border}; display: flex; align-items: center; justify-content: center; font-size: 30px; flex-shrink: 0; }
        .brut-t { font-size: 25px; font-weight: 900; color: ${c.ink}; text-transform: uppercase; }
        .brut-d { font-size: 19px; font-weight: 600; color: ${c.muted}; margin-top: 2px; }
        .brut-cta { background: ${c.ink}; color: #ffffff; border: 4px solid ${c.border}; border-radius: 16px; box-shadow: 10px 10px 0 ${c.accent}; padding: ${isStory ? 28 : 22}px 32px; display: flex; justify-content: space-between; align-items: center; font-size: 28px; font-weight: 900; text-transform: uppercase; }
      `;
      innerHtml = `
        <div class="z2" style="display:flex;justify-content:space-between;align-items:center;gap:14px;">
          <div style="background:${c.surface};border:4px solid ${c.border};border-radius:16px;padding:12px 18px;box-shadow:6px 6px 0 ${c.border};">${brandHeaderHtml(brand, logoDataUri, tpl, true)}</div>
          <div class="brut-sticker">${esc(tagText)}</div>
        </div>
        <div class="z2 brut-box">
          ${phaseRibbon(scenePhase, c.ink, '#ffffff')}
          <h1 class="disp brut-h1">${esc(headline)}<br/><span>${esc(accentText)}</span></h1>
        </div>
        <div class="z2 brut-cards">
          ${cards.map((card, i) => `
            <div class="brut-row ${scenePhase === i + 1 ? 'phase-hi' : ''}">
              <div class="brut-ico">${card.icon || '🔥'}</div>
              <div style="flex:1;">
                <div class="brut-t">${esc(card.title)}</div>
                <div class="brut-d">${esc(card.desc)}</div>
              </div>
              <div style="background:${c.accent};color:${ctaTextColor};border:3px solid ${c.border};padding:6px 14px;border-radius:10px;font-weight:900;font-size:16px;">${esc(card.tag || 'OK')}</div>
            </div>
          `).join('')}
        </div>
        <div class="z2">
          <div class="brut-cta"><span>${esc(ctaLabel)}</span><span>→</span></div>
          <div class="foot-meta" style="color:${c.ink};"><span style="background:${c.surface};padding:4px 12px;border:3px solid ${c.border};border-radius:8px;">🌐 ${esc(domain)}</span><span>${esc(wa)}</span></div>
        </div>
      `;
      break;
    }

    // -----------------------------------------------------------------------
    // 5. GLASS NEON (Dark cyber / AI / Nightclub / Velvet)
    // -----------------------------------------------------------------------
    case 'glass_neon': {
      extraCss = `
        .neon-pill { padding: 10px 22px; border-radius: 999px; background: linear-gradient(100deg,${c.accent},${c.accent2}); color: #ffffff; font-size: 17px; font-weight: 900; letter-spacing: 1.2px; text-transform: uppercase; box-shadow: 0 0 28px ${c.accent}77; }
        .neon-h1 { font-size: ${isStory ? 86 : 70}px; line-height: 0.98; letter-spacing: -2px; color: ${c.ink}; }
        .neon-h1 span { display: block; background: linear-gradient(100deg, ${c.accent}, ${c.accent2}); -webkit-background-clip: text; -webkit-text-fill-color: transparent; margin-top: 8px; }
        .glass-panel { background: ${c.surface}; border: 1.5px solid ${c.border}; border-radius: 30px; padding: ${isStory ? 32 : 24}px; backdrop-filter: blur(18px); box-shadow: 0 26px 70px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.16); display: flex; flex-direction: column; gap: 18px; }
        .glass-row { background: ${c.surface2}; border: 1px solid ${c.border}; border-radius: 20px; padding: ${isStory ? 22 : 16}px 22px; display: flex; align-items: center; gap: 18px; }
        .g-ico { width: 56px; height: 56px; border-radius: 16px; background: linear-gradient(135deg,${c.accent}44,${c.accent2}44); border: 1px solid ${c.border}; display: flex; align-items: center; justify-content: center; font-size: 28px; flex-shrink: 0; }
        .g-t { font-size: 24px; font-weight: 800; color: ${c.ink}; }
        .g-d { font-size: 19px; color: ${c.muted}; margin-top: 3px; }
        .neon-cta { background: linear-gradient(100deg, ${c.accent}, ${c.accent2}); color: #ffffff; border-radius: 999px; padding: ${isStory ? 28 : 22}px 36px; text-align: center; font-size: 26px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; box-shadow: 0 0 46px ${c.accent}66; }
      `;
      innerHtml = `
        <div class="z2" style="display:flex;justify-content:space-between;align-items:center;gap:14px;">
          ${brandHeaderHtml(brand, logoDataUri, tpl)}
          <div class="neon-pill">${esc(tagText)}</div>
        </div>
        <div class="z2">
          ${phaseRibbon(scenePhase, c.accent, '#ffffff')}
          <h1 class="disp neon-h1">${esc(headline)}<span>${esc(accentText)}</span></h1>
          <p style="margin-top:20px;font-size:${isStory ? 26 : 22}px;color:${c.muted};line-height:1.4;">${esc(subDesc)}</p>
        </div>
        <div class="z2 glass-panel">
          ${cards.map((card, i) => `
            <div class="glass-row ${scenePhase === i + 1 ? 'phase-hi' : ''}">
              <div class="g-ico">${card.icon || '✨'}</div>
              <div style="flex:1;">
                <div class="g-t">${esc(card.title)}</div>
                <div class="g-d">${esc(card.desc)}</div>
              </div>
              <div style="color:${c.accent2};font-weight:900;font-size:17px;">${esc(card.time || card.tag || 'LIVE')}</div>
            </div>
          `).join('')}
        </div>
        <div class="z2">
          <div class="neon-cta">${esc(ctaLabel)} →</div>
          <div class="foot-meta"><span class="foot-domain">✦ ${esc(domain)}</span><span>${esc(wa || brand.shortBadge || '')}</span></div>
        </div>
      `;
      break;
    }

    // -----------------------------------------------------------------------
    // 6. EDITORIAL SWISS (Corporate Navy, Blueprint, Bauhaus, Coffee)
    // -----------------------------------------------------------------------
    case 'editorial_swiss': {
      extraCss = `
        .sw-top { display: flex; justify-content: space-between; align-items: center; padding-bottom: 22px; border-bottom: 2px solid ${c.border}; }
        .sw-issue { font-size: 18px; font-weight: 800; letter-spacing: 2px; text-transform: uppercase; color: ${c.accent}; }
        .sw-h1 { font-size: ${isStory ? 84 : 68}px; line-height: 0.98; letter-spacing: -2px; color: ${c.ink}; margin-top: 12px; }
        .sw-h1 span { display: block; color: ${c.accent}; margin-top: 6px; }
        .sw-grid { display: grid; grid-template-columns: 220px 1fr; border-top: 2px solid ${c.border}; border-bottom: 2px solid ${c.border}; }
        .sw-left { border-right: 2px solid ${c.border}; padding: ${isStory ? 34 : 24}px 24px ${isStory ? 34 : 24}px 0; display: flex; flex-direction: column; justify-content: space-between; }
        .sw-bignum { font-size: 92px; font-weight: 900; color: ${c.accent}; line-height: 0.9; }
        .sw-right { padding: ${isStory ? 34 : 24}px 0 ${isStory ? 34 : 24}px 30px; display: flex; flex-direction: column; gap: ${isStory ? 26 : 18}px; }
        .sw-row { padding-bottom: ${isStory ? 22 : 16}px; border-bottom: 1px solid ${c.border}; }
        .sw-row:last-child { border-bottom: none; padding-bottom: 0; }
        .sw-rt { font-size: 25px; font-weight: 800; color: ${c.ink}; display: flex; justify-content: space-between; align-items: center; }
        .sw-rd { font-size: 19px; color: ${c.muted}; margin-top: 6px; line-height: 1.35; }
        .sw-cta { background: ${c.accent}; color: ${ctaTextColor}; padding: ${isStory ? 26 : 20}px 32px; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; font-size: 24px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; }
      `;
      innerHtml = `
        <div class="z2 sw-top">
          ${brandHeaderHtml(brand, logoDataUri, tpl, true)}
          <div class="sw-issue">${esc(tagText)}</div>
        </div>
        <div class="z2">
          ${phaseRibbon(scenePhase, c.accent, ctaTextColor)}
          <h1 class="disp sw-h1">${esc(headline)}<span>${esc(accentText)}</span></h1>
        </div>
        <div class="z2 sw-grid">
          <div class="sw-left">
            <div class="sw-bignum">0${scenePhase || 1}</div>
            <div style="font-size:18px;font-weight:700;color:${c.muted};line-height:1.4;">${esc(subDesc)}</div>
          </div>
          <div class="sw-right">
            ${cards.map((card, i) => `
              <div class="sw-row ${scenePhase === i + 1 ? 'phase-hi' : ''}">
                <div class="sw-rt"><span>${card.icon || '▪'} ${esc(card.title)}</span><span style="font-size:16px;color:${c.accent};">${esc(card.time || card.tag || '0' + (i + 1))}</span></div>
                <div class="sw-rd">${esc(card.desc)}</div>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="z2">
          <div class="sw-cta"><span>${esc(ctaLabel)}</span><span>↗</span></div>
          <div class="foot-meta"><span class="foot-domain">${esc(domain)}</span><span>${esc(wa || brand.name)}</span></div>
        </div>
      `;
      break;
    }

    // -----------------------------------------------------------------------
    // 7. TICKET VIP (Promo Pass / Webinar / Combo / Cyber Sale)
    // -----------------------------------------------------------------------
    case 'ticket_vip': {
      extraCss = `
        .ticket {
          position: relative; z-index: 2; flex: 1;
          background: ${c.surface}; border: 3px solid ${c.accent}; border-radius: 34px;
          display: flex; flex-direction: column; justify-content: space-between;
          box-shadow: 0 28px 64px rgba(0,0,0,${tpl.dark ? 0.45 : 0.14});
          overflow: visible;
        }
        .ticket-top { padding: ${isStory ? '52px 54px 40px' : '38px 46px 30px'}; flex: 1; display: flex; flex-direction: column; justify-content: space-between; }
        .ticket-perf { position: relative; border-top: 4px dashed ${c.border}; margin: 0 26px; }
        .notch { position: absolute; top: -26px; width: 52px; height: 52px; border-radius: 50%; background: ${c.bg}; border: 3px solid ${c.accent}; }
        .notch.l { left: -54px; }
        .notch.r { right: -54px; }
        .ticket-bot { padding: ${isStory ? '40px 54px 48px' : '28px 46px 34px'}; display: flex; flex-direction: column; gap: 22px; }
        .t-h1 { font-size: ${isStory ? 82 : 66}px; line-height: 0.96; color: ${c.ink}; }
        .t-h1 span { display: block; color: ${c.accent}; margin-top: 6px; }
        .t-list { display: grid; grid-template-columns: 1fr; gap: 14px; margin-top: 20px; }
        .t-item { background: ${c.surface2}; border: 1.5px solid ${c.border}; border-radius: 16px; padding: 18px 22px; display: flex; align-items: center; gap: 16px; }
        .t-cta { background: ${c.accent}; color: ${ctaTextColor}; border-radius: 18px; padding: ${isStory ? 26 : 20}px 28px; text-align: center; font-size: 26px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; }
      `;
      innerHtml = `
        <div class="ticket">
          <div class="ticket-top">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;">
              ${brandHeaderHtml(brand, logoDataUri, tpl, true)}
              <div style="background:${c.accent};color:${ctaTextColor};padding:10px 20px;border-radius:12px;font-size:17px;font-weight:900;letter-spacing:1px;">🎟️ ${esc(tagText)}</div>
            </div>
            <div style="margin-top:20px;">
              ${phaseRibbon(scenePhase, c.accent, ctaTextColor)}
              <h1 class="disp t-h1">${esc(headline)}<span>${esc(accentText)}</span></h1>
            </div>
            <div class="t-list">
              ${cards.map((card, i) => `
                <div class="t-item ${scenePhase === i + 1 ? 'phase-hi' : ''}">
                  <span style="font-size:28px;">${card.icon || '✦'}</span>
                  <div style="flex:1;">
                    <div style="font-size:22px;font-weight:900;color:${c.ink};">${esc(card.title)}</div>
                    <div style="font-size:18px;color:${c.muted};">${esc(card.desc)}</div>
                  </div>
                  <span style="font-size:15px;font-weight:900;color:${c.accent};">${esc(card.time || card.tag || 'INCLUIDO')}</span>
                </div>
              `).join('')}
            </div>
          </div>
          <div class="ticket-perf"><div class="notch l"></div><div class="notch r"></div></div>
          <div class="ticket-bot">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:20px;">
              <div>
                <div style="font-size:15px;font-weight:800;color:${c.muted};letter-spacing:1.4px;text-transform:uppercase;">ACCESO DIRECTO</div>
                <div style="font-size:26px;font-weight:900;color:${c.accent};margin-top:4px;">${esc(domain)}</div>
                ${wa ? `<div style="font-size:19px;font-weight:700;color:${c.muted};margin-top:4px;">${esc(wa)}</div>` : ''}
              </div>
              <div>${buildBarcodeSvg(c.ink)}</div>
            </div>
            <div class="t-cta">${esc(ctaLabel)} →</div>
          </div>
        </div>
      `;
      break;
    }

    // -----------------------------------------------------------------------
    // 8. MAGAZINE COVER (Editorial / Lookbook / Keynote / Forbes)
    // -----------------------------------------------------------------------
    case 'magazine_cover': {
      extraCss = `
        .masthead { border-top: 6px solid ${c.ink}; border-bottom: 3px solid ${c.accent}; padding: 18px 0; display: flex; justify-content: space-between; align-items: baseline; }
        .mast-name { font-size: ${isStory ? 54 : 46}px; font-weight: 900; letter-spacing: 5px; text-transform: uppercase; color: ${c.ink}; }
        .mast-ed { font-size: 17px; font-weight: 800; letter-spacing: 2px; color: ${c.accent}; text-transform: uppercase; }
        .mag-h1 { font-size: ${isStory ? 90 : 72}px; line-height: 0.96; color: ${c.ink}; }
        .mag-h1 span { display: block; color: ${c.accent}; margin-top: 8px; }
        .mag-feature { background: ${c.surface}; border: 1.5px solid ${c.border}; border-radius: 22px; padding: ${isStory ? 34 : 24}px; display: grid; grid-template-columns: 1fr; gap: 18px; }
        .mag-item { display: flex; align-items: flex-start; gap: 18px; padding-bottom: 16px; border-bottom: 1px solid ${c.border}; }
        .mag-item:last-child { border-bottom: none; padding-bottom: 0; }
        .mag-cta { background: ${c.accent}; color: ${ctaTextColor}; padding: ${isStory ? 26 : 20}px 32px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; font-size: 24px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; }
      `;
      innerHtml = `
        <div class="z2 masthead">
          <div class="disp mast-name">${esc(brand.name)}</div>
          <div class="mast-ed">${esc(tagText)}</div>
        </div>
        <div class="z2">
          ${phaseRibbon(scenePhase, c.accent, ctaTextColor)}
          <h1 class="disp mag-h1">${esc(headline)}<span>${esc(accentText)}</span></h1>
          <p style="margin-top:20px;font-size:${isStory ? 27 : 23}px;color:${c.muted};line-height:1.38;max-width:90%;">${esc(subDesc)}</p>
        </div>
        <div class="z2 mag-feature">
          ${cards.map((card, i) => `
            <div class="mag-item ${scenePhase === i + 1 ? 'phase-hi' : ''}">
              <div style="font-size:32px;font-weight:900;color:${c.accent};min-width:48px;">0${i + 1}</div>
              <div>
                <div style="font-size:25px;font-weight:800;color:${c.ink};">${esc(card.title)}</div>
                <div style="font-size:19px;color:${c.muted};margin-top:4px;">${esc(card.desc)}</div>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="z2">
          <div class="mag-cta"><span>${esc(ctaLabel)}</span><span>→</span></div>
          <div class="foot-meta"><span class="foot-domain">${esc(domain)}</span><span>${esc(wa || 'EDICIÓN ESPECIAL')}</span></div>
        </div>
      `;
      break;
    }

    // -----------------------------------------------------------------------
    // 9. SPLIT SHOWCASE (Two-tone architectural band + crisp value panel)
    // -----------------------------------------------------------------------
    case 'split_showcase': {
      extraCss = `
        .canvas { padding: 0 !important; background: ${c.bg} !important; }
        .split-top {
          position: relative; z-index: 2; background: ${c.bg2}; color: #ffffff;
          padding: ${isStory ? '148px 70px 64px' : '64px 64px 46px'};
          display: flex; flex-direction: column; gap: 22px;
        }
        .split-top .brand-name { color: #ffffff; }
        .split-top .brand-sub { color: rgba(255,255,255,0.72); }
        .split-h1 { font-size: ${isStory ? 82 : 66}px; line-height: 0.98; color: #ffffff; }
        .split-h1 span { display: block; color: ${c.accent}; margin-top: 6px; }
        .split-bot {
          position: relative; z-index: 2; flex: 1; background: ${c.bg};
          padding: ${isStory ? '48px 70px 160px' : '38px 64px 54px'};
          display: flex; flex-direction: column; justify-content: space-between;
        }
        .sp-card { background: ${c.surface}; border: 1.5px solid ${c.border}; border-radius: 20px; padding: ${isStory ? 24 : 18}px 24px; display: flex; align-items: center; gap: 18px; }
        .sp-cta { background: ${c.accent}; color: ${ctaTextColor}; border-radius: 16px; padding: ${isStory ? 26 : 20}px 30px; display: flex; justify-content: space-between; align-items: center; font-size: 25px; font-weight: 900; text-transform: uppercase; }
      `;
      innerHtml = `
        <div class="split-top">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            ${brandHeaderHtml(brand, logoDataUri, tpl, true)}
            <span style="padding:8px 18px;border-radius:999px;background:${c.accent};color:${ctaTextColor};font-size:16px;font-weight:900;">${esc(tagText)}</span>
          </div>
          ${phaseRibbon(scenePhase, c.accent, ctaTextColor)}
          <h1 class="disp split-h1">${esc(headline)}<span>${esc(accentText)}</span></h1>
          <p style="font-size:${isStory ? 25 : 21}px;color:rgba(255,255,255,0.8);line-height:1.38;">${esc(subDesc)}</p>
        </div>
        <div class="split-bot">
          <div style="display:flex;flex-direction:column;gap:16px;">
            ${cards.map((card, i) => `
              <div class="sp-card ${scenePhase === i + 1 ? 'phase-hi' : ''}">
                <div style="width:54px;height:54px;border-radius:14px;background:${c.accent}1a;display:flex;align-items:center;justify-content:center;font-size:28px;flex-shrink:0;">${card.icon || '✓'}</div>
                <div style="flex:1;">
                  <div style="font-size:24px;font-weight:800;color:${c.ink};">${esc(card.title)}</div>
                  <div style="font-size:19px;color:${c.muted};margin-top:2px;">${esc(card.desc)}</div>
                </div>
                <span style="font-size:16px;font-weight:900;color:${c.accent};">${esc(card.time || card.tag || 'OK')}</span>
              </div>
            `).join('')}
          </div>
          <div>
            <div class="sp-cta"><span>${esc(ctaLabel)}</span><span>→</span></div>
            <div class="foot-meta"><span class="foot-domain">🌐 ${esc(domain)}</span><span>${esc(wa || brand.shortBadge || '')}</span></div>
          </div>
        </div>
      `;
      break;
    }

    // -----------------------------------------------------------------------
    // 10. KPI EXECUTIVE (Data / Metrics / Growth / Consulting / Real Estate ROI)
    // -----------------------------------------------------------------------
    case 'kpi_executive': {
      extraCss = `
        .kpi-h1 { font-size: ${isStory ? 80 : 64}px; line-height: 1.0; letter-spacing: -2px; color: ${c.ink}; }
        .kpi-h1 span { display: block; color: ${c.accent}; margin-top: 6px; }
        .kpi-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
        .kpi-card { background: ${c.surface}; border: 1.5px solid ${c.border}; border-radius: 22px; padding: ${isStory ? 28 : 22}px 20px; text-align: center; }
        .kpi-val { font-size: ${isStory ? 44 : 38}px; font-weight: 900; color: ${c.accent}; letter-spacing: -1px; }
        .kpi-lbl { font-size: 16px; font-weight: 800; color: ${c.muted}; margin-top: 8px; text-transform: uppercase; letter-spacing: 0.6px; }
        .kpi-panel { background: ${c.surface2}; border: 1.5px solid ${c.border}; border-radius: 24px; padding: ${isStory ? 30 : 22}px 28px; display: flex; flex-direction: column; gap: 18px; }
        .kpi-cta { background: ${c.accent}; color: ${ctaTextColor}; border-radius: 16px; padding: ${isStory ? 26 : 20}px 30px; display: flex; justify-content: space-between; align-items: center; font-size: 25px; font-weight: 900; text-transform: uppercase; }
      `;
      innerHtml = `
        <div class="z2" style="display:flex;justify-content:space-between;align-items:center;">
          ${brandHeaderHtml(brand, logoDataUri, tpl)}
          <span style="padding:10px 20px;border-radius:10px;background:${c.accent}1f;color:${c.accent};font-size:16px;font-weight:900;border:1px solid ${c.accent}66;">${esc(tagText)}</span>
        </div>
        <div class="z2">
          ${phaseRibbon(scenePhase, c.accent, ctaTextColor)}
          <h1 class="disp kpi-h1">${esc(headline)}<span>${esc(accentText)}</span></h1>
        </div>
        <div class="z2 kpi-row">
          ${cards.map((card, i) => `
            <div class="kpi-card ${scenePhase === i + 1 ? 'phase-hi' : ''}">
              <div style="font-size:28px;margin-bottom:8px;">${card.icon || '📊'}</div>
              <div class="kpi-val">${esc(card.time || card.tag || '100%')}</div>
              <div class="kpi-lbl">${esc(card.tag || card.title)}</div>
            </div>
          `).join('')}
        </div>
        <div class="z2 kpi-panel">
          ${cards.map((card) => `
            <div style="display:flex;align-items:center;gap:16px;">
              <span style="color:${c.accent};font-size:22px;font-weight:900;">✓</span>
              <div>
                <span style="font-size:22px;font-weight:800;color:${c.ink};">${esc(card.title)}:</span>
                <span style="font-size:20px;color:${c.muted};margin-left:6px;">${esc(card.desc)}</span>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="z2">
          <div class="kpi-cta"><span>${esc(ctaLabel)}</span><span>→</span></div>
          <div class="foot-meta"><span class="foot-domain">🌐 ${esc(domain)}</span><span>${esc(wa || brand.shortBadge || '')}</span></div>
        </div>
      `;
      break;
    }

    // -----------------------------------------------------------------------
    // 12. CUSTOM REFERENCE (Basado en la imagen de referencia subida por el usuario)
    // -----------------------------------------------------------------------
    case 'custom_reference': {
      const refDataUri = resolveRefImageDataUri(tpl.referenceImagePath);
      const scrim = tpl.dark
        ? `linear-gradient(165deg, ${c.bg}d8 0%, ${c.bg2}c4 52%, ${c.bg}ee 100%)`
        : `linear-gradient(165deg, ${c.bg}e0 0%, ${c.bg2}d0 52%, ${c.bg}f2 100%)`;
      extraCss = `
        .ref-bg {
          position: absolute; inset: -32px; z-index: 0; pointer-events: none;
          ${refDataUri ? `background-image: url('${refDataUri}'); background-size: cover; background-position: center; filter: blur(18px) saturate(1.22); opacity: ${tpl.dark ? 0.34 : 0.22};` : ''}
        }
        .ref-scrim { position: absolute; inset: 0; z-index: 1; pointer-events: none; background: ${scrim}; }
        .ref-pill { padding: 10px 22px; border-radius: 999px; background: ${c.accent}; color: ${ctaTextColor}; font-size: 17px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; box-shadow: 0 10px 24px ${c.accent}44; }
        .ref-h1 { font-size: ${isStory ? 84 : 68}px; line-height: 0.98; letter-spacing: -2.2px; color: ${c.ink}; }
        .ref-h1 span { display: block; color: ${c.accent}; margin-top: 8px; }
        .ref-desc { margin-top: 20px; padding-left: 20px; border-left: 5px solid ${c.accent}; font-size: ${isStory ? 28 : 23}px; line-height: 1.38; color: ${tpl.dark ? '#e2e8f0' : '#27272a'}; font-weight: 600; }
        .ref-cards { display: flex; flex-direction: column; gap: ${isStory ? 18 : 13}px; margin: ${isStory ? 24 : 16}px 0; }
        .ref-card {
          background: ${c.surface}; border: 1.8px solid ${c.border}; border-radius: 24px;
          padding: ${isStory ? '24px 28px' : '18px 22px'}; display: flex; align-items: center; gap: 20px;
          backdrop-filter: blur(16px); box-shadow: 0 16px 38px rgba(0,0,0,${tpl.dark ? 0.36 : 0.1});
        }
        .ref-ico { width: 58px; height: 58px; border-radius: 16px; background: linear-gradient(135deg, ${c.accent}, ${c.accent2}); color: ${ctaTextColor}; display: flex; align-items: center; justify-content: center; font-size: 28px; flex-shrink: 0; }
        .ref-cta { background: linear-gradient(105deg, ${c.accent}, ${c.accent2}); color: ${ctaTextColor}; border-radius: 22px; padding: ${isStory ? 28 : 22}px 32px; display: flex; justify-content: space-between; align-items: center; font-size: 26px; font-weight: 900; letter-spacing: 0.8px; text-transform: uppercase; box-shadow: 0 20px 44px ${c.accent}48; }
      `;
      innerHtml = `
        <div class="ref-bg"></div>
        <div class="ref-scrim"></div>
        <div class="z2" style="display:flex;justify-content:space-between;align-items:center;gap:14px;">
          ${brandHeaderHtml(brand, logoDataUri, tpl)}
          <div class="ref-pill">${esc(tagText)}</div>
        </div>
        <div class="z2">
          ${phaseRibbon(scenePhase, c.accent, ctaTextColor)}
          <h1 class="disp ref-h1">${esc(headline)}<span>${esc(accentText)}</span></h1>
          <p class="ref-desc">${esc(subDesc)}</p>
        </div>
        <div class="z2 ref-cards">
          ${cards.map((card, i) => `
            <div class="ref-card ${scenePhase === i + 1 ? 'phase-hi' : ''}">
              <div class="ref-ico">${card.icon || '✨'}</div>
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                  <span style="font-size:${isStory ? 26 : 22}px;font-weight:900;color:${c.ink};">${esc(card.title)}</span>
                  <span style="font-size:13px;font-weight:900;padding:4px 10px;border-radius:999px;background:${c.accent}24;color:${c.accent};">${esc(card.tag || 'DETALLE')}</span>
                </div>
                <div style="font-size:${isStory ? 21 : 18}px;color:${c.muted};margin-top:4px;line-height:1.32;">${esc(card.desc)}</div>
              </div>
              <span style="font-size:18px;font-weight:900;color:${c.accent2};white-space:nowrap;">${esc(card.time || '')}</span>
            </div>
          `).join('')}
        </div>
        <div class="z2">
          <div class="ref-cta"><span>${esc(ctaLabel)}</span><span>→</span></div>
          <div class="foot-meta"><span class="foot-domain">🌐 ${esc(domain)}</span><span>${esc(wa || brand.shortBadge || '')}</span></div>
        </div>
      `;
      break;
    }

    // -----------------------------------------------------------------------
    // 11. MINIMAL CLEAN (Apple / Notion / Stripe / Clinical Clean)
    // -----------------------------------------------------------------------
    default: {
      extraCss = `
        .min-h1 { font-size: ${isStory ? 88 : 72}px; line-height: 1.0; letter-spacing: -2.8px; color: ${c.ink}; }
        .min-h1 span { display: block; color: ${c.accent}; margin-top: 8px; }
        .min-bar { width: 96px; height: 6px; border-radius: 99px; background: ${c.accent}; margin: ${isStory ? 28 : 20}px 0; }
        .min-card-wrap { background: ${c.surface}; border: 1.5px solid ${c.border}; border-radius: 28px; padding: ${isStory ? 34 : 24}px; display: flex; flex-direction: column; gap: 20px; }
        .min-row { display: flex; align-items: center; gap: 20px; }
        .min-dot { width: 52px; height: 52px; border-radius: 16px; background: ${c.surface2}; border: 1px solid ${c.border}; display: flex; align-items: center; justify-content: center; font-size: 26px; flex-shrink: 0; }
        .min-cta { display: inline-flex; align-items: center; gap: 16px; background: ${c.accent}; color: ${ctaTextColor}; border-radius: 999px; padding: ${isStory ? '24px 44px' : '20px 38px'}; font-size: 24px; font-weight: 800; letter-spacing: 0.4px; }
      `;
      innerHtml = `
        <div class="z2" style="display:flex;justify-content:space-between;align-items:center;">
          ${brandHeaderHtml(brand, logoDataUri, tpl)}
          <span style="font-size:16px;font-weight:800;color:${c.muted};letter-spacing:1.4px;text-transform:uppercase;">${esc(tagText)}</span>
        </div>
        <div class="z2">
          ${phaseRibbon(scenePhase, c.accent, ctaTextColor)}
          <h1 class="disp min-h1">${esc(headline)}<span>${esc(accentText)}</span></h1>
          <div class="min-bar"></div>
          <p style="font-size:${isStory ? 28 : 24}px;line-height:1.42;color:${c.muted};max-width:92%;">${esc(subDesc)}</p>
        </div>
        <div class="z2 min-card-wrap">
          ${cards.map((card, i) => `
            <div class="min-row ${scenePhase === i + 1 ? 'phase-hi' : ''}">
              <div class="min-dot">${card.icon || '✦'}</div>
              <div style="flex:1;">
                <div style="font-size:24px;font-weight:800;color:${c.ink};">${esc(card.title)}</div>
                <div style="font-size:19px;color:${c.muted};margin-top:2px;">${esc(card.desc)}</div>
              </div>
              <span style="font-size:16px;font-weight:800;color:${c.accent};">${esc(card.time || '')}</span>
            </div>
          `).join('')}
        </div>
        <div class="z2">
          <div class="min-cta"><span>${esc(ctaLabel)}</span><span>→</span></div>
          <div class="foot-meta"><span class="foot-domain">${esc(domain)}</span><span>${esc(wa || brand.shortBadge || '')}</span></div>
        </div>
      `;
      break;
    }
  }

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<style>${baseCss}${extraCss}</style>
</head>
<body>
  <div class="canvas">
    ${decorLayer(tpl, W, H)}
    ${innerHtml}
  </div>
</body>
</html>`;
}

module.exports = {
  buildArchetypeHtml
};
