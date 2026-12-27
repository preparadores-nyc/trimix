'use strict';

/**
 * Motor Procedural 3D en Canvas 2D para Trimix (100% Gratis · Chromium Headless · Sin GPU externa)
 * Usa renderizado de tubos 3D por bandas normales orientadas (perpendicular linear-gradient quads),
 * metaballs implícitos con normales analíticas, cromo líquido normal-mapped y tipografía 3D extruida.
 */

function wrapCanvasScript(fnBody) {
  return `<script>
(function(){
  try {
    ${fnBody}
  } catch (e) {
    console.error('[trimix-3d]', e);
  } finally {
    window.__TRIMIX_3D_READY__ = true;
  }
})();
</script>`;
}

/**
 * Helper compartido inyectado dentro de scripts que dibujan tubos 3D suaves:
 * dibuja quads perpendiculares a la tangente con gradiente lineal transversal ->
 * cero anillos escalonados, cero sobrescritura de brillo, suavidad tipo Cinema4D.
 */
const HELPER_SMOOTH_TUBE = `
  function drawSmoothTube(ctx, pts, colorStopsFn, opts) {
    opts = opts || {};
    const n = pts.length;
    if (n < 2) return;
    // Sombra proyectada opcional
    if (opts.shadowColor) {
      ctx.save();
      ctx.filter = 'blur(' + (opts.shadowBlur || 28) + 'px)';
      ctx.strokeStyle = opts.shadowColor;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < n - 1; i += 2) {
        const a = pts[i], b = pts[Math.min(n - 1, i + 2)];
        ctx.lineWidth = a.r * 1.9;
        ctx.beginPath();
        ctx.moveTo(a.x + (opts.shadowDx || 14), a.y + (opts.shadowDy || 24));
        ctx.lineTo(b.x + (opts.shadowDx || 14), b.y + (opts.shadowDy || 24));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Calcular tangentes y normales 2D suaves
    const segs = [];
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(n - 1, i + 2)];
      let tx1 = p2.x - p0.x, ty1 = p2.y - p0.y;
      const l1 = Math.hypot(tx1, ty1) || 1;
      tx1 /= l1; ty1 /= l1;
      let tx2 = p3.x - p1.x, ty2 = p3.y - p1.y;
      const l2 = Math.hypot(tx2, ty2) || 1;
      tx2 /= l2; ty2 /= l2;
      // Normal perpendicular a la tangente
      const nx1 = -ty1, ny1 = tx1;
      const nx2 = -ty2, ny2 = tx2;
      segs.push({
        i, p1, p2, nx1, ny1, nx2, ny2,
        z: ((p1.z || 0) + (p2.z || 0)) * 0.5
      });
    }

    if (opts.sortByZ) {
      segs.sort((a, b) => a.z - b.z);
    }

    for (const s of segs) {
      const { p1, p2, nx1, ny1, nx2, ny2 } = s;
      // Extender 1.2px a lo largo de la tangente para eliminar micro-costuras antialias
      const dx = p2.x - p1.x, dy = p2.y - p1.y;
      const dl = Math.hypot(dx, dy) || 1;
      const ex = (dx / dl) * 1.35, ey = (dy / dl) * 1.35;

      const x1a = p1.x - ex + nx1 * p1.r, y1a = p1.y - ey + ny1 * p1.r;
      const x1b = p1.x - ex - nx1 * p1.r, y1b = p1.y - ey - ny1 * p1.r;
      const x2a = p2.x + ex + nx2 * p2.r, y2a = p2.y + ey + ny2 * p2.r;
      const x2b = p2.x + ex - nx2 * p2.r, y2b = p2.y + ey - ny2 * p2.r;

      const mx = (p1.x + p2.x) * 0.5, my = (p1.y + p2.y) * 0.5;
      const mnx = (nx1 + nx2) * 0.5, mny = (ny1 + ny2) * 0.5;
      const mr = (p1.r + p2.r) * 0.5;

      // Orientación continua sin saltos de 180° (elimina costuras en curvas S y toroides)
      const g = ctx.createLinearGradient(
        mx + mnx * mr, my + mny * mr,
        mx - mnx * mr, my - mny * mr
      );
      const stops = colorStopsFn(p1, s.i, n);
      for (const st of stops) g.addColorStop(st[0], st[1]);

      ctx.beginPath();
      ctx.moveTo(x1a, y1a);
      ctx.lineTo(x2a, y2a);
      ctx.lineTo(x2b, y2b);
      ctx.lineTo(x1b, y1b);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
    }

    // Tapas redondeadas suaves en los extremos usando el mismo eje de luz (sin esfera despegada)
    if (opts.roundCaps) {
      for (const isStart of [true, false]) {
        const ep = isStart ? pts[0] : pts[n - 1];
        const nb = isStart ? pts[1] : pts[n - 2];
        let tx = nb.x - ep.x, ty = nb.y - ep.y;
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl; ty /= tl;
        const nx = isStart ? -ty : ty, ny = isStart ? tx : -tx;
        const stops = colorStopsFn(ep, isStart ? 0 : n - 1, n);
        const cg = ctx.createLinearGradient(ep.x + nx * ep.r, ep.y + ny * ep.r, ep.x - nx * ep.r, ep.y - ny * ep.r);
        for (const st of stops) cg.addColorStop(st[0], st[1]);
        ctx.beginPath();
        ctx.arc(ep.x, ep.y, ep.r, 0, Math.PI * 2);
        ctx.fillStyle = cg;
        ctx.fill();
      }
    }
  }
`;

/**
 * 1) Espiral 3D arcoíris aerografiada tipo Cinema4D (Referencia: 9745865.jpg)
 */
function script3dRainbowCoil(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    c.width = ${W}; c.height = ${H};
    const ctx = c.getContext('2d');
    ${HELPER_SMOOTH_TUBE}

    const cx = ${W / 2};
    const cy = ${isStory ? H * 0.49 : H * 0.48};
    const ampX = ${isStory ? 205 : 178};
    const totalH = ${isStory ? 910 : 660};
    const rTube = ${isStory ? 86 : 72};
    const wobbleY = ${isStory ? 44 : 34};
    const steps = 620;

    function hsl(h, s, l) {
      return 'hsl(' + ((h % 360 + 360) % 360).toFixed(1) + ',' + s + '%,' + l + '%)';
    }

    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const theta = t * Math.PI * 5.25 - 0.65;
      const x = cx + Math.sin(theta) * ampX * (0.92 + 0.1 * Math.sin(t * Math.PI));
      const y = (cy - totalH / 2) + t * totalH + Math.cos(theta) * wobbleY;
      const z = Math.cos(theta);
      // Paleta exacta de 9745865.jpg: cian -> violeta -> turquesa -> fucsia -> verde lima -> amarillo oro
      const hue = 192 + t * 228 + Math.sin(theta * 0.7) * 28;
      pts.push({ x, y, z, t, hue, r: rTube * (0.88 + 0.14 * ((z + 1) * 0.5)) });
    }

    drawSmoothTube(ctx, pts, (p) => {
      const zb = (p.z + 1) * 0.5;
      return [
        [0.00, hsl(p.hue - 18, 95, 76 + zb * 10)],
        [0.24, hsl(p.hue, 96, 56 + zb * 10)],
        [0.58, hsl(p.hue + 24, 92, 46 + zb * 8)],
        [0.86, hsl(p.hue + 42, 88, 28 + zb * 6)],
        [1.00, hsl(p.hue - 28, 92, 48 + zb * 8)]
      ];
    }, {
      sortByZ: true,
      roundCaps: true,
      shadowColor: 'rgba(8, 0, 26, 0.55)',
      shadowBlur: 34,
      shadowDx: 18,
      shadowDy: 28
    });
  `);
}

/**
 * 2) Tubo fluido 3D azul eléctrico con luz de borde verde lima + esferas 3D (Referencia: flyer 1.png)
 */
function script3dFluidAqua(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    c.width = ${W}; c.height = ${H};
    const ctx = c.getContext('2d');
    ${HELPER_SMOOTH_TUBE}

    function drawAquaSphere(x, y, r) {
      ctx.save();
      ctx.filter = 'blur(18px)';
      ctx.fillStyle = 'rgba(0, 56, 128, 0.28)';
      ctx.beginPath();
      ctx.arc(x + 8, y + 18, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const g = ctx.createRadialGradient(x - r * 0.34, y - r * 0.36, r * 0.06, x, y, r);
      g.addColorStop(0.00, '#78eeff');
      g.addColorStop(0.38, '#1b99ff');
      g.addColorStop(0.76, '#0d68f2');
      g.addColorStop(0.93, '#22e870');
      g.addColorStop(1.00, '#58ff84');
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
    }

    function cubic(p0, p1, p2, p3, t) {
      const mt = 1 - t;
      return mt*mt*mt*p0 + 3*mt*mt*t*p1 + 3*mt*t*t*p2 + t*t*t*p3;
    }

    const sy = ${isStory ? 1.16 : 0.92};
    const oy = ${isStory ? 280 : 108};
    const curves = [
      [185, oy + 115*sy, 220, oy + 920*sy, 315, oy + 945*sy, 355, oy + 440*sy, 68, 88],
      [355, oy + 440*sy, 390, oy + 135*sy, 560, oy + 145*sy, 520, oy + 560*sy, 88, 102],
      [520, oy + 560*sy, 468, oy + 1040*sy, 680, oy + 1080*sy, 725, oy + 720*sy, 102, 120],
      [725, oy + 720*sy, 770, oy + 410*sy, 970, oy + 565*sy, 865, oy + 935*sy, 120, 96]
    ];

    const pts = [];
    for (let k = 0; k < curves.length; k++) {
      const s = curves[k];
      const N = 120;
      for (let i = (k === 0 ? 0 : 1); i <= N; i++) {
        const t = i / N;
        pts.push({
          x: cubic(s[0], s[2], s[4], s[6], t),
          y: cubic(s[1], s[3], s[5], s[7], t),
          r: s[8] + (s[9] - s[8]) * t
        });
      }
    }

    // Tubo principal azul cielo brillante con borde de rebote verde lima (exacto a flyer 1.png!)
    drawSmoothTube(ctx, pts, () => [
      [0.00, '#72eeff'],
      [0.24, '#24a6ff'],
      [0.62, '#1372f5'],
      [0.86, '#1486e8'],
      [0.95, '#25e474'],
      [1.00, '#59ff82']
    ], {
      roundCaps: true,
      shadowColor: 'rgba(0, 62, 130, 0.28)',
      shadowBlur: 32,
      shadowDx: 14,
      shadowDy: 24
    });

    // Gancho flotante superior derecho
    const hookPts = [];
    const h = [685, oy + 310*sy, 775, oy + 375*sy, 865, oy + 345*sy, 885, oy + 200*sy];
    for (let i = 0; i <= 90; i++) {
      const t = i / 90;
      hookPts.push({
        x: cubic(h[0], h[2], h[4], h[6], t),
        y: cubic(h[1], h[3], h[5], h[7], t),
        r: 28 + Math.sin(t * Math.PI) * 28
      });
    }
    drawSmoothTube(ctx, hookPts, () => [
      [0.00, '#75efff'],
      [0.35, '#1d9cff'],
      [0.78, '#106cf2'],
      [0.95, '#28e674'],
      [1.00, '#5eff84']
    ], { roundCaps: true, shadowColor: 'rgba(0,62,130,0.22)', shadowBlur: 20 });

    drawAquaSphere(92, oy + 355*sy, 52);
    drawAquaSphere(118, oy + 675*sy, 22);
    drawAquaSphere(332, oy + 960*sy, 38);
    drawAquaSphere(675, oy + 215*sy, 24);
    drawAquaSphere(925, oy + 455*sy, 54);
    drawAquaSphere(785, oy + 780*sy, 30);
  `);
}

/**
 * 3) Metaballs líquidos perlados iridiscentes 3D por píxel (Referencia: 8038199.jpg)
 * Sin bordes negros entre grupos: mezcla suave con alpha blending real.
 */
function script3dPearlescentMetaballs(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    const rw = 540;
    const rh = Math.round(rw * (${H} / ${W}));
    c.width = rw; c.height = rh;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(rw, rh);
    const d = img.data;

    const sy = rh / 675;
    const groups = [
      // Grupo superior derecho (gota orgánica gigante inclinada)
      [
        { x: 356, y: 176 * sy, r: 66 },
        { x: 412, y: 238 * sy, r: 58 },
        { x: 446, y: 308 * sy, r: 62 },
        { x: 298, y: 152 * sy, r: 44 },
        { x: 274, y: 210 * sy, r: 46 }
      ],
      // Grupo medio derecho
      [
        { x: 418, y: 392 * sy, r: 42 },
        { x: 378, y: 442 * sy, r: 34 },
        { x: 348, y: 478 * sy, r: 24 }
      ],
      // Grupo inferior derecho (ola líquida horizontal)
      [
        { x: 472, y: 540 * sy, r: 68 },
        { x: 386, y: 562 * sy, r: 48 },
        { x: 304, y: 576 * sy, r: 40 },
        { x: 256, y: 562 * sy, r: 32 }
      ],
      // Satélites exactos de 8038199.jpg
      [{ x: 74, y: 170 * sy, r: 26 }, { x: 96, y: 158 * sy, r: 20 }],
      [{ x: 162, y: 152 * sy, r: 12 }],
      [{ x: 492, y: 62 * sy, r: 58 }],
      [{ x: 42, y: 485 * sy, r: 66 }],
      [{ x: 132, y: 472 * sy, r: 22 }, { x: 150, y: 476 * sy, r: 16 }],
      [{ x: 252, y: 514 * sy, r: 44 }],
      [{ x: 448, y: 382 * sy, r: 24 }]
    ];

    const thresh = 1.0;
    for (let y = 0; y < rh; y++) {
      for (let x = 0; x < rw; x++) {
        let outR = 0, outG = 0, outB = 0, outA = 0;

        for (let g = 0; g < groups.length; g++) {
          const balls = groups[g];
          let f = 0, gx = 0, gy = 0;
          for (let i = 0; i < balls.length; i++) {
            const b = balls[i];
            const dx = x - b.x;
            const dy = y - b.y;
            const d2 = dx * dx + dy * dy + 1e-4;
            const contrib = (b.r * b.r) / d2;
            f += contrib;
            const k = -2 * contrib / d2;
            gx += k * dx;
            gy += k * dy;
          }
          if (f > thresh - 0.10) {
            const a = Math.min(1, Math.max(0, (f - (thresh - 0.10)) / 0.14));
            const gl = Math.hypot(gx, gy) + 1e-6;
            const slope = Math.min(0.95, 0.85 / Math.pow(Math.max(f, 0.9), 1.25));
            const nx = (-gx / gl) * slope;
            const ny = (-gy / gl) * slope;
            const nz = Math.sqrt(Math.max(0.06, 1 - nx * nx - ny * ny));

            const diff = Math.max(0, nx * -0.52 + ny * -0.58 + nz * 0.62);
            const rim = Math.pow(1 - nz, 1.9);
            const spec = Math.pow(Math.max(0, nx * -0.42 + ny * -0.56 + nz * 0.71), 16);
            const cyanSide = Math.max(0, nx * 0.55 + ny * 0.78);
            const pinkSide = Math.max(0, nx * -0.68 + ny * -0.35);

            const cr = Math.min(255, Math.max(0, 142 + diff * 108 + pinkSide * 82 + rim * 70 + spec * 88 - cyanSide * 44));
            const cg = Math.min(255, Math.max(0, 118 + diff * 98 + cyanSide * 124 + rim * 92 + spec * 92 - pinkSide * 18));
            const cb = Math.min(255, Math.max(0, 236 + diff * 22 + cyanSide * 28 + rim * 22 + spec * 36));

            // Porter-Duff "source over" suave (elimina bordes oscuros entre grupos!)
            const invA = 1 - a;
            outR = cr * a + outR * invA;
            outG = cg * a + outG * invA;
            outB = cb * a + outB * invA;
            outA = a + outA * invA;
          }
        }

        if (outA > 0.01) {
          const idx = (y * rw + x) * 4;
          d[idx] = outR;
          d[idx + 1] = outG;
          d[idx + 2] = outB;
          d[idx + 3] = Math.round(Math.min(1, outA) * 255);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  `);
}

/**
 * 4) Nudo 3D Cromado Iridiscente suave (Referencia: flyer party 2.png — Fluzzz Chrome 3D)
 * Tubo tórico (2,3) en 3D con ordenación real por profundidad z y sombreado metálico continuo
 * sin discos escalonados ni esferas sobresalientes.
 */
function script3dChromeKnot(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    c.width = ${W}; c.height = ${H};
    const ctx = c.getContext('2d');
    ${HELPER_SMOOTH_TUBE}

    const cx = ${W / 2};
    const cy = ${isStory ? H * 0.50 : H * 0.49};
    const scale = ${isStory ? 128 : 112};
    const rBase = ${isStory ? 96 : 84};

    const pts = [];
    const N = 420;
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * Math.PI * 2;
      const p = 2, q = 3;
      const r = Math.cos(q * t) + 2.15;
      let x = r * Math.cos(p * t);
      let y = r * Math.sin(p * t);
      let z = -Math.sin(q * t) * 1.42;
      const rx = 0.56, ry = 0.44;
      const y1 = y * Math.cos(rx) - z * Math.sin(rx);
      const z1 = y * Math.sin(rx) + z * Math.cos(rx);
      const x2 = x * Math.cos(ry) + z1 * Math.sin(ry);
      const z2 = -x * Math.sin(ry) + z1 * Math.cos(ry);

      const persp = 4.8 / (4.8 - z2 * 0.62);
      pts.push({
        x: cx + x2 * scale * persp,
        y: cy + y1 * scale * persp,
        z: z2,
        t,
        r: rBase * (0.76 + 0.30 * ((z2 + 2.4) / 4.8)) * persp
      });
    }

    // Mezcla continua de paletas cromadas (cian -> oro -> plata -> fucsia -> cian)
    function lerpRgb(a, b, f) {
      return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * f) + ',' + Math.round(a[1] + (b[1] - a[1]) * f) + ',' + Math.round(a[2] + (b[2] - a[2]) * f) + ')';
    }
    const keys = [
      { mid: [0, 224, 255], dark: [18, 32, 118], rim: [185, 252, 255] },   // Cian cromo
      { mid: [240, 195, 18], dark: [108, 62, 6], rim: [255, 248, 175] },   // Oro líquido
      { mid: [244, 0, 188], dark: [92, 6, 108], rim: [255, 190, 246] },    // Fucsia cromo
      { mid: [165, 182, 210], dark: [28, 22, 68], rim: [240, 246, 255] },  // Plata iridiscente
      { mid: [0, 224, 255], dark: [18, 32, 118], rim: [185, 252, 255] }    // Cierre cian
    ];

    drawSmoothTube(ctx, pts, (pt) => {
      const u = (pt.t / (Math.PI * 2)) * 4;
      const idx = Math.floor(u) % 4;
      const f = u - Math.floor(u);
      const ka = keys[idx], kb = keys[idx + 1];
      const cMid = lerpRgb(ka.mid, kb.mid, f);
      const cDark = lerpRgb(ka.dark, kb.dark, f);
      const cRim = lerpRgb(ka.rim, kb.rim, f);
      return [
        [0.00, cRim],
        [0.16, '#ffffff'],
        [0.42, cMid],
        [0.74, cDark],
        [0.90, '#090910'],
        [1.00, cRim]
      ];
    }, {
      sortByZ: true,
      shadowColor: 'rgba(0, 0, 0, 0.58)',
      shadowBlur: 38,
      shadowDx: 8,
      shadowDy: 28
    });
  `);
}

/**
 * 5) Escultura Líquida Cromada Iridiscente 3D full-bleed (Referencia: flyer 3d faces.png)
 * Balanceada sin quemarse a blanco: plata espejo, magenta, cian, menta y sombras violeta oscuro.
 */
function script3dLiquidChromeWave(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    const rw = 540;
    const rh = Math.round(rw * (${H} / ${W}));
    c.width = rw; c.height = rh;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(rw, rh);
    const d = img.data;

    const topCut = rh * ${isStory ? 0.48 : 0.45};

    function heightField(u, v) {
      const d1 = Math.hypot((u - 0.36) * 1.15, (v - 0.34) * 1.25);
      const d2 = Math.hypot((u - 0.64) * 1.05, (v - 0.72) * 1.15);
      const ridge1 = Math.exp(-d1 * d1 * 5.0) * 1.25;
      const ridge2 = Math.exp(-d2 * d2 * 4.5) * 1.15;
      const fold = 0.38 * Math.sin(u * 6.5 + v * 3.0 + Math.sin(v * 4.2) * 0.85)
                 + 0.24 * Math.cos(u * 4.4 - v * 6.0)
                 + 0.12 * Math.sin((u + v) * 9.5);
      return ridge1 + ridge2 + fold * 0.48;
    }

    for (let y = Math.floor(topCut - 90); y < rh; y++) {
      if (y < 0) continue;
      for (let x = 0; x < rw; x++) {
        const u = x / rw;
        const v = (y - topCut) / (rh - topCut);
        const crestLine = Math.sin(u * 4.6 - 0.55) * 0.08
                        + Math.exp(-Math.pow((u - 0.35) * 3.6, 2)) * 0.16
                        + Math.exp(-Math.pow((u - 0.72) * 3.0, 2)) * 0.13;
        const mask = (v + crestLine) * 24;
        if (mask <= 0) continue;
        const alpha = Math.min(1, mask);

        const eps = 0.004;
        const h0 = heightField(u, v);
        const dx = (heightField(u + eps, v) - h0) / eps;
        const dy = (heightField(u, v + eps) - h0) / eps;

        const rnx = -dx * 1.15;
        const rny = -dy * 1.15;
        const rnz = 1.65;
        const nLen = Math.sqrt(rnx * rnx + rny * rny + rnz * rnz) || 1;
        const nx = rnx / nLen;
        const ny = rny / nLen;
        const nz = rnz / nLen;

        // Reflejo metálico cromo-espejo iridiscente (vectores unitarios -> cero saturación blanca!)
        const refl = Math.sin(nx * 5.2 + ny * 3.6);
        const refl2 = Math.cos(nx * 3.8 - ny * 5.0);
        const ndl1 = Math.min(1, Math.max(0, nx * -0.45 + ny * -0.60 + nz * 0.66));
        const ndl2 = Math.min(1, Math.max(0, nx * 0.62 + ny * -0.32 + nz * 0.71));
        const spec1 = Math.pow(ndl1, 18);
        const spec2 = Math.pow(ndl2, 12);
        const fresnel = Math.pow(1 - Math.min(1, Math.max(0, nz)), 1.8);

        let r = 46 + 78 * (0.5 + 0.5 * refl) + 48 * Math.max(0, refl2) + spec1 * 185 + spec2 * 105 + fresnel * 95;
        let g = 38 + 68 * (0.5 + 0.5 * Math.sin(nx * 5.2 + ny * 3.6 + 2.2)) + 56 * Math.max(0, -refl2) + spec1 * 165 + spec2 * 135 + fresnel * 48;
        let b = 78 + 94 * (0.5 + 0.5 * Math.sin(nx * 5.2 + ny * 3.6 + 4.2)) + 52 * (0.5 + 0.5 * ny) + spec1 * 205 + spec2 * 150 + fresnel * 110;

        const edgeShade = Math.min(1, 0.52 + mask * 0.14);
        const idx = (y * rw + x) * 4;
        d[idx] = Math.min(255, Math.max(0, r * edgeShade));
        d[idx + 1] = Math.min(255, Math.max(0, g * edgeShade));
        d[idx + 2] = Math.min(255, Math.max(0, b * edgeShade));
        d[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  `);
}

/**
 * 6) Blobs 3D aerografiados coral-fucsia-cian (Referencia: flyer 2.png)
 */
function script3dNeonPebbles(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    c.width = ${W}; c.height = ${H};
    const ctx = c.getContext('2d');
    const sy = ${H / 1350};

    function drawPebble(cx, cy, rx, ry, rot, mode) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);

      ctx.save();
      ctx.filter = 'blur(34px)';
      ctx.fillStyle = 'rgba(5, 2, 34, 0.55)';
      ctx.beginPath();
      ctx.ellipse(12, 26, rx * 0.94, ry * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      const steps = 120;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const wob = mode === 'hero'
          ? 1 + 0.14 * Math.sin(a * 2 + 0.6) + 0.08 * Math.cos(a * 3 - 0.5)
          : 1 + 0.08 * Math.sin(a * 2 + 0.3) + 0.05 * Math.cos(a * 3);
        const px = Math.cos(a) * rx * wob;
        const py = Math.sin(a) * ry * wob;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const g = ctx.createLinearGradient(-rx * 0.7, -ry * 0.85, rx * 0.65, ry * 0.9);
      g.addColorStop(0.00, '#ff758f');
      g.addColorStop(0.32, '#ff1e8e');
      g.addColorStop(0.66, '#9333ea');
      g.addColorStop(0.88, '#0ea5ff');
      g.addColorStop(1.00, '#00e5ff');
      ctx.fillStyle = g;
      ctx.fill();

      const hi = ctx.createRadialGradient(-rx * 0.32, -ry * 0.36, 4, -rx * 0.25, -ry * 0.28, Math.max(rx, ry) * 0.95);
      hi.addColorStop(0, 'rgba(255, 210, 225, 0.52)');
      hi.addColorStop(0.45, 'rgba(255, 110, 180, 0.12)');
      hi.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hi;
      ctx.fill();
      ctx.restore();
    }

    drawPebble(215, 28 * sy, 230, 120, -0.45, 'sat');
    drawPebble(935, 195 * sy, 185, 108, -0.95, 'sat');
    drawPebble(815, 480 * sy, 68, 42, -0.15, 'sat');
    drawPebble(535, 655 * sy, 395, 230, 0.34, 'hero');
    drawPebble(255, 700 * sy, 152, 72, -0.46, 'sat');
    drawPebble(135, 985 * sy, 118, 68, -0.06, 'sat');
    drawPebble(918, 1075 * sy, 74, 38, -0.18, 'sat');
    drawPebble(155, 1295 * sy, 240, 125, -0.32, 'sat');
    drawPebble(850, 1265 * sy, 200, 112, 0.42, 'sat');
  `);
}

/**
 * 7) Formas Clay 3D Blush/Magenta suaves (Referencia: flyer glass 2.png)
 */
function script3dClayBlush(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    c.width = ${W}; c.height = ${H};
    const ctx = c.getContext('2d');
    ${HELPER_SMOOTH_TUBE}
    const sy = ${H / 1350};

    function clayBall(x, y, rx, ry, rot, c0, c1, c2) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.save();
      ctx.filter = 'blur(32px)';
      ctx.fillStyle = 'rgba(105, 14, 72, 0.32)';
      ctx.beginPath();
      ctx.ellipse(14, 24, rx * 0.94, ry * 0.94, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const g = ctx.createRadialGradient(-rx * 0.32, -ry * 0.34, rx * 0.06, 0, 0, Math.max(rx, ry));
      g.addColorStop(0.0, c0);
      g.addColorStop(0.55, c1);
      g.addColorStop(1.0, c2);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }

    function clayRibbon(coords, rStart, rEnd, c0, c1, c2) {
      const pts = [];
      for (let i = 0; i <= 120; i++) {
        const t = i / 120, mt = 1 - t;
        pts.push({
          x: mt*mt*mt*coords[0] + 3*mt*mt*t*coords[2] + 3*mt*t*t*coords[4] + t*t*t*coords[6],
          y: mt*mt*mt*coords[1] + 3*mt*mt*t*coords[3] + 3*mt*t*t*coords[5] + t*t*t*coords[7],
          r: rStart + (rEnd - rStart) * t
        });
      }
      drawSmoothTube(ctx, pts, () => [[0, c0], [0.48, c1], [1, c2]], {
        roundCaps: true, shadowColor: 'rgba(92, 10, 62, 0.30)', shadowBlur: 28
      });
    }

    clayBall(365, 225 * sy, 118, 172, -0.06, '#f2c8df', '#b172a2', '#5a245e');
    clayBall(225, 22 * sy, 235, 190, -0.22, '#fce2ee', '#b17db0', '#5c2c66');
    clayBall(925, 42 * sy, 285, 142, 0.36, '#fbcfe8', '#c2579c', '#691254');
    clayRibbon([-40, 690 * sy, 92, 560 * sy, 48, 425 * sy, 134, 365 * sy], 82, 52, '#fbcfe8', '#db2777', '#6b0744');
    clayRibbon([725, 815 * sy, 855, 825 * sy, 835, 535 * sy, 1085, 470 * sy], 88, 106, '#f9a8d4', '#be185d', '#4a044e');
    clayBall(270, 1035 * sy, 198, 220, -0.18, '#f9b8d9', '#c41e7f', '#590744');
    clayBall(925, 1275 * sy, 275, 220, -0.16, '#ffd6de', '#ec7fa9', '#9d174d');
  `);
}

/**
 * 8) Monolitos y cilindros 3D metálicos acero/azul marino (Referencia: flyer glass grey.png)
 */
function script3dMetalMonoliths(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    c.width = ${W}; c.height = ${H};
    const ctx = c.getContext('2d');
    const sy = ${H / 1350};

    ctx.save();
    ctx.translate(185, 290 * sy);
    ctx.rotate(-0.62);
    for (let k = 75; k >= 0; k--) {
      const g = ctx.createLinearGradient(-140, -260, 140, 260);
      g.addColorStop(0.0, k === 0 ? '#eef7ff' : '#a8c6e0');
      g.addColorStop(0.45, k === 0 ? '#3b5c85' : '#1b355c');
      g.addColorStop(1.0, '#040e24');
      ctx.beginPath();
      ctx.ellipse(k * 1.15, k * 0.55, 128, 255, 0, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
    }
    const inner = ctx.createLinearGradient(-70, -160, 70, 160);
    inner.addColorStop(0, '#030b1e');
    inner.addColorStop(0.6, '#234473');
    inner.addColorStop(1, '#b8d7f2');
    ctx.beginPath();
    ctx.ellipse(0, 0, 72, 168, 0, 0, Math.PI * 2);
    ctx.fillStyle = inner;
    ctx.fill();
    ctx.restore();

    ctx.save();
    const p1 = ctx.createLinearGradient(710, 120 * sy, 920, 420 * sy);
    p1.addColorStop(0, '#eaf5ff'); p1.addColorStop(0.5, '#729bc4'); p1.addColorStop(1, '#091b3b');
    ctx.beginPath(); ctx.moveTo(890, 130 * sy); ctx.lineTo(700, 250 * sy); ctx.lineTo(790, 425 * sy); ctx.lineTo(940, 380 * sy); ctx.closePath();
    ctx.fillStyle = p1; ctx.fill();
    const p2 = ctx.createLinearGradient(890, 130 * sy, 955, 420 * sy);
    p2.addColorStop(0, '#071738'); p2.addColorStop(1, '#1f4273');
    ctx.beginPath(); ctx.moveTo(890, 130 * sy); ctx.lineTo(940, 380 * sy); ctx.lineTo(1000, 340 * sy); ctx.closePath();
    ctx.fillStyle = p2; ctx.fill();
    ctx.restore();

    ctx.save();
    const sg = ctx.createRadialGradient(135, 1140 * sy, 18, 255, 1080 * sy, 235);
    sg.addColorStop(0.0, '#eaf5ff'); sg.addColorStop(0.42, '#6288b4'); sg.addColorStop(0.78, '#102850'); sg.addColorStop(1.0, '#030c1f');
    ctx.beginPath(); ctx.arc(245, 1095 * sy, 195, 0, Math.PI * 2); ctx.fillStyle = sg; ctx.fill();
    ctx.restore();

    ctx.save();
    const m1 = ctx.createLinearGradient(560, 560 * sy, 1080, 1350 * sy);
    m1.addColorStop(0, '#05122b'); m1.addColorStop(0.55, '#193b6b'); m1.addColorStop(1, '#b6d5f2');
    ctx.beginPath(); ctx.moveTo(745, 515 * sy); ctx.lineTo(1080, 770 * sy); ctx.lineTo(975, 1350 * sy); ctx.lineTo(540, 1350 * sy); ctx.closePath();
    ctx.fillStyle = m1; ctx.fill();
    ctx.restore();
  `);
}

/**
 * 9) Arcos tóricos 3D coral-naranja y tubos fucsia suaves (Referencia: 2307_w020...jpg)
 */
function script3dUltimateArcs(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    c.width = ${W}; c.height = ${H};
    const ctx = c.getContext('2d');
    ${HELPER_SMOOTH_TUBE}
    const sy = ${H / 1350};

    function draw3dArc(cx, cy, R, rTube, a0, a1, pal) {
      const pts = [];
      const N = 160;
      for (let i = 0; i <= N; i++) {
        const a = a0 + (a1 - a0) * (i / N);
        pts.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, r: rTube });
      }
      drawSmoothTube(ctx, pts, () => [[0, pal[0]], [0.32, pal[1]], [0.76, pal[2]], [1, pal[3]]], {
        shadowColor: 'rgba(0,0,0,0.45)', shadowBlur: 26, shadowDx: 10, shadowDy: 18
      });
      for (const aEnd of [a0, a1]) {
        const ex = cx + Math.cos(aEnd) * R;
        const ey = cy + Math.sin(aEnd) * R;
        ctx.save();
        ctx.translate(ex, ey); ctx.rotate(aEnd);
        ctx.beginPath(); ctx.ellipse(0, 0, rTube * 0.98, rTube * 0.56, 0, 0, Math.PI * 2);
        ctx.fillStyle = pal[0]; ctx.fill();
        ctx.restore();
      }
    }

    draw3dArc(245, 510 * sy, 185, 42, Math.PI * 0.68, Math.PI * 1.72, ['#fff2d6', '#ffb07a', '#ff6b4a', '#a8224e']);

    (function(){
      const x = 115, y = 895 * sy, r = 54;
      const g = ctx.createRadialGradient(x - 18, y - 20, 4, x, y, r);
      g.addColorStop(0, '#fff4cc'); g.addColorStop(0.45, '#ff9854'); g.addColorStop(0.88, '#e83e70'); g.addColorStop(1, '#581c87');
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    })();

    ctx.save();
    ctx.translate(270, 1210 * sy); ctx.rotate(-0.42);
    const rg = ctx.createLinearGradient(-120, -100, 120, 100);
    rg.addColorStop(0, '#f472b6'); rg.addColorStop(0.55, '#c026d3'); rg.addColorStop(1, '#3b82f6');
    ctx.lineWidth = 46; ctx.strokeStyle = rg;
    ctx.beginPath(); ctx.ellipse(0, 0, 105, 84, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    draw3dArc(995, 760 * sy, 185, 46, Math.PI * 0.42, Math.PI * 1.32, ['#ffe0ff', '#f04bff', '#a21caf', '#3b0764']);
    draw3dArc(895, 965 * sy, 155, 38, Math.PI * 0.92, Math.PI * 2.15, ['#ffd9b8', '#f472b6', '#c026d3', '#4f46e5']);
  `);
}

/**
 * 10) Escultura de juguetes 3D Y2K con donuts glossy suaves (Referencia: flyer trimix.png)
 */
function script3dY2kToys(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    c.width = ${W}; c.height = ${H};
    const ctx = c.getContext('2d');
    ${HELPER_SMOOTH_TUBE}
    const sy = ${H / 1350};

    function drawTorus(cx, cy, R, rTube, tiltY, pal) {
      const pts = [];
      const N = 160;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        pts.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R * tiltY, r: rTube });
      }
      drawSmoothTube(ctx, pts, () => [[0, pal[0]], [0.34, pal[1]], [0.78, pal[2]], [1, pal[3]]], {
        shadowColor: 'rgba(15,23,80,0.28)', shadowBlur: 20, shadowDx: 8, shadowDy: 18
      });
    }

    function drawStripedPlanet(cx, cy, R, cLight, cMid, cDark, stripeCol) {
      ctx.save(); ctx.filter = 'blur(22px)'; ctx.fillStyle = 'rgba(15,18,75,0.32)';
      ctx.beginPath(); ctx.arc(cx + 12, cy + 20, R * 0.96, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
      const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.35, R * 0.08, cx, cy, R);
      g.addColorStop(0, cLight); g.addColorStop(0.55, cMid); g.addColorStop(1, cDark);
      ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      ctx.strokeStyle = stripeCol; ctx.lineWidth = R * 0.14; ctx.lineCap = 'round';
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(cx - R * 1.2, cy + k * R * 0.38);
        ctx.bezierCurveTo(cx - R * 0.3, cy + (k - 0.5) * R * 0.38, cx + R * 0.3, cy + (k + 0.5) * R * 0.38, cx + R * 1.2, cy + k * R * 0.38);
        ctx.stroke();
      }
      ctx.restore();
    }

    function draw3dFlower(cx, cy, R) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.22);
      for (let d = 24; d >= 0; d -= 2) {
        ctx.fillStyle = d === 0 ? '#b894ff' : (d > 12 ? '#6d28d9' : '#8b5cf6');
        for (let k = 0; k < 6; k++) {
          ctx.save(); ctx.translate(-d * 0.8, d * 0.9); ctx.rotate((k * Math.PI) / 3);
          ctx.beginPath(); ctx.roundRect(-R * 0.28, -R, R * 0.56, R * 1.15, R * 0.28); ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    function drawSparkle(cx, cy, R) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.18);
      const g = ctx.createLinearGradient(-R, -R, R, R);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#bae6fd'); g.addColorStop(1, '#3b82f6');
      ctx.beginPath();
      ctx.moveTo(0, -R); ctx.quadraticCurveTo(R * 0.16, -R * 0.16, R * 0.68, 0);
      ctx.quadraticCurveTo(R * 0.16, R * 0.16, 0, R); ctx.quadraticCurveTo(-R * 0.16, R * 0.16, -R * 0.68, 0);
      ctx.quadraticCurveTo(-R * 0.16, -R * 0.16, 0, -R); ctx.closePath();
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
    }

    drawTorus(175, 455 * sy, 68, 34, 0.85, ['#ffe0f5', '#ff55b2', '#d91a82', '#7a094c']);
    drawStripedPlanet(800, 485 * sy, 145, '#ff98db', '#d946ef', '#4c1d95', 'rgba(255, 40, 140, 0.45)');
    draw3dFlower(390, 580 * sy, 138);
    drawSparkle(190, 695 * sy, 145);
    drawStripedPlanet(410, 880 * sy, 148, '#a78bfa', '#4c1d95', '#1e1b4b', 'rgba(139, 92, 246, 0.42)');
    drawTorus(860, 725 * sy, 52, 22, 0.88, ['#f7fee7', '#a3e635', '#4d7c0f', '#1a2e05']);
    drawTorus(845, 1030 * sy, 40, 18, 0.86, ['#ffe0f5', '#f472b6', '#be185d', '#6b0738']);
    drawSparkle(870, 875 * sy, 92);
    drawStripedPlanet(735, 815 * sy, 48, '#c4b5fd', '#6d28d9', '#2e1065', 'rgba(236,72,153,0.4)');
    ctx.save(); ctx.translate(735, 815 * sy); ctx.rotate(-0.35);
    ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(0, 0, 84, 24, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.translate(600, 685 * sy); ctx.rotate(0.45);
    for (let d = 26; d >= 0; d -= 2) {
      ctx.fillStyle = d === 0 ? '#f1f5f9' : (d > 14 ? '#64748b' : '#cbd5e1');
      ctx.beginPath(); ctx.roundRect(-105 - d * 0.45, -105 + d * 0.75, 210, 210, 32); ctx.fill();
    }
    ctx.fillStyle = '#8b5cf6';
    ctx.fillRect(-46, -44, 20, 46); ctx.fillRect(26, -44, 20, 46);
    ctx.fillRect(-52, 28, 104, 20); ctx.fillRect(-68, 12, 20, 20); ctx.fillRect(48, 12, 20, 20);
    ctx.restore();
  `);
}

/**
 * 11) Clúster 3D Social Media Pop con anillo naranja liso (Referencia: flyer social media.png)
 */
function script3dSocialCluster(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    c.width = ${W}; c.height = ${H};
    const ctx = c.getContext('2d');
    ${HELPER_SMOOTH_TUBE}
    const cy0 = ${isStory ? 620 : 450};

    // Anillo naranja 3D perfectamente liso
    const ringPts = [];
    for (let i = 0; i <= 180; i++) {
      const a = (i / 180) * Math.PI * 2;
      ringPts.push({ x: 550 + Math.cos(a) * 215, y: cy0 + Math.sin(a) * 215, r: 24 });
    }
    drawSmoothTube(ctx, ringPts, () => [[0, '#ffd88a'], [0.35, '#ff6a1a'], [0.80, '#d93600'], [1, '#8c1700']], {
      shadowColor: 'rgba(155, 42, 0, 0.36)', shadowBlur: 24, shadowDx: 10, shadowDy: 18
    });

    // Triángulo redondeado 3D morado eléctrico
    ctx.save(); ctx.translate(390, cy0 + 60); ctx.rotate(-0.22);
    ctx.filter = 'blur(24px)'; ctx.fillStyle = 'rgba(72, 12, 140, 0.42)';
    ctx.beginPath(); ctx.moveTo(145, -185); ctx.lineTo(135, 195); ctx.lineTo(-205, 5); ctx.closePath(); ctx.fill();
    ctx.restore();

    ctx.save(); ctx.translate(380, cy0 + 48); ctx.rotate(-0.22);
    const tg = ctx.createLinearGradient(-180, -140, 150, 160);
    tg.addColorStop(0, '#a78bfa'); tg.addColorStop(0.45, '#5b21b6'); tg.addColorStop(1, '#2e1065');
    ctx.lineJoin = 'round'; ctx.lineWidth = 46; ctx.strokeStyle = tg; ctx.fillStyle = tg;
    ctx.beginPath(); ctx.moveTo(130, -150); ctx.lineTo(120, 160); ctx.lineTo(-170, 5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();

    // Hexágono 3D púrpura con bisel
    ctx.save(); ctx.translate(605, cy0 + 205);
    ctx.filter = 'blur(24px)'; ctx.fillStyle = 'rgba(65, 5, 110, 0.42)';
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.lineTo(Math.cos(a)*175, Math.sin(a)*175); } ctx.closePath(); ctx.fill(); ctx.restore();

    ctx.save(); ctx.translate(595, cy0 + 190);
    const hg1 = ctx.createLinearGradient(-160, -160, 140, 140);
    hg1.addColorStop(0, '#d946ef'); hg1.addColorStop(0.5, '#7e22ce'); hg1.addColorStop(1, '#4c057a');
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; const px = Math.cos(a)*168, py = Math.sin(a)*168; if (i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py); } ctx.closePath();
    ctx.fillStyle = hg1; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-168, 0); ctx.lineTo(-84, 146); ctx.lineTo(84, 146); ctx.lineTo(168, 0); ctx.lineTo(65, 0); ctx.closePath();
    ctx.fillStyle = 'rgba(42, 4, 78, 0.55)'; ctx.fill();
    ctx.restore();

    // Burbuja 3D roja con corazón blanco
    ctx.save(); ctx.translate(685, cy0 - 75); ctx.rotate(-0.18);
    ctx.shadowColor = 'rgba(130, 12, 0, 0.42)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 16;
    const rg = ctx.createLinearGradient(-95, -90, 95, 90);
    rg.addColorStop(0, '#ff5940'); rg.addColorStop(0.55, '#e11d24'); rg.addColorStop(1, '#8c0814');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.roundRect(-95, -82, 190, 152, 28); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-12, 66); ctx.lineTo(18, 98); ctx.lineTo(34, 66); ctx.closePath(); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(0, 28);
    ctx.bezierCurveTo(-52, -8, -48, -56, -16, -54); ctx.bezierCurveTo(-4, -52, 0, -40, 0, -34);
    ctx.bezierCurveTo(0, -40, 4, -52, 16, -54); ctx.bezierCurveTo(48, -56, 52, -8, 0, 28); ctx.fill();
    ctx.restore();

    // Esfera 3D naranja
    (function(){
      const x = 678, y = cy0 + 82, r = 104;
      ctx.save(); ctx.filter = 'blur(22px)'; ctx.fillStyle = 'rgba(120, 22, 0, 0.42)';
      ctx.beginPath(); ctx.arc(x + 8, y + 18, r * 0.94, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      const g = ctx.createRadialGradient(x - 36, y - 38, 8, x, y, r);
      g.addColorStop(0, '#ffb94d'); g.addColorStop(0.45, '#f94f0c'); g.addColorStop(1, '#8f1700');
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    })();

    // Medallón 3D amarillo con sonrisa
    (function(){
      const x = 380, y = cy0 + 25, r = 68;
      ctx.save(); ctx.shadowColor = 'rgba(30, 8, 80, 0.42)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 10;
      const g = ctx.createRadialGradient(x - 22, y - 24, 6, x, y, r);
      g.addColorStop(0, '#fff494'); g.addColorStop(0.55, '#fbbf24'); g.addColorStop(1, '#c26d00');
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#3b155c';
      ctx.beginPath(); ctx.arc(x - 18, y - 10, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 18, y - 10, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3b155c'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y + 2, 24, 0.22 * Math.PI, 0.78 * Math.PI); ctx.stroke();
    })();

    // Botón 3D verde check
    (function(){
      const x = 298, y = cy0 + 265, r = 66;
      ctx.save(); ctx.shadowColor = 'rgba(95, 50, 0, 0.38)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 12;
      const g = ctx.createRadialGradient(x - 22, y - 24, 6, x, y, r);
      g.addColorStop(0, '#bbf76a'); g.addColorStop(0.55, '#4ade24'); g.addColorStop(1, '#15803d');
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 13; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(x - 24, y + 2); ctx.lineTo(x - 6, y + 20); ctx.lineTo(x + 28, y - 18); ctx.stroke();
    })();
  `);
}

/**
 * 12) Tipografía 3D Extruida Metálica + Destellos Anamórficos Dorados (Referencia: flyer party.png)
 */
function script3dGoldStageTitle(canvasId, W, H, line1, line2, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    c.width = ${W}; c.height = ${H};
    const ctx = c.getContext('2d');

    async function draw() {
      try { await document.fonts.ready; } catch {}
      const l1 = ${JSON.stringify(String(line1 || 'TRIMIX').toUpperCase())};
      const l2 = ${JSON.stringify(String(line2 || 'STUDIO').toUpperCase())};

      function fitSize(text, maxW, maxPx, minPx) {
        let px = maxPx;
        while (px > minPx) {
          ctx.font = '900 ' + px + 'px "Bungee", "Archivo Black", "Anton", sans-serif';
          if (ctx.measureText(text).width <= maxW) break;
          px -= 4;
        }
        return px;
      }

      const cx = ${W / 2};
      const splitIfLong = (str) => {
        const words = String(str || '').trim().split(/\s+/).filter(Boolean);
        if (str.length <= 16 || words.length < 2) return [str];
        let best = 1, bestDiff = Infinity;
        for (let i = 1; i < words.length; i++) {
          const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
          if (diff < bestDiff) { bestDiff = diff; best = i; }
        }
        return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
      };
      const allLines = [...splitIfLong(l1), ...splitIfLong(l2)];
      const baseTop = ${isStory ? 920 : 665};
      const lineStep = allLines.length <= 2 ? ${isStory ? 195 : 165} : ${isStory ? 118 : 94};
      const maxPx = allLines.length <= 2 ? ${isStory ? 176 : 148} : ${isStory ? 104 : 84};

      function renderExtruded(text, x, y, size) {
        ctx.save();
        ctx.font = '900 ' + size + 'px "Bungee", "Archivo Black", "Anton", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.save();
        ctx.shadowColor = 'rgba(20, 4, 0, 0.85)';
        ctx.shadowBlur = 42; ctx.shadowOffsetX = 24; ctx.shadowOffsetY = 30;
        ctx.fillStyle = '#1c0600';
        ctx.fillText(text, x + 22, y + 20);
        ctx.restore();

        const depth = Math.min(26, Math.max(12, Math.round(size * 0.16)));
        for (let i = depth; i >= 1; i--) {
          const t = i / depth;
          const lum = Math.round(188 - t * 145);
          ctx.fillStyle = 'rgb(' + lum + ',' + Math.round(lum * 0.92) + ',' + Math.round(lum * 0.82) + ')';
          ctx.fillText(text, x + i * 0.92, y + i * 0.72);
        }

        const fg = ctx.createLinearGradient(x, y - size * 0.55, x, y + size * 0.55);
        fg.addColorStop(0.00, '#ffffff');
        fg.addColorStop(0.42, '#f8fafc');
        fg.addColorStop(0.55, '#cbd5e1');
        fg.addColorStop(0.82, '#f1f5f9');
        fg.addColorStop(1.00, '#94a3b8');
        ctx.fillStyle = fg;
        ctx.fillText(text, x, y);

        ctx.strokeStyle = 'rgba(255,255,255,0.82)';
        ctx.lineWidth = 2.5;
        ctx.strokeText(text, x, y);
        ctx.restore();
      }

      for (let idx = 0; idx < allLines.length; idx++) {
        const txt = allLines[idx];
        const sz = fitSize(txt, 920, maxPx, 28);
        renderExtruded(txt, cx, baseTop + idx * lineStep, sz);
      }

      function drawFlare(fx, fy, w) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const g1 = ctx.createRadialGradient(fx, fy, 2, fx, fy, w * 0.36);
        g1.addColorStop(0, 'rgba(255, 255, 235, 1)');
        g1.addColorStop(0.22, 'rgba(255, 200, 50, 0.88)');
        g1.addColorStop(0.6, 'rgba(255, 110, 0, 0.32)');
        g1.addColorStop(1, 'rgba(255, 80, 0, 0)');
        ctx.fillStyle = g1;
        ctx.fillRect(fx - w * 0.4, fy - w * 0.4, w * 0.8, w * 0.8);

        const hg = ctx.createLinearGradient(fx - w, fy, fx + w, fy);
        hg.addColorStop(0, 'rgba(255, 160, 0, 0)');
        hg.addColorStop(0.35, 'rgba(255, 185, 30, 0.72)');
        hg.addColorStop(0.5, 'rgba(255, 255, 240, 1)');
        hg.addColorStop(0.65, 'rgba(255, 185, 30, 0.72)');
        hg.addColorStop(1, 'rgba(255, 160, 0, 0)');
        ctx.fillStyle = hg;
        ctx.fillRect(fx - w, fy - 7, w * 2, 14);
        ctx.restore();
      }

      drawFlare(cx - 180, y1 + s1 * 0.42, 460);
      drawFlare(cx + 150, y1 + s1 * 0.42, 420);
      drawFlare(cx - 260, y2 + s2 * 0.42, 390);
      drawFlare(cx + 190, y2 + s2 * 0.42, 390);
    }
    draw();
  `);
}

/**
 * 13) Objetos voladores 3D brillantes para Super Sale Lightning
 */
function script3dSuperSaleProps(canvasId, W, H, isStory) {
  return wrapCanvasScript(`
    const c = document.getElementById(${JSON.stringify(canvasId)});
    if (!c) return;
    c.width = ${W}; c.height = ${H};
    const ctx = c.getContext('2d');
    const sy = ${H / 1350};

    function drawDisc(x, y, rx, ry, rot, c0, c1, c2) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.shadowColor = 'rgba(18, 2, 45, 0.55)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 18;
      ctx.fillStyle = c2; ctx.beginPath(); ctx.ellipse(0, 14, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
      g.addColorStop(0, c0); g.addColorStop(0.55, c1); g.addColorStop(1, c2);
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.restore();
    }
    function drawDart(x, y, scale, rot, cLight, cDark) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
      ctx.shadowColor = 'rgba(15, 0, 42, 0.5)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 14;
      ctx.fillStyle = cLight; ctx.beginPath(); ctx.moveTo(0, -64); ctx.lineTo(-42, 54); ctx.lineTo(0, 26); ctx.closePath(); ctx.fill();
      ctx.fillStyle = cDark; ctx.beginPath(); ctx.moveTo(0, -64); ctx.lineTo(42, 54); ctx.lineTo(0, 26); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    function drawOrb(x, y, r, c0, c1, c2) {
      const g = ctx.createRadialGradient(x - r*0.35, y - r*0.35, 2, x, y, r);
      g.addColorStop(0, c0); g.addColorStop(0.55, c1); g.addColorStop(1, c2);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    }

    drawDart(275, 315 * sy, 1.35, 2.85, '#ffb703', '#ea580c');
    drawDart(695, 325 * sy, 0.92, 3.45, '#fb923c', '#c2410c');
    drawDart(95, 920 * sy, 1.85, 0.92, '#38bdf8', '#1d4ed8');
    drawDart(960, 895 * sy, 0.85, -1.95, '#fb923c', '#c2410c');
    drawDisc(145, 425 * sy, 74, 24, 0.55, '#bae6fd', '#0ea5e9', '#1d4ed8');
    drawDisc(980, 720 * sy, 148, 48, 0.52, '#bae6fd', '#38bdf8', '#1e40af');
    drawDisc(245, 1020 * sy, 128, 44, -0.58, '#fde047', '#f97316', '#9a3412');
    drawOrb(495, 385 * sy, 18, '#bae6fd', '#38bdf8', '#1d4ed8');
    drawOrb(118, 745 * sy, 22, '#fde047', '#f97316', '#9a3412');
    drawOrb(945, 815 * sy, 26, '#fde047', '#f97316', '#9a3412');
    drawOrb(850, 1095 * sy, 28, '#bae6fd', '#38bdf8', '#1e40af');
  `);
}

module.exports = {
  wrapCanvasScript,
  script3dRainbowCoil,
  script3dFluidAqua,
  script3dPearlescentMetaballs,
  script3dChromeKnot,
  script3dLiquidChromeWave,
  script3dNeonPebbles,
  script3dClayBlush,
  script3dMetalMonoliths,
  script3dUltimateArcs,
  script3dY2kToys,
  script3dSocialCluster,
  script3dGoldStageTitle,
  script3dSuperSaleProps
};
