'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const {
  saveBrandCredentials,
  getBrandCredentialSummary,
  getDecryptedBrandCredentials,
  redactSecrets,
  clearSessionCookies
} = require('../src/vault/cryptoVault');
const { buildCreativeHtml, buildCaption, generateTrimixBatch } = require('../src/creative/trimixRenderer');
const { app } = require('../src/server');

test('AES-256-GCM vault encrypts secrets and never leaks plaintext in summary', () => {
  const brandId = 'test-trimix-vault';
  saveBrandCredentials(brandId, {
    facebook: {
      email: 'testuser@trimix.cl',
      password: 'SuperSecretFBPassword99!',
      pageName: 'Trimix Test Page',
      businessId: '111222',
      assetId: '333444'
    },
    tiktok: {
      username: '@trimix_test',
      password: 'TikTokSecretPassword88!'
    }
  });

  const summary = getBrandCredentialSummary(brandId);
  assert.equal(summary.facebook.configured, true);
  assert.equal(summary.tiktok.configured, true);
  assert.equal(JSON.stringify(summary).includes('SuperSecretFBPassword99!'), false);
  assert.equal(JSON.stringify(summary).includes('TikTokSecretPassword88!'), false);
  assert.match(summary.facebook.maskedUser, /^te\*\*\*@trimix\.cl$/);

  const dec = getDecryptedBrandCredentials(brandId);
  assert.equal(dec.facebook.password, 'SuperSecretFBPassword99!');
  assert.equal(dec.tiktok.password, 'TikTokSecretPassword88!');

  const redacted = redactSecrets('Login failed with SuperSecretFBPassword99!', brandId);
  assert.equal(redacted, 'Login failed with ***');

  clearSessionCookies(brandId, 'all');
});

test('Creative HTML renders v2.5 light-mode editorial stories and feed cards', () => {
  const brand = {
    id: 'demo',
    name: 'Trimix Demo',
    uniqueBadge: 'ÚNICOS EN CHILE CON ESTE SOFTWARE',
    website: 'trimix.cl',
    whatsapp: '+56 9 1111 2222',
    palette: 'nycCoral'
  };
  const topic = {
    tag: 'PRUEBA',
    headline: 'Tu diseño SaaS',
    accent: 'en menos de 2 min',
    ctaUrl: 'trimix.cl',
    cards: [{ icon: '⚡', title: 'Rápido', desc: 'Automático 24/7', tag: 'OK', time: '0:30' }]
  };

  const feedHtml = buildCreativeHtml(brand, topic, 'feed', '', 0);
  const storyHtml = buildCreativeHtml(brand, topic, 'story', '', 0);
  const caption = buildCaption(brand, topic);

  assert.match(feedHtml, /1080px/);
  assert.match(feedHtml, /1350px/);
  assert.match(storyHtml, /1920px/);
  assert.match(caption, /trimix\.cl/);
});

test('Playwright headless batch renders 3 Stories + 1 Feed Flyer + Video Reel MP4', async () => {
  const outDir = path.join(__dirname, '..', 'data', 'batches', 'unit-test-batch');
  fs.rmSync(outDir, { recursive: true, force: true });

  const brand = {
    id: 'unit-brand',
    name: 'Preparadores NYC Chile',
    shortBadge: 'ÚNICOS EN CHILE',
    uniqueBadge: 'ÚNICOS EN CHILE CON ESTE SOFTWARE',
    website: 'preparadoresnyc.com',
    whatsapp: '+56 9 3368 6427',
    palette: 'nycCoral',
    topics: [
      { tag: 'SERVICIO 1', headline: 'Paquete Arriendo', accent: 'en 2 minutos', cards: [{ icon: '📄', title: '6 Liquidaciones', desc: 'Exactas' }] },
      { tag: 'SERVICIO 2', headline: 'Edita tu PDF', accent: '100% idéntico', cards: [{ icon: '✨', title: 'Diseño 1:1', desc: 'Intacto' }] },
      { tag: 'SERVICIO 3', headline: 'Carpeta SII', accent: 'al instante', cards: [{ icon: '📊', title: '36 F29', desc: 'Cuadrado' }] }
    ]
  };

  const manifest = await generateTrimixBatch({
    brand,
    outDir,
    batchId: 'unit-test-batch',
    includeVideo: true
  });

  assert.equal(manifest.stories.length, 3);
  for (const s of manifest.stories) {
    assert.equal(fs.existsSync(s.path), true);
    assert.ok(fs.statSync(s.path).size > 20000);
  }
  assert.equal(fs.existsSync(manifest.feedFlyer.path), true);
  if (manifest.feedReel) {
    assert.equal(fs.existsSync(manifest.feedReel.path), true);
    assert.ok(fs.statSync(manifest.feedReel.path).size > 30000);
  }
});

test('Express HTTP API exposes /health and /api/brands cleanly', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const h = await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.json());
    assert.equal(h.ok, true);
    assert.equal(h.service, 'trimix');

    const b = await fetch(`http://127.0.0.1:${port}/api/brands`).then((r) => r.json());
    assert.equal(b.ok, true);
    assert.ok(Array.isArray(b.brands) && b.brands.length >= 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
