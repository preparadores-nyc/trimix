'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

// Aislar datos de pruebas en carpeta temporal para jamás contaminar data/ de producción
const TEST_ISOLATED_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'trimix-test-data-'));
process.env.TRIMIX_DATA_DIR = TEST_ISOLATED_DATA_DIR;
process.on('exit', () => {
  try { fs.rmSync(TEST_ISOLATED_DATA_DIR, { recursive: true, force: true }); } catch {}
});

const {
  saveBrandCredentials,
  saveBrandOAuth,
  selectMetaOAuthPage,
  clearBrandOAuth,
  getBrandCredentialSummary,
  getDecryptedBrandCredentials,
  redactSecrets,
  clearSessionCookies
} = require('../src/vault/cryptoVault');
const socialOAuth = require('../src/oauth/socialOAuth');
const { listPlans, getPlan, assertPlanAllowsAction, recommendPlanForSelection } = require('../src/plans/planCatalog');
const { registerUser, loginUser, activatePlanForUser, deleteUserAccount, upsertGoogleUser, upsertAppleUser } = require('../src/auth/userStore');
const { verifyMercadoPagoSignature, parseExternalReference } = require('../src/billing/mercadoPago');
const { analyzeConnectedPage, extractDeepInsights, extractProductsFromHtml, discoverCandidateWebUrls } = require('../src/analyzer/pageAnalyzer');
const { generateTrimixBatch, selectBatchTopics, buildCaption } = require('../src/creative/trimixRenderer');
const { TEMPLATE_CATEGORIES, TEMPLATES, buildTemplateThumbnailSvg } = require('../src/creative/templateCatalog');
const { buildNanoBananaPrompt } = require('../src/creative/nanoBananaEngine');
const { app } = require('../src/server');

test('AES-256-GCM vault encrypts secrets and never leaks plaintext in summary', () => {
  const brandId = 'test-trimix-vault';
  saveBrandCredentials(brandId, {
    facebook: { email: 'user@demo.cl', password: 'SuperSecretFBPassword99!' },
    tiktok: { username: '@demo_tk', password: 'TikTokSecretPassword88!' }
  });

  const summary = getBrandCredentialSummary(brandId);
  assert.equal(summary.facebook.configured, true);
  assert.equal(summary.facebook.hasPassword, true);
  assert.equal(summary.tiktok.configured, true);
  assert.equal(JSON.stringify(summary).includes('SuperSecretFBPassword99!'), false);

  // Updating with bullet placeholder must preserve existing saved password
  saveBrandCredentials(brandId, {
    facebook: { email: 'user@demo.cl', password: '••••••••', pageName: 'Mi Pagina' }
  });
  const ownerSummary = getBrandCredentialSummary(brandId, { includeOwnerHandles: true });
  assert.equal(ownerSummary.facebook.email, 'user@demo.cl');
  assert.equal(ownerSummary.facebook.hasPassword, true);
  assert.equal(JSON.stringify(ownerSummary).includes('SuperSecretFBPassword99!'), false);
  assert.equal(getDecryptedBrandCredentials(brandId).facebook.password, 'SuperSecretFBPassword99!');
  assert.equal(redactSecrets('Err SuperSecretFBPassword99!', brandId), 'Err ***');
  clearSessionCookies(brandId, 'all');
});

test('SaaS Plan Catalog enforces channel, live publish, and schedule permissions', () => {
  const plans = listPlans();
  assert.equal(plans.length, 4);

  const trialGate = assertPlanAllowsAction({ planId: 'trial', usage: {} }, { targets: ['instagram'], mode: 'publish' });
  assert.equal(trialGate.ok, false);
  assert.equal(trialGate.code, 'PLAN_UPGRADE_REQUIRED');

  const starter2ch = assertPlanAllowsAction({ planId: 'starter', usage: {} }, { targets: ['instagram', 'facebook'], mode: 'publish' });
  assert.equal(starter2ch.ok, false);
  assert.equal(starter2ch.code, 'PLAN_CHANNEL_LIMIT');

  const proGate = assertPlanAllowsAction({ planId: 'pro', usage: {} }, { targets: ['instagram', 'facebook'], mode: 'publish', scheduleRequested: true });
  assert.equal(proGate.ok, true);
  assert.equal(proGate.allowVideoReels, true);

  assert.equal(recommendPlanForSelection({ channels: ['facebook', 'instagram'] }).id, 'pro');
});

test('Public User Auth and Page Analyzer isolate tenants and generate tailored topics', async () => {
  const email = `client_${Date.now()}@trimixtest.cl`;
  const reg = registerUser({ name: 'Studio Pink', email, password: 'Password123!' });
  assert.ok(reg.token);
  assert.equal(reg.user.planId, 'trial');

  const logged = loginUser({ email, password: 'Password123!' });
  assert.equal(logged.user.email, email);
  assert.equal(logged.user.subscription.status, 'trial');

  const act = activatePlanForUser(logged.user.id, 'pro', { paymentRef: `REF-${Date.now()}`, billingType: 'subscription', autoRenew: true, amountClp: 34990 });
  assert.equal(act.user.planId, 'pro');
  assert.equal(act.user.autoRenew, true);

  const g = upsertGoogleUser({ googleSub: 'g123', email: `g_${Date.now()}@trimix.cl`, name: 'Google User' });
  assert.equal(g.user.authProvider, 'google');
  const a = upsertAppleUser({ appleSub: 'a123', email: `a_${Date.now()}@trimix.cl`, name: 'Apple User' });
  assert.equal(a.user.authProvider, 'apple');

  deleteUserAccount(logged.user.id);
  deleteUserAccount(g.user.id);
  deleteUserAccount(a.user.id);

  const adm = upsertGoogleUser({ googleSub: 'g_admin_test', email: 'msepulvedavargass@gmail.com', name: 'Admin Trimix' });
  assert.equal(adm.user.isUnlimited, true);
  assert.equal(adm.user.isAdmin, true);
  assert.equal(adm.user.subscription.status, 'admin_unlimited');
  assert.equal(getPlan(adm.user.planId, adm.user).isUnlimited, true);
  const admGate = assertPlanAllowsAction(adm.user, { targets: ['facebook', 'instagram'], mode: 'publish', scheduleRequested: true });
  assert.equal(admGate.ok, true);
  assert.equal(admGate.allowVideoReels, true);
  deleteUserAccount(adm.user.id);

  assert.deepEqual(parseExternalReference('usr_1::pro::chk_1'), { userId: 'usr_1', planId: 'pro', checkoutId: 'chk_1' });
  assert.equal(verifyMercadoPagoSignature({ headers: {}, dataId: '123', secret: '' }), true);

  const analysis = await analyzeConnectedPage({
    platform: 'instagram',
    handle: '@studiopink.cl',
    businessName: 'Studio Pink Estética',
    niche: 'Estética y Uñas'
  });
  assert.equal(analysis.ok, true);
  assert.equal(analysis.analyzed.palette, 'nycCoral');
  assert.equal(analysis.analyzed.topics.length, 3);
});

test('Renderer generates 3 Stories + 1 Feed + 1 Reel MP4 via Google Nano Banana engine hook', async () => {
  const outDir = path.join(__dirname, '..', 'data', 'batches', 'unit-test-pink');
  fs.rmSync(outDir, { recursive: true, force: true });

  const brand = {
    id: 'studio-pink',
    name: 'Studio Glow',
    shortBadge: 'ESTUDIO 24/7',
    uniqueBadge: 'STUDIO GLOW · AUTOMATIZADO',
    website: 'studioglow.cl',
    whatsapp: '+56 9 9999 8888',
    palette: 'trimixPink',
    customTopic: 'Promo 2x1 Manicure Gel este fin de semana',
    topics: [
      { tag: 'BELLEZA', headline: 'Agenda tu hora', accent: 'en 2 minutos', cards: [{ icon: '💖', title: 'Rápido', desc: 'Online' }] }
    ]
  };

  // Verificar que el prompt Nano Banana incluya el tema del cliente y las instrucciones de reemplazo de referencia
  const refPrompt = buildNanoBananaPrompt({
    brand,
    topic: { headline: 'Promo 2x1 Manicure Gel', accent: 'solo hoy', ctaLabel: 'AGENDAR' },
    format: 'story',
    slideIndex: 0,
    referenceTemplate: {
      id: 'custom_demo',
      name: 'Ref Demo',
      aiStyleGuide: { originalSubject: 'Hamburguesa clásica con papas', visualStyle: 'Fotografía neón 3D' }
    },
    customTopic: brand.customTopic
  });
  assert.match(refPrompt, /ELIMINAR Y QUITAR AL 100%/i);
  assert.match(refPrompt, /Hamburguesa clásica con papas/i);
  assert.match(refPrompt, /Promo 2x1 Manicure Gel/i);

  const samplePng = path.join(__dirname, '..', 'docs', 'assets', 'trimix-symbol.png');
  const calls = [];
  const manifest = await generateTrimixBatch({
    brand,
    outDir,
    batchId: 'unit-test-pink',
    includeVideo: true,
    imageGenerator: async ({ outPath, format, customTopic }) => {
      calls.push({ format, customTopic });
      fs.copyFileSync(samplePng, outPath);
      return { outPath, model: 'gemini-3.1-flash-image-preview' };
    }
  });
  assert.equal(calls.length, 4);
  assert.equal(manifest.featuredProduct.isCustomTopic, true);
  assert.equal(manifest.featuredProduct.name, brand.customTopic);
  assert.equal(manifest.stories.length, 3);
  assert.equal(fs.existsSync(manifest.feedFlyer.path), true);
  if (manifest.feedReel) assert.equal(fs.existsSync(manifest.feedReel.path), true);
});

test('Public API exposes plans, health, and never exposes internal brands', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const h = await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.json());
    assert.equal(h.ok, true);

    const p = await fetch(`http://127.0.0.1:${port}/api/plans`).then((r) => r.json());
    assert.equal(p.plans.length, 4);

    const cfg = await fetch(`http://127.0.0.1:${port}/api/auth/config`).then((r) => r.json());
    assert.equal(cfg.appleAuthEnabled, true);
    assert.equal(cfg.androidDownloadUrl, '/descargar-android');

    const dl = await fetch(`http://127.0.0.1:${port}/descargar-android`, { redirect: 'manual' });
    assert.equal(dl.status, 302);
    assert.match(dl.headers.get('location'), /Trimix-Android\.apk/);

    const b = await fetch(`http://127.0.0.1:${port}/api/brands`).then((r) => r.json());
    assert.equal(JSON.stringify(b.brands).toLowerCase().includes('preparadores'), false);
    assert.equal(JSON.stringify(b.brands).toLowerCase().includes('zarate'), false);

    const badConn = await fetch(`http://127.0.0.1:${port}/api/connect/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: 'invalid_platform' })
    }).then((r) => r.json());
    assert.equal(badConn.ok, false);

    assert.equal(typeof cfg.oauth, 'object');
    assert.equal(typeof cfg.oauth.tiktokLive, 'boolean');
    assert.match(cfg.oauth.callbacks.facebook, /\/api\/oauth\/facebook\/callback$/);
    assert.match(cfg.oauth.callbacks.instagram, /\/api\/oauth\/instagram\/callback$/);
    assert.match(cfg.oauth.callbacks.tiktok, /\/api\/oauth\/tiktok\/callback$/);

    const delCb = await fetch(`http://127.0.0.1:${port}/api/oauth/meta/data-deletion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'signed_request=test.invalid'
    }).then((r) => r.json());
    assert.ok(delCb.confirmation_code);
    assert.match(delCb.url, /privacidad\.html/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Official OAuth Vault stores tokens securely, selects pages, and builds state URLs', () => {
  const brandId = 'test-oauth-vault';
  const summary = saveBrandOAuth(brandId, 'facebook', {
    userId: 'fb_u1',
    userName: 'Marca Demo',
    pageId: 'pg_1',
    pageName: 'Pagina Uno',
    pageAccessToken: 'EAAG_SECRET_PAGE_TOKEN_1',
    pages: [
      { id: 'pg_1', name: 'Pagina Uno', accessToken: 'EAAG_SECRET_PAGE_TOKEN_1', igAccountId: 'ig_1', igUsername: '@uno' },
      { id: 'pg_2', name: 'Pagina Dos', accessToken: 'EAAG_SECRET_PAGE_TOKEN_2', igAccountId: 'ig_2', igUsername: '@dos' }
    ]
  });
  assert.equal(summary.facebook.oauthConnected, true);
  assert.equal(summary.facebook.oauthPageName, 'Pagina Uno');
  assert.equal(summary.compatibility.overallStatus, 'partial');
  assert.equal(JSON.stringify(summary).includes('EAAG_SECRET_PAGE_TOKEN_1'), false);
  assert.equal(redactSecrets('Tok EAAG_SECRET_PAGE_TOKEN_1 ok', brandId), 'Tok *** ok');

  const switched = selectMetaOAuthPage(brandId, 'pg_2');
  assert.equal(switched.facebook.oauthPageName, 'Pagina Dos');
  assert.equal(switched.instagram.oauthConnected, true);
  assert.equal(switched.instagram.oauthUsername, '@dos');
  assert.equal(switched.compatibility.overallStatus, 'ready');
  assert.equal(switched.facebook.oauthPages[0].statusCode, 'ready_both');

  // Usuario conectado por OAuth SIN páginas administradas -> debe informar incompatibilidad clara
  saveBrandOAuth(brandId, 'facebook', {
    userId: 'fb_nopage',
    userName: 'Cuenta Sin Pagina',
    userAccessToken: 'EAAG_USER_NO_PAGES',
    pageId: '',
    pageName: '',
    pageAccessToken: '',
    pages: []
  });
  saveBrandOAuth(brandId, 'instagram', null);
  const noPageSummary = getBrandCredentialSummary(brandId);
  assert.equal(noPageSummary.facebook.oauthUserConnected, true);
  assert.equal(noPageSummary.facebook.oauthConnected, false);
  assert.equal(noPageSummary.compatibility.overallStatus, 'incompatible');

  // Página sin permisos de publicación -> debe marcarse como No sirve
  saveBrandOAuth(brandId, 'facebook', {
    userId: 'fb_u2',
    userName: 'Usuario Parcial',
    userAccessToken: 'EAAG_USER_2',
    pageId: 'pg_noperm',
    pageName: 'Pagina Solo Lectura',
    pageAccessToken: '',
    pages: [
      { id: 'pg_noperm', name: 'Pagina Solo Lectura', tasks: ['ANALYZE'], accessToken: '' }
    ]
  });
  const noPermSummary = getBrandCredentialSummary(brandId);
  assert.equal(noPermSummary.facebook.oauthPages[0].statusCode, 'no_permission');
  assert.equal(noPermSummary.compatibility.overallStatus, 'incompatible');

  const state = socialOAuth.signOAuthState({ platform: 'instagram', brandId, ownerId: 'guest', channel: 'web' });
  const verified = socialOAuth.verifyOAuthState(state);
  assert.equal(verified.platform, 'instagram');
  assert.equal(verified.brandId, brandId);
  assert.equal(socialOAuth.verifyOAuthState(`${state}x`), null);

  const granular = socialOAuth.extractMetaGranularTargetIds({
    scopes: ['pages_show_list', 'instagram_basic'],
    granular_scopes: [
      { scope: 'pages_show_list', target_ids: ['1327548517116230', '1599139716614454'] },
      { scope: 'pages_manage_posts', target_ids: ['1327548517116230'] },
      { scope: 'instagram_basic', target_ids: ['17841418649945330'] }
    ]
  });
  assert.deepEqual(granular.pageIds, ['1327548517116230', '1599139716614454']);
  assert.deepEqual(granular.igIds, ['17841418649945330']);

  clearBrandOAuth(brandId, 'all');
  const cleared = getBrandCredentialSummary(brandId);
  assert.equal(cleared.facebook.oauthConnected, false);
  assert.equal(cleared.instagram.oauthConnected, false);
  assert.equal(cleared.compatibility.overallStatus, 'pending');
});

test('41 HTML+Canvas 3D Pro templates converted 1-to-1 from reference flyers + Mis Templates (100% free engine)', async () => {
  assert.equal(TEMPLATE_CATEGORIES.length, 7);
  assert.equal(TEMPLATES.length, 41);

  const { buildHtmlFlyer } = require('../src/creative/htmlTemplates');
  // Verificar que todas las 41 plantillas renderizan HTML válido y eliminan emojis no solicitados
  for (const tpl of TEMPLATES) {
    const html = buildHtmlFlyer({
      brand: { name: 'Demo Pro', website: 'demo.cl', whatsapp: '+56 9 1111 2222' },
      topic: { headline: '🔥 Oferta Pro 🚀', accent: '💎 Solo hoy', detailDescription: 'Servicio rápido sin demoras ✨' },
      template: tpl,
      format: 'story',
      slideIndex: 0
    });
    assert.match(html, /<!DOCTYPE html>/i);
    assert.equal(html.includes('🔥'), false, `Template ${tpl.id} must not leak raw emojis`);
    assert.equal(html.includes('🚀'), false, `Template ${tpl.id} must not leak raw emojis`);
  }

  // Verificar que Mis Templates NO hace trampa con fondo desenfocado de la referencia
  const customHtml = buildHtmlFlyer({
    brand: { name: 'Demo Pro', website: 'demo.cl' },
    topic: { headline: 'Servicio Pro', accent: 'Calidad real' },
    template: { id: 'custom_1', isCustom: true, name: 'Propio', referenceImageDataUri: 'data:image/png;base64,AAA', colors: { bg: '#101018', bg2: '#201038', accent: '#ec4899', accent2: '#8b5cf6', ink: '#ffffff' } },
    format: 'feed'
  });
  assert.equal(customHtml.includes('data:image/png;base64,AAA'), false);

  const svg = buildTemplateThumbnailSvg(TEMPLATES[0], 'story');
  assert.match(svg, /^<svg /);

  const sportInsights = extractDeepInsights({
    name: 'IronBox CrossFit',
    bioText: 'Entrenamiento funcional, gimnasio y atletas de alto rendimiento. 20% dcto primera mensualidad.',
    posts: [{ text: 'Nueva clase de crossfit y fuerza hoy #CrossFitChile #FitnessCL $29.990' }],
    headings: ['Entrena con coaches certificados']
  });
  assert.ok(sportInsights.hashtags.includes('#CrossFitChile'));
  assert.ok(sportInsights.offers.length >= 1);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const catRes = await fetch(`http://127.0.0.1:${port}/api/templates`).then((r) => r.json());
    assert.equal(catRes.ok, true);
    assert.equal(catRes.categories.length, 7);
    assert.ok(catRes.templates.length >= 41);
    assert.equal(catRes.aiEngine.provider, 'html_playwright_free');
    assert.equal(catRes.aiEngine.enabled, true);

    const glassRes = await fetch(`http://127.0.0.1:${port}/api/templates?category=glassmorphism`).then((r) => r.json());
    assert.equal(glassRes.templates.length, 8);

    const saasRes = await fetch(`http://127.0.0.1:${port}/api/templates?category=saas-comercial`).then((r) => r.json());
    assert.equal(saasRes.templates.length, 10);

    const socialCreativoRes = await fetch(`http://127.0.0.1:${port}/api/templates?category=social-creativo`).then((r) => r.json());
    assert.equal(socialCreativoRes.templates.length, 3);

    const angRes = await fetch(`http://127.0.0.1:${port}/api/content-angles`).then((r) => r.json());
    assert.equal(angRes.ok, true);
    assert.ok(angRes.options.some((o) => o.id === 'como_solicitar'));
    assert.ok(angRes.options.some((o) => o.id === 'detallar_pedido'));

    const livePrev = await fetch(`http://127.0.0.1:${port}/api/templates/glass-pink/preview?format=feed`);
    assert.equal(livePrev.status, 200);
    assert.match(await livePrev.text(), /glass-panel/i);

    const samplePng = path.join(__dirname, '..', 'docs', 'assets', 'trimix-symbol.png');
    if (fs.existsSync(samplePng)) {
      const fd = new FormData();
      fd.append('name', 'Mi Template Test');
      fd.append('image', new Blob([fs.readFileSync(samplePng)], { type: 'image/png' }), 'ref.png');
      const customRes = await fetch(`http://127.0.0.1:${port}/api/templates/custom`, { method: 'POST', body: fd }).then((r) => r.json());
      assert.equal(customRes.ok, true);
      assert.equal(customRes.template.category, 'mis-templates');
      assert.equal(customRes.template.isCustom, true);
      assert.equal(customRes.template.convertedPro, true);
      assert.equal(customRes.template.isHtmlTemplate, true);
      assert.match(customRes.template.referenceImageUrl, /\/api\/custom-templates\/image\//);
      assert.match(customRes.template.convertedThumbUrl, /\/api\/custom-templates\/image\//);

      const customPrev = await fetch(`http://127.0.0.1:${port}/api/templates/${customRes.template.id}/preview?format=story`);
      assert.equal(customPrev.status, 200);
      const customPrevHtml = await customPrev.text();
      assert.match(customPrevHtml, /hero-big/i);
      assert.equal(/bg-img/i.test(customPrevHtml), false);

      const delCustom = await fetch(`http://127.0.0.1:${port}/api/templates/custom/${customRes.template.id}`, { method: 'DELETE' }).then((r) => r.json());
      assert.equal(delCustom.ok, true);
    }

    const thumb = await fetch(`http://127.0.0.1:${port}/api/templates/glass-pink/thumb.svg?format=story`);
    assert.equal(thumb.status, 200);
    assert.match(thumb.headers.get('content-type') || '', /image\/svg\+xml/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Product extractor identifies real products from HTML and rotates a NEW product every day', () => {
  const sampleHtml = `
    <html><body>
      <h2>Nuestros Servicios</h2>
      <div class="card">
        <h3>Carpeta Tributaria</h3>
        <span>Timbre SII</span>
        <p>Carpeta Tributaria oficial SII con cálculo tributario completo para respaldos financieros.</p>
        <div class="price">$90.000 CLP</div>
        <a href="/servicios/carpeta-tributaria.html">Solicitar Carpeta</a>
      </div>
      <div class="card">
        <h3>Liquidaciones de Sueldo</h3>
        <span>Entrega 2 min</span>
        <p>Genera tus liquidaciones de sueldo mensuales con formato profesional y cálculo automático.</p>
        <div class="price">$5.000 CLP</div>
        <a href="/servicios/liquidaciones-sueldo.html">Solicitar Liquidación</a>
      </div>
      <div class="card">
        <h3>Informe Comercial (Dicom)</h3>
        <span>Al instante</span>
        <p>Obtén tu informe comercial actualizado en minutos sin filas ni cobro adelantado.</p>
        <div class="price">$15.000 CLP</div>
        <a href="/servicios/informe-dicom.html">Solicitar Informe</a>
      </div>
      <h2>¿Cómo Funciona?</h2>
      <p>Elige tu servicio y previsualiza.</p>
    </body></html>
  `;

  const extracted = extractProductsFromHtml(sampleHtml, 'https://demo.cl/chile/');
  assert.equal(extracted.length, 3);
  assert.equal(extracted[0].name, 'Carpeta Tributaria');
  assert.equal(extracted[0].price, '$90.000 CLP');
  assert.equal(extracted[1].name, 'Liquidaciones de Sueldo');
  assert.equal(extracted[2].name, 'Informe Comercial (Dicom)');

  const discovered = discoverCandidateWebUrls({
    metaDeep: {
      facebook: { website: '', about: 'Visita www.mitienda.cl para ver todo el catálogo' },
      instagram: { biography: 'Pedidos en https://mitienda.cl/tienda' },
      posts: []
    }
  });
  assert.match(discovered.cleanUrl, /mitienda\.cl/);

  const brand = {
    name: 'Demo Chile',
    website: 'demo.cl',
    whatsapp: '+56 9 1111 2222',
    topics: extracted.map((p, i) => ({
      slug: `p-${i}`,
      productName: p.name,
      productPrice: p.price,
      productDescription: p.description,
      headline: p.name,
      accent: p.price,
      ctaUrl: 'demo.cl',
      cards: [{ icon: '✨', title: p.name, desc: p.description, tag: 'HOY', time: p.price }]
    }))
  };

  const day0 = selectBatchTopics(brand, 0);
  const day1 = selectBatchTopics(brand, 1);
  const day2 = selectBatchTopics(brand, 2);

  assert.notEqual(day0.featuredProduct.name, day1.featuredProduct.name);
  assert.notEqual(day1.featuredProduct.name, day2.featuredProduct.name);
  assert.notEqual(day0.featuredProduct.name, day2.featuredProduct.name);
  assert.equal(day0.storyTopics.length, 3);
  assert.equal(day0.feedTopic.productName, day0.featuredProduct.name);
  // Las 3 historias del día hablan del mismo producto del día (con 3 ángulos distintos)
  assert.equal(day0.storyTopics[0].productName, day0.featuredProduct.name);
  assert.equal(day0.storyTopics[1].productName, day0.featuredProduct.name);
  assert.equal(day0.storyTopics[2].productName, day0.featuredProduct.name);

  // También verificar rotación usando brand.products + ángulos multi-selección + caption animado
  const prodBrand = {
    name: 'Preparadores Demo',
    website: 'demo.cl',
    whatsapp: '+56 9 1111 2222',
    contentAngles: ['detallar_pedido', 'como_solicitar', 'precios_ofertas'],
    products: extracted
  };
  const p0 = selectBatchTopics(prodBrand, 0);
  const p1 = selectBatchTopics(prodBrand, 1);
  assert.notEqual(p0.featuredProduct.name, p1.featuredProduct.name);
  assert.equal(p0.storyTopics[0].angleId, 'detallar_pedido');
  assert.equal(p0.storyTopics[1].angleId, 'como_solicitar');
  assert.equal(p0.storyTopics[2].angleId, 'precios_ofertas');
  const cap = buildCaption(prodBrand, p0.feedTopic, p0.productOfTheDay, p0.angles);
  assert.match(cap, /🔥|🚀/);
  assert.ok(cap.toLowerCase().includes(p0.featuredProduct.name.toLowerCase()));
});

test('Nano Banana 429 quota automatically falls back to OpenAI gpt-image-1 (including Mis Templates edits)', async () => {
  const { generateFlyerWithNanoBanana } = require('../src/creative/nanoBananaEngine');
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevOpenAi = process.env.OPENAI_API_KEY;
  const prevPref = process.env.AI_IMAGE_PROVIDER;
  const samplePng = path.join(__dirname, '..', 'docs', 'assets', 'trimix-symbol.png');
  const sampleB64 = fs.readFileSync(samplePng).toString('base64');
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trimix-fallback-'));

  try {
    // Caso 1: Gemini devuelve 429 (limit: 0) y existe OPENAI_API_KEY -> cae a OpenAI /v1/images/edits
    process.env.GEMINI_API_KEY = 'fake-gemini-free-tier';
    process.env.OPENAI_API_KEY = 'fake-openai-credits';
    delete process.env.AI_IMAGE_PROVIDER;

    const hitUrls = [];
    const mockFetch = async (url) => {
      hitUrls.push(String(url));
      if (String(url).includes('generativelanguage.googleapis.com')) {
        return {
          ok: false,
          status: 429,
          text: async () => '{"error":{"code":429,"message":"You exceeded your current quota, please check your plan and billing details. limit: 0"}}'
        };
      }
      if (String(url).includes('api.openai.com/v1/images/edits')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ data: [{ b64_json: sampleB64 }] })
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const outPath = path.join(outDir, 'story-1.jpg');
    const res = await generateFlyerWithNanoBanana({
      brand: { name: 'Trimix Demo', website: 'trimix.cl' },
      topic: { headline: 'Promo Hoy', accent: '2x1', ctaLabel: 'PEDIR' },
      format: 'story',
      slideIndex: 0,
      referenceTemplate: { id: 'custom_1', name: 'flyer trimix', referenceImagePath: samplePng },
      outPath,
      fetchImpl: mockFetch
    });

    assert.equal(res.provider, 'openai_gpt_image');
    assert.equal(res.model, 'gpt-image-2.6-sunburst');
    assert.equal(fs.existsSync(outPath), true);
    assert.ok(hitUrls.some((u) => u.includes('generativelanguage.googleapis.com')));
    assert.ok(hitUrls.some((u) => u.includes('api.openai.com/v1/images/edits')));

    // Caso 2: Gemini devuelve 429 y NO hay OPENAI_API_KEY -> mensaje claro en español
    delete process.env.OPENAI_API_KEY;
    await assert.rejects(
      () => generateFlyerWithNanoBanana({
        brand: { name: 'Trimix Demo', website: 'trimix.cl' },
        topic: { headline: 'Promo Hoy', accent: '2x1' },
        format: 'feed',
        outPath: path.join(outDir, 'feed.jpg'),
        fetchImpl: mockFetch
      }),
      /nivel gratuito tiene límite 0 para Nano Banana.*OPENAI_API_KEY/i
    );
  } finally {
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = prevGemini;
    if (prevOpenAi === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = prevOpenAi;
    if (prevPref === undefined) delete process.env.AI_IMAGE_PROVIDER; else process.env.AI_IMAGE_PROVIDER = prevPref;
  }
});

// Helper: genera un PDF real auténtico con Chromium headless para probar el parser PDF extremo a extremo
async function buildRealCatalogPdfBuffer(htmlBody) {
  const { chromium } = require('playwright-core');
  const { detectChromiumExecutable } = require('../src/analyzer/deepPlaywrightCrawler');
  const browser = await chromium.launch({
    headless: true,
    executablePath: detectChromiumExecutable(),
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html><body style="font-family:sans-serif;padding:24px;">${htmlBody}</body></html>`);
    return await page.pdf({ format: 'A4' });
  } finally {
    await browser.close().catch(() => {});
  }
}

test('Per-page isolation: saved logo, PDF catalog parsing, daily calendar order, and Playwright deep crawl', async () => {
  const { parseCatalogTextIntoStructuredData } = require('../src/analyzer/pdfCatalogParser');
  const { crawlSiteDeepWithPlaywright } = require('../src/analyzer/deepPlaywrightCrawler');
  const { buildProductCalendar } = require('../src/analyzer/contentStrategy');

  // 1) Parser PDF estructurado
  const parsedTxt = parseCatalogTextIntoStructuredData(`
    Catalogo Oficial Clinica Aura - Especialistas en estetica facial y laser en Santiago.
    Contacto WhatsApp +56 9 8877 6655 y web https://clinicaaura.cl
    1. Limpieza Facial Profunda - $35.000 CLP
    Incluye evaluacion dermatologica, extraccion ultrasonica y mascara hidratante.
    2. Depilacion Laser Soprano - $49.990 CLP
    Sesiones indoloras con tecnologia trifasica certificada.
    3. Peeling Quimico Luminoso - $42.000 CLP
    Renueva la piel y atenua manchas desde la primera sesion.
  `, 'catalogo-aura.pdf', 'pdf_unit_1');
  assert.ok(parsedTxt.products.length >= 3);
  assert.equal(parsedTxt.products[0].name, 'Limpieza Facial Profunda');
  assert.match(parsedTxt.products[0].price, /\$35\.000/);
  assert.equal(parsedTxt.detectedWhatsapp, '+56 9 8877 6655');

  // 2) Playwright deep crawler sobre sitio SPA + subpágina local real
  const siteServer = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (req.url === '/servicios') {
      return res.end(`<!doctype html><html><head><title>Servicios Aura</title></head><body>
        <h1>Servicios de Clinica Aura</h1>
        <div id="spa-root"></div>
        <script>
          document.getElementById('spa-root').innerHTML =
            '<article class="product-card"><h3>Botox Preventivo</h3><p>Aplicacion profesional medica con resultado natural en 20 minutos.</p><span>$149.000 CLP</span></article>' +
            '<article class="product-card"><h3>Acido Hialuronico Labios</h3><p>Hidratacion y volumen armonico realizado por especialistas.</p><span>$179.000 CLP</span></article>';
        </script>
      </body></html>`);
    }
    return res.end(`<!doctype html><html><head><title>Clinica Aura</title><meta name="description" content="Estetica facial avanzada en Chile" /></head><body>
      <header><a href="/servicios">Nuestros Servicios</a></header>
      <main><h1>Clinica Aura Chile</h1><p>Transforma tu piel con tecnologia medica.</p><a href="https://wa.me/56988776655">WhatsApp</a></main>
    </body></html>`);
  });
  await new Promise((resolve) => siteServer.listen(0, '127.0.0.1', resolve));

  // 3) API End-to-End con 2 páginas aisladas del mismo usuario (logo, PDF, orden de calendario, jobs)
  const apiServer = http.createServer(app);
  await new Promise((resolve) => apiServer.listen(0, '127.0.0.1', resolve));

  const sitePort = siteServer.address().port;
  const apiPort = apiServer.address().port;
  const baseApi = `http://127.0.0.1:${apiPort}`;

  const regEmail = `multipage_${Date.now()}@trimix.cl`;
  const reg = registerUser({ name: 'Multi Page Owner', email: regEmail, password: 'Password123!' });
  activatePlanForUser(reg.user.id, 'agency', { paymentRef: `REF-MP-${Date.now()}`, billingType: 'subscription', autoRenew: true, amountClp: 59990 });
  const authHeaders = { Authorization: `Bearer ${reg.token}` };

  try {
    // Verificar Playwright crawl en vivo sobre sitio JS + subpágina /servicios
    const crawl = await crawlSiteDeepWithPlaywright({
      url: `http://127.0.0.1:${sitePort}/`,
      contextHint: 'Clinica Aura Chile',
      maxSubpages: 3,
      timeoutMs: 18000
    });
    assert.equal(crawl.ok, true);
    assert.equal(crawl.engine, 'playwright_deep');
    assert.ok(crawl.crawledUrls.some((u) => u.includes('/servicios')), 'Playwright must navigate to /servicios subpage');
    const subSnap = crawl.pages.find((p) => p.url.includes('/servicios'));
    assert.ok(subSnap && subSnap.domCards.some((c) => /Botox Preventivo/i.test(c.name)), 'Playwright must extract JS-rendered product cards');

    // Crear 2 páginas separadas: Página A y Página B
    const bA = await fetch(`${baseApi}/api/brands`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Pagina A Estetica' })
    }).then((r) => r.json());
    const bB = await fetch(`${baseApi}/api/brands`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Pagina B Ferreteria' })
    }).then((r) => r.json());
    assert.equal(bA.ok, true);
    assert.equal(bB.ok, true);

    // Subir logo SOLO a Página A -> debe guardarse como URL pública /api/logos/... SOLO en Página A
    const samplePng = path.join(__dirname, '..', 'docs', 'assets', 'trimix-symbol.png');
    const logoFd = new FormData();
    logoFd.append('logo', new Blob([fs.readFileSync(samplePng)], { type: 'image/png' }), 'logo-a.png');
    const logoRes = await fetch(`${baseApi}/api/brands/${bA.brand.id}/logo`, {
      method: 'POST',
      headers: authHeaders,
      body: logoFd
    }).then((r) => r.json());
    assert.equal(logoRes.ok, true);
    assert.match(logoRes.brand.logoUrl, /^\/api\/logos\//);
    assert.equal(logoRes.brand.logoCustom, true);

    // Subir PDF catálogo real SOLO a Página A
    const pdfBuf = await buildRealCatalogPdfBuffer(`
      <h1>Catalogo Oficial Pagina A Estetica</h1>
      <p>1. Hidrafacial Premium - $45.000 CLP</p>
      <p>Limpieza profunda con sueros antioxidantes y luz LED.</p>
      <p>2. Radiofrecuencia Tensor - $55.000 CLP</p>
      <p>Reafirma rostro y cuello sin cirugia desde la primera sesion.</p>
      <p>3. Masaje Descontracturante - $30.000 CLP</p>
      <p>Alivia tension muscular de espalda y cuello en 60 minutos.</p>
    `);
    const pdfFd = new FormData();
    pdfFd.append('pdf', new Blob([pdfBuf], { type: 'application/pdf' }), 'catalogo-pagina-a.pdf');
    const pdfRes = await fetch(`${baseApi}/api/brands/${bA.brand.id}/pdf`, {
      method: 'POST',
      headers: authHeaders,
      body: pdfFd
    }).then((r) => r.json());
    assert.equal(pdfRes.ok, true);
    assert.equal(pdfRes.doc.fileName, 'catalogo-pagina-a.pdf');
    assert.ok(pdfRes.doc.productsCount >= 3);
    assert.ok(pdfRes.brand.products.some((p) => /Hidrafacial Premium/i.test(p.name)));

    // Verificar aislamiento estricto: Página B NO debe tener logo, PDF ni productos de Página A
    const listRes = await fetch(`${baseApi}/api/brands`, { headers: authHeaders }).then((r) => r.json());
    const freshA = listRes.brands.find((x) => x.id === bA.brand.id);
    const freshB = listRes.brands.find((x) => x.id === bB.brand.id);
    assert.equal(freshA.logoCustom, true);
    assert.equal(freshA.businessDocs.length, 1);
    assert.equal(freshB.logoCustom, false);
    assert.equal(freshB.businessDocs.length, 0);
    assert.equal(freshB.products.length, 0);

    // Reordenar productos en Página A (mover el #3 al #1 y fijar #1 para hoy + fijar override en día 3)
    const reordered = [freshA.products[2], freshA.products[0], freshA.products[1]];
    const calBefore = buildProductCalendar(freshA, 7);
    const day3Date = calBefore[2].date;
    const ordRes = await fetch(`${baseApi}/api/brands/${bA.brand.id}/products/order`, {
      method: 'PUT',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        products: reordered,
        resetStartToday: true,
        calendarConfig: {
          dateOverrides: { [day3Date]: reordered[0].id }
        }
      })
    }).then((r) => r.json());
    assert.equal(ordRes.ok, true);
    assert.equal(ordRes.calendar[0].product.id, reordered[0].id, 'Day 1 (today) must be the new #1 product');
    assert.equal(ordRes.calendar[1].product.id, reordered[1].id, 'Day 2 (tomorrow) must be the new #2 product');
    assert.equal(ordRes.calendar[2].product.id, reordered[0].id, 'Day 3 must respect date override');
    assert.equal(ordRes.calendar[2].isOverride, true);

    // Verificar que al eliminar el PDF de Página A se limpie correctamente
    const delPdf = await fetch(`${baseApi}/api/brands/${bA.brand.id}/pdf/${pdfRes.doc.id}`, {
      method: 'DELETE',
      headers: authHeaders
    }).then((r) => r.json());
    assert.equal(delPdf.ok, true);
    assert.equal(delPdf.brand.businessDocs.length, 0);

    // Verificar aislamiento de GET /api/jobs?brandId=
    const jobsB = await fetch(`${baseApi}/api/jobs?brandId=${bB.brand.id}`, { headers: authHeaders }).then((r) => r.json());
    assert.equal(jobsB.ok, true);
    assert.equal(jobsB.jobs.length, 0);
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => siteServer.close(resolve));
    await new Promise((resolve) => apiServer.close(resolve));
  }
});

test('Flyer accuracy: zero demo leaks, login-wall rejection, saved logo on all 22 templates, and real page/PDF info in previews', async () => {
  const { isLoginWallSnapshot } = require('../src/analyzer/deepPlaywrightCrawler');
  const { buildHtmlFlyer } = require('../src/creative/htmlTemplates');

  // 1) Muro de login de Facebook/Instagram debe descartarse siempre
  assert.equal(isLoginWallSnapshot({
    finalUrl: 'https://www.facebook.com/login/?next=https%3A%2F%2Fwww.facebook.com%2Fmipagina',
    title: 'Log in to Facebook',
    visibleText: 'Log into Facebook to start sharing and connecting with your friends. Create new account.'
  }), true);
  assert.equal(isLoginWallSnapshot({
    finalUrl: 'https://www.instagram.com/accounts/login/',
    title: 'Instagram',
    visibleText: 'Sign up to see photos and videos from your friends.'
  }), true);
  assert.equal(isLoginWallSnapshot({
    finalUrl: 'https://clinicaaura.cl/servicios',
    title: 'Servicios · Clínica Aura',
    visibleText: 'Ofrecemos limpieza facial profunda, láser soprano y tratamientos estéticos profesionales en Santiago.'
  }), false);

  // 2) TODAS las 22 plantillas deben renderizar el logo guardado de la página y sus datos reales (sin tumarca.cl / trimix.cl)
  const fakeLogoUri = 'data:image/png;base64,LOGO_TEST_PAGE_ONLY';
  const realBrand = {
    id: 'clinica-aura-test',
    name: 'Clínica Aura',
    website: 'clinicaaura.cl',
    whatsapp: '+56 9 8877 6655',
    logoCustom: true,
    logoUrl: fakeLogoUri,
    products: [
      {
        id: 'limpieza-facial',
        name: 'Limpieza Facial Profunda',
        price: '$35.000 CLP',
        description: 'Evaluación dermatológica, extracción ultrasónica y máscara LED hidratante.',
        features: ['Evaluación dermatológica incluida', 'Extracción ultrasónica indolora', 'Máscara LED hidratante'],
        howToOrder: ['Reserva online en clinicaaura.cl', 'Elige tu horario disponible', 'Asiste y disfruta tu sesión'],
        benefits: ['Piel luminosa desde el día 1', 'Especialistas certificados', 'Equipos médicos de última generación'],
        ctaUrl: 'clinicaaura.cl'
      },
      {
        id: 'depilacion-laser',
        name: 'Depilación Láser Soprano',
        price: '$49.990 CLP',
        description: 'Sesiones indoloras con tecnología trifásica.',
        ctaUrl: 'clinicaaura.cl'
      }
    ]
  };
  const batch = selectBatchTopics(realBrand, 0, 0);
  assert.equal(batch.featuredProduct.name, 'Limpieza Facial Profunda');

  for (const tpl of TEMPLATES) {
    const html = buildHtmlFlyer({
      brand: realBrand,
      topic: batch.storyTopics[0],
      productOfTheDay: batch.productOfTheDay,
      template: tpl,
      format: 'story',
      slideIndex: 0,
      logoDataUri: fakeLogoUri
    });
    assert.equal(html.includes(fakeLogoUri), true, `Template ${tpl.id} MUST render the page saved logo`);
    assert.equal(html.includes('Clínica Aura'), true, `Template ${tpl.id} MUST show real brand name`);
    assert.equal(html.includes('clinicaaura.cl'), true, `Template ${tpl.id} MUST show real website`);
    assert.equal(/tumarca\.cl|Resultados reales|trimix\.cl/i.test(html), false, `Template ${tpl.id} MUST NOT leak demo text`);
  }

  // 3) Si una marca aún no tiene web, nunca debe mostrar tumarca.cl ni trimix.cl ni trimix-production.up.railway.app
  const noWebBrand = {
    id: 'barber-solo-ig',
    name: 'Barbería Norte',
    website: 'tumarca.cl',
    whatsapp: '+56 9 0000 0000',
    deepProfile: { instagramUsername: '@barberianorte.cl', summary: 'Cortes clásicos, degradados y perfilado de barba en Providencia.' },
    topics: [{ slug: 'servicio-estrella', headline: 'Resultados reales', accent: 'en menos de 2 min', ctaUrl: 'tumarca.cl' }]
  };
  const noWebBatch = selectBatchTopics(noWebBrand, 0);
  const noWebHtml = buildHtmlFlyer({
    brand: noWebBrand,
    topic: noWebBatch.storyTopics[0],
    productOfTheDay: noWebBatch.productOfTheDay,
    template: TEMPLATES[0],
    format: 'story'
  });
  assert.equal(/tumarca\.cl|trimix\.cl|Resultados reales|\+56 9 0000 0000/i.test(noWebHtml), false);
  assert.equal(noWebHtml.includes('Barbería Norte'), true);
  assert.equal(noWebHtml.includes('@barberianorte.cl'), true);
  const noWebCap = buildCaption(noWebBrand, noWebBatch.feedTopic, noWebBatch.productOfTheDay, noWebBatch.angles);
  assert.equal(/tumarca\.cl|trimix-production\.up\.railway\.app|\+56 9 0000 0000/i.test(noWebCap), false);

  // 4) Endpoint /api/templates/:id/preview debe mostrar el producto real del PDF/catálogo y nunca datos demo
  const apiServer = http.createServer(app);
  await new Promise((resolve) => apiServer.listen(0, '127.0.0.1', resolve));
  const apiPort = apiServer.address().port;
  const baseApi = `http://127.0.0.1:${apiPort}`;
  const regEmail = `accuracy_${Date.now()}@trimix.cl`;
  const reg = registerUser({ name: 'Accuracy Owner', email: regEmail, password: 'Password123!' });
  const authHeaders = { Authorization: `Bearer ${reg.token}` };
  try {
    const saved = await fetch(`${baseApi}/api/brands`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Café Cordillera',
        website: 'cafecordillera.cl',
        whatsapp: '+56 9 7766 5544',
        products: [
          {
            id: 'espresso-andino',
            name: 'Espresso Andino en Grano',
            price: '$14.990 CLP',
            description: 'Tostado artesanal de altura con notas de cacao y avellana.',
            features: ['Tostado semanal en Chile', '100% Arábica de altura', 'Despacho en 24 horas'],
            ctaUrl: 'cafecordillera.cl'
          }
        ]
      })
    }).then((r) => r.json());
    assert.equal(saved.ok, true);

    const prevHtml = await fetch(`${baseApi}/api/templates/glass-pink/preview?format=story&brandId=${encodeURIComponent(saved.brand.id)}`, {
      headers: authHeaders
    }).then((r) => r.text());
    assert.equal(prevHtml.includes('Café Cordillera'), true);
    assert.equal(prevHtml.includes('Espresso Andino en Grano'), true);
    assert.equal(prevHtml.includes('$14.990 CLP'), true);
    assert.equal(prevHtml.includes('cafecordillera.cl'), true);
    assert.equal(/tumarca\.cl|Resultados reales/i.test(prevHtml), false);

    // 5) Al seleccionar una página Meta OAuth en select-page, debe actualizar brand.name inmediatamente
    saveBrandOAuth(saved.brand.id, 'facebook', {
      userId: 'fb_u_acc',
      userName: 'Owner',
      pageId: 'pg_old',
      pageName: 'Old Page',
      pageAccessToken: 'EAAG_OLD',
      pages: [
        { id: 'pg_old', name: 'Old Page', accessToken: 'EAAG_OLD', igAccountId: 'ig_old', igUsername: '@old' },
        { id: 'pg_new', name: 'Tostaduría Los Andes', accessToken: 'EAAG_NEW', igAccountId: 'ig_new', igUsername: '@tostaduriaandes' }
      ]
    });
    const selRes = await fetch(`${baseApi}/api/brands/${saved.brand.id}/oauth/select-page`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ pageId: 'pg_new' })
    }).then((r) => r.json());
    assert.equal(selRes.ok, true);
    assert.equal(selRes.brand.name, 'Tostaduría Los Andes');
    clearBrandOAuth(saved.brand.id, 'all');
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => apiServer.close(resolve));
  }
});

test('AI PDF & Page Analyzer: Gemini native PDF, OpenAI fallback, spatial tables, reanalyze endpoint, and strict per-page KB isolation', async () => {
  const { analyzePdfCatalogWithAI, analyzePageWithAI } = require('../src/analyzer/aiBusinessAnalyzer');
  const { parseBusinessPdfBuffer } = require('../src/analyzer/pdfCatalogParser');

  const prevGem = process.env.GEMINI_API_KEY;
  const prevOai = process.env.OPENAI_API_KEY;

  try {
    // 1) Gemini multimodal nativo recibe el PDF en base64 (application/pdf) y devuelve catálogo JSON limpio
    process.env.GEMINI_API_KEY = 'fake-gemini-key';
    delete process.env.OPENAI_API_KEY;
    let sawPdfInline = false;
    const mockGemFetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const parts = body?.contents?.[0]?.parts || [];
      if (parts.some((p) => p?.inlineData?.mimeType === 'application/pdf')) sawPdfInline = true;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  businessName: 'Preparadores NYC Chile',
                  businessSummary: 'Plataforma online de certificados, informes, servicios laborales y tributarios en Chile.',
                  detectedWebsite: 'preparadoresnyc.com/chile',
                  detectedWhatsapp: '+56 9 1122 3344',
                  tone: 'Profesional, rápido y directo',
                  uniqueValueProps: ['Entrega en menos de 2 minutos', 'Sin cobro adelantado'],
                  offers: ['$10.000', '$15.000', '$35.000'],
                  products: [
                    {
                      name: 'Certificado de Antecedentes',
                      category: 'Certificados y documentación personal',
                      summary: 'Certificado de Antecedentes rápido completando formulario simple.',
                      description: 'Formulario con nombre, RUT, fecha de nacimiento, correo y WhatsApp.',
                      price: '$10.000',
                      features: ['Proceso 100% online', 'Formulario rápido con RUT y correo'],
                      howToOrder: ['Completa formulario con nombre y RUT', 'Ingresa correo y WhatsApp', 'Recibe tu certificado'],
                      benefits: ['Sin filas', 'Entrega inmediata']
                    },
                    {
                      name: 'Boletas de Honorarios Electrónicas',
                      category: 'Servicios tributarios',
                      summary: 'Emisión por cantidad desde 1 hasta 36 boletas.',
                      description: 'Solicitud por cantidad con selección de períodos, montos y receptores.',
                      price: 'Desde $5.000 hasta $50.000',
                      features: ['1 boleta: $5.000', '6 boletas: $20.000', '12 boletas: $30.000', '36 boletas: $50.000'],
                      howToOrder: ['Selecciona cantidad de boletas', 'Indica períodos y montos', 'Confirma emisión'],
                      benefits: ['Tarifas claras por volumen', 'Atención directa']
                    }
                  ]
                })
              }]
            }
          }]
        })
      };
    };

    const aiPdf = await analyzePdfCatalogWithAI({
      pdfBuffer: Buffer.from('%PDF-1.4 fake-pdf-bytes'),
      extractedText: 'Certificado de Antecedentes | Formulario | $10.000',
      fileName: 'catalogo.pdf',
      docId: 'doc_ai_1',
      fetchImpl: mockGemFetch
    });
    assert.equal(sawPdfInline, true, 'Gemini must receive native application/pdf inlineData');
    assert.equal(aiPdf.analysisEngine, 'gemini_ai');
    assert.equal(aiPdf.products.length, 2);
    assert.equal(aiPdf.products[0].name, 'Certificado de Antecedentes');
    assert.equal(aiPdf.products[0].price, '$10.000');

    // 2) Si Gemini falla (429), cae automáticamente a OpenAI gpt-4o-mini para analizar página + PDF
    process.env.OPENAI_API_KEY = 'fake-openai-key';
    const mockFallbackFetch = async (url) => {
      if (String(url).includes('generativelanguage.googleapis.com')) {
        return { ok: false, status: 429, text: async () => 'quota exceeded' };
      }
      if (String(url).includes('api.openai.com/v1/chat/completions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            choices: [{
              message: {
                content: JSON.stringify({
                  businessName: 'Clínica Norte',
                  businessSummary: 'Especialistas en odontología estética e implantes.',
                  website: 'clinicanorte.cl',
                  whatsapp: '+56 9 4455 6677',
                  tone: 'Cercano y confiable',
                  products: [
                    {
                      name: 'Blanqueamiento Dental LED',
                      summary: 'Resultados visibles en 1 sesión clínica.',
                      description: 'Blanqueamiento profesional con lámpara LED de baja sensibilidad.',
                      price: '$89.990 CLP',
                      features: ['1 sesión de 45 min', 'Evaluación previa incluida'],
                      howToOrder: ['Agenda en clinicanorte.cl', 'Asiste a evaluación', 'Sesión el mismo día'],
                      benefits: ['Sin dolor', 'Resultados inmediatos']
                    }
                  ]
                })
              }
            }]
          })
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const aiPage = await analyzePageWithAI({
      brandName: 'Clínica Norte',
      website: 'clinicanorte.cl',
      pdfDocs: [{ fileName: 'tarifas.pdf', businessSummary: 'Odontología', rawTextExcerpt: 'Blanqueamiento $89.990' }],
      fetchImpl: mockFallbackFetch
    });
    assert.equal(aiPage.analysisEngine, 'openai_ai');
    assert.equal(aiPage.products[0].name, 'Blanqueamiento Dental LED');

    // 3) PDF real con tabla de 3 columnas (Producto | Qué ofrece y cómo se solicita | Valor) + reanalyze + aislamiento estricto por página
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    const tablePdfBuf = await buildRealCatalogPdfBuffer(`
      <h2>CATÁLOGO DE SERVICIOS</h2>
      <h3>1. Certificados y documentación personal</h3>
      <table style="width:100%;border-collapse:collapse;font-size:11px;">
        <tr><th style="text-align:left;width:28%;padding:6px;">Producto</th><th style="text-align:left;width:52%;padding:6px;">Qué ofrece y cómo se solicita</th><th style="text-align:left;width:20%;padding:6px;">Valor</th></tr>
        <tr><td style="padding:6px;">Certificado de Antecedentes</td><td style="padding:6px;">Formulario con nombre, RUT, correo y WhatsApp.</td><td style="padding:6px;">$10.000</td></tr>
        <tr><td style="padding:6px;">Certificado OS-10</td><td style="padding:6px;">Selección de versión e ingreso de nombre, RUT y fecha.</td><td style="padding:6px;">$35.000</td></tr>
        <tr><td style="padding:6px;">Carpeta Tributaria Regular</td><td style="padding:6px;">Generación con selección de períodos F29 y F22.</td><td style="padding:6px;">$70.000</td></tr>
      </table>
    `);
    const parsedTable = await parseBusinessPdfBuffer(tablePdfBuf, 'catalogo-tabla.pdf', { useAi: false });
    assert.equal(parsedTable.analysisEngine, 'spatial_table_parser');
    assert.equal(parsedTable.products.length, 3);
    assert.equal(parsedTable.products[0].name, 'Certificado de Antecedentes');
    assert.equal(parsedTable.products[0].price, '$10.000');
    assert.equal(parsedTable.products[2].name, 'Carpeta Tributaria Regular');
    assert.equal(parsedTable.products[2].price, '$70.000');

    // Probar endpoints /pdf, /pdf/:docId/reanalyze, /pdf/:docId/download y aislamiento total entre Página A y Página B
    const apiServer = http.createServer(app);
    await new Promise((resolve) => apiServer.listen(0, '127.0.0.1', resolve));
    const apiPort = apiServer.address().port;
    const baseApi = `http://127.0.0.1:${apiPort}`;
    const reg = registerUser({ name: 'KB Isolation User', email: `kb_${Date.now()}@trimix.cl`, password: 'Password123!' });
    activatePlanForUser(reg.user.id, 'agency', { paymentRef: `REF-KB-${Date.now()}`, billingType: 'subscription', autoRenew: true, amountClp: 59990 });
    const authHeaders = { Authorization: `Bearer ${reg.token}` };
    try {
      const b1 = await fetch(`${baseApi}/api/brands`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Pagina Uno KB' })
      }).then((r) => r.json());
      const b2 = await fetch(`${baseApi}/api/brands`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Pagina Dos KB' })
      }).then((r) => r.json());

      const fd = new FormData();
      fd.append('pdf', new Blob([tablePdfBuf], { type: 'application/pdf' }), 'catalogo-tabla.pdf');
      const up = await fetch(`${baseApi}/api/brands/${b1.brand.id}/pdf`, { method: 'POST', headers: authHeaders, body: fd }).then((r) => r.json());
      assert.equal(up.ok, true);
      assert.equal(up.doc.productsCount, 3);
      assert.equal(up.brand.businessDocs[0].storedPath, undefined, 'Must never expose server disk paths');

      // Re-analizar PDF guardado en Página 1
      const rean = await fetch(`${baseApi}/api/brands/${b1.brand.id}/pdf/${up.doc.id}/reanalyze`, {
        method: 'POST',
        headers: authHeaders
      }).then((r) => r.json());
      assert.equal(rean.ok, true);
      assert.equal(rean.doc.productsCount, 3);

      // Página 1 puede descargar su PDF; Página 2 NO puede ver ni descargar el PDF de Página 1
      const dl1 = await fetch(`${baseApi}/api/brands/${b1.brand.id}/pdf/${up.doc.id}/download`, { headers: authHeaders });
      assert.equal(dl1.status, 200);
      const dl2 = await fetch(`${baseApi}/api/brands/${b2.brand.id}/pdf/${up.doc.id}/download`, { headers: authHeaders });
      assert.equal(dl2.status, 404);

      const allBrands = await fetch(`${baseApi}/api/brands`, { headers: authHeaders }).then((r) => r.json());
      const fresh2 = allBrands.brands.find((x) => x.id === b2.brand.id);
      assert.equal(fresh2.businessDocs.length, 0);
      assert.equal(fresh2.products.length, 0);

      // Limpiar archivo de disco al eliminar PDF
      await fetch(`${baseApi}/api/brands/${b1.brand.id}/pdf/${up.doc.id}`, { method: 'DELETE', headers: authHeaders });
    } finally {
      deleteUserAccount(reg.user.id);
      await new Promise((resolve) => apiServer.close(resolve));
    }
  } finally {
    if (prevGem === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = prevGem;
    if (prevOai === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = prevOai;
  }
});

test('Mutually exclusive topic modes (auto / custom all_days / custom per_day), clean captions without HOY DESTACAMOS, and UI cleanliness', () => {
  const { getLocalDateKey, getWeekdayKeyForDate } = require('../src/analyzer/contentStrategy');
  const todayKey = getLocalDateKey('America/Santiago', 0);
  const todayWk = getWeekdayKeyForDate(todayKey);

  const baseProducts = [
    { id: 'p-ant', name: 'Certificado de Antecedentes', price: '$10.000', description: 'Formulario con nombre, RUT, correo y WhatsApp.', features: ['100% online'], ctaUrl: 'demo.cl' },
    { id: 'p-os10', name: 'Certificado OS-10', price: '$35.000', description: 'Selección de versión e ingreso de datos.', features: ['Entrega ágil'], ctaUrl: 'demo.cl' }
  ];

  // 1) Modo AUTO: aunque exista un customTopic viejo guardado, NO se sobrepone — rota por productos
  const autoBrand = {
    name: 'Demo Chile',
    website: 'demo.cl',
    whatsapp: '+56 9 1111 2222',
    topicMode: 'auto',
    customScope: 'all_days',
    customTopic: 'Tema viejo que NO debe sobreponerse',
    products: baseProducts
  };
  const autoBatch = selectBatchTopics(autoBrand, 0, 1);
  assert.equal(autoBatch.featuredProduct.name, 'Certificado OS-10');
  assert.equal(autoBatch.featuredProduct.price, '$35.000');
  assert.equal(autoBatch.featuredProduct.isCustomTopic, false);

  // 2) Modo CUSTOM + all_days: usa exactamente el tema del cliente todos los días
  const customAllBrand = {
    ...autoBrand,
    topicMode: 'custom',
    customScope: 'all_days',
    customTopic: 'Paquete Premium Arriendo — $35.000'
  };
  const allBatch0 = selectBatchTopics(customAllBrand, 0);
  const allBatch1 = selectBatchTopics(customAllBrand, 1);
  assert.equal(allBatch0.featuredProduct.name, 'Paquete Premium Arriendo');
  assert.equal(allBatch0.featuredProduct.price, '$35.000');
  assert.equal(allBatch1.featuredProduct.name, 'Paquete Premium Arriendo');

  // 3) Modo CUSTOM + per_day: usa exactamente el producto (con precio) elegido para ese día
  const customPerDayBrand = {
    ...autoBrand,
    topicMode: 'custom',
    customScope: 'per_day',
    dailyCustomTopics: {
      [todayWk]: { productId: 'p-ant', text: '' }
    }
  };
  const perDayBatch = selectBatchTopics(customPerDayBrand, 0);
  assert.equal(perDayBatch.featuredProduct.name, 'Certificado de Antecedentes');
  assert.equal(perDayBatch.featuredProduct.price, '$10.000');

  // 4) Caption NUNCA incluye "¡HOY DESTACAMOS:" y SIEMPRE menciona el producto y su precio
  const cap = buildCaption(customPerDayBrand, perDayBatch.feedTopic, perDayBatch.productOfTheDay, perDayBatch.angles);
  assert.equal(/HOY\s+DESTACAMOS/i.test(cap), false, 'Caption must never say HOY DESTACAMOS');
  assert.equal(cap.includes('Certificado de Antecedentes'), true);
  assert.equal(cap.includes('$10.000'), true);

  // 5) La interfaz HTML no menciona Playwright ni nombres de proveedores IA ni muestra consola negra de programador
  const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'docs', 'app.js'), 'utf8');
  assert.equal(/playwright|gemini|openai|nano banana/i.test(indexHtml), false, 'UI must not mention Playwright or specific AI vendor names');
  assert.equal(/IA Gemini|IA OpenAI|Nano Banana/i.test(appJs), false, 'app.js must never display AI provider names to customers');
  assert.equal(indexHtml.includes('id="consoleBox"'), false, 'UI must not show black terminal consoleBox');
  assert.equal(indexHtml.includes('id="visualProgressCard"'), true, 'UI must render visualProgressCard');
  assert.equal(indexHtml.includes('id="mediaLightboxModal"'), true, 'UI must include interactive lightbox modal');
  assert.equal(indexHtml.includes('id="btnStartSchedule"'), true, 'UI must offer Start Daily Schedule button at the end');
  assert.equal(indexHtml.includes('id="btnPublish"'), true, 'UI must offer single Publish Now button');
  assert.equal(indexHtml.includes('id="btnPublishFinal"'), false, 'Duplicate bottom Publish button must be removed');
  assert.equal(indexHtml.includes('id="btnSaveReelConfig"'), false, 'Duplicate Save Reel Config button must be removed');
  assert.equal(indexHtml.includes('id="reelStylesGrid"'), true, 'UI must include Reel styles grid for rotation mode');
  assert.equal(indexHtml.includes('id="reelCustomPrompt"'), true, 'UI must include custom Reel prompt textarea');
  assert.equal(indexHtml.includes('id="sumReelStyleName"'), true, 'UI Paso 5 summary must show active Reel style');
  assert.equal(indexHtml.includes('id="btnTplPrev"'), true, 'UI must include horizontal carousel Prev button');
  assert.equal(indexHtml.includes('id="btnTplNext"'), true, 'UI must include horizontal carousel Next button');
  assert.equal(indexHtml.includes('tpl-carousel-track'), true, 'UI must render templates as a horizontal sliding gallery');
  assert.equal(indexHtml.includes('id="vpCountdownBadge"'), true, 'UI must display live countdown clock during preview/publish');
  assert.equal(indexHtml.includes('id="vpCountdownText"'), true, 'UI must display countdown text MM:SS');
  assert.equal(indexHtml.includes('id="btnAutoOrganizeCalendar"'), true, 'UI must offer 1-click PDF theme calendar organizer');
  assert.equal(/id="brandPdfFile"[^>]*multiple/i.test(indexHtml), true, 'PDF uploader must allow uploading multiple PDFs');

  // 6) Persistencia de analysisOptions: desmarcar "Analizar página web" (useWeb: false) NO debe revertirse en actualizaciones posteriores
  const { upsertBrand, getBrand } = require('../src/jobs/scheduler');
  const optReg = registerUser({ name: 'Opt Owner', email: `opt_owner_${Date.now()}@trimix.cl`, password: 'Password123!' });
  try {
    const bOpt = upsertBrand({ name: 'Solo PDF Test', analysisOptions: { useWeb: false, usePdf: true } }, optReg.user.id);
    assert.equal(bOpt.analysisOptions.useWeb, false, 'useWeb: false must persist on save');
    assert.equal(bOpt.analysisOptions.usePdf, true, 'usePdf: true must persist on save');
    const bOptAfter = upsertBrand({ id: bOpt.id, whatsapp: '+56 9 1234 5678' }, optReg.user.id);
    assert.equal(bOptAfter.analysisOptions.useWeb, false, 'Subsequent brand updates must NOT revert useWeb back to true');
    assert.equal(getBrand(bOpt.id, optReg.user.id).analysisOptions.useWeb, false);
  } finally {
    deleteUserAccount(optReg.user.id);
  }
});

test('All 6 content angles + custom instructions render complete sentences without mid-idea truncation across all 22 templates', () => {
  const { CONTENT_ANGLE_OPTIONS, buildTopicForAngle } = require('../src/analyzer/contentStrategy');
  const { buildHtmlFlyer } = require('../src/creative/htmlTemplates');

  const brand = {
    name: 'Preparadores NYC',
    website: 'preparadoresnyc.com/chile',
    whatsapp: '+56 9 8877 6655',
    contentCustomPrompt: 'Somos los únicos en Chile con software propio: sin dinero por adelantado y entrega en menos de 2 minutos.',
    deepProfile: {
      faqs: [
        { q: '¿Debo pagar antes de ver el documento?', a: 'No, revisas una vista previa completa antes de pagar.' },
        { q: '¿Cuánto demora la entrega?', a: 'Todo el proceso es automático y lo recibes en menos de 2 minutos.' }
      ]
    }
  };
  const product = {
    id: 'paquete-arriendo',
    name: 'Paquete Premium Arriendo',
    price: '$35.000',
    description: 'Incluye contrato laboral, seis liquidaciones de sueldo, certificado de cotizaciones AFP y DICOM. Formulario rápido con antecedentes personales, laborales y financieros.',
    features: [
      'Incluye contrato de trabajo y seis liquidaciones de sueldo completas.',
      'Certificado de cotizaciones AFP e informe comercial DICOM actualizados.',
      'Formulario guiado 100% online con entrega directa en tu correo.'
    ],
    howToOrder: [
      'Ingresa a preparadoresnyc.com/chile y selecciona Paquete Premium Arriendo.',
      'Completa el formulario con tus antecedentes personales, laborales y financieros.',
      'Revisa tu vista previa sin compromiso y recibe todo en menos de 2 minutos.'
    ],
    benefits: [
      'Ahorras horas de trámites con todos tus documentos listos en un solo paquete.',
      'Precio único transparente de $35.000 sin cobros por adelantado.',
      'Soporte directo por WhatsApp en cada paso del proceso.'
    ],
    ctaUrl: 'preparadoresnyc.com/chile'
  };

  assert.equal(CONTENT_ANGLE_OPTIONS.length, 6);
  for (const angle of CONTENT_ANGLE_OPTIONS) {
    const topic = buildTopicForAngle({
      brand,
      product,
      angleId: angle.id,
      customInstruction: brand.contentCustomPrompt
    });
    assert.equal(topic.detailDescription.includes('…'), false, `Angle ${angle.id} detail must not end with truncated ellipsis`);
    assert.equal(topic.customNote, brand.contentCustomPrompt, `Angle ${angle.id} must preserve full custom instruction`);
    for (const c of topic.cards) {
      assert.equal(c.desc.includes('…'), false, `Angle ${angle.id} card "${c.title}" must not truncate mid-sentence`);
    }

    // Probar renderizado completo en varias plantillas + comprobar auto-fit runtime en todas las 22
    const htmlStory = buildHtmlFlyer({ brand, topic, productOfTheDay: product, template: TEMPLATES[0], format: 'story' });
    assert.equal(htmlStory.includes('__TRIMIX_FIT_READY__'), true);
    assert.equal(htmlStory.includes('entrega en menos de 2 minutos'), true, `Angle ${angle.id} must render full custom instruction`);
  }

  // Verificar que las 22 plantillas incluyen el motor auto-fit y muestran el texto completo del enfoque FAQ
  const faqTopic = buildTopicForAngle({ brand, product, angleId: 'preguntas_frecuentes', customInstruction: brand.contentCustomPrompt });
  for (const tpl of TEMPLATES) {
    const htmlFeed = buildHtmlFlyer({ brand, topic: faqTopic, productOfTheDay: product, template: tpl, format: 'feed' });
    assert.equal(htmlFeed.includes('__TRIMIX_FIT_READY__'), true, `Template ${tpl.id} must include runtime auto-fit`);
    assert.equal(htmlFeed.includes('Paquete Premium Arriendo'), true, `Template ${tpl.id} must keep full product name`);
  }

  // Regresión exacta del pantallazo del usuario: jamás cortar "PREPARADORES NYC CHILE", "fecha de nacimiento", "formulario digital" ni "$10.000" en ninguna de las 22 plantillas
  const exactBrand = {
    name: 'Preparadores NYC Chile',
    website: 'www.preparadoresnyc.com',
    whatsapp: '+56933686427'
  };
  const exactProduct = {
    id: 'cert-ant',
    name: 'Certificado de Antecedentes',
    price: '$10.000',
    description: 'Formulario con nombre, RUT, fecha de nacimiento, correo y WhatsApp.',
    features: [
      'Incluye nombre, RUT y fecha de nacimiento',
      'Solicitud mediante formulario digital',
      'Envío a correo y WhatsApp'
    ],
    ctaUrl: 'www.preparadoresnyc.com'
  };
  const exactTopic = buildTopicForAngle({ brand: exactBrand, product: exactProduct, angleId: 'detallar_pedido' });
  for (const c of exactTopic.cards) {
    assert.equal(/fecha de$/i.test(c.title.trim()), false, `Card title must never end mid-phrase: "${c.title}"`);
    assert.equal(/mediante formulario$/i.test(c.title.trim()), false, `Card title must never drop final word: "${c.title}"`);
  }
  for (const tpl of TEMPLATES) {
    for (const fmt of ['story', 'feed']) {
      const html = buildHtmlFlyer({ brand: exactBrand, topic: exactTopic, productOfTheDay: exactProduct, template: tpl, format: fmt });
      assert.equal(html.includes('PREPARADORES N<'), false, `${tpl.id} (${fmt}) must never chop brandName to PREPARADORES N`);
      assert.equal(html.includes('PREPARADORES NYC C<'), false, `${tpl.id} (${fmt}) must never chop brandName to PREPARADORES NYC C`);
      assert.equal(html.includes('fecha de<'), false, `${tpl.id} (${fmt}) must never chop "fecha de nacimiento" at "fecha de"`);
      assert.equal(html.includes('>$10.00<'), false, `${tpl.id} (${fmt}) must never chop "$10.000" to "$10.00"`);
      assert.equal(/certificado de<\/div>/i.test(html), false, `${tpl.id} (${fmt}) must never truncate "Certificado de Antecedentes" to "Certificado de"`);
      const plainText = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '');
      assert.equal(/antecedentes/i.test(plainText), true, `${tpl.id} (${fmt}) must always include the full word "Antecedentes"`);
    }
  }
  // Verificar explícitamente que en abstract-3d-coil el texto completo va POR ENCIMA del gráfico 3D
  const coilHtml = buildHtmlFlyer({
    brand: exactBrand,
    topic: exactTopic,
    productOfTheDay: exactProduct,
    template: TEMPLATES.find((t) => t.id === 'abstract-3d-coil'),
    format: 'story'
  });
  assert.equal(coilHtml.includes('>CERTIFICADO DE ANTECEDENTES<'), true, 'abstract-3d-coil must write the full phrase CERTIFICADO DE ANTECEDENTES');
  assert.equal(/\.coil-layer\s*\{[^}]*z-index:\s*2/.test(coilHtml), true, 'abstract-3d-coil 3D graphic must stay behind text (z-index: 2)');
  assert.equal(/\.stack-wrap\s*\{[^}]*z-index:\s*6/.test(coilHtml), true, 'abstract-3d-coil text stack must sit above the 3D graphic (z-index: 6)');
});

test('Trimix Pro Reels Studio renders 30fps kinetic 1080x1920 MP4 with procedural music+SFX, captions, and CTA end card', async () => {
  const { generateProceduralReelAudioWav } = require('../src/creative/reelAudioSynth');
  const { buildKineticCaptionChunks, buildReelStudioHtml } = require('../src/creative/reelStudioEngine');
  const { generateTrimixBatch } = require('../src/creative/trimixRenderer');

  // 1) Audio procedural WAV estéreo no silencioso
  const tmpDir = path.join(os.tmpdir(), `trimix-reel-pro-${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  try {
    const wavPath = path.join(tmpDir, 'test-audio.wav');
    generateProceduralReelAudioWav(wavPath, { durationSec: 4.0 });
    const wavBuf = fs.readFileSync(wavPath);
    assert.equal(wavBuf.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wavBuf.toString('ascii', 8, 12), 'WAVE');
    let maxSample = 0;
    for (let i = 44; i < wavBuf.length - 1; i += 20) {
      const s = Math.abs(wavBuf.readInt16LE(i));
      if (s > maxSample) maxSample = s;
    }
    assert.equal(maxSample > 8000, true, `Procedural soundtrack must be clearly audible (peak=${maxSample})`);

    // 2) Subtítulos cinéticos palabra por palabra con palabra destacada
    const chunks = buildKineticCaptionChunks('Certificado de Antecedentes $10.000 online', 0.25, 3.0);
    assert.equal(chunks.length >= 2, true);
    assert.equal(chunks.some((c) => c.words.some((w) => w.hi && w.txt.includes('$10.000'))), true, 'Price token must be highlighted');

    // 3) HTML del motor 30fps incluye física spring y zona segura Reels
    const html = buildReelStudioHtml({
      storyDataUris: [],
      brandName: 'Preparadores NYC Chile',
      productName: 'Certificado de Antecedentes',
      price: '$10.000',
      hookLabel: 'DETALLE DEL PRODUCTO',
      ctaLabel: 'PEDIR AHORA',
      website: 'www.preparadoresnyc.com',
      whatsapp: '+56933686427',
      captionChunks: chunks
    });
    assert.equal(html.includes('window.__TRIMIX_REEL__'), true);
    assert.equal(html.includes('drawKineticCaptions'), true);
    assert.equal(html.includes('drawEndCard'), true);

    // 4) Generación real end-to-end (3 Historias + 1 Feed + 1 Reel Pro 30fps con Chromium + FFmpeg)
    const manifest = await generateTrimixBatch({
      brand: {
        id: 'reel-pro-test',
        name: 'Preparadores NYC Chile',
        website: 'www.preparadoresnyc.com',
        whatsapp: '+56933686427',
        storyTemplateId: 'abstract-3d-coil',
        feedTemplateId: 'buzz-social-proof',
        contentCustomPrompt: 'Sin dinero por adelantado y envío en menos de 2 minutos.',
        products: [
          {
            id: 'cert-ant',
            name: 'Certificado de Antecedentes',
            price: '$10.000',
            description: 'Formulario con nombre, RUT, fecha de nacimiento, correo y WhatsApp.',
            features: ['Incluye nombre, RUT y fecha de nacimiento', 'Solicitud mediante formulario digital', 'Envío a correo y WhatsApp'],
            ctaUrl: 'www.preparadoresnyc.com'
          }
        ]
      },
      outDir: tmpDir,
      batchId: 'reel-pro-batch',
      includeVideo: true
    });
    assert.ok(manifest.feedReel, 'Reel MP4 must be produced');
    assert.equal(manifest.feedReel.engine, 'trimix_pro_reel_canvas_30fps');
    assert.equal(manifest.feedReel.hasAudio, true);
    assert.equal(manifest.feedReel.fps, 30);
    assert.equal(fs.existsSync(manifest.feedReel.path), true);
    assert.equal(fs.statSync(manifest.feedReel.path).size > 80000, true, 'Pro Reel MP4 must be a substantial encoded video');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Multi-style Reel Director: 7 independent styles (incl. Cinema 3D Three.js), custom prompt, API /api/reel-styles, and per-page persistence', async () => {
  const { REEL_STYLE_OPTIONS, REEL_PACE_OPTIONS, REEL_AUDIO_OPTIONS, sanitizeReelConfig, buildReelStoryboard } = require('../src/creative/reelDirector');
  const { buildReelStudioHtml } = require('../src/creative/reelStudioEngine');
  const { buildCinema3dReelHtml } = require('../src/creative/reelCinema3dEngine');
  const { upsertBrand, getBrand } = require('../src/jobs/scheduler');

  assert.equal(REEL_STYLE_OPTIONS.length, 13);
  assert.equal(REEL_STYLE_OPTIONS.some((s) => s.id === 'cinema_3d' && s.independent === true), true);
  assert.equal(REEL_PACE_OPTIONS.length, 3);
  assert.equal(REEL_AUDIO_OPTIONS.length, 7);

  const customPrompt = 'Haz una animación explicando en 3 pasos cómo pedir online sin dinero por adelantado. Luego muestra que el documento llega en menos de 2 minutos. Finalmente invita a escribir por WhatsApp.';

  // 1) Cada estilo independiente (incluyendo cinema_3d Three.js) respeta el prompt del cliente sin cortar frases
  for (const st of ['cinema_3d', 'animation_2d', 'paper_cut', 'kinetic_neon', 'stick_story', 'minimal_luxury']) {
    const sb = await buildReelStoryboard({
      brand: {
        name: 'Preparadores NYC Chile',
        website: 'www.preparadoresnyc.com',
        whatsapp: '+56933686427'
      },
      productOfTheDay: {
        name: 'Certificado de Antecedentes',
        price: '$10.000',
        features: ['Formulario online rápido', 'Entrega en menos de 2 minutos']
      },
      reelConfig: { style: st, pace: 'energetic', audioMode: 'music_sfx', prompt: customPrompt, showCaptions: true },
      allowAi: false
    });
    assert.equal(sb.style, st);
    assert.equal(sb.durationSec, 9.0);
    assert.equal(sb.scenes.length, 3);
    assert.match(sb.scenes[0].body, /sin dinero por adelantado/i);
    if (st === 'cinema_3d') {
      const html3d = buildCinema3dReelHtml({ storyboard: sb, captionChunks: [] });
      assert.equal(html3d.includes('three.module.js'), true);
      assert.equal(html3d.includes('buildPixarHero'), true);
      assert.equal(html3d.includes('buildMagicalPortal'), true);
      assert.equal(html3d.includes('split(/\\s+/)'), true);
    } else {
      const html = buildReelStudioHtml({ storyboard: sb, captionChunks: [] });
      assert.equal(html.includes('drawStyledStandaloneScene'), true);
      assert.equal(html.includes('split(/\\s+/)'), true, 'wrapLines regex inside HTML must preserve \\s+ and never split on letter s');
      assert.equal(html.includes(st), true);
    }
  }

  // 2) sanitizeReelConfig limpia valores inválidos con defaults seguros
  const san = sanitizeReelConfig({ style: 'invalid_style', pace: 'warp', audioMode: 'invalid', prompt: '  Hola   mundo  ', showCaptions: false });
  assert.equal(san.style, 'flyer_sync');
  assert.equal(san.pace, 'balanced');
  assert.equal(san.audioMode, 'upbeat_pop');
  assert.equal(san.prompt, 'Hola mundo');
  assert.equal(san.showCaptions, false);

  // 3) GET /api/reel-styles + aislamiento estricto por página
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const reg = registerUser({ name: 'Reel Style Owner', email: `reelstyle_${Date.now()}@trimix.cl`, password: 'Password123!' });
  activatePlanForUser(reg.user.id, 'agency', { paymentRef: `REF-REEL-${Date.now()}`, billingType: 'subscription', autoRenew: true, amountClp: 59990 });
  try {
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}/api/reel-styles`).then((r) => r.json());
    assert.equal(res.ok, true);
    assert.equal(res.styles.length, 13);
    assert.equal(res.styles.some((s) => s.id === 'cinema_3d' && s.independent === true), true);
    assert.equal(res.styles.some((s) => s.id === 'animation_2d' && s.independent === true), true);

    const b1 = upsertBrand({
      name: 'Marca 3D Pixar',
      reelConfig: { style: 'cinema_3d', pace: 'cinematic', audioMode: 'music_sfx', prompt: customPrompt, showCaptions: true }
    }, reg.user.id);
    const b2 = upsertBrand({ name: 'Marca Default' }, reg.user.id);

    assert.equal(getBrand(b1.id, reg.user.id).reelConfig.style, 'cinema_3d');
    assert.equal(getBrand(b1.id, reg.user.id).reelConfig.prompt, customPrompt);
    assert.equal(getBrand(b2.id, reg.user.id).reelConfig.style, 'flyer_sync');
    assert.equal(getBrand(b2.id, reg.user.id).reelConfig.prompt, '');

    // Actualizar otro campo de Marca 3D NO debe borrar su reelConfig
    upsertBrand({ id: b1.id, whatsapp: '+56 9 5555 4444' }, reg.user.id);
    assert.equal(getBrand(b1.id, reg.user.id).reelConfig.style, 'cinema_3d');
    assert.equal(getBrand(b1.id, reg.user.id).reelConfig.prompt, customPrompt);
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Deep multi-PDF thematic organizer interleaves categories across calendar days and job timing exposes live ETA', async () => {
  const { organizeProductsByTheme, buildProductCalendar } = require('../src/analyzer/contentStrategy');
  const { upsertBrand } = require('../src/jobs/scheduler');

  // 1) Intercalado temático automático desde múltiples PDFs/categorías (evita repetir misma categoría días seguidos)
  const rawProds = [
    { id: 'c1', name: 'Certificado Antecedentes', price: '$10.000', category: 'Certificados', sourceFile: 'pdf1.pdf' },
    { id: 'c2', name: 'Certificado OS-10', price: '$35.000', category: 'Certificados', sourceFile: 'pdf1.pdf' },
    { id: 't1', name: 'Carpeta Tributaria', price: '$70.000', category: 'Tributarios', sourceFile: 'pdf2.pdf' },
    { id: 't2', name: 'Boletas Honorarios', price: '$20.000', category: 'Tributarios', sourceFile: 'pdf2.pdf' },
    { id: 'l1', name: 'Liquidaciones Sueldo', price: '$15.000', category: 'Laborales', sourceFile: 'pdf2.pdf' }
  ];
  const organized = organizeProductsByTheme(rawProds);
  assert.equal(organized.length, 5);
  assert.notEqual(organized[0].category, organized[1].category, 'Day 1 and Day 2 must cover distinct categories');
  assert.notEqual(organized[1].category, organized[2].category, 'Day 2 and Day 3 must cover distinct categories');

  const cal = buildProductCalendar({ name: 'Demo Multi PDF', products: organized, calendarConfig: { startDate: '2026-12-27' } }, 7);
  assert.equal(cal.length, 7);
  assert.ok(cal[0].themeLabel && cal[0].recommendedAngleLabel);
  assert.notEqual(cal[0].themeLabel, cal[1].themeLabel);

  // 2) Endpoint POST /api/brands/:brandId/calendar/auto-organize + POST /api/jobs/run expone etaSeconds y estimatedTotalSec
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const reg = registerUser({ name: 'PDF Organizer Owner', email: `pdforg_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const authHeaders = { Authorization: `Bearer ${reg.token}`, 'Content-Type': 'application/json' };
  try {
    const port = server.address().port;
    const b = upsertBrand({ name: 'Multi PDF Brand', products: rawProds }, reg.user.id);
    const orgRes = await fetch(`http://127.0.0.1:${port}/api/brands/${b.id}/calendar/auto-organize`, {
      method: 'POST',
      headers: authHeaders
    }).then((r) => r.json());
    assert.equal(orgRes.ok, true);
    assert.equal(orgRes.organizedCount, 5);
    assert.equal(orgRes.themes.length, 3);
    assert.notEqual(orgRes.calendar[0].themeLabel, orgRes.calendar[1].themeLabel);

    const runRes = await fetch(`http://127.0.0.1:${port}/api/jobs/run`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ brandId: b.id, mode: 'preview', targets: ['instagram'] })
    }).then((r) => r.json());
    assert.equal(runRes.ok, true);
    assert.equal(Number(runRes.job.estimatedTotalSec) >= 10, true, 'Job must expose estimatedTotalSec for countdown clock');
    assert.equal(Number(runRes.job.etaSeconds) >= 3, true, 'Job must expose live etaSeconds for countdown clock');
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Strict Meta portfolio & per-page isolation: select-page isolates workspaces (logo, templates, Reel config, schedule) + live Android APK version', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseApi = `http://127.0.0.1:${port}`;
  const reg = registerUser({ name: 'Portfolio Isolation Owner', email: `portiso_${Date.now()}@trimix.cl`, password: 'Password123!' });
  activatePlanForUser(reg.user.id, 'agency', { paymentRef: `REF-ISO-${Date.now()}`, billingType: 'subscription', autoRenew: true, amountClp: 59990 });
  const authHeaders = { Authorization: `Bearer ${reg.token}`, 'Content-Type': 'application/json' };

  try {
    // 1) /api/auth/config expone androidAppVersion y /descargar-android responde sin caché con ?v=
    const cfg = await fetch(`${baseApi}/api/auth/config`).then((r) => r.json());
    assert.match(String(cfg.androidAppVersion || ''), /^3\.\d+\.\d+/);
    const dl = await fetch(`${baseApi}/descargar-android`, { redirect: 'manual' });
    assert.equal(dl.status, 302);
    assert.match(String(dl.headers.get('cache-control') || ''), /no-store/i);
    assert.match(String(dl.headers.get('location') || ''), /Trimix-Android\.apk\?v=3\./);

    // 2) Configurar Página A (con logo propio, estilo Reel cinema_3d, horario 09:00, plantilla custom exclusiva)
    const bA = await fetch(`${baseApi}/api/brands`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Página Portfolio A',
        metaPageId: 'pg_port_A',
        metaPortfolioName: 'Portafolio Alfa',
        storyTemplateId: 'gold-stage-3d',
        feedTemplateId: 'gold-stage-3d',
        reelConfig: { style: 'cinema_3d', prompt: 'Prompt exclusivo de A', pace: 'cinematic', audioMode: 'music_sfx', showCaptions: true },
        schedule: { enabled: true, time: '09:00', timezone: 'America/Santiago', targets: ['instagram', 'facebook'] }
      })
    }).then((r) => r.json());
    assert.equal(bA.ok, true);

    // Subir logo y plantilla custom EXCLUSIVOS de Página A
    const samplePng = path.join(__dirname, '..', 'docs', 'assets', 'trimix-symbol.png');
    const logoFd = new FormData();
    logoFd.append('logo', new Blob([fs.readFileSync(samplePng)], { type: 'image/png' }), 'logo-port-a.png');
    const logoRes = await fetch(`${baseApi}/api/brands/${bA.brand.id}/logo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${reg.token}` },
      body: logoFd
    }).then((r) => r.json());
    assert.equal(logoRes.ok, true);

    const tplFd = new FormData();
    tplFd.append('name', 'Template Solo A');
    tplFd.append('brandId', bA.brand.id);
    tplFd.append('image', new Blob([fs.readFileSync(samplePng)], { type: 'image/png' }), 'tpl-a.png');
    const tplRes = await fetch(`${baseApi}/api/templates/custom`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${reg.token}` },
      body: tplFd
    }).then((r) => r.json());
    assert.equal(tplRes.ok, true);

    // Conectar OAuth con 2 páginas de 2 Portafolios distintos
    saveBrandOAuth(bA.brand.id, 'facebook', {
      userId: 'fb_multi_port',
      userName: 'Multi Portfolio User',
      userAccessToken: 'EAAG_USER_MULTI',
      pageId: 'pg_port_A',
      pageName: 'Página Portfolio A',
      portfolioName: 'Portafolio Alfa',
      pageAccessToken: 'EAAG_PG_A',
      pages: [
        { id: 'pg_port_A', name: 'Página Portfolio A', portfolioId: 'biz_1', portfolioName: 'Portafolio Alfa', accessToken: 'EAAG_PG_A', igAccountId: 'ig_A', igUsername: '@pag_a' },
        { id: 'pg_port_B', name: 'Página Portfolio B', portfolioId: 'biz_2', portfolioName: 'Portafolio Beta', accessToken: 'EAAG_PG_B', igAccountId: 'ig_B', igUsername: '@pag_b' }
      ]
    });

    // 3) Seleccionar Página B desde select-page -> DEBE crear espacio separado SIN sobrescribir Página A
    const selB = await fetch(`${baseApi}/api/brands/${bA.brand.id}/oauth/select-page`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ pageId: 'pg_port_B' })
    }).then((r) => r.json());
    assert.equal(selB.ok, true);
    assert.equal(selB.createdWorkspace, true);
    assert.notEqual(selB.switchedBrandId, bA.brand.id, 'Selecting a different Meta page must isolate it in its own workspace');
    assert.equal(selB.brand.name, 'Página Portfolio B');
    assert.equal(selB.brand.metaPageId, 'pg_port_B');
    assert.equal(selB.brand.metaPortfolioName, 'Portafolio Beta');
    assert.equal(selB.brand.logoCustom, false, 'Page B must NOT inherit Page A custom logo');
    assert.equal(selB.brand.reelConfig.style, 'flyer_sync', 'Page B must NOT inherit Page A Reel config');
    assert.equal(selB.brand.schedule.enabled, false, 'Page B must NOT inherit Page A active schedule');

    // 4) Verificar que Página A quedó 100% INTACTA
    const listAfter = await fetch(`${baseApi}/api/brands`, { headers: authHeaders }).then((r) => r.json());
    const freshA = listAfter.brands.find((x) => x.id === bA.brand.id);
    assert.equal(freshA.name, 'Página Portfolio A');
    assert.equal(freshA.logoCustom, true);
    assert.equal(freshA.reelConfig.style, 'cinema_3d');
    assert.equal(freshA.reelConfig.prompt, 'Prompt exclusivo de A');
    assert.equal(freshA.schedule.time, '09:00');
    assert.equal(freshA.schedule.enabled, true);

    // 5) Verificar aislamiento estricto de "Mis Templates": Template Solo A NO aparece en Página B
    const tplsA = await fetch(`${baseApi}/api/templates?brandId=${encodeURIComponent(bA.brand.id)}`, { headers: authHeaders }).then((r) => r.json());
    const tplsB = await fetch(`${baseApi}/api/templates?brandId=${encodeURIComponent(selB.switchedBrandId)}`, { headers: authHeaders }).then((r) => r.json());
    assert.equal(tplsA.templates.some((t) => t.id === tplRes.template.id), true);
    assert.equal(tplsB.templates.some((t) => t.id === tplRes.template.id), false, 'Page A custom template must NEVER leak to Page B');

    // 6) Volver a elegir Página A desde Página B -> vuelve al MISMO espacio existente sin duplicar
    const backToA = await fetch(`${baseApi}/api/brands/${selB.switchedBrandId}/oauth/select-page`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ pageId: 'pg_port_A' })
    }).then((r) => r.json());
    assert.equal(backToA.ok, true);
    assert.equal(backToA.switchedBrandId, bA.brand.id);
    assert.equal(backToA.createdWorkspace, false);

    // Limpiar plantilla custom creada en test
    await fetch(`${baseApi}/api/templates/custom/${tplRes.template.id}`, { method: 'DELETE', headers: authHeaders });
    clearBrandOAuth(bA.brand.id, 'all');
    clearBrandOAuth(selB.switchedBrandId, 'all');
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Flyer Rotativo + Reel Rotativo choose a DIFFERENT template and Reel style every day, isolated per page', async () => {
  const { resolveTemplateForDay } = require('../src/creative/templateCatalog');
  const { resolveReelStyleForDay } = require('../src/creative/reelDirector');
  const { upsertBrand, getBrand } = require('../src/jobs/scheduler');

  const reg = registerUser({ name: 'Rot Tester', email: `rot_${Date.now()}@trimixtest.cl`, password: 'Password123!' });
  activatePlanForUser(reg.user.id, 'agency', { paymentRef: `ROT-${Date.now()}`, amountClp: 59990 });
  const ownerId = reg.user.id;

  try {
    const bRot = upsertBrand({
      name: 'Página Rotativa Pro',
      storyTemplateId: 'glass-pink',
      feedTemplateId: 'glass-pink',
      templateRotation: {
        enabled: true,
        templateIds: ['fintech-cupo-aprobado', 'acid-lime-flag', 'versus-rojo-menta', 'midnight-violet-horizon']
      },
      reelConfig: {
        style: 'flyer_sync',
        pace: 'balanced',
        audioMode: 'music_sfx',
        showCaptions: true,
        rotation: {
          enabled: true,
          styles: ['cinema_3d', 'animation_2d', 'kinetic_neon']
        }
      }
    }, ownerId);

    const bFixed = upsertBrand({
      name: 'Página Fija',
      storyTemplateId: 'lila-tarjeta-3d',
      feedTemplateId: 'lila-tarjeta-3d',
      templateRotation: { enabled: false, templateIds: [] },
      reelConfig: { style: 'minimal_luxury', rotation: { enabled: false, styles: [] } }
    }, ownerId);

    // Persistencia aislada por página
    const reloadedRot = getBrand(bRot.id, ownerId);
    const reloadedFixed = getBrand(bFixed.id, ownerId);
    assert.equal(reloadedRot.templateRotation.enabled, true);
    assert.equal(reloadedRot.templateRotation.templateIds.length, 4);
    assert.equal(reloadedRot.reelConfig.rotation.enabled, true);
    assert.deepEqual(reloadedRot.reelConfig.rotation.styles, ['cinema_3d', 'animation_2d', 'kinetic_neon']);
    assert.equal(reloadedFixed.templateRotation.enabled, false);
    assert.equal(reloadedFixed.reelConfig.rotation.enabled, false);

    // Rotación diaria determinística: Día 0 != Día 1 != Día 2
    const t0 = resolveTemplateForDay(reloadedRot, { format: 'story', dayOffset: 0 });
    const t1 = resolveTemplateForDay(reloadedRot, { format: 'story', dayOffset: 1 });
    const t2 = resolveTemplateForDay(reloadedRot, { format: 'story', dayOffset: 2 });
    assert.equal(t0.isRotating, true);
    assert.equal(t0.poolSize, 4);
    assert.notEqual(t0.template.id, t1.template.id);
    assert.notEqual(t1.template.id, t2.template.id);
    assert.equal(t0.nextTemplate.id, t1.template.id);

    const r0 = resolveReelStyleForDay(reloadedRot, 0);
    const r1 = resolveReelStyleForDay(reloadedRot, 1);
    const r2 = resolveReelStyleForDay(reloadedRot, 2);
    assert.equal(r0.isRotating, true);
    assert.equal(r0.poolSize, 3);
    assert.notEqual(r0.style, r1.style);
    assert.notEqual(r1.style, r2.style);
    assert.equal(r0.nextStyle, r1.style);

    // Página fija mantiene siempre su plantilla y estilo fijos
    const tf0 = resolveTemplateForDay(reloadedFixed, { format: 'feed', dayOffset: 0 });
    const tf1 = resolveTemplateForDay(reloadedFixed, { format: 'feed', dayOffset: 1 });
    assert.equal(tf0.isRotating, false);
    assert.equal(tf0.template.id, 'lila-tarjeta-3d');
    assert.equal(tf1.template.id, 'lila-tarjeta-3d');

    const rf0 = resolveReelStyleForDay(reloadedFixed, 0);
    const rf1 = resolveReelStyleForDay(reloadedFixed, 1);
    assert.equal(rf0.isRotating, false);
    assert.equal(rf0.style, 'minimal_luxury');
    assert.equal(rf1.style, 'minimal_luxury');

    // Todas las 19 nuevas plantillas tienen su miniatura JPG generada en docs/assets/templates
    const new19 = [
      'fintech-cupo-aprobado', 'lila-tarjeta-3d', 'amber-workspace-ui', 'arcoiris-card-azul',
      'amarillo-moneda-3d', 'obsidian-phone-regalo', 'editorial-ilustracion-fuego', 'obsidian-rainbow-metal',
      'cobalt-b2b-dashboard', 'acid-lime-flag', 'comic-duo-showcase', 'versus-rojo-menta',
      'pastel-aurora-checklist', 'fintech-comparativa-cards', 'lavanda-estilo-pos', 'midnight-violet-horizon',
      'naranja-tres-pasos', 'violet-iphone-paso', 'clean-app-oferta-badge'
    ];
    for (const id of new19) {
      const jpg = path.join(__dirname, '..', 'docs', 'assets', 'templates', `${id}.jpg`);
      assert.ok(fs.existsSync(jpg) && fs.statSync(jpg).size > 8000, `Missing static thumbnail for ${id}`);
    }
  } finally {
    deleteUserAccount(reg.user.id);
  }
});

test('Guest preview isolation, dual Light/Dark logos + flyerStyleConfig, Square 1:1 feed, custom template rename, avatar upload, and real music/duration Reels', async () => {
  const { buildHtmlFlyer } = require('../src/creative/htmlTemplates');
  const { generateProceduralReelAudioWav } = require('../src/creative/reelAudioSynth');
  const { buildLocalStoryboard, sanitizeReelConfig } = require('../src/creative/reelDirector');

  // 1) Square 1:1 Feed (1080x1080) + flyerStyleConfig (logoScale, fontScale, logoVariant)
  const sqHtml = buildHtmlFlyer({
    brand: {
      name: 'Café Aurora',
      website: 'cafeaurora.cl',
      flyerStyleConfig: { logoVariant: 'dark', logoScale: 1.4, fontScale: 1.2 }
    },
    topic: { headline: 'Espresso de Especialidad', accent: '$3.500 hoy' },
    template: TEMPLATES[0],
    format: 'feed',
    logoDataUri: 'data:image/png;base64,iVBORw0KGgo='
  });
  assert.match(sqHtml, /height:\s*1080px/);
  assert.match(sqHtml, /USER_FONT_SCALE\s*=\s*1\.2/);

  // 2) Real distinct music genres + exact durationSec + prompt #1 priority
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trimix-audio-'));
  try {
    const popWav = path.join(tmpDir, 'pop.wav');
    const trapWav = path.join(tmpDir, 'trap.wav');
    const rPop = generateProceduralReelAudioWav(popWav, { durationSec: 8, musicStyle: 'upbeat_pop' });
    const rTrap = generateProceduralReelAudioWav(trapWav, { durationSec: 15, musicStyle: 'electronic_trap' });
    assert.equal(rPop.durationSec, 8);
    assert.equal(rTrap.durationSec, 15);
    assert.notEqual(rPop.bpm, rTrap.bpm);
    assert.ok(fs.statSync(trapWav).size > fs.statSync(popWav).size * 1.6, '15s WAV must be proportionally larger than 8s WAV');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const rc = sanitizeReelConfig({ style: 'cinema_3d', durationSec: 20, audioMode: 'latin_urban', prompt: 'Muestra café recién tostado en 3 pasos rápidos.' });
  assert.equal(rc.durationSec, 20);
  assert.equal(rc.audioMode, 'latin_urban');
  const sb = buildLocalStoryboard({ brand: { name: 'Café Aurora' }, reelConfig: rc });
  assert.equal(sb.durationSec, 20);
  assert.equal(sb.directedBy, 'prompt_priority_director');
  assert.match(sb.scenes[0].body, /café recién tostado/i);

  // 3) API checks: guest preview NEVER leaks other account, logged-in preview with ?token= shows own brand,
  //    dual logo upload, avatar upload, rename custom template, and mobile-google-auth endpoint
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const reg = registerUser({ name: 'Admin Trimix Test', email: 'msepulvedavargass@gmail.com', password: 'Password123!' });
  const authHdr = { Authorization: `Bearer ${reg.token}` };
  try {
    // Admin msepulvedavargass@gmail.com MUST have unlimited plan
    const me = await fetch(`${base}/api/auth/me`, { headers: authHdr }).then((r) => r.json());
    assert.equal(me.user.isAdmin, true);
    assert.equal(me.user.isUnlimited, true);
    assert.equal(me.plan.isUnlimited, true);

    // Create private brand for user
    const br = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: { ...authHdr, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Pastelería Privada Luna',
        website: 'pasteleria-luna.cl',
        products: [{ id: 'p-torta', name: 'Torta Tres Leches Artesanal', price: '$18.000', description: 'Torta fresca del día.' }]
      })
    }).then((r) => r.json());
    assert.equal(br.ok, true);

    // Guest preview MUST NOT see Pastelería Privada Luna nor Preparadores NYC
    const guestPrev = await fetch(`${base}/api/templates/glass-pink/preview?format=feed&brandId=${encodeURIComponent(br.brand.id)}`).then((r) => r.text());
    assert.equal(guestPrev.includes('Pastelería Privada Luna'), false);
    assert.equal(/preparadores|defunci[oó]n/i.test(guestPrev), false);

    // Logged-in preview with ?token= MUST show Pastelería Privada Luna & today's product
    const userPrev = await fetch(`${base}/api/templates/glass-pink/preview?format=feed&brandId=${encodeURIComponent(br.brand.id)}&token=${encodeURIComponent(reg.token)}`).then((r) => r.text());
    assert.equal(userPrev.includes('Pastelería Privada Luna'), true);
    assert.equal(userPrev.includes('Torta Tres Leches'), true);

    // Dual logo upload (light + dark) + Avatar upload + Rename custom template
    const samplePng = path.join(__dirname, '..', 'docs', 'assets', 'trimix-symbol.png');
    const blob = new Blob([fs.readFileSync(samplePng)], { type: 'image/png' });

    const fdDark = new FormData();
    fdDark.append('logo', blob, 'dark.png');
    fdDark.append('variant', 'dark');
    const logoDarkRes = await fetch(`${base}/api/brands/${br.brand.id}/logo?variant=dark`, { method: 'POST', headers: authHdr, body: fdDark }).then((r) => r.json());
    assert.equal(logoDarkRes.ok, true);
    assert.equal(logoDarkRes.brand.logoDarkCustom, true);

    const fdAv = new FormData();
    fdAv.append('avatar', blob, 'avatar.png');
    const avRes = await fetch(`${base}/api/auth/avatar`, { method: 'POST', headers: authHdr, body: fdAv }).then((r) => r.json());
    assert.equal(avRes.ok, true);
    assert.match(avRes.avatarUrl, /^\/api\/avatars\//);

    const fdTpl = new FormData();
    fdTpl.append('name', 'Plantilla Inicial');
    fdTpl.append('brandId', br.brand.id);
    fdTpl.append('image', blob, 'ref.png');
    const ctRes = await fetch(`${base}/api/templates/custom`, { method: 'POST', headers: authHdr, body: fdTpl }).then((r) => r.json());
    assert.equal(ctRes.ok, true);
    const renRes = await fetch(`${base}/api/templates/custom/${ctRes.template.id}`, {
      method: 'PATCH',
      headers: { ...authHdr, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Plantilla Renombrada Pro' })
    }).then((r) => r.json());
    assert.equal(renRes.ok, true);
    assert.equal(renRes.template.name, 'Plantilla Renombrada Pro');
    await fetch(`${base}/api/templates/custom/${ctRes.template.id}`, { method: 'DELETE', headers: authHdr });

    // Mobile Google Auth session endpoint check
    const mgPage = await fetch(`${base}/mobile-google-auth?session=test_sess_1`);
    assert.ok([200, 503].includes(mgPage.status));
    const postSess = await fetch(`${base}/api/auth/mobile-session/test_sess_1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: reg.token })
    }).then((r) => r.json());
    assert.equal(postSess.ok, true);
    const getSess = await fetch(`${base}/api/auth/mobile-session/test_sess_1`).then((r) => r.json());
    assert.equal(getSess.ready, true);
    assert.equal(getSess.token, reg.token);
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.5.0: account-wide copy templates, tone prefill, per-text sizes, 13 Reel styles (spokesperson/gothic/exec), and 1-20 daily multi-product Stories', async () => {
  const { buildHtmlFlyer } = require('../src/creative/htmlTemplates');
  const { REEL_STYLE_OPTIONS, buildLocalStoryboard } = require('../src/creative/reelDirector');
  const { buildReelStudioHtml } = require('../src/creative/reelStudioEngine');
  const { COPY_TONE_OPTIONS } = require('../src/creative/copyTonePrefill');

  // 1) 13 Reel styles including spokesperson_pro, corporate_exec, energetic_promo, gothic_dark, cyber_futuristic, organic_lifestyle
  assert.equal(REEL_STYLE_OPTIONS.length, 13);
  const styleIds = new Set(REEL_STYLE_OPTIONS.map((o) => o.id));
  for (const reqId of ['spokesperson_pro', 'corporate_exec', 'energetic_promo', 'gothic_dark', 'cyber_futuristic', 'organic_lifestyle']) {
    assert.equal(styleIds.has(reqId), true, `Missing Reel style: ${reqId}`);
    const sb = buildLocalStoryboard({
      brand: { name: 'Estudio Nova', website: 'estudionova.cl' },
      productOfTheDay: { name: 'Plan Digital Pro', price: '$24.990' },
      reelConfig: { style: reqId, durationSec: 12 }
    });
    const html = buildReelStudioHtml({ storyboard: sb });
    assert.ok(html.includes(reqId), `Reel HTML should configure style ${reqId}`);
    if (reqId === 'spokesperson_pro') {
      assert.ok(html.includes('drawStudioSpokesperson'), 'spokesperson_pro must include studio presenter lip-sync renderer');
    }
  }

  // 2) Per-text-type sizes (flyerStyleConfig.textSizes) injected cleanly into HTML runtime
  const sizedHtml = buildHtmlFlyer({
    brand: {
      name: 'Estudio Nova',
      website: 'estudionova.cl',
      flyerStyleConfig: {
        logoVariant: 'auto',
        logoScale: 1.1,
        fontScale: 1.0,
        textSizes: { title: 1.35, accent: 1.2, detail: 1.15, points: 1.1, cta: 1.25 }
      }
    },
    topic: { headline: 'Plan Digital Pro', accent: '$24.990', detailDescription: 'Servicio completo.' },
    template: TEMPLATES[0],
    format: 'story'
  });
  assert.ok(sizedHtml.includes('"title":1.35'));
  assert.ok(sizedHtml.includes('"cta":1.25'));
  assert.ok(sizedHtml.includes('classifyTextRole'));

  // 3) Multi-product daily Stories (up to 20 products/day in Stories ONLY; Square Post & Reel stay on 1 product)
  const twentyProducts = Array.from({ length: 20 }, (_, i) => ({
    id: `prod-${i + 1}`,
    name: `Producto Estelar #${i + 1}`,
    price: `$${(i + 1) * 1000} CLP`,
    description: `Descripción detallada del producto #${i + 1}.`,
    features: [`Beneficio clave del producto #${i + 1}`, 'Entrega rápida garantizada'],
    ctaUrl: 'estudionova.cl'
  }));

  const multiBrand = {
    id: 'multi-20-brand',
    name: 'Estudio Nova',
    website: 'estudionova.cl',
    topicMode: 'auto',
    dailyStoriesProductCount: 20,
    products: twentyProducts
  };

  const batch20 = selectBatchTopics(multiBrand, 0);
  assert.equal(batch20.storyTopics.length, 20, 'Must generate 20 distinct product Stories when configured to 20');
  const uniqueStoryProds = new Set(batch20.storyTopics.map((s) => s.productName));
  assert.equal(uniqueStoryProds.size, 20, 'Each of the 20 Stories must feature a distinct product');
  assert.equal(batch20.feedTopic.productName, batch20.featuredProduct.name, 'Square Post must remain strictly focused on 1 primary product');

  // 4) Full HTTP API flow: account-wide copy templates across 2 pages + tone suggested fill + multi-story draft
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const regA = registerUser({ name: 'Multi Owner', email: `v35_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const regB = registerUser({ name: 'Other User', email: `v35_other_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const hdrA = { Authorization: `Bearer ${regA.token}`, 'Content-Type': 'application/json' };
  const hdrB = { Authorization: `Bearer ${regB.token}`, 'Content-Type': 'application/json' };
  try {
    // Tones endpoint
    const tonesRes = await fetch(`${base}/api/copy-tones`).then((r) => r.json());
    assert.equal(tonesRes.ok, true);
    assert.equal(tonesRes.tones.length, COPY_TONE_OPTIONS.length);

    // Create Page 1 & Page 2 under same account
    const p1 = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrA,
      body: JSON.stringify({
        name: 'Tienda Alfa',
        website: 'tiendaalfa.cl',
        dailyStoriesProductCount: 6,
        products: twentyProducts.slice(0, 8)
      })
    }).then((r) => r.json());
    assert.equal(p1.ok, true);
    assert.equal(p1.brand.dailyStoriesProductCount, 6);

    // Suggest copy by tone ("atrevido") with 6 daily product stories
    const sugAtrevido = await fetch(`${base}/api/jobs/suggest-copy`, {
      method: 'POST',
      headers: hdrA,
      body: JSON.stringify({ brandId: p1.brand.id, tone: 'atrevido', dailyStoriesProductCount: 6 })
    }).then((r) => r.json());
    assert.equal(sugAtrevido.ok, true);
    assert.equal(sugAtrevido.tone, 'atrevido');
    assert.equal(sugAtrevido.draft.stories.length, 6);
    assert.match(sugAtrevido.draft.caption, /Basta de vueltas/i);

    const sugCorp = await fetch(`${base}/api/jobs/suggest-copy`, {
      method: 'POST',
      headers: hdrA,
      body: JSON.stringify({ brandId: p1.brand.id, tone: 'corporativo', dailyStoriesProductCount: 6 })
    }).then((r) => r.json());
    assert.equal(sugCorp.ok, true);
    assert.notEqual(sugCorp.draft.caption, sugAtrevido.draft.caption);

    // Save copy template from Page 1
    const savedTpl = await fetch(`${base}/api/copy-templates`, {
      method: 'POST',
      headers: hdrA,
      body: JSON.stringify({
        name: 'Plantilla Atrevida 6 Productos',
        tone: 'atrevido',
        sourceBrandName: 'Tienda Alfa',
        copy: sugAtrevido.draft
      })
    }).then((r) => r.json());
    assert.equal(savedTpl.ok, true);
    assert.equal(savedTpl.template.storiesCount, 6);

    // Account A sees it regardless of active page; Account B MUST NOT see Account A's template
    const listA = await fetch(`${base}/api/copy-templates`, { headers: hdrA }).then((r) => r.json());
    const listB = await fetch(`${base}/api/copy-templates`, { headers: hdrB }).then((r) => r.json());
    assert.ok(listA.templates.some((t) => t.id === savedTpl.template.id));
    assert.equal(listB.templates.some((t) => t.id === savedTpl.template.id), false);

    // Rename & Delete copy template
    const ren = await fetch(`${base}/api/copy-templates/${savedTpl.template.id}`, {
      method: 'PATCH',
      headers: hdrA,
      body: JSON.stringify({ name: 'Plantilla Atrevida Renombrada' })
    }).then((r) => r.json());
    assert.equal(ren.ok, true);
    assert.equal(ren.template.name, 'Plantilla Atrevida Renombrada');

    const del = await fetch(`${base}/api/copy-templates/${savedTpl.template.id}`, {
      method: 'DELETE',
      headers: hdrA
    }).then((r) => r.json());
    assert.equal(del.ok, true);
    assert.equal(del.templates.some((t) => t.id === savedTpl.template.id), false);
  } finally {
    deleteUserAccount(regA.user.id);
    deleteUserAccount(regB.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.6.0: per-product flyer template & photo upload (sizes/positions) + professional random color palettes (per_piece & daily, preserving logos/photos)', async () => {
  const { resolveColorPaletteForSlot, buildReelPaletteFromVariation } = require('../src/creative/colorPaletteEngine');
  const { buildHtmlFlyer } = require('../src/creative/htmlTemplates');

  // 1) Color palette modes: original vs random (per_piece vs daily)
  const brandOrig = { id: 'ropa-test', flyerStyleConfig: { colorVariation: { mode: 'original', frequency: 'per_piece', applyToReel: true } } };
  const origPal = resolveColorPaletteForSlot({ brand: brandOrig, dayOffset: 0, slotIndex: 0, slotKind: 'story' });
  assert.equal(origPal.mode, 'original');
  assert.equal(origPal.fillMode, 'gradient');
  assert.equal(origPal.enforceMinTwoColors, true);

  const brandPerPiece = { id: 'ropa-test', flyerStyleConfig: { colorVariation: { mode: 'random', frequency: 'per_piece', applyToReel: true } } };
  const pS1 = resolveColorPaletteForSlot({ brand: brandPerPiece, dayOffset: 0, slotIndex: 0, slotKind: 'story' });
  const pS2 = resolveColorPaletteForSlot({ brand: brandPerPiece, dayOffset: 0, slotIndex: 1, slotKind: 'story' });
  const pS3 = resolveColorPaletteForSlot({ brand: brandPerPiece, dayOffset: 0, slotIndex: 2, slotKind: 'story' });
  const pFeed = resolveColorPaletteForSlot({ brand: brandPerPiece, dayOffset: 0, slotIndex: 0, slotKind: 'feed' });
  const pReel = resolveColorPaletteForSlot({ brand: brandPerPiece, dayOffset: 0, slotIndex: 0, slotKind: 'reel' });
  const uniqueIds = new Set([pS1.id, pS2.id, pS3.id, pFeed.id, pReel.id]);
  assert.equal(uniqueIds.size, 5, 'per_piece mode must assign 5 distinct curated palettes to Story 1, 2, 3, Post and Reel on the same day');
  const reelPal = buildReelPaletteFromVariation(pReel, 'spokesperson_pro');
  assert.equal(reelPal.accent, pReel.accent);

  const brandDaily = { id: 'ropa-test', flyerStyleConfig: { colorVariation: { mode: 'random', frequency: 'daily', applyToReel: true } } };
  const d0S1 = resolveColorPaletteForSlot({ brand: brandDaily, dayOffset: 0, slotIndex: 0, slotKind: 'story' });
  const d0S2 = resolveColorPaletteForSlot({ brand: brandDaily, dayOffset: 0, slotIndex: 1, slotKind: 'story' });
  const d0Feed = resolveColorPaletteForSlot({ brand: brandDaily, dayOffset: 0, slotIndex: 0, slotKind: 'feed' });
  const d0Reel = resolveColorPaletteForSlot({ brand: brandDaily, dayOffset: 0, slotIndex: 0, slotKind: 'reel' });
  const d1S1 = resolveColorPaletteForSlot({ brand: brandDaily, dayOffset: 1, slotIndex: 0, slotKind: 'story' });
  assert.equal(d0S1.id, d0S2.id, 'daily mode keeps the same palette across all stories of the same day');
  assert.equal(d0S1.id, d0Feed.id, 'daily mode keeps the same palette on Post');
  assert.equal(d0S1.id, d0Reel.id, 'daily mode keeps the same palette on Reel');
  assert.notEqual(d0S1.id, d1S1.id, 'daily mode switches to a new curated palette on the next day');

  // 2) HTML injection of product photo (size + position + frame) + protected logo/photo + palette remapper script
  const sampleImg = 'data:image/png;base64,PRODUCT_JACKET_SAMPLE';
  const htmlWithPhotoAndPal = buildHtmlFlyer({
    brand: brandPerPiece,
    topic: { headline: 'Chaqueta Denim', accent: '$39.990', productName: 'Chaqueta Denim', productPrice: '$39.990' },
    template: TEMPLATES[0],
    format: 'story',
    logoDataUri: 'data:image/png;base64,LOGO_SAMPLE',
    productImageDataUri: sampleImg,
    productImageConfig: { size: 'large', position: 'center_float', frame: 'polaroid' },
    colorPaletteVariation: pS1
  });
  assert.ok(htmlWithPhotoAndPal.includes('trimix-product-photo-wrap'));
  assert.ok(htmlWithPhotoAndPal.includes(sampleImg));
  assert.ok(htmlWithPhotoAndPal.includes('data-preserve-color="1"'));
  assert.ok(htmlWithPhotoAndPal.includes('applyPaletteRemap'));
  assert.ok(htmlWithPhotoAndPal.includes(pS1.id));

  // 3) Full HTTP API flow: upload product photo, patch per-product template & imageConfig, verify batch honors per-product template & palette
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const reg = registerUser({ name: 'Boutique Owner', email: `v36_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const hdrJson = { Authorization: `Bearer ${reg.token}`, 'Content-Type': 'application/json' };
  const hdrAuth = { Authorization: `Bearer ${reg.token}` };
  try {
    const opts = await fetch(`${base}/api/flyer-customization-options`).then((r) => r.json());
    assert.equal(opts.ok, true);
    assert.equal(opts.productImageSizes.length, 4);
    assert.equal(opts.productImagePositions.length, 0);
    assert.equal(opts.productImageFrameModes.length, 3);
    assert.equal(opts.colorVariationModes.length, 2);

    const br = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Boutique Moda Sur',
        website: 'modasur.cl',
        dailyStoriesProductCount: 2,
        flyerStyleConfig: {
          colorVariation: { mode: 'random', frequency: 'per_piece', applyToReel: true },
          productImageConfig: { size: 'large', position: 'auto', frame: 'card_glass' }
        },
        products: [
          { id: 'prenda-1', name: 'Chaqueta Cuero Negra', price: '$49.990', description: 'Tallas S a XL' },
          { id: 'prenda-2', name: 'Vestido Lino Verano', price: '$34.990', description: 'Lino 100% natural' }
        ]
      })
    }).then((r) => r.json());
    assert.equal(br.ok, true);
    assert.equal(br.brand.flyerStyleConfig.colorVariation.mode, 'random');

    // Upload image to prenda-1
    const samplePng = path.join(__dirname, '..', 'docs', 'assets', 'trimix-symbol.png');
    const fd = new FormData();
    fd.append('image', new Blob([fs.readFileSync(samplePng)], { type: 'image/png' }), 'chaqueta.png');
    fd.append('size', 'hero');
    fd.append('position', 'top_center');
    const upImg = await fetch(`${base}/api/brands/${br.brand.id}/products/prenda-1/image`, {
      method: 'POST',
      headers: hdrAuth,
      body: fd
    }).then((r) => r.json());
    assert.equal(upImg.ok, true);
    assert.match(upImg.imageUrl, /^\/api\/product-images\//);

    // Assign different flyer template to prenda-2
    const patch2 = await fetch(`${base}/api/brands/${br.brand.id}/products/prenda-2`, {
      method: 'PATCH',
      headers: hdrJson,
      body: JSON.stringify({
        preferredTemplateId: 'gold-stage-3d',
        imageConfig: { size: 'compact', position: 'right_showcase', frame: 'circle_badge' }
      })
    }).then((r) => r.json());
    assert.equal(patch2.ok, true);
    assert.equal(patch2.product.preferredTemplateId, 'gold-stage-3d');

    // Run mock batch generation verifying per-product template + distinct color palettes + product photo
    const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'trimix-v36-'));
    const calls = [];
    try {
      const freshBrand = patch2.brand;
      const manifest = await generateTrimixBatch({
        brand: freshBrand,
        outDir: tmpOut,
        batchId: 'batch-v36',
        includeVideo: false,
        imageGenerator: async (args) => {
          calls.push(args);
          fs.writeFileSync(args.outPath, 'jpg');
          return { outPath: args.outPath, model: `mock:${args.template.id}` };
        }
      });
      assert.equal(manifest.stories.length, 2);
      const storyForP2 = manifest.stories.find((s) => s.productName === 'Vestido Lino Verano');
      const storyForP1 = manifest.stories.find((s) => s.productName === 'Chaqueta Cuero Negra');
      assert.equal(storyForP2.templateId, 'gold-stage-3d', 'Product 2 must use its own preferred flyer template');
      assert.equal(storyForP1.hasProductImage, true, 'Product 1 story must include its uploaded product photo');
      assert.notEqual(manifest.stories[0].colorPaletteName, manifest.stories[1].colorPaletteName, 'per_piece random palettes must differ across stories');
      assert.notEqual(manifest.stories[0].colorPaletteName, manifest.feedFlyer.colorPaletteName, 'Feed must get its own distinct palette in per_piece mode');
    } finally {
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }

    // Delete image cleanly
    const delImg = await fetch(`${base}/api/brands/${br.brand.id}/products/prenda-1/image`, {
      method: 'DELETE',
      headers: hdrAuth
    }).then((r) => r.json());
    assert.equal(delImg.ok, true);
    assert.equal(delImg.brand.products[0].imageUrl, '');
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.7.0: 48+ palettes (gradient & solid) for Flyers+Reels, 05:00-18:00 schedule, per-template text slots, live preview overrides & per-page isolation', async () => {
  const { CURATED_RANDOM_PALETTES, COLOR_FILL_MODES, resolveColorPaletteForSlot, buildReelPaletteFromVariation } = require('../src/creative/colorPaletteEngine');
  const { inspectTemplateTextSlots } = require('../src/creative/templateTextSlots');
  const { sanitizeScheduleTime, ALLOWED_SCHEDULE_HOURS } = require('../src/jobs/scheduler');

  assert.ok(CURATED_RANDOM_PALETTES.length >= 48, `Expected >=48 palettes, got ${CURATED_RANDOM_PALETTES.length}`);
  assert.equal(COLOR_FILL_MODES.length, 3);
  assert.ok(COLOR_FILL_MODES.some((m) => m.id === 'gradient'));
  assert.ok(COLOR_FILL_MODES.some((m) => m.id === 'gradient_transparent'));
  assert.ok(COLOR_FILL_MODES.some((m) => m.id === 'solid'));
  assert.equal(ALLOWED_SCHEDULE_HOURS[0], '05:00');
  assert.equal(ALLOWED_SCHEDULE_HOURS[ALLOWED_SCHEDULE_HOURS.length - 1], '18:00');
  assert.equal(sanitizeScheduleTime('03:30'), '05:00');
  assert.equal(sanitizeScheduleTime('22:15'), '18:00');
  assert.equal(sanitizeScheduleTime('05:00'), '05:00');
  assert.equal(sanitizeScheduleTime('18:00'), '18:00');

  // Inspect template-specific text slots
  const slotsBuzz = inspectTemplateTextSlots({ id: 'buzz-social-proof' }).map((s) => s.id);
  assert.ok(slotsBuzz.includes('brand') && slotsBuzz.includes('bubble') && slotsBuzz.includes('footer'));
  const slotsCoil = inspectTemplateTextSlots({ id: 'abstract-3d-coil' }).map((s) => s.id);
  assert.ok(slotsCoil.includes('tag') && slotsCoil.includes('brand') && slotsCoil.includes('cta'));

  // Independent Reel solid vs gradient palette resolution
  const reelBrandSolid = {
    id: 'reel-test-brand',
    name: 'Reel Test',
    flyerStyleConfig: { colorVariation: { mode: 'original', fillMode: 'gradient' } },
    reelConfig: { style: 'kinetic_neon', colorVariation: { mode: 'random', frequency: 'per_piece', fillMode: 'solid' } }
  };
  const reelVar = resolveColorPaletteForSlot({ brand: reelBrandSolid, slotKind: 'reel' });
  assert.equal(reelVar.mode, 'random');
  assert.equal(reelVar.fillMode, 'solid');
  const reelPal = buildReelPaletteFromVariation(reelVar, 'kinetic_neon');
  assert.equal(reelPal.bgA, reelPal.bgB, 'Solid fill mode in Reel must produce uniform solid background bgA===bgB');
  assert.equal(reelPal.fillMode, 'solid');

  // End-to-end HTTP checks: per-page isolation, schedule clamping, template text-slots & live preview
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const reg = registerUser({ name: 'Cliente Pro v37', email: `v37_${Date.now()}@trimixtest.cl`, password: 'Password123!' });
  activatePlanForUser(reg.user.id, 'agency', { amountClp: 59990, paymentRef: `MP-V37-${Date.now()}` });
  const hdrAuth = { Authorization: `Bearer ${reg.token}` };
  const hdrJson = { ...hdrAuth, 'Content-Type': 'application/json' };

  try {
    const opts = await fetch(`${base}/api/flyer-customization-options`).then((r) => r.json());
    assert.equal(opts.ok, true);
    assert.ok(opts.colorPalettesCount >= 48);
    assert.equal(opts.colorFillModes.length, 3);
    assert.equal(opts.scheduleHours[0], '05:00');
    assert.equal(opts.scheduleHours[opts.scheduleHours.length - 1], '18:00');
    assert.ok(opts.allTextSlots.length >= 10);

    const slotRes = await fetch(`${base}/api/templates/buzz-social-proof/text-slots`).then((r) => r.json());
    assert.equal(slotRes.ok, true);
    assert.ok(slotRes.slots.some((s) => s.id === 'bubble'));
    assert.ok(slotRes.slots.some((s) => s.id === 'brand'));

    // Create 2 distinct pages with completely independent configs
    const pA = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Página Alpha',
        storyTemplateId: 'glass-pink',
        flyerStyleConfig: {
          textSizes: { brand: 1.4, title: 1.6, footer: 1.25 },
          colorVariation: { mode: 'random', frequency: 'per_piece', fillMode: 'solid' }
        },
        reelConfig: {
          style: 'cyber_futuristic',
          colorVariation: { mode: 'random', frequency: 'daily', fillMode: 'solid' }
        }
      })
    }).then((r) => r.json());

    const pB = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Página Beta',
        storyTemplateId: 'gold-stage-3d',
        flyerStyleConfig: {
          textSizes: { brand: 0.85, title: 0.9, footer: 0.8 },
          colorVariation: { mode: 'original', frequency: 'daily', fillMode: 'gradient' }
        },
        reelConfig: {
          style: 'organic_lifestyle',
          colorVariation: { mode: 'original', frequency: 'per_piece', fillMode: 'gradient' }
        }
      })
    }).then((r) => r.json());

    assert.equal(pA.brand.flyerStyleConfig.textSizes.brand, 1.4);
    assert.equal(pA.brand.flyerStyleConfig.colorVariation.fillMode, 'solid');
    assert.equal(pA.brand.reelConfig.colorVariation.fillMode, 'solid');
    assert.equal(pB.brand.flyerStyleConfig.textSizes.brand, 0.85);
    assert.equal(pB.brand.flyerStyleConfig.colorVariation.fillMode, 'gradient');
    assert.equal(pB.brand.reelConfig.colorVariation.fillMode, 'gradient');

    // Schedule clamping via endpoint (23:00 -> 18:00, 02:00 -> 05:00)
    const schHigh = await fetch(`${base}/api/brands/${pA.brand.id}/schedule`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ enabled: true, time: '23:00', targets: ['instagram'] })
    }).then((r) => r.json());
    assert.equal(schHigh.schedule.time, '18:00');

    const schLow = await fetch(`${base}/api/brands/${pB.brand.id}/schedule`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ enabled: true, time: '02:00', targets: ['facebook'] })
    }).then((r) => r.json());
    assert.equal(schLow.schedule.time, '05:00');

    // Live HTML preview honors query overrides (fillMode=solid + textSizes)
    const liveHtml = await fetch(
      `${base}/api/templates/glass-pink/preview?format=story&brandId=${encodeURIComponent(pA.brand.id)}&colorMode=random&colorFill=solid&textSizes=${encodeURIComponent(JSON.stringify({ brand: 1.5, footer: 1.3 }))}`,
      { headers: hdrAuth }
    ).then((r) => r.text());
    assert.ok(liveHtml.includes('"fillMode":"solid"'), 'Live preview must include solid fillMode script');
    assert.ok(liveHtml.includes('"brand":1.5') && liveHtml.includes('"footer":1.3'), 'Live preview must include all custom textSizes');
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.8.0: product images render in previews (incl. custom topic & reorder preservation), account-level section + full_page presets across pages, and 10-day card-first Mercado Pago trial', async () => {
  const { createPlanCheckoutSession } = require('../src/billing/mercadoPago');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const reg = registerUser({ name: 'Cliente v38', email: `v38_${Date.now()}@trimixtest.cl`, password: 'Password123!' });
  activatePlanForUser(reg.user.id, 'agency', { amountClp: 69990, paymentRef: `MP-V38-${Date.now()}` });
  const hdrAuth = { Authorization: `Bearer ${reg.token}` };
  const hdrJson = { ...hdrAuth, 'Content-Type': 'application/json' };

  try {
    // 1) 10-day card-first free trial in /api/plans and Mercado Pago Preapproval payload
    const plansRes = await fetch(`${base}/api/plans`).then((r) => r.json());
    assert.equal(plansRes.ok, true);
    assert.equal(plansRes.trialDays, 10);
    assert.equal(plansRes.requiresCardForTrial, true);
    const proPlan = plansRes.plans.find((p) => p.id === 'pro');
    assert.equal(proPlan.trialDays, 10);
    assert.equal(proPlan.requiresCardForTrial, true);

    let capturedMpBody = null;
    const mpCheckout = await createPlanCheckoutSession({
      user: reg.user,
      plan: proPlan,
      billingType: 'subscription',
      returnBase: 'https://trimix-production.up.railway.app',
      webhookUrl: 'https://trimix-production.up.railway.app/api/mp-webhook',
      accessToken: 'TEST-TOKEN',
      fetchFn: async (_url, opts) => {
        capturedMpBody = JSON.parse(opts.body);
        return { ok: true, status: 201, json: async () => ({ id: 'pre_10d_test', init_point: 'https://mp.test/init' }) };
      }
    });
    assert.equal(mpCheckout.trialDays, 10);
    assert.deepEqual(capturedMpBody.auto_recurring.free_trial, { frequency: 10, frequency_type: 'days' });

    // 2) Create Page A with 2 products, upload photo ONLY to product #2, verify reorder preserves photo AND custom topic + live preview include photo!
    const pA = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Tienda Norte',
        storyTemplateId: 'gold-stage-3d',
        topicMode: 'custom',
        customTopic: 'Zapatilla Runner Pro — $49.990',
        flyerStyleConfig: {
          textSizes: { brand: 1.35, title: 1.45 },
          colorVariation: { mode: 'random', frequency: 'per_piece', fillMode: 'solid' }
        },
        reelConfig: {
          style: 'cyber_futuristic',
          durationSec: 15,
          colorVariation: { mode: 'random', frequency: 'daily', fillMode: 'solid' }
        },
        schedule: { enabled: false, time: '07:00', targets: ['instagram', 'facebook'] },
        products: [
          { id: 'p-1', name: 'Polera Básica', price: '$12.990' },
          { id: 'p-2', name: 'Zapatilla Runner Pro', price: '$49.990' }
        ]
      })
    }).then((r) => r.json());
    assert.equal(pA.ok, true);

    const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const fd = new FormData();
    fd.append('image', new Blob([tinyPng], { type: 'image/png' }), 'zapatilla foto.png');
    const up = await fetch(`${base}/api/brands/${pA.brand.id}/products/p-2/image`, {
      method: 'POST',
      headers: hdrAuth,
      body: fd
    }).then((r) => r.json());
    assert.equal(up.ok, true);
    assert.ok(up.imageUrl.startsWith('/api/product-images/'));

    // Reorder sending products WITHOUT imageUrl must still preserve uploaded imageUrl!
    const reord = await fetch(`${base}/api/brands/${pA.brand.id}/products/order`, {
      method: 'PUT',
      headers: hdrJson,
      body: JSON.stringify({
        products: [
          { id: 'p-1', name: 'Polera Básica', price: '$12.990' },
          { id: 'p-2', name: 'Zapatilla Runner Pro', price: '$49.990' }
        ]
      })
    }).then((r) => r.json());
    assert.equal(reord.ok, true);
    assert.equal(reord.brand.products[1].imageUrl, up.imageUrl, 'Reorder must preserve product imageUrl');

    // Live preview HTML MUST contain the uploaded product photo even when photo is on product #2 & customTopic is active!
    const previewHtml = await fetch(
      `${base}/api/templates/gold-stage-3d/preview?format=story&brandId=${encodeURIComponent(pA.brand.id)}`,
      { headers: hdrAuth }
    ).then((r) => r.text());
    assert.ok(previewHtml.includes('class="trimix-product-photo"'), 'Live preview must render uploaded product photo');
    assert.ok(previewHtml.includes('data:image/png;base64,'), 'Product photo must be embedded as base64 data URI');

    // Mock batch generation in customTopic mode MUST embed product photo in stories & feed!
    const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'trimix-v38-'));
    try {
      const manifest = await generateTrimixBatch({
        brand: reord.brand,
        outDir: tmpOut,
        batchId: 'batch-v38',
        includeVideo: false,
        imageGenerator: async (args) => {
          fs.writeFileSync(args.outPath, 'jpg');
          return { outPath: args.outPath, model: 'mock' };
        }
      });
      assert.equal(manifest.stories[0].hasProductImage, true, 'Story 1 must include uploaded product image');
      assert.equal(manifest.feedFlyer.hasProductImage, true, 'Feed flyer must include uploaded product image');
    } finally {
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }

    // 3) Save section preset (flyer_design) AND full_page preset from Page A, then see & apply them on Page B!
    const savedSection = await fetch(`${base}/api/preset-templates`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ section: 'flyer_design', name: 'Mi Diseño Oro Sólido', brandId: pA.brand.id })
    }).then((r) => r.json());
    assert.equal(savedSection.ok, true);

    const savedFull = await fetch(`${base}/api/preset-templates`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ section: 'full_page', name: 'Setup Maestro Completo', brandId: pA.brand.id })
    }).then((r) => r.json());
    assert.equal(savedFull.ok, true);

    const pB = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ name: 'Tienda Sur', storyTemplateId: 'glass-pink' })
    }).then((r) => r.json());
    assert.equal(pB.ok, true);

    // Account-level listing must show both presets regardless of active page
    const allPresets = await fetch(`${base}/api/preset-templates`, { headers: hdrAuth }).then((r) => r.json());
    assert.equal(allPresets.ok, true);
    assert.ok(allPresets.presets.some((p) => p.id === savedSection.preset.id));
    assert.ok(allPresets.presets.some((p) => p.id === savedFull.preset.id));

    // Apply full_page preset onto Page B and confirm ALL sections copied cleanly without overwriting Page B's name!
    const applied = await fetch(`${base}/api/preset-templates/${savedFull.preset.id}/apply`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ brandId: pB.brand.id })
    }).then((r) => r.json());
    assert.equal(applied.ok, true);
    assert.equal(applied.brand.name, 'Tienda Sur', 'Applying preset must keep target page name');
    assert.equal(applied.brand.storyTemplateId, 'gold-stage-3d');
    assert.equal(applied.brand.flyerStyleConfig.colorVariation.fillMode, 'solid');
    assert.equal(applied.brand.flyerStyleConfig.textSizes.brand, 1.35);
    assert.equal(applied.brand.reelConfig.style, 'cyber_futuristic');
    assert.equal(applied.brand.reelConfig.colorVariation.fillMode, 'solid');
    assert.equal(applied.brand.schedule.time, '07:00');
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.9.0: manual product photo positioning + auto reflow + framed/feathered/none modes, account media library with named folders, 2+ color gradients & dual unlimited admins', async () => {
  const { getPlan } = require('../src/plans/planCatalog');
  const { ensureAtLeastTwoGradientColors, resolveColorPaletteForSlot } = require('../src/creative/colorPaletteEngine');
  const { buildHtmlFlyer } = require('../src/creative/htmlTemplates');

  // 1) Both admin emails MUST be unlimited and free
  const admin1 = getPlan('trial', { email: 'msepulvedavargass@gmail.com' });
  const admin2 = getPlan('trial', { email: 'josselinesepulveda947@gmail.com' });
  const regular = getPlan('trial', { email: 'cliente@negocio.cl' });
  assert.equal(admin1.isUnlimited, true);
  assert.equal(admin1.priceClp, 0);
  assert.equal(admin2.isUnlimited, true);
  assert.equal(admin2.priceClp, 0);
  assert.equal(Boolean(regular.isUnlimited), false);

  // 2) Gradient MUST always guarantee >= 2 distinct colors
  const gFromOne = ensureAtLeastTwoGradientColors(['#ec4899']);
  assert.equal(gFromOne.length, 2);
  assert.notEqual(gFromOne[0], gFromOne[1]);
  const gFromDup = ensureAtLeastTwoGradientColors(['#1e1b4b', '#1e1b4b']);
  assert.equal(gFromDup.length, 2);
  assert.notEqual(gFromDup[0], gFromDup[1]);
  const customGradVar = resolveColorPaletteForSlot({
    brand: { id: 'grad-test', flyerStyleConfig: { colorVariation: { mode: 'original', fillMode: 'gradient', gradientColors: ['#1e1b4b'] } } },
    slotKind: 'story'
  });
  assert.equal(customGradVar.gradientColors.length, 2);
  assert.notEqual(customGradVar.gradientColors[0], customGradVar.gradientColors[1]);

  // 2b) Color-to-transparent random gradient mode (Flyers + Reels)
  const { buildReelPaletteFromVariation } = require('../src/creative/colorPaletteEngine');
  const fadeVar = resolveColorPaletteForSlot({
    brand: { id: 'fade-test', flyerStyleConfig: { colorVariation: { mode: 'random', frequency: 'per_piece', fillMode: 'gradient_transparent' } } },
    slotKind: 'story'
  });
  assert.equal(fadeVar.mode, 'random');
  assert.equal(fadeVar.fillMode, 'gradient_transparent');
  const htmlFade = buildHtmlFlyer({
    brand: { id: 'fade-test', name: 'Fade Studio' },
    topic: { headline: 'Aurora Fade', accent: '$15.990' },
    template: TEMPLATES[0],
    format: 'story',
    colorPaletteVariation: fadeVar
  });
  assert.ok(htmlFade.includes('"fillMode":"gradient_transparent"'));
  const reelFade = buildReelPaletteFromVariation(fadeVar, 'kinetic_neon');
  assert.equal(reelFade.fillMode, 'gradient_transparent');
  assert.equal(reelFade.fadeToTransparent, true);

  // 3) Flyer HTML supports manual posX/posY/sizePct, framed(borderWidth)/feathered/none + adaptLayoutToProductPhoto reflow
  const sampleImg = 'data:image/png;base64,PRODUCT_V39';
  const htmlFramed = buildHtmlFlyer({
    brand: { id: 'b39', name: 'Tienda v39' },
    topic: { headline: 'Oferta Especial', accent: '$19.990' },
    template: TEMPLATES[0],
    format: 'story',
    productImageDataUri: sampleImg,
    productImageConfig: { posX: 72, posY: 34, sizePct: 44, frameMode: 'framed', borderWidth: 14, borderRadius: 24, borderColor: '#ec4899' }
  });
  assert.ok(htmlFramed.includes('left:72%;top:34%'));
  assert.ok(htmlFramed.includes('border:14px solid #ec4899'));
  assert.ok(htmlFramed.includes('adaptLayoutToProductPhoto'));

  const htmlFeathered = buildHtmlFlyer({
    brand: { id: 'b39', name: 'Tienda v39' },
    topic: { headline: 'Oferta Especial', accent: '$19.990' },
    template: TEMPLATES[0],
    format: 'story',
    productImageDataUri: sampleImg,
    productImageConfig: { posX: 50, posY: 25, sizePct: 38, frameMode: 'feathered' }
  });
  assert.ok(htmlFeathered.includes('mask-image:radial-gradient'));

  const htmlNone = buildHtmlFlyer({
    brand: { id: 'b39', name: 'Tienda v39' },
    topic: { headline: 'Oferta Especial', accent: '$19.990' },
    template: TEMPLATES[0],
    format: 'story',
    productImageDataUri: sampleImg,
    productImageConfig: { posX: 25, posY: 60, sizePct: 32, frameMode: 'none', wrapMode: 'front' }
  });
  assert.ok(htmlNone.includes('border:none;padding:0;background:transparent;box-shadow:none'));
  assert.ok(htmlNone.includes('data-wrap-mode="front"'));
  assert.ok(htmlFramed.includes('data-wrap-mode="tight"'));

  // 4) Full HTTP flow: upload product photo -> auto-saved in account Media Library -> create folder -> move image -> remove from product (stays in library!) -> re-assign from library -> delete folder & image
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const reg = registerUser({ name: 'Cliente v39', email: `v39_${Date.now()}@trimixtest.cl`, password: 'Password123!' });
  const hdrAuth = { Authorization: `Bearer ${reg.token}` };
  const hdrJson = { ...hdrAuth, 'Content-Type': 'application/json' };
  try {
    const br = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Catálogo v39',
        products: [
          { id: 'prod-a', name: 'Zapatilla Pro', price: '$39.990' },
          { id: 'prod-b', name: 'Mochila Urbana', price: '$24.990' }
        ]
      })
    }).then((r) => r.json());

    const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const fd = new FormData();
    fd.append('image', new Blob([tinyPng], { type: 'image/png' }), 'zapatilla.png');
    const up = await fetch(`${base}/api/brands/${br.brand.id}/products/prod-a/image`, {
      method: 'POST',
      headers: hdrAuth,
      body: fd
    }).then((r) => r.json());
    assert.equal(up.ok, true);
    assert.ok(up.mediaItem?.id, 'Product upload must auto-save image in account Media Library');

    const fld = await fetch(`${base}/api/media-library/folders`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ name: 'Calzado Verano' })
    }).then((r) => r.json());
    assert.equal(fld.ok, true);
    assert.equal(fld.folder.name, 'Calzado Verano');

    const moved = await fetch(`${base}/api/media-library/images/${up.mediaItem.id}`, {
      method: 'PATCH',
      headers: hdrJson,
      body: JSON.stringify({ folderId: fld.folder.id })
    }).then((r) => r.json());
    assert.equal(moved.ok, true);
    assert.equal(moved.image.folderId, fld.folder.id);

    // Removing image from prod-a must clear prod-a.imageUrl while keeping file alive in Media Library!
    const remProd = await fetch(`${base}/api/brands/${br.brand.id}/products/prod-a/image`, {
      method: 'DELETE',
      headers: hdrAuth
    }).then((r) => r.json());
    assert.equal(remProd.ok, true);
    assert.equal(remProd.product.imageUrl, '');

    // Assign same saved library image to prod-b!
    const assignB = await fetch(`${base}/api/brands/${br.brand.id}/products/prod-b/image`, {
      method: 'PUT',
      headers: hdrJson,
      body: JSON.stringify({ imageUrl: up.imageUrl })
    }).then((r) => r.json());
    assert.equal(assignB.ok, true);
    assert.equal(assignB.product.imageUrl, up.imageUrl);

    // Deleting folder keeps image in unfiled
    const delFld = await fetch(`${base}/api/media-library/folders/${fld.folder.id}`, {
      method: 'DELETE',
      headers: hdrAuth
    }).then((r) => r.json());
    assert.equal(delFld.ok, true);
    assert.equal(delFld.unfiledCount, 1);

    // Deleting image from library cleans it up
    const delImg = await fetch(`${base}/api/media-library/images/${up.mediaItem.id}`, {
      method: 'DELETE',
      headers: hdrAuth
    }).then((r) => r.json());
    assert.equal(delImg.ok, true);
    assert.equal(delImg.totalImages, 0);
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.11.0: Diseño accordions, per-tab Aplicar/Descartar/Reestablecer factory defaults, and fullscreen per-story & post 1:1 overrides', async () => {
  const { buildFactoryDefaultsSnapshot, buildResetPatchForTab, sanitizeFlyerStyleConfig } = require('../src/jobs/scheduler');

  // 1) Sanitization preserves per-story overrides & feedOverride
  const fsc = sanitizeFlyerStyleConfig({
    logoVariant: 'auto',
    storyOverrides: {
      '0': { templateId: 'gold-stage-3d', fontScale: 1.25 },
      '2': { logoVariant: 'dark', productImageConfig: { posX: 70, posY: 30, sizePct: 44 } }
    },
    feedOverride: { templateId: 'bolt-saas-glow', fontScale: 0.9 }
  });
  assert.equal(fsc.storyOverrides['0'].templateId, 'gold-stage-3d');
  assert.equal(fsc.storyOverrides['0'].fontScale, 1.25);
  assert.equal(fsc.storyOverrides['2'].logoVariant, 'dark');
  assert.equal(fsc.storyOverrides['2'].productImageConfig.posX, 70);
  assert.equal(fsc.feedOverride.templateId, 'bolt-saas-glow');

  // 2) Factory defaults snapshot & per-tab reset patch
  const analyzedBrand = {
    id: 'b-reset-test',
    name: 'Tienda Aurora',
    website: 'aurora.cl',
    whatsapp: '+56 9 5544 3322',
    products: [{ id: 'p1', name: 'Polera Lino', price: '$19.990' }],
    storyTemplateId: 'glass-pink',
    feedTemplateId: 'glass-pink'
  };
  const snap = buildFactoryDefaultsSnapshot(analyzedBrand, 'pdf');
  const mutatedBrand = {
    ...analyzedBrand,
    factoryDefaults: snap,
    name: 'Otro Nombre Editado',
    storyTemplateId: 'gold-stage-3d',
    topicMode: 'custom',
    customTopic: 'Manual edit',
    schedule: { enabled: true, time: '16:00', targets: ['facebook'] }
  };
  const bizPatch = buildResetPatchForTab(mutatedBrand, 'business');
  assert.equal(bizPatch.name, 'Tienda Aurora');
  assert.equal(bizPatch.website, 'aurora.cl');

  const stylePatch = buildResetPatchForTab(mutatedBrand, 'style');
  assert.equal(stylePatch.storyTemplateId, 'glass-pink');

  const topicsPatch = buildResetPatchForTab(mutatedBrand, 'topics');
  assert.equal(topicsPatch.topicMode, 'auto');
  assert.equal(topicsPatch.products.length, 1);

  const pubPatch = buildResetPatchForTab(mutatedBrand, 'publish');
  assert.equal(pubPatch.schedule.enabled, false);
  assert.equal(pubPatch.schedule.time, '11:00');

  // 3) Live API test: POST /api/brands/:id/reset-tab + slideIndex & live overrideHeadline in /api/templates/:id/preview
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const reg = registerUser({ name: 'V311 Tester', email: `v311_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const hdrAuth = { Authorization: `Bearer ${reg.token}` };
  const hdrJson = { ...hdrAuth, 'Content-Type': 'application/json' };
  try {
    const br = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Moda Sur',
        website: 'modasur.cl',
        products: [{ id: 'p-1', name: 'Vestido Seda', price: '$34.990' }],
        storyTemplateId: 'gold-stage-3d',
        flyerStyleConfig: {
          storyOverrides: { '1': { templateId: 'bolt-saas-glow', fontScale: 1.15 } },
          feedOverride: { templateId: 'glass-pink' }
        }
      })
    }).then((r) => r.json());
    assert.equal(br.ok, true);
    assert.equal(br.brand.flyerStyleConfig.storyOverrides['1'].templateId, 'bolt-saas-glow');

    const prevHtml = await fetch(
      `${base}/api/templates/glass-pink/preview?format=story&slideIndex=1&brandId=${encodeURIComponent(br.brand.id)}&overrideHeadline=${encodeURIComponent('TITULAR EN VIVO')}`,
      { headers: hdrAuth }
    ).then((r) => r.text());
    assert.equal(prevHtml.includes('TITULAR EN VIVO'), true, 'Preview must reflect live fullscreen text override');

    const resetStyle = await fetch(`${base}/api/brands/${br.brand.id}/reset-tab`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ tab: 'style' })
    }).then((r) => r.json());
    assert.equal(resetStyle.ok, true);
    assert.equal(resetStyle.brand.storyTemplateId, 'glass-pink');

    // 4) HTML structure verification
    const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
    const styleStart = html.indexOf('id="view-paso-estilo"');
    const pubStart = html.indexOf('id="view-paso-publicar"');
    const copyPanelIdx = html.indexOf('id="copyEditorPanel"');
    assert.ok(copyPanelIdx > styleStart && copyPanelIdx < pubStart, 'copyEditorPanel must be inside Paso 4 (Diseño)');
    assert.equal(html.includes('id="accSocialCaption"'), false, 'Redundant accSocialCaption must be removed from Paso 4 (caption lives inside copyEditorPanel)');
    for (const tabKey of ['connect', 'business', 'topics', 'style', 'publish']) {
      assert.ok(html.includes(`data-reset-tab="${tabKey}"`), `Tab ${tabKey} must have small Reestablecer button`);
      assert.ok(html.includes(`data-tab-apply="${tabKey}"`), `Tab ${tabKey} must have Aplicar button`);
      assert.ok(html.includes(`data-tab-discard="${tabKey}"`), `Tab ${tabKey} must have Descartar button`);
    }
    for (const sc of ['stories_all', 'story_0', 'story_1', 'story_2', 'feed']) {
      assert.ok(html.includes(`data-fs-scope="${sc}"`), `Fullscreen editor must support scope ${sc}`);
    }
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.12.0: Tema y calendario (7/14/30-day views), day-preview multimedia endpoint, custom productPostDescription & collapsed unused panels', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const reg = registerUser({ name: 'V312 Tester', email: `v312_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const hdrAuth = { Authorization: `Bearer ${reg.token}` };
  const hdrJson = { ...hdrAuth, 'Content-Type': 'application/json' };
  try {
    const br = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Boutique Sol',
        website: 'boutiquesol.cl',
        productPostDescription: 'Descripción oficial personalizada para Post Cuadrado y Reel de Boutique Sol ✨',
        calendarConfig: { viewMode: 'month' },
        products: [
          { id: 'p-1', name: 'Vestido Lino', price: '$29.990', description: 'Tejido fresco de temporada.' },
          { id: 'p-2', name: 'Chaqueta Denim', price: '$44.990', description: 'Corte moderno unisex.' }
        ]
      })
    }).then((r) => r.json());
    assert.equal(br.ok, true);
    assert.equal(br.brand.calendarConfig.viewMode, 'month');
    assert.equal(br.brand.calendar.length, 30, 'Brand calendar must support full month (30 days)');
    assert.equal(br.brand.productPostDescription.includes('Boutique Sol'), true);

    // Day preview endpoint for dayOffset=5 returns complete multimedia plan (Stories + Feed + Reel + Caption)
    const dayPrev = await fetch(`${base}/api/brands/${br.brand.id}/calendar/day-preview?dayOffset=5`, {
      headers: hdrAuth
    }).then((r) => r.json());
    assert.equal(dayPrev.ok, true);
    assert.equal(dayPrev.dayOffset, 5);
    assert.ok(Array.isArray(dayPrev.draft.stories) && dayPrev.draft.stories.length >= 3);
    assert.ok(dayPrev.draft.feed && dayPrev.draft.feed.headline);
    assert.ok(dayPrev.draft.reel && Array.isArray(dayPrev.draft.reel.scenes));
    assert.equal(dayPrev.draft.caption.includes('Boutique Sol'), true, 'Day preview caption must use custom productPostDescription');
    assert.ok(dayPrev.previewUrls.story1.includes('dayOffset=5'));

    // HTML checks for "Tema y calendario", 7/14/30 view switcher & collapsed product post description
    const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
    assert.ok(html.includes('Tema y calendario'), 'Web Paso 3 must be named Tema y calendario');
    assert.ok(html.includes('data-cal-view="week"'), 'Calendar must offer week view');
    assert.ok(html.includes('data-cal-view="two_weeks"'), 'Calendar must offer 2-week view');
    assert.ok(html.includes('data-cal-view="month"'), 'Calendar must offer full month view');
    assert.ok(html.includes('id="accTopicProductDesc"'), 'Paso 3 must have collapsed productPostDescription panel');
    assert.ok(html.includes('id="calDayExpandedPanel"'), 'Calendar must have expandable day multimedia panel');
  } finally {
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.13.0: Portfolio org-chart, 3D celebration overlay, and strict deduplication of connected pages/accounts', async () => {
  const { dedupeMetaPages, saveBrandOAuth, getBrandCredentialSummary, clearBrandOAuth } = require('../src/vault/cryptoVault');
  const { upsertBrand, listBrands, deduplicateOwnerBrands, deleteBrand } = require('../src/jobs/scheduler');

  // 1) dedupeMetaPages merges duplicate Meta page IDs keeping richest portfolio & IG metadata
  const deduped = dedupeMetaPages([
    { id: '998877', name: 'Tienda Norte', accessToken: 'tok_a', tasks: ['CREATE_CONTENT'] },
    { id: '998877', name: 'Tienda Norte', portfolioId: 'biz_1', portfolioName: 'Grupo Tsunami SpA', igAccountId: 'ig_1', igUsername: '@tiendanorte', tasks: ['MANAGE'] },
    { id: '112233', name: 'Café Sur', portfolioId: 'biz_1', portfolioName: 'Grupo Tsunami SpA', accessToken: 'tok_b', tasks: ['CREATE_CONTENT'] }
  ]);
  assert.equal(deduped.length, 2, 'Duplicate Meta page IDs must be deduplicated');
  const merged = deduped.find((p) => p.id === '998877');
  assert.equal(merged.portfolioName, 'Grupo Tsunami SpA');
  assert.equal(merged.igUsername, '@tiendanorte');
  assert.equal(merged.accessToken, 'tok_a');

  // 2) Owner with duplicate workspaces sharing same metaPageId gets automatically deduplicated preserving richest config
  const reg = registerUser({ name: 'V313 Tester', email: `v313_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const ownerId = reg.user.id;
  activatePlanForUser(ownerId, 'pro', { paymentRef: `REF-V313-${Date.now()}`, billingType: 'subscription', autoRenew: true, amountClp: 34990 });
  try {
    const b1 = upsertBrand({
      id: `v313-rich-${Date.now()}`,
      name: 'Marca Tsunami',
      metaPageId: 'pg_dup_313',
      metaPortfolioName: 'Tsunami SpA',
      logoCustom: true,
      logoUrl: '/api/logos/custom-313.png',
      products: [{ id: 'p1', name: 'Servicio Pro', price: '$19.990' }]
    }, ownerId);
    const b2 = upsertBrand({
      id: `v313-dup-${Date.now()}`,
      name: 'Marca Tsunami',
      metaPageId: 'pg_dup_313'
    }, ownerId);

    saveBrandOAuth(b2.id, 'facebook', {
      userId: 'u_313',
      userName: 'Admin 313',
      userAccessToken: 'utok_313',
      pageId: 'pg_dup_313',
      pageName: 'Marca Tsunami',
      portfolioId: 'biz_tsunami',
      portfolioName: 'Tsunami SpA',
      pageAccessToken: 'ptok_313',
      pages: [
        { id: 'pg_dup_313', name: 'Marca Tsunami', portfolioName: 'Tsunami SpA', accessToken: 'ptok_313', tasks: ['MANAGE'] },
        { id: 'pg_dup_313', name: 'Marca Tsunami', portfolioName: 'Tsunami SpA', igAccountId: 'ig_313', igUsername: '@marcatsunami', tasks: ['CREATE_CONTENT'] }
      ]
    });

    const dedupeRes = deduplicateOwnerBrands(ownerId);
    assert.ok(dedupeRes.removedIds.includes(b2.id), 'Duplicate lower-richness workspace must be removed');
    const mine = listBrands(ownerId);
    assert.equal(mine.filter((b) => b.metaPageId === 'pg_dup_313').length, 1, 'Only 1 workspace per metaPageId may remain');
    assert.equal(mine.some((b) => b.name === 'Tu Marca Aquí'), false, 'Blank placeholder brand must be cleaned once a real Meta page is connected');
    const kept = mine.find((b) => b.id === b1.id);
    assert.ok(kept, 'Richer workspace must be preserved');
    assert.equal(kept.logoCustom, true);
    const keptCreds = getBrandCredentialSummary(kept.id, { includeOwnerHandles: true });
    assert.equal(keptCreds.facebook.oauthConnected, true, 'OAuth credentials from duplicate must be transferred to preserved workspace');
    assert.equal(keptCreds.facebook.oauthPages.length, 1, 'Vault oauthPages must be deduplicated');
    assert.equal(keptCreds.facebook.oauthPages[0].portfolioName, 'Tsunami SpA');
    clearBrandOAuth(kept.id, 'all');
  } finally {
    deleteUserAccount(ownerId);
  }

  // 3) Website & Flutter UI checks for org-chart by Business Portfolio and 3D celebration overlay
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'docs', 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'docs', 'app.js'), 'utf8');
  const connectDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'screens', 'step_connect_view.dart'), 'utf8');
  const uiDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'widgets', 'trimix_ui.dart'), 'utf8');

  assert.ok(html.includes('id="connectCelebrationOverlay"'), 'Web must include 3D page connected celebration overlay');
  assert.ok(html.includes('¡Página conectada exitosamente!'), 'Web celebration must state page connected successfully');
  assert.ok(css.includes('.org-portfolio-trunk') && css.includes('.trimix-celebration-overlay'), 'CSS must style corporate org-chart and 3D celebration');
  assert.ok(js.includes('groupByBusinessPortfolio') && js.includes('showPageConnectedCelebration'), 'Web JS must group by portfolio and trigger 3D celebration');
  assert.ok(connectDart.includes('_buildPortfolioOrgTree') && connectDart.includes('showTrimixPageConnectedCelebration'), 'Flutter StepConnectView must render portfolio org-chart and trigger 3D celebration');
  assert.ok(uiDart.includes('TrimixPageConnectedCelebrationOverlay') && uiDart.includes('¡Página conectada exitosamente!'), 'Flutter UI must include 3D celebration overlay');
});

test('v3.14.0: Collapsible connected pages & deep deduplication (eliminates 3x Zarate duplicates and re-pins drifted vaults)', async () => {
  const { dedupeMetaPages, saveBrandOAuth, clearBrandOAuth } = require('../src/vault/cryptoVault');
  const { upsertBrand, listBrands } = require('../src/jobs/scheduler');

  // 1) dedupeMetaPages collapses 3 duplicate "Zarate" pages from Meta into 1 strongest entry (keeping IG + portfolio)
  const metaClean = dedupeMetaPages([
    { id: 'zar_1', name: 'Zarate', accessToken: 'tok1', tasks: ['CREATE_CONTENT'] },
    { id: 'zar_2', name: 'Zárate', portfolioId: 'biz_t', portfolioName: 'Tsunami SpA', accessToken: 'tok2', igAccountId: 'ig_zar', igUsername: '@zarateapp', tasks: ['MANAGE'] },
    { id: 'zar_3', name: 'Zarate', portfolioId: 'biz_t', portfolioName: 'Tsunami SpA', accessToken: '', tasks: [] },
    { id: 'prep_1', name: 'Preparadores NYC Chile', portfolioId: 'biz_t', portfolioName: 'Tsunami SpA', accessToken: 'tokp', igAccountId: 'ig_prep', igUsername: '@preparadoresnyc', tasks: ['MANAGE'] }
  ]);
  assert.equal(metaClean.length, 2, '3 duplicate Zarate Meta pages must collapse to 1 while keeping Preparadores NYC');
  const zar = metaClean.find((p) => p.id === 'zar_2');
  assert.ok(zar, 'Strongest Zarate page (with IG + portfolio) must be preserved');

  // 2) Owner with 3 "Zarate" workspaces (different metaPageIds + drifted vault) consolidates to 1 Zarate + keeps distinct Preparadores NYC
  const reg = registerUser({ name: 'V314 Admin Sim', email: `v314_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const ownerId = reg.user.id;
  activatePlanForUser(ownerId, 'agency', { paymentRef: `REF-V314-${Date.now()}`, billingType: 'subscription', autoRenew: true, amountClp: 69990 });
  try {
    const z1 = upsertBrand({ id: `z1-${Date.now()}`, name: 'Zarate', metaPageId: 'zar_p1', logoCustom: true, logoUrl: '/api/logos/zar.png' }, ownerId);
    const z2 = upsertBrand({ id: `z2-${Date.now()}`, name: 'Zarate', metaPageId: 'zar_p2' }, ownerId);
    const z3 = upsertBrand({ id: `z3-${Date.now()}`, name: 'Zárate', metaPageId: 'zar_p3' }, ownerId);
    const prep = upsertBrand({ id: `prep-${Date.now()}`, name: 'Preparadores NYC', metaPageId: 'prep_p1' }, ownerId);

    // Simulate z1 having full FB+IG, z2 & z3 only FB, and prep's vault having drifted to Zarate while metaPageId is prep_p1
    saveBrandOAuth(z1.id, 'facebook', {
      pageId: 'zar_p1', pageName: 'Zarate', portfolioName: 'Tsunami SpA', pageAccessToken: 'pt_z1',
      pages: [{ id: 'zar_p1', name: 'Zarate', portfolioName: 'Tsunami SpA', accessToken: 'pt_z1', igAccountId: 'ig_z', igUsername: '@zarateapp', tasks: ['MANAGE'] }]
    });
    saveBrandOAuth(z1.id, 'instagram', { mode: 'facebook_graph', accessToken: 'pt_z1', igUserId: 'ig_z', username: '@zarateapp', pageId: 'zar_p1' });
    saveBrandOAuth(z2.id, 'facebook', { pageId: 'zar_p2', pageName: 'Zarate', portfolioName: 'Tsunami SpA', pageAccessToken: 'pt_z2', pages: [] });
    saveBrandOAuth(z3.id, 'facebook', { pageId: 'zar_p3', pageName: 'Zárate', pageAccessToken: 'pt_z3', pages: [] });
    saveBrandOAuth(prep.id, 'facebook', {
      pageId: 'zar_p1', pageName: 'Zarate', pageAccessToken: 'pt_z1',
      pages: [
        { id: 'zar_p1', name: 'Zarate', portfolioName: 'Tsunami SpA', accessToken: 'pt_z1', tasks: ['MANAGE'] },
        { id: 'prep_p1', name: 'Preparadores NYC', portfolioName: 'Tsunami SpA', accessToken: 'pt_prep', igAccountId: 'ig_p', igUsername: '@preparadoresnyc', tasks: ['MANAGE'] }
      ]
    });

    const cleanBrands = listBrands(ownerId);
    const zarateCount = cleanBrands.filter((b) => /zarate/i.test(String(b.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''))).length;
    assert.equal(zarateCount, 1, '3 duplicate Zarate workspaces must consolidate into exactly 1');
    const keptPrep = cleanBrands.find((b) => b.id === prep.id);
    assert.ok(keptPrep, 'Preparadores NYC workspace with drifted vault must be re-pinned and preserved');
    for (const b of cleanBrands) clearBrandOAuth(b.id, 'all');
  } finally {
    deleteUserAccount(ownerId);
  }

  // 3) Collapsible UI verification (Web + Flutter)
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  const connectDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'screens', 'step_connect_view.dart'), 'utf8');
  assert.ok(html.includes('id="accConnectedPages"') && html.includes('id="accDetectedMetaPages"'), 'Web must wrap connected & detected pages in collapsible accordions');
  assert.ok(connectDart.includes('_connectedPagesExpanded') && connectDart.includes('_detectedPagesExpanded') && connectDart.includes('_collapsedPortfolios'), 'Flutter must support collapsing connected pages, detected pages, and individual portfolios');
});

test('v3.15.0: Chat Bot IA (Beta) in sidebar/drawer, per-page ON/OFF, FB/IG/WhatsApp + Comments, PDF KB, Free AI RAG & Meta Webhook', async () => {
  const { getChatbotVerifyToken } = require('../src/chatbot/chatbotEngine');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const reg = registerUser({ name: 'V315 Chatbot Tester', email: `v315_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const hdrAuth = { Authorization: `Bearer ${reg.token}` };
  const hdrJson = { ...hdrAuth, 'Content-Type': 'application/json' };
  const prevGem = process.env.GEMINI_API_KEY;
  const prevGroq = process.env.GROQ_API_KEY;
  const prevOr = process.env.OPENROUTER_API_KEY;
  try {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENROUTER_API_KEY;

    // 1) Global config & Meta Webhook verification
    const cfg = await fetch(`${base}/api/chatbot/config`).then((r) => r.json());
    assert.equal(cfg.ok, true);
    assert.equal(cfg.beta, true);
    assert.equal(cfg.webhookUrl, undefined, 'Public chatbot config must not expose internal webhookUrl to end users');

    const verifyOk = await fetch(`${base}/api/chatbot/webhook?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(getChatbotVerifyToken())}&hub.challenge=CHALLENGE_315`);
    assert.equal(verifyOk.status, 200);
    assert.equal(await verifyOk.text(), 'CHALLENGE_315');

    const verifyBad = await fetch(`${base}/api/chatbot/webhook?hub.mode=subscribe&hub.verify_token=wrong_token&hub.challenge=NO`);
    assert.equal(verifyBad.status, 403);

    // 2) Create brand with products & turn ON Chat Bot (FB + IG + WhatsApp + Comments)
    const br = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Clínica Estética Aura',
        website: 'clinicaaura.cl',
        whatsapp: '+56 9 5544 3322',
        metaPageId: 'fb_page_aura_315',
        products: [
          {
            id: 'aura_1',
            name: 'Limpieza Facial Profunda',
            price: '$34.990',
            summary: 'Incluye extracción, peeling ultrasónico y mascarilla hidratante.',
            howToOrder: ['Reserva por WhatsApp o DM', 'Elige horario de lunes a sábado']
          }
        ]
      })
    }).then((r) => r.json());
    assert.equal(br.ok, true);

    const savedCb = await fetch(`${base}/api/brands/${br.brand.id}/chatbot`, {
      method: 'PUT',
      headers: hdrJson,
      body: JSON.stringify({
        enabled: true,
        channels: { facebook: true, instagram: true, whatsapp: true },
        comments: { enabled: true, facebook: true, instagram: true, replyInPrivateDm: true },
        whatsappConfig: { phoneNumberId: 'wa_phone_315', displayPhone: '+56 9 5544 3322' },
        tone: 'amigable'
      })
    }).then((r) => r.json());
    assert.equal(savedCb.ok, true);
    assert.equal(savedCb.chatbot.enabled, true);
    assert.equal(savedCb.chatbot.channels.whatsapp, true);
    assert.equal(savedCb.chatbot.comments.enabled, true);

    // 3) Test Free AI RAG simulator for Inbox DM & Public Comment
    const simDm = await fetch(`${base}/api/brands/${br.brand.id}/chatbot/test`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        message: 'Hola, cuánto cuesta la Limpieza Facial Profunda y cómo puedo reservar?',
        channel: 'instagram',
        mode: 'dm'
      })
    }).then((r) => r.json());
    assert.equal(simDm.ok, true);
    assert.ok(simDm.reply.includes('34.990'), 'Free RAG reply must quote exact product price from brand KB');

    const simComment = await fetch(`${base}/api/brands/${br.brand.id}/chatbot/test`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        message: 'Precio de la limpieza facial por favor',
        channel: 'facebook',
        mode: 'comment'
      })
    }).then((r) => r.json());
    assert.equal(simComment.ok, true);
    assert.ok(simComment.reply.includes('34.990'));

    // 4) Simulated Meta Webhook POST (Facebook comment + Messenger DM)
    const whRes = await fetch(`${base}/api/chatbot/webhook?sync=1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        object: 'page',
        entry: [
          {
            id: 'fb_page_aura_315',
            messaging: [
              {
                sender: { id: 'usr_991' },
                recipient: { id: 'fb_page_aura_315' },
                timestamp: Date.now(),
                message: { mid: `mid_315_${Date.now()}`, text: 'Cuánto cuesta la limpieza facial?' }
              }
            ],
            changes: [
              {
                field: 'feed',
                value: {
                  item: 'comment',
                  verb: 'add',
                  comment_id: `cm_315_${Date.now()}`,
                  from: { id: 'usr_992', name: 'Camila' },
                  message: 'Info de limpieza facial porfa'
                }
              }
            ]
          }
        ]
      })
    }).then((r) => r.json());
    assert.equal(whRes.ok, true);
    assert.equal(whRes.handled.length, 2, 'Webhook must process both Messenger DM and Facebook Comment');

    // 5) Web & Flutter UI checks for Chat Bot (Beta) in 3-line menu
    const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
    const mainDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'main.dart'), 'utf8');
    const cbDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'screens', 'chatbot_view.dart'), 'utf8');
    assert.ok(html.includes('data-view="chatbot"') && html.includes('id="view-chatbot"') && html.includes('nav-beta-pill'), 'Web sidebar must include Chat Bot (Beta)');
    assert.ok(mainDart.includes('ChatbotView') && mainDart.includes('Chat Bot') && mainDart.includes("'BETA'"), 'Flutter Drawer must include Chat Bot (Beta)');
    assert.ok(cbDart.includes('Responder comentarios con IA') && cbDart.includes('WhatsApp Business'), 'Flutter ChatbotView must include WhatsApp & Comments controls');
  } finally {
    if (prevGem !== undefined) process.env.GEMINI_API_KEY = prevGem;
    if (prevGroq !== undefined) process.env.GROQ_API_KEY = prevGroq;
    if (prevOr !== undefined) process.env.OPENROUTER_API_KEY = prevOr;
    deleteUserAccount(reg.user.id);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.16.0: Meta Ads (Anuncios Beta), Full Day Calendar Editor + Free AI Month Replication, 2x Zarate Core-Root Dedupe & New Startup Plans', async () => {
  const { upsertBrand, listBrands } = require('../src/jobs/scheduler');
  const { PLANS, getPlan } = require('../src/plans/planCatalog');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const reg = registerUser({ name: 'V316 Tester', email: `v316_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const ownerId = reg.user.id;
  activatePlanForUser(ownerId, 'agency', { paymentRef: `REF-V316-${Date.now()}`, billingType: 'subscription', autoRenew: true, amountClp: 49990 });
  const hdrAuth = { Authorization: `Bearer ${reg.token}` };
  const hdrJson = { ...hdrAuth, 'Content-Type': 'application/json' };
  const prevGem = process.env.GEMINI_API_KEY;
  const prevGroq = process.env.GROQ_API_KEY;
  try {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;

    // 1) Competitive 3-services-in-1 plans + untouched admin unlimited
    assert.equal(PLANS.starter.priceClp, 19990);
    assert.equal(PLANS.pro.priceClp, 39990);
    assert.equal(PLANS.agency.priceClp, 79990);
    const adminPlan = getPlan('trial', { email: 'msepulvedavargass@gmail.com' });
    assert.equal(adminPlan.isUnlimited, true);
    assert.equal(adminPlan.priceClp, 0);

    // 2) Core-root & domain deduplication eliminates 2x Zarate variants ("Zarate" + "Zarate App" sharing zarateapp.cl)
    upsertBrand({ id: `zar-main-${Date.now()}`, name: 'Zarate', website: 'https://zarateapp.cl', metaPageId: 'pg_zar_main', logoCustom: true, logoUrl: '/api/logos/z.png' }, ownerId);
    upsertBrand({ id: `zar-var-${Date.now()}`, name: 'Zarate App', website: 'zarateapp.cl', metaPageId: 'pg_zar_old' }, ownerId);
    const clean = listBrands(ownerId);
    assert.equal(clean.filter((b) => /zarate/i.test(b.name)).length, 1, '2x Zarate variants sharing root/domain must consolidate to 1');

    // 3) Full Day Calendar Editor + Free AI / Standard Free Month Replication
    const br = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Studio Norte',
        website: 'studionorte.cl',
        products: [
          { id: 'sn_1', name: 'Corte Premium', price: '$15.000', summary: 'Corte + lavado + styling.' },
          { id: 'sn_2', name: 'Coloración Global', price: '$39.990', summary: 'Tinte profesional sin amoníaco.' }
        ]
      })
    }).then((r) => r.json());
    assert.equal(br.ok, true);

    const saveDay = await fetch(`${base}/api/brands/${br.brand.id}/calendar/day-plan`, {
      method: 'PUT',
      headers: hdrJson,
      body: JSON.stringify({
        dayOffset: 1,
        dayPlan: {
          productId: 'sn_1',
          postDescription: 'DESCUBRE Corte Premium ($15.000) hoy en Studio Norte. Agenda por DM.',
          storyTemplateId: 'glass-pink',
          reelStyle: 'cinema_3d',
          flyerStyleOverrides: { logoVariant: 'dark', colorMode: 'random', logoScale: 1.15, fontScale: 1.1 },
          copyDraft: {
            stories: [{ tag: 'PROMO HOY', headline: 'CORTE PREMIUM', accent: 'Solo $15.000', detailDescription: 'Atención el mismo día.', ctaLabel: 'AGENDAR YA' }],
            feed: { tag: 'PROMO HOY', headline: 'CORTE PREMIUM', accent: 'Solo $15.000', detailDescription: 'Corte + lavado.', ctaLabel: 'AGENDAR YA' }
          }
        }
      })
    }).then((r) => r.json());
    assert.equal(saveDay.ok, true);

    const rep = await fetch(`${base}/api/brands/${br.brand.id}/calendar/apply-style-to-month`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ dayOffset: 1, useAi: true, includeVisualDesign: true })
    }).then((r) => r.json());
    assert.equal(rep.ok, true);
    assert.ok(rep.replicatedCount >= 28, 'Must replicate day philosophy across remaining days of month');
    assert.equal(rep.philosophy.engine, 'standard_free_analyzer');

    const day2Prev = await fetch(`${base}/api/brands/${br.brand.id}/calendar/day-preview?dayOffset=2`, { headers: hdrAuth }).then((r) => r.json());
    assert.equal(day2Prev.ok, true);
    assert.equal(day2Prev.hasCustomDayPlan, true);
    assert.equal(day2Prev.reel.styleId, 'cinema_3d');

    // 4) Meta Ads (Anuncios Beta) CRUD per page: create, list active/inactive, toggle status, delete
    const createdAd = await fetch(`${base}/api/brands/${br.brand.id}/ads`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Campaña Lanzamiento Corte',
        objective: 'OUTCOME_TRAFFIC',
        dailyBudgetClp: 6000,
        status: 'ACTIVE',
        headline: 'Corte Premium $15.000',
        primaryText: 'Reserva tu hora hoy en Studio Norte.'
      })
    }).then((r) => r.json());
    assert.equal(createdAd.ok, true);
    assert.equal(createdAd.ad.status, 'ACTIVE');

    const adsList1 = await fetch(`${base}/api/brands/${br.brand.id}/ads`, { headers: hdrAuth }).then((r) => r.json());
    assert.equal(adsList1.ok, true);
    assert.equal(adsList1.activeAds.length, 1);

    const paused = await fetch(`${base}/api/brands/${br.brand.id}/ads/${createdAd.ad.id}/status`, {
      method: 'PATCH',
      headers: hdrJson,
      body: JSON.stringify({ status: 'PAUSED' })
    }).then((r) => r.json());
    assert.equal(paused.ok, true);
    assert.equal(paused.status, 'PAUSED');

    const adsList2 = await fetch(`${base}/api/brands/${br.brand.id}/ads`, { headers: hdrAuth }).then((r) => r.json());
    assert.equal(adsList2.activeAds.length, 0);
    assert.equal(adsList2.inactiveAds.length, 1);

    const delAd = await fetch(`${base}/api/brands/${br.brand.id}/ads/${createdAd.ad.id}`, {
      method: 'DELETE',
      headers: hdrAuth
    }).then((r) => r.json());
    assert.equal(delAd.ok, true);

    // 5) Web & Flutter UI verification for 3rd sidebar/drawer section "Anuncios"
    const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
    const mainDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'main.dart'), 'utf8');
    assert.ok(html.includes('data-view="anuncios"') && html.includes('id="view-anuncios"') && html.includes('$19.990'), 'Web must have Anuncios section & new $19.990 starter plan');
    assert.ok(mainDart.includes('AdsView') && mainDart.includes('3 · ANUNCIOS META') && mainDart.includes('1 · ESTUDIO DE DISEÑO'), 'Flutter Drawer must have 3 major services');
  } finally {
    if (prevGem !== undefined) process.env.GEMINI_API_KEY = prevGem;
    if (prevGroq !== undefined) process.env.GROQ_API_KEY = prevGroq;
    deleteUserAccount(ownerId);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.17.0: Active Chat Bot Inbox Polling (Instagram DM), Clean Customer Requirements (zero backend leak) & Automatic Page Isolation (no Separar button)', async () => {
  const { evaluateChatbotRequirements, pollBrandChatbotInbox } = require('../src/chatbot/chatbotEngine');
  const { evaluateAdsRequirements } = require('../src/ads/metaAdsManager');

  // 1) Active Instagram DM Inbox Polling answers recent customer DM once using that page's own catalog/PDF
  let sentReplies = [];
  const fixedMsgId = `ig_msg_317_${Date.now()}`;
  const mockFetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('/conversations?platform=instagram')) {
      return {
        ok: true,
        json: async () => ({
          data: [{
            id: 'conv_ig_1',
            messages: {
              data: [{
                id: fixedMsgId,
                message: 'Hola, cuánto cuesta el Certificado de Antecedentes?',
                from: { id: 'client_ig_77', username: 'marcelo_cliente' },
                created_time: new Date().toISOString()
              }]
            }
          }]
        })
      };
    }
    if (u.includes('/messages?access_token=') && opts?.method === 'POST') {
      sentReplies.push(JSON.parse(opts.body));
      return { ok: true, json: async () => ({ message_id: 'mid_sent_317' }) };
    }
    return { ok: true, json: async () => ({ data: [] }) };
  };

  const prevGem = process.env.GEMINI_API_KEY;
  const prevGroq = process.env.GROQ_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GROQ_API_KEY;
  try {
    const brand = {
      id: 'prep-317',
      name: 'Preparadores NYC Chile',
      metaPageId: 'page_prep_317',
      products: [{ id: 'p1', name: 'Certificado de Antecedentes', price: '$10.000', summary: 'Entrega online en minutos.' }],
      chatbot: { enabled: true, channels: { facebook: false, instagram: true, whatsapp: false }, useBrandCatalog: true }
    };
    const dec = {
      oauth: {
        facebook: { pageId: 'page_prep_317', pageAccessToken: 'tok_prep_317' },
        instagram: { igUserId: 'ig_prep_317', accessToken: 'tok_prep_317', username: '@preparadoresnyc' }
      }
    };
    const logged = [];
    const poll1 = await pollBrandChatbotInbox({ brand, dec, onReplyLogged: (_b, e) => logged.push(e), fetchImpl: mockFetch });
    assert.equal(poll1.replied, 1, 'Poller must answer incoming Instagram DM');
    assert.equal(sentReplies.length, 1);
    assert.ok(sentReplies[0].message.text.includes('10.000'), 'Reply must include exact price from page catalog');

    // Second poll on same message ID must NOT reply again
    const poll2 = await pollBrandChatbotInbox({ brand, dec, onReplyLogged: () => {}, fetchImpl: mockFetch });
    assert.equal(poll2.replied, 0, 'Duplicate reply must be prevented');

    // 2) Customer-facing requirements never leak backend/webhook/token terms
    const cbReq = evaluateChatbotRequirements({ brand, dec, creds: { facebook: { oauthConnected: true, oauthPageName: 'Preparadores NYC Chile' }, instagram: { oauthConnected: true, oauthUsername: '@preparadoresnyc' } } });
    const adsReq = evaluateAdsRequirements({ brand, creds: { facebook: { oauthConnected: true } }, adAccounts: [], metaConnected: true, hasAccessError: true });
    const reqBlob = JSON.stringify({ cbReq, adsReq });
    assert.equal(/webhook|callback url|verify_token|graph\.facebook|http 400|playwright|railway/i.test(reqBlob), false, 'Requirements must never expose backend internals');

    // 3) UI checks: no "Separar" button and no backend Webhook URL / Verify Token box on Web or Flutter
    const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
    const connectDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'screens', 'step_connect_view.dart'), 'utf8');
    const cbDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'screens', 'chatbot_view.dart'), 'utf8');
    assert.equal(html.includes('id="btnSyncAllMetaPages"'), false, 'Web must remove manual Separar páginas button');
    assert.equal(html.includes('id="cbWebhookUrlCode"'), false, 'Web must not expose backend webhook URL');
    assert.equal(connectDart.includes('Separar todas'), false, 'Flutter must remove manual Separar todas button');
    assert.equal(cbDart.includes('Callback URL:'), false, 'Flutter must not expose backend Callback URL');
    assert.ok(html.includes('id="cbReqBox"') && html.includes('id="adsReqBox"'), 'Web must show clean requirements checklists for Chat Bot and Ads');
  } finally {
    if (prevGem !== undefined) process.env.GEMINI_API_KEY = prevGem;
    if (prevGroq !== undefined) process.env.GROQ_API_KEY = prevGroq;
  }
});

test('v3.18.0: Multi-turn Chat Bot memory (no re-greeting, context follow-ups, reset) & Specific Calendar Day vs General Scope across Studio (Web + Flutter)', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const reg = registerUser({ name: 'V318 Tester', email: `v318_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const ownerId = reg.user.id;
  activatePlanForUser(ownerId, 'pro', { paymentRef: `REF-V318-${Date.now()}`, billingType: 'subscription', autoRenew: true, amountClp: 24990 });
  const hdrAuth = { Authorization: `Bearer ${reg.token}` };
  const hdrJson = { ...hdrAuth, 'Content-Type': 'application/json' };
  const prevGem = process.env.GEMINI_API_KEY;
  const prevGroq = process.env.GROQ_API_KEY;
  const prevOr = process.env.OPENROUTER_API_KEY;
  try {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENROUTER_API_KEY;

    const br = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Preparadores NYC Chile',
        website: 'preparadoresnyc.cl',
        whatsapp: '+56 9 8877 6655',
        products: [
          {
            id: 'p_nac',
            name: 'Certificado de Nacimiento',
            price: '$12.500',
            summary: 'Certificado oficial listo para trámites consulares y apostilla.',
            howToOrder: ['Envía tu RUT por este chat', 'Paga con enlace seguro', 'Recibe el PDF en minutos']
          },
          {
            id: 'p_mat',
            name: 'Certificado de Matrimonio',
            price: '$14.900',
            summary: 'Emisión oficial en línea.'
          }
        ]
      })
    }).then((r) => r.json());
    assert.equal(br.ok, true);

    const threadId = `sim_v318_${Date.now()}`;

    // Turn 1: greets once & answers about Certificado de Nacimiento
    const t1 = await fetch(`${base}/api/brands/${br.brand.id}/chatbot/test`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ message: 'Hola, necesito información del Certificado de Nacimiento', channel: 'instagram', mode: 'dm', threadId })
    }).then((r) => r.json());
    assert.equal(t1.ok, true);
    assert.equal(t1.turnNumber, 1);
    assert.ok(/hola/i.test(t1.reply), 'Turn 1 may greet the customer');
    assert.ok(t1.reply.includes('12.500'), 'Turn 1 must mention exact price of Certificado de Nacimiento');

    // Turn 2: follow-up asking "¿y cuánto cuesta?" without naming the product again -> MUST NOT re-greet & MUST keep activeProduct!
    const t2 = await fetch(`${base}/api/brands/${br.brand.id}/chatbot/test`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ message: '¿Y cuánto sale?', channel: 'instagram', mode: 'dm', threadId })
    }).then((r) => r.json());
    assert.equal(t2.ok, true);
    assert.equal(t2.turnNumber, 2);
    assert.equal(/^\s*[¡!]?\s*hola\b/i.test(t2.reply), false, 'Turn 2 MUST NOT greet again from scratch');
    assert.ok(t2.reply.includes('12.500') && /Nacimiento/i.test(t2.reply), 'Turn 2 must remember active product Certificado de Nacimiento and quote $12.500');

    // Turn 3: follow-up "sí, quiero pedirlo" -> gives ordering steps without re-greeting
    const t3 = await fetch(`${base}/api/brands/${br.brand.id}/chatbot/test`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ message: 'Sí, perfecto, quiero pedirlo', channel: 'instagram', mode: 'dm', threadId })
    }).then((r) => r.json());
    assert.equal(t3.ok, true);
    assert.equal(t3.turnNumber, 3);
    assert.equal(/^\s*[¡!]?\s*hola\b/i.test(t3.reply), false, 'Turn 3 MUST NOT greet again');
    assert.ok(/RUT|paso|pedir|solicitar|enlace/i.test(t3.reply), 'Turn 3 must advance to ordering steps');

    // Turn 4: natural closing "muchas gracias" -> concise closing, no full re-pitch
    const t4 = await fetch(`${base}/api/brands/${br.brand.id}/chatbot/test`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ message: 'Muchas gracias!', channel: 'instagram', mode: 'dm', threadId })
    }).then((r) => r.json());
    assert.equal(t4.ok, true);
    assert.equal(t4.turnNumber, 4);
    assert.equal(/^\s*[¡!]?\s*hola\b/i.test(t4.reply), false, 'Closing turn must not re-greet');
    assert.ok(/ti|gusto|necesites|escrib/i.test(t4.reply), 'Closing turn must respond naturally');

    // Reset thread works cleanly
    const tReset = await fetch(`${base}/api/brands/${br.brand.id}/chatbot/test`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ reset: true, threadId, channel: 'instagram', mode: 'dm' })
    }).then((r) => r.json());
    assert.equal(tReset.ok, true);
    assert.equal(tReset.reset, true);

    // Specific Calendar Day Plan (dayOffset=3) reflects in live template preview HTML
    const saveDay = await fetch(`${base}/api/brands/${br.brand.id}/calendar/day-plan`, {
      method: 'PUT',
      headers: hdrJson,
      body: JSON.stringify({
        dayOffset: 3,
        dayPlan: {
          productId: 'p_mat',
          storyTemplateId: 'glass-pink',
          copyDraft: {
            stories: [
              {
                tag: 'ESPECIAL DIA 3',
                headline: 'TITULAR FUTURO EXCLUSIVO',
                accent: 'Solo $14.900 hoy',
                detailDescription: 'Texto editado exclusivamente para el día 3 del calendario.',
                ctaLabel: 'RESERVAR DIA 3'
              }
            ]
          }
        }
      })
    }).then((r) => r.json());
    assert.equal(saveDay.ok, true);

    const prevHtml = await fetch(`${base}/api/templates/glass-pink/preview?format=story&slideIndex=0&brandId=${br.brand.id}&dayOffset=3`, {
      headers: hdrAuth
    }).then((r) => r.text());
    assert.ok(prevHtml.includes('TITULAR FUTURO EXCLUSIVO'), 'Live preview with dayOffset=3 must render custom dayPlan headline');

    // Web & Flutter UI markers for persistent working day vs general scope banner + conversation reset
    const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(__dirname, '..', 'docs', 'app.js'), 'utf8');
    const mainDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'main.dart'), 'utf8');
    const cbDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'screens', 'chatbot_view.dart'), 'utf8');
    const pubspec = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'pubspec.yaml'), 'utf8');

    assert.ok(html.includes('id="studioWorkingScopeBanner"') && html.includes('id="btnCbResetSim"'), 'Web must include persistent scope banner and Chat Bot reset button');
    assert.ok(appJs.includes('enterWorkingCalendarDay') && appJs.includes('saveFinalConfigForWorkingDay'), 'Web JS must manage specific day vs general mode');
    assert.ok(mainDart.includes('_workingCalendarDay') && mainDart.includes('_buildWorkingScopeBanner'), 'Flutter main shell must show persistent working day vs general scope banner');
    assert.ok(cbDart.includes('Nueva conversación') && cbDart.includes('_resetConversation'), 'Flutter ChatbotView must support resetting multi-turn conversation');
    assert.ok(/version:\s*3\.(18|19|20|21|22)\.\d+\+\d+/.test(pubspec), 'Flutter pubspec must be bumped to >= 3.18.0');
  } finally {
    if (prevGem !== undefined) process.env.GEMINI_API_KEY = prevGem;
    if (prevGroq !== undefined) process.env.GROQ_API_KEY = prevGroq;
    if (prevOr !== undefined) process.env.OPENROUTER_API_KEY = prevOr;
    deleteUserAccount(ownerId);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.19.0: Day-only scope banner (Save/Discard), 10s custom Reel video, Per-Network publishMatrix, Editable/Disconnectable Ads, Overwritable Templates & 3-Service Menu + Plans', async () => {
  const { sanitizePublishMatrix } = require('../src/analyzer/calendarDayStyleEngine');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const reg = registerUser({ name: 'V319 Tester', email: `v319_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const ownerId = reg.user.id;
  activatePlanForUser(ownerId, 'pro', { paymentRef: `REF-V319-${Date.now()}`, billingType: 'subscription', autoRenew: true, amountClp: 39990 });
  const hdrAuth = { Authorization: `Bearer ${reg.token}` };
  const hdrJson = { ...hdrAuth, 'Content-Type': 'application/json' };
  try {
    const br = await fetch(`${base}/api/brands`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({
        name: 'Tienda Aura',
        website: 'tiendaaura.cl',
        products: [{ id: 'p1', name: 'Chaqueta Cuero', price: '$49.990', summary: 'Edición limitada.' }]
      })
    }).then((r) => r.json());
    assert.equal(br.ok, true);

    // 1) Granular publishMatrix (uniform & per_network)
    const pmPerNet = sanitizePublishMatrix({
      mode: 'per_network',
      instagram: { enabled: true, stories: true, feedPost: false, reel: true },
      facebook: { enabled: true, stories: true, feedPost: true, reel: false }
    });
    assert.equal(pmPerNet.mode, 'per_network');
    assert.equal(pmPerNet.instagram.feedPost, false);
    assert.equal(pmPerNet.instagram.reel, true);
    assert.equal(pmPerNet.facebook.feedPost, true);
    assert.equal(pmPerNet.facebook.reel, false);

    // Save day plan with edited texts + publishMatrix & verify day-preview reflects edited texts
    const daySave = await fetch(`${base}/api/brands/${br.brand.id}/calendar/day-plan`, {
      method: 'PUT',
      headers: hdrJson,
      body: JSON.stringify({
        dayOffset: 2,
        dayPlan: {
          productId: 'p1',
          reelStyle: 'luxury_editorial',
          publishMatrix: pmPerNet,
          postDescription: 'Caption editada del día 2',
          copyDraft: {
            stories: [{ tag: 'VIP', headline: 'TEXTO EDITADO DIA 2', accent: 'Solo hoy', detailDescription: 'Descripción exacta guardada.', ctaLabel: 'COMPRAR' }],
            feed: { tag: 'VIP', headline: 'POST EDITADO DIA 2', detailDescription: 'Detalle post.' }
          }
        }
      })
    }).then((r) => r.json());
    assert.equal(daySave.ok, true);

    const dayPrev = await fetch(`${base}/api/brands/${br.brand.id}/calendar/day-preview?dayOffset=2`, { headers: hdrAuth }).then((r) => r.json());
    assert.equal(dayPrev.ok, true);
    assert.equal(dayPrev.draft.stories[0].headline, 'TEXTO EDITADO DIA 2');
    assert.equal(dayPrev.dayPlan.publishMatrix.mode, 'per_network');

    // 2) Overwrite copy template & preset template in-place (no duplicate created)
    const ct1 = await fetch(`${base}/api/copy-templates`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ name: 'Promo Base', copy: { caption: 'Version 1', stories: [{ headline: 'H1 V1' }] } })
    }).then((r) => r.json());
    assert.equal(ct1.ok, true);
    const ct2 = await fetch(`${base}/api/copy-templates/${ct1.template.id}`, {
      method: 'PUT',
      headers: hdrJson,
      body: JSON.stringify({ name: 'Promo Base', copy: { caption: 'Version 2 Sobreescrita', stories: [{ headline: 'H1 V2' }] } })
    }).then((r) => r.json());
    assert.equal(ct2.ok, true);
    assert.equal(ct2.template.id, ct1.template.id, 'Overwrite must preserve same template ID');
    assert.equal(ct2.template.copy.caption, 'Version 2 Sobreescrita');
    assert.equal(ct2.templates.filter((t) => t.name === 'Promo Base').length, 1, 'Must not duplicate overwritten copy template');

    const pt1 = await fetch(`${base}/api/preset-templates`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ section: 'flyer_design', name: 'Estilo Aura', brandId: br.brand.id })
    }).then((r) => r.json());
    assert.equal(pt1.ok, true);
    const pt2 = await fetch(`${base}/api/preset-templates/${pt1.preset.id}`, {
      method: 'PUT',
      headers: hdrJson,
      body: JSON.stringify({ name: 'Estilo Aura', brandId: br.brand.id })
    }).then((r) => r.json());
    assert.equal(pt2.ok, true);
    assert.equal(pt2.preset.id, pt1.preset.id, 'Preset overwrite must keep same ID');
    assert.equal(pt2.presets.filter((p) => p.name === 'Estilo Aura').length, 1);

    // 3) Ads: Create with durationDays, Edit name/budget/duration, and Disconnect Ads Manager
    const adC = await fetch(`${base}/api/brands/${br.brand.id}/ads`, {
      method: 'POST',
      headers: hdrJson,
      body: JSON.stringify({ name: 'Anuncio Inicial', dailyBudgetClp: 5000, durationDays: 7, status: 'PAUSED' })
    }).then((r) => r.json());
    assert.equal(adC.ok, true);
    assert.equal(adC.ad.durationDays, 7);

    const adEd = await fetch(`${base}/api/brands/${br.brand.id}/ads/${adC.ad.id}`, {
      method: 'PATCH',
      headers: hdrJson,
      body: JSON.stringify({ name: 'Anuncio Editado Pro', dailyBudgetClp: 12000, durationDays: 14 })
    }).then((r) => r.json());
    assert.equal(adEd.ok, true);
    assert.equal(adEd.ad.name, 'Anuncio Editado Pro');
    assert.equal(adEd.ad.dailyBudgetClp, 12000);
    assert.equal(adEd.ad.durationDays, 14);

    const adDisc = await fetch(`${base}/api/brands/${br.brand.id}/ads/disconnect`, {
      method: 'POST',
      headers: hdrAuth
    }).then((r) => r.json());
    assert.equal(adDisc.ok, true);
    assert.equal(adDisc.adsConnected, false);

    // 4) UI verification (Web + Flutter)
    const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
    const mainDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'main.dart'), 'utf8');
    const adsDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'screens', 'ads_view.dart'), 'utf8');
    const pubspec = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'pubspec.yaml'), 'utf8');

    assert.ok(html.includes('1 · Estudio de Diseño') && html.includes('2 · Chat Bot IA') && html.includes('3 · Anuncios Meta'), 'Web sidebar must feature 3 major services');
    assert.equal(html.includes('Herramientas de página'), false, 'Web sidebar must not group Chat Bot & Ads under Herramientas de página');
    assert.ok(html.includes('id="btnScopeDiscardDay"') && html.includes('id="reelCustomVideoInput"') && html.includes('id="publishMatrixCard"'), 'Web must include Save/Discard day banner, 10s Reel uploader, and publishMatrix');
    assert.ok(html.includes('id="adsDisconnectFooter"') && html.includes('id="adEditModal"'), 'Web Ads must include bottom disconnect button & edit modal');
    assert.equal(mainDart.includes('Modo General · Día actual'), false, 'Flutter must not show Modo General banner');
    assert.ok(mainDart.includes('1 · ESTUDIO DE DISEÑO') && mainDart.includes('2 · CHAT BOT IA') && mainDart.includes('3 · ANUNCIOS META'), 'Flutter Drawer must organize 3 major services');
    assert.ok(adsDart.includes('Desconectar administrador de anuncios') && adsDart.includes('_editAd'), 'Flutter AdsView must support editing ads and disconnecting at bottom');
    assert.ok(/version:\s*3\.2[12]\.\d+\+\d+/.test(pubspec), 'Flutter pubspec must be >= 3.21.0');
    const styleDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'screens', 'step_style_view.dart'), 'utf8');
    assert.equal(styleDart.includes('_buildSocialCaptionBody'), false, 'Flutter StepStyleView must remove redundant standalone Descripción para redes panel');
    assert.equal(styleDart.includes('Guardar ajustes de Reel'), false, 'Flutter StepStyleView must remove redundant Save Reel button');
    assert.ok(styleDart.includes("'id': 'caption'"), 'Flutter StepStyleView copy editor must retain Descripción tab');
  } finally {
    deleteUserAccount(ownerId);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('v3.22.0: Chatbot knowledge source selection (1 or both), auto-expanding personality box, and view/download PDFs (Web + Flutter)', async () => {
  const { collectBrandKnowledge } = require('../src/chatbot/chatbotEngine');
  const { DATA_DIR } = require('../src/vault/cryptoVault');
  const { upsertBrand } = require('../src/jobs/scheduler');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const reg = registerUser({ name: 'V322 Tester', email: `v322_${Date.now()}@trimix.cl`, password: 'Password123!' });
  const ownerId = reg.user.id;
  const hdrAuth = { Authorization: `Bearer ${reg.token}` };
  const pdfDir = path.join(DATA_DIR, 'brand-pdfs');
  fs.mkdirSync(pdfDir, { recursive: true });
  const bizFile = `test_biz_${Date.now()}.pdf`;
  const botFile = `test_bot_${Date.now()}.pdf`;
  const dummyPdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'utf8');
  fs.writeFileSync(path.join(pdfDir, bizFile), dummyPdf);
  fs.writeFileSync(path.join(pdfDir, botFile), dummyPdf);

  try {
    const brand = upsertBrand({
      name: 'Marca Fuentes',
      products: [{ id: 'p_page', name: 'Servicio Exclusivo Pagina', price: '$18.000', summary: 'Viene del análisis de la página.' }],
      businessDocs: [{ id: 'bdoc_322', fileName: 'catalogo_pagina.pdf', storedFileName: bizFile, numPages: 2, productsCount: 1 }],
      chatbot: {
        enabled: true,
        useChatbotPdfs: true,
        useBrandCatalog: false,
        customInstructions: 'Instrucción larga detallada '.repeat(60),
        knowledgeDocs: [{
          id: 'cbdoc_322',
          fileName: 'manual_bot.pdf',
          storedFileName: botFile,
          numPages: 3,
          productsCount: 1,
          products: [{ name: 'Paquete Exclusivo Bot', price: '$29.990', summary: 'Solo existe en el PDF del bot.' }],
          rawText: 'Paquete Exclusivo Bot cuesta $29.990.'
        }]
      }
    }, ownerId);

    // 1) ONLY Chatbot PDF selected -> sees bot PDF product, excludes page catalog
    const onlyBot = collectBrandKnowledge(brand);
    assert.equal(onlyBot.products.some((p) => p.name === 'Paquete Exclusivo Bot'), true);
    assert.equal(onlyBot.products.some((p) => p.name === 'Servicio Exclusivo Pagina'), false);

    // 2) ONLY Page Info selected -> sees page catalog, excludes bot PDF
    const onlyPage = collectBrandKnowledge({ ...brand, chatbot: { ...brand.chatbot, useChatbotPdfs: false, useBrandCatalog: true } });
    assert.equal(onlyPage.products.some((p) => p.name === 'Servicio Exclusivo Pagina'), true);
    assert.equal(onlyPage.products.some((p) => p.name === 'Paquete Exclusivo Bot'), false);

    // 3) BOTH selected -> sees both sources together
    const both = collectBrandKnowledge({ ...brand, chatbot: { ...brand.chatbot, useChatbotPdfs: true, useBrandCatalog: true } });
    assert.equal(both.products.some((p) => p.name === 'Servicio Exclusivo Pagina'), true);
    assert.equal(both.products.some((p) => p.name === 'Paquete Exclusivo Bot'), true);

    // 4) View (inline) & Download (attachment) endpoints for BOTH business PDF and chatbot PDF
    const bizView = await fetch(`${base}/api/brands/${brand.id}/pdf/bdoc_322/download`, { headers: hdrAuth });
    assert.equal(bizView.status, 200);
    assert.ok(String(bizView.headers.get('content-disposition') || '').includes('inline'));

    const bizDl = await fetch(`${base}/api/brands/${brand.id}/pdf/bdoc_322/download?download=1`, { headers: hdrAuth });
    assert.equal(bizDl.status, 200);
    assert.ok(String(bizDl.headers.get('content-disposition') || '').includes('attachment'));

    const botView = await fetch(`${base}/api/brands/${brand.id}/chatbot/pdf/cbdoc_322/download`, { headers: hdrAuth });
    assert.equal(botView.status, 200);
    assert.ok(String(botView.headers.get('content-disposition') || '').includes('inline'));

    const botDl = await fetch(`${base}/api/brands/${brand.id}/chatbot/pdf/cbdoc_322/download?download=1`, { headers: hdrAuth });
    assert.equal(botDl.status, 200);
    assert.ok(String(botDl.headers.get('content-disposition') || '').includes('attachment'));

    // 5) Web & Flutter UI markers
    const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(__dirname, '..', 'docs', 'app.js'), 'utf8');
    const cbDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'screens', 'chatbot_view.dart'), 'utf8');
    const bizDart = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'lib', 'screens', 'step_business_view.dart'), 'utf8');
    const pubspec = fs.readFileSync(path.join(__dirname, '..', 'mobile_flutter', 'pubspec.yaml'), 'utf8');

    assert.ok(html.includes('id="chkCbUseChatbotPdfs"') && html.includes('id="chkCbUseBrandCatalog"') && html.includes('cb-autogrow-textarea'), 'Web must have 2-source Chatbot checkboxes and auto-growing personality textarea');
    assert.ok(appJs.includes('autoGrowTextarea') && appJs.includes('/chatbot/pdf/') && appJs.includes('Ver PDF') && appJs.includes('Descargar'), 'Web JS must auto-grow instructions and offer View/Download PDF buttons');
    assert.ok(cbDart.includes('_useChatbotPdfs') && cbDart.includes('minLines: 6') && cbDart.includes('maxLines: null') && cbDart.includes('buildChatbotPdfUrl'), 'Flutter ChatbotView must support 1-or-both sources, auto-expanding instructions, and View/Download PDFs');
    assert.ok(bizDart.includes('buildBrandPdfUrl') && bizDart.includes('Ver PDF') && bizDart.includes('Descargar'), 'Flutter StepBusinessView must offer View/Download PDF buttons');
    assert.ok(pubspec.includes('version: 3.22.0+33'), 'Flutter pubspec must be 3.22.0+33');
  } finally {
    try { fs.unlinkSync(path.join(pdfDir, bizFile)); } catch {}
    try { fs.unlinkSync(path.join(pdfDir, botFile)); } catch {}
    deleteUserAccount(ownerId);
    await new Promise((resolve) => server.close(resolve));
  }
});
