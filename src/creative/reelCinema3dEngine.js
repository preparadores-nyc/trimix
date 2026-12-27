'use strict';

/**
 * Motor Trimix Cinema 3D (Three.js WebGL 2.0 · 100% Gratis · 30fps · 1080×1920)
 * Inspirado en el estilo cinematográfico Pixar/estilizado con puertas mágicas iluminadas,
 * personaje 3D articulado, transición cámara dolly atravesando portales de luz volumétrica,
 * cielo atardecer -> dorado -> noche con fuegos artificiales y cierre cristal 3D.
 */

const fs = require('node:fs');
const path = require('node:path');

const THREE_BUILD_DIR = path.join(__dirname, '..', '..', 'node_modules', 'three', 'build');

/**
 * Registra una ruta local en Playwright para servir Three.js ES modules 100% offline
 * sin depender de CDN externos ni internet.
 */
async function attachOfflineThreeRoute(page) {
  if (!page || page.__trimixThreeRouteAttached) return;
  await page.route('https://trimix.local/three/*', async (route) => {
    const reqUrl = route.request().url();
    const fileName = path.basename(reqUrl.split('?')[0]);
    const allowed = new Set(['three.module.js', 'three.core.js']);
    if (!allowed.has(fileName)) return route.abort();
    const fullPath = path.join(THREE_BUILD_DIR, fileName);
    if (!fs.existsSync(fullPath)) return route.abort();
    const body = fs.readFileSync(fullPath);
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript; charset=utf-8',
      body
    });
  });
  page.__trimixThreeRouteAttached = true;
}

function buildCinema3dReelHtml({
  logoDataUri = '',
  storyboard,
  captionChunks = []
}) {
  const payload = {
    logoDataUri: logoDataUri || '',
    style: 'cinema_3d',
    showCaptions: storyboard?.showCaptions !== false,
    durationSec: Number(storyboard?.durationSec || 12.0),
    palette: storyboard?.palette || {
      bgA: '#16113a',
      bgB: '#4c1d95',
      accent: '#38bdf8',
      accent2: '#f59e0b',
      ink: '#ffffff',
      soft: 'rgba(241,245,249,0.92)'
    },
    scenes: storyboard?.scenes || [],
    endCard: storyboard?.endCard || {
      brandName: 'Tu Marca',
      productName: 'Tu Servicio',
      price: '',
      ctaLabel: 'SOLICITAR AHORA',
      website: '',
      whatsapp: ''
    },
    captionChunks: captionChunks || []
  };

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&family=Montserrat:wght@700;800;900&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; overflow: hidden; background: #090b18; }
  #outCanvas { display: block; width: 1080px; height: 1920px; }
  #glCanvas, #hudCanvas { display: none; }
</style>
</head>
<body>
<canvas id="outCanvas" width="1080" height="1920"></canvas>
<canvas id="glCanvas" width="1080" height="1920"></canvas>
<canvas id="hudCanvas" width="1080" height="1920"></canvas>

<script type="module">
import * as THREE from 'https://trimix.local/three/three.module.js';

const CFG = ${JSON.stringify(payload)};
const W = 1080, H = 1920;
const DUR = CFG.durationSec;
const T1 = DUR * 0.27;
const T2 = DUR * 0.54;
const T3 = DUR * 0.78;
const PAL = CFG.palette;

const outCv = document.getElementById('outCanvas');
const outCtx = outCv.getContext('2d');
const glCv = document.getElementById('glCanvas');
const hudCv = document.getElementById('hudCanvas');
const hudCtx = hudCv.getContext('2d');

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

let logoImg = null;
function loadImg(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

// =========================================================================
// 1. RENDERIZADOR WEBGL 2.0 + TEXTURAS PICTÓRICAS PROCEDURALES (ESTILO PIXAR)
// =========================================================================
const renderer = new THREE.WebGLRenderer({
  canvas: glCv,
  antialias: true,
  alpha: false,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance'
});
renderer.setSize(W, H, false);
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x161138, 0.032);

const camera = new THREE.PerspectiveCamera(44, W / H, 0.1, 140);
camera.position.set(0, 2.35, 9.5);

// Textura pictórica de adoquines húmedos estilo película animada
function createCobbleTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const c = cv.getContext('2d');
  c.fillStyle = '#241c4a';
  c.fillRect(0, 0, 512, 512);
  const rows = 8, cols = 6;
  const rh = 512 / rows, cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + off + 4;
      const y = r * rh + 4;
      const hue = 248 + ((r * 7 + col * 13) % 24) - 12;
      const lum = 26 + ((r * 11 + col * 5) % 12);
      c.fillStyle = 'hsl(' + hue + ', 36%, ' + lum + '%)';
      c.beginPath();
      c.roundRect(x, y, cw - 8, rh - 8, 12);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fillRect(x + 8, y + 6, cw - 24, 6);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Textura pictórica de cielo con gradiente cinematográfico dinámico
function createSkyTexture(cTop, cMid, cBot) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, cTop);
  g.addColorStop(0.55, cMid);
  g.addColorStop(1, cBot);
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 512);
  // Nubes suaves pintadas a mano
  for (let i = 0; i < 24; i++) {
    const rx = (i * 97) % 512;
    const ry = 170 + ((i * 53) % 210);
    const rad = 45 + (i % 4) * 28;
    const cg = c.createRadialGradient(rx, ry, 4, rx, ry, rad);
    cg.addColorStop(0, 'rgba(255,220,245,0.20)');
    cg.addColorStop(1, 'rgba(255,220,245,0)');
    c.fillStyle = cg;
    c.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const skyTwilightTex = createSkyTexture('#101238', '#3b1d7a', '#db6fa1');
const skyGoldenTex = createSkyTexture('#2563eb', '#a855f7', '#fbbf24');
const skyNightTex = createSkyTexture('#04091f', '#0f235a', '#254c9e');

const skyGeo = new THREE.SphereGeometry(75, 32, 24);
const skyMatA = new THREE.MeshBasicMaterial({ map: skyTwilightTex, side: THREE.BackSide });
const skyMatB = new THREE.MeshBasicMaterial({ map: skyGoldenTex, side: THREE.BackSide, transparent: true, opacity: 0 });
const skyMatC = new THREE.MeshBasicMaterial({ map: skyNightTex, side: THREE.BackSide, transparent: true, opacity: 0 });
const skyDomeA = new THREE.Mesh(skyGeo, skyMatA);
const skyDomeB = new THREE.Mesh(new THREE.SphereGeometry(74, 32, 24), skyMatB);
const skyDomeC = new THREE.Mesh(new THREE.SphereGeometry(73, 32, 24), skyMatC);
scene.add(skyDomeA, skyDomeB, skyDomeC);

// Luces cinematográficas (contraste cálido vs frío estilo Pixar)
const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x3b1d5e, 1.05);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
keyLight.position.set(5, 10, 7);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 35;
scene.add(keyLight);

const portalGlowLight = new THREE.PointLight(0x38bdf8, 8.5, 22, 1.5);
portalGlowLight.position.set(0, 2.8, 0.2);
scene.add(portalGlowLight);

const rimPinkLight = new THREE.PointLight(0xf472b6, 5.0, 20, 1.6);
rimPinkLight.position.set(-4.5, 4.2, 4.0);
scene.add(rimPinkLight);

const warmChamberLight = new THREE.PointLight(0xfbbf24, 9.0, 24, 1.4);
warmChamberLight.position.set(0, 4.0, -7.0);
scene.add(warmChamberLight);

// Suelo de adoquines brillantes
const cobbleTex = createCobbleTexture();
const floorMat = new THREE.MeshStandardMaterial({
  map: cobbleTex,
  roughness: 0.36,
  metalness: 0.14
});
const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 70), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// =========================================================================
// 2. PERSONAJE 3D ESTILIZADO TIPO PIXAR (ARTICULADO)
// =========================================================================
function buildPixarHero() {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshPhysicalMaterial({ color: 0xffd7ba, emissive: 0x4a2416, emissiveIntensity: 0.24, roughness: 0.42, clearcoat: 0.12 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b2114, roughness: 0.52 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
  const starMat = new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xbe185d, emissiveIntensity: 0.35, roughness: 0.3 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.62 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.38 });
  const scrunchieMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4, roughness: 0.3 });
  const headphoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.22 });

  // Piernas + zapatos
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.55, 8, 14), pantsMat);
  legL.position.set(-0.2, 0.48, 0); legL.castShadow = true;
  const legR = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.55, 8, 14), pantsMat);
  legR.position.set(0.2, 0.48, 0); legR.castShadow = true;
  const shoeL = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), shoeMat);
  shoeL.scale.set(1, 0.65, 1.45); shoeL.position.set(-0.2, 0.11, 0.06);
  const shoeR = shoeL.clone(); shoeR.position.set(0.2, 0.11, 0.06);
  root.add(legL, legR, shoeL, shoeR);

  // Torso (camiseta holgada + estrella frontal)
  const torso = new THREE.Group();
  torso.position.set(0, 1.28, 0);
  const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.52, 12, 20), shirtMat);
  bodyMesh.castShadow = true;
  torso.add(bodyMesh);
  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), starMat);
  emblem.scale.set(1, 1, 0.28);
  emblem.position.set(0, 0.06, 0.35);
  torso.add(emblem);
  root.add(torso);

  // Brazos articulados
  const armL = new THREE.Group();
  armL.position.set(-0.44, 1.48, 0);
  const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.48, 8, 14), shirtMat);
  armLMesh.position.set(0, -0.26, 0); armLMesh.castShadow = true;
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 14), skinMat);
  handL.position.set(0, -0.58, 0);
  // Brazalete luminoso rosa estilo referencia
  const braceL = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.118, 0.18, 16), shoeMat);
  braceL.position.set(0, -0.45, 0);
  armL.add(armLMesh, braceL, handL);

  const armR = new THREE.Group();
  armR.position.set(0.44, 1.48, 0);
  const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.48, 8, 14), shirtMat);
  armRMesh.position.set(0, -0.26, 0); armRMesh.castShadow = true;
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 14), skinMat);
  handR.position.set(0, -0.58, 0);
  armR.add(armRMesh, handR);
  root.add(armL, armR);

  // Cabeza grande expresiva estilo Pixar
  const head = new THREE.Group();
  head.position.set(0, 2.08, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.46, 28, 24), skinMat);
  skull.scale.set(1.03, 0.98, 0.98);
  skull.castShadow = true;
  head.add(skull);

  // Cabello estilizado inclinado hacia atrás (frente despejada y rostro iluminado tipo Pixar)
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.49, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.48), hairMat);
  hairCap.position.set(0, 0.06, -0.05);
  hairCap.rotation.x = -0.34;
  head.add(hairCap);
  const pigtailL = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 16), hairMat);
  pigtailL.position.set(-0.52, 0.14, -0.10);
  const pigtailR = pigtailL.clone(); pigtailR.position.set(0.52, 0.14, -0.10);
  const scrL = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 10, 20), scrunchieMat);
  scrL.position.set(-0.42, 0.16, -0.05); scrL.rotation.y = Math.PI / 2;
  const scrR = scrL.clone(); scrR.position.set(0.42, 0.16, -0.05);
  head.add(pigtailL, pigtailR, scrL, scrR);

  // Audífonos plateados alrededor del cuello / orejas
  const hpBand = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.04, 12, 28, Math.PI), headphoneMat);
  hpBand.position.set(0, 0.06, 0);
  const hpCupL = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.09, 18), headphoneMat);
  hpCupL.rotation.z = Math.PI / 2; hpCupL.position.set(-0.48, 0.0, 0.02);
  const hpCupR = hpCupL.clone(); hpCupR.position.set(0.48, 0.0, 0.02);
  head.add(hpBand, hpCupL, hpCupR);

  // Ojos grandes brillantes + destello especular + mejillas rosadas
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const irisMat = new THREE.MeshPhysicalMaterial({ color: 0x3b1f14, roughness: 0.08, clearcoat: 1.0 });
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.42 });
  for (const sx of [-1, 1]) {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 16), eyeWhiteMat);
    eyeW.position.set(sx * 0.16, 0.02, 0.39);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 14), irisMat);
    iris.position.set(sx * 0.16, 0.02, 0.44);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), eyeWhiteMat);
    glint.position.set(sx * 0.14, 0.05, 0.495);
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.075, 16), blushMat);
    blush.position.set(sx * 0.25, -0.09, 0.41);
    blush.rotation.y = sx * 0.35;
    head.add(eyeW, iris, glint, blush);
  }
  // Sonrisa cálida
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 16, Math.PI), new THREE.MeshBasicMaterial({ color: 0x9f1239 }));
  smile.position.set(0, -0.11, 0.43);
  smile.rotation.z = Math.PI;
  head.add(smile);

  root.add(head);
  return { root, head, torso, armL, armR, legL, legR };
}

const hero = buildPixarHero();
hero.root.position.set(-0.95, 0, 3.2);
hero.root.rotation.y = 0.32;
scene.add(hero.root);

// =========================================================================
// 3. PUERTA PORTAL MÁGICA ART NOUVEAU + RAYOS DE LUZ VOLUMÉTRICOS
// =========================================================================
function buildMagicalPortal(zPos, scale = 1, hueHex = 0x38bdf8) {
  const g = new THREE.Group();
  g.position.set(0, 0, zPos);
  g.scale.setScalar(scale);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x45281c, roughness: 0.48, metalness: 0.15 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.82, roughness: 0.24 });
  const rimGlowMat = new THREE.MeshBasicMaterial({ color: hueHex });

  // Pilares y arco superior del portal
  const colL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.0, 0.42), frameMat);
  colL.position.set(-1.55, 2.0, 0); colL.castShadow = true;
  const colR = colL.clone(); colR.position.set(1.55, 2.0, 0);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.22, 16, 36, Math.PI), frameMat);
  arch.position.set(0, 3.9, 0);
  const neonArch = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.065, 12, 36, Math.PI), rimGlowMat);
  neonArch.position.set(0, 3.9, 0.16);
  const neonL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.9, 10), rimGlowMat);
  neonL.position.set(-1.38, 1.95, 0.16);
  const neonR = neonL.clone(); neonR.position.set(1.38, 1.95, 0.16);
  g.add(colL, colR, arch, neonArch, neonL, neonR);

  // Hojas de puerta con bisagras reales que se abren suavemente
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x6b3c28, roughness: 0.44, metalness: 0.1 });
  const pivotL = new THREE.Group();
  pivotL.position.set(-1.36, 0, 0);
  const leafL = new THREE.Mesh(new THREE.BoxGeometry(1.34, 3.95, 0.14), doorMat);
  leafL.position.set(0.67, 1.98, 0); leafL.castShadow = true;
  const knobL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), goldMat);
  knobL.position.set(1.16, 1.9, 0.12);
  pivotL.add(leafL, knobL);

  const pivotR = new THREE.Group();
  pivotR.position.set(1.36, 0, 0);
  const leafR = new THREE.Mesh(new THREE.BoxGeometry(1.34, 3.95, 0.14), doorMat);
  leafR.position.set(-0.67, 1.98, 0); leafR.castShadow = true;
  const knobR = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), goldMat);
  knobR.position.set(-1.16, 1.9, 0.12);
  pivotR.add(leafR, knobR);
  g.add(pivotL, pivotR);

  // Plano interior luminoso (resplandor mágico del portal)
  const portalCoreMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide
  });
  const portalCore = new THREE.Mesh(new THREE.PlaneGeometry(2.75, 4.9), portalCoreMat);
  portalCore.position.set(0, 2.45, -0.14);
  g.add(portalCore);

  // Cono de luz volumétrica derramándose por la puerta (firma visual de la referencia)
  const beamMat = new THREE.MeshBasicMaterial({
    color: hueHex,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(3.2, 7.5, 24, 1, true), beamMat);
  beam.rotation.x = Math.PI / 2;
  beam.position.set(0, 2.1, 3.4);
  g.add(beam);

  return { group: g, pivotL, pivotR, portalCoreMat, beamMat };
}

const mainPortal = buildMagicalPortal(0, 1.0, 0x38bdf8);
scene.add(mainPortal.group);

// Portales secundarios flotantes a los costados (avenida mágica del video de referencia)
const sidePortals = [];
[
  { x: -4.2, z: -2.5, ry: 0.55, hue: 0xf472b6 },
  { x: 4.3, z: -3.2, ry: -0.52, hue: 0x38bdf8 },
  { x: -3.8, z: -8.5, ry: 0.4, hue: 0xfbbf24 },
  { x: 3.9, z: -9.0, ry: -0.42, hue: 0xa855f7 }
].forEach((cfg) => {
  const sp = buildMagicalPortal(0, 0.62, cfg.hue);
  sp.group.position.set(cfg.x, 0.4, cfg.z);
  sp.group.rotation.y = cfg.ry;
  sp.pivotL.rotation.y = -0.35;
  sp.pivotR.rotation.y = 0.35;
  scene.add(sp.group);
  sidePortals.push(sp.group);
});

// Faroles cálidos dorados flotantes en el camino
const lanterns = [];
const lanternMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
const capMat = new THREE.MeshStandardMaterial({ color: 0x78350f, metalness: 0.6, roughness: 0.3 });
[[-2.5, 2.3, 4.8], [2.5, 2.5, 4.2], [-2.8, 2.7, -4.5], [2.8, 2.6, -5.2]].forEach(([x, y, z], i) => {
  const lg = new THREE.Group();
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), lanternMat);
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.22, 12), capMat);
  top.position.y = 0.24;
  lg.add(globe, top);
  lg.position.set(x, y, z);
  lg.userData = { baseY: y, phase: i * 1.4 };
  scene.add(lg);
  lanterns.push(lg);
});

// =========================================================================
// 4. PEDESTAL LUMINOSO + OBJETO 3D DEL NEGOCIO (TRAS ABRIR EL PORTAL)
// =========================================================================
const chamberGroup = new THREE.Group();
chamberGroup.position.set(0, 0, -7.2);
const pedestal = new THREE.Mesh(
  new THREE.CylinderGeometry(1.35, 1.65, 0.42, 32),
  new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.18, metalness: 0.2, clearcoat: 0.85 })
);
pedestal.position.y = 0.21;
pedestal.receiveShadow = true;
const pedRing = new THREE.Mesh(
  new THREE.TorusGeometry(1.48, 0.045, 12, 48),
  new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
);
pedRing.rotation.x = Math.PI / 2;
pedRing.position.y = 0.44;
chamberGroup.add(pedestal, pedRing);

// Escultura 3D central de cristal/oro adaptada al prop del prompt
function buildHeroProp3d(propType) {
  const grp = new THREE.Group();
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.18,
    transmission: 0.55,
    thickness: 1.2,
    clearcoat: 1.0
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.88, roughness: 0.18, emissive: 0x92400e, emissiveIntensity: 0.2 });
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xec4899, metalness: 0.35, roughness: 0.22, emissive: 0x9d174d, emissiveIntensity: 0.3 });

  if (propType === 'clock') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.24, 32), goldMat);
    body.rotation.x = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.28, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }));
    face.rotation.x = Math.PI / 2;
    const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.08), pinkMat);
    h1.position.set(0, 0.18, 0.16);
    const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.08), crystalMat);
    h2.position.set(0.16, 0, 0.16);
    grp.add(body, face, h1, h2);
  } else if (propType === 'doc') {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.65, 0.16), crystalMat);
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 24), goldMat);
    seal.rotation.x = Math.PI / 2;
    seal.position.set(0.32, -0.45, 0.06);
    grp.add(slab, seal);
  } else if (propType === 'money') {
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.22, 36), goldMat);
    coin.rotation.x = Math.PI / 2;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), pinkMat);
    gem.position.z = 0.14;
    grp.add(coin, gem);
  } else if (propType === 'phone') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.75, 0.14), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.2 }));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.56), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    scr.position.z = 0.08;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.04, 12, 32), pinkMat);
    grp.add(body, scr, halo);
  } else {
    // Cristal mágico multifaceta + anillos dorados (estrella / cohete / esperanza)
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 1), crystalMat);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.05, 14, 48), goldMat);
    ring1.rotation.x = Math.PI / 3;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.045, 14, 48), pinkMat);
    ring2.rotation.y = Math.PI / 3;
    grp.add(core, ring1, ring2);
  }
  return grp;
}

const mainPropType = CFG.scenes?.[0]?.prop || 'star';
const heroProp3d = buildHeroProp3d(mainPropType);
heroProp3d.position.set(0, 2.25, 0);
chamberGroup.add(heroProp3d);
scene.add(chamberGroup);

// =========================================================================
// 5. PARTÍCULAS LUMINISCENTES + FUEGOS ARTIFICIALES 3D (CLÍMAX ESTADIO)
// =========================================================================
const dustCount = 260;
const dustPos = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) {
  dustPos[i * 3] = (Math.sin(i * 12.9898) * 12);
  dustPos[i * 3 + 1] = 0.4 + ((i * 0.37) % 8.5);
  dustPos[i * 3 + 2] = 6 - ((i * 0.61) % 24);
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
// Textura circular brillante para partículas y fuegos artificiales 3D
function createGlowSpriteTex() {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}
const glowSpriteTex = createGlowSpriteTex();

const dustMat = new THREE.PointsMaterial({
  color: 0xfef08a,
  map: glowSpriteTex,
  size: 0.24,
  transparent: true,
  opacity: 0.85,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});
const dustPoints = new THREE.Points(dustGeo, dustMat);
scene.add(dustPoints);

// 5 Fuegos artificiales 3D expansivos bien encuadrados en el cielo superior (azul eléctrico, dorado, rosa)
const fireworks = [];
const fwSpecs = [
  { x: -1.6, y: 3.9, z: -10.8, col: 0x38bdf8, offset: 0.15 },
  { x: 1.7, y: 4.4, z: -11.2, col: 0xfbbf24, offset: 0.45 },
  { x: 0.0, y: 5.0, z: -11.5, col: 0xf472b6, offset: 0.72 },
  { x: -1.2, y: 5.4, z: -11.8, col: 0x67e8f9, offset: 0.92 },
  { x: 1.4, y: 3.4, z: -10.5, col: 0xfde047, offset: 0.28 }
];
for (const sp of fwSpecs) {
  const n = 120;
  const dirs = [];
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const phi = Math.acos(1 - 2 * (i + 0.5) / n);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const radialVar = 0.65 + (i % 5) * 0.11;
    dirs.push([Math.sin(phi) * Math.cos(theta) * radialVar, Math.cos(phi) * radialVar, Math.sin(phi) * Math.sin(theta) * radialVar]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.PointsMaterial({
    color: sp.col,
    map: glowSpriteTex,
    size: 0.52,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const pts = new THREE.Points(geo, mat);
  pts.position.set(sp.x, sp.y, sp.z);
  scene.add(pts);
  fireworks.push({ pts, geo, mat, dirs, offset: sp.offset });
}

// =========================================================================
// 6. OVERLAY EDITORIAL CINEMATOGRÁFICO (TEXTOS COMPLETOS + SUBTÍTULOS + CTA)
// =========================================================================
function drawRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function wrapLines(ctx, text, maxWidth, fontStr) {
  ctx.font = fontStr;
  const words = String(text || '').trim().split(/\\s+/).filter(Boolean);
  if (!words.length) return [];
  const out = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const cand = cur + ' ' + words[i];
    if (ctx.measureText(cand).width <= maxWidth) cur = cand;
    else { out.push(cur); cur = words[i]; }
  }
  out.push(cur);
  return out;
}

function drawFittedTextBlock(ctx, text, cx, topY, maxW, maxLines, startFs, minFs, weight, family, color, lhMult = 1.2) {
  let fs = startFs;
  let lines = wrapLines(ctx, text, maxW, weight + ' ' + fs + 'px ' + family);
  while (fs > minFs && (lines.length > maxLines || lines.some((ln) => {
    ctx.font = weight + ' ' + fs + 'px ' + family;
    return ctx.measureText(ln).width > maxW;
  }))) {
    fs -= 3;
    lines = wrapLines(ctx, text, maxW, weight + ' ' + fs + 'px ' + family);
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

function drawCinemaHud(t) {
  const ctx = hudCtx;
  ctx.clearRect(0, 0, W, H);

  // Viñeta óptica de lente de cine (depth-of-field vibe)
  const vig = ctx.createRadialGradient(W / 2, H * 0.44, 340, W / 2, H * 0.48, 1180);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4,7,20,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // Barra superior de progreso
  const p = clamp(t / DUR, 0, 1);
  drawRoundedRect(ctx, 48, 58, W - 96, 9, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fill();
  const barG = ctx.createLinearGradient(48, 0, W - 48, 0);
  barG.addColorStop(0, '#38bdf8');
  barG.addColorStop(0.5, '#f472b6');
  barG.addColorStop(1, '#fbbf24');
  drawRoundedRect(ctx, 48, 58, Math.max(12, (W - 96) * p), 9, 5);
  ctx.fillStyle = barG;
  ctx.fill();

  if (t < T3) {
    const sIdx = t < T1 ? 0 : (t < T2 ? 1 : 2);
    const tLocal = sIdx === 0 ? t : (sIdx === 1 ? t - T1 : t - T2);
    const scData = CFG.scenes[sIdx] || CFG.scenes[0] || { kicker: 'HISTORIA', headline: CFG.endCard.productName, body: '' };
    const fadeIn = easeOutCubic(seg(tLocal, 0, 0.35));
    const pop = clamp(spring(tLocal - 0.06, 12, 13), 0.7, 1.03);

    // Kicker superior translúcido estilo título de cine
    ctx.save();
    ctx.globalAlpha = fadeIn;
    ctx.translate(W / 2, 174);
    ctx.scale(pop, pop);
    const kTxt = scData.kicker || 'HISTORIA 3D';
    ctx.font = '800 28px "Montserrat", sans-serif';
    const kw = Math.min(820, ctx.measureText(kTxt).width + 68);
    drawRoundedRect(ctx, -kw / 2, -30, kw, 60, 30);
    ctx.fillStyle = 'rgba(10, 16, 38, 0.66)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(kTxt, 0, 1);
    ctx.restore();

    // Tarjeta narrativa inferior translúcida (deja el 60% superior libre para el mundo 3D)
    ctx.save();
    ctx.globalAlpha = fadeIn;
    ctx.translate(W / 2, 1235);
    ctx.scale(pop, pop);
    drawRoundedRect(ctx, -455, -165, 910, 330, 36);
    const cg = ctx.createLinearGradient(0, -165, 0, 165);
    cg.addColorStop(0, 'rgba(9, 14, 34, 0.76)');
    cg.addColorStop(1, 'rgba(15, 23, 52, 0.88)');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const ny = drawFittedTextBlock(ctx, scData.headline || '', 0, -76, 810, 2, 50, 32, '900', '"Montserrat", sans-serif', '#ffffff', 1.16);
    drawFittedTextBlock(ctx, scData.body || '', 0, Math.max(22, ny + 18), 810, 3, 36, 25, '600', '"Plus Jakarta Sans", sans-serif', '#e0f2fe', 1.30);
    ctx.restore();

    // Subtítulos cinéticos opcionales
    if (CFG.showCaptions) {
      const cap = CFG.captionChunks.find((c) => t >= c.s && t < c.e);
      if (cap && cap.words && cap.words.length) {
        const lt = t - cap.s;
        const fadeOut = 1 - seg(t, cap.e - 0.14, cap.e);
        const sc = (lt < 0.24 ? clamp(spring(lt, 10, 16), 0.5, 1.1) : 1);
        ctx.save();
        ctx.globalAlpha = clamp(fadeOut, 0, 1);
        const fs = 64;
        ctx.font = '900 ' + fs + 'px "Montserrat", sans-serif';
        const sp = fs * 0.28;
        const ws = cap.words.map((w) => ({ ...w, w: ctx.measureText(w.txt).width }));
        const totalW = ws.reduce((a, b) => a + b.w, 0) + sp * Math.max(0, ws.length - 1);
        const fit = Math.min(1, 900 / Math.max(1, totalW));
        ctx.translate(W / 2, 1545);
        ctx.scale(sc * fit, sc * fit);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        let x = -totalW / 2;
        for (const w of ws) {
          ctx.lineWidth = 20;
          ctx.strokeStyle = '#050816';
          ctx.strokeText(w.txt, x, 6);
          ctx.strokeText(w.txt, x, 0);
          ctx.fillStyle = w.hi ? '#fde047' : '#ffffff';
          ctx.fillText(w.txt, x, 0);
          x += w.w + sp;
        }
        ctx.restore();
      }
    }
  } else {
    // Acto 4: Cierre cinematográfico sobre fuegos artificiales + título cristal 3D
    const tLocal = t - T3;
    const enter = easeOutCubic(seg(tLocal, 0, 0.52));
    const cardSc = clamp(spring(tLocal - 0.05, 12, 13), 0.74, 1.04);
    const ec = CFG.endCard;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 9, 26, ' + (0.48 * enter).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);

    ctx.translate(W / 2, H * 0.50);
    ctx.scale(cardSc, cardSc);
    ctx.globalAlpha = enter;

    const cw = 900, ch = 920;
    drawRoundedRect(ctx, -cw / 2, -ch / 2, cw, ch, 46);
    const cg = ctx.createLinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2);
    cg.addColorStop(0, 'rgba(15, 29, 68, 0.76)');
    cg.addColorStop(1, 'rgba(11, 18, 44, 0.88)');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.52)';
    ctx.lineWidth = 3;
    ctx.stroke();

    let curY = -ch / 2 + 100;
    if (logoImg) {
      const ls = 126;
      ctx.save();
      drawRoundedRect(ctx, -ls / 2, curY - ls / 2, ls, ls, 28);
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

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '800 32px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ec.brandName.toUpperCase(), 0, curY);
    curY += 74;

    // Título estilo cristal azul-blanco brillante (guiño directo al cierre de la referencia)
    curY = drawFittedTextBlock(ctx, ec.productName, 0, curY, cw - 150, 3, 62, 34, '900', '"Montserrat", sans-serif', '#ffffff', 1.18);

    if (ec.price) {
      curY += 20;
      ctx.fillStyle = '#fde047';
      ctx.font = '900 58px "Montserrat", sans-serif';
      ctx.fillText(ec.price, 0, curY);
      curY += 68;
    }

    const pulse = 1 + Math.sin(tLocal * 5.2) * 0.035;
    const btnW = 620, btnH = 108;
    const btnY = Math.min(ch / 2 - 190, Math.max(curY + 46, 130));
    ctx.save();
    ctx.translate(0, btnY);
    ctx.scale(pulse, pulse);
    drawRoundedRect(ctx, -btnW / 2, -btnH / 2, btnW, btnH, 54);
    const bg = ctx.createLinearGradient(-btnW / 2, 0, btnW / 2, 0);
    bg.addColorStop(0, '#0ea5e9');
    bg.addColorStop(0.5, '#ec4899');
    bg.addColorStop(1, '#f59e0b');
    ctx.fillStyle = bg;
    ctx.shadowColor = 'rgba(56, 189, 248, 0.55)';
    ctx.shadowBlur = 30;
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
      ctx.fillStyle = 'rgba(241,245,249,0.96)';
      ctx.fillText(contact, 0, ch / 2 - 68);
    }
    ctx.restore();
  }
}

// =========================================================================
// 7. FUNCIÓN DETERMINISTA DE TIMELINE 3D (FRAME EXACTO EN TIEMPO t)
// =========================================================================
function update3dWorld(t) {
  // Transición de cielo y atmósfera: Atardecer mágico -> Dorado -> Noche de fuegos artificiales
  const toGold = easeInOutCubic(seg(t, T1 - 0.5, T1 + 1.0));
  const toNight = easeInOutCubic(seg(t, T2 - 0.4, T2 + 0.9));
  skyMatB.opacity = toGold * (1 - toNight);
  skyMatC.opacity = toNight;

  const fogCol = new THREE.Color(0x161138);
  fogCol.lerp(new THREE.Color(0x3a205c), toGold * (1 - toNight));
  fogCol.lerp(new THREE.Color(0x060d26), toNight);
  scene.fog.color.copy(fogCol);

  // Apertura mágica de las puertas del portal (entreabierta con luz mágica desde Acto 1 -> abierta de par en par en Acto 2)
  const doorOpen = 0.22 + easeInOutCubic(seg(t, T1 * 0.2, T1 + 0.45)) * 1.48;
  mainPortal.pivotL.rotation.y = -doorOpen;
  mainPortal.pivotR.rotation.y = doorOpen;
  mainPortal.portalCoreMat.opacity = clamp(0.84 * (1 - seg(t, T1 + 0.1, T1 + 0.85)), 0, 0.88);
  mainPortal.beamMat.opacity = clamp(0.20 + Math.sin(t * 2.4) * 0.05 + doorOpen * 0.14 * (1 - toNight), 0.04, 0.38);
  portalGlowLight.intensity = 7.5 + doorOpen * 6.5 * (1 - toNight);

  // Movimiento cinematográfico de cámara (dolly push atravesando el portal -> órbita hacia fuegos artificiales)
  if (t < T1) {
    const u = easeInOutCubic(seg(t, 0, T1));
    camera.position.set(lerp(-0.2, 0.1, u), lerp(2.2, 2.35, u), lerp(9.2, 5.0, u));
    camera.lookAt(0, 2.05, -1.5);
  } else if (t < T2) {
    const u = easeInOutCubic(seg(t, T1, T2));
    camera.position.set(lerp(0.1, 0.75, u), lerp(2.35, 2.45, u), lerp(4.2, -1.4, u));
    camera.lookAt(0, 2.05, -7.2);
  } else if (t < T3) {
    const u = easeInOutCubic(seg(t, T2, T3));
    camera.position.set(lerp(0.6, 0.0, u), lerp(2.15, 2.35, u), lerp(-1.2, -0.2, u));
    camera.lookAt(0, lerp(2.4, 3.0, u), -11.0);
  } else {
    const u = easeOutCubic(seg(t, T3, DUR));
    camera.position.set(lerp(-0.4, 0.4, u), lerp(2.5, 2.8, u), lerp(-0.2, 0.6, u));
    camera.lookAt(0, 3.6, -11.0);
  }

  // Animación expresiva del personaje 3D Pixar (encuadrada limpiamente dentro del plano)
  const breathe = Math.sin(t * 3.2) * 0.04;
  hero.head.rotation.y = Math.sin(t * 1.4) * 0.16;
  hero.head.rotation.z = Math.sin(t * 1.9) * 0.05;
  if (t < T1) {
    // Caminando expectante hacia la puerta mágica
    const u = seg(t, 0, T1);
    hero.root.position.set(lerp(-0.82, -0.68, u), Math.abs(Math.sin(t * 6.5)) * 0.06, lerp(3.4, 1.5, u));
    hero.root.rotation.y = lerp(0.32, 0.18, u);
    hero.armL.rotation.x = Math.sin(t * 6.5) * 0.32;
    hero.armR.rotation.x = -Math.sin(t * 6.5) * 0.32;
    hero.armR.rotation.z = 0.15;
    hero.legL.rotation.x = -Math.sin(t * 6.5) * 0.30;
    hero.legR.rotation.x = Math.sin(t * 6.5) * 0.30;
  } else if (t < T2) {
    // Dentro de la cámara dorada señalando el objeto 3D del negocio
    const u = easeOutCubic(seg(t, T1, T1 + 0.8));
    hero.root.position.set(lerp(-1.05, -0.92, u), breathe, lerp(-3.8, -5.6, u));
    hero.root.rotation.y = 0.42;
    hero.armR.rotation.x = -0.95 + Math.sin(t * 4.2) * 0.14;
    hero.armR.rotation.z = -0.35;
    hero.armL.rotation.x = 0.1;
    hero.legL.rotation.x = 0;
    hero.legR.rotation.x = 0;
  } else {
    // Celebración alegre bien visible sobre la tarjeta inferior y debajo de los fuegos artificiales
    hero.root.position.set(0.0, 0.45 + Math.abs(Math.sin(t * 5.2)) * 0.16, -7.2);
    hero.root.rotation.y = Math.sin(t * 1.2) * 0.18;
    hero.armL.rotation.z = -2.45 + Math.sin(t * 7.0) * 0.2;
    hero.armR.rotation.z = 2.45 - Math.sin(t * 7.0) * 0.2;
    hero.armL.rotation.x = 0;
    hero.armR.rotation.x = 0;
  }

  // Escultura 3D flotante orientada siempre hacia cámara con oscilación elegante
  heroProp3d.rotation.y = Math.sin(t * 1.4) * 0.42;
  heroProp3d.rotation.x = Math.sin(t * 1.6) * 0.10;
  heroProp3d.position.y = 2.35 + Math.sin(t * 2.8) * 0.16;
  chamberGroup.visible = t < T2 + 0.35;

  // Faroles flotantes y portales laterales
  lanterns.forEach((lg) => {
    lg.position.y = lg.userData.baseY + Math.sin(t * 2.1 + lg.userData.phase) * 0.22;
  });
  sidePortals.forEach((sp, i) => {
    sp.position.y = 0.4 + Math.sin(t * 1.3 + i * 1.7) * 0.18;
  });

  // Partículas luminiscentes flotando suavemente hacia arriba
  dustPoints.rotation.y = t * 0.08;
  dustPoints.position.y = Math.sin(t * 0.7) * 0.35;

  // Fuegos artificiales 3D expansivos en Acto 3 y Cierre
  const fwActive = seg(t, T2 - 0.1, T2 + 0.4);
  for (const fw of fireworks) {
    if (fwActive <= 0.01) {
      fw.mat.opacity = 0;
      continue;
    }
    const localCycle = ((t - T2 + fw.offset * 1.9 + 10) % 2.1) / 2.1;
    const rad = easeOutCubic(localCycle) * 3.4;
    const drop = localCycle * localCycle * 1.15;
    const arr = fw.geo.attributes.position.array;
    for (let i = 0; i < fw.dirs.length; i++) {
      const d = fw.dirs[i];
      arr[i * 3] = d[0] * rad;
      arr[i * 3 + 1] = d[1] * rad - drop;
      arr[i * 3 + 2] = d[2] * rad;
    }
    fw.geo.attributes.position.needsUpdate = true;
    fw.mat.opacity = fwActive * clamp(1 - Math.pow(localCycle, 1.8), 0, 1);
  }
}

window.__TRIMIX_REEL_READY__ = false;
window.__TRIMIX_REEL__ = {
  frame(t, q = 0.88) {
    const ts = Number(t || 0);
    update3dWorld(ts);
    renderer.render(scene, camera);
    drawCinemaHud(ts);
    outCtx.clearRect(0, 0, W, H);
    outCtx.drawImage(glCv, 0, 0, W, H);
    outCtx.drawImage(hudCv, 0, 0, W, H);
    return outCv.toDataURL('image/jpeg', q);
  }
};

Promise.all([
  loadImg(CFG.logoDataUri),
  document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve()
]).then(([loadedLogo]) => {
  logoImg = loadedLogo;
  window.__TRIMIX_REEL__.frame(0, 0.85);
  window.__TRIMIX_REEL_READY__ = true;
});
</script>
</body>
</html>`;
}

module.exports = {
  attachOfflineThreeRoute,
  buildCinema3dReelHtml
};
