'use strict';

const crypto = require('node:crypto');

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v22.0';

const AD_OBJECTIVES = [
  { id: 'OUTCOME_TRAFFIC', label: 'Tráfico al sitio web / WhatsApp', desc: 'Lleva personas interesadas directo a tu web o chat.' },
  { id: 'OUTCOME_ENGAGEMENT', label: 'Mensajes e interacción', desc: 'Genera conversaciones en Messenger, Instagram DM o WhatsApp.' },
  { id: 'OUTCOME_AWARENESS', label: 'Alcance y reconocimiento', desc: 'Muestra tu marca y ofertas al máximo de personas en tu zona.' },
  { id: 'OUTCOME_LEADS', label: 'Clientes potenciales (Leads)', desc: 'Capta consultas calificadas interesadas en tus productos.' }
];

function getAdsMetaAppConfig(publicBaseUrl = '') {
  const base = String(publicBaseUrl || process.env.PUBLIC_BASE_URL || 'https://trimix-production.up.railway.app').replace(/\/+$/, '');
  const appId = String(process.env.META_ADS_APP_ID || process.env.META_APP_ID || '').trim();
  const appSecret = String(process.env.META_ADS_APP_SECRET || process.env.META_APP_SECRET || '').trim();
  const configId = String(process.env.META_ADS_CONFIG_ID || process.env.META_LOGIN_CONFIG_ID || '').trim();
  return {
    appId,
    appSecret,
    configId,
    configured: Boolean(appId && appSecret),
    redirectUri: `${base}/api/oauth/facebook/callback`,
    beta: true
  };
}

function sanitizeLocalAd(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || `ad_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`).trim();
  const status = ['ACTIVE', 'PAUSED', 'ARCHIVED'].includes(String(raw.status || '').toUpperCase())
    ? String(raw.status).toUpperCase()
    : 'PAUSED';
  const objValid = AD_OBJECTIVES.some((o) => o.id === raw.objective) ? raw.objective : 'OUTCOME_TRAFFIC';
  const dailyBudgetClp = Math.max(1000, Math.min(5000000, Math.round(Number(raw.dailyBudgetClp || 5000))));
  const durationDays = Math.max(1, Math.min(90, Math.round(Number(raw.durationDays || 7))));
  return {
    id,
    metaAdId: String(raw.metaAdId || '').trim(),
    metaCampaignId: String(raw.metaCampaignId || '').trim(),
    metaAdSetId: String(raw.metaAdSetId || '').trim(),
    name: String(raw.name || 'Campaña sin título').trim().slice(0, 120),
    objective: objValid,
    status,
    effectiveStatus: String(raw.effectiveStatus || status).toUpperCase(),
    dailyBudgetClp,
    durationDays,
    currency: String(raw.currency || 'CLP').toUpperCase().slice(0, 6),
    headline: String(raw.headline || '').trim().slice(0, 120),
    primaryText: String(raw.primaryText || '').trim().slice(0, 600),
    destinationUrl: String(raw.destinationUrl || '').trim().slice(0, 300),
    callToAction: String(raw.callToAction || 'LEARN_MORE').trim().slice(0, 40),
    source: raw.source === 'meta' ? 'meta' : 'local',
    insights: {
      impressions: Math.max(0, Number(raw.insights?.impressions || 0)),
      reach: Math.max(0, Number(raw.insights?.reach || 0)),
      clicks: Math.max(0, Number(raw.insights?.clicks || 0)),
      spend: Math.max(0, Number(raw.insights?.spend || 0))
    },
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString()
  };
}

function sanitizeAdsConfig(raw = {}) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  return {
    adAccountId: String(src.adAccountId || '').trim().slice(0, 64),
    adAccountName: String(src.adAccountName || '').trim().slice(0, 120),
    currency: String(src.currency || 'CLP').trim().slice(0, 8),
    disconnected: Boolean(src.disconnected),
    lastSyncedAt: src.lastSyncedAt || null,
    lastError: String(src.lastError || '').slice(0, 260),
    localAds: Array.isArray(src.localAds)
      ? src.localAds.map(sanitizeLocalAd).filter(Boolean).slice(0, 50)
      : []
  };
}

function buildAdsOAuthUrl({ brandId, ownerId, channel = 'web', publicBaseUrl = '', signStateFn }) {
  const cfg = getAdsMetaAppConfig(publicBaseUrl);
  if (!cfg.appId || !cfg.appSecret) {
    const err = new Error('META_APP_ID y META_APP_SECRET deben estar configurados para conectar Meta Ads.');
    err.code = 'OAUTH_NOT_CONFIGURED';
    throw err;
  }
  const state = signStateFn({ platform: 'facebook', provider: 'meta', brandId, ownerId, channel, ads: true });
  const qs = new URLSearchParams({
    client_id: cfg.appId,
    redirect_uri: cfg.redirectUri,
    state,
    response_type: 'code',
    auth_type: 'rerequest'
  });
  if (cfg.configId) {
    qs.set('config_id', cfg.configId);
  } else {
    qs.set('scope', [
      'pages_show_list',
      'pages_read_engagement',
      'ads_read',
      'ads_management',
      'business_management'
    ].join(','));
  }
  return `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${qs.toString()}`;
}

async function fetchMetaAdAccounts({ userAccessToken, fetchImpl = fetch }) {
  if (!userAccessToken) return { ok: false, accounts: [], error: 'Conecta tu cuenta Meta por OAuth primero.' };
  try {
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/me/adaccounts?fields=id,account_id,name,currency,account_status,business{id,name}&limit=40&access_token=${encodeURIComponent(userAccessToken)}`;
    const res = await fetchImpl(url);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) {
      return {
        ok: false,
        accounts: [],
        error: data?.error?.message || `Meta Ads HTTP ${res.status} (requiere permiso ads_read/ads_management).`
      };
    }
    const accounts = (Array.isArray(data?.data) ? data.data : []).map((a) => ({
      id: String(a.id || `act_${a.account_id || ''}`),
      accountId: String(a.account_id || String(a.id || '').replace(/^act_/, '')),
      name: String(a.name || `Cuenta ${a.account_id || ''}`),
      currency: String(a.currency || 'CLP'),
      status: Number(a.account_status || 1),
      portfolioName: String(a.business?.name || '')
    }));
    return { ok: true, accounts, error: '' };
  } catch (err) {
    return { ok: false, accounts: [], error: err.message };
  }
}

async function fetchMetaPageAds({ userAccessToken, adAccountId, pageId = '', fetchImpl = fetch }) {
  if (!userAccessToken || !adAccountId) {
    return { ok: false, ads: [], error: '' };
  }
  const cleanAct = String(adAccountId).startsWith('act_') ? String(adAccountId) : `act_${adAccountId}`;
  const fields = 'id,name,status,effective_status,campaign_id,campaign{id,name,objective,daily_budget,status},adset_id,adset{id,name,daily_budget},creative{id,title,body,object_story_spec},insights.date_preset(last_30d){impressions,reach,clicks,spend},created_time,updated_time';
  try {
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(cleanAct)}/ads?fields=${encodeURIComponent(fields)}&limit=50&access_token=${encodeURIComponent(userAccessToken)}`;
    const res = await fetchImpl(url);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) {
      return {
        ok: false,
        ads: [],
        error: data?.error?.message || `Meta Ads HTTP ${res.status}`
      };
    }
    const rawList = Array.isArray(data?.data) ? data.data : [];
    const mapped = rawList
      .filter((ad) => {
        if (!pageId) return true;
        const specPageId = String(ad?.creative?.object_story_spec?.page_id || '').trim();
        return !specPageId || specPageId === String(pageId).trim();
      })
      .map((ad) => {
        const ins = Array.isArray(ad?.insights?.data) && ad.insights.data[0] ? ad.insights.data[0] : {};
        const rawBudget = Number(ad?.adset?.daily_budget || ad?.campaign?.daily_budget || 0);
        const eff = String(ad.effective_status || ad.status || 'PAUSED').toUpperCase();
        return sanitizeLocalAd({
          id: String(ad.id),
          metaAdId: String(ad.id),
          metaCampaignId: String(ad.campaign_id || ad.campaign?.id || ''),
          metaAdSetId: String(ad.adset_id || ad.adset?.id || ''),
          name: String(ad.name || ad.campaign?.name || 'Anuncio Meta'),
          objective: String(ad.campaign?.objective || 'OUTCOME_TRAFFIC'),
          status: eff === 'ACTIVE' ? 'ACTIVE' : 'PAUSED',
          effectiveStatus: eff,
          dailyBudgetClp: rawBudget > 0 ? Math.round(rawBudget) : 5000,
          headline: String(ad?.creative?.title || ad?.creative?.object_story_spec?.link_data?.name || ''),
          primaryText: String(ad?.creative?.body || ad?.creative?.object_story_spec?.link_data?.message || ''),
          destinationUrl: String(ad?.creative?.object_story_spec?.link_data?.link || ''),
          source: 'meta',
          insights: {
            impressions: Number(ins.impressions || 0),
            reach: Number(ins.reach || 0),
            clicks: Number(ins.clicks || 0),
            spend: Number(ins.spend || 0)
          },
          createdAt: ad.created_time || new Date().toISOString(),
          updatedAt: ad.updated_time || new Date().toISOString()
        });
      })
      .filter(Boolean);
    return { ok: true, ads: mapped, error: '' };
  } catch (err) {
    return { ok: false, ads: [], error: err.message };
  }
}

async function setMetaAdStatus({ userAccessToken, metaAdId, status, fetchImpl = fetch }) {
  const cleanStatus = String(status || '').toUpperCase() === 'ACTIVE' ? 'ACTIVE' : 'PAUSED';
  if (!userAccessToken || !metaAdId) return { ok: false, error: 'Sin vínculo Meta Ads activo.' };
  try {
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(metaAdId)}`;
    const body = new URLSearchParams({
      status: cleanStatus,
      access_token: userAccessToken
    });
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    const data = await res.json().catch(() => ({}));
    return (res.ok && data?.success)
      ? { ok: true, status: cleanStatus }
      : { ok: false, error: data?.error?.message || `Meta Ads HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function updateMetaAd({ userAccessToken, metaAdId = '', metaCampaignId = '', metaAdSetId = '', patch = {}, fetchImpl = fetch }) {
  if (!userAccessToken) return { ok: false, error: 'Sin vínculo Meta Ads activo.' };
  const targetNameId = metaAdId || metaCampaignId;
  if (!targetNameId) return { ok: false, error: 'Campaña local sin ID en Meta.' };
  try {
    let anyOk = false;
    let lastErr = '';
    if (patch.name) {
      const body = new URLSearchParams({
        name: String(patch.name).trim().slice(0, 120),
        access_token: userAccessToken
      });
      const r = await fetchImpl(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(targetNameId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && (d?.success || !d?.error)) anyOk = true;
      else lastErr = d?.error?.message || `Meta Ads HTTP ${r.status}`;
    }
    const budgetTarget = metaAdSetId || metaCampaignId;
    if (budgetTarget && (patch.dailyBudgetClp || patch.durationDays)) {
      const params = { access_token: userAccessToken };
      if (patch.dailyBudgetClp) params.daily_budget = String(Math.max(1000, Math.round(Number(patch.dailyBudgetClp))));
      if (patch.durationDays && metaAdSetId) {
        const endIso = new Date(Date.now() + Math.max(1, Number(patch.durationDays)) * 86400000).toISOString();
        params.end_time = endIso;
      }
      const r2 = await fetchImpl(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(budgetTarget)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(params)
      });
      const d2 = await r2.json().catch(() => ({}));
      if (r2.ok && (d2?.success || !d2?.error)) anyOk = true;
      else if (!lastErr) lastErr = d2?.error?.message || `Meta Ads HTTP ${r2.status}`;
    }
    return { ok: anyOk, error: anyOk ? '' : lastErr };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function deleteMetaAd({ userAccessToken, metaAdId, fetchImpl = fetch }) {
  if (!userAccessToken || !metaAdId) return { ok: false, error: 'Sin vínculo Meta Ads activo.' };
  try {
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(metaAdId)}?access_token=${encodeURIComponent(userAccessToken)}`;
    const res = await fetchImpl(url, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    return (res.ok && (data?.success || !data?.error))
      ? { ok: true }
      : { ok: false, error: data?.error?.message || `Meta Ads HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function createMetaCampaignSimple({ userAccessToken, adAccountId, adInput, fetchImpl = fetch }) {
  if (!userAccessToken || !adAccountId) {
    return { ok: false, metaCampaignId: '', error: 'Cuenta publicitaria Meta no seleccionada aún (guardado como campaña lista en Trimix).' };
  }
  const cleanAct = String(adAccountId).startsWith('act_') ? String(adAccountId) : `act_${adAccountId}`;
  try {
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(cleanAct)}/campaigns`;
    const body = new URLSearchParams({
      name: String(adInput.name || 'Campaña Trimix').slice(0, 120),
      objective: String(adInput.objective || 'OUTCOME_TRAFFIC'),
      status: String(adInput.status || 'PAUSED') === 'ACTIVE' ? 'ACTIVE' : 'PAUSED',
      special_ad_categories: '[]',
      access_token: userAccessToken
    });
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.id) {
      return { ok: true, metaCampaignId: String(data.id), error: '' };
    }
    return {
      ok: false,
      metaCampaignId: '',
      error: data?.error?.message || `Meta Ads HTTP ${res.status} (guardado en borrador local Beta).`
    };
  } catch (err) {
    return { ok: false, metaCampaignId: '', error: err.message };
  }
}

function evaluateAdsRequirements({ brand = {}, creds = {}, adAccounts = [], metaConnected = false, hasAccessError = false }) {
  const fbConnected = Boolean(creds?.facebook?.oauthConnected);
  const hasAccounts = Array.isArray(adAccounts) && adAccounts.length > 0;
  const hasSelectedAcc = Boolean(brand?.adsConfig?.adAccountId || hasAccounts);

  const checks = [
    {
      key: 'page_connected',
      ok: fbConnected,
      level: fbConnected ? 'ok' : 'error',
      label: 'Página de negocio conectada',
      note: fbConnected
        ? `Conectada: "${creds?.facebook?.oauthPageName || brand.name || 'Tu página'}".`
        : 'Conecta primero tu Página de Facebook en el Paso 1 para administrar sus anuncios.'
    },
    {
      key: 'ads_permissions',
      ok: metaConnected && !hasAccessError,
      level: (metaConnected && !hasAccessError) ? 'ok' : 'warn',
      label: 'Permisos de administración de anuncios',
      note: (metaConnected && !hasAccessError)
        ? 'Autorizados para leer y gestionar campañas de esta página.'
        : 'Toca "Conectar cuenta de anuncios" para autorizar la lectura y activación de tus campañas (servicio en Beta).'
    },
    {
      key: 'ad_account_ready',
      ok: hasSelectedAcc,
      level: hasSelectedAcc ? 'ok' : 'warn',
      label: 'Cuenta publicitaria activa',
      note: hasSelectedAcc
        ? `Cuenta publicitaria lista (${adAccounts[0]?.name || brand?.adsConfig?.adAccountName || 'Vinculada'}).`
        : 'Debes tener una cuenta publicitaria activa con medio de pago en tu administrador comercial para lanzar anuncios pagados.'
    }
  ];

  let overallStatus = 'ready';
  let headline = 'Tu página cumple los requisitos para gestionar anuncios';
  let detail = 'Puedes activar, pausar, eliminar o crear anuncios directamente para esta página.';

  if (!fbConnected) {
    overallStatus = 'requirements_missing';
    headline = 'Conecta primero tu página de negocio';
    detail = 'Esta página aún no está conectada. Vincúlala en el Paso 1 para habilitar la sección de Anuncios.';
  } else if (hasAccessError || !hasSelectedAcc) {
    overallStatus = 'partial';
    headline = 'Faltan requisitos para sincronizar anuncios en vivo (Beta)';
    detail = 'Puedes preparar y organizar tus campañas aquí; completa los requisitos abajo para sincronizarlas con tu cuenta publicitaria.';
  }

  return { overallStatus, headline, detail, checks };
}

module.exports = {
  AD_OBJECTIVES,
  getAdsMetaAppConfig,
  sanitizeLocalAd,
  sanitizeAdsConfig,
  buildAdsOAuthUrl,
  fetchMetaAdAccounts,
  fetchMetaPageAds,
  setMetaAdStatus,
  updateMetaAd,
  deleteMetaAd,
  createMetaCampaignSimple,
  evaluateAdsRequirements
};
