'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright-core');
const { detectChromiumExecutable } = require('../creative/trimixRenderer');
const { getSessionPath, getDecryptedBrandCredentials, redactSecrets } = require('../vault/cryptoVault');
const socialOAuth = require('../oauth/socialOAuth');

// Espera interactiva para códigos 2FA ingresados por el usuario desde Web/Android (jamás resuelve CAPTCHAs)
const pendingTwoFactorResolvers = new Map();

function waitForTwoFactorCode(jobId, timeoutMs = 180000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingTwoFactorResolvers.delete(jobId);
      resolve(null);
    }, timeoutMs);
    pendingTwoFactorResolvers.set(jobId, (code) => {
      clearTimeout(timer);
      pendingTwoFactorResolvers.delete(jobId);
      resolve(String(code || '').trim());
    });
  });
}

function submitTwoFactorCode(jobId, code) {
  const resolver = pendingTwoFactorResolvers.get(jobId);
  if (!resolver) return false;
  resolver(code);
  return true;
}

async function detectSecurityChallenge(page) {
  const url = page.url();
  const bodyText = await page.evaluate(() => (document.body?.innerText || '').slice(0, 3000)).catch(() => '');
  const low = `${url}\n${bodyText}`.toLowerCase();

  if (
    /captcha|recaptcha|hcaptcha|arkose|turnstile|verify you are human|verifica que eres humano|arrastra el deslizador|slide to fit|select.*objects|puzzle/i.test(low) ||
    await page.locator('[id*="captcha"], [class*="captcha"], iframe[src*="captcha"], iframe[src*="turnstile"]').count().catch(() => 0) > 0
  ) {
    return { type: 'CAPTCHA_REQUIRED', url };
  }

  if (
    /checkpoint\/|two_step_verification|two-factor|approvals_code|código de confirmación|autenticación en dos pasos|enter the login code|ingresa el código|security code/i.test(low) ||
    await page.locator('input[name="approvals_code"], input[name="verificationCode"], input[autocomplete="one-time-code"]').count().catch(() => 0) > 0
  ) {
    return { type: 'TWO_FACTOR_REQUIRED', url };
  }

  return null;
}

async function launchHiddenContext(storageFile, mobile = false) {
  const executablePath = detectChromiumExecutable();
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-blink-features=AutomationControlled'
    ]
  });

  const baseOpts = mobile
    ? { ...devices['Pixel 7'], locale: 'es-CL', timezoneId: 'America/Santiago' }
    : {
        viewport: { width: 1366, height: 900 },
        locale: 'es-CL',
        timezoneId: 'America/Santiago',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      };
  if (storageFile && fs.existsSync(storageFile)) {
    baseOpts.storageState = storageFile;
  }
  const context = await browser.newContext(baseOpts);
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });
  return { browser, context };
}

async function ensureMetaLoggedIn({ page, context, storageFile, fbCreds, igCreds, jobId, outDir, log, onNeed2FA }) {
  const useSuite = Boolean(fbCreds.businessId && fbCreds.assetId) || Boolean(fbCreds.pageName);
  const businessQuery = fbCreds.businessId && fbCreds.assetId
    ? `?business_id=${encodeURIComponent(fbCreds.businessId)}&asset_id=${encodeURIComponent(fbCreds.assetId)}`
    : '';
  const targetHome = useSuite
    ? `https://business.facebook.com/latest/home${businessQuery}`
    : 'https://www.facebook.com/';

  await page.goto(targetHome, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(3000);

  const curUrl = page.url();
  const needsLogin = /login|checkpoint|business\/loginpage/i.test(curUrl) ||
    await page.locator('input[name="email"], input[name="pass"], button:has-text("Continuar con Facebook")').count().catch(() => 0) > 0;

  if (!needsLogin) {
    log('Sesión de Facebook / Meta conectada desde cookies guardadas.');
    await context.storageState({ path: storageFile });
    return { ok: true, mode: useSuite ? 'suite' : 'direct' };
  }

  const fbContinueBtn = page.locator('button:has-text("Continuar con Facebook"), div[role="button"]:has-text("Continuar con Facebook"), button:has-text("Continue with Facebook")').first();
  if (await fbContinueBtn.isVisible().catch(() => false)) {
    await fbContinueBtn.click().catch(() => {});
    await page.waitForTimeout(2500);
  }

  const chBefore = await detectSecurityChallenge(page);
  if (chBefore?.type === 'CAPTCHA_REQUIRED') {
    if (outDir) await page.screenshot({ path: path.join(outDir, 'meta-challenge.png') }).catch(() => {});
    return { ok: false, blocked: true, code: 'CAPTCHA_REQUIRED', message: 'Meta solicitó verificación humana / CAPTCHA. Se detuvo por seguridad.' };
  }

  const user = fbCreds.email || igCreds.username || '';
  const pass = fbCreds.password || igCreds.password || '';
  if (!user || !pass) {
    return { ok: false, code: 'MISSING_CREDENTIALS', message: 'Faltan usuario o contraseña de Facebook / Meta.' };
  }

  const emailInput = page.locator('input[name="email"], input#email').first();
  const passInput = page.locator('input[name="pass"], input#pass, input[type="password"]').first();
  if (await emailInput.isVisible().catch(() => false)) {
    log('Conectando de forma segura con tu cuenta Facebook / Meta...');
    await emailInput.fill(user);
    await passInput.fill(pass);
    const submitBtn = page.locator('button[name="login"], button[type="submit"], #loginbutton').first();
    await submitBtn.click();
    await page.waitForTimeout(5000);
  }

  const chAfter = await detectSecurityChallenge(page);
  if (chAfter?.type === 'CAPTCHA_REQUIRED') {
    if (outDir) await page.screenshot({ path: path.join(outDir, 'meta-challenge.png') }).catch(() => {});
    return { ok: false, blocked: true, code: 'CAPTCHA_REQUIRED', message: 'Meta mostró un control anti-bot / CAPTCHA. Complétalo manualmente antes de reintentar.' };
  }

  if (chAfter?.type === 'TWO_FACTOR_REQUIRED') {
    log('Meta solicita código de seguridad 2FA. Esperando tu confirmación...');
    if (onNeed2FA) onNeed2FA('facebook');
    const code = await waitForTwoFactorCode(jobId, 180000);
    if (!code) return { ok: false, code: 'TWO_FACTOR_TIMEOUT', message: 'Tiempo agotado esperando código 2FA.' };
    const codeInput = page.locator('input[name="approvals_code"], input[autocomplete="one-time-code"], input[type="text"]').first();
    await codeInput.fill(code);
    const contBtn = page.locator('button[type="submit"], button:has-text("Continuar"), button:has-text("Enviar"), button:has-text("Continue")').first();
    await contBtn.click();
    await page.waitForTimeout(5000);
  }

  await page.goto(targetHome, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(2500);
  if (/login|business\/loginpage/i.test(page.url()) || await page.locator('input[name="email"]').isVisible().catch(() => false)) {
    return { ok: false, code: 'LOGIN_FAILED', message: 'No se pudo iniciar sesión en Facebook / Meta. Revisa correo y contraseña.' };
  }

  await context.storageState({ path: storageFile });
  log('Sesión Facebook / Meta conectada correctamente.');
  return { ok: true, mode: useSuite ? 'suite' : 'direct' };
}

async function ensureInstagramDirectLoggedIn({ page, context, storageFile, igCreds, jobId, outDir, log, onNeed2FA }) {
  await page.goto('https://www.instagram.com/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(3000);

  const loginInput = page.locator('input[name="username"]').first();
  if (!await loginInput.isVisible().catch(() => false) && !/accounts\/login/i.test(page.url())) {
    log('Sesión directa de Instagram activa desde cookies guardadas.');
    await context.storageState({ path: storageFile });
    return { ok: true };
  }

  if (!igCreds.username || !igCreds.password) {
    return { ok: false, code: 'MISSING_CREDENTIALS', message: 'Falta usuario o contraseña de Instagram.' };
  }

  log('Conectando directamente con tu cuenta de Instagram...');
  await page.goto('https://www.instagram.com/accounts/login/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(2500);
  await page.locator('input[name="username"]').first().fill(igCreds.username);
  await page.locator('input[name="password"]').first().fill(igCreds.password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForTimeout(5500);

  const ch = await detectSecurityChallenge(page);
  if (ch?.type === 'CAPTCHA_REQUIRED') {
    if (outDir) await page.screenshot({ path: path.join(outDir, 'ig-challenge.png') }).catch(() => {});
    return { ok: false, blocked: true, code: 'CAPTCHA_REQUIRED', message: 'Instagram solicitó verificación humana / CAPTCHA.' };
  }
  if (ch?.type === 'TWO_FACTOR_REQUIRED') {
    log('Instagram solicita código 2FA...');
    if (onNeed2FA) onNeed2FA('instagram');
    const code = await waitForTwoFactorCode(jobId, 180000);
    if (!code) return { ok: false, code: 'TWO_FACTOR_TIMEOUT', message: 'Tiempo agotado esperando código 2FA de Instagram.' };
    const codeInput = page.locator('input[name="verificationCode"], input[autocomplete="one-time-code"], input[type="text"]').first();
    await codeInput.fill(code);
    await page.locator('button[type="submit"], button:has-text("Confirmar"), button:has-text("Confirm")').first().click();
    await page.waitForTimeout(5000);
  }

  if (/accounts\/login|challenge/i.test(page.url())) {
    return { ok: false, code: 'LOGIN_FAILED', message: 'No se pudo iniciar sesión en Instagram. Verifica @usuario y contraseña.' };
  }

  await context.storageState({ path: storageFile });
  log('Sesión directa de Instagram conectada correctamente.');
  return { ok: true };
}

async function ensureTikTokLoggedIn({ page, context, storageFile, tkCreds, jobId, outDir, log, onNeed2FA }) {
  await page.goto('https://www.tiktok.com/tiktokstudio/upload', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(3500);

  if (!/login/i.test(page.url())) {
    log('Sesión de TikTok conectada desde cookies guardadas.');
    await context.storageState({ path: storageFile });
    return { ok: true };
  }
  if (!tkCreds.username || !tkCreds.password) {
    return { ok: false, code: 'MISSING_TIKTOK_CREDENTIALS', message: 'Falta usuario o contraseña de TikTok.' };
  }

  log('Conectando con TikTok...');
  await page.goto('https://www.tiktok.com/login/phone-or-email/email', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(2500);
  const userField = page.locator('input[name="username"], input[placeholder*="Correo"], input[placeholder*="Email"]').first();
  const passField = page.locator('input[type="password"]').first();
  if (await userField.isVisible().catch(() => false)) {
    await userField.fill(tkCreds.username);
    await passField.fill(tkCreds.password);
    await page.locator('button[type="submit"], button[data-e2e="login-button"]').first().click();
    await page.waitForTimeout(5500);
  }

  const ch = await detectSecurityChallenge(page);
  if (ch?.type === 'CAPTCHA_REQUIRED') {
    if (outDir) await page.screenshot({ path: path.join(outDir, 'tiktok-challenge.png') }).catch(() => {});
    return { ok: false, blocked: true, code: 'CAPTCHA_REQUIRED', message: 'TikTok mostró un control anti-bot / CAPTCHA. Se detuvo por seguridad.' };
  }
  if (ch?.type === 'TWO_FACTOR_REQUIRED') {
    log('TikTok solicita código de verificación...');
    if (onNeed2FA) onNeed2FA('tiktok');
    const code = await waitForTwoFactorCode(jobId, 180000);
    if (!code) return { ok: false, code: 'TWO_FACTOR_TIMEOUT', message: 'Tiempo agotado esperando código de TikTok.' };
    await page.locator('input[autocomplete="one-time-code"], input[type="text"]').first().fill(code);
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(5000);
  }

  if (/login/i.test(page.url())) {
    return { ok: false, code: 'TIKTOK_LOGIN_FAILED', message: 'No se pudo iniciar sesión en TikTok.' };
  }

  await context.storageState({ path: storageFile });
  log('Sesión de TikTok conectada correctamente.');
  return { ok: true };
}

/**
 * Prueba en 1 clic si las credenciales guardadas inician sesión correctamente y guarda cookies listas.
 */
async function testBrandConnectionsHeadless({ brandId, platforms = [], jobId, outDir = null, publicBaseUrl = '', log = () => {}, onNeed2FA = null }) {
  const creds = getDecryptedBrandCredentials(brandId);
  const oauth = creds?.oauth || {};
  const results = {};

  for (const plat of ['facebook', 'instagram', 'tiktok']) {
    if (!platforms.includes(plat)) continue;
    const verified = await socialOAuth.verifyOAuthConnection({ brandId, platform: plat, publicBaseUrl });
    if (verified) {
      results[plat] = verified;
    }
  }

  const fbNeedsPlaywright = !results.facebook && (platforms.includes('facebook') || (platforms.includes('instagram') && !results.instagram && creds.instagram?.viaMetaSuite !== false && creds.facebook?.email));
  if (fbNeedsPlaywright && (creds.facebook?.email || creds.facebook?.password)) {
    const sf = getSessionPath(brandId, 'meta');
    const { browser, context } = await launchHiddenContext(sf);
    try {
      const page = await context.newPage();
      results.facebook = await ensureMetaLoggedIn({ page, context, storageFile: sf, fbCreds: creds.facebook || {}, igCreds: creds.instagram || {}, jobId, outDir, log, onNeed2FA });
    } catch (e) {
      results.facebook = { ok: false, message: redactSecrets(e.message, brandId) };
    } finally {
      await browser.close().catch(() => {});
    }
  }

  if (!results.instagram && platforms.includes('instagram') && creds.instagram?.username && creds.instagram?.password && creds.instagram?.viaMetaSuite === false) {
    const sf = getSessionPath(brandId, 'instagram');
    const { browser, context } = await launchHiddenContext(sf, true);
    try {
      const page = await context.newPage();
      results.instagram = await ensureInstagramDirectLoggedIn({ page, context, storageFile: sf, igCreds: creds.instagram, jobId, outDir, log, onNeed2FA });
    } catch (e) {
      results.instagram = { ok: false, message: redactSecrets(e.message, brandId) };
    } finally {
      await browser.close().catch(() => {});
    }
  }

  if (!results.tiktok && platforms.includes('tiktok') && creds.tiktok?.username && creds.tiktok?.password) {
    const sf = getSessionPath(brandId, 'tiktok');
    const { browser, context } = await launchHiddenContext(sf);
    try {
      const page = await context.newPage();
      results.tiktok = await ensureTikTokLoggedIn({ page, context, storageFile: sf, tkCreds: creds.tiktok, jobId, outDir, log, onNeed2FA });
    } catch (e) {
      results.tiktok = { ok: false, message: redactSecrets(e.message, brandId) };
    } finally {
      await browser.close().catch(() => {});
    }
  }

  return results;
}

async function ensurePlacementCheckboxes(page, { pageName, wantFb = true, wantIg = true }) {
  if (pageName) {
    const label = page.locator(`label:has-text("${pageName}"), div[role="checkbox"]:has-text("${pageName}")`).first();
    if (await label.isVisible().catch(() => false)) {
      const checked = await label.getAttribute('aria-checked').catch(() => null);
      if (wantFb && checked === 'false') await label.click().catch(() => {});
    }
  }
  const checkboxes = page.locator('div[role="checkbox"][aria-checked="false"], input[type="checkbox"]:not(:checked)');
  const cnt = await checkboxes.count().catch(() => 0);
  if (wantFb && wantIg && cnt > 0 && cnt <= 2) {
    for (let i = 0; i < cnt; i++) {
      await checkboxes.nth(i).click().catch(() => {});
    }
  }
}

async function publishMetaSingleStory(page, { businessQuery, storyPath, ctaUrl, pageName, wantFb, wantIg, log }) {
  await page.goto(`https://business.facebook.com/latest/story_composer${businessQuery}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(3500);
  await ensurePlacementCheckboxes(page, { pageName, wantFb, wantIg });

  const fileInput = page.locator('input[type="file"]').first();
  await fileInput.waitFor({ state: 'attached', timeout: 15000 });
  await fileInput.setInputFiles(storyPath);
  await page.waitForTimeout(4500);

  if (ctaUrl) {
    const linkBtn = page.locator('button:has-text("Agregar enlace"), div[role="button"]:has-text("Agregar enlace"), button:has-text("Add link"), div[role="button"]:has-text("Enlace")').first();
    if (await linkBtn.isVisible().catch(() => false)) {
      await linkBtn.click().catch(() => {});
      await page.waitForTimeout(1000);
      const urlField = page.locator('input[placeholder*="http"], input[type="url"], input[aria-label*="enlace"], input[aria-label*="URL"]').first();
      if (await urlField.isVisible().catch(() => false)) {
        await urlField.fill(ctaUrl);
        const applyBtn = page.locator('button:has-text("Aplicar"), button:has-text("Guardar"), button:has-text("Apply")').first();
        if (await applyBtn.isVisible().catch(() => false)) await applyBtn.click().catch(() => {});
        await page.waitForTimeout(1000);
      }
    }
  }

  const shareBtn = page.locator('div[role="button"]:has-text("Compartir"), button:has-text("Compartir"), button:has-text("Share")').last();
  await shareBtn.waitFor({ state: 'visible', timeout: 15000 });
  await shareBtn.click();
  await page.waitForTimeout(6000);
  log(`Historia publicada (${path.basename(storyPath)}).`);
}

async function publishMetaReelOrFeed(page, { businessQuery, videoPath, feedImagePath, caption, pageName, wantFb, wantIg, log }) {
  let publishedPost = false;
  let publishedReel = false;

  if (feedImagePath && fs.existsSync(feedImagePath)) {
    log('Preparando Post Cuadrado 1:1 para tu Feed...');
    await page.goto(`https://business.facebook.com/latest/composer${businessQuery}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3500);
    await ensurePlacementCheckboxes(page, { pageName, wantFb, wantIg });

    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.waitFor({ state: 'attached', timeout: 15000 });
    await fileInput.setInputFiles(feedImagePath);
    await page.waitForTimeout(4500);

    const textbox = page.locator('div[role="textbox"], textarea').first();
    if (await textbox.isVisible().catch(() => false)) {
      await textbox.click();
      await page.keyboard.insertText(caption);
    }

    const pubBtn = page.locator('div[role="button"]:has-text("Publicar"), button:has-text("Publicar"), button:has-text("Publish")').last();
    await pubBtn.waitFor({ state: 'visible', timeout: 20000 });
    await pubBtn.click();
    await page.waitForTimeout(7000);
    log('Post cuadrado 1:1 publicado en Feed.');
    publishedPost = true;
  }

  if (videoPath && fs.existsSync(videoPath)) {
    log('Preparando Video Reel vertical...');
    await page.goto(`https://business.facebook.com/latest/reels_composer${businessQuery}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3500);
    await ensurePlacementCheckboxes(page, { pageName, wantFb, wantIg });

    const fileInput = page.locator('input[type="file"][accept*="video"], input[type="file"]').first();
    await fileInput.waitFor({ state: 'attached', timeout: 15000 });
    await fileInput.setInputFiles(videoPath);
    await page.waitForTimeout(6000);

    const textbox = page.locator('div[role="textbox"], textarea').first();
    if (await textbox.isVisible().catch(() => false)) {
      await textbox.click();
      await page.keyboard.insertText(caption);
    }

    for (let step = 0; step < 3; step++) {
      const nextBtn = page.locator('div[role="button"]:has-text("Siguiente"), button:has-text("Siguiente"), button:has-text("Next")').last();
      if (await nextBtn.isVisible().catch(() => false)) {
        await nextBtn.click();
        await page.waitForTimeout(2500);
      } else break;
    }

    const shareBtn = page.locator('div[role="button"]:has-text("Compartir"), button:has-text("Compartir"), button:has-text("Publicar"), button:has-text("Share")').last();
    await shareBtn.waitFor({ state: 'visible', timeout: 30000 });
    await shareBtn.click();
    await page.waitForTimeout(8000);
    log('Video Reel MP4 publicado.');
    publishedReel = true;
  }

  const type = (publishedPost && publishedReel) ? 'square_post_and_reel' : (publishedReel ? 'reel_video' : 'feed_photo');
  return { type, ok: publishedPost || publishedReel };
}

/**
 * Publicación directa en perfil personal / cuenta Instagram sin Meta Business Suite.
 */
async function publishToInstagramDirectHeadless({ brandId, manifest, outDir, jobId, log, onNeed2FA }) {
  const creds = getDecryptedBrandCredentials(brandId);
  const igCreds = creds.instagram || {};
  const storageFile = getSessionPath(brandId, 'instagram');
  const { browser, context } = await launchHiddenContext(storageFile, true);
  try {
    const page = await context.newPage();
    const auth = await ensureInstagramDirectLoggedIn({ page, context, storageFile, igCreds, jobId, outDir, log, onNeed2FA });
    if (!auth.ok) return { ok: false, ...auth };

    // Publica Reel/Flyer principal en cuenta directa IG
    const mediaPath = (manifest.feedReel?.path && fs.existsSync(manifest.feedReel.path))
      ? manifest.feedReel.path
      : manifest.feedFlyer?.path;

    const createBtn = page.locator('svg[aria-label*="Nueva publicación"], svg[aria-label*="New post"], a:has-text("Crear"), span:has-text("Crear")').first();
    await createBtn.click({ timeout: 15000 });
    await page.waitForTimeout(2000);

    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(mediaPath);
    await page.waitForTimeout(4500);

    for (let i = 0; i < 2; i++) {
      const nextBtn = page.locator('button:has-text("Siguiente"), div[role="button"]:has-text("Siguiente"), button:has-text("Next")').first();
      if (await nextBtn.isVisible().catch(() => false)) {
        await nextBtn.click();
        await page.waitForTimeout(2000);
      }
    }

    const capBox = page.locator('div[aria-label*="Escribe un pie"], textarea[aria-label*="Write a caption"], div[role="textbox"]').first();
    if (await capBox.isVisible().catch(() => false)) {
      await capBox.click();
      await page.keyboard.insertText(manifest.caption.slice(0, 1800));
    }

    const shareBtn = page.locator('button:has-text("Compartir"), div[role="button"]:has-text("Compartir"), button:has-text("Share")').first();
    await shareBtn.click();
    await page.waitForTimeout(7000);
    await context.storageState({ path: storageFile });
    log('Publicado directamente en tu cuenta de Instagram.');
    return { ok: true, directInstagram: true };
  } catch (err) {
    return { ok: false, code: 'IG_DIRECT_ERROR', message: redactSecrets(err.message, brandId) };
  } finally {
    await browser.close().catch(() => {});
  }
}

async function publishToMetaSuiteHeadless({ brandId, manifest, outDir, jobId, targets, publishMatrix = null, publicBaseUrl = '', log, onNeed2FA }) {
  const creds = getDecryptedBrandCredentials(brandId);
  const fbCreds = creds.facebook || {};
  const igCreds = creds.instagram || {};
  const oFb = creds.oauth?.facebook;
  const oIg = creds.oauth?.instagram;
  const wantFb = targets.includes('facebook') && publishMatrix?.facebook?.enabled !== false;
  const wantIg = targets.includes('instagram') && publishMatrix?.instagram?.enabled !== false;

  const oauthTargets = [];
  if (wantFb && oFb?.pageId && oFb?.pageAccessToken) oauthTargets.push('facebook');
  if (wantIg && oIg?.accessToken && oIg?.igUserId) oauthTargets.push('instagram');

  let oauthStories = 0;
  let oauthFeed = false;
  let oauthFeedType = null;
  if (oauthTargets.length) {
    try {
      const oRes = await socialOAuth.publishMetaViaOfficialOAuth({
        brandId,
        manifest,
        publicBaseUrl,
        targets: oauthTargets,
        publishMatrix,
        log
      });
      oauthStories = oRes.storiesPublished || 0;
      oauthFeed = Boolean(oRes.feedPublished);
      oauthFeedType = oRes.feedType || null;
      if (oauthTargets.length === [wantFb, wantIg].filter(Boolean).length) {
        return oRes;
      }
    } catch (err) {
      return { ok: false, code: 'META_OAUTH_PUBLISH_ERROR', message: redactSecrets(err.message, brandId), storiesPublished: oauthStories, feedPublished: oauthFeed };
    }
  }

  const remainingWantFb = wantFb && !oauthTargets.includes('facebook');
  const remainingWantIg = wantIg && !oauthTargets.includes('instagram');
  if (!remainingWantFb && !remainingWantIg) {
    return { ok: true, oauth: true, storiesPublished: oauthStories, feedPublished: oauthFeed, feedType: oauthFeedType };
  }

  // Si ya publicamos por OAuth en al menos una red Meta y falta la otra sin credenciales manuales ni sesión guardada,
  // evitar fallar lanzando Playwright en vano cuando solo una de las dos redes está vinculada.
  const hasManualFb = Boolean(fbCreds.email && fbCreds.password) || fs.existsSync(getSessionPath(brandId, 'meta'));
  const hasManualIg = Boolean(igCreds.username && igCreds.password) || fs.existsSync(getSessionPath(brandId, 'instagram'));
  if (oauthTargets.length && ((remainingWantIg && !hasManualIg && !hasManualFb) || (remainingWantFb && !hasManualFb))) {
    if (remainingWantIg && !oauthTargets.includes('instagram')) {
      log('Instagram omitido en este envío: conecta una cuenta Instagram Profesional vinculada a tu Página.');
    }
    if (remainingWantFb && !oauthTargets.includes('facebook')) {
      log('Facebook omitido en este envío: conecta tu Página de Facebook.');
    }
    return { ok: true, oauth: true, partial: true, storiesPublished: oauthStories, feedPublished: oauthFeed, feedType: oauthFeedType };
  }

  // Si solo falta Instagram con cuenta directa (sin Facebook / sin Meta Suite)
  if (!remainingWantFb && remainingWantIg && igCreds.viaMetaSuite === false) {
    return publishToInstagramDirectHeadless({ brandId, manifest, outDir, jobId, log, onNeed2FA });
  }

  const storageFile = getSessionPath(brandId, 'meta');
  const businessQuery = fbCreds.businessId && fbCreds.assetId
    ? `?business_id=${encodeURIComponent(fbCreds.businessId)}&asset_id=${encodeURIComponent(fbCreds.assetId)}`
    : '';

  const { browser, context } = await launchHiddenContext(storageFile);
  try {
    const page = await context.newPage();
    const auth = await ensureMetaLoggedIn({ page, context, storageFile, fbCreds, igCreds, jobId, outDir, log, onNeed2FA });
    if (!auth.ok) return { ok: false, ...auth, storiesPublished: oauthStories, feedPublished: oauthFeed };

    let storiesPublished = oauthStories;
    for (const st of manifest.stories) {
      log(`Publicando Historia ${st.index}/3 en tu cuenta...`);
      await publishMetaSingleStory(page, {
        businessQuery,
        storyPath: st.path,
        ctaUrl: manifest.ctaUrl,
        pageName: fbCreds.pageName,
        wantFb: remainingWantFb,
        wantIg: remainingWantIg && igCreds.viaMetaSuite !== false,
        log
      });
      storiesPublished += 1;
    }

    const feedOut = await publishMetaReelOrFeed(page, {
      businessQuery,
      videoPath: manifest.feedReel?.path,
      feedImagePath: manifest.feedFlyer?.path,
      caption: manifest.caption,
      pageName: fbCreds.pageName,
      wantFb: remainingWantFb,
      wantIg: remainingWantIg && igCreds.viaMetaSuite !== false,
      log
    });

    await context.storageState({ path: storageFile });

    if (remainingWantIg && igCreds.viaMetaSuite === false && igCreds.username && igCreds.password) {
      await publishToInstagramDirectHeadless({ brandId, manifest, outDir, jobId, log, onNeed2FA });
    }

    return { ok: true, storiesPublished, feedPublished: true, feedType: feedOut.type };
  } catch (err) {
    return { ok: false, code: 'META_PUBLISH_ERROR', message: redactSecrets(err.message, brandId) };
  } finally {
    await browser.close().catch(() => {});
  }
}

async function publishToTikTokHeadless({ brandId, manifest, outDir, jobId = `tk_${Date.now()}`, publicBaseUrl = '', log, onNeed2FA = null }) {
  const creds = getDecryptedBrandCredentials(brandId);
  if (creds?.oauth?.tiktok?.accessToken) {
    try {
      return await socialOAuth.publishTikTokViaOfficialOAuth({ brandId, manifest, publicBaseUrl, log });
    } catch (err) {
      return { ok: false, code: 'TIKTOK_OAUTH_ERROR', message: redactSecrets(err.message, brandId) };
    }
  }
  const tkCreds = creds.tiktok || {};
  if (!tkCreds.username || !tkCreds.password) {
    return { ok: false, skipped: true, code: 'MISSING_TIKTOK_CREDENTIALS', message: 'TikTok omitido: no hay usuario/clave configurado.' };
  }
  if (!manifest.feedReel?.path || !fs.existsSync(manifest.feedReel.path)) {
    return { ok: false, skipped: true, code: 'NO_VIDEO_FOR_TIKTOK', message: 'TikTok omitido: requiere Video Reel MP4.' };
  }

  const storageFile = getSessionPath(brandId, 'tiktok');
  const { browser, context } = await launchHiddenContext(storageFile);
  try {
    const page = await context.newPage();
    const auth = await ensureTikTokLoggedIn({ page, context, storageFile, tkCreds, jobId, outDir, log, onNeed2FA });
    if (!auth.ok) return auth;

    await page.goto('https://www.tiktok.com/tiktokstudio/upload', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3500);

    const fileInput = page.locator('input[type="file"][accept*="video"], input[type="file"]').first();
    await fileInput.waitFor({ state: 'attached', timeout: 20000 });
    await fileInput.setInputFiles(manifest.feedReel.path);
    log('Subiendo Video Reel vertical a TikTok...');
    await page.waitForTimeout(7000);

    const captionBox = page.locator('div[contenteditable="true"], textarea').first();
    if (await captionBox.isVisible().catch(() => false)) {
      await captionBox.click();
      await page.keyboard.press('Control+A').catch(() => {});
      await page.keyboard.insertText(manifest.caption.slice(0, 1800));
    }

    const postBtn = page.locator('button[data-e2e="post_video_button"], button:has-text("Publicar"), button:has-text("Post")').last();
    await postBtn.waitFor({ state: 'visible', timeout: 30000 });
    await postBtn.click();
    await page.waitForTimeout(7000);

    await context.storageState({ path: storageFile });
    log('Video publicado en TikTok.');
    return { ok: true };
  } catch (err) {
    return { ok: false, code: 'TIKTOK_ERROR', message: redactSecrets(err.message, brandId) };
  } finally {
    await browser.close().catch(() => {});
  }
}

module.exports = {
  submitTwoFactorCode,
  testBrandConnectionsHeadless,
  publishToMetaSuiteHeadless,
  publishToInstagramDirectHeadless,
  publishToTikTokHeadless
};
