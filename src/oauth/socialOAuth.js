'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');
const {
  saveBrandOAuth,
  getDecryptedBrandCredentials,
  redactSecrets
} = require('../vault/cryptoVault');

const GRAPH_VERSION = 'v21.0';
const pkceVerifiers = new Map();

function getStateSecret() {
  return String(
    process.env.TRIMIX_OAUTH_STATE_SECRET ||
    process.env.TRIMIX_JWT_SECRET ||
    process.env.TRIMIX_VAULT_SECRET ||
    'trimix_oauth_state_secret_2026'
  );
}

function getEnvConfig(publicBaseUrl = '') {
  const base = String(publicBaseUrl || process.env.PUBLIC_BASE_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : 'http://localhost:3600')).replace(/\/+$/, '');
  const metaAppId = String(process.env.META_APP_ID || '').trim();
  const metaAppSecret = String(process.env.META_APP_SECRET || '').trim();
  const igAppId = String(process.env.INSTAGRAM_APP_ID || '').trim();
  const igAppSecret = String(process.env.INSTAGRAM_APP_SECRET || '').trim();
  const tiktokClientKey = String(process.env.TIKTOK_CLIENT_KEY || '').trim();
  const tiktokClientSecret = String(process.env.TIKTOK_CLIENT_SECRET || '').trim();

  return {
    base,
    metaAppId,
    metaAppSecret,
    metaRedirectUri: String(process.env.META_REDIRECT_URI || `${base}/api/oauth/facebook/callback`).trim(),
    metaViaIgRedirectUri: String(process.env.META_IG_REDIRECT_URI || `${base}/api/oauth/instagram/callback`).trim(),
    igAppId,
    igAppSecret,
    igRedirectUri: String(process.env.INSTAGRAM_REDIRECT_URI || `${base}/api/oauth/instagram/callback`).trim(),
    tiktokClientKey,
    tiktokClientSecret,
    tiktokRedirectUri: String(process.env.TIKTOK_REDIRECT_URI || `${base}/api/oauth/tiktok/callback`).trim()
  };
}

function getPublicOAuthConfig(publicBaseUrl = '') {
  const cfg = getEnvConfig(publicBaseUrl);
  const facebookEnabled = Boolean(cfg.metaAppId && cfg.metaAppSecret);
  const instagramDirectOAuth = Boolean(cfg.igAppId && cfg.igAppSecret);
  const instagramEnabled = Boolean(instagramDirectOAuth || facebookEnabled);
  const tiktokEnabled = Boolean(cfg.tiktokClientKey && cfg.tiktokClientSecret);
  const tiktokLive = Boolean(tiktokEnabled && String(process.env.TIKTOK_OAUTH_LIVE || '').toLowerCase() === 'true');
  return {
    facebookEnabled,
    instagramEnabled,
    instagramMode: instagramDirectOAuth ? 'instagram_login' : (facebookEnabled ? 'facebook_graph' : null),
    tiktokEnabled,
    tiktokLive,
    callbacks: {
      facebook: cfg.metaRedirectUri,
      instagram: instagramDirectOAuth ? cfg.igRedirectUri : cfg.metaViaIgRedirectUri,
      tiktok: cfg.tiktokRedirectUri,
      dataDeletion: `${cfg.base}/api/oauth/meta/data-deletion`
    }
  };
}

function signOAuthState(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, nonce: crypto.randomBytes(8).toString('hex'), exp: Date.now() + 15 * 60 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', getStateSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyOAuthState(stateToken) {
  const parts = String(stateToken || '').split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', getStateSecret()).update(data).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(25000), ...opts });
  const text = await res.text();
  let json = {};
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { ok: res.ok, status: res.status, data: json };
}

function buildOAuthStartUrl({ platform, brandId, ownerId, channel = 'web', publicBaseUrl = '', mode = '' }) {
  const cleanPlat = String(platform || '').toLowerCase().trim();
  const cfg = getEnvConfig(publicBaseUrl);

  if (!['facebook', 'instagram', 'tiktok'].includes(cleanPlat)) {
    throw new Error('Plataforma OAuth no soportada.');
  }

  if (cleanPlat === 'facebook') {
    if (!cfg.metaAppId || !cfg.metaAppSecret) {
      const err = new Error('Conexión oficial de Facebook requiere configurar META_APP_ID y META_APP_SECRET.');
      err.code = 'OAUTH_NOT_CONFIGURED';
      throw err;
    }
    const state = signOAuthState({ platform: 'facebook', provider: 'meta', brandId, ownerId, channel });
    const qs = new URLSearchParams({
      client_id: cfg.metaAppId,
      redirect_uri: cfg.metaRedirectUri,
      state,
      response_type: 'code',
      auth_type: 'rerequest',
      scope: 'pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish'
    });
    return `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${qs.toString()}`;
  }

  if (cleanPlat === 'instagram') {
    const preferMetaGraph = mode === 'facebook_graph' || !cfg.igAppId || !cfg.igAppSecret;
    if (!preferMetaGraph && cfg.igAppId && cfg.igAppSecret) {
      const state = signOAuthState({ platform: 'instagram', provider: 'instagram_login', brandId, ownerId, channel });
      const qs = new URLSearchParams({
        enable_fb_login: '0',
        force_authentication: '1',
        client_id: cfg.igAppId,
        redirect_uri: cfg.igRedirectUri,
        response_type: 'code',
        scope: 'instagram_business_basic,instagram_business_content_publish',
        state
      });
      return `https://www.instagram.com/oauth/authorize?${qs.toString()}`;
    }
    if (cfg.metaAppId && cfg.metaAppSecret) {
      const state = signOAuthState({ platform: 'instagram', provider: 'meta_ig', brandId, ownerId, channel });
      const qs = new URLSearchParams({
        client_id: cfg.metaAppId,
        redirect_uri: cfg.metaViaIgRedirectUri,
        state,
        response_type: 'code',
        auth_type: 'rerequest',
        scope: 'pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish'
      });
      return `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${qs.toString()}`;
    }
    const err = new Error('Conexión oficial de Instagram requiere configurar INSTAGRAM_APP_ID o META_APP_ID.');
    err.code = 'OAUTH_NOT_CONFIGURED';
    throw err;
  }

  if (!cfg.tiktokClientKey || !cfg.tiktokClientSecret) {
    const err = new Error('Conexión oficial de TikTok requiere configurar TIKTOK_CLIENT_KEY y TIKTOK_CLIENT_SECRET.');
    err.code = 'OAUTH_NOT_CONFIGURED';
    throw err;
  }
  const state = signOAuthState({ platform: 'tiktok', provider: 'tiktok', brandId, ownerId, channel });
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  pkceVerifiers.set(state, { verifier, exp: Date.now() + 15 * 60 * 1000 });

  const qs = new URLSearchParams({
    client_key: cfg.tiktokClientKey,
    scope: 'user.info.basic,video.publish,video.upload',
    response_type: 'code',
    redirect_uri: cfg.tiktokRedirectUri,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256'
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${qs.toString()}`;
}

function extractMetaGranularTargetIds(debugTokenData) {
  const granular = Array.isArray(debugTokenData?.granular_scopes) ? debugTokenData.granular_scopes : [];
  const pageIds = new Set();
  const igIds = new Set();
  for (const g of granular) {
    const scope = String(g?.scope || '').toLowerCase();
    const ids = Array.isArray(g?.target_ids) ? g.target_ids : [];
    for (const rawId of ids) {
      const id = String(rawId || '').trim();
      if (!id) continue;
      if (scope.startsWith('pages_')) pageIds.add(id);
      else if (scope.startsWith('instagram_')) igIds.add(id);
    }
  }
  return {
    pageIds: [...pageIds],
    igIds: [...igIds],
    grantedScopes: Array.isArray(debugTokenData?.scopes) ? debugTokenData.scopes : []
  };
}

async function fetchMetaPageDetailsById(pageId, userToken) {
  const fullFields = 'id,name,tasks,access_token,business{id,name},instagram_business_account{id,username,profile_picture_url},connected_instagram_account{id,username}';
  let res = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}?fields=${encodeURIComponent(fullFields)}&access_token=${encodeURIComponent(userToken)}`);
  if (!res.ok || res.data?.error) {
    res = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}?fields=id,name,tasks,access_token,instagram_business_account{id,username,profile_picture_url},connected_instagram_account{id,username}&access_token=${encodeURIComponent(userToken)}`);
  }
  if (!res.ok || res.data?.error) {
    res = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}?fields=id,name,access_token&access_token=${encodeURIComponent(userToken)}`);
  }
  if (!res.ok || res.data?.error || !res.data?.id) {
    return { page: null, error: res.data?.error?.message || `HTTP ${res.status}` };
  }
  const page = res.data;
  if (page.business?.id || page.business?.name) {
    page._portfolioId = String(page.business.id || '');
    page._portfolioName = String(page.business.name || '');
  }
  if (!page.instagram_business_account?.id && !page.connected_instagram_account?.id && page.access_token) {
    const igLookup = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(page.id)}?fields=${encodeURIComponent('instagram_business_account{id,username,profile_picture_url},connected_instagram_account{id,username}')}&access_token=${encodeURIComponent(page.access_token)}`);
    if (igLookup.ok && !igLookup.data?.error) {
      if (igLookup.data?.instagram_business_account) page.instagram_business_account = igLookup.data.instagram_business_account;
      if (igLookup.data?.connected_instagram_account) page.connected_instagram_account = igLookup.data.connected_instagram_account;
    }
  }
  return { page, error: null };
}

async function exchangeMetaCode({ code, redirectUri, cfg, includeInstagram = false }) {
  const qs = new URLSearchParams({
    client_id: cfg.metaAppId,
    client_secret: cfg.metaAppSecret,
    redirect_uri: redirectUri,
    code
  });
  const tokenRes = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token?${qs.toString()}`);
  if (!tokenRes.ok || !tokenRes.data?.access_token) {
    throw new Error(tokenRes.data?.error?.message || 'No se pudo obtener token de Meta.');
  }

  // Intercambiar a token de larga duración (60 días)
  const llQs = new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: cfg.metaAppId,
    client_secret: cfg.metaAppSecret,
    fb_exchange_token: tokenRes.data.access_token
  });
  const llRes = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token?${llQs.toString()}`);
  const userToken = llRes.data?.access_token || tokenRes.data.access_token;
  const expiresInSec = Number(llRes.data?.expires_in || tokenRes.data?.expires_in || 5184000);
  const expiresAt = new Date(Date.now() + expiresInSec * 1000).toISOString();

  const appAccessToken = `${cfg.metaAppId}|${cfg.metaAppSecret}`;
  const fullFields = 'id,name,tasks,access_token,business{id,name},instagram_business_account{id,username,profile_picture_url},connected_instagram_account{id,username}';
  const bizFields = 'id,name,owned_pages{id,name,tasks,access_token,instagram_business_account{id,username,profile_picture_url},connected_instagram_account{id,username}},client_pages{id,name,tasks,access_token,instagram_business_account{id,username,profile_picture_url},connected_instagram_account{id,username}}';

  const [meRes, firstAccRes, dbgRes, bizRes] = await Promise.all([
    fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/me?fields=id,name&access_token=${encodeURIComponent(userToken)}`),
    fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/me/accounts?fields=${encodeURIComponent(fullFields)}&limit=100&access_token=${encodeURIComponent(userToken)}`),
    fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/debug_token?input_token=${encodeURIComponent(userToken)}&access_token=${encodeURIComponent(appAccessToken)}`),
    fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/me/businesses?fields=${encodeURIComponent(bizFields)}&limit=50&access_token=${encodeURIComponent(userToken)}`).catch(() => ({ ok: false, data: {} }))
  ]);

  let accRes = firstAccRes;
  const accountsError = (!accRes.ok || accRes.data?.error) ? (accRes.data?.error?.message || `HTTP ${accRes.status}`) : null;
  if (!accRes.ok || accRes.data?.error) {
    accRes = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/me/accounts?fields=id,name,tasks,access_token,instagram_business_account{id,username,profile_picture_url},connected_instagram_account{id,username}&limit=100&access_token=${encodeURIComponent(userToken)}`);
  }
  if (!accRes.ok || accRes.data?.error) {
    accRes = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/me/accounts?fields=id,name,tasks,access_token&limit=100&access_token=${encodeURIComponent(userToken)}`);
  }

  const rawById = new Map();
  const addRawPage = (p, portfolioMeta = null) => {
    if (!p?.id) return;
    const pId = String(p.id);
    const portfolioId = String(portfolioMeta?.id || p._portfolioId || p.business?.id || '');
    const portfolioName = String(portfolioMeta?.name || p._portfolioName || p.business?.name || '');
    const prev = rawById.get(pId);
    if (!prev) {
      rawById.set(pId, {
        ...p,
        ...(portfolioId ? { _portfolioId: portfolioId } : {}),
        ...(portfolioName ? { _portfolioName: portfolioName } : {})
      });
    } else {
      rawById.set(pId, {
        ...prev,
        ...p,
        access_token: p.access_token || prev.access_token || '',
        instagram_business_account: p.instagram_business_account || prev.instagram_business_account,
        connected_instagram_account: p.connected_instagram_account || prev.connected_instagram_account,
        tasks: (Array.isArray(p.tasks) && p.tasks.length) ? p.tasks : prev.tasks,
        _portfolioId: portfolioId || prev._portfolioId || '',
        _portfolioName: portfolioName || prev._portfolioName || ''
      });
    }
  };

  const accountsData = Array.isArray(accRes.data?.data) ? accRes.data.data : [];
  for (const p of accountsData) addRawPage(p);

  // Paginación de /me/accounts (hasta 3 páginas adicionales) para cuentas con muchas páginas
  let nextAccUrl = accRes.data?.paging?.next || '';
  for (let hop = 0; hop < 3 && nextAccUrl; hop++) {
    const more = await fetchJson(nextAccUrl).catch(() => ({ ok: false, data: {} }));
    const moreList = Array.isArray(more.data?.data) ? more.data.data : [];
    for (const p of moreList) addRawPage(p);
    nextAccUrl = more.data?.paging?.next || '';
  }

  const granular = extractMetaGranularTargetIds(dbgRes.data?.data);
  const resolvedVia = [];
  if (accountsData.length) resolvedVia.push('me_accounts');
  const pageFetchErrors = [];

  // Consultar SIEMPRE portafolios de negocio (/me/businesses -> owned_pages + client_pages)
  // aunque /me/accounts ya haya devuelto páginas, para no perder páginas alojadas en portafolios comerciales.
  const businesses = Array.isArray(bizRes?.data?.data) ? bizRes.data.data : [];
  let addedBiz = 0;
  for (const biz of businesses) {
    const meta = { id: String(biz.id || ''), name: String(biz.name || '') };
    for (const p of [...(biz.owned_pages?.data || []), ...(biz.client_pages?.data || [])]) {
      addRawPage(p, meta);
      addedBiz += 1;
    }
  }
  if (addedBiz > 0) resolvedVia.push('me_businesses');

  // Fallback crítico para Facebook Login for Business:
  // En Business Portfolios / New Pages Experience, debug_token.granular_scopes entrega los target_ids exactos
  // de todas las páginas autorizadas incluso si /me/accounts o /me/businesses no las incluyó.
  const missingGranularPageIds = granular.pageIds.filter((pid) => !rawById.has(pid));
  if (missingGranularPageIds.length) {
    const fetched = await Promise.all(
      missingGranularPageIds.slice(0, 40).map((pid) => fetchMetaPageDetailsById(pid, userToken))
    );
    let addedFromGranular = 0;
    for (const item of fetched) {
      if (item.page) {
        addRawPage(item.page);
        addedFromGranular += 1;
      } else if (item.error) {
        pageFetchErrors.push(item.error);
      }
    }
    if (addedFromGranular > 0) resolvedVia.push('debug_token_granular');
  }

  // Completar datos de Instagram con token de Página si faltó instagram_business_account
  const rawPages = [...rawById.values()];
  await Promise.all(
    rawPages.map(async (p) => {
      if (!p.instagram_business_account?.id && !p.connected_instagram_account?.id && p.access_token) {
        const igLookup = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(p.id)}?fields=${encodeURIComponent('instagram_business_account{id,username,profile_picture_url},connected_instagram_account{id,username}')}&access_token=${encodeURIComponent(p.access_token)}`);
        if (igLookup.ok && !igLookup.data?.error) {
          if (igLookup.data?.instagram_business_account) p.instagram_business_account = igLookup.data.instagram_business_account;
          if (igLookup.data?.connected_instagram_account) p.connected_instagram_account = igLookup.data.connected_instagram_account;
        }
      }
    })
  );

  // Resolver cuentas Instagram autorizadas por granular_scopes (por si no vinieron anidadas en la Página)
  const standaloneIgAccounts = [];
  if (includeInstagram && granular.igIds.length) {
    const igLookups = await Promise.all(
      granular.igIds.slice(0, 15).map(async (igId) => {
        const r = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(igId)}?fields=id,username,name,profile_picture_url&access_token=${encodeURIComponent(userToken)}`);
        return (r.ok && r.data?.id) ? r.data : null;
      })
    );
    for (const igAcc of igLookups) {
      if (igAcc?.id) standaloneIgAccounts.push(igAcc);
    }
  }

  const pages = rawPages.map((p) => {
    const tasks = Array.isArray(p.tasks) ? p.tasks : [];
    const canCreateContent = Boolean(p.access_token) && (!tasks.length || tasks.includes('CREATE_CONTENT') || tasks.includes('MANAGE'));
    const igObj = p.instagram_business_account?.id ? p.instagram_business_account : (p.connected_instagram_account?.id ? p.connected_instagram_account : null);
    const hasInstagram = Boolean(igObj?.id);
    const igUsername = igObj?.username ? `@${igObj.username.replace(/^@/, '')}` : '';
    let statusCode = 'no_permission';
    let statusReason = 'No sirve: sin permisos CREATE_CONTENT/MANAGE ni token de publicación.';
    if (canCreateContent && hasInstagram) {
      statusCode = 'ready_both';
      statusReason = `Sirve completo (Facebook + Instagram ${igUsername || igObj.id})`;
    } else if (canCreateContent) {
      statusCode = 'fb_only';
      statusReason = 'Sirve solo para Facebook (sin Instagram Profesional vinculado)';
    }
    return {
      id: String(p.id),
      name: String(p.name || 'Página sin nombre'),
      portfolioId: String(p._portfolioId || p.business?.id || ''),
      portfolioName: String(p._portfolioName || p.business?.name || ''),
      tasks,
      accessToken: p.access_token || '',
      igAccountId: igObj?.id ? String(igObj.id) : null,
      igUsername,
      canCreateContent,
      eligible: canCreateContent,
      statusCode,
      statusReason
    };
  });

  const primary = pages.find((p) => p.statusCode === 'ready_both')
    || pages.find((p) => p.statusCode === 'fb_only')
    || pages[0]
    || null;
  return {
    userId: meRes.data?.id || '',
    userName: meRes.data?.name || 'Cuenta Meta',
    userAccessToken: userToken,
    expiresAt,
    pages,
    primary,
    standaloneIgAccounts,
    diagnostics: {
      accountsCount: accountsData.length,
      accountsError,
      grantedScopes: granular.grantedScopes,
      granularPageIdsCount: granular.pageIds.length,
      granularIgIdsCount: granular.igIds.length,
      resolvedVia,
      pageFetchErrors: pageFetchErrors.slice(0, 3)
    }
  };
}

async function handleOAuthCallback({ platform, query = {}, publicBaseUrl = '' }) {
  if (query.error || query.error_description) {
    throw new Error(query.error_description || query.error_reason || query.error || 'Autorización cancelada por el usuario.');
  }
  const stateData = verifyOAuthState(query.state);
  if (!stateData) throw new Error('Sesión de autorización expirada o inválida. Vuelve a intentarlo.');
  const code = String(query.code || '').trim();
  if (!code) throw new Error('No se recibió código de autorización.');

  const cfg = getEnvConfig(publicBaseUrl);
  const { brandId, channel, provider } = stateData;

  if (provider === 'meta' || provider === 'meta_ig') {
    const redirectUri = provider === 'meta_ig' ? cfg.metaViaIgRedirectUri : cfg.metaRedirectUri;
    const meta = await exchangeMetaCode({ code, redirectUri, cfg, includeInstagram: true });

    let summary = saveBrandOAuth(brandId, 'facebook', {
      userId: meta.userId,
      userName: meta.userName,
      userAccessToken: meta.userAccessToken,
      pageId: meta.primary?.id || '',
      pageName: meta.primary?.name || '',
      portfolioId: meta.primary?.portfolioId || '',
      portfolioName: meta.primary?.portfolioName || '',
      pageAccessToken: meta.primary?.canCreateContent ? (meta.primary?.accessToken || '') : '',
      pages: meta.pages,
      diagnostics: meta.diagnostics || null,
      expiresAt: meta.expiresAt
    });

    if (meta.primary?.canCreateContent && meta.primary?.igAccountId) {
      summary = saveBrandOAuth(brandId, 'instagram', {
        mode: 'facebook_graph',
        accessToken: meta.primary.accessToken,
        igUserId: meta.primary.igAccountId,
        username: meta.primary.igUsername,
        pageId: meta.primary.id,
        pageName: meta.primary.name,
        expiresAt: meta.expiresAt
      });
    } else if (meta.standaloneIgAccounts?.length) {
      const ig = meta.standaloneIgAccounts[0];
      summary = saveBrandOAuth(brandId, 'instagram', {
        mode: 'facebook_graph',
        accessToken: meta.userAccessToken,
        igUserId: String(ig.id),
        username: ig.username ? `@${String(ig.username).replace(/^@/, '')}` : '',
        pageId: meta.primary?.id || '',
        pageName: meta.primary?.name || '',
        expiresAt: meta.expiresAt
      });
    } else {
      summary = saveBrandOAuth(brandId, 'instagram', null);
    }

    const label = meta.primary?.igUsername || meta.primary?.name || meta.userName;
    return { ok: true, platform, brandId, channel, summary, accountLabel: label };
  }

  if (provider === 'instagram_login') {
    const form = new URLSearchParams({
      client_id: cfg.igAppId,
      client_secret: cfg.igAppSecret,
      grant_type: 'authorization_code',
      redirect_uri: cfg.igRedirectUri,
      code
    });
    const tokRes = await fetchJson('https://api.instagram.com/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString()
    });
    if (!tokRes.ok || !tokRes.data?.access_token) {
      throw new Error(tokRes.data?.error_message || 'No se pudo autorizar con Instagram.');
    }

    let accessToken = tokRes.data.access_token;
    let expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();

    const llQs = new URLSearchParams({
      grant_type: 'ig_exchange_token',
      client_secret: cfg.igAppSecret,
      access_token: accessToken
    });
    const llRes = await fetchJson(`https://graph.instagram.com/access_token?${llQs.toString()}`);
    if (llRes.ok && llRes.data?.access_token) {
      accessToken = llRes.data.access_token;
      expiresAt = new Date(Date.now() + Number(llRes.data.expires_in || 5184000) * 1000).toISOString();
    }

    const meRes = await fetchJson(`https://graph.instagram.com/${GRAPH_VERSION}/me?fields=user_id,username&access_token=${encodeURIComponent(accessToken)}`);
    const igUserId = String(meRes.data?.user_id || tokRes.data?.user_id || '').trim();
    const username = meRes.data?.username ? `@${String(meRes.data.username).replace(/^@/, '')}` : '';

    const summary = saveBrandOAuth(brandId, 'instagram', {
      mode: 'instagram_login',
      accessToken,
      igUserId,
      username,
      expiresAt
    });
    return { ok: true, platform: 'instagram', brandId, channel, summary, accountLabel: username || 'Instagram' };
  }

  if (provider === 'tiktok') {
    const pkce = pkceVerifiers.get(query.state);
    pkceVerifiers.delete(query.state);
    const form = new URLSearchParams({
      client_key: cfg.tiktokClientKey,
      client_secret: cfg.tiktokClientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: cfg.tiktokRedirectUri,
      ...(pkce?.verifier ? { code_verifier: pkce.verifier } : {})
    });
    const tokRes = await fetchJson('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString()
    });
    if (!tokRes.ok || !tokRes.data?.access_token) {
      throw new Error(tokRes.data?.error_description || 'No se pudo autorizar con TikTok.');
    }

    const accessToken = tokRes.data.access_token;
    const refreshToken = tokRes.data.refresh_token || '';
    const openId = tokRes.data.open_id || '';
    const expiresAt = new Date(Date.now() + Number(tokRes.data.expires_in || 86400) * 1000).toISOString();

    const userRes = await fetchJson('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    const displayName = userRes.data?.data?.user?.display_name || 'TikTok';

    const summary = saveBrandOAuth(brandId, 'tiktok', {
      accessToken,
      refreshToken,
      openId,
      displayName,
      username: displayName,
      expiresAt
    });
    return { ok: true, platform: 'tiktok', brandId, channel, summary, accountLabel: displayName };
  }

  throw new Error('Proveedor OAuth desconocido.');
}

async function ensureValidTikTokAccessToken(brandId, publicBaseUrl = '') {
  const creds = getDecryptedBrandCredentials(brandId);
  const oTk = creds?.oauth?.tiktok;
  if (!oTk?.accessToken) return null;
  const expMs = oTk.expiresAt ? Date.parse(oTk.expiresAt) : 0;
  if (!expMs || expMs - Date.now() > 10 * 60 * 1000 || !oTk.refreshToken) {
    return oTk.accessToken;
  }

  const cfg = getEnvConfig(publicBaseUrl);
  if (!cfg.tiktokClientKey || !cfg.tiktokClientSecret) return oTk.accessToken;

  const form = new URLSearchParams({
    client_key: cfg.tiktokClientKey,
    client_secret: cfg.tiktokClientSecret,
    grant_type: 'refresh_token',
    refresh_token: oTk.refreshToken
  });
  const res = await fetchJson('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString()
  });
  if (res.ok && res.data?.access_token) {
    saveBrandOAuth(brandId, 'tiktok', {
      accessToken: res.data.access_token,
      refreshToken: res.data.refresh_token || oTk.refreshToken,
      expiresAt: new Date(Date.now() + Number(res.data.expires_in || 86400) * 1000).toISOString()
    });
    return res.data.access_token;
  }
  return oTk.accessToken;
}

async function verifyOAuthConnection({ brandId, platform, publicBaseUrl = '' }) {
  const creds = getDecryptedBrandCredentials(brandId);
  const o = creds?.oauth || {};
  if (platform === 'facebook' && (o.facebook?.pageAccessToken || o.facebook?.userAccessToken)) {
    const token = o.facebook.pageAccessToken || o.facebook.userAccessToken;
    const r = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/me?fields=id,name&access_token=${encodeURIComponent(token)}`);
    if (!r.ok || r.data?.error) return { ok: false, message: redactSecrets(r.data?.error?.message || 'Token de Facebook vencido. Reconecta con 1 clic.', brandId) };
    return { ok: true, mode: 'oauth', account: r.data.name || o.facebook.pageName };
  }
  if (platform === 'instagram' && o.instagram?.accessToken && o.instagram?.igUserId) {
    const isIgLogin = o.instagram.mode === 'instagram_login';
    const host = isIgLogin ? 'https://graph.instagram.com' : 'https://graph.facebook.com';
    const url = isIgLogin
      ? `${host}/${GRAPH_VERSION}/me?fields=user_id,username&access_token=${encodeURIComponent(o.instagram.accessToken)}`
      : `${host}/${GRAPH_VERSION}/${encodeURIComponent(o.instagram.igUserId)}?fields=id,username&access_token=${encodeURIComponent(o.instagram.accessToken)}`;
    const r = await fetchJson(url);
    if (!r.ok || r.data?.error) return { ok: false, message: redactSecrets(r.data?.error?.message || 'Sesión OAuth de Instagram vencida. Reconecta con 1 clic.', brandId) };
    return { ok: true, mode: 'oauth', account: r.data.username || o.instagram.username };
  }
  if (platform === 'tiktok' && o.tiktok?.accessToken) {
    const tok = await ensureValidTikTokAccessToken(brandId, publicBaseUrl);
    const r = await fetchJson('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name', {
      headers: { Authorization: `Bearer ${tok}` }
    });
    if (!r.ok || r.data?.error?.code && r.data.error.code !== 'ok') {
      return { ok: false, message: redactSecrets(r.data?.error?.message || 'Sesión OAuth de TikTok vencida. Reconecta con 1 clic.', brandId) };
    }
    return { ok: true, mode: 'oauth', account: r.data?.data?.user?.display_name || o.tiktok.displayName };
  }
  return null;
}

async function waitForIgContainerReady({ host, containerId, accessToken, maxWaitMs = 95000 }) {
  const started = Date.now();
  while (Date.now() - started < maxWaitMs) {
    const st = await fetchJson(`${host}/${GRAPH_VERSION}/${encodeURIComponent(containerId)}?fields=status_code,status&access_token=${encodeURIComponent(accessToken)}`);
    const code = String(st.data?.status_code || '').toUpperCase();
    if (code === 'FINISHED' || code === 'PUBLISHED') return true;
    if (code === 'ERROR' || code === 'EXPIRED') {
      throw new Error(`Instagram rechazó el medio (${st.data?.status || code}).`);
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error('Instagram tardó demasiado procesando el medio.');
}

async function publishInstagramMediaItem({ oIg, params, log }) {
  const isIgLogin = oIg.mode === 'instagram_login';
  const host = isIgLogin ? 'https://graph.instagram.com' : 'https://graph.facebook.com';
  const igId = oIg.igUserId;

  const createRes = await fetchJson(`${host}/${GRAPH_VERSION}/${encodeURIComponent(igId)}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...params, access_token: oIg.accessToken })
  });
  if (!createRes.ok || !createRes.data?.id) {
    throw new Error(createRes.data?.error?.message || 'No se pudo preparar publicación en Instagram API.');
  }

  await waitForIgContainerReady({ host, containerId: createRes.data.id, accessToken: oIg.accessToken });

  const pubRes = await fetchJson(`${host}/${GRAPH_VERSION}/${encodeURIComponent(igId)}/media_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ creation_id: createRes.data.id, access_token: oIg.accessToken })
  });
  if (!pubRes.ok || !pubRes.data?.id) {
    throw new Error(pubRes.data?.error?.message || 'Error al publicar en Instagram API.');
  }
  if (log) log(`Publicado oficialmente en Instagram (${pubRes.data.id}).`);
  return pubRes.data.id;
}

/**
 * Publica Historias + Reel MP4 o Post Foto vía Meta/Instagram Graph API oficial.
 */
async function publishMetaViaOfficialOAuth({ brandId, manifest, publicBaseUrl, targets = [], publishMatrix = null, log = () => {} }) {
  const creds = getDecryptedBrandCredentials(brandId);
  const oFb = creds?.oauth?.facebook;
  const oIg = creds?.oauth?.instagram;
  const base = String(publicBaseUrl || '').replace(/\/+$/, '');
  if (!base || !/^https:\/\//i.test(base)) {
    throw new Error('La publicación oficial por API requiere PUBLIC_BASE_URL con HTTPS público.');
  }

  const igPlan = publishMatrix?.instagram || { enabled: targets.includes('instagram'), stories: true, feedPost: true, reel: true };
  const fbPlan = publishMatrix?.facebook || { enabled: targets.includes('facebook'), stories: true, feedPost: true, reel: true };
  const doIg = targets.includes('instagram') && igPlan.enabled !== false && Boolean(oIg?.accessToken && oIg?.igUserId);
  const doFb = targets.includes('facebook') && fbPlan.enabled !== false && Boolean(oFb?.pageId && oFb?.pageAccessToken);

  let storiesPublished = 0;
  let feedPublished = false;
  let feedType = null;
  const details = { instagram: null, facebook: null };

  if (doIg) {
    let igStories = 0;
    const totalStories = (manifest.stories || []).length;
    if (igPlan.stories !== false) {
      for (const s of manifest.stories || []) {
        log(`Publicando Historia ${s.index}/${totalStories} en Instagram (OAuth oficial)...`);
        const mediaUrl = `${base}/api/batches/${manifest.batchId}/${s.fileName}`;
        await publishInstagramMediaItem({
          oIg,
          params: { media_type: 'STORIES', image_url: mediaUrl },
          log
        });
        storiesPublished += 1;
        igStories += 1;
      }
    } else {
      log('Instagram: Historias omitidas según selección de publicación.');
    }

    let igPostId = null;
    let igReelId = null;
    if (igPlan.feedPost !== false && manifest.feedFlyer?.fileName && fs.existsSync(manifest.feedFlyer.path)) {
      log('Publicando Post Cuadrado 1:1 en Feed Instagram (OAuth oficial)...');
      igPostId = await publishInstagramMediaItem({
        oIg,
        params: {
          image_url: `${base}/api/batches/${manifest.batchId}/${manifest.feedFlyer.fileName}`,
          caption: (manifest.caption || '').slice(0, 2200)
        },
        log
      });
      feedPublished = true;
      feedType = 'feed_photo';
    }
    if (igPlan.reel !== false && manifest.feedReel?.fileName && fs.existsSync(manifest.feedReel.path)) {
      log('Publicando Video Reel MP4 en Instagram (OAuth oficial)...');
      igReelId = await publishInstagramMediaItem({
        oIg,
        params: {
          media_type: 'REELS',
          video_url: `${base}/api/batches/${manifest.batchId}/${manifest.feedReel.fileName}`,
          caption: (manifest.caption || '').slice(0, 2200),
          share_to_feed: true
        },
        log
      });
      feedPublished = true;
      feedType = igPostId ? 'square_post_and_reel' : 'reel_video';
    }
    details.instagram = {
      username: oIg.username || oIg.igUserId,
      storiesPublished: igStories,
      postId: igPostId,
      reelId: igReelId,
      mediaId: igReelId || igPostId
    };
  }

  if (doFb) {
    const pageId = oFb.pageId;
    const pTok = oFb.pageAccessToken;
    let fbStories = 0;
    let fbStoryError = null;

    const totalFbStories = (manifest.stories || []).length;
    if (fbPlan.stories !== false) {
      for (const s of manifest.stories || []) {
        log(`Publicando Historia ${s.index}/${totalFbStories} en Página Facebook (OAuth oficial)...`);
        const up = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: `${base}/api/batches/${manifest.batchId}/${s.fileName}`,
            published: false,
            access_token: pTok
          })
        });
        if (!up.ok || !up.data?.id) {
          fbStoryError = up.data?.error?.message || `HTTP ${up.status}`;
          log(`Aviso Historia FB ${s.index}/${totalFbStories}: ${fbStoryError}`);
          continue;
        }
        const stRes = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photo_stories`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ photo_id: up.data.id, access_token: pTok })
        });
        if (stRes.ok && (stRes.data?.success || stRes.data?.post_id || stRes.data?.id)) {
          storiesPublished += 1;
          fbStories += 1;
        } else {
          fbStoryError = stRes.data?.error?.message || `photo_stories HTTP ${stRes.status}`;
          log(`Aviso Historia FB ${s.index}/${totalFbStories}: ${fbStoryError}`);
        }
      }
    } else {
      log('Facebook: Historias omitidas según selección de publicación.');
    }

    let fbPostId = null;
    let fbReelId = null;
    if (fbPlan.feedPost !== false && manifest.feedFlyer?.fileName && fs.existsSync(manifest.feedFlyer.path)) {
      log('Publicando Post Cuadrado 1:1 en Página Facebook (OAuth oficial)...');
      const pRes = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: `${base}/api/batches/${manifest.batchId}/${manifest.feedFlyer.fileName}`,
          message: (manifest.caption || '').slice(0, 2200),
          published: true,
          access_token: pTok
        })
      });
      if (!pRes.ok || !pRes.data?.id) {
        throw new Error(pRes.data?.error?.message || 'Error publicando foto en Página Facebook.');
      }
      fbPostId = pRes.data.post_id || pRes.data.id;
      feedPublished = true;
      feedType = feedType || 'feed_photo';
      log(`Post cuadrado publicado en Página Facebook (ID: ${fbPostId}).`);
    }
    if (fbPlan.reel !== false && manifest.feedReel?.fileName && fs.existsSync(manifest.feedReel.path)) {
      log('Publicando Video Reel MP4 en Página Facebook (OAuth oficial)...');
      const vRes = await fetchJson(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/videos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          file_url: `${base}/api/batches/${manifest.batchId}/${manifest.feedReel.fileName}`,
          description: (manifest.caption || '').slice(0, 2200),
          published: true,
          access_token: pTok
        })
      });
      if (!vRes.ok || !vRes.data?.id) {
        throw new Error(vRes.data?.error?.message || 'Error publicando video en Página Facebook.');
      }
      fbReelId = vRes.data.id;
      feedPublished = true;
      feedType = fbPostId ? 'square_post_and_reel' : 'reel_video';
      log(`Video Reel publicado en Página Facebook (ID: ${fbReelId}).`);
    }
    details.facebook = { pageId, pageName: oFb.pageName, storiesPublished: fbStories, storyError: fbStoryError, postId: fbPostId, reelId: fbReelId };
  }

  return { ok: true, oauth: true, storiesPublished, feedPublished, feedType, details };
}

/**
 * Publica Video Reel MP4 o Flyer Foto vía TikTok Content Posting API oficial.
 */
async function publishTikTokViaOfficialOAuth({ brandId, manifest, publicBaseUrl, log = () => {} }) {
  const accessToken = await ensureValidTikTokAccessToken(brandId, publicBaseUrl);
  if (!accessToken) throw new Error('TikTok OAuth no está conectado.');

  if (manifest.feedReel?.path && fs.existsSync(manifest.feedReel.path)) {
    const stat = fs.statSync(manifest.feedReel.path);
    const buf = fs.readFileSync(manifest.feedReel.path);
    log('Subiendo Video Reel MP4 a TikTok (OAuth oficial)...');

    const tryInitVideo = async (privacy) => fetchJson('https://open.tiktokapis.com/v2/post/publish/video/init/', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8'
      },
      body: JSON.stringify({
        post_info: {
          title: (manifest.caption || 'Trimix').slice(0, 150),
          privacy_level: privacy,
          disable_duet: false,
          disable_comment: false,
          disable_stitch: false
        },
        source_info: {
          source: 'FILE_UPLOAD',
          video_size: stat.size,
          chunk_size: stat.size,
          total_chunk_count: 1
        }
      })
    });

    const preferredPrivacy = String(process.env.TIKTOK_PRIVACY_LEVEL || 'PUBLIC_TO_EVERYONE').trim();
    let initRes = await tryInitVideo(preferredPrivacy);
    if ((!initRes.ok || !initRes.data?.data?.upload_url) && preferredPrivacy !== 'SELF_ONLY' && /unaudited|privacy/i.test(JSON.stringify(initRes.data || ''))) {
      initRes = await tryInitVideo('SELF_ONLY');
    }
    const uploadUrl = initRes.data?.data?.upload_url;
    if (!initRes.ok || !uploadUrl) {
      throw new Error(initRes.data?.error?.message || 'TikTok API no autorizó la subida de video.');
    }

    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(stat.size),
        'Content-Range': `bytes 0-${stat.size - 1}/${stat.size}`
      },
      body: buf,
      signal: AbortSignal.timeout(45000)
    });
    if (!putRes.ok) throw new Error(`Error transfiriendo video a TikTok (${putRes.status}).`);
    log('Video publicado en TikTok mediante API oficial.');
    return { ok: true, oauth: true, publishId: initRes.data?.data?.publish_id || null };
  }

  const base = String(publicBaseUrl || '').replace(/\/+$/, '');
  if (manifest.feedFlyer?.fileName && /^https:\/\//i.test(base)) {
    log('Publicando Flyer Foto en TikTok (OAuth oficial)...');
    const tryInitPhoto = async (privacy) => fetchJson('https://open.tiktokapis.com/v2/post/publish/content/init/', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        post_info: {
          title: (manifest.caption || 'Trimix').slice(0, 90),
          description: (manifest.caption || '').slice(0, 2000),
          privacy_level: privacy
        },
        source_info: {
          source: 'PULL_FROM_URL',
          photo_cover_index: 0,
          photo_images: [`${base}/api/batches/${manifest.batchId}/${manifest.feedFlyer.fileName}`]
        },
        post_mode: 'DIRECT_POST',
        media_type: 'PHOTO'
      })
    });
    const preferredPrivacy = String(process.env.TIKTOK_PRIVACY_LEVEL || 'PUBLIC_TO_EVERYONE').trim();
    let photoRes = await tryInitPhoto(preferredPrivacy);
    if ((!photoRes.ok || (photoRes.data?.error?.code && photoRes.data.error.code !== 'ok')) && preferredPrivacy !== 'SELF_ONLY' && /unaudited|privacy/i.test(JSON.stringify(photoRes.data || ''))) {
      photoRes = await tryInitPhoto('SELF_ONLY');
    }
    if (!photoRes.ok || (photoRes.data?.error?.code && photoRes.data.error.code !== 'ok')) {
      throw new Error(photoRes.data?.error?.message || 'TikTok API no pudo publicar la imagen.');
    }
    return { ok: true, oauth: true, publishId: photoRes.data?.data?.publish_id || null };
  }

  throw new Error('Se requiere Video Reel MP4 o URL pública HTTPS para publicar en TikTok.');
}

function parseMetaSignedRequest(signedRequest, appSecret) {
  const parts = String(signedRequest || '').split('.');
  if (parts.length !== 2) return null;
  const [encodedSig, payload] = parts;
  if (appSecret) {
    const expected = crypto.createHmac('sha256', appSecret).update(payload).digest('base64url');
    const a = Buffer.from(encodedSig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  }
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

module.exports = {
  getPublicOAuthConfig,
  signOAuthState,
  verifyOAuthState,
  extractMetaGranularTargetIds,
  buildOAuthStartUrl,
  handleOAuthCallback,
  verifyOAuthConnection,
  publishMetaViaOfficialOAuth,
  publishTikTokViaOfficialOAuth,
  parseMetaSignedRequest
};
