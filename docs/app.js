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
let templateCategories = [];
let activeTplCategory = 'all';
let contentAngleOptions = [];
let aiEngineStatus = { enabled: true, primaryModel: 'Trimix HTML Pro (100% Gratis)' };
let activeView = 'inicio';

const VIEW_META = {
  inicio: { title: 'Inicio', stepIndex: 0 },
  'paso-conectar': { title: 'Paso 1 · Conectar redes', stepIndex: 1 },
  'paso-negocio': { title: 'Paso 2 · Analizar negocio', stepIndex: 2 },
  'paso-tema': { title: 'Paso 3 · Tema y enfoque', stepIndex: 3 },
  'paso-estilo': { title: 'Paso 4 · Plantilla de flyer', stepIndex: 4 },
  'paso-publicar': { title: 'Paso 5 · Generar y publicar', stepIndex: 5 },
  planes: { title: 'Planes', stepIndex: 0 },
  android: { title: 'App Android', stepIndex: 0 }
};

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

// =========================================================================
// NAVEGACIÓN DE PÁGINAS Y FLUJO LINEAL PASO A PASO
// =========================================================================
function closeMobileSidebar() {
  $('sideDrawer')?.classList.remove('open');
  $('drawerBackdrop')?.classList.remove('open');
}

function navigateTo(viewId, pushHash = true) {
  const target = VIEW_META[viewId] ? viewId : 'inicio';
  activeView = target;

  document.querySelectorAll('.page-view').forEach((v) => {
    v.classList.toggle('active', v.id === `view-${target}`);
  });
  document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === target);
  });

  const meta = VIEW_META[target];
  if ($('topbarViewTitle')) $('topbarViewTitle').textContent = meta.title;

  const progBar = $('wizardProgressBar');
  const progFill = $('wizardProgressFill');
  if (progBar && progFill) {
    if (meta.stepIndex > 0) {
      progBar.style.display = 'block';
      progFill.style.width = `${(meta.stepIndex / 5) * 100}%`;
    } else {
      progBar.style.display = 'none';
    }
  }

  if (target === 'paso-publicar') {
    updateLaunchSummary();
  }

  closeMobileSidebar();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (pushHash && window.location.hash !== `#${target}`) {
    window.history.replaceState(null, '', `#${target}`);
  }
}

document.querySelectorAll('[data-view]').forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo(el.dataset.view);
  });
});

window.addEventListener('hashchange', () => {
  const h = window.location.hash.replace(/^#/, '');
  if (VIEW_META[h] && h !== activeView) navigateTo(h, false);
});

$('btnMenuDrawer')?.addEventListener('click', () => {
  $('sideDrawer')?.classList.add('open');
  $('drawerBackdrop')?.classList.add('open');
});
$('btnCloseDrawer')?.addEventListener('click', closeMobileSidebar);
$('drawerBackdrop')?.addEventListener('click', closeMobileSidebar);

// Efecto 3D sutil en el emblema de Inicio
const wrap3d = $('hero3dWrap');
const stage3d = $('hero3dStage');
if (wrap3d && stage3d) {
  wrap3d.addEventListener('mousemove', (e) => {
    const r = wrap3d.getBoundingClientRect();
    const dx = ((e.clientX - r.left) / r.width - 0.5) * 20;
    const dy = ((e.clientY - r.top) / r.height - 0.5) * -18;
    stage3d.style.animation = 'none';
    stage3d.style.transform = `rotateY(${dx}deg) rotateX(${dy}deg)`;
  });
  wrap3d.addEventListener('mouseleave', () => {
    stage3d.style.animation = '';
    stage3d.style.transform = '';
  });
}

// =========================================================================
// ESTADO DE CANALES, MARCA Y PROGRESO DE PASOS
// =========================================================================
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
    updateLaunchSummary();
  });
});

function getActiveBrandObj() {
  return brands.find((x) => x.id === activeBrandId) || brands[0] || null;
}

function resolveStyleName(brand) {
  const sid = brand?.storyTemplateId || 'glass-pink';
  const found = myTemplates.find((t) => t.id === sid);
  if (found) return found.name;
  return 'Glass Neon Pink';
}

function updateSidebarStepCompletion(b) {
  const hasOAuth = Boolean(b?.credentials?.facebook?.oauthConnected || b?.credentials?.instagram?.oauthConnected);
  const hasProducts = Boolean(Array.isArray(b?.products) && b.products.length > 0);
  const hasTopicOrAngles = Boolean(b?.customTopic || (Array.isArray(b?.contentAngles) && b.contentAngles.length > 0));
  const hasStyle = true;

  const states = [
    { view: 'paso-conectar', numId: 'stepNum-conectar', num: '1', done: hasOAuth },
    { view: 'paso-negocio', numId: 'stepNum-negocio', num: '2', done: hasProducts },
    { view: 'paso-tema', numId: 'stepNum-tema', num: '3', done: hasProducts || hasTopicOrAngles },
    { view: 'paso-estilo', numId: 'stepNum-estilo', num: '4', done: hasStyle && (hasOAuth || hasProducts) }
  ];

  for (const s of states) {
    const btn = document.querySelector(`.nav-item[data-view="${s.view}"]`);
    const badge = $(s.numId);
    if (btn) btn.classList.toggle('done', s.done);
    if (badge) badge.textContent = s.done ? '✓' : s.num;
  }
}

function updateAiEngineUi() {
  const badge = $('aiEngineBadge');
  if (badge) {
    badge.textContent = 'Motor HTML Pro · Gratis';
    badge.className = 'status-pill ok';
  }
}

function updateLaunchSummary() {
  const b = getActiveBrandObj();
  if (!b) return;
  if ($('sumBrandName')) $('sumBrandName').textContent = b.name || 'Tu Marca';
  if ($('sumStyleName')) $('sumStyleName').textContent = resolveStyleName(b);

  const channels = selectedChannels().map((c) => (c === 'instagram' ? 'Instagram' : 'Facebook'));
  if ($('sumChannelsName')) $('sumChannelsName').textContent = channels.join(' · ');

  const customTopicVal = ($('customTopicInput')?.value || b.customTopic || '').trim();
  const focusVal = $('productFocusSelect')?.value || 'auto';
  const prods = Array.isArray(b.products) ? b.products : [];
  let topicLabel = 'Rotación diaria automática';
  if (customTopicVal) {
    topicLabel = customTopicVal;
  } else if (focusVal !== 'auto' && prods[Number(focusVal)]) {
    topicLabel = prods[Number(focusVal)].name;
  } else if (prods.length) {
    const daySeed = Math.floor(Date.now() / 86400000);
    const todayP = prods[Math.abs(daySeed) % prods.length];
    topicLabel = `Hoy: ${todayP.name}`;
  }
  if ($('sumTopicName')) $('sumTopicName').textContent = topicLabel;
}

async function loadMyTemplatesAndAngles(force = false) {
  if (!force && contentAngleOptions.length && myTemplates) return;
  try {
    const [res, angRes] = await Promise.all([
      api('/api/templates'),
      contentAngleOptions.length ? Promise.resolve({ options: contentAngleOptions }) : api('/api/content-angles').catch(() => ({ options: [] }))
    ]);
    myTemplates = Array.isArray(res.templates) ? res.templates : [];
    templateCategories = Array.isArray(res.categories) ? res.categories : [];
    if (res.aiEngine) aiEngineStatus = res.aiEngine;
    if (Array.isArray(angRes?.options) && angRes.options.length) {
      contentAngleOptions = angRes.options;
    }
  } catch {}
}

// =========================================================================
// RENDERERS POR PASO
// =========================================================================
function renderMultiPagesPanel() {
  const list = $('multiPagesGrid');
  if (!list) return;
  const active = getActiveBrandObj();
  const oauthPagesCount = active?.credentials?.facebook?.oauthPages?.length || 0;
  if ($('btnSyncAllMetaPages')) {
    $('btnSyncAllMetaPages').style.display = oauthPagesCount > 1 ? 'inline-flex' : 'none';
  }

  list.innerHTML = brands.map((b) => {
    const isAct = b.id === activeBrandId;
    const c = b.credentials || {};
    const fbName = c.facebook?.oauthPageName || b.name || 'Sin nombre';
    const igHandle = c.instagram?.oauthUsername || '';
    const statusBadge = c.facebook?.oauthConnected && c.instagram?.oauthConnected
      ? '<span class="badge ok">Facebook + Instagram</span>'
      : c.facebook?.oauthConnected
        ? '<span class="badge warn">Solo Facebook</span>'
        : '<span class="badge">Pendiente de conexión</span>';
    const prodsCount = Array.isArray(b.products) ? b.products.length : 0;
    const styleName = resolveStyleName(b);

    return `
      <div class="page-row ${isAct ? 'active' : ''}">
        <div class="page-row-info">
          <strong>${escHtml(fbName)}</strong>
          <span>${igHandle ? `${escHtml(igHandle)} · ` : ''}${prodsCount} productos · ${escHtml(styleName)}</span>
        </div>
        <div class="inline-actions">
          ${statusBadge}
          <button type="button" class="${isAct ? 'btn-primary' : 'btn-subtle'} btn-sm" data-mp-select="${escHtml(b.id)}">
            ${isAct ? 'Seleccionada' : 'Seleccionar'}
          </button>
        </div>
      </div>
    `;
  }).join('');

  list.querySelectorAll('[data-mp-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeBrandId = btn.dataset.mpSelect;
      refreshSessionAndBrands();
    });
  });
}

function renderDeepProfileBox(b) {
  const box = $('deepProfileBox');
  const prodBox = $('detectedProductsBox');
  if (!box) return;
  const dp = b?.deepProfile;
  const prods = Array.isArray(b?.products) ? b.products : [];

  if (dp) {
    const sourcesTxt = (dp.sources || []).length ? dp.sources.join(' · ') : 'Perfil analizado';
    box.style.display = 'block';
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <strong>Resumen detectado de ${escHtml(b.name || 'tu negocio')}</strong>
        <span class="badge ok">${escHtml(sourcesTxt)} · ${prods.length} productos</span>
      </div>
      <p class="muted-sub" style="margin-top:6px;">${escHtml(dp.summary || '')}</p>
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
        <strong style="font-size:13px;display:block;">Productos detectados (${prods.length}) — rotación automática de uno por día</strong>
        <div class="chips-flow">
          ${prods.slice(0, 14).map((p, i) => `
            <span class="soft-chip ${i === todayIdx ? 'highlight' : ''}">
              ${i === todayIdx ? 'Hoy · ' : ''}${escHtml(p.name)}${p.price ? ` (${escHtml(p.price)})` : ''}
            </span>
          `).join('')}
          ${prods.length > 14 ? `<span class="soft-chip">+${prods.length - 14} más</span>` : ''}
        </div>
      `;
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

  if ($('customTopicInput')) $('customTopicInput').value = b.customTopic || '';
  if ($('contentCustomPrompt')) $('contentCustomPrompt').value = b.contentCustomPrompt || '';

  const selected = new Set(Array.isArray(b.contentAngles) && b.contentAngles.length
    ? b.contentAngles
    : ['detallar_pedido', 'como_solicitar', 'beneficios_diferenciales']);

  if (grid && contentAngleOptions.length) {
    grid.innerHTML = contentAngleOptions.map((opt) => {
      const checked = selected.has(opt.id);
      return `
        <label class="angle-option ${checked ? 'selected' : ''}">
          <input type="checkbox" value="${escHtml(opt.id)}" ${checked ? 'checked' : ''} />
          <div>
            <strong>${escHtml(opt.label)}</strong>
            <span>${escHtml(opt.desc)}</span>
          </div>
        </label>
      `;
    }).join('');
    grid.querySelectorAll('.angle-option input').forEach((inp) => {
      inp.addEventListener('change', () => {
        inp.closest('.angle-option')?.classList.toggle('selected', inp.checked);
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
      `<option value="auto">Automático — hoy: ${escHtml(todayP?.name || 'rotación diaria')}</option>`,
      ...prods.map((p, i) => `<option value="${i}">${i + 1}. ${escHtml(p.name)}${p.price ? ` (${escHtml(p.price)})` : ''}</option>`)
    ].join('');
    if ([...sel.options].some((o) => o.value === prevVal)) sel.value = prevVal;
  }

  if (rotBox) {
    if (!prods.length) {
      rotBox.innerHTML = '<p class="muted-sub">Aún no hay productos cargados. Analiza tu página en el Paso 2 o agrega uno manualmente abajo.</p>';
    } else {
      rotBox.innerHTML = prods.map((p, i) => {
        const isToday = i === todayIdx;
        const isNext = prods.length > 1 && i === nextIdx;
        return `
          <div class="rotation-row ${isToday ? 'today' : ''}">
            <div>
              <strong>${i + 1}. ${escHtml(p.name)}</strong>
              ${p.price ? `<span class="accent-text" style="margin-left:6px;font-weight:600;">${escHtml(p.price)}</span>` : ''}
            </div>
            <div class="inline-actions">
              ${isToday ? '<span class="badge ok">Hoy</span>' : isNext ? '<span class="badge warn">Mañana</span>' : ''}
              <button type="button" class="text-btn danger" data-del-prod="${i}">Quitar</button>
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
  const tabsWrap = $('tplCategoryTabs');
  if (!grid) return;

  const b = getActiveBrandObj();
  const activeTplId = b?.storyTemplateId && b.storyTemplateId !== 'ai-auto' ? b.storyTemplateId : 'glass-pink';

  if (tabsWrap) {
    const allTabs = [
      { id: 'all', name: 'Todas', count: myTemplates.length },
      ...templateCategories
    ];
    tabsWrap.innerHTML = allTabs.map((c) => `
      <button type="button" class="cat-pill ${activeTplCategory === c.id ? 'active' : ''}" data-cat-tab="${escHtml(c.id)}">
        ${escHtml(c.name)} (${Number(c.count || 0)})
      </button>
    `).join('');
    tabsWrap.querySelectorAll('[data-cat-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTplCategory = btn.dataset.catTab;
        renderMyTemplatesGallery();
      });
    });
  }

  const filtered = activeTplCategory === 'all'
    ? myTemplates
    : myTemplates.filter((t) => t.category === activeTplCategory);

  if ($('tplCountBadge')) {
    $('tplCountBadge').textContent = `${filtered.length} plantilla${filtered.length === 1 ? '' : 's'}`;
  }

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="empty-state-clean">
        <strong>Sin plantillas en esta categoría</strong>
        Sube tu propia imagen de referencia abajo o elige cualquiera de las 18 plantillas HTML Pro en "Todas".
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map((t) => {
    const isSel = activeTplId === t.id;
    const imgSrc = t.thumbFeedUrl ? `${API_BASE}${t.thumbFeedUrl}` : `${API_BASE}/api/templates/${encodeURIComponent(t.id)}/thumb.svg`;
    const previewUrl = `${API_BASE}/api/templates/${encodeURIComponent(t.id)}/preview?format=feed&brandId=${encodeURIComponent(activeBrandId || '')}`;
    return `
      <article class="my-tpl-item ${isSel ? 'active' : ''}">
        <div class="my-tpl-thumb">
          <span class="my-tpl-tag ${isSel ? 'active' : ''}">${isSel ? 'Activa' : escHtml(t.badge || 'HTML PRO')}</span>
          <img src="${imgSrc}" alt="${escHtml(t.name)}" loading="lazy" />
        </div>
        <div class="my-tpl-meta">
          <div class="my-tpl-meta-head">
            <strong>${escHtml(t.name)}</strong>
            ${t.isCustom ? `<button type="button" class="text-btn danger" style="font-size:12px;" data-del-custom="${escHtml(t.id)}">Eliminar</button>` : ''}
          </div>
          <p>${escHtml(t.tagline || 'Plantilla HTML Pro renderizada en alta definición.')}</p>
          <div class="my-tpl-actions">
            <button type="button" class="${isSel ? 'btn-primary' : 'btn-dark'} btn-sm" style="flex:1;justify-content:center;" data-use-tpl="${escHtml(t.id)}">
              ${isSel ? 'Seleccionada' : 'Usar plantilla'}
            </button>
            <a href="${previewUrl}" target="_blank" rel="noopener" class="btn-subtle btn-sm" title="Ver en vivo con tu marca">Ver</a>
          </div>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('[data-use-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => saveBrandStyleSelection(btn.dataset.useTpl));
  });
  grid.querySelectorAll('[data-del-custom]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('¿Eliminar este template de Mis Templates?')) return;
      await api(`/api/templates/custom/${encodeURIComponent(btn.dataset.delCustom)}`, { method: 'DELETE' });
      if (activeTplId === btn.dataset.delCustom) {
        await saveBrandStyleSelection('glass-pink');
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

// =========================================================================
// SESIÓN Y MARCAS
// =========================================================================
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

  // Plan solo se muestra dentro de la página "Planes" y en el modal de cuenta
  const planLabel = currentPlan.isUnlimited ? 'Admin Ilimitado' : currentPlan.name;
  if ($('studioPlanChip')) $('studioPlanChip').textContent = planLabel;

  if ($('btnTopAccount')) $('btnTopAccount').textContent = me.isGuest ? 'Iniciar sesión' : currentUser.name.split(' ')[0];
  if ($('drawerUserName')) $('drawerUserName').textContent = me.isGuest ? 'Iniciar sesión' : currentUser.name;
  if ($('drawerUserEmail')) $('drawerUserEmail').textContent = me.isGuest ? 'Google, Apple o correo' : currentUser.email;
  if ($('sidebarAvatar')) $('sidebarAvatar').textContent = me.isGuest ? 'T' : (currentUser.name || 'U').trim().charAt(0).toUpperCase();

  if (me.isGuest) {
    $('authUserBox').innerHTML = '';
    $('authLoggedOutForms').style.display = 'block';
    $('authLoggedInPanel').style.display = 'none';
  } else {
    const sub = currentUser.subscription || {};
    const quotaTxt = currentPlan.isUnlimited ? 'Ilimitado' : `${currentUser.usage?.batches || 0} / ${currentPlan.monthlyBatches} lotes este mes`;
    const statusTxt = currentPlan.isUnlimited ? 'Cuenta administradora activa' : `${sub.status || 'activo'} (${sub.daysRemaining || 0} días restantes)`;
    $('authUserBox').innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;"><span class="badge ok">${escHtml(currentUser.email)}</span><button id="btnLogout" type="button" class="text-btn">Cerrar sesión</button></div>`;
    $('authLoggedOutForms').style.display = 'none';
    $('authLoggedInPanel').style.display = 'block';
    $('accountPlanSummary').innerHTML = `
      <strong>${escHtml(currentUser.name)}</strong><br/>
      Estado: ${escHtml(statusTxt)}<br/>
      Uso: ${escHtml(quotaTxt)}
    `;
    $('btnCancelSub').style.display = currentUser.autoRenew ? 'inline-flex' : 'none';
    const ords = me.orders || [];
    $('ordersHistoryBox').innerHTML = ords.length
      ? `<strong>Historial de pagos</strong><br/>` + ords.slice(0, 4).map((o) => `• ${o.planId.toUpperCase()} — $${Number(o.amountClp || 0).toLocaleString('es-CL')} CLP (${new Date(o.createdAt).toLocaleDateString('es-CL')})`).join('<br/>')
      : '';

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
    if ($('mWeb')) $('mWeb').value = b.website || '';
    if ($('mWa')) $('mWa').value = b.whatsapp || '';
    if ($('anWa') && !$('anWa').value) $('anWa').value = b.whatsapp || '';
    if ($('schedEnabled')) $('schedEnabled').value = String(Boolean(b.schedule?.enabled));
    if ($('schedTime')) $('schedTime').value = b.schedule?.time || '11:00';

    const c = b.credentials || {};
    if ($('connBadgesRow')) {
      const fbLabel = c.facebook?.oauthConnected
        ? `Facebook · ${c.facebook.oauthPageName || 'Conectada'}`
        : 'Facebook sin conectar';
      const igLabel = c.instagram?.oauthConnected
        ? `Instagram · ${c.instagram.oauthUsername || 'Conectada'}`
        : 'Instagram sin conectar';
      $('connBadgesRow').innerHTML = `
        <span class="badge ${c.facebook?.oauthConnected ? 'ok' : ''}">${escHtml(fbLabel)}</span>
        <span class="badge ${c.instagram?.oauthConnected ? 'ok' : ''}">${escHtml(igLabel)}</span>
      `;
    }

    const compat = c.compatibility;
    if (compat && $('compatStatusBox')) {
      $('compatStatusBox').className = `status-callout ${compat.overallStatus || 'pending'}`;
      $('compatHeadline').textContent = (compat.headline || '').replace(/^[^\wÁÉÍÓÚÑ¡¿]+/u, '');
      $('compatDetail').textContent = compat.detail || '';
      $('compatChecklist').innerHTML = (compat.checks || [])
        .map((ck) => `<div>${ck.ok ? '✓' : '·'} <strong>${escHtml(ck.label)}:</strong> ${escHtml(ck.note)}</div>`)
        .join('');
    }

    if ($('metaPageSelectWrap')) {
      const pages = c.facebook?.oauthPages || [];
      const hasAnyOAuth = c.facebook?.oauthUserConnected || c.facebook?.oauthConnected || c.instagram?.oauthConnected;
      if (hasAnyOAuth) {
        $('metaPageSelectWrap').style.display = 'block';
        if ($('metaPagesHeader')) {
          $('metaPagesHeader').textContent = pages.length
            ? `Páginas detectadas (${pages.length})`
            : `Cuenta Facebook conectada (${c.facebook?.oauthUserName || 'Usuario'}) · 0 páginas`;
        }
        if ($('metaPagesList')) {
          if (!pages.length) {
            $('metaPagesList').innerHTML = '<p class="muted-sub">Esta cuenta no administra una Página de Facebook. Crea una Página de negocio para habilitar la publicación.</p>';
          } else {
            $('metaPagesList').innerHTML = pages.map((p) => {
              const selected = p.id === c.facebook?.oauthPageId;
              const badge = p.statusCode === 'ready_both'
                ? '<span class="badge ok">Facebook + Instagram</span>'
                : p.statusCode === 'fb_only'
                  ? '<span class="badge warn">Solo Facebook</span>'
                  : '<span class="badge err">Sin permiso</span>';
              return `
                <button type="button" class="meta-page-btn ${selected ? 'selected' : ''}" data-page-id="${escHtml(p.id)}">
                  <div>
                    <strong style="font-size:13.5px;color:var(--ink);">${escHtml(p.name)}</strong>
                    <div class="muted-sub" style="font-size:12px;">${p.igUsername ? escHtml(p.igUsername) : 'Sin Instagram vinculado'}</div>
                  </div>
                  ${badge}
                </button>
              `;
            }).join('');
            $('metaPagesList').querySelectorAll('.meta-page-btn').forEach((btn) => {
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
    updateSidebarStepCompletion(b);
    updateLaunchSummary();
  }
}

// =========================================================================
// ACCIONES DE USUARIO
// =========================================================================
$('btnAddPageWorkspace')?.addEventListener('click', async () => {
  const name = prompt('Nombre de la nueva página o negocio:');
  if (!name) return;
  try {
    const res = await api('/api/brands', { method: 'POST', body: JSON.stringify({ name }) });
    activeBrandId = res.brand.id;
    await refreshSessionAndBrands();
    $('credsMsg').textContent = `Espacio "${res.brand.name}" creado. Ahora conecta su cuenta Meta.`;
  } catch (err) {
    alert(err.message);
  }
});

$('btnSyncAllMetaPages')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  $('btnSyncAllMetaPages').disabled = true;
  try {
    const res = await api(`/api/brands/${activeBrandId}/oauth/sync-pages`, { method: 'POST' });
    $('credsMsg').textContent = `${res.synced?.length || 0} páginas separadas correctamente.`;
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
    $('contentStrategyMsg').textContent = 'Selecciona al menos un enfoque de contenido.';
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
      ? `Tema guardado: "${customTopic}".`
      : 'Configuración guardada (rotación diaria automática).';
    await refreshSessionAndBrands();
  } catch (err) {
    $('contentStrategyMsg').textContent = err.message;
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
        `Ingresa a ${b.website || 'nuestra web'}${b.whatsapp ? ` o escribe al ${b.whatsapp}` : ''}`,
        `Indica que solicitas "${name}"`,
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
    $('customTplMsg').textContent = 'Selecciona primero una imagen de flyer de referencia (PNG, JPG o WEBP).';
    return;
  }
  $('btnCreateCustomTpl').disabled = true;
  $('customTplMsg').textContent = 'Guardando tu plantilla en Mis Templates...';
  try {
    const fd = new FormData();
    fd.append('image', file);
    fd.append('name', $('customTplName')?.value?.trim() || file.name.replace(/\.[^.]+$/, ''));
    const res = await api('/api/templates/custom', { method: 'POST', body: fd });
    await loadMyTemplatesAndAngles(true);
    await saveBrandStyleSelection(res.template.id);
    if ($('customTplName')) $('customTplName').value = '';
    if ($('customTplFile')) $('customTplFile').value = '';
    $('customTplMsg').textContent = `"${res.template.name}" guardado en Mis Templates y seleccionado como estilo activo.`;
  } catch (err) {
    $('customTplMsg').textContent = err.message;
  } finally {
    $('btnCreateCustomTpl').disabled = false;
  }
});

$('brandSelect')?.addEventListener('change', (e) => {
  activeBrandId = e.target.value;
  refreshSessionAndBrands();
});

// Checkout Mercado Pago (exclusivo de la vista Planes)
function openCheckoutForPlan(planId) {
  if (!authToken) {
    $('authModal').classList.add('open');
    $('authMsg').textContent = 'Inicia sesión para activar tu suscripción.';
    return;
  }
  const p = plansList.find((x) => x.id === planId) || { id: planId, name: planId, billingLabel: '' };
  selectedCheckoutPlanId = p.id;
  $('checkoutPlanDetails').innerHTML = `
    <strong>${escHtml(p.name)}</strong><br/>
    <span class="accent-text" style="font-weight:700;">${escHtml(p.billingLabel)}</span><br/>
    <span class="muted-sub">Pago seguro mediante Mercado Pago Chile.</span>
  `;
  $('checkoutMsg').textContent = '';
  $('checkoutModal').classList.add('open');
}

document.querySelectorAll('.btn-choose-plan').forEach((btn) => {
  btn.addEventListener('click', () => openCheckoutForPlan(btn.dataset.plan));
});
$('btnCloseCheckout')?.addEventListener('click', () => $('checkoutModal').classList.remove('open'));

async function startMpCheckout(billingType) {
  $('checkoutMsg').textContent = 'Conectando con Mercado Pago...';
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
    $('checkoutMsg').textContent = err.message;
  }
}

$('btnPaySub')?.addEventListener('click', () => startMpCheckout('subscription'));
$('btnPayOnce')?.addEventListener('click', () => startMpCheckout('one_time'));

// Auth modal triggers
const openAuthModal = () => $('authModal')?.classList.add('open');
$('btnOpenAuth')?.addEventListener('click', openAuthModal);
$('btnTopAccount')?.addEventListener('click', openAuthModal);
$('btnCloseAuth')?.addEventListener('click', () => $('authModal')?.classList.remove('open'));

$('btnGoogleAuth')?.addEventListener('click', () => {
  if (!authConfig.googleAuthEnabled || !authConfig.googleClientId || !window.google?.accounts?.oauth2) {
    $('authMsg').textContent = 'Acceso con Google no disponible en este momento; puedes ingresar con correo.';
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
    $('authMsg').textContent = 'Acceso con Apple web pendiente; usa Google o correo.';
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
  if (!confirm('¿Cancelar la renovación automática en Mercado Pago?')) return;
  const res = await api('/api/plans/cancel-subscription', { method: 'POST' });
  $('authMsg').textContent = res.message || 'Renovación cancelada.';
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
  $('credsMsg').textContent = `Abriendo autorización oficial de ${platform === 'instagram' ? 'Instagram' : 'Facebook'}...`;
  const pop = window.open(url, 'trimix_oauth_popup', 'width=540,height=720,menubar=no,toolbar=no,status=no');
  if (!pop) window.location.href = url;
}

async function handleOAuthDonePayload(data) {
  if (!data || data.type !== 'trimix_oauth_done') return;
  if (data.ok) {
    $('credsMsg').textContent = `${data.accountLabel || data.platform} conectado correctamente.`;
    await refreshSessionAndBrands();
  } else {
    $('credsMsg').textContent = data.error || 'No se completó la autorización OAuth.';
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

// Analizar negocio
$('btnAnalyze')?.addEventListener('click', async () => {
  $('btnAnalyze').disabled = true;
  $('analyzeResult').textContent = 'Analizando página, sitio web y productos...';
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
    $('analyzeResult').textContent = `Análisis completo · ${prodsCount} productos detectados.`;
    await refreshSessionAndBrands();
  } catch (err) {
    $('analyzeResult').textContent = err.message;
  } finally {
    $('btnAnalyze').disabled = false;
  }
});

// Identidad y logo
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
    $('brandMsg').textContent = 'Identidad actualizada.';
    await refreshSessionAndBrands();
  } catch (err) {
    $('brandMsg').textContent = err.message;
  }
});

// Generación y publicación 3+1
function renderBatchPreviews(job) {
  if (!job?.manifest) return;
  const m = job.manifest;
  if ($('captionPreviewWrap') && m.caption) {
    $('captionPreviewWrap').style.display = 'block';
    $('captionPreviewText').textContent = m.caption;
    if ($('captionProductBadge')) {
      const fp = m.featuredProduct;
      $('captionProductBadge').textContent = fp?.isCustomTopic
        ? `Tema: ${fp.name}`
        : fp
          ? `Producto de hoy: ${fp.name}${fp.nextProductName ? ` · Mañana: ${fp.nextProductName}` : ''}`
          : '';
    }
  }
  const cards = [];
  for (const s of m.stories || []) {
    cards.push(`
      <div class="media-card">
        <img src="${API_BASE}/api/batches/${job.id}/${s.fileName}?t=${Date.now()}" alt="${escHtml(s.title)}" />
        <span>Historia ${s.index}/3 · ${escHtml(s.title)}</span>
      </div>
    `);
  }
  if (m.feedFlyer) {
    cards.push(`
      <div class="media-card">
        <img src="${API_BASE}/api/batches/${job.id}/${m.feedFlyer.fileName}?t=${Date.now()}" alt="Flyer Feed" />
        <span>Feed 4:5 · ${escHtml(m.feedFlyer.title)}</span>
      </div>
    `);
  }
  if (m.feedReel) {
    cards.push(`
      <div class="media-card">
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
    $('consoleBox').innerHTML = (job.logs || []).map((l) => `<div>${escHtml(l)}</div>`).join('');
    $('consoleBox').scrollTop = $('consoleBox').scrollHeight;
    $('jobStatusLine').textContent = job.status === 'completed'
      ? 'Lote generado en alta definición.'
      : job.status === 'failed'
        ? 'No se pudo completar la generación.'
        : `Renderizando flyers y video Reel (${job.status})...`;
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
  $('consoleBox').textContent = 'Renderizando tus 3 Historias, 1 Flyer Feed y Video Reel...';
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
    if (err.recommendedPlan) {
      navigateTo('planes');
    }
  }
}

$('btnPreview')?.addEventListener('click', () => launchJob('preview'));
$('btnPublish')?.addEventListener('click', () => launchJob('publish'));

$('btnCopyCaption')?.addEventListener('click', async () => {
  const txt = $('captionPreviewText')?.textContent || '';
  if (!txt) return;
  try {
    await navigator.clipboard.writeText(txt);
    $('btnCopyCaption').textContent = 'Copiado';
    setTimeout(() => { $('btnCopyCaption').textContent = 'Copiar texto'; }, 1800);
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
    $('schedMsg').textContent = 'Horario diario guardado.';
  } catch (err) {
    $('schedMsg').textContent = err.message;
  }
});

$('btnDlAndroid')?.addEventListener('click', () => {
  fetch(`${API_BASE}/api/events/app-download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ platform: 'ANDROID_APK', source: 'dashboard' })
  }).catch(() => {});
});

(async () => {
  const initialHash = window.location.hash.replace(/^#/, '');
  navigateTo(VIEW_META[initialHash] ? initialHash : 'inicio', false);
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
