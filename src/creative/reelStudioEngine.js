'use strict';

/**
 * Motor Trimix Pro Reels Studio v2 (100% Gratis · 30fps · 1080×1920 H.264 + AAC 192k)
 * Soporta 6 estilos de video independientes + prompt libre del cliente:
 *   - `flyer_sync`: anima las 3 Historias generadas con Ken Burns, resortes, subtítulos y CTA.
 *   - `animation_2d`: animación 2D explicativa con personaje expresivo, nubes/ondas e íconos vectoriales animados.
 *   - `paper_cut`: capas artesanales de papel texturizado con sombras reales, cintas y sellos.
 *   - `kinetic_neon`: fondo oscuro con grilla/ondas 3D neón y tipografía monumental al ritmo.
 *   - `stick_story`: personaje ilustrado expresivo paso a paso (problema -> solución -> éxito).
 *   - `minimal_luxury`: estética editorial de revista limpia con líneas geométricas doradas.
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { generateProceduralReelAudioWav } = require('./reelAudioSynth');
const { buildReelStoryboard, sanitizeReelConfig } = require('./reelDirector');
const { attachOfflineThreeRoute, buildCinema3dReelHtml } = require('./reelCinema3dEngine');
const { stripEmojis } = require('./templateUtils');

function fileToDataUri(filePath, mime = 'image/jpeg') {
  if (!filePath || !fs.existsSync(filePath)) return '';
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:${mime};base64,${b64}`;
}

/**
 * Divide una frase en bloques cortos de 2–3 palabras estilo Reels virales,
 * jamás dejando preposiciones o artículos sueltos al final de un bloque.
 */
function buildKineticCaptionChunks(text, startSec, endSec) {
  const clean = stripEmojis(String(text || ''))
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return [];
  const words = clean.split(/\s+/).filter(Boolean);
  if (!words.length) return [];

  const stopWords = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'en', 'con', 'por', 'para', 'tu', 'tus', 'y', 'o', 'a', 'que', 'se', 'es', 'al']);
  const groups = [];
  for (let i = 0; i < words.length;) {
    const rem = words.length - i;
    let take = rem === 4 ? 2 : Math.min(3, rem);
    if (i + take < words.length) {
      const lastW = words[i + take - 1].toLowerCase().replace(/[^a-záéíóúñ]/gi, '');
      if (stopWords.has(lastW)) {
        if (take <= 2 && i + take + 1 <= words.length) {
          take += 1;
        } else if (take >= 3) {
          take -= 1;
        }
      }
    }
    groups.push(words.slice(i, i + take));
    i += take;
  }

  const totalDur = Math.max(0.6, endSec - startSec);
  const slot = totalDur / groups.length;

  return groups.map((grp, idx) => {
    let hiIdx = 0;
    let bestScore = -1;
    grp.forEach((w, wi) => {
      const bare = w.toLowerCase().replace(/[^a-záéíóúñ0-9$%]/gi, '');
      const hasNumOrPrice = /[\d$%]/.test(w);
      const score = (hasNumOrPrice ? 100 : 0) + (stopWords.has(bare) ? 0 : bare.length);
      if (score > bestScore) {
        bestScore = score;
        hiIdx = wi;
      }
    });
    return {
      s: startSec + idx * slot,
      e: startSec + (idx + 1) * slot,
      words: grp.map((w, wi) => ({ txt: w.toUpperCase(), hi: wi === hiIdx }))
    };
  });
}

function buildReelStudioHtml({
  storyDataUris = [],
  logoDataUri = '',
  productImageDataUri = '',
  storyboard,
  captionChunks = [],
  // Compatibilidad con llamadas directas anteriores
  brandName,
  productName,
  price,
  hookLabel,
  ctaLabel,
  website,
  whatsapp,
  accentHex,
  accent2Hex,
  durationSec
}) {
  const sb = storyboard || {
    style: 'flyer_sync',
    pace: 'balanced',
    audioMode: 'music_sfx',
    showCaptions: true,
    durationSec: durationSec || 12.0,
    palette: {
      bgA: '#090b14',
      bgB: '#1e1b4b',
      accent: accentHex || '#ff2f87',
      accent2: accent2Hex || '#fbbf24',
      ink: '#ffffff',
      soft: 'rgba(255,255,255,0.92)'
    },
    scenes: [
      { kicker: stripEmojis(hookLabel || 'DESTACADO HOY').toUpperCase(), headline: stripEmojis(productName || brandName || ''), body: '', badge: stripEmojis(price || ''), prop: 'rocket', captionText: '' },
      { kicker: 'DETALLE', headline: stripEmojis(productName || ''), body: '', badge: stripEmojis(price || 'ONLINE'), prop: 'check', captionText: '' },
      { kicker: 'RESPALDO', headline: stripEmojis(brandName || ''), body: '', badge: 'DISPONIBLE HOY', prop: 'star', captionText: '' }
    ],
    endCard: {
      brandName: stripEmojis(brandName || 'Tu Marca'),
      productName: stripEmojis(productName || brandName || 'Servicio Destacado'),
      price: stripEmojis(price || ''),
      ctaLabel: stripEmojis(ctaLabel || 'SOLICITAR AHORA').toUpperCase(),
      website: stripEmojis(website || ''),
      whatsapp: stripEmojis(whatsapp || ''),
      note: ''
    }
  };

  const payload = {
    storyDataUris,
    logoDataUri: logoDataUri || '',
    productImageDataUri: productImageDataUri || '',
    style: sb.style || 'flyer_sync',
    showCaptions: sb.showCaptions !== false,
    durationSec: Number(sb.durationSec || 12.0),
    palette: sb.palette,
    scenes: sb.scenes,
    endCard: sb.endCard,
    captionChunks
  };

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@700;800&family=Fredoka:wght@600;700&family=Montserrat:wght@700;800;900&family=Playfair+Display:wght@700;800&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; overflow: hidden; background: #090b14; }
  canvas { display: block; width: 1080px; height: 1920px; }
</style>
</head>
<body>
<canvas id="reelCanvas" width="1080" height="1920"></canvas>
<script>
(function(){
  const CFG = ${JSON.stringify(payload)};
  const W = 1080, H = 1920;
  const cv = document.getElementById('reelCanvas');
  const ctx = cv.getContext('2d');
  const PAL = CFG.palette;
  const DUR = CFG.durationSec;

  // Tiempos proporcionales a la duración elegida (10.5s / 12.0s / 14.0s)
  const T1 = DUR * 0.27;  // Fin escena 1
  const T2 = DUR * 0.54;  // Fin escena 2
  const T3 = DUR * 0.78;  // Fin escena 3 -> Inicio CTA End Card

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (t, a, b) => clamp((t - a) / Math.max(0.0001, b - a), 0, 1);
  const easeOutCubic = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const easeInOutCubic = (x) => {
    const t = clamp(x, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  function spring(tLocal, damping = 12, omega = 13.5) {
    if (tLocal <= 0) return 0;
    const zeta = damping / (2 * omega);
    if (zeta < 1) {
      const wd = omega * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * omega * tLocal) * (Math.cos(wd * tLocal) + (zeta * omega / wd) * Math.sin(wd * tLocal));
    }
    return 1 - Math.exp(-omega * tLocal) * (1 + omega * tLocal);
  }

  function loadImg(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });
  }

  const imgs = [];
  let logoImg = null;
  let productImg = null;

  const orbs = Array.from({ length: 18 }, (_, i) => ({
    x: ((i * 239 + 97) % 1020) + 30,
    y: ((i * 419 + 131) % 1780) + 70,
    r: 16 + (i % 5) * 14,
    speedY: 16 + (i % 4) * 11,
    speedX: ((i % 2 === 0 ? 1 : -1) * (5 + (i % 3) * 4)),
    phase: i * 0.9,
    alpha: 0.08 + (i % 4) * 0.03
  }));

  function drawRoundedRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function wrapLines(text, maxWidth, fontStr) {
    ctx.font = fontStr;
    const words = String(text || '').trim().split(/\\s+/).filter(Boolean);
    if (!words.length) return [];
    const out = [];
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const cand = cur + ' ' + words[i];
      if (ctx.measureText(cand).width <= maxWidth) {
        cur = cand;
      } else {
        out.push(cur);
        cur = words[i];
      }
    }
    out.push(cur);
    return out;
  }

  function drawFittedTextBlock(text, cx, topY, maxW, maxLines, startFs, minFs, weight, family, color, lhMult = 1.2) {
    let fs = startFs;
    let lines = wrapLines(text, maxW, weight + ' ' + fs + 'px ' + family);
    while (fs > minFs && (lines.length > maxLines || lines.some((ln) => {
      ctx.font = weight + ' ' + fs + 'px ' + family;
      return ctx.measureText(ln).width > maxW;
    }))) {
      fs -= 3;
      lines = wrapLines(text, maxW, weight + ' ' + fs + 'px ' + family);
    }
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + fs + 'px ' + family;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let y = topY;
    for (const ln of lines) {
      ctx.fillText(ln, cx, y);
      y += fs * lhMult;
    }
    return y;
  }

  function drawCoverImage(im, zoom, panX, panY, alpha = 1) {
    if (!im) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const iw = im.naturalWidth || W;
    const ih = im.naturalHeight || H;
    const baseScale = Math.max(W / iw, H / ih) * zoom;
    const dw = iw * baseScale;
    const dh = ih * baseScale;
    ctx.drawImage(im, (W - dw) / 2 + panX, (H - dh) / 2 + panY, dw, dh);
    ctx.restore();
  }

  function drawTopProgressBar(t) {
    const p = clamp(t / DUR, 0, 1);
    const barX = 48, barY = 58, barW = W - 96, barH = 10;
    ctx.save();
    drawRoundedRect(barX, barY, barW, barH, 5);
    ctx.fillStyle = (CFG.style === 'paper_cut' || CFG.style === 'stick_story' || CFG.style === 'organic_lifestyle') ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.24)';
    ctx.fill();

    const fillW = Math.max(12, barW * p);
    const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    g.addColorStop(0, PAL.accent);
    g.addColorStop(1, PAL.accent2);
    drawRoundedRect(barX, barY, fillW, barH, 5);
    ctx.fillStyle = g;
    ctx.shadowColor = PAL.accent;
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.restore();
  }

  function drawFloatingBokeh(t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const o of orbs) {
      const yy = ((o.y - t * o.speedY) % (H + 120) + (H + 120)) % (H + 120) - 60;
      const xx = o.x + Math.sin(t * 1.1 + o.phase) * 26 + t * o.speedX * 0.25;
      const g = ctx.createRadialGradient(xx, yy, 2, xx, yy, o.r * 2.2);
      g.addColorStop(0, 'rgba(255,255,255,' + (o.alpha * 1.35).toFixed(3) + ')');
      g.addColorStop(0.5, 'rgba(244,114,182,' + (o.alpha * 0.65).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(244,114,182,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(xx, yy, o.r * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFloatingPill(text, yCenter, tLocal, { bgA = PAL.accent, bgB = '#7c3aed', textColor = '#ffffff' } = {}) {
    if (!text || tLocal < 0) return;
    const sc = clamp(spring(tLocal, 11, 14), 0, 1.15);
    if (sc <= 0.02) return;
    ctx.save();
    let fs = 32;
    ctx.font = '900 ' + fs + 'px "Montserrat", sans-serif';
    const maxW = 860;
    while (fs > 20 && ctx.measureText(text).width > maxW - 70) {
      fs -= 2;
      ctx.font = '900 ' + fs + 'px "Montserrat", sans-serif';
    }
    const tw = ctx.measureText(text).width;
    const pw = Math.min(maxW, tw + 74);
    const ph = fs + 34;

    ctx.translate(W / 2, yCenter);
    ctx.scale(sc, sc);
    drawRoundedRect(-pw / 2, -ph / 2, pw, ph, ph / 2);
    const g = ctx.createLinearGradient(-pw / 2, 0, pw / 2, 0);
    g.addColorStop(0, bgA);
    g.addColorStop(1, bgB);
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(0,0,0,0.34)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.62)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 2);
    ctx.restore();
  }

  // Tarjeta flotante de producto subido (ej. prenda de ropa o artículo) para estilos independientes
  function drawProductPhotoBadge(t) {
    if (!productImg || CFG.style === 'flyer_sync') return;
    const bob = Math.sin(t * 2.6) * 7;
    const bx = W - 240, by = 320 + bob;
    const bw = 200, bh = 230;
    ctx.save();
    ctx.translate(bx, by);
    drawRoundedRect(-bw / 2, -bh / 2, bw, bh, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = PAL.accent;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.save();
    drawRoundedRect(-bw / 2 + 10, -bh / 2 + 10, bw - 20, bh - 20, 16);
    ctx.clip();
    const pr = Math.min((bw - 20) / (productImg.naturalWidth || bw), (bh - 20) / (productImg.naturalHeight || bh));
    const pw = (productImg.naturalWidth || bw) * pr;
    const ph = (productImg.naturalHeight || bh) * pr;
    ctx.drawImage(productImg, -pw / 2, -ph / 2, pw, ph);
    ctx.restore();
    ctx.restore();
  }

  // Íconos vectoriales animados 2D/3D (reloj, dinero, documento, teléfono, cohete, check, estrella)
  function drawAnimatedProp(prop, cx, cy, t, size = 120, theme = 'vibrant') {
    ctx.save();
    const bob = Math.sin(t * 3.8) * 10;
    const rot = Math.sin(t * 2.4) * 0.08;
    ctx.translate(cx, cy + bob);
    ctx.rotate(rot);

    // Base circular luminosa
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, Math.PI * 2);
    const bg = ctx.createRadialGradient(-size * 0.3, -size * 0.3, 10, 0, 0, size);
    if (theme === 'paper') {
      bg.addColorStop(0, '#fff7ed');
      bg.addColorStop(1, '#fed7aa');
    } else if (theme === 'luxury') {
      bg.addColorStop(0, 'rgba(229,193,123,0.32)');
      bg.addColorStop(1, 'rgba(229,193,123,0.08)');
    } else {
      bg.addColorStop(0, PAL.accent2);
      bg.addColorStop(1, PAL.accent);
    }
    ctx.fillStyle = bg;
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 5;
    ctx.strokeStyle = theme === 'paper' ? '#7c2d12' : 'rgba(255,255,255,0.85)';
    ctx.stroke();

    const ink = theme === 'paper' ? '#1c1917' : '#ffffff';
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (prop === 'clock') {
      ctx.beginPath(); ctx.arc(0, 0, size * 0.56, 0, Math.PI * 2); ctx.stroke();
      const angMin = t * 5.2;
      const angHr = t * 0.8 - 1.2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(angMin) * size * 0.38, Math.sin(angMin) * size * 0.38); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(angHr) * size * 0.25, Math.sin(angHr) * size * 0.25); ctx.stroke();
    } else if (prop === 'money') {
      ctx.font = '900 ' + Math.round(size * 0.95) + 'px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, 5);
    } else if (prop === 'doc') {
      drawRoundedRect(-size * 0.36, -size * 0.46, size * 0.72, size * 0.92, 14);
      ctx.stroke();
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-size * 0.2, i * size * 0.22);
        ctx.lineTo(size * 0.2, i * size * 0.22);
        ctx.stroke();
      }
    } else if (prop === 'phone') {
      drawRoundedRect(-size * 0.32, -size * 0.5, size * 0.64, size * 1.0, 18);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(0, size * 0.34, 6, 0, Math.PI * 2); ctx.fill();
    } else if (prop === 'rocket') {
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.54);
      ctx.quadraticCurveTo(size * 0.36, -size * 0.1, size * 0.24, size * 0.34);
      ctx.lineTo(-size * 0.24, size * 0.34);
      ctx.quadraticCurveTo(-size * 0.36, -size * 0.1, 0, -size * 0.54);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -size * 0.08, size * 0.12, 0, Math.PI * 2); ctx.fill();
      // Llama animada
      const fl = size * (0.22 + Math.sin(t * 22) * 0.08);
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.moveTo(-size * 0.14, size * 0.38); ctx.lineTo(0, size * 0.38 + fl); ctx.lineTo(size * 0.14, size * 0.38); ctx.closePath(); ctx.fill();
    } else if (prop === 'check') {
      ctx.beginPath();
      ctx.moveTo(-size * 0.34, 4);
      ctx.lineTo(-size * 0.06, size * 0.3);
      ctx.lineTo(size * 0.38, -size * 0.26);
      ctx.stroke();
    } else {
      // Estrella brillante
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 === 0 ? size * 0.54 : size * 0.24;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Personaje 2D animado expresivo (para animation_2d y stick_story)
  function drawAnimatedCharacter(cx, cy, t, mood = 'happy', styleMode = 'cartoon') {
    ctx.save();
    const bounce = Math.abs(Math.sin(t * 4.5)) * 14;
    ctx.translate(cx, cy - bounce);
    const blink = (t % 3.1) > 2.95;

    if (styleMode === 'stick') {
      // Estilo Stick Story (trazo limpio de tinta con ojos expresivos)
      ctx.strokeStyle = '#111827';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Cabeza
      ctx.beginPath(); ctx.arc(0, -105, 58, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Ojos expresivos
      ctx.fillStyle = '#111827';
      if (blink) {
        ctx.beginPath(); ctx.moveTo(-26, -110); ctx.lineTo(-10, -110); ctx.moveTo(10, -110); ctx.lineTo(26, -110); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(-18, -112, 7, 0, Math.PI * 2); ctx.arc(18, -112, 7, 0, Math.PI * 2); ctx.fill();
      }
      // Boca según escena
      ctx.beginPath();
      if (mood === 'problem') {
        ctx.arc(0, -76, 16, Math.PI * 1.15, Math.PI * 1.85);
      } else {
        ctx.arc(0, -92, 20, 0.15 * Math.PI, 0.85 * Math.PI);
      }
      ctx.stroke();
      // Cuerpo y extremidades animadas
      ctx.beginPath(); ctx.moveTo(0, -47); ctx.lineTo(0, 72); ctx.stroke();
      const wave = Math.sin(t * 6.5) * 26;
      ctx.beginPath();
      if (mood === 'celebrate') {
        ctx.moveTo(0, -18); ctx.lineTo(-74, -68 + wave * 0.4);
        ctx.moveTo(0, -18); ctx.lineTo(74, -68 - wave * 0.4);
      } else if (mood === 'explain') {
        ctx.moveTo(0, -18); ctx.lineTo(-68, 22);
        ctx.moveTo(0, -18); ctx.lineTo(84, -38 + wave * 0.5);
      } else {
        ctx.moveTo(0, -18); ctx.lineTo(-62, -40);
        ctx.moveTo(0, -18); ctx.lineTo(62, -40);
      }
      ctx.stroke();
      // Piernas
      ctx.beginPath(); ctx.moveTo(0, 72); ctx.lineTo(-42, 152); ctx.moveTo(0, 72); ctx.lineTo(42, 152); ctx.stroke();
    } else {
      // Estilo Cartoon 2D moderno (Tall Tale / Inside Out)
      const ink = '#0f172a';
      ctx.lineWidth = 9;
      ctx.strokeStyle = ink;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Torso hoodie colorido
      drawRoundedRect(-76, -34, 152, 155, 58);
      ctx.fillStyle = PAL.accent;
      ctx.fill();
      ctx.stroke();

      // Brazo saludando / señalando
      const armAng = mood === 'celebrate' ? -0.9 + Math.sin(t * 8) * 0.25 : -0.35 + Math.sin(t * 5) * 0.2;
      ctx.save();
      ctx.translate(70, -6);
      ctx.rotate(armAng);
      drawRoundedRect(0, -18, 92, 36, 18);
      ctx.fillStyle = PAL.accent;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath(); ctx.arc(96, 0, 22, 0, Math.PI * 2); ctx.fillStyle = '#fde68a'; ctx.fill(); ctx.stroke();
      ctx.restore();

      // Cabeza grande expresiva
      ctx.beginPath();
      ctx.arc(0, -104, 76, 0, Math.PI * 2);
      ctx.fillStyle = '#fef3c7';
      ctx.fill();
      ctx.stroke();

      // Pelo estilizado
      ctx.beginPath();
      ctx.arc(0, -120, 78, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fillStyle = '#1e1b4b';
      ctx.fill();
      ctx.stroke();

      // Ojos + mejillas
      ctx.fillStyle = 'rgba(244,114,182,0.45)';
      ctx.beginPath(); ctx.arc(-38, -86, 13, 0, Math.PI * 2); ctx.arc(38, -86, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ink;
      if (blink) {
        ctx.beginPath(); ctx.moveTo(-34, -106); ctx.lineTo(-14, -106); ctx.moveTo(14, -106); ctx.lineTo(34, -106); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(-24, -108, 9, 0, Math.PI * 2); ctx.arc(24, -108, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(-27, -111, 3, 0, Math.PI * 2); ctx.arc(21, -111, 3, 0, Math.PI * 2); ctx.fill();
      }
      // Sonrisa
      ctx.strokeStyle = ink;
      ctx.beginPath();
      if (mood === 'problem') ctx.arc(0, -68, 16, Math.PI * 1.2, Math.PI * 1.8);
      else ctx.arc(0, -86, 22, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Subtítulos cinéticos palabra por palabra (zona segura Reels)
  function drawKineticCaptions(t) {
    if (!CFG.showCaptions) return;
    const cap = CFG.captionChunks.find((c) => t >= c.s && t < c.e);
    if (!cap || !cap.words || !cap.words.length) return;
    const lt = t - cap.s;
    const fadeOut = 1 - seg(t, cap.e - 0.14, cap.e);
    const popSc = lt < 0.26 ? clamp(spring(lt, 10, 16), 0.4, 1.12) : 1;

    ctx.save();
    ctx.globalAlpha = clamp(fadeOut, 0, 1);
    const baseSize = 72;
    const maxW = 900;
    ctx.font = '900 ' + baseSize + 'px "Montserrat", sans-serif';
    const sp = baseSize * 0.28;
    const measured = cap.words.map((w) => ({ ...w, w: ctx.measureText(w.txt).width }));
    const lineWidth = (ws) => ws.reduce((acc, item) => acc + item.w, 0) + sp * Math.max(0, ws.length - 1);

    let lines = [measured];
    if (lineWidth(measured) > maxW && measured.length > 1) {
      let best = null;
      for (let i = 1; i < measured.length; i++) {
        const a = measured.slice(0, i);
        const b = measured.slice(i);
        const m = Math.max(lineWidth(a), lineWidth(b));
        if (!best || m < best.m) best = { m, l: [a, b] };
      }
      lines = best.l;
    }

    const fit = Math.min(1, maxW / Math.max(1, ...lines.map(lineWidth)));
    const sc = popSc * fit;

    const capY = 1530;
    const bgH = lines.length * baseSize * fit + 64;
    const bgGrad = ctx.createRadialGradient(W / 2, capY, 40, W / 2, capY, 540);
    bgGrad.addColorStop(0, 'rgba(6, 9, 20, 0.72)');
    bgGrad.addColorStop(0.7, 'rgba(6, 9, 20, 0.34)');
    bgGrad.addColorStop(1, 'rgba(6, 9, 20, 0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, capY - bgH, W, bgH * 2);

    ctx.translate(W / 2, capY);
    ctx.scale(sc, sc);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    const lh = baseSize * 1.12;
    const y0 = -((lines.length - 1) * lh) / 2;

    lines.forEach((ln, li) => {
      let x = -lineWidth(ln) / 2;
      const y = y0 + li * lh;
      for (const w of ln) {
        ctx.lineWidth = 22;
        ctx.strokeStyle = '#070a14';
        ctx.strokeText(w.txt, x, y + 7);
        ctx.strokeText(w.txt, x, y);
        ctx.fillStyle = w.hi ? PAL.accent2 : '#ffffff';
        ctx.fillText(w.txt, x, y);
        x += w.w + sp;
      }
    });
    ctx.restore();
  }

  // Presentador de estudio hablando con sincronización labial y gestos (para spokesperson_pro)
  function drawStudioSpokesperson(cx, cy, t, isSpeaking, sceneIdx) {
    ctx.save();
    const breath = Math.sin(t * 2.1) * 4;
    const headTilt = Math.sin(t * 1.45 + sceneIdx) * 0.032;
    const blink = (t % 3.6) > 3.44;
    // Sincronización labial orgánica multi-frecuencia cuando habla
    const lipWave = isSpeaking
      ? Math.max(0.12, (Math.sin(t * 19.5) * 0.4 + Math.sin(t * 11.3 + 1.2) * 0.35 + Math.cos(t * 27.1) * 0.25 + 0.55) * 0.65)
      : 0.06;

    ctx.translate(cx, cy + breath);

    // Sombra suave de estudio bajo el presentador
    const sh = ctx.createRadialGradient(0, 290, 20, 0, 290, 230);
    sh.addColorStop(0, 'rgba(0,0,0,0.45)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(-260, 210, 520, 140);

    // Aura de contraluz cinematográfica (rim light estudio)
    const rim = ctx.createRadialGradient(0, -40, 60, 0, -40, 320);
    rim.addColorStop(0, 'rgba(236,72,153,0.34)');
    rim.addColorStop(0.6, 'rgba(56,189,248,0.18)');
    rim.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(0, -40, 320, 0, Math.PI * 2);
    ctx.fill();

    // Hombros y blazer ejecutivo moderno
    const suitGrad = ctx.createLinearGradient(-190, 40, 190, 320);
    suitGrad.addColorStop(0, '#1e293b');
    suitGrad.addColorStop(0.55, '#0f172a');
    suitGrad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = suitGrad;
    ctx.beginPath();
    ctx.moveTo(-205, 315);
    ctx.quadraticCurveTo(-195, 92, -88, 62);
    ctx.lineTo(88, 62);
    ctx.quadraticCurveTo(195, 92, 205, 315);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Camisa blanca / cuello V + solapas del blazer
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-46, 62);
    ctx.lineTo(0, 195);
    ctx.lineTo(46, 62);
    ctx.closePath();
    ctx.fill();

    // Solapas elegantes con brillo sutil
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(-48, 62); ctx.lineTo(-92, 92); ctx.lineTo(-68, 134); ctx.lineTo(-82, 152); ctx.lineTo(-6, 212);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(48, 62); ctx.lineTo(92, 92); ctx.lineTo(68, 134); ctx.lineTo(82, 152); ctx.lineTo(6, 212);
    ctx.closePath(); ctx.fill();

    // Micrófono lavalier en la solapa con LED verde activo
    ctx.fillStyle = '#090d16';
    drawRoundedRect(-58, 146, 20, 32, 7);
    ctx.fill();
    ctx.fillStyle = isSpeaking ? '#22c55e' : '#f59e0b';
    ctx.beginPath(); ctx.arc(-48, 162, 4, 0, Math.PI * 2); ctx.fill();

    // Mano gesticulando mientras explica el producto
    const handY = 178 + Math.sin(t * 4.4) * 18;
    const handX = 165 + Math.cos(t * 3.1) * 14;
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(-0.22 + Math.sin(t * 4.4) * 0.14);
    ctx.fillStyle = '#f3c5a2';
    drawRoundedRect(-30, -24, 62, 54, 24);
    ctx.fill();
    // Dedo índice señalando hacia la tarjeta de producto
    drawRoundedRect(-8, -56, 18, 42, 9);
    ctx.fill();
    ctx.restore();

    // Cuello con sombra
    const neckGrad = ctx.createLinearGradient(0, 10, 0, 82);
    neckGrad.addColorStop(0, '#dba47e');
    neckGrad.addColorStop(1, '#f0be99');
    ctx.fillStyle = neckGrad;
    drawRoundedRect(-34, 6, 68, 76, 24);
    ctx.fill();

    // Cabeza con leve inclinación natural al hablar
    ctx.save();
    ctx.translate(0, -88);
    ctx.rotate(headTilt);

    // Orejas
    ctx.fillStyle = '#eab38c';
    ctx.beginPath(); ctx.ellipse(-98, 4, 18, 28, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(98, 4, 18, 28, 0, 0, Math.PI * 2); ctx.fill();

    // Rostro con volumen 3D iluminado de estudio
    const faceGrad = ctx.createRadialGradient(-26, -34, 18, 0, 0, 128);
    faceGrad.addColorStop(0, '#ffe0c7');
    faceGrad.addColorStop(0.7, '#f1be98');
    faceGrad.addColorStop(1, '#d99e77');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 98, 118, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cabello moderno estilizado con reflejo de estudio
    const hairGrad = ctx.createLinearGradient(-105, -135, 105, -20);
    hairGrad.addColorStop(0, '#1f2438');
    hairGrad.addColorStop(0.5, '#0f1320');
    hairGrad.addColorStop(1, '#2b1e3b');
    ctx.fillStyle = hairGrad;
    ctx.beginPath();
    ctx.moveTo(-102, -16);
    ctx.quadraticCurveTo(-114, -124, -10, -134);
    ctx.quadraticCurveTo(96, -140, 106, -38);
    ctx.quadraticCurveTo(96, -78, 46, -86);
    ctx.quadraticCurveTo(-10, -94, -56, -72);
    ctx.quadraticCurveTo(-92, -56, -102, -16);
    ctx.closePath();
    ctx.fill();

    // Cejas expresivas sincronizadas con énfasis
    const browLift = isSpeaking ? Math.sin(t * 5.2) * 3.5 : 0;
    ctx.strokeStyle = '#1e1b29';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-58, -34 - browLift); ctx.quadraticCurveTo(-36, -42 - browLift, -14, -34 - browLift);
    ctx.moveTo(14, -34 - browLift); ctx.quadraticCurveTo(36, -42 - browLift, 58, -34 - browLift);
    ctx.stroke();

    // Ojos con parpadeo y brillos de estudio
    if (blink) {
      ctx.strokeStyle = '#1e1b29';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-54, -10); ctx.lineTo(-18, -10);
      ctx.moveTo(18, -10); ctx.lineTo(54, -10);
      ctx.stroke();
    } else {
      for (const ex of [-36, 36]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(ex, -10, 18, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2d1e17';
        ctx.beginPath(); ctx.arc(ex + Math.sin(t * 0.9) * 2, -10, 8.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath(); ctx.arc(ex + Math.sin(t * 0.9) * 2, -10, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ex - 3, -13, 3, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Nariz suave
    ctx.strokeStyle = 'rgba(155, 97, 65, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -6); ctx.quadraticCurveTo(9, 14, 0, 22); ctx.quadraticCurveTo(-7, 24, -10, 20);
    ctx.stroke();

    // Boca animada con lip-sync realista (dientes + cavidad + labios)
    const mouthW = 24 + lipWave * 11;
    const mouthH = 5 + lipWave * 24;
    ctx.save();
    ctx.translate(0, 52);
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(0, 0, mouthW, mouthH, 0, 0, Math.PI * 2);
    ctx.fill();
    if (mouthH > 10) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, -mouthH * 0.42, mouthW * 0.72, Math.min(7, mouthH * 0.36), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#b45353';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, mouthW, mouthH, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // fin cabeza
    ctx.restore();
  }

  // Renderizador de escena independiente según el estilo elegido (12 estilos independientes)
  function drawStyledStandaloneScene(sceneIdx, t, tLocal) {
    const scData = CFG.scenes[sceneIdx] || CFG.scenes[0];
    const enter = clamp(spring(tLocal, 12, 13), 0.75, 1.03);
    const fadeIn = easeOutCubic(seg(tLocal, 0, 0.32));
    const moods = ['problem', 'explain', 'celebrate'];
    const mood = moods[sceneIdx] || 'explain';

    if (CFG.style === 'spokesperson_pro') {
      // Set de estudio profesional con iluminación bokeh cinematográfica + presentador hablando
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, PAL.bgA);
      bg.addColorStop(0.55, PAL.bgB);
      bg.addColorStop(1, PAL.fillMode === 'solid' ? PAL.bgA : '#090d1a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Paneles acústicos de estudio y focos LED de fondo
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      for (let px = 44; px < W; px += 92) {
        drawRoundedRect(px, 120, 62, H - 240, 14);
        ctx.fill();
      }
      // Luz de acento LED vertical izquierda y derecha
      const ledL = ctx.createLinearGradient(0, 200, 0, 1400);
      ledL.addColorStop(0, 'rgba(236,72,153,0)');
      ledL.addColorStop(0.5, PAL.accent);
      ledL.addColorStop(1, 'rgba(236,72,153,0)');
      ctx.fillStyle = ledL;
      ctx.fillRect(28, 220, 8, 1180);

      const ledR = ctx.createLinearGradient(0, 200, 0, 1400);
      ledR.addColorStop(0, 'rgba(56,189,248,0)');
      ledR.addColorStop(0.5, PAL.accent2);
      ledR.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = ledR;
      ctx.fillRect(W - 36, 220, 8, 1180);
      ctx.restore();

      drawFloatingBokeh(t);

      // Badge superior de transmisión / tema
      drawFloatingPill(scData.kicker, 186, tLocal - 0.06, { bgA: PAL.accent, bgB: '#7c3aed' });

      // Tarjeta flotante explicativa del producto arriba (sin tapar al presentador)
      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.translate(W / 2, 505);
      ctx.scale(enter, enter);
      drawRoundedRect(-455, -210, 910, 415, 36);
      const cardBg = ctx.createLinearGradient(-455, -210, 455, 205);
      cardBg.addColorStop(0, 'rgba(15, 23, 42, 0.88)');
      cardBg.addColorStop(1, 'rgba(30, 41, 59, 0.78)');
      ctx.fillStyle = cardBg;
      ctx.shadowColor = 'rgba(0,0,0,0.42)';
      ctx.shadowBlur = 38;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Barra lateral brillante + ícono del punto clave
      ctx.fillStyle = PAL.accent;
      drawRoundedRect(-430, -172, 10, 340, 5);
      ctx.fill();

      const ny = drawFittedTextBlock(scData.headline, -35, -108, 640, 2, 52, 32, '900', '"Montserrat", sans-serif', '#ffffff', 1.15);
      drawFittedTextBlock(scData.body, -35, Math.max(20, ny + 22), 640, 4, 38, 25, '600', '"Plus Jakarta Sans", sans-serif', PAL.soft, 1.28);
      drawAnimatedProp(scData.prop, 355, -4, t, 78, 'vibrant');
      ctx.restore();

      // Presentador en estudio hablando activamente (lip-sync sincronizado con subtítulos)
      const isSpeakingNow = Boolean(CFG.captionChunks.find((c) => t >= c.s && t < c.e)) || (tLocal > 0.15);
      drawStudioSpokesperson(W / 2, 1045, t, isSpeakingNow, sceneIdx);

      // Lower-third broadcast con logo, marca y onda de voz viva
      ctx.save();
      ctx.globalAlpha = fadeIn;
      const ltY = 1318;
      drawRoundedRect(74, ltY, W - 148, 102, 24);
      ctx.fillStyle = 'rgba(9, 13, 26, 0.86)';
      ctx.fill();
      ctx.strokeStyle = PAL.accent;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Indicador "EN VIVO" + ecualizador animado de voz
      ctx.fillStyle = PAL.accent;
      ctx.beginPath(); ctx.arc(114, ltY + 51, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 28px "Montserrat", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText((CFG.endCard.brandName || 'TU MARCA').toUpperCase().slice(0, 22), 140, ltY + 37);
      ctx.fillStyle = PAL.accent2;
      ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(scData.badge || 'EXPLICACIÓN EN DIRECTO', 140, ltY + 70);

      // Barras de onda de voz a la derecha
      for (let b = 0; b < 7; b++) {
        const bh = isSpeakingNow ? 14 + Math.abs(Math.sin(t * 14 + b * 0.9)) * 40 : 10;
        ctx.fillStyle = b % 2 === 0 ? PAL.accent : PAL.accent2;
        drawRoundedRect(W - 220 + b * 17, ltY + 51 - bh / 2, 10, bh, 5);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    if (CFG.style === 'corporate_exec') {
      // Estética ejecutiva corporativa (azul marino + dorado + KPIs animados)
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, PAL.bgA);
      bg.addColorStop(1, PAL.bgB);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Grilla arquitectónica sutil
      ctx.save();
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.08)';
      ctx.lineWidth = 1.5;
      for (let gx = 0; gx <= W; gx += 90) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
      for (let gy = 0; gy <= H; gy += 90) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
      ctx.restore();

      // Encabezado ejecutivo con numeración y línea dorada
      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.fillStyle = PAL.accent;
      ctx.font = '800 28px "Montserrat", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('0' + (sceneIdx + 1) + '  |  ' + scData.kicker, 88, 200);
      ctx.fillRect(88, 226, 160 * easeOutCubic(seg(tLocal, 0, 0.45)), 5);

      // Tarjeta ejecutiva principal
      ctx.save();
      ctx.translate(W / 2, 740);
      ctx.scale(enter, enter);
      drawRoundedRect(-452, -360, 904, 700, 28);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
      ctx.shadowColor = 'rgba(0,0,0,0.4)';
      ctx.shadowBlur = 40;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
      ctx.lineWidth = 3;
      ctx.stroke();

      drawAnimatedProp(scData.prop, 0, -230, t, 88, 'luxury');
      const ny = drawFittedTextBlock(scData.headline, 0, -68, 790, 2, 60, 36, '900', '"Montserrat", sans-serif', '#ffffff', 1.15);
      drawFittedTextBlock(scData.body, 0, Math.max(58, ny + 26), 790, 4, 42, 28, '600', '"Plus Jakarta Sans", sans-serif', PAL.soft, 1.32);

      // Barras ejecutivas KPI animadas en la base
      const barProg = easeOutCubic(seg(tLocal, 0.12, 0.9));
      const metrics = [
        { lbl: 'CALIDAD', val: 0.96 },
        { lbl: 'RESPALDO', val: 0.92 },
        { lbl: 'AGILIDAD', val: 0.98 }
      ];
      metrics.forEach((m, mi) => {
        const bx = -360 + mi * 255;
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        drawRoundedRect(bx, 245, 210, 14, 7);
        ctx.fill();
        ctx.fillStyle = mi === 1 ? PAL.accent2 : PAL.accent;
        drawRoundedRect(bx, 245, Math.max(12, 210 * m.val * barProg), 14, 7);
        ctx.fill();
        ctx.fillStyle = 'rgba(226,232,240,0.85)';
        ctx.font = '700 20px "Montserrat", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(m.lbl, bx, 224);
      });
      ctx.restore();
      ctx.restore();
      return;
    }

    if (CFG.style === 'energetic_promo') {
      // Estallido energético de alto voltaje (rayos, pulso al ritmo, promo impactante)
      const bg = ctx.createRadialGradient(W / 2, H * 0.42, 30, W / 2, H * 0.42, 1120);
      bg.addColorStop(0, PAL.bgB);
      bg.addColorStop(1, PAL.bgA);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Rayos starburst rotatorios detrás del contenido
      ctx.save();
      ctx.translate(W / 2, H * 0.45);
      ctx.rotate(t * 0.35);
      for (let r = 0; r < 16; r++) {
        ctx.rotate((Math.PI * 2) / 16);
        ctx.fillStyle = r % 2 === 0 ? 'rgba(250, 204, 21, 0.08)' : 'rgba(255, 47, 135, 0.09)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-90, -1200);
        ctx.lineTo(90, -1200);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Líneas veloces diagonales
      ctx.save();
      ctx.strokeStyle = PAL.accent2;
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.45;
      for (let s = 0; s < 6; s++) {
        const sy = ((s * 340 + t * 420) % (H + 200)) - 100;
        ctx.beginPath();
        ctx.moveTo(-40, sy);
        ctx.lineTo(240, sy - 90);
        ctx.stroke();
      }
      ctx.restore();

      drawFloatingPill(scData.kicker, 192, tLocal - 0.05, { bgA: PAL.accent2, bgB: PAL.accent, textColor: '#0f172a' });

      const pulse = 1 + Math.sin(t * 11.5) * 0.025;
      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.translate(W / 2, 830);
      ctx.rotate(-0.025 + Math.sin(t * 3.2) * 0.012);
      ctx.scale(enter * pulse, enter * pulse);

      // Sombra neón desplazada
      ctx.fillStyle = PAL.accent2;
      drawRoundedRect(-442, -312, 900, 620, 42);
      ctx.fill();
      ctx.fillStyle = '#0b0917';
      drawRoundedRect(-456, -326, 900, 620, 42);
      ctx.fill();
      ctx.strokeStyle = PAL.accent;
      ctx.lineWidth = 6;
      ctx.stroke();

      drawAnimatedProp(scData.prop, 0, -210, t, 92, 'vibrant');
      const ny = drawFittedTextBlock(scData.headline.toUpperCase(), 0, -48, 800, 2, 68, 38, '900', '"Montserrat", sans-serif', PAL.accent2, 1.1);
      drawFittedTextBlock(scData.body, 0, Math.max(84, ny + 26), 800, 4, 44, 28, '700', '"Plus Jakarta Sans", sans-serif', '#ffffff', 1.28);
      ctx.restore();
      return;
    }

    if (CFG.style === 'gothic_dark') {
      // Estética Gótica Oscura / Dark Luxury (obsidiana, carmesí, arcos góticos, brasas doradas)
      const bg = ctx.createRadialGradient(W / 2, H * 0.36, 40, W / 2, H * 0.45, 1180);
      bg.addColorStop(0, PAL.bgB);
      bg.addColorStop(0.55, '#120710');
      bg.addColorStop(1, PAL.bgA);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Arco gótico ojival arquitectónico + rosetón luminoso de fondo
      ctx.save();
      ctx.strokeStyle = 'rgba(229, 193, 123, 0.34)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(86, H - 180);
      ctx.lineTo(86, 520);
      ctx.quadraticCurveTo(86, 220, W / 2, 130);
      ctx.quadraticCurveTo(W - 86, 220, W - 86, 520);
      ctx.lineTo(W - 86, H - 180);
      ctx.stroke();

      // Arco interior carmesí
      ctx.strokeStyle = 'rgba(185, 28, 28, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(116, H - 200);
      ctx.lineTo(116, 530);
      ctx.quadraticCurveTo(116, 255, W / 2, 168);
      ctx.quadraticCurveTo(W - 116, 255, W - 116, 530);
      ctx.lineTo(W - 116, H - 200);
      ctx.stroke();

      // Rosetón gótico rotatorio sutil arriba
      ctx.save();
      ctx.translate(W / 2, 390);
      ctx.rotate(t * 0.14);
      ctx.strokeStyle = 'rgba(229, 193, 123, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 140, 0, Math.PI * 2); ctx.stroke();
      for (let p = 0; p < 12; p++) {
        ctx.rotate((Math.PI * 2) / 12);
        ctx.beginPath(); ctx.arc(70, 0, 42, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();

      // Brasas doradas y carmesí ascendiendo suavemente
      for (let e = 0; e < 22; e++) {
        const ex = ((e * 173 + 91) % (W - 160)) + 80 + Math.sin(t * 1.8 + e) * 28;
        const ey = ((H - ((t * (45 + (e % 5) * 16) + e * 127) % (H + 80))) + H) % H;
        ctx.fillStyle = e % 3 === 0 ? 'rgba(229,193,123,0.72)' : 'rgba(220,38,38,0.58)';
        ctx.beginPath();
        ctx.arc(ex, ey, 3 + (e % 4) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.fillStyle = PAL.accent2;
      ctx.font = '700 28px "Cinzel", "Playfair Display", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✦   ' + scData.kicker + '   ✦', W / 2, 265);

      ctx.save();
      ctx.translate(W / 2, 875);
      ctx.scale(enter, enter);
      drawRoundedRect(-428, -320, 856, 620, 22);
      ctx.fillStyle = 'rgba(12, 8, 16, 0.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(229, 193, 123, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      drawAnimatedProp(scData.prop, 0, -210, t, 86, 'luxury');
      const ny = drawFittedTextBlock(scData.headline, 0, -52, 760, 2, 62, 36, '800', '"Cinzel", "Playfair Display", serif', '#f8f5f0', 1.18);
      // Ornamento central gótico
      ctx.fillStyle = PAL.accent;
      ctx.fillRect(-110, ny + 4, 220, 4);
      ctx.fillStyle = PAL.accent2;
      ctx.beginPath(); ctx.moveTo(0, ny - 6); ctx.lineTo(12, ny + 6); ctx.lineTo(0, ny + 18); ctx.lineTo(-12, ny + 6); ctx.closePath(); ctx.fill();

      drawFittedTextBlock(scData.body, 0, ny + 76, 760, 4, 42, 27, '600', '"Plus Jakarta Sans", sans-serif', PAL.soft, 1.34);
      ctx.restore();
      ctx.restore();
      return;
    }

    if (CFG.style === 'cyber_futuristic') {
      // Estética Futurista Cyber / Tech HUD con escáner holográfico
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, PAL.bgA);
      bg.addColorStop(1, PAL.bgB);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Escáner láser horizontal en movimiento
      const scanY = (t * 240) % H;
      const scanG = ctx.createLinearGradient(0, scanY - 60, 0, scanY + 60);
      scanG.addColorStop(0, 'rgba(6,182,212,0)');
      scanG.addColorStop(0.5, 'rgba(6,182,212,0.22)');
      scanG.addColorStop(1, 'rgba(6,182,212,0)');
      ctx.fillStyle = scanG;
      ctx.fillRect(0, scanY - 60, W, 120);

      // Retícula giratoria holográfica
      ctx.save();
      ctx.translate(W / 2, 430);
      ctx.rotate(t * 0.65);
      ctx.strokeStyle = 'rgba(6,182,212,0.35)';
      ctx.lineWidth = 3;
      ctx.setLineDash([28, 16]);
      ctx.beginPath(); ctx.arc(0, 0, 150, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      drawFloatingPill('SYS // ' + scData.kicker, 190, tLocal - 0.06, { bgA: PAL.accent, bgB: PAL.accent2, textColor: '#040814' });

      ctx.save();
      ctx.globalAlpha = fadeIn;
      drawAnimatedProp(scData.prop, W / 2, 430, t, 96, 'vibrant');

      ctx.save();
      ctx.translate(W / 2, 955);
      ctx.scale(enter, enter);
      // Panel HUD biselado
      ctx.beginPath();
      ctx.moveTo(-420, -270); ctx.lineTo(445, -270); ctx.lineTo(445, 220);
      ctx.lineTo(400, 270); ctx.lineTo(-445, 270); ctx.lineTo(-445, -220);
      ctx.closePath();
      ctx.fillStyle = 'rgba(6, 14, 30, 0.88)';
      ctx.fill();
      ctx.strokeStyle = PAL.accent;
      ctx.lineWidth = 4;
      ctx.shadowColor = PAL.accent;
      ctx.shadowBlur = 18;
      ctx.stroke();
      ctx.shadowBlur = 0;

      const ny = drawFittedTextBlock(scData.headline.toUpperCase(), 0, -135, 800, 2, 58, 34, '900', '"Montserrat", sans-serif', '#ffffff', 1.15);
      drawFittedTextBlock(scData.body, 0, Math.max(8, ny + 26), 800, 4, 42, 27, '600', '"Plus Jakarta Sans", sans-serif', PAL.soft, 1.32);
      ctx.restore();
      ctx.restore();
      return;
    }

    if (CFG.style === 'organic_lifestyle') {
      // Lifestyle orgánico cálido con formas suaves y tipografía editorial
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, PAL.bgA);
      bg.addColorStop(1, PAL.bgB);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Blobs orgánicos suaves animados
      ctx.save();
      ctx.fillStyle = 'rgba(194, 109, 67, 0.14)';
      ctx.beginPath();
      ctx.ellipse(190 + Math.sin(t) * 24, 340, 250, 190, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(47, 111, 94, 0.12)';
      ctx.beginPath();
      ctx.ellipse(W - 180 + Math.cos(t * 0.9) * 26, 1360, 290, 220, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawFloatingPill(scData.kicker, 195, tLocal - 0.08, { bgA: PAL.accent, bgB: PAL.accent2 });

      ctx.save();
      ctx.globalAlpha = fadeIn;
      drawAnimatedProp(scData.prop, W / 2, 465, t, 108, 'paper');

      ctx.save();
      ctx.translate(W / 2, 975);
      ctx.scale(enter, enter);
      drawRoundedRect(-440, -275, 880, 540, 44);
      ctx.fillStyle = '#fffdfa';
      ctx.shadowColor = 'rgba(74, 58, 42, 0.16)';
      ctx.shadowBlur = 42;
      ctx.shadowOffsetY = 16;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(194, 109, 67, 0.25)';
      ctx.lineWidth = 3;
      ctx.stroke();

      const ny = drawFittedTextBlock(scData.headline, 0, -135, 760, 2, 58, 36, '800', '"Playfair Display", serif', PAL.ink, 1.18);
      drawFittedTextBlock(scData.body, 0, Math.max(12, ny + 28), 760, 4, 42, 28, '600', '"Plus Jakarta Sans", sans-serif', PAL.soft, 1.34);
      ctx.restore();
      ctx.restore();
      return;
    }

    if (CFG.style === 'animation_2d') {
      // Fondo animado 2D con ondas suaves y nubes vectoriales
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, PAL.bgA);
      bg.addColorStop(1, PAL.bgB);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Ondas animadas de fondo
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 60) {
        const y = 1180 + Math.sin(x * 0.006 + t * 2.2) * 44;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      ctx.restore();

      // Badge superior con resorte
      drawFloatingPill(scData.kicker, 195, tLocal - 0.08, { bgA: PAL.accent, bgB: '#f97316' });

      // Escenario central animado: personaje 2D + prop vectorial animado
      ctx.save();
      ctx.globalAlpha = fadeIn;
      drawAnimatedCharacter(315, 620, t, mood, 'cartoon');
      drawAnimatedProp(scData.prop, 755, 580, t, 126, 'vibrant');

      // Tarjeta explicativa animada con borde cartoon
      ctx.save();
      ctx.translate(W / 2, 1080);
      ctx.scale(enter, enter);
      drawRoundedRect(-445, -230, 890, 445, 42);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
      ctx.shadowColor = 'rgba(0,0,0,0.38)';
      ctx.shadowBlur = 36;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = PAL.accent2;
      ctx.lineWidth = 5;
      ctx.stroke();

      const nextY = drawFittedTextBlock(scData.headline, 0, -110, 780, 2, 58, 36, '900', '"Fredoka", "Montserrat", sans-serif', PAL.accent2, 1.16);
      drawFittedTextBlock(scData.body, 0, Math.max(20, nextY + 20), 780, 4, 44, 28, '700', '"Plus Jakarta Sans", sans-serif', '#ffffff', 1.30);
      ctx.restore();
      ctx.restore();
      return;
    }

    if (CFG.style === 'paper_cut') {
      // Capas artesanales de papel recortado con sombras reales
      ctx.fillStyle = PAL.bgA;
      ctx.fillRect(0, 0, W, H);

      // 3 capas onduladas de papel recortado con profundidad
      const layers = [
        { y: 310, col: '#f3e5d0', amp: 32, ph: 0.4 },
        { y: 1260, col: '#e7d2b5', amp: 38, ph: 1.9 },
        { y: 1580, col: '#d9bc94', amp: 28, ph: 3.1 }
      ];
      for (const ly of layers) {
        ctx.save();
        ctx.shadowColor = 'rgba(68, 40, 18, 0.22)';
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = -8;
        ctx.fillStyle = ly.col;
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 60) {
          ctx.lineTo(x, ly.y + Math.sin(x * 0.0055 + t * 1.1 + ly.ph) * ly.amp);
        }
        ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
        ctx.restore();
      }

      // Cinta superior roja/dorada recortada
      drawFloatingPill(scData.kicker, 195, tLocal - 0.08, { bgA: PAL.accent, bgB: PAL.accent2 });

      // Sello artesanal animado arriba + tarjeta de papel principal
      ctx.save();
      ctx.globalAlpha = fadeIn;
      drawAnimatedProp(scData.prop, W / 2, 470, t, 118, 'paper');

      ctx.save();
      ctx.translate(W / 2, 980);
      ctx.rotate(Math.sin(t * 0.9) * 0.015);
      ctx.scale(enter, enter);
      drawRoundedRect(-440, -280, 880, 540, 26);
      ctx.fillStyle = '#fffdf8';
      ctx.shadowColor = 'rgba(41, 27, 15, 0.25)';
      ctx.shadowBlur = 38;
      ctx.shadowOffsetY = 18;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#d6c3a5';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Cinta adhesiva decorativa superior
      ctx.fillStyle = 'rgba(217, 119, 6, 0.28)';
      ctx.fillRect(-110, -304, 220, 44);

      const nextY = drawFittedTextBlock(scData.headline, 0, -145, 760, 2, 58, 36, '800', '"Playfair Display", "Montserrat", serif', '#1c1917', 1.18);
      // Separador artesanal
      ctx.fillStyle = PAL.accent;
      ctx.fillRect(-70, nextY - 8, 140, 6);
      drawFittedTextBlock(scData.body, 0, nextY + 54, 760, 4, 42, 28, '600', '"Plus Jakarta Sans", sans-serif', '#44403c', 1.32);

      // Etiqueta inferior de paso/precio
      if (scData.badge) {
        drawRoundedRect(-220, 168, 440, 64, 32);
        ctx.fillStyle = PAL.accent;
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 28px "Montserrat", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(scData.badge, 0, 200);
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    if (CFG.style === 'kinetic_neon') {
      // Fondo oscuro synthwave + grilla 3D + ondas neón animadas
      const bg = ctx.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H * 0.42, 1080);
      bg.addColorStop(0, PAL.bgB);
      bg.addColorStop(1, PAL.bgA);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Ondas neón al ritmo de 104 BPM (parte superior sin cruzar el titular)
      const pulse = 1 + Math.sin(t * 10.89) * 0.14;
      ctx.save();
      for (let w = 0; w < 3; w++) {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 24) {
          const y = 365 + w * 40 + Math.sin(x * 0.011 + t * (4 + w)) * (44 * pulse);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = w === 0 ? PAL.accent : (w === 1 ? PAL.accent2 : '#a855f7');
        ctx.lineWidth = 6;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 22;
        ctx.stroke();
      }
      ctx.restore();

      drawFloatingPill(scData.kicker, 196, tLocal - 0.06, { bgA: PAL.accent, bgB: '#6366f1' });

      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.translate(W / 2, 880);
      ctx.scale(enter, enter);
      // Titular cinético gigante neón
      const ny = drawFittedTextBlock(scData.headline.toUpperCase(), 0, -180, 920, 3, 86, 46, '900', '"Montserrat", sans-serif', '#ffffff', 1.08);
      // Línea neón brillante
      const lg = ctx.createLinearGradient(-220, 0, 220, 0);
      lg.addColorStop(0, PAL.accent);
      lg.addColorStop(1, PAL.accent2);
      ctx.fillStyle = lg;
      ctx.fillRect(-200, ny + 8, 400, 8);
      // Cuerpo limpio de alto contraste
      drawFittedTextBlock(scData.body, 0, ny + 84, 880, 4, 46, 30, '700', '"Plus Jakarta Sans", sans-serif', 'rgba(241,245,249,0.96)', 1.32);
      ctx.restore();

      drawAnimatedProp(scData.prop, W / 2, 1280, t, 88, 'vibrant');
      return;
    }

    if (CFG.style === 'stick_story') {
      // Fondo cuaderno limpio + personaje Stick Story expresivo + tarjeta dorada de paso
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, PAL.bgA);
      bg.addColorStop(1, PAL.bgB);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Puntos suaves de cuaderno
      ctx.fillStyle = 'rgba(17,24,39,0.08)';
      for (let gx = 60; gx < W; gx += 64) {
        for (let gy = 140; gy < H - 140; gy += 64) {
          ctx.beginPath(); ctx.arc(gx, gy, 3, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Tarjeta dorada numerada de paso (firma de Stick Story)
      drawFloatingPill('PASO 0' + (sceneIdx + 1) + ' · ' + scData.kicker, 196, tLocal - 0.08, { bgA: '#f59e0b', bgB: '#ea580c' });

      // Personaje Stick Story + burbuja de ícono
      ctx.save();
      ctx.globalAlpha = fadeIn;
      drawAnimatedCharacter(310, 620, t, mood, 'stick');
      drawAnimatedProp(scData.prop, 750, 560, t, 118, 'paper');

      // Tarjeta de historia con sombra sólida estilo cómic limpio
      ctx.save();
      ctx.translate(W / 2, 1070);
      ctx.scale(enter, enter);
      ctx.fillStyle = '#111827';
      drawRoundedRect(-426, -214, 880, 455, 34);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(-440, -230, 880, 455, 34);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 7;
      ctx.stroke();

      const ny = drawFittedTextBlock(scData.headline, 0, -110, 770, 2, 56, 36, '900', '"Montserrat", sans-serif', '#111827', 1.18);
      drawFittedTextBlock(scData.body, 0, Math.max(22, ny + 24), 770, 4, 42, 28, '700', '"Plus Jakarta Sans", sans-serif', '#374151', 1.30);
      ctx.restore();
      ctx.restore();
      return;
    }

    // minimal_luxury (Editorial de revista elegante)
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, PAL.bgA);
    bg.addColorStop(1, PAL.bgB);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Marco fino geométrico dorado animado
    const lineProg = easeOutCubic(seg(tLocal, 0, 0.5));
    ctx.save();
    ctx.strokeStyle = PAL.accent;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.65 * lineProg;
    ctx.strokeRect(56, 130, W - 112, H - 260);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = fadeIn;
    ctx.fillStyle = PAL.accent;
    ctx.font = '700 28px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('0' + (sceneIdx + 1) + '  ·  ' + scData.kicker, W / 2, 240);

    drawAnimatedProp(scData.prop, W / 2, 480, t, 102, 'luxury');

    ctx.save();
    ctx.translate(W / 2, 920);
    ctx.scale(enter, enter);
    const ny = drawFittedTextBlock(scData.headline, 0, -130, 840, 3, 70, 40, '800', '"Playfair Display", serif', '#ffffff', 1.15);
    ctx.fillStyle = PAL.accent;
    ctx.fillRect(-90, ny - 4, 180, 3);
    drawFittedTextBlock(scData.body, 0, ny + 68, 820, 4, 44, 28, '600', '"Plus Jakarta Sans", sans-serif', PAL.soft, 1.36);
    ctx.restore();
    ctx.restore();
  }

  function drawEndCard(tLocal) {
    const ec = CFG.endCard;
    const enter = easeOutCubic(seg(tLocal, 0, 0.5));
    ctx.save();

    if (CFG.style === 'flyer_sync' && imgs[0]) {
      drawCoverImage(imgs[0], 1.12 + tLocal * 0.015, 0, 0, 1);
      const shade = ctx.createLinearGradient(0, 0, 0, H);
      shade.addColorStop(0, 'rgba(7, 10, 24, ' + (0.84 * enter).toFixed(3) + ')');
      shade.addColorStop(1, 'rgba(7, 10, 24, ' + (0.95 * enter).toFixed(3) + ')');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, W, H);
    } else {
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#0a0d1a');
      bg.addColorStop(1, '#1c1033');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
    }

    const aura = ctx.createRadialGradient(W / 2, H * 0.48, 30, W / 2, H * 0.48, 520);
    aura.addColorStop(0, 'rgba(236, 72, 153, ' + (0.38 * enter).toFixed(3) + ')');
    aura.addColorStop(0.55, 'rgba(99, 102, 241, ' + (0.20 * enter).toFixed(3) + ')');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);

    const cardSc = clamp(spring(tLocal - 0.05, 12, 13), 0.72, 1.04);
    ctx.translate(W / 2, H * 0.48);
    ctx.scale(cardSc, cardSc);
    ctx.globalAlpha = enter;

    const cw = 900, ch = 980;
    drawRoundedRect(-cw / 2, -ch / 2, cw, ch, 48);
    const cg = ctx.createLinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2);
    cg.addColorStop(0, 'rgba(255,255,255,0.14)');
    cg.addColorStop(1, 'rgba(255,255,255,0.05)');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 3;
    ctx.stroke();

    let curY = -ch / 2 + 100;
    if (logoImg) {
      const ls = 128;
      ctx.save();
      drawRoundedRect(-ls / 2, curY - ls / 2, ls, ls, 28);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fill();
      ctx.clip();
      const lr = Math.min((ls - 18) / (logoImg.naturalWidth || ls), (ls - 18) / (logoImg.naturalHeight || ls));
      const lw = (logoImg.naturalWidth || ls) * lr;
      const lh = (logoImg.naturalHeight || ls) * lr;
      ctx.drawImage(logoImg, -lw / 2, curY - lh / 2, lw, lh);
      ctx.restore();
      curY += 118;
    }

    ctx.fillStyle = '#f9a8d4';
    ctx.font = '800 32px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ec.brandName.toUpperCase(), 0, curY);
    curY += 74;

    const maxTitleW = cw - 170;
    curY = drawFittedTextBlock(ec.productName, 0, curY, maxTitleW, 3, 60, 32, '900', '"Montserrat", sans-serif', '#ffffff', 1.18);

    if (ec.price) {
      curY += 18;
      ctx.fillStyle = PAL.accent2;
      let prFs = 58;
      ctx.font = '900 ' + prFs + 'px "Montserrat", sans-serif';
      while (prFs > 32 && ctx.measureText(ec.price).width > cw - 140) {
        prFs -= 3;
        ctx.font = '900 ' + prFs + 'px "Montserrat", sans-serif';
      }
      ctx.fillText(ec.price, 0, curY);
      curY += prFs * 1.2;
    } else {
      curY += 32;
    }

    const pulse = 1 + Math.sin(tLocal * 5.2) * 0.035;
    const btnW = 620, btnH = 112;
    const btnY = Math.min(ch / 2 - 205, Math.max(curY + 46, 140));
    ctx.save();
    ctx.translate(0, btnY);
    ctx.scale(pulse, pulse);
    drawRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 56);
    const bg = ctx.createLinearGradient(-btnW / 2, 0, btnW / 2, 0);
    bg.addColorStop(0, PAL.accent);
    bg.addColorStop(1, '#f97316');
    ctx.fillStyle = bg;
    ctx.shadowColor = 'rgba(236, 72, 153, 0.55)';
    ctx.shadowBlur = 32;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 38px "Montserrat", sans-serif';
    ctx.fillText(ec.ctaLabel, 0, 2);
    ctx.restore();

    const contact = [ec.website, ec.whatsapp].filter(Boolean).join('  ·  ');
    if (contact) {
      let cFs = 32;
      ctx.font = '700 ' + cFs + 'px "Plus Jakarta Sans", sans-serif';
      while (cFs > 22 && ctx.measureText(contact).width > cw - 110) {
        cFs -= 2;
        ctx.font = '700 ' + cFs + 'px "Plus Jakarta Sans", sans-serif';
      }
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.fillText(contact, 0, ch / 2 - 74);
    }

    ctx.restore();
  }

  function drawScene(t) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#090b14';
    ctx.fillRect(0, 0, W, H);

    if (CFG.style === 'flyer_sync') {
      const s0 = imgs[0];
      const s1 = imgs[1] || imgs[0];
      const s2 = imgs[2] || imgs[1] || imgs[0];
      if (t < T1 + 0.25) {
        const u = seg(t, 0, T1 + 0.25);
        const trans1 = easeInOutCubic(seg(t, T1 - 0.2, T1 + 0.25));
        drawCoverImage(s0, lerp(1.01, 1.10, u), lerp(0, -18, u) - trans1 * W * 0.35, lerp(0, -14, u), 1 - trans1 * 0.4);
        if (trans1 > 0) {
          ctx.save();
          ctx.translate((1 - trans1) * W, 0);
          drawCoverImage(s1, lerp(1.10, 1.07, trans1), 0, 0, 1);
          ctx.restore();
        }
        if (t < T1 - 0.25) {
          drawFloatingPill(CFG.scenes[0]?.kicker || 'DESTACADO HOY', 196, t - 0.14, { bgA: PAL.accent, bgB: '#7c3aed' });
        }
      } else if (t < T2 + 0.25) {
        const u = seg(t, T1, T2 + 0.25);
        const trans2 = easeInOutCubic(seg(t, T2 - 0.2, T2 + 0.25));
        drawCoverImage(s1, lerp(1.09, 1.01, u) + trans2 * 0.08, lerp(16, -12, u), lerp(-12, 12, u), 1 - trans2);
        if (trans2 > 0) drawCoverImage(s2, lerp(1.14, 1.03, trans2), 0, 0, trans2);
        if (CFG.endCard.price && t >= T1 + 0.30 && t < T2 - 0.25) {
          drawFloatingPill('VALOR: ' + CFG.endCard.price, 196, t - (T1 + 0.30), { bgA: '#f97316', bgB: '#e11d48' });
        }
      } else if (t < T3 + 0.25) {
        const u = seg(t, T2, T3 + 0.25);
        drawCoverImage(s2, lerp(1.03, 1.11, u), lerp(-14, 14, u), lerp(14, -18, u), 1);
        if (t >= T3 - 0.2) drawEndCard(t - (T3 - 0.2));
      } else {
        drawEndCard(t - (T3 - 0.2));
      }
      drawFloatingBokeh(t);
    } else {
      // Estilos 100% independientes del flyer (animation_2d, paper_cut, kinetic_neon, stick_story, minimal_luxury)
      if (t < T1) {
        drawStyledStandaloneScene(0, t, t);
      } else if (t < T2) {
        drawStyledStandaloneScene(1, t, t - T1);
      } else if (t < T3) {
        drawStyledStandaloneScene(2, t, t - T2);
      } else {
        drawEndCard(t - T3);
      }
      if (CFG.style === 'kinetic_neon' || CFG.style === 'minimal_luxury') {
        drawFloatingBokeh(t);
      }
    }

    if (t < T3 - 0.15) {
      drawProductPhotoBadge(t);
      drawKineticCaptions(t);
    }
    drawTopProgressBar(t);
  }

  window.__TRIMIX_REEL_READY__ = false;
  window.__TRIMIX_REEL__ = {
    frame(t, q = 0.88) {
      drawScene(Number(t || 0));
      return cv.toDataURL('image/jpeg', q);
    }
  };

  Promise.all([
    Promise.all((CFG.storyDataUris || []).map(loadImg)),
    loadImg(CFG.logoDataUri),
    loadImg(CFG.productImageDataUri),
    document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve()
  ]).then(([loadedStories, loadedLogo, loadedProd]) => {
    for (const im of loadedStories) imgs.push(im);
    logoImg = loadedLogo;
    productImg = loadedProd;
    drawScene(0);
    window.__TRIMIX_REEL_READY__ = true;
  });
})();
</script>
</body>
</html>`;
}

/**
 * Renderiza el Video Reel MP4 vertical 1080×1920 a 30fps respetando el estilo y prompt del cliente.
 */
async function renderProReelMp4({
  page = null,
  storyPaths = [],
  mp4Path,
  ffmpegBin = 'ffmpeg',
  brand = {},
  featuredProduct = null,
  productOfTheDay = null,
  feedTopic = null,
  storyTopics = [],
  logoDataUri = '',
  productImageDataUri = '',
  colorPaletteVariation = null,
  reelConfig = null,
  customReelCopy = null,
  fps = 30,
  onProgress = () => {}
}) {
  const cfg = sanitizeReelConfig(reelConfig || brand?.reelConfig || {});
  const storyboard = await buildReelStoryboard({
    brand,
    productOfTheDay,
    featuredProduct,
    feedTopic,
    storyTopics,
    reelConfig: cfg,
    colorPaletteVariation,
    allowAi: Boolean(page) && !(customReelCopy && Array.isArray(customReelCopy.scenes) && customReelCopy.scenes.length)
  });

  if (customReelCopy && typeof customReelCopy === 'object') {
    if (Array.isArray(customReelCopy.scenes) && Array.isArray(storyboard.scenes)) {
      storyboard.scenes = storyboard.scenes.map((sc, idx) => {
        const ov = customReelCopy.scenes[idx];
        if (!ov || typeof ov !== 'object') return sc;
        const nextHeadline = typeof ov.headline === 'string' && ov.headline.trim() ? ov.headline.trim() : sc.headline;
        const nextBody = typeof ov.body === 'string' ? ov.body.trim() : sc.body;
        const nextCaption = typeof ov.captionText === 'string' && ov.captionText.trim()
          ? ov.captionText.trim()
          : (typeof ov.headline === 'string' && ov.headline.trim() ? ov.headline.trim() : sc.captionText);
        return {
          ...sc,
          kicker: typeof ov.kicker === 'string' && ov.kicker.trim() ? ov.kicker.trim().toUpperCase() : sc.kicker,
          headline: nextHeadline,
          body: nextBody,
          badge: typeof ov.badge === 'string' && ov.badge.trim() ? ov.badge.trim().toUpperCase() : sc.badge,
          captionText: nextCaption
        };
      });
    }
    if (storyboard.endCard) {
      if (typeof customReelCopy.ctaLabel === 'string' && customReelCopy.ctaLabel.trim()) {
        storyboard.endCard.ctaLabel = customReelCopy.ctaLabel.trim().toUpperCase();
      }
      if (typeof customReelCopy.note === 'string') {
        storyboard.endCard.note = customReelCopy.note.trim();
      }
    }
  }

  const durationSec = Number(cfg.durationSec || storyboard.durationSec || 12.0);
  storyboard.durationSec = durationSec;
  const T1 = durationSec * 0.27;
  const T2 = durationSec * 0.54;
  const T3 = durationSec * 0.78;

  const outDir = path.dirname(mp4Path);
  const wavPath = path.join(outDir, `_reel_audio_${Date.now()}.wav`);

  const useSilent = cfg.audioMode === 'silent';
  if (!useSilent) {
    const cues = cfg.audioMode === 'lofi_chill' || cfg.audioMode === 'music_soft'
      ? [
          { t: Math.max(0.2, T1 - 0.15), type: 'whoosh', dur: 0.36, gain: 0.55 },
          { t: Math.max(0.2, T2 - 0.15), type: 'whoosh', dur: 0.36, gain: 0.55 },
          { t: Math.max(0.2, T3 - 0.1), type: 'sparkle', dur: 0.9, gain: 0.65 }
        ]
      : [
          { t: 0.20, type: 'pop', gain: 0.85, pan: -0.1 },
          { t: Math.max(0.2, T1 - 0.18), type: 'whoosh', dur: 0.38, gain: 0.9 },
          { t: T1 + 0.32, type: 'pop', gain: 0.85, pan: 0.12 },
          { t: Math.max(0.2, T2 - 0.18), type: 'whoosh', dur: 0.36, gain: 0.9 },
          { t: Math.max(0.2, T3 - 0.18), type: 'whoosh', dur: 0.36, gain: 0.85 },
          { t: T3 + 0.08, type: 'sparkle', dur: 1.0, gain: 0.95 }
        ];
    generateProceduralReelAudioWav(wavPath, { durationSec, musicStyle: cfg.audioMode, cues });
  }

  try {
    if (page) {
      const captionChunks = [
        ...buildKineticCaptionChunks(storyboard.scenes[0]?.captionText || '', 0.22, T1 - 0.25),
        ...buildKineticCaptionChunks(storyboard.scenes[1]?.captionText || '', T1 + 0.25, T2 - 0.25),
        ...buildKineticCaptionChunks(storyboard.scenes[2]?.captionText || '', T2 + 0.25, T3 - 0.25)
      ];

      const s0 = storyPaths[0] || '';
      const s1 = storyPaths[1] || s0;
      const s2 = storyPaths[2] || s1 || s0;
      const storyDataUris = cfg.style === 'flyer_sync'
        ? [fileToDataUri(s0), fileToDataUri(s1), fileToDataUri(s2)]
        : [];

      const isCinema3d = cfg.style === 'cinema_3d';
      if (isCinema3d) {
        await attachOfflineThreeRoute(page);
      }

      const html = isCinema3d
        ? buildCinema3dReelHtml({
            logoDataUri,
            storyboard,
            captionChunks
          })
        : buildReelStudioHtml({
            storyDataUris,
            logoDataUri,
            productImageDataUri,
            storyboard,
            captionChunks
          });

      await page.setViewportSize({ width: 1080, height: 1920 });
      await page.setContent(html, { waitUntil: 'networkidle', timeout: 25000 }).catch(async () => {
        await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 25000 });
      });
      await page.waitForFunction(() => window.__TRIMIX_REEL_READY__ === true, { timeout: 15000 }).catch(() => {});

      const totalFrames = Math.round(durationSec * fps);
      const audioInputs = useSilent
        ? ['-f', 'lavfi', '-t', String(durationSec), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100']
        : ['-i', wavPath];

      const ffArgs = [
        '-v', 'error', '-y',
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-framerate', String(fps),
        '-i', '-',
        ...audioInputs,
        '-map', '0:v',
        '-map', '1:a',
        '-c:v', 'libx264',
        '-profile:v', 'high',
        '-level', '4.1',
        '-preset', 'veryfast',
        '-crf', '19',
        '-pix_fmt', 'yuv420p',
        '-r', String(fps),
        '-c:a', 'aac',
        '-b:a', '192k',
        '-ar', '44100',
        '-ac', '2',
        '-movflags', '+faststart',
        '-shortest',
        mp4Path
      ];

      await new Promise((resolve, reject) => {
        const ff = spawn(ffmpegBin, ffArgs, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
        let stderrBuf = '';
        ff.stderr.on('data', (chunk) => { stderrBuf += chunk.toString(); });
        ff.on('error', reject);
        ff.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`ffmpeg reel pipe exited ${code}: ${stderrBuf.slice(0, 300)}`));
        });

        (async () => {
          try {
            const BATCH = 12;
            for (let f = 0; f < totalFrames; f += BATCH) {
              const count = Math.min(BATCH, totalFrames - f);
              const times = [];
              for (let k = 0; k < count; k++) times.push((f + k) / fps);
              const b64List = await page.evaluate((ts) => ts.map((t) => {
                const uri = window.__TRIMIX_REEL__.frame(t, 0.88);
                return uri.slice(uri.indexOf(',') + 1);
              }), times);
              for (const b64 of b64List) {
                const buf = Buffer.from(b64, 'base64');
                if (!ff.stdin.write(buf)) {
                  await new Promise((r) => ff.stdin.once('drain', r));
                }
              }
              if (f % 120 === 0 && f > 0) {
                onProgress(`Renderizando Video Reel (${Math.round((f / totalFrames) * 100)}%)...`);
              }
            }
            ff.stdin.end();
          } catch (pipeErr) {
            try { ff.kill('SIGKILL'); } catch {}
            reject(pipeErr);
          }
        })();
      });

      return {
        mp4Path,
        durationSec,
        fps,
        style: cfg.style,
        audioMode: cfg.audioMode,
        prompt: cfg.prompt,
        engine: isCinema3d ? 'trimix_cinema_3d_threejs_30fps' : 'trimix_pro_reel_canvas_30fps',
        hasAudio: !useSilent
      };
    }

    // Fallback FFmpeg rápido (respeta exactamente durationSec)
    if (!storyPaths.length) return null;
    const s0 = storyPaths[0];
    const s1 = storyPaths[1] || s0;
    const s2 = storyPaths[2] || s1 || s0;
    const xfDur = 0.45;
    const segDur = Math.max(2.2, Math.round(((durationSec + xfDur * 2) / 3) * 100) / 100);
    const off1 = Math.max(1.2, Math.round((segDur - xfDur) * 100) / 100);
    const off2 = Math.max(2.4, Math.round((segDur * 2 - xfDur * 2) * 100) / 100);
    const audioInputs = useSilent
      ? ['-f', 'lavfi', '-t', String(durationSec), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100']
      : ['-i', wavPath];

    await new Promise((resolve, reject) => {
      const args = [
        '-v', 'error', '-y',
        '-loop', '1', '-t', String(segDur), '-i', s0,
        '-loop', '1', '-t', String(segDur), '-i', s1,
        '-loop', '1', '-t', String(segDur), '-i', s2,
        ...audioInputs,
        '-filter_complex',
        '[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[v0];' +
        '[1:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[v1];' +
        '[2:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[v2];' +
        `[v0][v1]xfade=transition=slideleft:duration=${xfDur}:offset=${off1}[v01];` +
        `[v01][v2]xfade=transition=smoothup:duration=${xfDur}:offset=${off2}[v]`,
        '-map', '[v]',
        '-map', '3:a',
        '-t', String(durationSec),
        '-c:v', 'libx264',
        '-profile:v', 'high',
        '-pix_fmt', 'yuv420p',
        '-r', '30',
        '-crf', '20',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-movflags', '+faststart',
        '-shortest',
        mp4Path
      ];
      const ff = spawn(ffmpegBin, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
      let errStr = '';
      ff.stderr.on('data', (c) => { errStr += c.toString(); });
      ff.on('error', reject);
      ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg fallback exited ${code}: ${errStr}`))));
    });
    return { mp4Path, durationSec, fps: 30, style: cfg.style, audioMode: cfg.audioMode, prompt: cfg.prompt, engine: 'trimix_ffmpeg_xfade_audio', hasAudio: !useSilent };
  } finally {
    if (fs.existsSync(wavPath)) {
      try { fs.unlinkSync(wavPath); } catch {}
    }
  }
}

module.exports = {
  buildKineticCaptionChunks,
  buildReelStudioHtml,
  renderProReelMp4
};
