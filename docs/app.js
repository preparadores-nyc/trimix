'use strict';

const API_BASE = window.TRIMIX_API_BASE || '';
let brands = [];
let activeBrandId = localStorage.getItem('trimix_brand') || 'preparadores-nyc';
let currentJobId = null;
let pollTimer = null;

const $ = (id) => document.getElementById(id);

async function api(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: {
      ...(opts.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(opts.headers || {})
    }
  });
  const json = await res.json();
  if (!res.ok || json.ok === false) {
    throw new Error(json.error || `HTTP ${res.status}`);
  }
  return json;
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    $(`tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'historial') loadJobsHistory();
  });
});

function currentBrand() {
  return brands.find((b) => b.id === activeBrandId) || brands[0];
}

function renderBrandSelect() {
  const sel = $('brandSelect');
  sel.innerHTML = brands
    .map((b) => `<option value="${b.id}" ${b.id === activeBrandId ? 'selected' : ''}>${b.name}</option>`)
    .join('');
}

function fillBrandPanels() {
  const b = currentBrand();
  if (!b) return;
  activeBrandId = b.id;
  localStorage.setItem('trimix_brand', b.id);

  // Schedule
  $('schedEnabled').value = String(Boolean(b.schedule?.enabled));
  $('schedTime').value = b.schedule?.time || '11:00';

  // Quick cred status
  const c = b.credentials || {};
  $('credQuickStatus').innerHTML = `
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <span class="badge ${c.facebook?.configured ? 'ok' : 'warn'}">FB ${c.facebook?.configured ? 'OK (' + c.facebook.maskedUser + ')' : 'Falta clave'}</span>
      <span class="badge ${c.instagram?.configured ? 'ok' : 'warn'}">IG ${c.instagram?.configured ? 'OK' : 'Falta clave'}</span>
      <span class="badge ${c.tiktok?.configured ? 'ok' : 'warn'}">TikTok ${c.tiktok?.configured ? 'OK (' + c.tiktok.maskedUser + ')' : 'Falta clave'}</span>
    </div>
  `;

  // Claves tab badges & masked fields
  $('fbBadge').className = `badge ${c.facebook?.configured ? 'ok' : 'warn'}`;
  $('fbBadge').textContent = c.facebook?.configured ? `Configurada (${c.facebook.maskedUser})` : 'Sin configurar';
  $('fbPageName').value = c.facebook?.pageName || '';
  $('fbBizId').value = c.facebook?.businessId || '';
  $('fbAssetId').value = c.facebook?.assetId || '';
  $('fbPass').value = '';

  $('igBadge').className = `badge ${c.instagram?.configured ? 'ok' : 'warn'}`;
  $('igBadge').textContent = c.instagram?.configured ? 'IG Lista' : 'IG sin configurar';
  $('igViaMeta').value = String(c.instagram?.viaMetaSuite !== false);
  $('igPass').value = '';

  $('tkBadge').className = `badge ${c.tiktok?.configured ? 'ok' : 'warn'}`;
  $('tkBadge').textContent = c.tiktok?.configured ? `TikTok OK (${c.tiktok.maskedUser})` : 'TikTok sin configurar';
  $('tkPass').value = '';

  // Brand tab
  $('mName').value = b.name || '';
  $('mBadge').value = b.uniqueBadge || '';
  $('mWeb').value = b.website || '';
  $('mWa').value = b.whatsapp || '';
  $('mPalette').value = b.palette || 'nycCoral';
  $('mLogoUrl').value = b.logoUrl || '';
  $('mTopicsJson').value = JSON.stringify(b.topics || [], null, 2);
}

async function loadBrands() {
  const res = await api('/api/brands');
  brands = res.brands || [];
  if (!brands.some((b) => b.id === activeBrandId) && brands[0]) {
    activeBrandId = brands[0].id;
  }
  renderBrandSelect();
  fillBrandPanels();
}

$('brandSelect').addEventListener('change', (e) => {
  activeBrandId = e.target.value;
  fillBrandPanels();
});

function selectedTargets() {
  const t = [];
  if ($('tgtFb').checked) t.push('facebook');
  if ($('tgtIg').checked) t.push('instagram');
  if ($('tgtTk').checked) t.push('tiktok');
  return t;
}

function renderBatchPreviews(job) {
  const grid = $('previewGrid');
  if (!job?.manifest) return;
  const m = job.manifest;
  const cards = [];

  for (const s of m.stories || []) {
    cards.push(`
      <div class="media-card">
        <img src="${API_BASE}/api/batches/${job.id}/${s.fileName}?t=${Date.now()}" alt="${s.title}" />
        <span>Historia ${s.index}/3 · ${s.title}</span>
      </div>
    `);
  }
  if (m.feedFlyer) {
    cards.push(`
      <div class="media-card">
        <img src="${API_BASE}/api/batches/${job.id}/${m.feedFlyer.fileName}?t=${Date.now()}" alt="Feed Flyer" />
        <span>Feed 4:5 · ${m.feedFlyer.title}</span>
      </div>
    `);
  }
  if (m.feedReel) {
    cards.push(`
      <div class="media-card">
        <video controls playsinline src="${API_BASE}/api/batches/${job.id}/${m.feedReel.fileName}?t=${Date.now()}"></video>
        <span>Video Reel MP4 (${m.feedReel.durationSec || 8}s)</span>
      </div>
    `);
  }
  grid.innerHTML = cards.join('');
}

async function pollJob(jobId) {
  clearTimeout(pollTimer);
  try {
    const { job } = await api(`/api/jobs/${jobId}`);
    $('consoleBox').textContent = (job.logs || []).join('\n');
    $('consoleBox').scrollTop = $('consoleBox').scrollHeight;
    $('jobStatusLine').textContent = `Estado actual (${job.mode}): ${job.status.toUpperCase()}`;

    if (job.manifest) renderBatchPreviews(job);

    if (job.status === 'waiting_2fa') {
      $('twoFaModal').classList.add('open');
    } else {
      $('twoFaModal').classList.remove('open');
    }

    if (job.status === 'running' || job.status === 'waiting_2fa') {
      pollTimer = setTimeout(() => pollJob(jobId), 2000);
    } else {
      $('btnPreview').disabled = false;
      $('btnPublish').disabled = false;
      loadBrands();
    }
  } catch (err) {
    $('jobStatusLine').textContent = `Error consultando progreso: ${err.message}`;
    $('btnPreview').disabled = false;
    $('btnPublish').disabled = false;
  }
}

async function launchJob(mode) {
  const targets = selectedTargets();
  if (mode === 'publish' && !targets.length) {
    alert('Selecciona al menos una red social.');
    return;
  }
  $('btnPreview').disabled = true;
  $('btnPublish').disabled = true;
  $('consoleBox').textContent = 'Iniciando Playwright headless...';
  try {
    const { job } = await api('/api/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ brandId: activeBrandId, mode, targets })
    });
    currentJobId = job.id;
    pollJob(job.id);
  } catch (err) {
    $('jobStatusLine').textContent = `Error: ${err.message}`;
    $('btnPreview').disabled = false;
    $('btnPublish').disabled = false;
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
  await api(`/api/brands/${activeBrandId}/schedule`, {
    method: 'POST',
    body: JSON.stringify({
      enabled: $('schedEnabled').value === 'true',
      time: $('schedTime').value,
      timezone: 'America/Santiago',
      targets: selectedTargets()
    })
  });
  await loadBrands();
  $('jobStatusLine').textContent = 'Programación diaria guardada.';
});

$('btnSaveCreds').addEventListener('click', async () => {
  const payload = {
    facebook: {
      ...( $('fbEmail').value.trim() ? { email: $('fbEmail').value.trim() } : {} ),
      ...( $('fbPass').value ? { password: $('fbPass').value } : {} ),
      pageName: $('fbPageName').value.trim(),
      businessId: $('fbBizId').value.trim(),
      assetId: $('fbAssetId').value.trim()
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
  };
  await api(`/api/brands/${activeBrandId}/credentials`, { method: 'POST', body: JSON.stringify(payload) });
  await loadBrands();
  $('credsSavedMsg').textContent = '✅ Claves cifradas con AES-256-GCM y guardadas en tu servidor.';
});

$('btnClearSessions').addEventListener('click', async () => {
  await api(`/api/brands/${activeBrandId}/sessions/clear`, { method: 'POST', body: JSON.stringify({ platform: 'all' }) });
  await loadBrands();
  $('credsSavedMsg').textContent = '🧹 Cookies de sesión limpiadas.';
});

$('btnSaveBrand').addEventListener('click', async () => {
  try {
    const topics = JSON.parse($('mTopicsJson').value);
    await api('/api/brands', {
      method: 'POST',
      body: JSON.stringify({
        id: activeBrandId,
        name: $('mName').value.trim(),
        uniqueBadge: $('mBadge').value.trim(),
        website: $('mWeb').value.trim(),
        whatsapp: $('mWa').value.trim(),
        palette: $('mPalette').value,
        logoUrl: $('mLogoUrl').value.trim(),
        topics
      })
    });
    const file = $('mLogoFile').files[0];
    if (file) {
      const fd = new FormData();
      fd.append('logo', file);
      await api(`/api/brands/${activeBrandId}/logo`, { method: 'POST', body: fd });
    }
    await loadBrands();
    $('brandSavedMsg').textContent = '✅ Marca y servicios actualizados.';
  } catch (err) {
    $('brandSavedMsg').textContent = `❌ Error: ${err.message}`;
  }
});

$('btnNewBrand').addEventListener('click', async () => {
  const name = prompt('Nombre de la nueva marca o negocio:');
  if (!name) return;
  const res = await api('/api/brands', { method: 'POST', body: JSON.stringify({ name }) });
  activeBrandId = res.brand.id;
  await loadBrands();
});

async function loadJobsHistory() {
  const { jobs } = await api('/api/jobs');
  $('jobsList').innerHTML = (jobs || []).length
    ? jobs.map((j) => `
      <div class="card" style="box-shadow:none;padding:14px;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong>${j.brandName} · ${j.mode.toUpperCase()}</strong>
          <span class="badge ${j.status === 'completed' ? 'ok' : j.status === 'failed' ? 'err' : 'warn'}">${j.status}</span>
        </div>
        <div class="muted" style="margin-top:4px;">ID: ${j.id} · ${new Date(j.createdAt).toLocaleString('es-CL')}</div>
      </div>
    `).join('')
    : '<p class="muted">Aún no hay ejecuciones registradas.</p>';
}

$('btnRefreshJobs').addEventListener('click', loadJobsHistory);

loadBrands().catch((err) => {
  $('healthBadge').className = 'badge err';
  $('healthBadge').textContent = `Sin conexión (${err.message})`;
});
