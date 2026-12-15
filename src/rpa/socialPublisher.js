'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { detectChromiumExecutable } = require('../creative/trimixRenderer');
const { getSessionPath, getDecryptedBrandCredentials, redactSecrets } = require('../vault/cryptoVault');

// Espera interactiva para códigos 2FA ingresados por el usuario desde la Web/Android (jamás resuelve CAPTCHAs)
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
    /checkpoint\/|two_step_verification|two-factor|approvals_code|código de confirmación|autenticación en dos pasos|enter the login code|ingresa el código/i.test(low) ||
    await page.locator('input[name="approvals_code"], input[autocomplete="one-time-code"]').count().catch(() => 0) > 0
  ) {
    return { type: 'TWO_FACTOR_REQUIRED', url };
  }

  return null;
}

async function launchHiddenContext(storageFile) {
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

  const ctxOpts = {
    viewport: { width: 1366, height: 900 },
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  };
  if (storageFile && fs.existsSync(storageFile)) {
    ctxOpts.storageState = storageFile;
  }
  const context = await browser.newContext(ctxOpts);
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });
  return { browser, context };
}

async function ensureMetaLoggedIn({ page, context, storageFile, fbCreds, igCreds, jobId, outDir, log, onNeed2FA }) {
  const businessQuery = fbCreds.businessId && fbCreds.assetId
    ? `?business_id=${encodeURIComponent(fbCreds.businessId)}&asset_id=${encodeURIComponent(fbCreds.assetId)}`
    : '';
  await page.goto(`https://business.facebook.com/latest/home${businessQuery}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(3000);

  const curUrl = page.url();
  const needsLogin = /login|checkpoint|business\/loginpage/i.test(curUrl) ||
    await page.locator('input[name="email"], input[name="pass"], button:has-text("Continuar con Facebook")').count().catch(() => 0) > 0;

  if (!needsLogin && /business\.facebook\.com\/latest/i.test(curUrl)) {
    log('Sesión de Meta Business Suite ya activa desde cookies guardadas.');
    await context.storageState({ path: storageFile });
    return { ok: true };
  }

  // Click "Continuar con Facebook" if landing on Meta Business Login selector
  const fbContinueBtn = page.locator('button:has-text("Continuar con Facebook"), div[role="button"]:has-text("Continuar con Facebook"), button:has-text("Continue with Facebook")').first();
  if (await fbContinueBtn.isVisible().catch(() => false)) {
    await fbContinueBtn.click().catch(() => {});
    await page.waitForTimeout(2500);
  }

  const chBefore = await detectSecurityChallenge(page);
  if (chBefore?.type === 'CAPTCHA_REQUIRED') {
    const snap = path.join(outDir, 'meta-challenge.png');
    await page.screenshot({ path: snap }).catch(() => {});
    return { ok: false, blocked: true, code: 'CAPTCHA_REQUIRED', message: 'Meta solicitó verificación humana / CAPTCHA. Trimix se detuvo por seguridad.', screenshot: snap };
  }

  // Fill Facebook or Instagram credentials cleanly in headless mode
  const user = fbCreds.email || igCreds.username || '';
  const pass = fbCreds.password || igCreds.password || '';
  if (!user || !pass) {
    return { ok: false, code: 'MISSING_CREDENTIALS', message: 'Faltan credenciales de Facebook/Meta Business Suite.' };
  }

  const emailInput = page.locator('input[name="email"], input#email').first();
  const passInput = page.locator('input[name="pass"], input#pass, input[type="password"]').first();
  if (await emailInput.isVisible().catch(() => false)) {
    log('Iniciando sesión en Meta Business Suite en segundo plano (Playwright headless)...');
    await emailInput.fill(user);
    await passInput.fill(pass);
    const submitBtn = page.locator('button[name="login"], button[type="submit"], #loginbutton').first();
    await submitBtn.click();
    await page.waitForTimeout(5000);
  }

  const chAfter = await detectSecurityChallenge(page);
  if (chAfter?.type === 'CAPTCHA_REQUIRED') {
    const snap = path.join(outDir, 'meta-challenge.png');
    await page.screenshot({ path: snap }).catch(() => {});
    return { ok: false, blocked: true, code: 'CAPTCHA_REQUIRED', message: 'Meta mostró un CAPTCHA / control anti-bot. Resuélvelo manualmente sin automatizar.', screenshot: snap };
  }

  if (chAfter?.type === 'TWO_FACTOR_REQUIRED') {
    log('Meta solicita código 2FA. Esperando código ingresado por el usuario en Trimix...');
    if (onNeed2FA) onNeed2FA('meta');
    const code = await waitForTwoFactorCode(jobId, 180000);
    if (!code) {
      return { ok: false, code: 'TWO_FACTOR_TIMEOUT', message: 'Tiempo agotado esperando el código 2FA de Meta.' };
    }
    const codeInput = page.locator('input[name="approvals_code"], input[autocomplete="one-time-code"], input[type="text"]').first();
    await codeInput.fill(code);
    const contBtn = page.locator('button[type="submit"], button:has-text("Continuar"), button:has-text("Enviar"), button:has-text("Continue")').first();
    await contBtn.click();
    await page.waitForTimeout(5000);
  }

  const chPost2FA = await detectSecurityChallenge(page);
  if (chPost2FA) {
    const snap = path.join(outDir, 'meta-challenge.png');
    await page.screenshot({ path: snap }).catch(() => {});
    return { ok: false, blocked: true, code: chPost2FA.type, message: `Meta requiere revisión manual (${chPost2FA.type}).`, screenshot: snap };
  }

  await page.goto(`https://business.facebook.com/latest/home${businessQuery}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(2500);

  if (/login|business\/loginpage/i.test(page.url())) {
    return { ok: false, code: 'LOGIN_FAILED', message: 'No se pudo completar el inicio de sesión en Meta Business Suite. Verifica usuario y clave.' };
  }

  await context.storageState({ path: storageFile });
  log('Sesión Meta Business Suite autenticada y guardada en caché cifrado.');
  return { ok: true };
}

async function ensurePlacementCheckboxes(page, { pageName, wantFb = true, wantIg = true }) {
  // Meta Business Suite composer displays "Compartir en" checkboxes for FB Page & IG account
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

  // Añadir enlace deslizable/sticker si está disponible y hay URL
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
  log(`Historia publicada en Meta Suite (${path.basename(storyPath)}).`);
}

async function publishMetaReelOrFeed(page, { businessQuery, videoPath, feedImagePath, caption, pageName, wantFb, wantIg, log }) {
  if (videoPath && fs.existsSync(videoPath)) {
    log('Subiendo Video Reel MP4 en Meta Business Suite...');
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

    // Meta Reels composer puede mostrar "Siguiente" antes de "Compartir"
    for (let step = 0; step < 3; step++) {
      const nextBtn = page.locator('div[role="button"]:has-text("Siguiente"), button:has-text("Siguiente"), button:has-text("Next")').last();
      if (await nextBtn.isVisible().catch(() => false)) {
        await nextBtn.click();
        await page.waitForTimeout(2500);
      } else {
        break;
      }
    }

    const shareBtn = page.locator('div[role="button"]:has-text("Compartir"), button:has-text("Compartir"), button:has-text("Publicar"), button:has-text("Share")').last();
    await shareBtn.waitFor({ state: 'visible', timeout: 30000 });
    await shareBtn.click();
    await page.waitForTimeout(8000);
    log('Video Reel MP4 publicado en Facebook e Instagram.');
    return { type: 'reel_video', ok: true };
  }

  // Respaldo foto 4:5 al Feed
  log('Subiendo Flyer 4:5 al Feed de Meta Business Suite...');
  await page.goto(`https://business.facebook.com/latest/composer${businessQuery}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(3500);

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
  log('Flyer 4:5 publicado en Feed de Facebook e Instagram.');
  return { type: 'feed_photo', ok: true };
}

async function publishToMetaSuiteHeadless({ brandId, manifest, outDir, jobId, targets, log, onNeed2FA }) {
  const creds = getDecryptedBrandCredentials(brandId);
  const fbCreds = creds.facebook || {};
  const igCreds = creds.instagram || {};
  const storageFile = getSessionPath(brandId, 'meta');
  const businessQuery = fbCreds.businessId && fbCreds.assetId
    ? `?business_id=${encodeURIComponent(fbCreds.businessId)}&asset_id=${encodeURIComponent(fbCreds.assetId)}`
    : '';

  const { browser, context } = await launchHiddenContext(storageFile);
  try {
    const page = await context.newPage();
    const auth = await ensureMetaLoggedIn({ page, context, storageFile, fbCreds, igCreds, jobId, outDir, log, onNeed2FA });
    if (!auth.ok) return { ok: false, ...auth, storiesPublished: 0, feedPublished: false };

    const wantFb = targets.includes('facebook');
    const wantIg = targets.includes('instagram');

    let storiesPublished = 0;
    for (const st of manifest.stories) {
      log(`Publicando Historia ${st.index}/3 en Meta Business Suite (modo oculto)...`);
      await publishMetaSingleStory(page, {
        businessQuery,
        storyPath: st.path,
        ctaUrl: manifest.ctaUrl,
        pageName: fbCreds.pageName,
        wantFb,
        wantIg,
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
      wantFb,
      wantIg,
      log
    });

    await context.storageState({ path: storageFile });
    return { ok: true, storiesPublished, feedPublished: true, feedType: feedOut.type };
  } catch (err) {
    return { ok: false, code: 'META_PUBLISH_ERROR', message: redactSecrets(err.message, brandId) };
  } finally {
    await browser.close().catch(() => {});
  }
}

async function publishToTikTokHeadless({ brandId, manifest, outDir, log }) {
  const creds = getDecryptedBrandCredentials(brandId);
  const tkCreds = creds.tiktok || {};
  if (!tkCreds.username || !tkCreds.password) {
    return { ok: false, skipped: true, code: 'MISSING_TIKTOK_CREDENTIALS', message: 'TikTok omitido: no hay usuario/clave configurado.' };
  }
  if (!manifest.feedReel?.path || !fs.existsSync(manifest.feedReel.path)) {
    return { ok: false, skipped: true, code: 'NO_VIDEO_FOR_TIKTOK', message: 'TikTok omitido: requiere Video Reel MP4 (verifica FFmpeg).' };
  }

  const storageFile = getSessionPath(brandId, 'tiktok');
  const { browser, context } = await launchHiddenContext(storageFile);
  try {
    const page = await context.newPage();
    log('Accediendo a TikTok Studio (Playwright headless)...');
    await page.goto('https://www.tiktok.com/tiktokstudio/upload', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3500);

    if (/login/i.test(page.url())) {
      await page.goto('https://www.tiktok.com/login/phone-or-email/email', { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(2500);
      const userField = page.locator('input[name="username"], input[placeholder*="Correo"], input[placeholder*="Email"]').first();
      const passField = page.locator('input[type="password"]').first();
      if (await userField.isVisible().catch(() => false)) {
        await userField.fill(tkCreds.username);
        await passField.fill(tkCreds.password);
        const loginBtn = page.locator('button[type="submit"], button[data-e2e="login-button"]').first();
        await loginBtn.click();
        await page.waitForTimeout(5000);
      }
    }

    const ch = await detectSecurityChallenge(page);
    if (ch) {
      const snap = path.join(outDir, 'tiktok-challenge.png');
      await page.screenshot({ path: snap }).catch(() => {});
      return {
        ok: false,
        blocked: true,
        code: ch.type,
        message: 'TikTok solicitó verificación humana / CAPTCHA. Trimix detuvo la subida de TikTok sin intentar evadirlo.',
        screenshot: snap
      };
    }

    if (/login/i.test(page.url())) {
      return { ok: false, code: 'TIKTOK_LOGIN_FAILED', message: 'No se pudo iniciar sesión automáticamente en TikTok.' };
    }

    await page.goto('https://www.tiktok.com/tiktokstudio/upload', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3500);

    const fileInput = page.locator('input[type="file"][accept*="video"], input[type="file"]').first();
    await fileInput.waitFor({ state: 'attached', timeout: 20000 });
    await fileInput.setInputFiles(manifest.feedReel.path);
    log('Subiendo MP4 en TikTok Studio...');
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
    log('Video publicado en TikTok Studio.');
    return { ok: true };
  } catch (err) {
    return { ok: false, code: 'TIKTOK_ERROR', message: redactSecrets(err.message, brandId) };
  } finally {
    await browser.close().catch(() => {});
  }
}

module.exports = {
  submitTwoFactorCode,
  publishToMetaSuiteHeadless,
  publishToTikTokHeadless
};
