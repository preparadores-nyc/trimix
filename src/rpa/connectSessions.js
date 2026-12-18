'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');
const { chromium, devices } = require('playwright-core');
const { detectChromiumExecutable } = require('../creative/trimixRenderer');
const {
  getSessionPath,
  saveBrandCredentials,
  getDecryptedBrandCredentials
} = require('../vault/cryptoVault');

const SESSION_TTL_MS = 6 * 60 * 1000;
const ALLOWED_KEYS = new Set(['Enter', 'Backspace', 'Tab', 'Escape', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Space']);

const PLATFORM_CONFIGS = {
  instagram: {
    label: 'Instagram',
    vaultKey: 'instagram',
    mobile: false,
    viewport: { width: 520, height: 760 },
    startUrl: () => 'https://www.instagram.com/accounts/login/',
    cookieFilter: /instagram\.com/i,
    authCookies: ['sessionid', 'ds_user_id'],
    loginUrlRe: /accounts\/login|challenge|two_factor|suspended/i,
    userSelector: 'input[name="username"]',
    passSelector: 'input[name="password"]',
    submitSelector: 'button[type="submit"]'
  },
  facebook: {
    label: 'Facebook / Meta Suite',
    vaultKey: 'meta',
    mobile: false,
    viewport: { width: 1024, height: 760 },
    startUrl: (opts) => (opts?.useSuite ? 'https://business.facebook.com/latest/home' : 'https://www.facebook.com/login'),
    cookieFilter: /facebook\.com/i,
    authCookies: ['c_user', 'xs'],
    loginUrlRe: /\/login|\/checkpoint|\/recover|business\/loginpage/i,
    userSelector: 'input[name="email"], input#email',
    passSelector: 'input[name="pass"], input#pass, input[type="password"]',
    submitSelector: 'button[name="login"], #loginbutton, button[type="submit"]'
  },
  tiktok: {
    label: 'TikTok',
    vaultKey: 'tiktok',
    mobile: false,
    viewport: { width: 1024, height: 760 },
    startUrl: () => 'https://www.tiktok.com/login/phone-or-email/email',
    cookieFilter: /tiktok\.com/i,
    authCookies: ['sessionid', 'sid_tt', 'sessionid_ss'],
    loginUrlRe: /\/login|\/signup/i,
    userSelector: 'input[name="username"], input[placeholder*="Correo"], input[placeholder*="Email"], input[type="text"]',
    passSelector: 'input[type="password"]',
    submitSelector: 'button[type="submit"], button[data-e2e="login-button"]'
  }
};

const activeSessions = new Map();

function serializeSession(s) {
  return {
    id: s.id,
    brandId: s.brandId,
    platform: s.platform,
    label: s.cfg.label,
    status: s.status,
    connected: s.status === 'connected',
    url: s.currentUrl || '',
    handle: s.detectedHandle || '',
    message: s.message || '',
    viewport: s.cfg.viewport,
    updatedAt: s.updatedAt
  };
}

async function dismissCookieBanner(page) {
  const btns = [
    'button:has-text("Permitir todas las cookies")',
    'button:has-text("Allow all cookies")',
    'button:has-text("Aceptar todas")',
    'button:has-text("Accept all")'
  ];
  for (const sel of btns) {
    const loc = page.locator(sel).first();
    if (await loc.isVisible().catch(() => false)) {
      await loc.click({ timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(400);
      break;
    }
  }
}

async function finalizeOnetapIfPresent(page, platform) {
  if (platform !== 'instagram') return;
  if (/accounts\/onetap/i.test(page.url())) {
    const saveBtn = page.locator('button:has-text("Guardar información"), button:has-text("Save info"), div[role="button"]:has-text("Guardar información")').first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click().catch(() => {});
      await page.waitForTimeout(1500);
    }
  }
}

async function checkAndPersistConnection(session) {
  if (!session || session.closing || session.status === 'connected') {
    return serializeSession(session);
  }
  const { page, context, cfg, brandId, platform } = session;
  try {
    session.currentUrl = page.url();
    session.updatedAt = new Date().toISOString();

    await finalizeOnetapIfPresent(page, platform);
    session.currentUrl = page.url();

    const cookies = await context.cookies();
    const matchedNames = new Set(
      cookies.filter((c) => cfg.cookieFilter.test(c.domain || '') && c.value).map((c) => c.name)
    );

    const hasAuthCookies = platform === 'tiktok'
      ? cfg.authCookies.some((n) => matchedNames.has(n))
      : cfg.authCookies.every((n) => matchedNames.has(n));

    const notOnLogin = !cfg.loginUrlRe.test(session.currentUrl) && !session.currentUrl.startsWith('about:');
    if (hasAuthCookies && notOnLogin) {
      const storageFile = getSessionPath(brandId, cfg.vaultKey);
      await context.storageState({ path: storageFile });

      if (platform === 'instagram') {
        saveBrandCredentials(brandId, {
          instagram: {
            ...(session.lastUsername ? { username: session.lastUsername } : {}),
            viaMetaSuite: false
          }
        });
      } else if (platform === 'facebook' && session.lastUsername) {
        saveBrandCredentials(brandId, { facebook: { email: session.lastUsername } });
      } else if (platform === 'tiktok' && session.lastUsername) {
        saveBrandCredentials(brandId, { tiktok: { username: session.lastUsername } });
      }

      session.status = 'connected';
      session.message = `✅ ${cfg.label} conectado y recordado correctamente.`;
      session.detectedHandle = session.lastUsername || '';

      setTimeout(() => {
        closeConnectSession(session.id, session.ownerId).catch(() => {});
      }, 1500);
    }
  } catch (err) {
    session.message = err.message;
  }
  return serializeSession(session);
}

function getOwnedSession(sessionId, ownerId) {
  const s = activeSessions.get(sessionId);
  if (!s) return null;
  if (ownerId && s.ownerId !== ownerId) return null;
  return s;
}

/**
 * Abre una ventana interactiva en vivo de Instagram, Facebook / Meta o TikTok para conectar la cuenta en 1 clic.
 */
async function startConnectSession({ brandId, ownerId, platform, useSuite = false }) {
  const cleanPlat = String(platform || '').toLowerCase().trim();
  const cfg = PLATFORM_CONFIGS[cleanPlat];
  if (!cfg) throw new Error('Plataforma no soportada para conexión directa.');

  for (const [id, existing] of activeSessions.entries()) {
    if (existing.ownerId === ownerId && existing.platform === cleanPlat) {
      await closeConnectSession(id, ownerId).catch(() => {});
    }
  }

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

  const storageFile = getSessionPath(brandId, cfg.vaultKey);
  const ctxOpts = cfg.mobile
    ? { ...devices['Pixel 7'], viewport: cfg.viewport, locale: 'es-CL', timezoneId: 'America/Santiago' }
    : {
        viewport: cfg.viewport,
        locale: 'es-CL',
        timezoneId: 'America/Santiago',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      };
  if (fs.existsSync(storageFile)) {
    ctxOpts.storageState = storageFile;
  }

  const context = await browser.newContext(ctxOpts);
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });
  const page = await context.newPage();

  const id = `conn_${crypto.randomBytes(6).toString('hex')}`;
  const timer = setTimeout(() => {
    closeConnectSession(id, ownerId).catch(() => {});
  }, SESSION_TTL_MS);

  const session = {
    id,
    brandId,
    ownerId,
    platform: cleanPlat,
    cfg,
    browser,
    context,
    page,
    status: 'ready',
    currentUrl: '',
    detectedHandle: '',
    lastUsername: '',
    message: `Inicia sesión en ${cfg.label} en esta ventana para vincular tu cuenta.`,
    updatedAt: new Date().toISOString(),
    timer,
    closing: false
  };
  activeSessions.set(id, session);

  try {
    await page.goto(cfg.startUrl({ useSuite }), { waitUntil: 'domcontentloaded', timeout: 35000 });
    await page.locator(cfg.userSelector).first().waitFor({ state: 'visible', timeout: 6000 }).catch(() => {});
    await dismissCookieBanner(page);
    if (cleanPlat === 'instagram') {
      const igInputs = await page.locator('input').count().catch(() => 0);
      if (igInputs === 0) {
        await page.goto('https://www.instagram.com/', { waitUntil: 'domcontentloaded', timeout: 25000 }).catch(() => {});
        await page.locator(cfg.userSelector).first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
        await dismissCookieBanner(page);
      }
    }
    const visInputs = await page.locator('input').count().catch(() => 0);
    if (visInputs === 0) {
      session.message = `Si ${cfg.label} limita la vista desde el servidor, ingresa tu usuario y clave arriba en "⚡ Entrar y Recordar".`;
    }
    return await checkAndPersistConnection(session);
  } catch (err) {
    session.message = `No se pudo cargar ${cfg.label}: ${err.message}`;
    session.currentUrl = page.url();
    return serializeSession(session);
  }
}

async function getConnectSessionSnapshot(sessionId, ownerId) {
  const s = getOwnedSession(sessionId, ownerId);
  if (!s) return null;
  return checkAndPersistConnection(s);
}

async function getConnectSessionFrame(sessionId, ownerId) {
  const s = getOwnedSession(sessionId, ownerId);
  if (!s || s.closing) return null;
  try {
    return await s.page.screenshot({ type: 'jpeg', quality: 72 });
  } catch {
    return null;
  }
}

async function interactClick(sessionId, ownerId, { xNorm = 0.5, yNorm = 0.5 }) {
  const s = getOwnedSession(sessionId, ownerId);
  if (!s || s.closing) throw new Error('Sesión de conexión cerrada.');
  const x = Math.max(1, Math.min(s.cfg.viewport.width - 1, Math.round(Number(xNorm) * s.cfg.viewport.width)));
  const y = Math.max(1, Math.min(s.cfg.viewport.height - 1, Math.round(Number(yNorm) * s.cfg.viewport.height)));
  await s.page.mouse.click(x, y);
  await s.page.waitForTimeout(450);
  return checkAndPersistConnection(s);
}

async function interactType(sessionId, ownerId, { text = '', key = '' }) {
  const s = getOwnedSession(sessionId, ownerId);
  if (!s || s.closing) throw new Error('Sesión de conexión cerrada.');
  if (typeof text === 'string' && text.length > 0) {
    await s.page.keyboard.type(text, { delay: 18 });
  }
  if (key && ALLOWED_KEYS.has(key)) {
    await s.page.keyboard.press(key);
  }
  await s.page.waitForTimeout(350);
  return checkAndPersistConnection(s);
}

async function interactScroll(sessionId, ownerId, { deltaY = 240 }) {
  const s = getOwnedSession(sessionId, ownerId);
  if (!s || s.closing) throw new Error('Sesión de conexión cerrada.');
  await s.page.mouse.wheel(0, Number(deltaY) || 240);
  await s.page.waitForTimeout(250);
  return checkAndPersistConnection(s);
}

async function autoFillAndSubmit(sessionId, ownerId, { username = '', password = '', pageName = '' }) {
  const s = getOwnedSession(sessionId, ownerId);
  if (!s || s.closing) throw new Error('Sesión de conexión cerrada.');

  const decrypted = getDecryptedBrandCredentials(s.brandId);
  const existing = s.platform === 'facebook' ? decrypted.facebook : decrypted[s.platform];
  const resolvedUser = String(username || existing?.email || existing?.username || '').trim();
  const isSentinelPass = !password || password === '••••••••' || password === '__TRIMIX_KEEP__';
  const resolvedPass = isSentinelPass ? (existing?.password || '') : String(password);

  if (!resolvedUser || !resolvedPass) {
    throw new Error(`Ingresa usuario y contraseña de ${s.cfg.label} o inicia sesión directo tocando la ventana.`);
  }

  s.lastUsername = resolvedUser;

  if (s.platform === 'facebook') {
    saveBrandCredentials(s.brandId, {
      facebook: {
        email: resolvedUser,
        password: resolvedPass,
        ...(pageName !== undefined ? { pageName: String(pageName).trim() } : {})
      }
    });
  } else if (s.platform === 'instagram') {
    saveBrandCredentials(s.brandId, {
      instagram: { username: resolvedUser, password: resolvedPass, viaMetaSuite: false }
    });
  } else if (s.platform === 'tiktok') {
    saveBrandCredentials(s.brandId, {
      tiktok: { username: resolvedUser, password: resolvedPass }
    });
  }

  await dismissCookieBanner(s.page);

  const userLoc = s.page.locator(s.cfg.userSelector).first();
  const passLoc = s.page.locator(s.cfg.passSelector).first();
  if (await userLoc.isVisible().catch(() => false)) {
    await userLoc.fill(resolvedUser);
    if (await passLoc.isVisible().catch(() => false)) {
      await passLoc.fill(resolvedPass);
      const subBtn = s.page.locator(s.cfg.submitSelector).first();
      if (await subBtn.isVisible().catch(() => false)) {
        await subBtn.click().catch(() => {});
      } else {
        await passLoc.press('Enter').catch(() => {});
      }
      s.message = `Enviando acceso seguro a ${s.cfg.label}... Si pide código o verificación, complétalo en la ventana.`;
      await s.page.waitForTimeout(3200);
    }
  } else {
    s.message = 'Toca el campo de usuario/contraseña en la ventana para completar el acceso.';
  }

  return checkAndPersistConnection(s);
}

async function closeConnectSession(sessionId, ownerId) {
  const s = getOwnedSession(sessionId, ownerId);
  if (!s) return false;
  s.closing = true;
  clearTimeout(s.timer);
  activeSessions.delete(sessionId);
  await s.browser.close().catch(() => {});
  return true;
}

module.exports = {
  PLATFORM_CONFIGS,
  startConnectSession,
  getConnectSessionSnapshot,
  getConnectSessionFrame,
  interactClick,
  interactType,
  interactScroll,
  autoFillAndSubmit,
  closeConnectSession
};
