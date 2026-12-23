'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { chromium } = require('playwright-core');
const { getTemplateById, resolveTemplateForSlot } = require('./templateCatalog');
const { buildArchetypeHtml } = require('./archetypeRenderers');
const { buildDailyBatchForBrand } = require('../analyzer/contentStrategy');

const PALETTES = {
  trimixPink: { name: 'Rosado Energético 3D', a: '#ec4899', b: '#8b5cf6', dot: '#f472b6', soft: '#fdf2f8', text: '#db2777', badgeBg: '#fce7f3', badgeText: '#be185d' },
  nycCoral: { name: 'Coral Moderno', a: '#f97316', b: '#e11d48', dot: '#fb7185', soft: '#fff1f2', text: '#e11d48', badgeBg: '#ffedd5', badgeText: '#c2410c' },
  nycRoyal: { name: 'Royal Tech', a: '#2563eb', b: '#e11d48', dot: '#60a5fa', soft: '#eff6ff', text: '#1d4ed8', badgeBg: '#dbeafe', badgeText: '#1d4ed8' },
  nycBlue: { name: 'Azul Corporativo', a: '#0284c7', b: '#2563eb', dot: '#38bdf8', soft: '#f0f9ff', text: '#0369a1', badgeBg: '#e0f2fe', badgeText: '#0369a1' },
  nycIndigo: { name: 'Índigo SaaS', a: '#4f46e5', b: '#ec4899', dot: '#a78bfa', soft: '#eef2ff', text: '#4f46e5', badgeBg: '#e0e7ff', badgeText: '#4338ca' },
  nycTeal: { name: 'Verde Esmeralda', a: '#059669', b: '#0284c7', dot: '#34d399', soft: '#ecfdf5', text: '#047857', badgeBg: '#d1fae5', badgeText: '#047857' }
};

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

function detectFfmpegPath() {
  const candidates = [
    process.env.FFMPEG_PATH,
    '/usr/bin/ffmpeg',
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
    'C:\\Users\\Telucci\\.gemini\\antigravity\\brain\\81fc6b1d-ec5b-40da-9fee-a62e2b0bb201\\scratch\\videogen\\node_modules\\ffmpeg-static\\ffmpeg.exe'
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'ffmpeg';
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHalftoneSvg(color, flip = false) {
  const dots = [];
  const cols = 12;
  const rows = 14;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const dist = flip
        ? Math.hypot(c / cols, (rows - 1 - r) / rows)
        : Math.hypot((cols - 1 - c) / cols, r / rows);
      const radius = Math.max(0, (1.18 - dist * 1.15) * 6.5);
      if (radius < 0.7) continue;
      const opacity = Math.min(0.85, Math.max(0.08, (1.1 - dist) * 0.85)).toFixed(2);
      dots.push(`<circle cx="${c * 20 + 10}" cy="${r * 20 + 10}" r="${radius.toFixed(1)}" fill="${color}" fill-opacity="${opacity}"/>`);
    }
  }
  return `<svg width="240" height="280" viewBox="0 0 240 280" fill="none" xmlns="http://www.w3.org/2000/svg">${dots.join('')}</svg>`;
}

function buildScribbleSvg() {
  return `<svg width="130" height="130" viewBox="0 0 130 130" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M26 68C14 42 48 16 78 24C108 32 114 72 90 96C66 120 22 108 18 76C14 44 58 22 92 38C122 52 102 104 62 108C28 111 16 66 40 40C64 14 108 40 98 78C88 112 36 96 34 62C32 32 82 28 96 60C108 88 60 116 42 84" stroke="#18181B" stroke-width="2.2" stroke-linecap="round" opacity="0.72"/>
    <path d="M35 55C50 26 96 34 102 64C108 94 56 114 32 90C12 70 36 26 70 28C104 30 112 82 76 100C46 115 24 72 48 48C72 24 102 58 84 88" stroke="#18181B" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>
  </svg>`;
}

function buildSparkleTicksSvg() {
  return `<svg width="52" height="44" viewBox="0 0 52 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M8 22L14 4" stroke="#111827" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M22 28L38 14" stroke="#111827" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M28 38L48 34" stroke="#111827" stroke-width="3.2" stroke-linecap="round"/>
  </svg>`;
}

const logoCache = new Map();
async function resolveLogoDataUri(logoUrlOrData) {
  const src = String(logoUrlOrData || '').trim();
  if (!src) return '';
  if (src.startsWith('data:image/')) return src;
  if (logoCache.has(src)) return logoCache.get(src);
  if (fs.existsSync(src)) {
    const ext = path.extname(src).toLowerCase() === '.png' ? 'png' : 'jpeg';
    const dataUri = `data:image/${ext};base64,${fs.readFileSync(src).toString('base64')}`;
    logoCache.set(src, dataUri);
    return dataUri;
  }
  try {
    const r = await fetch(src, { signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const ct = r.headers.get('content-type') || 'image/png';
      const buf = Buffer.from(await r.arrayBuffer());
      const dataUri = `data:${ct};base64,${buf.toString('base64')}`;
      if (logoCache.size > 20) logoCache.clear();
      logoCache.set(src, dataUri);
      return dataUri;
    }
  } catch {}
  return '';
}

function splitBrandWordmark(name) {
  const parts = String(name || 'Trimix').trim().split(/\s+/);
  const first = parts[0] || 'Trimix';
  const rest = parts.slice(1).join(' ');
  return { first, rest };
}

/**
 * Renderiza el HTML editorial SaaS v2.5 o cualquiera de los 60 modelos multi-arquetipo.
 * scenePhase (1|2|3) se usa para animar escenas distintas en el Video Reel MP4.
 */
function buildCreativeHtml(brand, topic, format = 'feed', logoDataUri = '', scenePhase = 0, templateId = null) {
  const chosenTpl = templateId
    ? getTemplateById(templateId, brand?.ownerId || null)
    : ((brand.storyTemplateId || brand.feedTemplateId || brand.templateId)
      ? resolveTemplateForSlot(brand, format === 'feed' ? 'feed' : 'story', scenePhase || 0)
      : null);

  if (chosenTpl && chosenTpl.archetype !== 'social_proof_3d') {
    return buildArchetypeHtml({
      brand,
      topic,
      tpl: chosenTpl,
      format,
      logoDataUri,
      scenePhase
    });
  }

  const isStory = format === 'story' || format === 'reel';
  const W = 1080;
  const H = isStory ? 1920 : 1350;
  const p = PALETTES[chosenTpl?.legacyPalette || topic.palette || brand.palette] || PALETTES.nycCoral;
  const wm = splitBrandWordmark(brand.name);

  const halftoneTopRight = buildHalftoneSvg(p.dot, false);
  const halftoneBottomLeft = buildHalftoneSvg(p.dot, true);
  const scribbleSvg = buildScribbleSvg();
  const sparkleSvg = buildSparkleTicksSvg();

  const cards = Array.isArray(topic.cards) && topic.cards.length ? topic.cards : [
    { icon: '⚡', title: 'Entrega inmediata', desc: 'Automatizado 24/7', tag: 'RÁPIDO', time: '< 2 min' },
    { icon: '🛡️', title: 'Cero riesgo', desc: 'Revisas antes de pagar', tag: '$0 ANTES', time: 'GRATIS' },
    { icon: '🏆', title: 'Tecnología única', desc: 'Software propio en Chile', tag: 'ÚNICOS', time: '24/7' }
  ];

  const rowsHtml = cards
    .map((c, i) => {
      const activeHighlight = scenePhase > 0 && (i === scenePhase - 1);
      const borderStyle = activeHighlight ? `border:2px solid ${p.a};background:${p.soft};transform:scale(1.015);` : '';
      return `
      <div class="ui-row" style="${borderStyle}">
        <div class="ui-row-icon" style="background:${i === 0 ? p.badgeBg : i === 1 ? '#dcfce7' : '#e0f2fe'};">${c.icon || '✨'}</div>
        <div class="ui-row-body">
          <div class="ui-row-top">
            <span class="ui-row-title">${escapeHtml(c.title)}</span>
            <span class="ui-row-tag" style="background:linear-gradient(135deg,${p.a},${p.b});">${escapeHtml(c.tag || 'LISTO')}</span>
          </div>
          <div class="ui-row-desc">${escapeHtml(c.desc)}</div>
        </div>
        <div class="ui-row-time">${escapeHtml(c.time || '< 2 min')}</div>
      </div>`;
    })
    .join('');

  const uniqueBadge = brand.uniqueBadge || 'MARKETING AUTOMATIZADO 24/7';
  const subQuoteHtml = topic.subQuoteHtml || (topic.detailDescription ? escapeHtml(topic.detailDescription) : null) || brand.subQuoteHtml ||
    `<span class="hl">Contenido profesional</span> con identidad propia para <span class="hl">destacar todos los días</span>.`;
  const domain = String(topic.ctaUrl || brand.website || 'trimix-production.up.railway.app').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const whatsapp = brand.whatsapp || '';

  if (isStory) {
    const stepBanner = scenePhase === 1
      ? `<div class="reel-step">PASO 1 · EL PROBLEMA</div>`
      : scenePhase === 2
        ? `<div class="reel-step">PASO 2 · LA SOLUCIÓN AUTOMÁTICA</div>`
        : scenePhase === 3
          ? `<div class="reel-step">PASO 3 · LISTO EN MENOS DE 2 MIN</div>`
          : '';

    const heroOpacity = scenePhase === 2 ? 'opacity:0.94;' : '';
    const painFocus = scenePhase === 1 ? 'transform:scale(1.03);border:2px solid #ef4444;' : '';
    const winFocus = scenePhase === 2 ? 'transform:rotate(-1.3deg) scale(1.03);border:2px solid #22c55e;' : '';
    const uiFocus = scenePhase === 3 ? `transform:rotate(0deg) scale(1.03);border:2px solid ${p.a};` : '';

    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${W}px;
    height: ${H}px;
    overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    background: #ffffff;
    color: #09090b;
  }
  .canvas {
    position: relative;
    width: ${W}px;
    height: ${H}px;
    background:
      radial-gradient(circle at 96% 10%, ${p.dot}30 0%, transparent 34%),
      radial-gradient(circle at 92% 62%, ${p.b}20 0%, transparent 36%),
      radial-gradient(circle at 4% 92%, ${p.a}26 0%, transparent 34%),
      #ffffff;
    padding: 138px 66px 158px 66px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .halftone-tr { position: absolute; top: 0; right: 0; z-index: 0; pointer-events: none; }
  .halftone-bl { position: absolute; bottom: 0; left: 0; z-index: 0; pointer-events: none; }
  .scribble { position: absolute; top: 765px; right: 12px; z-index: 1; pointer-events: none; opacity: 0.78; }

  .top-row {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .brand-lockup { display: flex; align-items: center; gap: 16px; }
  .brand-logo-wrap {
    width: 62px; height: 62px; border-radius: 50%; overflow: hidden;
    box-shadow: 0 8px 22px rgba(15,23,42,0.18); border: 2.5px solid #ffffff;
    background: #ffffff; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .brand-logo { width: 100%; height: 100%; object-fit: cover; transform: scale(1.38); }
  .brand-wordmark { font-size: 27px; letter-spacing: 3px; text-transform: uppercase; color: #09090b; }
  .brand-wordmark strong { font-weight: 900; }
  .brand-wordmark span { font-weight: 400; color: #3f3f46; }
  .unique-pill {
    background: ${p.soft}; border: 1.5px solid ${p.dot}70; color: ${p.text};
    font-size: 18px; font-weight: 800; padding: 11px 18px; border-radius: 999px;
    white-space: nowrap; box-shadow: 0 6px 18px rgba(0,0,0,0.04);
  }
  .reel-step {
    display: inline-block; background: #0f172a; color: #fff; font-size: 16px; font-weight: 900;
    letter-spacing: 1.4px; padding: 7px 16px; border-radius: 999px; margin-bottom: 12px;
  }
  .hero { position: relative; z-index: 2; margin-top: 12px; ${heroOpacity} }
  .service-tag {
    display: inline-block; font-size: 19px; font-weight: 800; letter-spacing: 1.4px;
    text-transform: uppercase; color: ${p.text}; margin-bottom: 14px;
  }
  h1 { font-size: 86px; line-height: 0.96; font-weight: 900; letter-spacing: -3px; color: #09090b; }
  h1 .grad {
    display: block; background: linear-gradient(110deg, ${p.a} 0%, ${p.b} 100%);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent; padding-bottom: 6px;
  }
  .sub-quote {
    margin-top: 24px; padding-left: 24px; border-left: 5px solid ${p.a};
    font-size: 31px; line-height: 1.3; font-weight: 700; color: #18181b; max-width: 920px;
  }
  .sub-quote .hl { color: ${p.text}; font-weight: 900; }

  .compare-stack { position: relative; z-index: 2; display: flex; flex-direction: column; gap: 20px; margin-top: 16px; }
  .bubble-wrap { position: relative; display: flex; flex-direction: column; }
  .bubble-wrap.right { align-items: flex-end; }
  .bubble-wrap.left { align-items: flex-start; }
  .bubble-card {
    position: relative; background: #ffffff; border: 1.5px solid #f1f5f9; border-radius: 26px;
    padding: 22px 28px; width: 82%; display: flex; align-items: center; gap: 20px;
    box-shadow: 0 20px 48px rgba(15, 23, 42, 0.10), 0 4px 12px rgba(15, 23, 42, 0.05);
  }
  .bubble-card.tilt-neg { transform: rotate(-1.3deg); }
  .bubble-avatar { width: 68px; height: 68px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 34px; flex-shrink: 0; }
  .bubble-avatar.pain { background: #fee2e2; }
  .bubble-avatar.win { background: #dcfce7; }
  .bubble-user { font-size: 22px; font-weight: 800; color: #09090b; }
  .bubble-text { font-size: 24px; font-weight: 500; color: #27272a; line-height: 1.25; margin-top: 4px; }
  .status-dot {
    position: absolute; top: -16px; right: -14px; width: 52px; height: 52px; border-radius: 50%;
    color: #ffffff; font-size: 28px; font-weight: 900; display: flex; align-items: center; justify-content: center;
    border: 4px solid #ffffff; box-shadow: 0 8px 20px rgba(0,0,0,0.18);
  }
  .status-dot.bad { background: #ef4444; }
  .status-dot.good { background: #22c55e; }
  .pill-tag {
    margin-top: 12px; padding: 11px 22px; border-radius: 16px; font-size: 20px; font-weight: 700;
    display: inline-flex; align-items: center; gap: 10px; box-shadow: 0 10px 24px rgba(15,23,42,0.12);
  }
  .pill-tag.dark { background: #1f2937; color: #f8fafc; }
  .pill-tag.dark span { color: #fca5a5; font-weight: 800; }
  .pill-tag.grad { background: linear-gradient(110deg, ${p.a}, ${p.b}); color: #ffffff; }

  .ui-window {
    position: relative; z-index: 2; background: #ffffff; border: 1.5px solid #e2e8f0; border-radius: 28px;
    padding: 26px 30px 24px 30px; transform: rotate(1.1deg);
    box-shadow: 0 28px 65px rgba(15, 23, 42, 0.13), 0 6px 18px rgba(15, 23, 42, 0.06); margin-top: 8px;
    ${uiFocus}
  }
  .ui-win-head { display: flex; align-items: center; justify-content: space-between; padding-bottom: 16px; border-bottom: 1.5px solid #f1f5f9; margin-bottom: 16px; }
  .ui-win-left { display: flex; align-items: center; gap: 12px; }
  .ui-win-logo-wrap { width: 38px; height: 38px; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .ui-win-logo { width: 100%; height: 100%; object-fit: cover; transform: scale(1.38); }
  .ui-win-title { font-size: 19px; font-weight: 900; letter-spacing: 1.2px; color: #334155; text-transform: uppercase; }
  .ui-win-chips { display: flex; gap: 8px; }
  .mini-chip { font-size: 15px; font-weight: 800; padding: 5px 12px; border-radius: 999px; color: #ffffff; }
  .ui-rows { display: flex; flex-direction: column; gap: 14px; }
  .ui-row { display: flex; align-items: center; gap: 16px; padding: 12px 14px; border-radius: 18px; background: #f8fafc; border: 1px solid #f1f5f9; }
  .ui-row-icon { width: 54px; height: 54px; border-radius: 15px; display: flex; align-items: center; justify-content: center; font-size: 28px; flex-shrink: 0; }
  .ui-row-body { flex: 1; min-width: 0; }
  .ui-row-top { display: flex; align-items: center; gap: 10px; }
  .ui-row-title { font-size: 25px; font-weight: 800; color: #09090b; }
  .ui-row-tag { font-size: 14px; font-weight: 900; color: #ffffff; padding: 4px 10px; border-radius: 8px; letter-spacing: 0.4px; }
  .ui-row-desc { font-size: 20px; font-weight: 500; color: #52525b; margin-top: 2px; }
  .ui-row-time { font-size: 19px; font-weight: 700; color: #64748b; white-space: nowrap; }

  .cta-zone { position: relative; z-index: 2; margin-top: 16px; }
  .cta-btn-wrap { position: relative; width: 100%; }
  .cta-btn {
    width: 100%; background: linear-gradient(105deg, ${p.a} 0%, ${p.b} 100%); color: #ffffff;
    font-size: 31px; font-weight: 900; letter-spacing: 0.8px; text-align: center; padding: 30px 36px;
    border-radius: 22px; text-transform: uppercase; box-shadow: 0 20px 40px ${p.b}48;
  }
  .cta-sparkle { position: absolute; top: -32px; right: -12px; pointer-events: none; }
  .contact-strip { margin-top: 20px; display: flex; align-items: center; justify-content: space-between; font-size: 23px; font-weight: 800; color: #18181b; padding: 0 6px; }
  .contact-strip .domain { color: ${p.text}; }
</style>
</head>
<body>
  <div class="canvas">
    <div class="halftone-tr">${halftoneTopRight}</div>
    <div class="halftone-bl">${halftoneBottomLeft}</div>
    <div class="scribble">${scribbleSvg}</div>

    <div class="top-row">
      <div class="brand-lockup">
        ${logoDataUri ? `<div class="brand-logo-wrap"><img src="${logoDataUri}" class="brand-logo" alt="${escapeHtml(brand.name)}" /></div>` : ''}
        <div class="brand-wordmark"><strong>${escapeHtml(wm.first)}</strong> <span>${escapeHtml(wm.rest)}</span></div>
      </div>
      <div class="unique-pill">🏆 ${escapeHtml(brand.shortBadge || 'ÚNICOS EN CHILE')}</div>
    </div>

    <div class="hero">
      ${stepBanner}
      <div class="service-tag">${escapeHtml(topic.tag || 'AUTOMATIZADO 24/7')}</div>
      <h1>
        ${escapeHtml(topic.headline)}
        <span class="grad">${escapeHtml(topic.accent)}</span>
      </h1>
      <div class="sub-quote">${subQuoteHtml}</div>
    </div>

    <div class="compare-stack">
      <div class="bubble-wrap right">
        <div class="bubble-card" style="${painFocus}">
          <div class="bubble-avatar pain">😤</div>
          <div>
            <div class="bubble-user">${escapeHtml(topic.painUser || '@cliente_esperando')}</div>
            <div class="bubble-text">${escapeHtml(topic.painMsg || 'En otros lados demoran horas y cobran antes.')}</div>
          </div>
          <div class="status-dot bad">✕</div>
        </div>
        <div class="pill-tag dark">⏱️ Antes · <span>${escapeHtml(topic.painPill || 'Lento y cobro adelantado')}</span></div>
      </div>

      <div class="bubble-wrap left">
        <div class="bubble-card tilt-neg" style="${winFocus}">
          <div class="bubble-avatar win">😊</div>
          <div>
            <div class="bubble-user">${escapeHtml(topic.winUser || '@cliente_feliz')}</div>
            <div class="bubble-text">${escapeHtml(topic.winMsg || '¡Revisé todo gratis y llegó en menos de 2 min!')}</div>
          </div>
          <div class="status-dot good">✓</div>
        </div>
        <div class="pill-tag grad">⚡ Con ${escapeHtml(brand.name)} · ${escapeHtml(brand.pillWin || '$0 adelantado · Menos de 2 min')}</div>
      </div>
    </div>

    <div class="ui-window">
      <div class="ui-win-head">
        <div class="ui-win-left">
          ${logoDataUri ? `<div class="ui-win-logo-wrap"><img src="${logoDataUri}" class="ui-win-logo" alt="Logo" /></div>` : ''}
          <div class="ui-win-title">${escapeHtml(topic.panelTitle || brand.name)}</div>
        </div>
        <div class="ui-win-chips">
          <span class="mini-chip" style="background:#0f172a;">24/7</span>
          <span class="mini-chip" style="background:#16a34a;">$0 ANTES</span>
          <span class="mini-chip" style="background:${p.b};">&lt; 2 MIN</span>
        </div>
      </div>
      <div class="ui-rows">${rowsHtml}</div>
    </div>

    <div class="cta-zone">
      <div class="cta-btn-wrap">
        <div class="cta-sparkle">${sparkleSvg}</div>
        <div class="cta-btn">${escapeHtml(topic.ctaLabel || 'VER VISTA PREVIA GRATIS')}</div>
      </div>
      <div class="contact-strip">
        <span class="domain">🌐 ${escapeHtml(domain)}</span>
        <span>💬 ${escapeHtml(whatsapp)}</span>
      </div>
    </div>
  </div>
</body>
</html>`;
  }

  // 4:5 FEED FLYER (1080 x 1350)
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${W}px; height: ${H}px; overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    background: #ffffff; color: #09090b;
  }
  .canvas {
    position: relative; width: ${W}px; height: ${H}px;
    background:
      radial-gradient(circle at 96% 18%, ${p.dot}36 0%, transparent 34%),
      radial-gradient(circle at 94% 64%, ${p.b}26 0%, transparent 34%),
      radial-gradient(circle at 6% 94%, ${p.a}28 0%, transparent 32%),
      #ffffff;
    padding: 58px 52px 54px 56px;
    display: grid; grid-template-columns: 500px 1fr; gap: 26px;
  }
  .halftone-tr { position: absolute; top: 0; right: 0; z-index: 0; pointer-events: none; }
  .halftone-bl { position: absolute; bottom: 0; left: 0; z-index: 0; pointer-events: none; }
  .scribble { position: absolute; top: 375px; right: -10px; z-index: 1; pointer-events: none; opacity: 0.85; }

  .col-left { position: relative; z-index: 2; display: flex; flex-direction: column; justify-content: space-between; padding-top: 26px; padding-bottom: 42px; }
  .brand-lockup { display: flex; align-items: center; gap: 14px; }
  .brand-logo-wrap {
    width: 58px; height: 58px; border-radius: 50%; overflow: hidden;
    box-shadow: 0 8px 20px rgba(15,23,42,0.18); border: 2.5px solid #ffffff;
    background: #ffffff; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .brand-logo { width: 100%; height: 100%; object-fit: cover; transform: scale(1.38); }
  .brand-wordmark { font-size: 24px; letter-spacing: 3px; text-transform: uppercase; color: #09090b; line-height: 1.1; }
  .brand-wordmark strong { font-weight: 900; }
  .brand-wordmark span { font-weight: 400; color: #3f3f46; }
  .unique-badge {
    display: inline-flex; align-items: center; gap: 8px; margin-top: 18px;
    background: ${p.soft}; border: 1.5px solid ${p.dot}70; color: ${p.text};
    font-size: 16px; font-weight: 900; letter-spacing: 0.5px; padding: 9px 16px; border-radius: 999px; width: fit-content;
  }
  .hero-block { margin-top: 20px; }
  h1 { font-size: 74px; line-height: 0.96; font-weight: 900; letter-spacing: -2.8px; color: #09090b; }
  h1 .grad {
    display: block; background: linear-gradient(110deg, ${p.a} 0%, ${p.b} 100%);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent; margin-top: 4px; padding-bottom: 6px;
  }
  .sub-quote { margin-top: 34px; padding-left: 20px; border-left: 4px solid ${p.a}; font-size: 27px; line-height: 1.32; font-weight: 700; color: #18181b; }
  .sub-quote .hl { color: ${p.text}; font-weight: 900; }
  .cta-wrap { position: relative; margin-top: 40px; width: 440px; }
  .cta-btn {
    width: 100%; background: linear-gradient(105deg, ${p.a} 0%, ${p.b} 100%); color: #ffffff;
    font-size: 24px; font-weight: 900; letter-spacing: 0.6px; text-align: center;
    padding: 25px 28px; border-radius: 18px; text-transform: uppercase; box-shadow: 0 18px 36px ${p.b}45;
  }
  .cta-sparkle { position: absolute; top: -34px; right: -34px; pointer-events: none; }
  .micro-footer { margin-top: 22px; display: flex; flex-direction: column; gap: 6px; font-size: 20px; font-weight: 800; color: #18181b; }
  .micro-footer .domain { color: ${p.text}; font-size: 22px; }
  .micro-footer .wa { color: #3f3f46; font-weight: 700; font-size: 19px; }

  .col-right { position: relative; z-index: 2; display: flex; flex-direction: column; justify-content: space-between; padding-top: 64px; padding-bottom: 18px; gap: 18px; }
  .bubble-wrap { position: relative; display: flex; flex-direction: column; align-items: center; }
  .bubble-card {
    position: relative; width: 100%; background: #ffffff; border: 1.5px solid #f1f5f9; border-radius: 24px;
    padding: 20px 22px; display: flex; align-items: center; gap: 16px;
    box-shadow: 0 22px 50px rgba(15, 23, 42, 0.11), 0 4px 12px rgba(15, 23, 42, 0.05);
  }
  .bubble-card.tilt-win { transform: rotate(2deg); margin-top: 8px; }
  .bubble-avatar { width: 58px; height: 58px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 30px; flex-shrink: 0; }
  .bubble-avatar.pain { background: #fee2e2; }
  .bubble-avatar.win { background: #dcfce7; }
  .bubble-user { font-size: 19px; font-weight: 800; color: #09090b; }
  .bubble-text { font-size: 20px; font-weight: 500; color: #27272a; line-height: 1.25; margin-top: 3px; }
  .status-dot {
    position: absolute; top: -15px; right: -12px; width: 46px; height: 46px; border-radius: 50%;
    color: #ffffff; font-size: 24px; font-weight: 900; display: flex; align-items: center; justify-content: center;
    border: 4px solid #ffffff; box-shadow: 0 8px 18px rgba(0,0,0,0.18);
  }
  .status-dot.bad { background: #ef4444; }
  .status-dot.good { background: #22c55e; }
  .pill-tag {
    margin-top: 12px; padding: 10px 18px; border-radius: 14px; font-size: 16px; font-weight: 700;
    display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 10px 22px rgba(15,23,42,0.12); max-width: 96%;
  }
  .pill-tag.dark { background: #1f2937; color: #f8fafc; }
  .pill-tag.dark span { color: #fca5a5; font-weight: 800; }
  .pill-tag.grad { background: linear-gradient(110deg, ${p.a}, ${p.b}); color: #ffffff; }

  .ui-window {
    background: #ffffff; border: 1.5px solid #e2e8f0; border-radius: 24px; padding: 20px 22px 18px 22px;
    transform: rotate(3.2deg); box-shadow: 0 26px 60px rgba(15, 23, 42, 0.14), 0 6px 16px rgba(15, 23, 42, 0.06); margin-top: 14px;
  }
  .ui-win-head { display: flex; align-items: center; justify-content: space-between; padding-bottom: 12px; border-bottom: 1.5px solid #f1f5f9; margin-bottom: 12px; }
  .ui-win-logo-wrap { width: 36px; height: 36px; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .ui-win-logo { width: 100%; height: 100%; object-fit: cover; transform: scale(1.38); }
  .ui-win-chips { display: flex; gap: 6px; }
  .mini-chip { font-size: 12px; font-weight: 800; padding: 4px 9px; border-radius: 999px; color: #ffffff; }
  .ui-section-title { font-size: 14px; font-weight: 900; letter-spacing: 1px; color: #334155; text-transform: uppercase; margin-bottom: 10px; }
  .ui-rows { display: flex; flex-direction: column; gap: 10px; }
  .ui-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 14px; background: #f8fafc; border: 1px solid #f1f5f9; }
  .ui-row-icon { width: 40px; height: 40px; border-radius: 11px; display: flex; align-items: center; justify-content: center; font-size: 21px; flex-shrink: 0; }
  .ui-row-body { flex: 1; min-width: 0; }
  .ui-row-top { display: flex; align-items: center; gap: 7px; }
  .ui-row-title { font-size: 17px; font-weight: 800; color: #09090b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ui-row-tag { font-size: 11px; font-weight: 900; color: #ffffff; padding: 3px 7px; border-radius: 6px; flex-shrink: 0; }
  .ui-row-desc { font-size: 14px; font-weight: 500; color: #52525b; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ui-row-time { font-size: 13px; font-weight: 700; color: #64748b; white-space: nowrap; }
</style>
</head>
<body>
  <div class="canvas">
    <div class="halftone-tr">${halftoneTopRight}</div>
    <div class="halftone-bl">${halftoneBottomLeft}</div>
    <div class="scribble">${scribbleSvg}</div>

    <div class="col-left">
      <div>
        <div class="brand-lockup">
          ${logoDataUri ? `<div class="brand-logo-wrap"><img src="${logoDataUri}" class="brand-logo" alt="${escapeHtml(brand.name)}" /></div>` : ''}
          <div class="brand-wordmark"><strong>${escapeHtml(wm.first)}</strong><br/><span>${escapeHtml(wm.rest || 'CHILE')}</span></div>
        </div>
        <div class="unique-badge">🏆 ${escapeHtml(uniqueBadge)}</div>
      </div>

      <div class="hero-block">
        <h1>
          ${escapeHtml(topic.headline)}
          <span class="grad">${escapeHtml(topic.accent)}</span>
        </h1>
        <div class="sub-quote">${subQuoteHtml}</div>
      </div>

      <div>
        <div class="cta-wrap">
          <div class="cta-sparkle">${sparkleSvg}</div>
          <div class="cta-btn">${escapeHtml(topic.ctaLabel || 'VER VISTA PREVIA GRATIS')}</div>
        </div>
        <div class="micro-footer">
          <span class="domain">🌐 ${escapeHtml(domain)}</span>
          <span class="wa">💬 ${escapeHtml(whatsapp)} · 24/7</span>
        </div>
      </div>
    </div>

    <div class="col-right">
      <div class="bubble-wrap">
        <div class="bubble-card">
          <div class="bubble-avatar pain">😤</div>
          <div>
            <div class="bubble-user">${escapeHtml(topic.painUser || '@cliente_esperando')}</div>
            <div class="bubble-text">${escapeHtml(topic.painMsg || 'En otros lados demoran horas y cobran antes.')}</div>
          </div>
          <div class="status-dot bad">✕</div>
        </div>
        <div class="pill-tag dark">⏱️ Antes · <span>${escapeHtml(topic.painPill || 'Lento y cobro adelantado')}</span></div>
      </div>

      <div class="bubble-wrap">
        <div class="bubble-card tilt-win">
          <div class="bubble-avatar win">😊</div>
          <div>
            <div class="bubble-user">${escapeHtml(topic.winUser || '@cliente_feliz')}</div>
            <div class="bubble-text">${escapeHtml(topic.winMsg || '¡Revisé todo gratis y llegó en menos de 2 min!')}</div>
          </div>
          <div class="status-dot good">✓</div>
        </div>
        <div class="pill-tag grad">⚡ Con ${escapeHtml(brand.name)} · ${escapeHtml(brand.pillWin || '$0 adelantado · < 2 min')}</div>
      </div>

      <div class="ui-window">
        <div class="ui-win-head">
          ${logoDataUri ? `<div class="ui-win-logo-wrap"><img src="${logoDataUri}" class="ui-win-logo" alt="Logo" /></div>` : '<span></span>'}
          <div class="ui-win-chips">
            <span class="mini-chip" style="background:#0f172a;">24/7</span>
            <span class="mini-chip" style="background:#16a34a;">$0 ANTES</span>
            <span class="mini-chip" style="background:${p.b};">&lt; 2 MIN</span>
          </div>
        </div>
        <div class="ui-section-title">${escapeHtml(topic.panelTitle || brand.name)}</div>
        <div class="ui-rows">${rowsHtml}</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function buildCaption(brand, topic, productOfTheDay = null, angles = []) {
  const domain = String(topic.ctaUrl || productOfTheDay?.ctaUrl || brand.website || 'trimix-production.up.railway.app')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const prodName = productOfTheDay?.name || topic.productName || `${topic.headline || ''} ${topic.accent || ''}`.trim();
  const prodSlugTag = `#${String(prodName).replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ]/g, '').slice(0, 24)}`;
  const brandTag = `#${String(brand.name || 'Trimix').replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ]/g, '').slice(0, 22)}`;

  const realTags = Array.isArray(brand.deepProfile?.hashtags) && brand.deepProfile.hashtags.length
    ? [...new Set([prodSlugTag, ...brand.deepProfile.hashtags.slice(0, 6)])].slice(0, 7).join(' ')
    : `${prodSlugTag} ${brandTag} #OfertasChile #ServiciosOnline #EmprendimientoChile #CalidadGarantizada`;

  const features = Array.isArray(productOfTheDay?.features) && productOfTheDay.features.length
    ? productOfTheDay.features.slice(0, 4)
    : (Array.isArray(topic.cards) ? topic.cards.map((c) => `${c.title}: ${c.desc}`) : []);

  const steps = Array.isArray(productOfTheDay?.howToOrder) && productOfTheDay.howToOrder.length
    ? productOfTheDay.howToOrder.slice(0, 3)
    : [];

  const price = productOfTheDay?.price || topic.productPrice || '';
  const priceLine = price ? `🏷️ ¡Atención! Disponible hoy con ${price} 🔥` : '';
  const introDesc = productOfTheDay?.description || topic.detailDescription || topic.productDescription || brand.deepProfile?.summary || '';
  const includeHowTo = !angles.length || angles.includes('como_solicitar') || steps.length > 0;

  return [
    `🔥✨ ¡HOY DESTACAMOS: ${prodName.toUpperCase()}! 🚀`,
    `💥 ${topic.headline} — ${topic.accent} | ${brand.name}`,
    '',
    introDesc ? `💡 ${introDesc}` : '',
    priceLine,
    '',
    features.length ? '📦✨ ¿QUÉ INCLUYE Y POR QUÉ TE VA A ENCANTAR?' : '',
    ...features.map((f, idx) => `${['⚡', '💎', '✅', '🎯'][idx % 4]} ${f}`),
    '',
    (includeHowTo && steps.length) ? '📲🙌 ¿CÓMO SOLICITARLO? ¡En 3 pasos súper simples!' : '',
    ...(includeHowTo ? steps.map((s, idx) => `${['1️⃣', '2️⃣', '3️⃣'][idx] || '👉'} ${s}`) : []),
    '',
    '🚀 ¡No lo dejes pasar! Haz tu solicitud hoy mismo 👇',
    `🌐 Web directa: https://${domain}`,
    brand.whatsapp ? `💬 WhatsApp directo: ${brand.whatsapp} 📲` : '',
    '❤️ Guarda este post, compártelo con quien lo necesite y escríbenos ahora mismo ✨🔥',
    '',
    realTags
  ].filter((line, i, arr) => !(line === '' && arr[i - 1] === '')).join('\n').trim();
}

function runFfmpegAsync(ffmpegBin, args) {
  return new Promise((resolve, reject) => {
    execFile(ffmpegBin, args, { windowsHide: true, timeout: 60000 }, (err, _stdout, stderr) => {
      if (err) reject(new Error(`ffmpeg error: ${stderr || err.message}`));
      else resolve();
    });
  });
}

function clampWords(str, maxLen = 32) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const sp = cut.lastIndexOf(' ');
  return (sp > 12 ? cut.slice(0, sp) : cut).trim();
}

function buildDailyStoryAngles(featured, brand) {
  const prodName = featured.productName || `${featured.headline || ''} ${featured.accent || ''}`.trim();
  const shortProd = clampWords(prodName, 32);
  const price = featured.productPrice || '';
  const desc = featured.productDescription || (featured.cards?.[0]?.desc || '');
  const baseCards = Array.isArray(featured.cards) && featured.cards.length ? featured.cards : [
    { icon: '✨', title: shortProd, desc: desc || `Servicio destacado de ${brand.name}`, tag: 'HOY', time: price || '24/7' },
    { icon: '🛡️', title: 'Calidad garantizada', desc: `Respaldo directo de ${brand.name}`, tag: 'PRO', time: '100%' },
    { icon: '📲', title: 'Atención rápida', desc: `Disponible en ${featured.ctaUrl || brand.website || 'nuestra web'}`, tag: 'ONLINE', time: 'AHORA' }
  ];

  // Historia 1/3: Presentación del producto destacado del día
  const story1 = {
    ...featured,
    slug: `${featured.slug || 'prod'}-intro`,
    tag: `PRODUCTO DEL DÍA · ${featured.tag || 'DESTACADO'}`,
    cards: baseCards
  };

  // Historia 2/3: Qué incluye / Por qué elegir este producto hoy
  const story2 = {
    ...featured,
    slug: `${featured.slug || 'prod'}-beneficios`,
    tag: `QUÉ INCLUYE · ${clampWords(prodName, 24).toUpperCase()}`,
    headline: '¿Por qué elegir',
    accent: `${shortProd}?`,
    subQuoteHtml: desc ? `<span class="hl">${escapeHtml(prodName)}</span>: ${escapeHtml(clampWords(desc, 96))}` : featured.subQuoteHtml,
    panelTitle: `BENEFICIOS · ${clampWords(prodName, 24).toUpperCase()}`,
    cards: [
      { icon: '🎯', title: baseCards[0]?.title || shortProd, desc: baseCards[0]?.desc || desc, tag: 'INCLUIDO', time: '100%' },
      { icon: '⚡', title: baseCards[1]?.title || 'Proceso ágil', desc: baseCards[1]?.desc || `Rápido y claro con ${brand.name}`, tag: 'EXPRESS', time: 'HOY' },
      { icon: '💎', title: 'Respaldo oficial', desc: `Atención directa de ${brand.name}`, tag: 'VERIFICADO', time: '5 ★' }
    ]
  };

  // Historia 3/3: Oferta / Llamado a la acción del producto del día
  const story3 = {
    ...featured,
    slug: `${featured.slug || 'prod'}-cta`,
    tag: `PÍDELO HOY · ${clampWords(brand.name, 20).toUpperCase()}`,
    headline: price ? shortProd : 'Solicita hoy',
    accent: price ? `por ${price}` : shortProd,
    subQuoteHtml: `Disponible hoy en <span class="hl">${escapeHtml(featured.ctaUrl || brand.website || brand.name)}</span>${brand.whatsapp ? ` · WhatsApp ${escapeHtml(brand.whatsapp)}` : ''}.`,
    panelTitle: `SOLICITA HOY · ${clampWords(prodName, 22).toUpperCase()}`,
    ctaLabel: featured.ctaLabel || 'SOLICITAR AHORA',
    cards: [
      { icon: '🔥', title: shortProd, desc: price ? `Precio transparente: ${price}` : 'Cotización y entrega rápida', tag: 'DISPONIBLE', time: price || 'HOY' },
      { icon: '💬', title: 'Contacto directo', desc: brand.whatsapp || `Directo en ${featured.ctaUrl || brand.website || 'web'}`, tag: 'DIRECTO', time: '24/7' },
      { icon: '🚀', title: 'Entrega ágil', desc: `Con el respaldo de ${brand.name}`, tag: 'RÁPIDO', time: 'ONLINE' }
    ]
  };

  return [story1, story2, story3];
}

function selectBatchTopics(brand, dayOffset = 0, productIndex = null) {
  // Prioridad 1: Catálogo real de productos con rotación diaria + ángulos elegidos por el usuario
  if (Array.isArray(brand.products) && brand.products.length) {
    const effectiveOffset = (productIndex !== null && productIndex !== undefined && Number.isFinite(Number(productIndex)))
      ? (Math.abs(Math.floor(Number(productIndex))) - (Math.floor(Date.now() / 86400000) % brand.products.length) + brand.products.length)
      : Number(dayOffset || 0);
    const daily = buildDailyBatchForBrand(brand, effectiveOffset);
    if (daily && daily.storyTopics?.length) {
      const featuredProduct = {
        index: daily.productIndex,
        total: daily.totalProducts,
        id: daily.product.id,
        name: daily.product.name,
        price: daily.product.price || '',
        url: daily.product.ctaUrl || brand.website || '',
        nextProductName: daily.nextProduct?.name || ''
      };
      return {
        storyTopics: daily.storyTopics,
        feedTopic: daily.feedTopic,
        featuredProduct,
        productOfTheDay: daily.product,
        angles: daily.angles
      };
    }
  }

  const topics = Array.isArray(brand.topics) && brand.topics.length ? brand.topics : [];
  if (!topics.length) {
    throw new Error('La marca no tiene temas/servicios configurados.');
  }
  const daySeed = Math.floor(Date.now() / 86400000) + Number(dayOffset || 0);
  const featuredIdx = (productIndex !== null && productIndex !== undefined && Number.isFinite(Number(productIndex)))
    ? Math.abs(Math.floor(Number(productIndex))) % topics.length
    : Math.abs(daySeed) % topics.length;
  const nextIdx = (featuredIdx + 1) % topics.length;
  const featured = topics[featuredIdx];
  const nextTopic = topics[nextIdx];

  const storyTopics = buildDailyStoryAngles(featured, brand);
  const feedTopic = featured;
  const featuredProduct = {
    index: featuredIdx,
    total: topics.length,
    name: featured.productName || `${featured.headline || ''} ${featured.accent || ''}`.trim(),
    price: featured.productPrice || '',
    url: featured.productUrl || featured.ctaUrl || brand.website || '',
    nextProductName: nextTopic.productName || `${nextTopic.headline || ''} ${nextTopic.accent || ''}`.trim()
  };

  return { storyTopics, feedTopic, featuredProduct, productOfTheDay: null, angles: brand.contentAngles || [] };
}

/**
 * Genera un lote completo Trimix con Playwright headless + FFmpeg:
 *   - 3 Historias (1080x1920 JPEG) enfocadas en el producto destacado del día
 *   - 1 Flyer Feed (1080x1350 JPEG) del producto del día
 *   - 1 Video Reel animado MP4 (1080x1920 H.264 + AAC, ~8s)
 */
async function generateTrimixBatch({ brand, outDir, batchId, dayOffset = 0, productIndex = null, includeVideo = true, onProgress = () => {} }) {
  fs.mkdirSync(outDir, { recursive: true });
  const { storyTopics, feedTopic, featuredProduct, productOfTheDay, angles } = selectBatchTopics(brand, dayOffset, productIndex);
  const logoDataUri = await resolveLogoDataUri(brand.logoUrl);

  const executablePath = detectChromiumExecutable();
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });

  const manifest = {
    batchId,
    brandId: brand.id,
    brandName: brand.name,
    featuredProduct,
    contentAngles: angles,
    createdAt: new Date().toISOString(),
    stories: [],
    feedFlyer: null,
    feedReel: null,
    caption: buildCaption(brand, feedTopic, productOfTheDay, angles),
    ctaUrl: `https://${String(feedTopic.ctaUrl || brand.website || 'trimix-production.up.railway.app').replace(/^https?:\/\//i, '')}`
  };
  onProgress(`Producto destacado de hoy (${featuredProduct.index + 1}/${featuredProduct.total}): ${featuredProduct.name}${featuredProduct.price ? ` · ${featuredProduct.price}` : ''} (Mañana: ${featuredProduct.nextProductName}).`);

  try {
    // 1) 3 Historias (1080x1920)
    const storyCtx = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    const storyPage = await storyCtx.newPage();
    for (let i = 0; i < storyTopics.length; i++) {
      const topic = storyTopics[i];
      const storyTpl = resolveTemplateForSlot(brand, 'story', i);
      onProgress(`Renderizando Historia ${i + 1}/3 · ${storyTpl.name} (${topic.headline})...`);
      await storyPage.setContent(buildCreativeHtml(brand, topic, 'story', logoDataUri, 0, storyTpl.id), { waitUntil: 'load', timeout: 20000 });
      const fileName = `story-${i + 1}.jpg`;
      await storyPage.screenshot({ path: path.join(outDir, fileName), type: 'jpeg', quality: 92 });
      manifest.stories.push({
        index: i + 1,
        slug: topic.slug || `story-${i + 1}`,
        title: `${topic.headline} ${topic.accent}`,
        templateId: storyTpl.id,
        templateName: storyTpl.name,
        fileName,
        path: path.join(outDir, fileName)
      });
    }
    await storyCtx.close();

    // 2) 1 Flyer Feed 4:5 (1080x1350)
    const feedTpl = resolveTemplateForSlot(brand, 'feed', 0);
    onProgress(`Renderizando Flyer Feed 4:5 · ${feedTpl.name} (${feedTopic.headline})...`);
    const feedCtx = await browser.newContext({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
    const feedPage = await feedCtx.newPage();
    await feedPage.setContent(buildCreativeHtml(brand, feedTopic, 'feed', logoDataUri, 0, feedTpl.id), { waitUntil: 'load', timeout: 20000 });
    await feedPage.screenshot({ path: path.join(outDir, 'feed-1.jpg'), type: 'jpeg', quality: 93 });
    manifest.feedFlyer = {
      slug: feedTopic.slug || 'feed-1',
      title: `${feedTopic.headline} ${feedTopic.accent}`,
      templateId: feedTpl.id,
      templateName: feedTpl.name,
      fileName: 'feed-1.jpg',
      path: path.join(outDir, 'feed-1.jpg')
    };
    await feedCtx.close();

    // 3) 1 Video Reel MP4 9:16 (3 escenas dinámicas con xfade FFmpeg)
    if (includeVideo) {
      const reelTpl = resolveTemplateForSlot(brand, 'story', 0);
      onProgress(`Generando Video Reel MP4 vertical · ${reelTpl.name} con FFmpeg...`);
      const reelCtx = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
      const reelPage = await reelCtx.newPage();
      const scenePaths = [];
      for (const phase of [1, 2, 3]) {
        await reelPage.setContent(buildCreativeHtml(brand, feedTopic, 'reel', logoDataUri, phase, reelTpl.id), { waitUntil: 'load', timeout: 20000 });
        const sp = path.join(outDir, `_scene-${phase}.png`);
        await reelPage.screenshot({ path: sp, type: 'png' });
        scenePaths.push(sp);
      }
      await reelCtx.close();

      const mp4Path = path.join(outDir, 'reel-1.mp4');
      try {
        const ffmpegBin = detectFfmpegPath();
        await runFfmpegAsync(ffmpegBin, [
          '-y',
          '-loop', '1', '-t', '3', '-i', scenePaths[0],
          '-loop', '1', '-t', '3', '-i', scenePaths[1],
          '-loop', '1', '-t', '3', '-i', scenePaths[2],
          '-f', 'lavfi', '-t', '8', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
          '-filter_complex',
          '[0:v]fps=30,format=yuv420p[v0];' +
          '[1:v]fps=30,format=yuv420p[v1];' +
          '[2:v]fps=30,format=yuv420p[v2];' +
          '[v0][v1]xfade=transition=slideleft:duration=0.4:offset=2.4[v01];' +
          '[v01][v2]xfade=transition=fade:duration=0.4:offset=5.0[v]',
          '-map', '[v]',
          '-map', '3:a',
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-r', '30',
          '-crf', '24',
          '-c:a', 'aac',
          '-b:a', '96k',
          '-movflags', '+faststart',
          '-shortest',
          mp4Path
        ]);
        manifest.feedReel = {
          slug: feedTopic.slug || 'reel-1',
          title: `${feedTopic.headline} ${feedTopic.accent}`,
          fileName: 'reel-1.mp4',
          path: mp4Path,
          durationSec: 7.8
        };
      } catch (ffErr) {
        onProgress(`Aviso FFmpeg: no disponible localmente (${ffErr.message}). Se usará feed-1.jpg como respaldo.`);
      } finally {
        for (const sp of scenePaths) {
          if (fs.existsSync(sp)) fs.unlinkSync(sp);
        }
      }
    }
  } finally {
    await browser.close().catch(() => {});
  }

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return manifest;
}

async function renderBrandKitAsset(kind, outPath) {
  const symbolPath = path.join(__dirname, '..', '..', 'docs', 'assets', 'trimix-symbol.png');
  const symbolB64 = fs.existsSync(symbolPath) ? fs.readFileSync(symbolPath).toString('base64') : '';
  const isCover = kind === 'cover';
  const viewport = isCover ? { width: 1640, height: 624 } : { width: 1024, height: 1024 };
  const html = isCover
    ? `<!doctype html><html><head><style>*{box-sizing:border-box;margin:0;padding:0}html,body{width:1640px;height:624px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#0d1117;color:#f0f6fc}.canvas{position:relative;width:1640px;height:624px;background:radial-gradient(circle at 76% 42%,rgba(236,72,153,.34) 0%,rgba(139,92,246,.2) 38%,transparent 66%),radial-gradient(circle at 18% 18%,rgba(6,182,212,.2) 0%,transparent 46%),linear-gradient(125deg,#0d1117 0%,#131926 55%,#1c1028 100%);display:flex;align-items:center;justify-content:center;padding:48px 180px}.grid-lines{position:absolute;inset:0;pointer-events:none;background-image:linear-gradient(rgba(255,255,255,.03) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.03) 1px,transparent 1px);background-size:64px 64px}.safe-stage{position:relative;z-index:2;width:100%;display:grid;grid-template-columns:1.25fr .75fr;gap:48px;align-items:center}.eyebrow{display:inline-flex;align-items:center;gap:10px;font-size:16px;font-weight:700;color:#f472b6;letter-spacing:.6px;text-transform:uppercase;margin-bottom:18px}.eyebrow-dot{width:10px;height:10px;border-radius:50%;background:#ec4899;box-shadow:0 0 0 6px rgba(236,72,153,.22)}.brand-row{display:flex;align-items:center;gap:16px;margin-bottom:14px}.brand-row img{width:54px;height:54px;filter:drop-shadow(0 8px 20px rgba(236,72,153,.4))}.brand-name{font-size:28px;font-weight:900;letter-spacing:2px;text-transform:uppercase;color:#fff}.brand-name span{color:#f472b6;font-weight:600}h1{font-size:56px;font-weight:850;line-height:1.06;letter-spacing:-1.6px;color:#fff}h1 span{background:linear-gradient(110deg,#f43f5e 0%,#ec4899 50%,#a78bfa 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent}.lead{margin-top:16px;font-size:21px;line-height:1.45;color:#cbd5e1;max-width:680px}.metrics{margin-top:28px;padding-top:18px;border-top:1px solid rgba(255,255,255,.14);display:flex;gap:28px;align-items:center}.metric strong{display:block;font-size:17px;color:#fff;font-weight:800}.metric span{display:block;font-size:13.5px;color:#94a3b8;margin-top:2px}.v-sep{width:1px;height:34px;background:rgba(255,255,255,.14)}.right-visual{position:relative;display:flex;align-items:center;justify-content:center;height:420px}.glow-ring{position:absolute;width:340px;height:340px;border-radius:50%;border:1px solid rgba(236,72,153,.28);background:radial-gradient(circle,rgba(236,72,153,.26) 0%,rgba(139,92,246,.14) 52%,transparent 74%)}.emblem-main{width:290px;height:290px;object-fit:contain;position:relative;z-index:2;filter:drop-shadow(0 28px 46px rgba(236,72,153,.42))}.mini-badge{position:absolute;z-index:3;background:rgba(13,17,23,.92);border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:10px 16px;font-size:15px;font-weight:700;color:#f8fafc;box-shadow:0 14px 32px rgba(0,0,0,.35)}.mb-top{top:28px;right:12px;border-left:3px solid #ec4899}.mb-bot{bottom:28px;left:8px;border-left:3px solid #06b6d4}</style></head><body><div class="canvas"><div class="grid-lines"></div><div class="safe-stage"><div><div class="brand-row"><img src="data:image/png;base64,${symbolB64}" alt="Trimix"/><div class="brand-name">TRIMIX <span>STUDIO</span></div></div><div class="eyebrow"><span class="eyebrow-dot"></span>Motor 3D v2.5 · Meta OAuth Oficial</div><h1>Tu marketing social en <span>piloto automático</span></h1><p class="lead">Analizamos tu negocio y publicamos contenido visual moderno todos los días en Facebook e Instagram.</p><div class="metrics"><div class="metric"><strong>3 Historias Diarias</strong><span>Formato vertical 9:16</span></div><div class="v-sep"></div><div class="metric"><strong>1 Video Reel MP4</strong><span>Animado para tu Feed</span></div><div class="v-sep"></div><div class="metric"><strong>trimix-production.up.railway.app</strong><span>Pruébalo 10 días gratis</span></div></div></div><div class="right-visual"><div class="glow-ring"></div><div class="mini-badge mb-top">⚡ 3 Historias + 1 Reel al día</div><img class="emblem-main" src="data:image/png;base64,${symbolB64}" alt="Trimix 3D"/><div class="mini-badge mb-bot">🔒 Meta Business · IG &amp; FB</div></div></div></div></body></html>`
    : `<!doctype html><html><body style="margin:0;width:1024px;height:1024px;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 48%,#ffffff 0%,#fff0f7 58%,#fce7f3 100%);overflow:hidden;"><div style="position:relative;width:740px;height:740px;display:flex;align-items:center;justify-content:center;"><div style="position:absolute;inset:60px;border-radius:50%;background:radial-gradient(circle,rgba(236,72,153,.22) 0%,rgba(139,92,246,.12) 60%,transparent 78%);filter:blur(26px);"></div><img src="data:image/png;base64,${symbolB64}" style="width:680px;height:680px;object-fit:contain;position:relative;filter:drop-shadow(0 22px 36px rgba(17,24,39,.16));"/></div></body></html>`;

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: detectChromiumExecutable(),
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });
  try {
    const page = await browser.newPage({ viewport });
    await page.setContent(html, { waitUntil: 'load', timeout: 20000 });
    await page.screenshot({ path: outPath });
  } finally {
    await browser.close().catch(() => {});
  }
  return outPath;
}

module.exports = {
  PALETTES,
  detectChromiumExecutable,
  detectFfmpegPath,
  resolveLogoDataUri,
  selectBatchTopics,
  buildCreativeHtml,
  buildCaption,
  generateTrimixBatch,
  renderBrandKitAsset
};
