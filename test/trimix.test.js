'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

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
const { analyzeConnectedPage } = require('../src/analyzer/pageAnalyzer');
const { buildCreativeHtml, generateTrimixBatch } = require('../src/creative/trimixRenderer');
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

test('Renderer builds pink 3D v2.5 batch (3 Stories + 1 Feed + 1 Reel MP4)', async () => {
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
    topics: [
      { tag: 'BELLEZA', headline: 'Agenda tu hora', accent: 'en 2 minutos', cards: [{ icon: '💖', title: 'Rápido', desc: 'Online' }] },
      { tag: 'PROMO', headline: 'Manicure Gel', accent: '2x1 hoy', cards: [{ icon: '✨', title: 'Duración', desc: '3 semanas' }] },
      { tag: 'VIP', headline: 'Cero esperas', accent: 'en tu visita', cards: [{ icon: '⚡', title: 'Directo', desc: 'WhatsApp' }] }
    ]
  };

  assert.match(buildCreativeHtml(brand, brand.topics[0], 'story', '', 0), /#ec4899/);

  const manifest = await generateTrimixBatch({ brand, outDir, batchId: 'unit-test-pink', includeVideo: true });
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

  clearBrandOAuth(brandId, 'all');
  const cleared = getBrandCredentialSummary(brandId);
  assert.equal(cleared.facebook.oauthConnected, false);
  assert.equal(cleared.instagram.oauthConnected, false);
  assert.equal(cleared.compatibility.overallStatus, 'pending');
});
