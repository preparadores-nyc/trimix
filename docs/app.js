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
let myTemplates = [];
let contentAngleOptions = [];
let aiEngineStatus = { enabled: false, primaryModel: 'gemini-3.1-flash-image-preview' };

const $ = (id) => document.getElementById(id);
function escHtml(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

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

// Menú lateral limpio (3 pasos)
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
  });
});

// Tabs del Estudio (3 pasos limpios)
document.querySelectorAll('.stab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.stab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.spanel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    $(`spanel-${btn.dataset.stab}`)?.classList.add('active');
    if (btn.dataset.stab === 'generar') {
      updateLaunchSummary();
    }
  });
});

function selectedChannels() {
  const arr = [];
  if ($('chkIg')?.checked) arr.push('instagram');
  if ($('chkFb')?.checked) arr.push('facebook');
  return arr.length ? arr : ['instagram'];
}

['chkIg', 'chkFb'].forEach((id) => {
  $(id)?.addEventListener('change', () => {
    ['Ig', 'Fb'].forEach((k) => {
      const chk = $(`chk${k}`);
      const tile = $(`tile-${k.toLowerCase()}`);
      if (tile && chk) tile.classList.toggle('on', chk.checked);
    });
  });
});

function getActiveBrandObj() {
  return brands.find((x) => x.id === activeBrandId) || brands[0] || null;
}

async function loadMyTemplatesAndAngles(force = false) {
  if (!force && contentAngleOptions.length && myTemplates) return;
  try {
    const [res, angRes] = await Promise.all([
      api('/api/templates'),
      contentAngleOptions.length ? Promise.resolve({ options: contentAngleOptions }) : api('/api/content-angles').catch(() => ({ options: [] }))
    ]);
    myTemplates = Array.isArray(res.templates) ? res.templates : [];
    if (res.aiEngine) aiEngineStatus = res.aiEngine;
    if (Array.isArray(angRes?.options) && angRes.options.length) {
      contentAngleOptions = angRes.options;
    }
  } catch {}
}

function resolveStyleName(brand) {
  const sid = brand?.storyTemplateId || 'ai-auto';
  if (sid && String(sid).startsWith('custom_')) {
    const found = myTemplates.find((t) => t.id === sid);
    if (found) return `⭐ ${found.name}`;
  }
  return '✨ IA Nano Banana Libre';
}

function updateAiEngineUi() {
  const enabled = Boolean(aiEngineStatus?.enabled || authConfig?.aiEngine?.enabled);
  const badge = $('aiEngineBadge');
  if (badge) {
    badge.textContent = enabled ? '✨ Nano Banana IA Activo' : '⚠️ Falta GEMINI_API_KEY';
    badge.className = enabled ? 'badge ok' : 'badge warn';
  }
  if ($('aiKeyWarningBox')) {
    $('aiKeyWarningBox').style.display = enabled ? 'none' : 'block';
  }
}

function updateLaunchSummary() {
  const b = getActiveBrandObj();
  if (!b) return;
  if ($('sumBrandName')) $('sumBrandName').textContent = b.name || 'Tu Marca';
  if ($('sumStyleName')) $('sumStyleName').textContent = resolveStyleName(b);

  const customTopicVal = ($('customTopicInput')?.value || b.customTopic || '').trim();
  const focusVal = $('productFocusSelect')?.value || 'auto';
  const prods = Array.isArray(b.products) ? b.products : [];
  let topicLabel = '🔄 Rotación diaria automática';
  if (customTopicVal) {
    topicLabel = `🎯 "${customTopicVal}"`;
  } else if (focusVal !== 'auto' && prods[Number(focusVal)]) {
    topicLabel = `📦 ${prods[Number(focusVal)].name}`;
  } else if (prods.length) {
    const daySeed = Math.floor(Date.now() / 86400000);
    const todayP = prods[Math.abs(daySeed) % prods.length];
    topicLabel = `🔄 Hoy: ${todayP.name} (1 nuevo cada día)`;
  }
  if ($('sumTopicName')) $('sumTopicName').textContent = topicLabel;
}

function renderMultiPagesPanel() {
  const grid = $('multiPagesGrid');
  if (!grid) return;
  const active = getActiveBrandObj();
  const oauthPagesCount = active?.credentials?.facebook?.oauthPages?.length || 0;
  if ($('btnSyncAllMetaPages')) {
    $('btnSyncAllMetaPages').style.display = oauthPagesCount > 1 ? 'inline-flex' : 'none';
  }

  grid.innerHTML = brands.map((b) => {
    const isAct = b.id === activeBrandId;
    const c = b.credentials || {};
    const fbName = c.facebook?.oauthPageName || b.name || 'Sin nombre';
    const igHandle = c.instagram?.oauthUsername || '';
    const statusBadge = c.facebook?.oauthConnected && c.instagram?.oauthConnected
      ? '<span class="badge ok">✅ FB + IG</span>'
      : c.facebook?.oauthConnected
        ? '<span class="badge warn">⚠️ Solo FB</span>'
        : '<span class="badge">⏳ Sin OAuth</span>';
    const prodsCount = Array.isArray(b.products) ? b.products.length : 0;
    const styleName = resolveStyleName(b);
    return `
      <div class="mp-card ${isAct ? 'active' : ''}">
        <div class="mp-card-head">
          <div>
            <strong style="font-size:13.5px;display:block;">${isAct ? '● ' : ''}${escHtml(fbName)}</strong>
            <div style="font-size:11.5px;color:var(--muted);">${igHandle ? escHtml(igHandle) : 'Instagram sin vincular'}</div>
          </div>
          ${statusBadge}
        </div>
        <div class="mp-card-meta">
          <div>📦 <strong>${prodsCount}</strong> productos · ${escHtml(styleName)}</div>
        </div>
        <div class="mp-card-actions">
          <button type="button" class="pill-nav" style="font-size:11.5px;padding:4px 9px;" data-mp-select="${escHtml(b.id)}">${isAct ? '✓ Activa' : 'Usar'}</button>
          <button type="button" class="pill-nav pink" style="font-size:11.5px;padding:4px 9px;" data-mp-style="${escHtml(b.id)}">✨ Tema y Estilo</button>
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('[data-mp-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeBrandId = btn.dataset.mpSelect;
      refreshSessionAndBrands();
    });
  });
  grid.querySelectorAll('[data-mp-style]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      activeBrandId = btn.dataset.mpStyle;
      await refreshSessionAndBrands();
      document.querySelector('.stab[data-stab="estilo"]')?.click();
    });
  });
}

function renderDeepProfileBox(b) {
  const box = $('deepProfileBox');
  const prodBox = $('detectedProductsBox');
  if (!box) return;
  const dp = b?.deepProfile;
  const prods = Array.isArray(b?.products) ? b.products : [];

  if (!dp && !prods.length) {
    box.style.display = 'none';
    if (prodBox) prodBox.style.display = 'none';
    return;
  }

  if (dp) {
    const sourcesTxt = (dp.sources || []).length ? dp.sources.join(' + ') : 'Perfil analizado';
    box.style.display = 'block';
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <strong>🧠 Perfil analizado</strong>
        <span class="badge ok">${escHtml(sourcesTxt)} · ${prods.length} productos</span>
      </div>
      <div style="margin-top:5px;color:var(--muted);font-size:12px;">${escHtml(dp.summary || '')}</div>
    `;
  } else {
    box.style.display = 'none';
  }

  if (prodBox) {
    if (prods.length) {
      const daySeed = Math.floor(Date.now() / 86400000);
      const todayIdx = Math.abs(daySeed) % prods.length;
      prodBox.style.display = 'block';
      prodBox.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <strong style="font-size:12.5px;">📦 Productos detectados (${prods.length})</strong>
          <button type="button" class="pill-nav" style="font-size:11px;" data-jump-estilo="1">Elegir tema / estilo →</button>
        </div>
        <div class="deep-tags-row">
          ${prods.slice(0, 10).map((p, i) => `<span class="deep-chip ${i === todayIdx ? 'pink' : ''}">${i === todayIdx ? '🔥 ' : ''}${escHtml(p.name)}${p.price ? ` · ${escHtml(p.price)}` : ''}</span>`).join('')}
          ${prods.length > 10 ? `<span class="deep-chip">+${prods.length - 10} más</span>` : ''}
        </div>
      `;
      prodBox.querySelector('[data-jump-estilo]')?.addEventListener('click', () => {
        document.querySelector('.stab[data-stab="estilo"]')?.click();
      });
    } else {
      prodBox.style.display = 'none';
    }
  }
}

function renderContentAndTopicTab(b) {
  if (!b) return;
  const grid = $('contentAnglesGrid');
  const rotBox = $('dailyRotationBox');
  const sel = $('productFocusSelect');

  if ($('customTopicInput')) {
    $('customTopicInput').value = b.customTopic || '';
  }
  if ($('contentCustomPrompt')) {
    $('contentCustomPrompt').value = b.contentCustomPrompt || '';
  }

  const selected = new Set(Array.isArray(b.contentAngles) && b.contentAngles.length
    ? b.contentAngles
    : ['detallar_pedido', 'como_solicitar', 'beneficios_diferenciales']);

  if (grid && contentAngleOptions.length) {
    grid.innerHTML = contentAngleOptions.map((opt) => {
      const checked = selected.has(opt.id);
      return `
        <label class="angle-card compact ${checked ? 'selected' : ''}" data-angle-id="${escHtml(opt.id)}">
          <input type="checkbox" value="${escHtml(opt.id)}" ${checked ? 'checked' : ''} />
          <div>
            <strong>${opt.icon || '✨'} ${escHtml(opt.label)}</strong>
          </div>
        </label>
      `;
    }).join('');
    grid.querySelectorAll('.angle-card input').forEach((inp) => {
      inp.addEventListener('change', () => {
        inp.closest('.angle-card')?.classList.toggle('selected', inp.checked);
      });
    });
  }

  const prods = Array.isArray(b.products) ? b.products : [];
  const daySeed = Math.floor(Date.now() / 86400000);
  const todayIdx = prods.length ? Math.abs(daySeed) % prods.length : 0;
  const nextIdx = prods.length > 1 ? (todayIdx + 1) % prods.length : 0;

  if (sel) {
    const prevVal = sel.value || 'auto';
    const todayP = prods[todayIdx];
    sel.innerHTML = [
      `<option value="auto">🔄 Automático — Hoy: ${escHtml(todayP?.name || 'Rotación diaria')} (1 nuevo cada día)</option>`,
      ...prods.map((p, i) => `<option value="${i}">${i + 1}. ${escHtml(p.name)}${p.price ? ` (${escHtml(p.price)})` : ''}</option>`)
    ].join('');
    if ([...sel.options].some((o) => o.value === prevVal)) sel.value = prevVal;
  }

  if (rotBox) {
    if (!prods.length) {
      rotBox.innerHTML = `<div style="font-size:12px;color:var(--muted);">Aún no hay productos detectados. Analiza tu página en el Paso 1 o agrega uno abajo.</div>`;
    } else {
      rotBox.innerHTML = prods.map((p, i) => {
        const isToday = i === todayIdx;
        const isNext = prods.length > 1 && i === nextIdx;
        return `
          <div class="prod-item-row ${isToday ? 'today' : ''}">
            <div style="flex:1;min-width:0;">
              <strong style="font-size:12.5px;">${i + 1}. ${escHtml(p.name)} ${p.price ? `<span style="color:var(--pink);">(${escHtml(p.price)})</span>` : ''}</strong>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              ${isToday ? '<span class="badge ok">🔥 HOY</span>' : isNext ? '<span class="badge warn">MAÑANA</span>' : ''}
              <button type="button" class="pill-nav" style="font-size:10.5px;padding:2px 7px;" data-del-prod="${i}">✕</button>
            </div>
          </div>
        `;
      }).join('');
      rotBox.querySelectorAll('[data-del-prod]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const idx = Number(btn.dataset.delProd);
          const nextProds = prods.filter((_, i) => i !== idx);
          await api('/api/brands', { method: 'POST', body: JSON.stringify({ id: activeBrandId, products: nextProds }) });
          await refreshSessionAndBrands();
        });
      });
    }
  }
}

async function saveBrandStyleSelection(templateId) {
  if (!activeBrandId) return;
  try {
    await api('/api/brands', {
      method: 'POST',
      body: JSON.stringify({
        id: activeBrandId,
        storyTemplateId: templateId,
        feedTemplateId: templateId
      })
    });
    await refreshSessionAndBrands();
  } catch (err) {
    alert(err.message);
  }
}

function renderMyTemplatesGallery() {
  const grid = $('tplGalleryGrid');
  if (!grid) return;

  const b = getActiveBrandObj();
  const activeTplId = (b?.storyTemplateId && String(b.storyTemplateId).startsWith('custom_')) ? b.storyTemplateId : 'ai-auto';
  const isAiAuto = activeTplId === 'ai-auto';

  if ($('tplActiveStyleBadge')) {
    $('tplActiveStyleBadge').textContent = resolveStyleName(b);
  }
  if ($('aiAutoStyleCard')) {
    $('aiAutoStyleCard').classList.toggle('active', isAiAuto);
  }
  if ($('btnUseAiAuto')) {
    $('btnUseAiAuto').textContent = isAiAuto ? '✓ Usando IA Libre' : 'Usar IA Libre';
  }
  if ($('tplCountBadge')) {
    $('tplCountBadge').textContent = `${myTemplates.length} template${myTemplates.length === 1 ? '' : 's'}`;
  }

  if (!myTemplates.length) {
    grid.innerHTML = `
      <div class="empty-my-tpls">
        <strong>Aún no subes templates propios</strong>
        <p>Puedes generar ya mismo con <strong>✨ IA Nano Banana Libre</strong>, o subir arriba una imagen de flyer cuyo estilo quieras que la IA imite reemplazando lo publicitado ahí por tu tema/producto.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = myTemplates.map((t) => {
    const isSel = activeTplId === t.id;
    const imgSrc = t.referenceImageUrl ? `${API_BASE}${t.referenceImageUrl}` : `${API_BASE}/api/templates/${encodeURIComponent(t.id)}/thumb.svg`;
    const subj = t.aiStyleGuide?.originalSubject || '';
    return `
      <article class="tpl-card ${isSel ? 'sel-story' : ''}">
        <div class="tpl-thumb-wrap ref-img-wrap">
          <div class="tpl-selected-tags">
            ${isSel ? '<span class="tpl-sel-pill">✓ Estilo Activo</span>' : '<span class="tpl-sel-pill" style="background:#0d1117;">⭐ Mi Template</span>'}
          </div>
          <img src="${imgSrc}" alt="${escHtml(t.name)}" loading="lazy" />
        </div>
        <div class="tpl-body">
          <div class="tpl-title-row">
            <strong>${escHtml(t.name)}</strong>
            <button type="button" class="pill-nav" style="padding:2px 7px;font-size:10.5px;color:#dc2626;border-color:#fca5a5;" data-del-custom="${escHtml(t.id)}">🗑️</button>
          </div>
          <div class="tpl-desc">${subj ? `Se reemplazará: ${escHtml(subj)}` : escHtml(t.tagline || 'Nano Banana recrea este estilo con tu tema.')}</div>
          <div style="margin-top:8px;">
            <button type="button" class="tpl-act-btn ${isSel ? 'active' : ''}" style="width:100%;" data-use-tpl="${escHtml(t.id)}">
              ${isSel ? '✓ Activo para Historias y Feed' : '✨ Usar este estilo IA'}
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('[data-use-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => saveBrandStyleSelection(btn.dataset.useTpl));
  });
  grid.querySelectorAll('[data-del-custom]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm('¿Eliminar este template de Mis Templates?')) return;
      await api(`/api/templates/custom/${encodeURIComponent(btn.dataset.delCustom)}`, { method: 'DELETE' });
      if (activeTplId === btn.dataset.delCustom) {
        await saveBrandStyleSelection('ai-auto');
      }
      await loadMyTemplatesAndAngles(true);
      renderMyTemplatesGallery();
      updateLaunchSummary();
    });
  });
}

$('btnUseAiAuto')?.addEventListener('click', () => saveBrandStyleSelection('ai-auto'));
$('customTopicInput')?.addEventListener('input', updateLaunchSummary);
$('productFocusSelect')?.addEventListener('change', updateLaunchSummary);

async function refreshSessionAndBrands() {
  const [cfgRes, plansRes, me] = await Promise.all([
    api('/api/auth/config').catch(() => ({})),
    api('/api/plans').catch(() => ({ plans: [] })),
    api('/api/auth/me'),
    loadMyTemplatesAndAngles(true)
  ]);
  authConfig = cfgRes || {};
  if (cfgRes?.aiEngine) aiEngineStatus = cfgRes.aiEngine;
  plansList = plansRes.plans || [];
  currentUser = me.user;
  currentPlan = me.plan;

  updateAiEngineUi();

  const planLabel = `${currentPlan.name}${currentUser && !me.isGuest ? ` · ${currentUser.name}` : ''}`;
  $('navPlanBadge').textContent = currentPlan.isUnlimited ? 'Admin ∞' : currentPlan.name;
  $('navPlanBadge').className = currentPlan.isUnlimited ? 'badge ok' : 'badge warn';
  $('studioPlanChip').textContent = `Plan: ${planLabel}`;
  $('btnOpenAuth').textContent = me.isGuest ? 'Mi Cuenta' : currentUser.name.split(' ')[0];

  if ($('drawerUserName')) $('drawerUserName').textContent = me.isGuest ? 'Visitante' : currentUser.name;
  if ($('drawerUserEmail')) $('drawerUserEmail').textContent = me.isGuest ? 'Inicia sesión para guardar tu marca' : currentUser.email;
  if ($('drawerPlanBadge')) {
    $('drawerPlanBadge').textContent = currentPlan.isUnlimited ? '👑 Admin Ilimitado' : currentPlan.name;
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
    .map((b) => `<option value="${b.id}" ${b.id === activeBrandId ? 'selected' : ''}>${escHtml(b.name)}</option>`)
    .join('');

  const b = getActiveBrandObj();
  if (b) {
    if ($('mName')) $('mName').value = b.name || '';
    if ($('mBadge')) $('mBadge').value = b.uniqueBadge || '';
    if ($('mWeb')) $('mWeb').value = b.website || '';
    if ($('mWa')) $('mWa').value = b.whatsapp || '';
    if ($('anWa') && !$('anWa').value) $('anWa').value = b.whatsapp || '';
    if ($('schedEnabled')) $('schedEnabled').value = String(Boolean(b.schedule?.enabled));
    if ($('schedTime')) $('schedTime').value = b.schedule?.time || '11:00';

    const c = b.credentials || {};
    if ($('connBadgesRow')) {
      const fbLabel = c.facebook?.oauthConnected
        ? `OAuth · ${c.facebook.oauthPageName || c.facebook.oauthUserName || 'Conectada'}`
        : c.facebook?.oauthUserConnected
          ? `Sin Páginas (${c.facebook.oauthUserName || 'Personal'})`
          : 'Sin conectar';
      const igLabel = c.instagram?.oauthConnected
        ? `OAuth · ${c.instagram.oauthUsername || 'Conectada'}`
        : 'Sin conectar';
      $('connBadgesRow').innerHTML = `
        <span class="badge ${c.facebook?.oauthConnected ? 'ok' : c.facebook?.oauthUserConnected ? 'warn' : ''}">📘 FB: ${escHtml(fbLabel)}</span>
        <span class="badge ${c.instagram?.oauthConnected ? 'ok' : ''}">📸 IG: ${escHtml(igLabel)}</span>
      `;
    }

    const compat = c.compatibility;
    if (compat && $('compatStatusBox')) {
      $('compatStatusBox').className = `compat-box ${compat.overallStatus || 'pending'}`;
      $('compatHeadline').textContent = compat.headline || '';
      $('compatDetail').textContent = compat.detail || '';
      $('compatChecklist').innerHTML = (compat.checks || [])
        .map((ck) => `<div>${ck.ok ? '✅' : ck.level === 'error' ? '❌' : ck.level === 'warn' ? '⚠️' : '⏳'} <strong>${escHtml(ck.label)}:</strong> ${escHtml(ck.note)}</div>`)
        .join('');
    }

    if ($('metaPageSelectWrap')) {
      const pages = c.facebook?.oauthPages || [];
      const hasAnyOAuth = c.facebook?.oauthUserConnected || c.facebook?.oauthConnected || c.instagram?.oauthConnected;
      if (hasAnyOAuth) {
        $('metaPageSelectWrap').style.display = 'block';
        if ($('metaPagesHeader')) {
          $('metaPagesHeader').textContent = pages.length
            ? `Páginas detectadas (${pages.length}) · Elige cuál usar:`
            : `Facebook conectado (${c.facebook?.oauthUserName || 'Usuario'}) · 0 Páginas`;
        }
        if ($('metaPagesList')) {
          if (!pages.length) {
            $('metaPagesList').innerHTML = `
              <div style="padding:10px;border-radius:6px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:12px;">
                <strong>❌ Sin Página de Facebook.</strong> Crea una Página de negocio para publicar automáticamente.
              </div>
            `;
          } else {
            $('metaPagesList').innerHTML = pages.map((p) => {
              const selected = p.id === c.facebook?.oauthPageId;
              const badge = p.statusCode === 'ready_both'
                ? '<span class="badge ok">✅ FB + IG</span>'
                : p.statusCode === 'fb_only'
                  ? '<span class="badge warn">⚠️ Solo FB</span>'
                  : '<span class="badge err">❌ Sin permiso</span>';
              return `
                <button type="button" class="meta-page-choice" data-page-id="${escHtml(p.id)}" style="text-align:left;padding:9px 11px;border-radius:8px;border:1.5px solid ${selected ? 'var(--pink)' : 'var(--border)'};background:${selected ? '#fff1f8' : '#fff'};cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <div>
                    <strong style="font-size:13px;color:var(--ink);">${selected ? '● ' : ''}${escHtml(p.name)}</strong>
                    <div style="font-size:11.5px;color:var(--muted);">${p.igUsername ? escHtml(p.igUsername) : 'Sin Instagram vinculado'}</div>
                  </div>
                  ${badge}
                </button>
              `;
            }).join('');
            $('metaPagesList').querySelectorAll('.meta-page-choice').forEach((btn) => {
              btn.addEventListener('click', async () => {
                const pageId = btn.dataset.pageId;
                if (!pageId || !activeBrandId) return;
                await api(`/api/brands/${activeBrandId}/oauth/select-page`, { method: 'POST', body: JSON.stringify({ pageId }) }).catch(() => {});
                await refreshSessionAndBrands();
              });
            });
          }
        }
      } else {
        $('metaPageSelectWrap').style.display = 'none';
      }
    }

    renderMultiPagesPanel();
    renderDeepProfileBox(b);
    renderContentAndTopicTab(b);
    renderMyTemplatesGallery();
    updateLaunchSummary();
  }
}

$('btnAddPageWorkspace')?.addEventListener('click', async () => {
  const name = prompt('Nombre de la nueva página / negocio:');
  if (!name) return;
  try {
    const res = await api('/api/brands', { method: 'POST', body: JSON.stringify({ name }) });
    activeBrandId = res.brand.id;
    await refreshSessionAndBrands();
    $('credsMsg').textContent = `✅ Espacio "${res.brand.name}" creado. Ahora conecta su Facebook / Instagram arriba.`;
  } catch (err) {
    alert(err.message);
  }
});

$('btnSyncAllMetaPages')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  $('btnSyncAllMetaPages').disabled = true;
  try {
    const res = await api(`/api/brands/${activeBrandId}/oauth/sync-pages`, { method: 'POST' });
    $('credsMsg').textContent = `✅ ${res.synced?.length || 0} páginas separadas en espacios propios.`;
    await refreshSessionAndBrands();
  } catch (err) {
    alert(err.message);
  } finally {
    $('btnSyncAllMetaPages').disabled = false;
  }
});

$('btnSaveContentStrategy')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  const checked = [...document.querySelectorAll('#contentAnglesGrid input[type="checkbox"]:checked')].map((i) => i.value);
  if (!checked.length) {
    $('contentStrategyMsg').textContent = '⚠️ Selecciona al menos un enfoque.';
    return;
  }
  const customTopic = $('customTopicInput')?.value?.trim() || '';
  try {
    await api('/api/brands', {
      method: 'POST',
      body: JSON.stringify({
        id: activeBrandId,
        customTopic,
        contentAngles: checked,
        contentCustomPrompt: $('contentCustomPrompt')?.value?.trim() || ''
      })
    });
    $('contentStrategyMsg').textContent = customTopic
      ? `✅ Guardado. Los flyers hablarán de: "${customTopic}".`
      : '✅ Guardado. Rotaremos 1 producto distinto cada día con tus enfoques.';
    await refreshSessionAndBrands();
  } catch (err) {
    $('contentStrategyMsg').textContent = `❌ ${err.message}`;
  }
});

$('btnAddProductManual')?.addEventListener('click', async () => {
  const b = getActiveBrandObj();
  if (!b) return;
  const name = $('newProdName')?.value?.trim() || '';
  const price = $('newProdPrice')?.value?.trim() || '';
  const desc = $('newProdDesc')?.value?.trim() || '';
  if (!name) {
    alert('Escribe el nombre del producto o servicio.');
    return;
  }
  const existing = Array.isArray(b.products) ? b.products : [];
  const nextProds = [
    ...existing,
    {
      id: `manual-${Date.now()}`,
      name,
      price,
      summary: desc || `${name} disponible en ${b.name}`,
      description: desc || `${name} con atención directa en ${b.name}`,
      features: desc ? [desc] : [`Servicio profesional de ${name}`],
      howToOrder: [
        `Ingresa a ${b.website || 'nuestra web'}${b.whatsapp ? ` o escríbenos al ${b.whatsapp}` : ''}`,
        `Indícanos que solicitas "${name}"`,
        'Recibe confirmación rápida y entrega lista'
      ],
      benefits: [`Atención dedicada para ${name}`, 'Proceso claro y 100% online'],
      ctaUrl: b.website || '',
      source: 'manual'
    }
  ];
  await api('/api/brands', { method: 'POST', body: JSON.stringify({ id: activeBrandId, products: nextProds }) });
  if ($('newProdName')) $('newProdName').value = '';
  if ($('newProdPrice')) $('newProdPrice').value = '';
  if ($('newProdDesc')) $('newProdDesc').value = '';
  await refreshSessionAndBrands();
});

$('btnCreateCustomTpl')?.addEventListener('click', async () => {
  const file = $('customTplFile')?.files?.[0];
  if (!file) {
    $('customTplMsg').textContent = '⚠️ Selecciona primero una imagen de flyer de referencia (PNG, JPG o WEBP).';
    return;
  }
  $('btnCreateCustomTpl').disabled = true;
  $('customTplMsg').textContent = '✨ Analizando estilo de tu imagen con IA para Mis Templates...';
  try {
    const fd = new FormData();
    fd.append('image', file);
    fd.append('name', $('customTplName')?.value?.trim() || file.name.replace(/\.[^.]+$/, ''));
    const res = await api('/api/templates/custom', { method: 'POST', body: fd });
    await loadMyTemplatesAndAngles(true);
    // Activarlo automáticamente para la página actual
    await saveBrandStyleSelection(res.template.id);
    if ($('customTplName')) $('customTplName').value = '';
    if ($('customTplFile')) $('customTplFile').value = '';
    $('customTplMsg').textContent = `✅ "${res.template.name}" guardado en Mis Templates y activado. Nano Banana quitará lo publicitado ahí y regenerará con tu tema.`;
  } catch (err) {
    $('customTplMsg').textContent = `❌ ${err.message}`;
  } finally {
    $('btnCreateCustomTpl').disabled = false;
  }
});

$('brandSelect')?.addEventListener('change', (e) => {
  activeBrandId = e.target.value;
  refreshSessionAndBrands();
});

// Checkout Mercado Pago
function openCheckoutForPlan(planId) {
  if (!authToken) {
    $('authModal').classList.add('open');
    $('authMsg').textContent = 'Inicia sesión con Google, Apple o correo para suscribir este plan.';
    return;
  }
  const p = plansList.find((x) => x.id === planId) || { id: planId, name: planId, billingLabel: '' };
  selectedCheckoutPlanId = p.id;
  $('checkoutPlanDetails').innerHTML = `
    <strong style="font-size:17px;">${escHtml(p.name)}</strong><br/>
    <span style="font-size:14px;font-weight:800;color:var(--pink);">${escHtml(p.billingLabel)}</span>
    <div style="font-size:12px;color:var(--muted);margin-top:4px;">Pago seguro con Mercado Pago Chile.</div>
  `;
  $('checkoutMsg').textContent = '';
  $('checkoutModal').classList.add('open');
}

document.querySelectorAll('.btn-choose-plan').forEach((btn) => {
  btn.addEventListener('click', () => openCheckoutForPlan(btn.dataset.plan));
});
$('btnCloseCheckout')?.addEventListener('click', () => $('checkoutModal').classList.remove('open'));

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

$('btnPaySub')?.addEventListener('click', () => startMpCheckout('subscription'));
$('btnPayOnce')?.addEventListener('click', () => startMpCheckout('one_time'));

// Google & Apple Sign-In
$('btnGoogleAuth')?.addEventListener('click', () => {
  if (!authConfig.googleAuthEnabled || !authConfig.googleClientId || !window.google?.accounts?.oauth2) {
    $('authMsg').textContent = 'Acceso rápido con Google pendiente; puedes ingresar abajo con correo.';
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

$('btnAppleAuth')?.addEventListener('click', async () => {
  if (!authConfig.appleWebEnabled || !authConfig.appleClientId || !window.AppleID?.auth) {
    $('authMsg').textContent = 'Acceso con Apple web pendiente; usa Google o correo por ahora.';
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

$('btnOpenAuth')?.addEventListener('click', () => $('authModal').classList.add('open'));
$('btnCloseAuth')?.addEventListener('click', () => $('authModal').classList.remove('open'));

$('btnRegister')?.addEventListener('click', async () => {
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

$('btnLogin')?.addEventListener('click', async () => {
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

$('btnCancelSub')?.addEventListener('click', async () => {
  if (!confirm('¿Cancelar la renovación automática de tu plan en Mercado Pago?')) return;
  const res = await api('/api/plans/cancel-subscription', { method: 'POST' });
  $('authMsg').textContent = res.message || 'Suscripción cancelada.';
  await refreshSessionAndBrands();
});

$('btnDeleteAccount')?.addEventListener('click', async () => {
  if (!confirm('¿Eliminar permanentemente tu cuenta Trimix y tus datos?')) return;
  await api('/api/auth/account', { method: 'DELETE' });
  authToken = '';
  localStorage.removeItem('trimix_token');
  $('authModal').classList.remove('open');
  await refreshSessionAndBrands();
});

// Meta OAuth oficial
function startOfficialOAuthPopup(platform) {
  const url = `${API_BASE}/api/oauth/${encodeURIComponent(platform)}/start?brandId=${encodeURIComponent(activeBrandId)}&channel=web${authToken ? `&token=${encodeURIComponent(authToken)}` : ''}`;
  $('credsMsg').textContent = `🔗 Abriendo autorización oficial OAuth de ${platform.toUpperCase()}...`;
  const pop = window.open(url, 'trimix_oauth_popup', 'width=540,height=720,menubar=no,toolbar=no,status=no');
  if (!pop) window.location.href = url;
}

async function handleOAuthDonePayload(data) {
  if (!data || data.type !== 'trimix_oauth_done') return;
  if (data.ok) {
    $('credsMsg').textContent = `✅ ${data.accountLabel || data.platform} conectado por OAuth.`;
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
    startOfficialOAuthPopup(btn.dataset.platform);
  });
});

$('btnAnalyze')?.addEventListener('click', async () => {
  $('btnAnalyze').disabled = true;
  $('analyzeResult').textContent = '🧠 Analizando página, web y catálogo de productos...';
  try {
    const res = await api('/api/analyzer', {
      method: 'POST',
      body: JSON.stringify({
        brandId: activeBrandId,
        platform: $('anPlatform')?.value || 'instagram',
        sourceUrl: $('anSource')?.value?.trim() || '',
        handle: $('anSource')?.value?.trim() || '',
        whatsapp: $('anWa')?.value?.trim() || ''
      })
    });
    const prodsCount = Number(res.analyzed?.products?.length || 0);
    $('analyzeResult').innerHTML = `✅ <strong>${escHtml(res.analyzed.name)}</strong> analizada · <strong>${prodsCount} productos detectados</strong> para rotación diaria.`;
    await refreshSessionAndBrands();
  } catch (err) {
    $('analyzeResult').textContent = `❌ ${err.message}`;
  } finally {
    $('btnAnalyze').disabled = false;
  }
});

function renderBatchPreviews(job) {
  if (!job?.manifest) return;
  const m = job.manifest;
  if ($('captionPreviewWrap') && m.caption) {
    $('captionPreviewWrap').style.display = 'block';
    $('captionPreviewText').textContent = m.caption;
    if ($('captionProductBadge')) {
      const fp = m.featuredProduct;
      $('captionProductBadge').textContent = fp?.isCustomTopic
        ? `🎯 Tema: ${fp.name}`
        : fp
          ? `📦 Hoy: ${fp.name}${fp.nextProductName ? ` · Mañana: ${fp.nextProductName}` : ''}`
          : '✨ Listo para publicar';
    }
  }
  const cards = [];
  for (const s of m.stories || []) {
    cards.push(`
      <div class="media-3d">
        <img src="${API_BASE}/api/batches/${job.id}/${s.fileName}?t=${Date.now()}" alt="${escHtml(s.title)}" />
        <span>Historia ${s.index}/3 · ${escHtml(s.title)}</span>
      </div>
    `);
  }
  if (m.feedFlyer) {
    cards.push(`
      <div class="media-3d">
        <img src="${API_BASE}/api/batches/${job.id}/${m.feedFlyer.fileName}?t=${Date.now()}" alt="Flyer Feed" />
        <span>Feed 4:5 · ${escHtml(m.feedFlyer.title)}</span>
      </div>
    `);
  }
  if (m.feedReel) {
    cards.push(`
      <div class="media-3d">
        <video controls playsinline src="${API_BASE}/api/batches/${job.id}/${m.feedReel.fileName}?t=${Date.now()}"></video>
        <span>Video Reel MP4 (IA)</span>
      </div>
    `);
  }
  $('previewGrid').innerHTML = cards.join('');
}

async function pollJob(jobId) {
  clearTimeout(pollTimer);
  try {
    const { job } = await api(`/api/jobs/${jobId}`);
    $('consoleBox').innerHTML = (job.logs || []).map((l) => `<div>${escHtml(l)}</div>`).join('');
    $('consoleBox').scrollTop = $('consoleBox').scrollHeight;
    $('jobStatusLine').textContent = job.status === 'completed'
      ? '✅ ¡Flyers profesionales generados con IA Nano Banana!'
      : job.status === 'failed'
        ? '❌ No se pudo completar la generación (revisa el detalle abajo).'
        : `⏳ Generando con Google Nano Banana (${job.status.toUpperCase()})...`;
    if (job.manifest) renderBatchPreviews(job);
    $('twoFaModal').classList.toggle('open', job.status === 'waiting_2fa');
    if (job.status === 'running' || job.status === 'waiting_2fa') {
      pollTimer = setTimeout(() => pollJob(jobId), 2200);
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
  const customTopic = $('customTopicInput')?.value?.trim() || '';
  const focusVal = $('productFocusSelect')?.value;
  const productIndex = (!customTopic && focusVal && focusVal !== 'auto' && !Number.isNaN(Number(focusVal))) ? Number(focusVal) : null;

  $('btnPreview').disabled = true;
  $('btnPublish').disabled = true;
  $('consoleBox').textContent = '✨ Enviando tu brief creativo a Google Nano Banana IA...';
  try {
    const { job } = await api('/api/jobs/run', {
      method: 'POST',
      body: JSON.stringify({
        brandId: activeBrandId,
        mode,
        targets,
        ...(customTopic ? { customTopic } : {}),
        ...(productIndex !== null ? { productIndex } : {})
      })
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

$('btnPreview')?.addEventListener('click', () => launchJob('preview'));
$('btnPublish')?.addEventListener('click', () => launchJob('publish'));

$('btnCopyCaption')?.addEventListener('click', async () => {
  const txt = $('captionPreviewText')?.textContent || '';
  if (!txt) return;
  try {
    await navigator.clipboard.writeText(txt);
    $('btnCopyCaption').textContent = '✅ ¡Copiado!';
    setTimeout(() => { $('btnCopyCaption').textContent = '📋 Copiar descripción'; }, 1800);
  } catch {}
});

$('btnSend2FA')?.addEventListener('click', async () => {
  const code = $('twoFaInput').value.trim();
  if (!code || !currentJobId) return;
  await api(`/api/jobs/${currentJobId}/2fa`, { method: 'POST', body: JSON.stringify({ code }) });
  $('twoFaInput').value = '';
  $('twoFaModal').classList.remove('open');
});

$('btnSaveSchedule')?.addEventListener('click', async () => {
  try {
    await api(`/api/brands/${activeBrandId}/schedule`, {
      method: 'POST',
      body: JSON.stringify({ enabled: $('schedEnabled').value === 'true', time: $('schedTime').value, targets: selectedChannels() })
    });
    $('schedMsg').textContent = '✅ Horario diario guardado.';
  } catch (err) {
    $('schedMsg').textContent = `⚠️ ${err.message}`;
  }
});

$('btnSaveBrand')?.addEventListener('click', async () => {
  try {
    await api('/api/brands', {
      method: 'POST',
      body: JSON.stringify({
        id: activeBrandId,
        name: $('mName')?.value?.trim() || '',
        website: $('mWeb')?.value?.trim() || '',
        whatsapp: $('mWa')?.value?.trim() || ''
      })
    });
    const f = $('mLogoFile')?.files?.[0];
    if (f) {
      const fd = new FormData();
      fd.append('logo', f);
      await api(`/api/brands/${activeBrandId}/logo`, { method: 'POST', body: fd });
    }
    $('brandMsg').textContent = '✅ Datos guardados.';
    await refreshSessionAndBrands();
  } catch (err) {
    $('brandMsg').textContent = `❌ ${err.message}`;
  }
});

$('btnDlAndroid')?.addEventListener('click', () => {
  fetch(`${API_BASE}/api/events/app-download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ platform: 'ANDROID_APK', source: 'landing' })
  }).catch(() => {});
});

(async () => {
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
