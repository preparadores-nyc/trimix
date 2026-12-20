'use strict';

const API_BASE = window.TRIMIX_API_BASE || '';
let authToken = localStorage.getItem('trimix_token') || '';
let authConfig = {};
let plansList = [];
let currentUser = null;
let currentPlan = null;
let brands = [];
let activeBrandId = '';
let selectedCheckoutPlanId = 'pro';
let currentJobId = null;
let pollTimer = null;

const $ = (id) => document.getElementById(id);

async function api(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: {
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(opts.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(opts.headers || {})
    }
  });
  const json = await res.json();
  if (!res.ok || json.ok === false) {
    const err = new Error(json.error || `Error ${res.status}`);
    err.recommendedPlan = json.recommendedPlan;
    err.code = json.code;
    throw err;
  }
  return json;
}

// Efecto 3D interactivo en Hero
const wrap3d = $('hero3dWrap');
const stage3d = $('hero3dStage');
if (wrap3d && stage3d) {
  wrap3d.addEventListener('mousemove', (e) => {
    const r = wrap3d.getBoundingClientRect();
    const dx = ((e.clientX - r.left) / r.width - 0.5) * 24;
    const dy = ((e.clientY - r.top) / r.height - 0.5) * -20;
    stage3d.style.animation = 'none';
    stage3d.style.transform = `rotateY(${dx}deg) rotateX(${dy}deg)`;
  });
  wrap3d.addEventListener('mouseleave', () => {
    stage3d.style.animation = '';
    stage3d.style.transform = '';
  });
}

// Menú lateral estilo Facebook (3 líneas) y navegación paso a paso
function closeSideDrawer() {
  $('sideDrawer')?.classList.remove('open');
  $('drawerBackdrop')?.classList.remove('open');
}
$('btnMenuDrawer')?.addEventListener('click', () => {
  $('sideDrawer')?.classList.add('open');
  $('drawerBackdrop')?.classList.add('open');
});
$('btnCloseDrawer')?.addEventListener('click', closeSideDrawer);
$('drawerBackdrop')?.addEventListener('click', closeSideDrawer);
$('btnDrawerAccount')?.addEventListener('click', () => {
  closeSideDrawer();
  $('authModal')?.classList.add('open');
});
document.querySelectorAll('[data-drawer-close]').forEach((el) => {
  el.addEventListener('click', closeSideDrawer);
});
document.querySelectorAll('[data-step-tab]').forEach((el) => {
  el.addEventListener('click', () => {
    const tabBtn = document.querySelector(`.stab[data-stab="${el.dataset.stepTab}"]`);
    if (tabBtn) tabBtn.click();
    if (el.dataset.focusAnalyze) {
      setTimeout(() => $('anSource')?.focus(), 220);
    }
  });
});

// Tabs del Estudio
document.querySelectorAll('.stab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.stab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.spanel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    $(`spanel-${btn.dataset.stab}`).classList.add('active');
  });
});

function selectedChannels() {
  const arr = [];
  if ($('chkIg')?.checked) arr.push('instagram');
  if ($('chkFb')?.checked) arr.push('facebook');
  return arr;
}

function syncConnectionInputsVisibility() {
  const fbOn = Boolean($('chkFb')?.checked);
  const igOn = Boolean($('chkIg')?.checked);
  if ($('boxFbCreds')) $('boxFbCreds').style.display = fbOn ? 'grid' : 'none';
  if ($('boxIgCreds')) $('boxIgCreds').style.display = igOn ? 'grid' : 'none';
  // Si solo eligió IG sin FB, cambia automáticamente a modo directo para pedir su clave IG sin pedir FB
  if (igOn && !fbOn && $('igViaMeta').value === 'true') {
    $('igViaMeta').value = 'false';
  }
  if ($('igPassWrap')) $('igPassWrap').style.display = $('igViaMeta').value === 'false' ? 'flex' : 'none';
}

async function refreshRecommendedPlan() {
  ['Ig', 'Fb'].forEach((k) => {
    const chk = $(`chk${k}`);
    const tile = $(`tile-${k.toLowerCase()}`);
    if (tile && chk) tile.classList.toggle('on', chk.checked);
  });
  syncConnectionInputsVisibility();
  try {
    const channels = selectedChannels();
    const { recommended } = await api('/api/plans/recommend', {
      method: 'POST',
      body: JSON.stringify({ channels, wantVideoReels: true, wantDailyAuto: true })
    });
    $('planRecommenderBox').innerHTML = `Plan sugerido para tus redes (${channels.length || 1}): <span style="color:var(--pink);">${recommended.name} (${recommended.billingLabel})</span>`;
  } catch {}
}

$('igViaMeta')?.addEventListener('change', syncConnectionInputsVisibility);
['chkIg', 'chkFb'].forEach((id) => $(id)?.addEventListener('change', refreshRecommendedPlan));

const CREDS_STORAGE_PREFIX = 'trimix_creds_v1_';
function loadLocalRememberedCreds(brandId) {
  try {
    return JSON.parse(localStorage.getItem(`${CREDS_STORAGE_PREFIX}${brandId}`) || '{}') || {};
  } catch {
    return {};
  }
}
function saveLocalRememberedCreds(brandId, patch = {}) {
  if (!brandId) return;
  const cur = loadLocalRememberedCreds(brandId);
  const next = { ...cur };
  Object.entries(patch).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '••••••••') next[k] = v;
  });
  try { localStorage.setItem(`${CREDS_STORAGE_PREFIX}${brandId}`, JSON.stringify(next)); } catch {}
}

function applySavedPassField(inputEl, tagEl, savedVal, serverHasPass) {
  const hasAny = Boolean(savedVal || serverHasPass);
  if (tagEl) tagEl.style.display = hasAny ? 'inline-flex' : 'none';
  if (inputEl && !inputEl.value) {
    inputEl.value = savedVal || (serverHasPass ? '••••••••' : '');
  }
}

async function refreshSessionAndBrands() {
  const [cfgRes, plansRes, me] = await Promise.all([
    api('/api/auth/config').catch(() => ({})),
    api('/api/plans').catch(() => ({ plans: [] })),
    api('/api/auth/me')
  ]);
  authConfig = cfgRes || {};
  plansList = plansRes.plans || [];
  currentUser = me.user;
  currentPlan = me.plan;

  const planLabel = `${currentPlan.name}${currentUser && !me.isGuest ? ` · ${currentUser.name}` : ''}`;
  $('navPlanBadge').textContent = currentPlan.isUnlimited ? 'Admin ∞' : currentPlan.name;
  $('navPlanBadge').className = currentPlan.isUnlimited ? 'badge ok' : 'badge warn';
  $('studioPlanChip').textContent = `Plan: ${planLabel}`;
  $('btnOpenAuth').textContent = me.isGuest ? 'Mi Cuenta' : currentUser.name.split(' ')[0];

  if ($('drawerUserName')) $('drawerUserName').textContent = me.isGuest ? 'Visitante' : currentUser.name;
  if ($('drawerUserEmail')) $('drawerUserEmail').textContent = me.isGuest ? 'Inicia sesión para guardar tu marca' : currentUser.email;
  if ($('drawerPlanBadge')) {
    $('drawerPlanBadge').textContent = currentPlan.isUnlimited ? '👑 Admin Ilimitado (Sin Cobro)' : currentPlan.name;
    $('drawerPlanBadge').className = currentPlan.isUnlimited ? 'badge ok' : 'badge warn';
  }

  if (me.isGuest) {
    $('authUserBox').innerHTML = `<span class="badge warn">Modo Visitante (10 días de prueba al registrarte)</span>`;
    $('authLoggedOutForms').style.display = 'block';
    $('authLoggedInPanel').style.display = 'none';
  } else {
    const sub = currentUser.subscription || {};
    const quotaTxt = currentPlan.isUnlimited ? 'Ilimitado (Producción)' : `${currentUser.usage?.batches || 0} / ${currentPlan.monthlyBatches}`;
    const statusTxt = currentPlan.isUnlimited ? 'Administrador sin cobro activo' : `${sub.status || 'trial'} (${sub.daysRemaining || 0} días restantes)`;
    $('authUserBox').innerHTML = `<span class="badge ok">${currentUser.email}</span> <button id="btnLogout" class="pill-nav" style="margin-left:8px;padding:4px 10px;">Cerrar sesión</button>`;
    $('authLoggedOutForms').style.display = 'none';
    $('authLoggedInPanel').style.display = 'block';
    $('accountPlanSummary').innerHTML = `
      <strong>Plan activo:</strong> ${currentPlan.name} (${currentPlan.billingLabel})<br/>
      <strong>Estado:</strong> ${statusTxt}<br/>
      <strong>Lotes este mes:</strong> ${quotaTxt}
    `;
    $('btnCancelSub').style.display = currentUser.autoRenew ? 'inline-flex' : 'none';
    const ords = me.orders || [];
    $('ordersHistoryBox').innerHTML = ords.length
      ? `<strong>Últimos pagos:</strong><br/>` + ords.slice(0, 4).map((o) => `• ${o.planId.toUpperCase()} — $${Number(o.amountClp || 0).toLocaleString('es-CL')} CLP (${new Date(o.createdAt).toLocaleDateString('es-CL')})`).join('<br/>')
      : 'Sin pagos registrados aún.';

    $('btnLogout')?.addEventListener('click', async () => {
      authToken = '';
      localStorage.removeItem('trimix_token');
      await refreshSessionAndBrands();
    });
  }

  const res = await api('/api/brands');
  brands = res.brands || [];
  if (!brands.some((b) => b.id === activeBrandId) && brands[0]) activeBrandId = brands[0].id;
  $('brandSelect').innerHTML = brands
    .map((b) => `<option value="${b.id}" ${b.id === activeBrandId ? 'selected' : ''}>${b.name}</option>`)
    .join('');

  const b = brands.find((x) => x.id === activeBrandId) || brands[0];
  if (b) {
    $('mName').value = b.name || '';
    $('mBadge').value = b.uniqueBadge || '';
    $('mWeb').value = b.website || '';
    $('mWa').value = b.whatsapp || '';
    $('mPalette').value = b.palette || 'trimixPink';
    $('schedEnabled').value = String(Boolean(b.schedule?.enabled));
    $('schedTime').value = b.schedule?.time || '11:00';
    const c = b.credentials || {};
    const rem = loadLocalRememberedCreds(b.id);
    if (!$('fbEmail').value) $('fbEmail').value = c.facebook?.email || rem.fbEmail || '';
    $('fbPageName').value = c.facebook?.pageName || rem.fbPageName || '';
    applySavedPassField($('fbPass'), $('fbPassSavedTag'), rem.fbPass, c.facebook?.hasPassword);

    if (!$('igUser').value) $('igUser').value = c.instagram?.username || rem.igUser || '';
    $('igViaMeta').value = String(c.instagram?.viaMetaSuite !== false);
    applySavedPassField($('igPass'), $('igPassSavedTag'), rem.igPass, c.instagram?.hasPassword);

    syncConnectionInputsVisibility();
    if ($('connBadgesRow')) {
      const fbLabel = c.facebook?.oauthConnected
        ? `OAuth · ${c.facebook.oauthPageName || c.facebook.oauthUserName || 'Conectada'}`
        : c.facebook?.hasSession ? 'Sesión Activa' : c.facebook?.configured ? 'Recordada' : 'Sin conectar';
      const igLabel = c.instagram?.oauthConnected
        ? `OAuth · ${c.instagram.oauthUsername || 'Conectada'}`
        : c.instagram?.hasSession ? 'Sesión Activa' : c.instagram?.configured ? 'Recordada' : 'Sin conectar';
      $('connBadgesRow').innerHTML = `
        <span class="badge ${c.facebook?.hasSession ? 'ok' : c.facebook?.configured ? 'warn' : ''}">📘 FB: ${fbLabel}</span>
        <span class="badge ${c.instagram?.hasSession ? 'ok' : c.instagram?.configured ? 'warn' : ''}">📸 IG: ${igLabel}</span>
      `;
    }
    const compat = c.compatibility;
    if (compat && $('compatStatusBox')) {
      $('compatStatusBox').className = `compat-box ${compat.overallStatus || 'pending'}`;
      $('compatHeadline').textContent = compat.headline || '';
      $('compatDetail').textContent = compat.detail || '';
      $('compatChecklist').innerHTML = (compat.checks || [])
        .map((ck) => `<div>${ck.ok ? '✅' : ck.level === 'warn' ? '⚠️' : '⏳'} <strong>${ck.label}:</strong> ${ck.note}</div>`)
        .join('');
    }
    if ($('metaPageSelectWrap') && $('metaPageSelect')) {
      const pages = c.facebook?.oauthPages || [];
      const hasAnyOAuth = c.facebook?.oauthConnected || c.instagram?.oauthConnected;
      if (pages.length > 0 || hasAnyOAuth) {
        $('metaPageSelectWrap').style.display = 'block';
        $('metaPageSelect').innerHTML = pages.length
          ? pages.map((p) => `<option value="${p.id}" ${p.id === c.facebook?.oauthPageId ? 'selected' : ''}>${p.name}${p.igUsername ? ` · ${p.igUsername}` : ''}</option>`).join('')
          : '<option value="">Sesión OAuth activa</option>';
      } else {
        $('metaPageSelectWrap').style.display = 'none';
      }
    }
  }
}

$('brandSelect').addEventListener('change', (e) => {
  activeBrandId = e.target.value;
  refreshSessionAndBrands();
});

// Abrir Checkout Mercado Pago para un Plan
function openCheckoutForPlan(planId) {
  if (!authToken) {
    $('authModal').classList.add('open');
    $('authMsg').textContent = 'Inicia sesión con Google, Apple o correo para suscribir este plan.';
    return;
  }
  const p = plansList.find((x) => x.id === planId) || { id: planId, name: planId, billingLabel: '' };
  selectedCheckoutPlanId = p.id;
  $('checkoutPlanDetails').innerHTML = `
    <strong style="font-size:17px;">${p.name}</strong><br/>
    <span style="font-size:14px;font-weight:800;color:var(--pink);">${p.billingLabel}</span>
    <div style="font-size:12px;color:var(--muted);margin-top:4px;">Pago seguro con Mercado Pago Chile (Tarjeta, Débito o Suscripción mensual).</div>
  `;
  $('checkoutMsg').textContent = '';
  $('checkoutModal').classList.add('open');
}

document.querySelectorAll('.btn-choose-plan').forEach((btn) => {
  btn.addEventListener('click', () => openCheckoutForPlan(btn.dataset.plan));
});

$('btnCloseCheckout').addEventListener('click', () => $('checkoutModal').classList.remove('open'));

async function startMpCheckout(billingType) {
  $('checkoutMsg').textContent = 'Conectando con Mercado Pago Chile...';
  try {
    const res = await api('/api/plans/checkout', {
      method: 'POST',
      body: JSON.stringify({ planId: selectedCheckoutPlanId, billingType })
    });
    if (res.initPoint || res.checkoutUrl) {
      window.location.href = res.initPoint || res.checkoutUrl;
      return;
    }
    $('checkoutModal').classList.remove('open');
    await refreshSessionAndBrands();
  } catch (err) {
    $('checkoutMsg').textContent = `⚠️ ${err.message}`;
  }
}

$('btnPaySub').addEventListener('click', () => startMpCheckout('subscription'));
$('btnPayOnce').addEventListener('click', () => startMpCheckout('one_time'));

// Google Sign-In y Apple Sign-In (estilo Zarate)
$('btnGoogleAuth').addEventListener('click', () => {
  if (!authConfig.googleAuthEnabled || !authConfig.googleClientId || !window.google?.accounts?.oauth2) {
    $('authMsg').textContent = 'Acceso rápido con Google pendiente de Client ID; puedes crear tu cuenta abajo con correo.';
    return;
  }
  const client = window.google.accounts.oauth2.initTokenClient({
    client_id: authConfig.googleClientId,
    scope: 'openid email profile',
    callback: async (tokenResponse) => {
      if (!tokenResponse?.access_token) return;
      try {
        const res = await api('/api/auth/google', {
          method: 'POST',
          body: JSON.stringify({ accessToken: tokenResponse.access_token })
        });
        authToken = res.token;
        localStorage.setItem('trimix_token', authToken);
        $('authModal').classList.remove('open');
        await refreshSessionAndBrands();
      } catch (err) {
        $('authMsg').textContent = err.message;
      }
    }
  });
  client.requestAccessToken();
});

window.addEventListener('message', async (evt) => {
  if (evt.data?.type === 'trimix_apple_auth' && evt.data.ok && evt.data.token) {
    authToken = evt.data.token;
    localStorage.setItem('trimix_token', authToken);
    $('authModal').classList.remove('open');
    await refreshSessionAndBrands();
  }
});

$('btnAppleAuth').addEventListener('click', async () => {
  if (!authConfig.appleWebEnabled || !authConfig.appleClientId || !window.AppleID?.auth) {
    $('authMsg').textContent = 'Acceso con Apple web listo al configurar Services ID; usa Google o correo por ahora.';
    return;
  }
  try {
    window.AppleID.auth.init({
      clientId: authConfig.appleClientId,
      scope: 'name email',
      redirectURI: authConfig.appleRedirectUri,
      usePopup: true
    });
    const data = await window.AppleID.auth.signIn();
    const idToken = data?.authorization?.id_token;
    if (!idToken) return;
    const res = await api('/api/auth/apple', {
      method: 'POST',
      body: JSON.stringify({
        identityToken: idToken,
        givenName: data?.user?.name?.firstName,
        familyName: data?.user?.name?.lastName,
        email: data?.user?.email
      })
    });
    authToken = res.token;
    localStorage.setItem('trimix_token', authToken);
    $('authModal').classList.remove('open');
    await refreshSessionAndBrands();
  } catch (err) {
    $('authMsg').textContent = err.message || 'No se completó Apple Sign-In.';
  }
});

$('btnOpenAuth').addEventListener('click', () => $('authModal').classList.add('open'));
$('btnCloseAuth').addEventListener('click', () => $('authModal').classList.remove('open'));

$('btnRegister').addEventListener('click', async () => {
  try {
    const res = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: $('authName').value.trim(),
        email: $('authEmail').value.trim(),
        password: $('authPass').value
      })
    });
    authToken = res.token;
    localStorage.setItem('trimix_token', authToken);
    $('authModal').classList.remove('open');
    await refreshSessionAndBrands();
  } catch (err) {
    $('authMsg').textContent = err.message;
  }
});

$('btnLogin').addEventListener('click', async () => {
  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: $('authEmail').value.trim(),
        password: $('authPass').value
      })
    });
    authToken = res.token;
    localStorage.setItem('trimix_token', authToken);
    $('authModal').classList.remove('open');
    await refreshSessionAndBrands();
  } catch (err) {
    $('authMsg').textContent = err.message;
  }
});

$('btnCancelSub').addEventListener('click', async () => {
  if (!confirm('¿Cancelar la renovación automática de tu plan en Mercado Pago?')) return;
  const res = await api('/api/plans/cancel-subscription', { method: 'POST' });
  $('authMsg').textContent = res.message || 'Suscripción cancelada.';
  await refreshSessionAndBrands();
});

$('btnDeleteAccount').addEventListener('click', async () => {
  if (!confirm('¿Eliminar permanentemente tu cuenta Trimix y tus datos?')) return;
  await api('/api/auth/account', { method: 'DELETE' });
  authToken = '';
  localStorage.removeItem('trimix_token');
  $('authModal').classList.remove('open');
  await refreshSessionAndBrands();
});

// Guardar conexiones + Probar Acceso en 1 clic (conservando contraseñas recordadas)
$('btnSaveCreds').addEventListener('click', async () => {
  $('btnSaveCreds').disabled = true;
  $('credsMsg').textContent = '🔐 Guardando accesos recordados y verificando conexión...';
  const fbEmail = $('fbEmail').value.trim();
  const fbPass = $('fbPass').value;
  const fbPageName = $('fbPageName').value.trim();
  const igUser = $('igUser').value.trim();
  const igPass = $('igPass').value;
  const igViaMeta = $('igViaMeta').value === 'true';

  saveLocalRememberedCreds(activeBrandId, { fbEmail, fbPass, fbPageName, igUser, igPass, igViaMeta });

  try {
    await api(`/api/brands/${activeBrandId}/credentials`, {
      method: 'POST',
      body: JSON.stringify({
        facebook: {
          ...(fbEmail ? { email: fbEmail } : {}),
          ...(fbPass && fbPass !== '••••••••' ? { password: fbPass } : {}),
          pageName: fbPageName
        },
        instagram: {
          ...(igUser ? { username: igUser } : {}),
          ...(igPass && igPass !== '••••••••' ? { password: igPass } : {}),
          viaMetaSuite: igViaMeta
        }
      })
    });
    const testRes = await api(`/api/brands/${activeBrandId}/test-connection`, {
      method: 'POST',
      body: JSON.stringify({ platforms: selectedChannels() })
    });
    currentJobId = testRes.job.id;
    pollConnectionTest(testRes.job.id);
    await refreshSessionAndBrands();
  } catch (err) {
    $('credsMsg').textContent = `❌ ${err.message}`;
    $('btnSaveCreds').disabled = false;
  }
});

// Integración Directa con Ventana de Plataforma (Instagram / Facebook / TikTok)
let connectSessionId = null;
let connectPollTimer = null;
let connectBlobUrl = null;
let connectFrameBusy = false;

async function refreshConnectFrame() {
  if (!connectSessionId || connectFrameBusy) return;
  connectFrameBusy = true;
  try {
    const res = await fetch(`${API_BASE}/api/connect/${connectSessionId}/frame?t=${Date.now()}`, {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {}
    });
    if (res.ok) {
      const blob = await res.blob();
      const nextUrl = URL.createObjectURL(blob);
      const prevUrl = connectBlobUrl;
      connectBlobUrl = nextUrl;
      $('connectFrameImg').src = nextUrl;
      $('connectLoadingOverlay').style.display = 'none';
      if (prevUrl) URL.revokeObjectURL(prevUrl);
    }
  } catch {} finally {
    connectFrameBusy = false;
  }
}

async function closeDirectConnectModal() {
  clearTimeout(connectPollTimer);
  const sid = connectSessionId;
  connectSessionId = null;
  $('connectModal').classList.remove('open');
  if (connectBlobUrl) {
    URL.revokeObjectURL(connectBlobUrl);
    connectBlobUrl = null;
  }
  if (sid) {
    await api(`/api/connect/${sid}`, { method: 'DELETE' }).catch(() => {});
  }
}

async function pollDirectConnectSession() {
  if (!connectSessionId) return;
  try {
    const [{ session }] = await Promise.all([
      api(`/api/connect/${connectSessionId}`),
      refreshConnectFrame()
    ]);
    $('connectStatusText').textContent = session.message || 'Inicia sesión para conectar';
    if (session.connected || session.status === 'connected') {
      $('connectStatusText').style.color = '#10b981';
      $('credsMsg').textContent = `✅ ${session.label} conectado y recordado.`;
      await refreshSessionAndBrands();
      setTimeout(() => { closeDirectConnectModal(); }, 1100);
      return;
    }
    if (connectSessionId) {
      connectPollTimer = setTimeout(pollDirectConnectSession, 850);
    }
  } catch {
    if (connectSessionId) connectPollTimer = setTimeout(pollDirectConnectSession, 1200);
  }
}

async function openDirectConnectWindow(platform) {
  const mapChk = { instagram: 'chkIg', facebook: 'chkFb' };
  const targetChk = $(mapChk[platform]);
  if (targetChk && !targetChk.checked) {
    targetChk.checked = true;
    await refreshRecommendedPlan();
  }
  await closeDirectConnectModal();

  const rem = loadLocalRememberedCreds(activeBrandId);
  const b = brands.find((x) => x.id === activeBrandId) || {};
  const c = b.credentials || {};
  if (platform === 'instagram') {
    $('connectModalTitle').textContent = '📸 Integración Directa con Instagram';
    $('connectAutoUser').value = $('igUser').value.trim() || c.instagram?.username || rem.igUser || '';
    $('connectAutoPass').value = $('igPass').value || rem.igPass || (c.instagram?.hasPassword ? '••••••••' : '');
  } else {
    $('connectModalTitle').textContent = '📘 Integración Directa con Facebook / Meta';
    $('connectAutoUser').value = $('fbEmail').value.trim() || c.facebook?.email || rem.fbEmail || '';
    $('connectAutoPass').value = $('fbPass').value || rem.fbPass || (c.facebook?.hasPassword ? '••••••••' : '');
  }

  $('connectStatusText').style.color = 'var(--pink)';
  $('connectStatusText').textContent = 'Abriendo ventana oficial...';
  $('connectLoadingOverlay').style.display = 'flex';
  $('connectFrameImg').removeAttribute('src');
  $('connectModal').classList.add('open');

  try {
    const res = await api('/api/connect/start', {
      method: 'POST',
      body: JSON.stringify({
        brandId: activeBrandId,
        platform,
        useSuite: platform === 'facebook' && Boolean($('fbPageName').value.trim())
      })
    });
    connectSessionId = res.session.id;
    pollDirectConnectSession();
  } catch (err) {
    $('connectStatusText').textContent = `⚠️ ${err.message}`;
    $('connectLoadingOverlay').style.display = 'none';
  }
}

function startOfficialOAuthPopup(platform) {
  const mapChk = { instagram: 'chkIg', facebook: 'chkFb' };
  const targetChk = $(mapChk[platform]);
  if (targetChk && !targetChk.checked) {
    targetChk.checked = true;
    refreshRecommendedPlan();
  }
  const url = `${API_BASE}/api/oauth/${encodeURIComponent(platform)}/start?brandId=${encodeURIComponent(activeBrandId)}&channel=web${authToken ? `&token=${encodeURIComponent(authToken)}` : ''}`;
  $('credsMsg').textContent = `🔗 Abriendo autorización oficial de ${platform.toUpperCase()}...`;
  const pop = window.open(url, 'trimix_oauth_popup', 'width=540,height=720,menubar=no,toolbar=no,status=no');
  if (!pop) {
    window.location.href = url;
  }
}

async function handleOAuthDonePayload(data) {
  if (!data || data.type !== 'trimix_oauth_done') return;
  if (data.ok) {
    $('credsMsg').textContent = `✅ ${data.accountLabel || data.platform} conectado oficialmente por OAuth.`;
    await refreshSessionAndBrands();
  } else {
    $('credsMsg').textContent = `⚠️ ${data.error || 'No se completó la autorización OAuth.'}`;
  }
}

window.addEventListener('message', (evt) => handleOAuthDonePayload(evt.data));
try {
  const oauthBc = new BroadcastChannel('trimix_oauth');
  oauthBc.addEventListener('message', (evt) => handleOAuthDonePayload(evt.data));
} catch {}
window.addEventListener('storage', (evt) => {
  if (evt.key === 'trimix_oauth_event' && evt.newValue) {
    try { handleOAuthDonePayload(JSON.parse(evt.newValue)); } catch {}
  }
});

$('metaPageSelect')?.addEventListener('change', async (e) => {
  const pageId = e.target.value;
  if (!pageId || !activeBrandId) return;
  await api(`/api/brands/${activeBrandId}/oauth/select-page`, { method: 'POST', body: JSON.stringify({ pageId }) }).catch(() => {});
  await refreshSessionAndBrands();
});

$('btnDisconnectOAuth')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  await api(`/api/brands/${activeBrandId}/oauth/disconnect`, { method: 'POST', body: JSON.stringify({ platform: 'all' }) }).catch(() => {});
  $('credsMsg').textContent = 'Sesiones OAuth desvinculadas.';
  await refreshSessionAndBrands();
});

document.querySelectorAll('.btn-direct-connect').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const plat = btn.dataset.platform;
    const oauthMap = {
      facebook: authConfig.oauth?.facebookEnabled,
      instagram: authConfig.oauth?.instagramEnabled
    };
    if (oauthMap[plat]) {
      startOfficialOAuthPopup(plat);
    } else {
      openDirectConnectWindow(plat);
    }
  });
});

document.querySelectorAll('.btn-credential-connect').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openDirectConnectWindow(btn.dataset.platform);
  });
});

$('btnCloseConnectModal').addEventListener('click', closeDirectConnectModal);

$('connectFrameImg').addEventListener('click', async (e) => {
  if (!connectSessionId) return;
  const r = e.target.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const xNorm = (e.clientX - r.left) / r.width;
  const yNorm = (e.clientY - r.top) / r.height;
  $('connectViewportWrap').focus();
  await api(`/api/connect/${connectSessionId}/click`, {
    method: 'POST',
    body: JSON.stringify({ xNorm, yNorm })
  }).catch(() => {});
  await refreshConnectFrame();
});

$('connectViewportWrap').addEventListener('keydown', async (e) => {
  if (!connectSessionId) return;
  if (['Enter', 'Backspace', 'Tab', 'Escape', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault();
    await api(`/api/connect/${connectSessionId}/type`, { method: 'POST', body: JSON.stringify({ key: e.key }) }).catch(() => {});
    await refreshConnectFrame();
  } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    await api(`/api/connect/${connectSessionId}/type`, { method: 'POST', body: JSON.stringify({ text: e.key }) }).catch(() => {});
    await refreshConnectFrame();
  }
});

$('btnConnectSendText').addEventListener('click', async () => {
  const txt = $('connectTypeInput').value;
  if (!connectSessionId || !txt) return;
  $('connectTypeInput').value = '';
  await api(`/api/connect/${connectSessionId}/type`, { method: 'POST', body: JSON.stringify({ text: txt }) }).catch(() => {});
  await refreshConnectFrame();
});

$('btnConnectEnter').addEventListener('click', async () => {
  if (!connectSessionId) return;
  await api(`/api/connect/${connectSessionId}/type`, { method: 'POST', body: JSON.stringify({ key: 'Enter' }) }).catch(() => {});
  await refreshConnectFrame();
});

$('btnConnectScroll').addEventListener('click', async () => {
  if (!connectSessionId) return;
  await api(`/api/connect/${connectSessionId}/scroll`, { method: 'POST', body: JSON.stringify({ deltaY: 280 }) }).catch(() => {});
  await refreshConnectFrame();
});

$('btnConnectAutoSubmit').addEventListener('click', async () => {
  if (!connectSessionId) return;
  const username = $('connectAutoUser').value.trim();
  const password = $('connectAutoPass').value;
  $('connectStatusText').textContent = '⚡ Conectando y guardando tu clave...';
  try {
    const { session } = await api(`/api/connect/${connectSessionId}/autofill`, {
      method: 'POST',
      body: JSON.stringify({ username, password, pageName: $('fbPageName').value.trim() })
    });
    if (session.platform === 'instagram') saveLocalRememberedCreds(activeBrandId, { igUser: username, igPass: password, igViaMeta: false });
    if (session.platform === 'facebook') saveLocalRememberedCreds(activeBrandId, { fbEmail: username, fbPass: password });
    $('connectStatusText').textContent = session.message || 'Procesando acceso...';
    await refreshConnectFrame();
    await refreshSessionAndBrands();
  } catch (err) {
    $('connectStatusText').textContent = `⚠️ ${err.message}`;
  }
});

async function pollConnectionTest(jobId) {
  try {
    const { job } = await api(`/api/jobs/${jobId}`);
    $('credsMsg').innerHTML = (job.logs || []).slice(-2).join('<br/>');
    $('twoFaModal').classList.toggle('open', job.status === 'waiting_2fa');
    if (job.status === 'running' || job.status === 'waiting_2fa') {
      setTimeout(() => pollConnectionTest(jobId), 2000);
    } else {
      $('btnSaveCreds').disabled = false;
      await refreshSessionAndBrands();
    }
  } catch {
    $('btnSaveCreds').disabled = false;
  }
}

$('btnClearSessions').addEventListener('click', async () => {
  await api(`/api/brands/${activeBrandId}/sessions/clear`, { method: 'POST', body: JSON.stringify({ platform: 'all' }) });
  $('credsMsg').textContent = '🧹 Sesiones limpiadas correctamente.';
});

$('btnAnalyze').addEventListener('click', async () => {
  $('btnAnalyze').disabled = true;
  $('analyzeResult').textContent = '🔍 Analizando tu página y diseñando tus 3 Historias + Video Reel...';
  try {
    const res = await api('/api/analyzer', {
      method: 'POST',
      body: JSON.stringify({
        brandId: activeBrandId,
        platform: $('anPlatform').value,
        sourceUrl: $('anSource').value.trim(),
        handle: $('anSource').value.trim(),
        businessName: $('anName').value.trim(),
        niche: $('anNiche').value.trim(),
        whatsapp: $('anWa').value.trim()
      })
    });
    $('analyzeResult').innerHTML = `✅ <strong>${res.analyzed.name}</strong> analizada con éxito. Se generaron 3 temas personalizados listos.`;
    await refreshSessionAndBrands();
    document.querySelector('[data-stab="generar"]').click();
  } catch (err) {
    $('analyzeResult').textContent = `❌ ${err.message}`;
  } finally {
    $('btnAnalyze').disabled = false;
  }
});

function renderBatchPreviews(job) {
  if (!job?.manifest) return;
  const m = job.manifest;
  const cards = [];
  for (const s of m.stories || []) {
    cards.push(`
      <div class="media-3d">
        <img src="${API_BASE}/api/batches/${job.id}/${s.fileName}?t=${Date.now()}" alt="${s.title}" />
        <span>Historia ${s.index}/3 · ${s.title}</span>
      </div>
    `);
  }
  if (m.feedFlyer) {
    cards.push(`
      <div class="media-3d">
        <img src="${API_BASE}/api/batches/${job.id}/${m.feedFlyer.fileName}?t=${Date.now()}" alt="Flyer Feed" />
        <span>Feed 4:5 · ${m.feedFlyer.title}</span>
      </div>
    `);
  }
  if (m.feedReel) {
    cards.push(`
      <div class="media-3d">
        <video controls playsinline src="${API_BASE}/api/batches/${job.id}/${m.feedReel.fileName}?t=${Date.now()}"></video>
        <span>Video Reel MP4</span>
      </div>
    `);
  }
  $('previewGrid').innerHTML = cards.join('');
}

async function pollJob(jobId) {
  clearTimeout(pollTimer);
  try {
    const { job } = await api(`/api/jobs/${jobId}`);
    $('consoleBox').innerHTML = (job.logs || []).map((l) => `<div>${l}</div>`).join('');
    $('consoleBox').scrollTop = $('consoleBox').scrollHeight;
    $('jobStatusLine').textContent = job.status === 'completed' ? '✅ ¡Contenido listo!' : `Estado: ${job.status.toUpperCase()}`;
    if (job.manifest) renderBatchPreviews(job);
    $('twoFaModal').classList.toggle('open', job.status === 'waiting_2fa');
    if (job.status === 'running' || job.status === 'waiting_2fa') {
      pollTimer = setTimeout(() => pollJob(jobId), 2000);
    } else {
      $('btnPreview').disabled = false;
      $('btnPublish').disabled = false;
    }
  } catch {
    $('btnPreview').disabled = false;
    $('btnPublish').disabled = false;
  }
}

async function launchJob(mode) {
  const targets = selectedChannels();
  $('btnPreview').disabled = true;
  $('btnPublish').disabled = true;
  $('consoleBox').textContent = '✨ Preparando tus diseños 3D + rosado...';
  try {
    const { job } = await api('/api/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ brandId: activeBrandId, mode, targets })
    });
    currentJobId = job.id;
    pollJob(job.id);
  } catch (err) {
    $('consoleBox').textContent = err.message;
    $('btnPreview').disabled = false;
    $('btnPublish').disabled = false;
    if (err.recommendedPlan) openCheckoutForPlan(err.recommendedPlan);
  }
}

$('btnPreview').addEventListener('click', () => launchJob('preview'));
$('btnPublish').addEventListener('click', () => launchJob('publish'));

$('btnSend2FA').addEventListener('click', async () => {
  const code = $('twoFaInput').value.trim();
  if (!code || !currentJobId) return;
  await api(`/api/jobs/${currentJobId}/2fa`, { method: 'POST', body: JSON.stringify({ code }) });
  $('twoFaInput').value = '';
  $('twoFaModal').classList.remove('open');
});

$('btnSaveSchedule').addEventListener('click', async () => {
  try {
    await api(`/api/brands/${activeBrandId}/schedule`, {
      method: 'POST',
      body: JSON.stringify({ enabled: $('schedEnabled').value === 'true', time: $('schedTime').value, targets: selectedChannels() })
    });
    $('schedMsg').textContent = '✅ Horario diario activado.';
  } catch (err) {
    $('schedMsg').textContent = `⚠️ ${err.message}`;
  }
});

$('btnSaveBrand').addEventListener('click', async () => {
  try {
    await api('/api/brands', {
      method: 'POST',
      body: JSON.stringify({
        id: activeBrandId,
        name: $('mName').value.trim(),
        uniqueBadge: $('mBadge').value.trim(),
        website: $('mWeb').value.trim(),
        whatsapp: $('mWa').value.trim(),
        palette: $('mPalette').value
      })
    });
    const f = $('mLogoFile').files[0];
    if (f) {
      const fd = new FormData();
      fd.append('logo', f);
      await api(`/api/brands/${activeBrandId}/logo`, { method: 'POST', body: fd });
    }
    $('brandMsg').textContent = '✅ Marca actualizada.';
    await refreshSessionAndBrands();
  } catch (err) {
    $('brandMsg').textContent = `❌ ${err.message}`;
  }
});

$('btnNewBrand').addEventListener('click', async () => {
  const name = prompt('Nombre de tu nueva marca:');
  if (!name) return;
  try {
    const res = await api('/api/brands', { method: 'POST', body: JSON.stringify({ name }) });
    activeBrandId = res.brand.id;
    await refreshSessionAndBrands();
  } catch (err) {
    alert(err.message);
  }
});

// Registrar descarga APK y verificar retorno automático de Mercado Pago
$('btnDlAndroid')?.addEventListener('click', () => {
  fetch(`${API_BASE}/api/events/app-download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ platform: 'ANDROID_APK', source: 'landing' })
  }).catch(() => {});
});

(async () => {
  await refreshRecommendedPlan();
  await refreshSessionAndBrands().catch(() => {});
  const qs = new URLSearchParams(window.location.search);
  if (qs.get('mp_status') && authToken) {
    const preId = qs.get('preapproval_id') || '';
    const payId = qs.get('payment_id') || qs.get('collection_id') || '';
    await api(`/api/plans/verify-return?preapproval_id=${encodeURIComponent(preId)}&payment_id=${encodeURIComponent(payId)}`).catch(() => {});
    await refreshSessionAndBrands().catch(() => {});
    window.history.replaceState({}, '', '/');
  }
})();
