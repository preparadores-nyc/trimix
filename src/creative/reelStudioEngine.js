'use strict';

/**
 * Motor Trimix Pro Reels Studio (100% Gratis · 30fps · 1080×1920 H.264 + AAC 192k)
 * Integra las mejores prácticas de las skills instaladas en Antigravity:
 *   1) `ai-antigravity-video-skill`: captura frame-exacta a 30fps desde Canvas en Chromium headless
 *      conectada por pipe directo a FFmpeg (`image2pipe`), subtítulos cinéticos palabra por palabra
 *      con palabra destacada en color acento, y banda sonora procedural + SFX.
 *   2) `remotion-best-practices`: física de resortes amortiguados (`spring`), zonas seguras de
 *      Instagram/Facebook Reels (margen superior >= 160px, inferior <= 1600px) y cortes dinámicos.
 *   3) `ffmpeg-video-editing`: codificación broadcast H.264 High Profile CRF 19 + AAC 192k + faststart.
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { generateProceduralReelAudioWav } = require('./reelAudioSynth');
const { cleanPublicWebsite, cleanPublicWhatsapp, stripEmojis } = require('./templateUtils');

function fileToDataUri(filePath, mime = 'image/jpeg') {
  if (!filePath || !fs.existsSync(filePath)) return '';
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:${mime};base64,${b64}`;
}

/**
 * Divide una frase en bloques cortos de 2–3 palabras estilo Reels virales
 * (destacando automáticamente la palabra de mayor impacto en color acento).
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
    // Jamás dejar una preposición o artículo suelto al final de un bloque cinético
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

/**
 * Construye el HTML determinístico con motor de animación Canvas 1080×1920 a 30fps.
 * Expone `window.__TRIMIX_REEL__.frame(t)` que dibuja el cuadro exacto en el instante `t` (segundos)
 * y devuelve un JPEG dataURL listo para enviar por pipe a FFmpeg.
 */
function buildReelStudioHtml({
  storyDataUris,
  logoDataUri,
  brandName,
  productName,
  price,
  hookLabel,
  ctaLabel,
  website,
  whatsapp,
  captionChunks,
  accentHex = '#ff2f87',
  accent2Hex = '#fbbf24',
  durationSec = 12.0
}) {
  const payload = {
    storyDataUris,
    logoDataUri: logoDataUri || '',
    brandName: stripEmojis(brandName || 'Tu Marca'),
    productName: stripEmojis(productName || brandName || 'Servicio Destacado'),
    price: stripEmojis(price || ''),
    hookLabel: stripEmojis(hookLabel || 'DESTACADO HOY').toUpperCase(),
    ctaLabel: stripEmojis(ctaLabel || 'SOLICITAR AHORA').toUpperCase(),
    website: stripEmojis(website || ''),
    whatsapp: stripEmojis(whatsapp || ''),
    captionChunks,
    accentHex,
    accent2Hex,
    durationSec
  };

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800;900&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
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

  // Utilidades de física y easing (Remotion spring + ai-antigravity-video-skill eob)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (t, a, b) => clamp((t - a) / Math.max(0.0001, b - a), 0, 1);
  const easeOutCubic = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const easeInOutCubic = (x) => {
    const t = clamp(x, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  // Resorte amortiguado estilo Remotion (damping=12, stiffness=180)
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

  // Partículas bokeh suaves determinísticas
  const orbs = Array.from({ length: 18 }, (_, i) => ({
    x: ((i * 239 + 97) % 1020) + 30,
    y: ((i * 419 + 131) % 1780) + 70,
    r: 18 + (i % 5) * 14,
    speedY: 16 + (i % 4) * 11,
    speedX: ((i % 2 === 0 ? 1 : -1) * (5 + (i % 3) * 4)),
    phase: i * 0.9,
    alpha: 0.08 + (i % 4) * 0.03
  }));

  function drawCoverImage(im, zoom, panX, panY, alpha = 1) {
    if (!im) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const iw = im.naturalWidth || W;
    const ih = im.naturalHeight || H;
    const baseScale = Math.max(W / iw, H / ih) * zoom;
    const dw = iw * baseScale;
    const dh = ih * baseScale;
    const dx = (W - dw) / 2 + panX;
    const dy = (H - dh) / 2 + panY;
    ctx.drawImage(im, dx, dy, dw, dh);
    ctx.restore();
  }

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

  function drawTopProgressBar(t) {
    const p = clamp(t / CFG.durationSec, 0, 1);
    const barX = 48, barY = 58, barW = W - 96, barH = 10;
    ctx.save();
    drawRoundedRect(barX, barY, barW, barH, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fill();

    const fillW = Math.max(12, barW * p);
    const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    g.addColorStop(0, CFG.accentHex);
    g.addColorStop(0.55, '#a855f7');
    g.addColorStop(1, CFG.accent2Hex);
    drawRoundedRect(barX, barY, fillW, barH, 5);
    ctx.fillStyle = g;
    ctx.shadowColor = CFG.accentHex;
    ctx.shadowBlur = 16;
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

  function drawFloatingPill(text, yCenter, tLocal, { bgA = CFG.accentHex, bgB = '#7c3aed', textColor = '#ffffff' } = {}) {
    if (!text || tLocal < 0) return;
    const sc = clamp(spring(tLocal, 11, 14), 0, 1.15);
    if (sc <= 0.02) return;
    ctx.save();
    ctx.font = '900 32px "Montserrat", sans-serif';
    const maxW = 860;
    let fs = 32;
    while (fs > 20 && ctx.measureText(text).width > maxW - 68) {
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
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.62)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Destello diagonal animado
    const sweep = ((tLocal * 0.75) % 1.8) - 0.4;
    if (sweep > 0 && sweep < 1) {
      ctx.save();
      drawRoundedRect(-pw / 2, -ph / 2, pw, ph, ph / 2);
      ctx.clip();
      const sx = lerp(-pw * 0.7, pw * 0.7, sweep);
      const sg = ctx.createLinearGradient(sx - 50, -ph, sx + 50, ph);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.34)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
      ctx.restore();
    }

    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 2);
    ctx.restore();
  }

  // Subtítulos cinéticos palabra por palabra (estilo ai-antigravity-video-skill/captions.js en zona segura Reels)
  function drawKineticCaptions(t) {
    const cap = CFG.captionChunks.find((c) => t >= c.s && t < c.e);
    if (!cap || !cap.words || !cap.words.length) return;
    const lt = t - cap.s;
    const fadeOut = 1 - seg(t, cap.e - 0.14, cap.e);
    const popSc = lt < 0.26 ? clamp(spring(lt, 10, 16), 0.4, 1.12) : 1;

    ctx.save();
    ctx.globalAlpha = clamp(fadeOut, 0, 1);
    const baseSize = 74;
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

    // Gradiente oscuro sutil detrás del subtítulo para 100% contraste sobre cualquier plantilla
    const capY = 1525; // Zona segura Reels (arriba de los 300px inferiores)
    const bgH = lines.length * baseSize * fit + 68;
    const bgGrad = ctx.createRadialGradient(W / 2, capY, 40, W / 2, capY, 540);
    bgGrad.addColorStop(0, 'rgba(6, 9, 20, 0.72)');
    bgGrad.addColorStop(0.7, 'rgba(6, 9, 20, 0.36)');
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
        ctx.fillStyle = w.hi ? CFG.accent2Hex : '#ffffff';
        ctx.fillText(w.txt, x, y);
        x += w.w + sp;
      }
    });
    ctx.restore();
  }

  function wrapLines(text, maxWidth, fontStr) {
    ctx.font = fontStr;
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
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

  function drawEndCard(tLocal) {
    const enter = easeOutCubic(seg(tLocal, 0, 0.55));
    // Fondo cinematográfico oscuro con destello de marca
    ctx.save();
    drawCoverImage(imgs[0], 1.12 + tLocal * 0.015, 0, 0, 1);
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, 'rgba(7, 10, 24, ' + (0.82 * enter).toFixed(3) + ')');
    shade.addColorStop(0.5, 'rgba(12, 16, 36, ' + (0.90 * enter).toFixed(3) + ')');
    shade.addColorStop(1, 'rgba(7, 10, 24, ' + (0.94 * enter).toFixed(3) + ')');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);

    // Aura radial neón detrás de la tarjeta central
    const aura = ctx.createRadialGradient(W / 2, H * 0.48, 30, W / 2, H * 0.48, 520);
    aura.addColorStop(0, 'rgba(236, 72, 153, ' + (0.38 * enter).toFixed(3) + ')');
    aura.addColorStop(0.55, 'rgba(99, 102, 241, ' + (0.20 * enter).toFixed(3) + ')');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);

    const cardSc = clamp(spring(tLocal - 0.06, 12, 13), 0.72, 1.04);
    ctx.translate(W / 2, H * 0.48);
    ctx.scale(cardSc, cardSc);
    ctx.globalAlpha = enter;

    const cw = 900, ch = 960;
    drawRoundedRect(-cw / 2, -ch / 2, cw, ch, 48);
    const cg = ctx.createLinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2);
    cg.addColorStop(0, 'rgba(255,255,255,0.14)');
    cg.addColorStop(1, 'rgba(255,255,255,0.05)');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 3;
    ctx.stroke();

    let curY = -ch / 2 + 95;
    // Logo o monograma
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
      curY += 116;
    }

    // Nombre de marca
    ctx.fillStyle = '#f9a8d4';
    ctx.font = '800 32px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(CFG.brandName.toUpperCase(), 0, curY);
    curY += 74;

    // Nombre del producto (envuelto completo con margen generoso, nunca cortado en los bordes)
    const maxTitleW = cw - 170;
    let prodFs = 60;
    let prodLines = wrapLines(CFG.productName, maxTitleW, '900 ' + prodFs + 'px "Montserrat", sans-serif');
    while (prodFs > 32 && (prodLines.length > 3 || prodLines.some((ln) => {
      ctx.font = '900 ' + prodFs + 'px "Montserrat", sans-serif';
      return ctx.measureText(ln).width > maxTitleW;
    }))) {
      prodFs -= 3;
      prodLines = wrapLines(CFG.productName, maxTitleW, '900 ' + prodFs + 'px "Montserrat", sans-serif');
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 ' + prodFs + 'px "Montserrat", sans-serif';
    for (const ln of prodLines) {
      ctx.fillText(ln, 0, curY);
      curY += prodFs * 1.18;
    }

    // Precio destacado
    if (CFG.price) {
      curY += 16;
      ctx.fillStyle = CFG.accent2Hex;
      let prFs = 58;
      ctx.font = '900 ' + prFs + 'px "Montserrat", sans-serif';
      while (prFs > 32 && ctx.measureText(CFG.price).width > cw - 120) {
        prFs -= 3;
        ctx.font = '900 ' + prFs + 'px "Montserrat", sans-serif';
      }
      ctx.fillText(CFG.price, 0, curY);
      curY += prFs * 1.25;
    } else {
      curY += 36;
    }

    // Botón CTA pulsante
    const pulse = 1 + Math.sin(tLocal * 5.2) * 0.035;
    const btnW = 620, btnH = 112;
    const btnY = Math.min(ch / 2 - 205, curY + 46);
    ctx.save();
    ctx.translate(0, btnY);
    ctx.scale(pulse, pulse);
    drawRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 56);
    const bg = ctx.createLinearGradient(-btnW / 2, 0, btnW / 2, 0);
    bg.addColorStop(0, CFG.accentHex);
    bg.addColorStop(1, '#f97316');
    ctx.fillStyle = bg;
    ctx.shadowColor = 'rgba(236, 72, 153, 0.55)';
    ctx.shadowBlur = 32;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 38px "Montserrat", sans-serif';
    ctx.fillText(CFG.ctaLabel, 0, 2);
    ctx.restore();

    // Sitio web + WhatsApp
    const contact = [CFG.website, CFG.whatsapp].filter(Boolean).join('  ·  ');
    if (contact) {
      let cFs = 32;
      ctx.font = '700 ' + cFs + 'px "Plus Jakarta Sans", sans-serif';
      while (cFs > 22 && ctx.measureText(contact).width > cw - 100) {
        cFs -= 2;
        ctx.font = '700 ' + cFs + 'px "Plus Jakarta Sans", sans-serif';
      }
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(contact, 0, ch / 2 - 74);
    }

    ctx.restore();
  }

  function drawScene(t) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#090b14';
    ctx.fillRect(0, 0, W, H);

    // Tiempos de escena (12.0s total):
    //   Escena 1 (Story 1): 0.00 -> 3.20s
    //   Escena 2 (Story 2): 3.20 -> 6.40s (transición slide-push 3.00 -> 3.45s)
    //   Escena 3 (Story 3): 6.40 -> 9.40s (transición zoom-punch 6.20 -> 6.62s)
    //   Escena 4 (CTA End): 9.40 -> 12.00s (transición suave 9.20 -> 9.65s)
    const s0 = imgs[0];
    const s1 = imgs[1] || imgs[0];
    const s2 = imgs[2] || imgs[1] || imgs[0];

    if (t < 3.45) {
      const u = seg(t, 0, 3.45);
      const trans1 = easeInOutCubic(seg(t, 3.00, 3.45));
      // Story 1 con Ken Burns zoom-in suave
      drawCoverImage(s0, lerp(1.01, 1.10, u), lerp(0, -18, u) - trans1 * W * 0.35, lerp(0, -14, u), 1 - trans1 * 0.4);
      if (trans1 > 0) {
        ctx.save();
        ctx.translate((1 - trans1) * W, 0);
        drawCoverImage(s1, lerp(1.10, 1.07, trans1), 0, 0, 1);
        ctx.restore();
      }
      // Badge Hook superior en zona segura Reels
      if (t < 2.95) {
        drawFloatingPill(CFG.hookLabel, 196, t - 0.14, { bgA: CFG.accentHex, bgB: '#7c3aed' });
      }
    } else if (t < 6.62) {
      const u = seg(t, 3.20, 6.62);
      const trans2 = easeInOutCubic(seg(t, 6.20, 6.62));
      // Story 2 con Ken Burns zoom-out suave
      drawCoverImage(s1, lerp(1.09, 1.01, u) + trans2 * 0.08, lerp(16, -12, u), lerp(-12, 12, u), 1 - trans2);
      if (trans2 > 0) {
        drawCoverImage(s2, lerp(1.14, 1.03, trans2), 0, 0, trans2);
      }
      if (CFG.price && t >= 3.50 && t < 6.15) {
        drawFloatingPill('VALOR: ' + CFG.price, 196, t - 3.50, { bgA: '#f97316', bgB: '#e11d48' });
      }
    } else if (t < 9.65) {
      const u = seg(t, 6.40, 9.65);
      drawCoverImage(s2, lerp(1.03, 1.11, u), lerp(-14, 14, u), lerp(14, -18, u), 1);
      if (t >= 9.20) {
        drawEndCard(t - 9.20);
      }
    } else {
      drawEndCard(t - 9.20);
    }

    drawFloatingBokeh(t);
    if (t < 9.15) {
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
    document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve()
  ]).then(([loadedStories, loadedLogo]) => {
    for (const im of loadedStories) imgs.push(im);
    logoImg = loadedLogo;
    drawScene(0);
    window.__TRIMIX_REEL_READY__ = true;
  });
})();
</script>
</body>
</html>`;
}

/**
 * Renderiza el Video Reel MP4 vertical 1080×1920 a 30fps con el Motor Trimix Pro Reels Studio:
 *   - Captura frame-exacta desde Chromium headless -> FFmpeg `image2pipe`
 *   - Pista de audio procedural estéreo (música moderna + SFX sincronizados a cada corte)
 *   - Si no hay página Chromium disponible, usa fallback FFmpeg con transiciones + audio procedural.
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
  fps = 30,
  durationSec = 12.0,
  onProgress = () => {}
}) {
  if (!Array.isArray(storyPaths) || storyPaths.length < 1) return null;
  const s0 = storyPaths[0];
  const s1 = storyPaths[1] || storyPaths[0];
  const s2 = storyPaths[2] || storyPaths[1] || storyPaths[0];

  const outDir = path.dirname(mp4Path);
  const wavPath = path.join(outDir, `_reel_audio_${Date.now()}.wav`);

  // 1) Generar banda sonora procedural + SFX sincronizados (100% gratis, sin copyright)
  generateProceduralReelAudioWav(wavPath, { durationSec });

  try {
    if (page) {
      const brandName = String(brand?.name || 'Tu Marca').trim();
      const productName = String(productOfTheDay?.name || featuredProduct?.name || feedTopic?.headline || brandName).trim();
      const price = String(productOfTheDay?.price || featuredProduct?.price || feedTopic?.productPrice || '').trim();
      const website = cleanPublicWebsite(feedTopic?.ctaUrl || productOfTheDay?.ctaUrl || brand?.website || '');
      const whatsapp = cleanPublicWhatsapp(brand?.whatsapp || '');
      const ctaLabel = String(feedTopic?.ctaLabel || 'SOLICITAR AHORA').trim();
      const hookLabel = String(storyTopics[0]?.angleLabel || feedTopic?.angleLabel || 'DESTACADO HOY').trim();

      // Construir subtítulos cinéticos palabra por palabra para las 3 escenas (zona segura Reels)
      const scene1Text = `${productName}${price ? ` ${price}` : ''}`;
      const scene2Text = String(
        productOfTheDay?.features?.[0] ||
        storyTopics[1]?.cards?.[0]?.desc ||
        feedTopic?.detailDescription ||
        'Calidad profesional y entrega rápida'
      ).split(/[.!?]/)[0].trim();
      const scene3Text = String(
        brand?.contentCustomPrompt ||
        productOfTheDay?.benefits?.[0] ||
        storyTopics[2]?.cards?.[0]?.desc ||
        `Disponible hoy en ${brandName}`
      ).split(/[.!?]/)[0].trim();

      const captionChunks = [
        ...buildKineticCaptionChunks(scene1Text, 0.25, 2.95),
        ...buildKineticCaptionChunks(scene2Text, 3.55, 6.15),
        ...buildKineticCaptionChunks(scene3Text, 6.65, 9.05)
      ];

      const html = buildReelStudioHtml({
        storyDataUris: [fileToDataUri(s0), fileToDataUri(s1), fileToDataUri(s2)],
        logoDataUri,
        brandName,
        productName,
        price,
        hookLabel,
        ctaLabel,
        website,
        whatsapp,
        captionChunks,
        durationSec
      });

      await page.setViewportSize({ width: 1080, height: 1920 });
      await page.setContent(html, { waitUntil: 'networkidle', timeout: 25000 }).catch(async () => {
        await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 25000 });
      });
      await page.waitForFunction(() => window.__TRIMIX_REEL_READY__ === true, { timeout: 10000 }).catch(() => {});

      const totalFrames = Math.round(durationSec * fps);
      const ffArgs = [
        '-v', 'error', '-y',
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-framerate', String(fps),
        '-i', '-',
        '-i', wavPath,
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
            // Renderizar en lotes para acelerar el cruce IPC con Chromium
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
                onProgress(`Renderizando Video Reel Pro (${Math.round((f / totalFrames) * 100)}%)...`);
              }
            }
            ff.stdin.end();
          } catch (pipeErr) {
            try { ff.kill('SIGKILL'); } catch {}
            reject(pipeErr);
          }
        })();
      });

      return { mp4Path, durationSec, fps, engine: 'trimix_pro_reel_canvas_30fps', hasAudio: true };
    }

    // Fallback FFmpeg rápido (usado en tests sin Chromium o cuando se inyecta imageGenerator)
    await new Promise((resolve, reject) => {
      const args = [
        '-v', 'error', '-y',
        '-loop', '1', '-t', '4', '-i', s0,
        '-loop', '1', '-t', '4', '-i', s1,
        '-loop', '1', '-t', '4', '-i', s2,
        '-i', wavPath,
        '-filter_complex',
        '[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[v0];' +
        '[1:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[v1];' +
        '[2:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[v2];' +
        '[v0][v1]xfade=transition=slideleft:duration=0.45:offset=3.4[v01];' +
        '[v01][v2]xfade=transition=smoothup:duration=0.45:offset=6.8[v]',
        '-map', '[v]',
        '-map', '3:a',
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
    return { mp4Path, durationSec: 10.3, fps: 30, engine: 'trimix_ffmpeg_xfade_audio', hasAudio: true };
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
