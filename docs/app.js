'use strict';

const API_BASE = window.TRIMIX_API_BASE || '';
let authToken = localStorage.getItem('trimix_token') || '';
let currentUser = null;
let currentPlan = null;
let brands = [];
let activeBrandId = '';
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
    throw err;
  }
  return json;
}

// Efecto 3D interactivo al mover el mouse sobre el Hero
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
  if ($('chkIg').checked) arr.push('instagram');
  if ($('chkFb').checked) arr.push('facebook');
  if ($('chkTk').checked) arr.push('tiktok');
  return arr;
}

async function refreshRecommendedPlan() {
  ['Ig', 'Fb', 'Tk'].forEach((k) => {
    const chk = $(`chk${k}`);
    const tile = $(`tile-${k.toLowerCase()}`);
    if (tile) tile.classList.toggle('on', chk.checked);
  });
  try {
    const channels = selectedChannels();
    const { recommended } = await api('/api/plans/recommend', {
      method: 'POST',
      body: JSON.stringify({ channels, wantVideoReels: true, wantDailyAuto: true })
    });
    $('planRecommenderBox').innerHTML = `Plan sugerido para tus redes (${channels.length || 1}): <span style="color:var(--pink);">${recommended.name} (${recommended.billingLabel})</span>`;
  } catch {}
}

['chkIg', 'chkFb', 'chkTk'].forEach((id) => {
  $(id).addEventListener('change', refreshRecommendedPlan);
});

async function refreshSessionAndBrands() {
  const me = await api('/api/auth/me');
  currentUser = me.user;
  currentPlan = me.plan;

  const planLabel = `${currentPlan.name}${currentUser && !me.isGuest ? ` · ${currentUser.name}` : ''}`;
  $('navPlanBadge').textContent = currentPlan.name;
  $('studioPlanChip').textContent = `Plan: ${planLabel}`;
  $('authUserBox').innerHTML = me.isGuest
    ? `<span class="badge warn">Modo Visitante (Demo Gratis)</span>`
    : `<span class="badge ok">Conectado: ${currentUser.email} · Plan ${currentPlan.name}</span> <button id="btnLogout" class="pill-nav" style="margin-left:8px;padding:4px 10px;">Salir</button>`;

  const lo = $('btnLogout');
  if (lo) {
    lo.addEventListener('click', async () => {
      authToken = '';
      localStorage.removeItem('trimix_token');
      await refreshSessionAndBrands();
    });
  }

  const res = await api('/api/brands');
  brands = res.brands || [];
  if (!brands.some((b) => b.id === activeBrandId) && brands[0]) {
    activeBrandId = brands[0].id;
  }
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
    $('fbPageName').value = c.facebook?.pageName || '';
    $('igViaMeta').value = String(c.instagram?.viaMetaSuite !== false);
  }
}

$('brandSelect').addEventListener('change', (e) => {
  activeBrandId = e.target.value;
  refreshSessionAndBrands();
});

// Elegir Plan desde la grilla 3D
document.querySelectorAll('.btn-choose-plan').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const planId = btn.dataset.plan;
    if (!authToken) {
      $('authModal').classList.add('open');
      $('authMsg').textContent = 'Crea tu cuenta gratis o inicia sesión para activar este plan.';
      return;
    }
    try {
      await api('/api/auth/plan', { method: 'POST', body: JSON.stringify({ planId }) });
      await refreshSessionAndBrands();
      document.getElementById('estudio').scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      alert(err.message);
    }
  });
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

$('btnSaveCreds').addEventListener('click', async () => {
  try {
    await api(`/api/brands/${activeBrandId}/credentials`, {
      method: 'POST',
      body: JSON.stringify({
        facebook: {
          ...( $('fbEmail').value.trim() ? { email: $('fbEmail').value.trim() } : {} ),
          ...( $('fbPass').value ? { password: $('fbPass').value } : {} ),
          pageName: $('fbPageName').value.trim()
        },
        instagram: {
          ...( $('igUser').value.trim() ? { username: $('igUser').value.trim() } : {} ),
          ...( $('igPass').value ? { password: $('igPass').value } : {} ),
          viaMetaSuite: $('igViaMeta').value === 'true'
        },
        tiktok: {
          ...( $('tkUser').value.trim() ? { username: $('tkUser').value.trim() } : {} ),
          ...( $('tkPass').value ? { password: $('tkPass').value } : {} )
        }
      })
    });
    $('credsMsg').textContent = '✅ Cuentas conectadas de forma segura y cifrada.';
    await refreshSessionAndBrands();
  } catch (err) {
    $('credsMsg').textContent = `❌ ${err.message}`;
  }
});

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
    $('analyzeResult').innerHTML = `✅ <strong>${res.analyzed.name}</strong> analizada con éxito. Se generaron 3 temas personalizados listos para tus Historias y Reel.`;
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
    if (err.recommendedPlan) {
      document.getElementById('planes').scrollIntoView({ behavior: 'smooth' });
    }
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
      body: JSON.stringify({
        enabled: $('schedEnabled').value === 'true',
        time: $('schedTime').value,
        targets: selectedChannels()
      })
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

refreshRecommendedPlan();
refreshSessionAndBrands().catch(() => {});
