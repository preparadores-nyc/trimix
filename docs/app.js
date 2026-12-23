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
let templateCatalog = [];
let templateCategories = [];
let contentAngleOptions = [];
let activeTplCategory = 'all';
let activeTplFormat = 'story';
let activeTplQuery = '';
let previewModalTplId = '';
let previewModalFormat = 'story';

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

async function refreshRecommendedPlan() {
  ['Ig', 'Fb'].forEach((k) => {
    const chk = $(`chk${k}`);
    const tile = $(`tile-${k.toLowerCase()}`);
    if (tile && chk) tile.classList.toggle('on', chk.checked);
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

['chkIg', 'chkFb'].forEach((id) => $(id)?.addEventListener('change', refreshRecommendedPlan));

async function loadTemplateCatalog(force = false) {
  if (templateCatalog.length && !force) return;
  try {
    const [res, angRes] = await Promise.all([
      api('/api/templates'),
      contentAngleOptions.length ? Promise.resolve({ options: contentAngleOptions }) : api('/api/content-angles').catch(() => ({ options: [] }))
    ]);
    templateCatalog = res.templates || [];
    templateCategories = res.categories || [];
    if (Array.isArray(angRes?.options) && angRes.options.length) {
      contentAngleOptions = angRes.options;
    }
  } catch {}
}

function resolveTemplateName(id) {
  if (!id) return 'Trimix Viral 3D Pink';
  if (String(id).startsWith('mix:')) {
    const cat = id.slice(4);
    const co = templateCategories.find((x) => x.id === cat);
    return `Mix (${co ? co.name : 'Todas'})`;
  }
  return templateCatalog.find((t) => t.id === id)?.name || id;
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
    const storyTpl = resolveTemplateName(b.storyTemplateId);
    const feedTpl = resolveTemplateName(b.feedTemplateId);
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
          <div>📦 <strong>${prodsCount}</strong> productos · 🎨 Hist: <strong>${escHtml(storyTpl)}</strong></div>
          <div>🖼️ Feed: <strong>${escHtml(feedTpl)}</strong></div>
        </div>
        <div class="mp-card-actions">
          <button type="button" class="pill-nav" style="font-size:11.5px;padding:4px 9px;" data-mp-select="${escHtml(b.id)}">${isAct ? '✓ Activa' : 'Seleccionar'}</button>
          <button type="button" class="pill-nav pink" style="font-size:11.5px;padding:4px 9px;" data-mp-tpl="${escHtml(b.id)}">🧩 Elegir Template</button>
          <button type="button" class="pill-nav" style="font-size:11.5px;padding:4px 9px;" data-mp-content="${escHtml(b.id)}">💬 Contenido</button>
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
  grid.querySelectorAll('[data-mp-tpl]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      activeBrandId = btn.dataset.mpTpl;
      await refreshSessionAndBrands();
      document.querySelector('.stab[data-stab="modelos"]')?.click();
    });
  });
  grid.querySelectorAll('[data-mp-content]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      activeBrandId = btn.dataset.mpContent;
      await refreshSessionAndBrands();
      document.querySelector('.stab[data-stab="contenido"]')?.click();
    });
  });
}

function renderContentStrategyTab(b) {
  const grid = $('contentAnglesGrid');
  const rotBox = $('dailyRotationBox');
  const prodBox = $('detectedProductsBox');
  if (!b) return;

  const selected = new Set(Array.isArray(b.contentAngles) && b.contentAngles.length
    ? b.contentAngles
    : ['detallar_pedido', 'como_solicitar', 'beneficios_diferenciales']);

  if ($('contentCustomPrompt')) {
    $('contentCustomPrompt').value = b.contentCustomPrompt || '';
  }

  if (grid && contentAngleOptions.length) {
    grid.innerHTML = contentAngleOptions.map((opt) => {
      const checked = selected.has(opt.id);
      return `
        <label class="angle-card ${checked ? 'selected' : ''}" data-angle-id="${escHtml(opt.id)}">
          <input type="checkbox" value="${escHtml(opt.id)}" ${checked ? 'checked' : ''} />
          <div>
            <strong>${opt.icon || '✨'} ${escHtml(opt.label)}</strong>
            <span>${escHtml(opt.desc)}</span>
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

  if (rotBox) {
    if (!prods.length) {
      rotBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:#f8fafc;border:1px solid var(--border);font-size:12.5px;color:var(--muted);">Aún no hemos investigado los productos de <strong>${escHtml(b.name)}</strong>. Ve al Paso 1 y presiona <strong>🧠 Investigar Perfil, Web y Productos</strong> o agrega uno manualmente abajo.</div>`;
    } else {
      rotBox.innerHTML = prods.map((p, i) => {
        const isToday = i === todayIdx;
        const isNext = prods.length > 1 && i === nextIdx;
        return `
          <div class="prod-item-row ${isToday ? 'today' : ''}">
            <div style="flex:1;min-width:0;">
              <strong style="font-size:13px;">${i + 1}. ${escHtml(p.name)} ${p.price ? `<span style="color:var(--pink);">(${escHtml(p.price)})</span>` : ''}</strong>
              <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${escHtml(p.summary || p.description || '')}</div>
            </div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;">
              ${isToday ? '<span class="badge ok">🔥 HOY</span>' : isNext ? '<span class="badge warn">📅 MAÑANA</span>' : `<span class="badge">Día ${i + 1}</span>`}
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

  if (prodBox) {
    if (prods.length) {
      prodBox.style.display = 'block';
      prodBox.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong>📦 Productos detectados (${prods.length}) — Rotación 1 por día</strong>
          <button type="button" class="pill-nav" style="font-size:11.5px;" data-jump-content="1">Editar enfoque →</button>
        </div>
        ${prods.slice(0, 5).map((p, i) => `
          <div class="prod-item-row ${i === todayIdx ? 'today' : ''}">
            <div>
              <strong>${escHtml(p.name)}</strong> ${p.price ? `<span class="badge warn">${escHtml(p.price)}</span>` : ''}
              <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${escHtml((p.summary || '').slice(0, 110))}</div>
            </div>
            ${i === todayIdx ? '<span class="badge ok">HOY</span>' : ''}
          </div>
        `).join('')}
      `;
      prodBox.querySelector('[data-jump-content]')?.addEventListener('click', () => {
        document.querySelector('.stab[data-stab="contenido"]')?.click();
      });
    } else {
      prodBox.style.display = 'none';
    }
  }
}

function getActiveBrandObj() {
  return brands.find((x) => x.id === activeBrandId) || brands[0] || null;
}

function renderDeepProfileBox(b) {
  const box = $('deepProfileBox');
  if (!box) return;
  const dp = b?.deepProfile;
  if (!dp) {
    box.style.display = 'none';
    return;
  }
  const catObj = templateCategories.find((x) => x.id === dp.recommendedCategory);
  const catLabel = catObj ? `${catObj.icon} ${catObj.name}` : (dp.recommendedCategory || 'Personalizada');
  const sourcesTxt = (dp.sources || []).length ? dp.sources.join(' + ') : 'Perfil ingresado';
  const kws = (dp.keywords || []).slice(0, 6).map((k) => `<span class="deep-chip">#${escHtml(k)}</span>`).join('');
  const offs = (dp.offers || []).slice(0, 4).map((o) => `<span class="deep-chip pink">🏷️ ${escHtml(o)}</span>`).join('');
  const prods = Array.isArray(dp.products) && dp.products.length ? dp.products : (Array.isArray(b?.products) ? b.products : []);
  const prodChips = prods.slice(0, 12).map((p) => `<span class="deep-chip">📦 ${escHtml(p.name)}${p.price ? ` · ${escHtml(p.price)}` : ''}</span>`).join('');
  const extraProds = prods.length > 12 ? `<span class="deep-chip pink">+${prods.length - 12} más</span>` : '';
  const crawledCount = (dp.websitesCrawled || []).length;
  const webTxt = dp.discoveredWebsite
    ? `🌐 Web investigada: <strong>${escHtml(dp.discoveredWebsite.replace(/^https?:\/\//i, ''))}</strong> (${crawledCount} pág.)`
    : '';
  const daySeed = Math.floor(Date.now() / 86400000);
  const topicsArr = Array.isArray(b?.topics) ? b.topics : [];
  const todayTopic = topicsArr.length ? topicsArr[Math.abs(daySeed) % topicsArr.length] : null;
  const nextTopic = topicsArr.length > 1 ? topicsArr[(Math.abs(daySeed) + 1) % topicsArr.length] : null;
  const rotationHtml = todayTopic
    ? `<div style="margin-top:8px;padding:8px 10px;border-radius:6px;background:#fff;border:1px solid var(--border);font-size:12px;">
         🔄 <strong>Rotación diaria automática (${topicsArr.length} productos):</strong>
         Hoy toca <strong style="color:var(--pink);">${escHtml(todayTopic.productName || todayTopic.headline)}</strong>${todayTopic.productPrice ? ` (${escHtml(todayTopic.productPrice)})` : ''}${nextTopic ? ` · Mañana: <strong>${escHtml(nextTopic.productName || nextTopic.headline)}</strong>` : ''}
       </div>`
    : '';

  box.style.display = 'block';
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <strong>🧠 Análisis Profundo Completado</strong>
      <span class="badge ok">${escHtml(sourcesTxt)} · ${Number(dp.postsAnalyzed || 0)} posts · ${prods.length} productos</span>
    </div>
    ${webTxt ? `<div style="margin-top:5px;font-size:12px;color:var(--ink);">${webTxt}</div>` : ''}
    <div style="margin-top:6px;color:var(--muted);">${escHtml(dp.summary || '')}</div>
    <div style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;">
      <div><strong>Tono detectado:</strong><br/><span>${escHtml(dp.tone || 'Moderno')}</span></div>
      <div><strong>Categoría recomendada:</strong><br/><span style="color:var(--pink);font-weight:800;">${escHtml(catLabel)}</span></div>
    </div>
    ${prods.length ? `<div style="margin-top:10px;"><strong style="font-size:12px;">🛍️ Productos / Servicios identificados (${prods.length}):</strong><div class="deep-tags-row">${prodChips}${extraProds}</div></div>` : ''}
    ${rotationHtml}
    ${(kws || offs) ? `<div class="deep-tags-row">${offs}${kws}</div>` : ''}
    <div style="margin-top:10px;">
      <button type="button" id="btnJumpRecommendedTpls" class="pill-nav pink" style="font-size:12px;">Ver modelos de ${escHtml(catLabel)} →</button>
    </div>
  `;
  $('btnJumpRecommendedTpls')?.addEventListener('click', () => {
    activeTplCategory = dp.recommendedCategory || 'all';
    renderTemplateGallery();
    document.querySelector('.stab[data-stab="modelos"]')?.click();
  });
}

function renderDailyProductControls(b) {
  const sel = $('productFocusSelect');
  const sum = $('dailyProductSummary');
  if (!sel || !sum) return;
  const items = (Array.isArray(b?.products) && b.products.length)
    ? b.products.map((p) => ({ name: p.name, price: p.price || '' }))
    : (Array.isArray(b?.topics) ? b.topics.map((t) => ({ name: t.productName || t.headline, price: t.productPrice || '' })) : []);
  const daySeed = Math.floor(Date.now() / 86400000);
  const todayIdx = items.length ? Math.abs(daySeed) % items.length : 0;
  const nextIdx = items.length > 1 ? (todayIdx + 1) % items.length : 0;
  const todayT = items[todayIdx];
  const nextT = items[nextIdx];
  if (todayT) {
    sum.innerHTML = `🔄 Rotación diaria (${items.length} productos): Hoy → <span style="color:var(--pink);">${escHtml(todayT.name)}</span>${todayT.price ? ` (${escHtml(todayT.price)})` : ''}${nextT && nextT !== todayT ? ` · Mañana → ${escHtml(nextT.name)}` : ''}`;
  } else {
    sum.textContent = '🔄 Analiza tu página en el Paso 1 para identificar todos tus productos.';
  }
  const prevVal = sel.value || 'auto';
  sel.innerHTML = [
    `<option value="auto">🔄 Automático — Hoy: ${escHtml(todayT?.name || 'Producto del día')} (1 nuevo cada día)</option>`,
    ...items.map((t, i) => `<option value="${i}">Día ${i + 1} · ${escHtml(t.name)}${t.price ? ` (${escHtml(t.price)})` : ''}</option>`)
  ].join('');
  if ([...sel.options].some((o) => o.value === prevVal)) sel.value = prevVal;
}

async function saveBrandTemplateSelection(patch) {
  if (!activeBrandId) return;
  try {
    await api('/api/brands', {
      method: 'POST',
      body: JSON.stringify({ id: activeBrandId, ...patch })
    });
    await refreshSessionAndBrands();
  } catch (err) {
    alert(err.message);
  }
}

function openLiveTemplatePreview(tplId, fmt = activeTplFormat) {
  const tpl = templateCatalog.find((t) => t.id === tplId);
  if (!tpl || !$('tplPreviewModal')) return;
  previewModalTplId = tplId;
  previewModalFormat = fmt;
  $('tplPreviewTitle').textContent = `${tpl.name} (${tpl.badge})`;
  $('tplPreviewMeta').textContent = `${tpl.tagline} · Render real con tu marca`;
  $('btnPrevFmtStory')?.classList.toggle('active', fmt === 'story');
  $('btnPrevFmtFeed')?.classList.toggle('active', fmt === 'feed');

  const isStory = fmt !== 'feed';
  const targetW = isStory ? 310 : 340;
  const srcW = 1080;
  const srcH = isStory ? 1920 : 1350;
  const scale = targetW / srcW;
  const targetH = Math.round(srcH * scale);

  const shell = $('liveIframeShell');
  const frame = $('livePreviewIframe');
  shell.style.width = `${targetW}px`;
  shell.style.height = `${targetH}px`;
  frame.style.width = `${srcW}px`;
  frame.style.height = `${srcH}px`;
  frame.style.transform = `scale(${scale})`;
  const tokQ = authToken ? `&token=${encodeURIComponent(authToken)}` : '';
  frame.src = `${API_BASE}/api/templates/${encodeURIComponent(tplId)}/preview?format=${fmt}&brandId=${encodeURIComponent(activeBrandId)}${tokQ}&t=${Date.now()}`;
  $('tplPreviewModal').classList.add('open');
}

function renderTemplateGallery() {
  const catBar = $('tplCategoryBar');
  const grid = $('tplGalleryGrid');
  if (!catBar || !grid || !templateCatalog.length) return;

  const b = getActiveBrandObj();
  const storyId = b?.storyTemplateId || 'energetic-trimix-3d';
  const feedId = b?.feedTemplateId || 'energetic-trimix-3d';
  const recCat = b?.deepProfile?.recommendedCategory || b?.templateCategory || '';

  const findName = (id) => {
    if (String(id).startsWith('mix:')) {
      const cat = id.slice(4);
      const co = templateCategories.find((x) => x.id === cat);
      return `Mix Variado (${co ? co.name : 'Todas'})`;
    }
    return templateCatalog.find((t) => t.id === id)?.name || id;
  };
  if ($('tplActiveBrandLabel')) $('tplActiveBrandLabel').textContent = b?.name || 'Tu Marca';
  if ($('activeStoryTplLabel')) $('activeStoryTplLabel').textContent = `📱 Historias: ${resolveTemplateName(storyId)}`;
  if ($('activeFeedTplLabel')) $('activeFeedTplLabel').textContent = `🖼️ Feed: ${resolveTemplateName(feedId)}`;

  catBar.innerHTML = [
    `<button type="button" class="tpl-cat-chip ${activeTplCategory === 'all' ? 'active' : ''}" data-cat="all">🌐 Todas (${templateCatalog.length})</button>`,
    ...templateCategories.map((cat) => {
      const isRec = recCat && cat.id === recCat;
      return `<button type="button" class="tpl-cat-chip ${activeTplCategory === cat.id ? 'active' : ''} ${isRec ? 'recommended' : ''}" data-cat="${escHtml(cat.id)}">${cat.icon} ${escHtml(cat.name)} (${cat.count})${isRec ? ' ★' : ''}</button>`;
    })
  ].join('');

  catBar.querySelectorAll('.tpl-cat-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTplCategory = btn.dataset.cat || 'all';
      renderTemplateGallery();
    });
  });

  const q = activeTplQuery.toLowerCase().trim();
  const filtered = templateCatalog.filter((t) => {
    if (activeTplCategory !== 'all' && t.category !== activeTplCategory) return false;
    if (q) {
      const hay = `${t.id} ${t.name} ${t.category} ${t.archetype} ${t.badge} ${t.tagline}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if ($('tplCountBadge')) $('tplCountBadge').textContent = `${filtered.length} de ${templateCatalog.length} modelos`;

  if (!filtered.length) {
    grid.innerHTML = `<div style="grid-column:1 / -1;padding:24px;text-align:center;color:var(--muted);">No se encontraron modelos para "${escHtml(activeTplQuery)}". Prueba otra categoría o limpia el buscador.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((t) => {
    const isStorySel = storyId === t.id;
    const isFeedSel = feedId === t.id;
    const tokQ = authToken ? `&token=${encodeURIComponent(authToken)}` : '';
    const thumbUrl = `${API_BASE}/api/templates/${encodeURIComponent(t.id)}/thumb.svg?format=${activeTplFormat}${tokQ}`;
    const c = t.colors || {};
    return `
      <article class="tpl-card ${isStorySel ? 'sel-story' : ''} ${isFeedSel ? 'sel-feed' : ''}">
        <div class="tpl-thumb-wrap" data-prev-tpl="${escHtml(t.id)}">
          <div class="tpl-selected-tags">
            ${t.isCustom ? '<span class="tpl-sel-pill" style="background:#7c3aed;">⭐ Mi Template</span>' : ''}
            ${isStorySel ? '<span class="tpl-sel-pill">✓ Historias</span>' : ''}
            ${isFeedSel ? '<span class="tpl-sel-pill feed">✓ Feed</span>' : ''}
          </div>
          <img src="${thumbUrl}" alt="${escHtml(t.name)}" loading="lazy" />
        </div>
        <div class="tpl-body">
          <div class="tpl-title-row">
            <strong>${escHtml(t.name)}</strong>
            <span class="tpl-badge">${escHtml(t.badge)}</span>
          </div>
          <div class="tpl-desc">${escHtml(t.tagline)}</div>
          <div class="tpl-swatches">
            <span class="tpl-swatch" style="background:${escHtml(c.bg || '#fff')}"></span>
            <span class="tpl-swatch" style="background:${escHtml(c.accent || '#ec4899')}"></span>
            <span class="tpl-swatch" style="background:${escHtml(c.accent2 || '#8b5cf6')}"></span>
            ${t.isCustom ? `<button type="button" class="pill-nav" style="margin-left:auto;padding:2px 7px;font-size:10.5px;color:#dc2626;border-color:#fca5a5;" data-del-custom="${escHtml(t.id)}">🗑️ Borrar</button>` : `<span style="font-size:10.5px;color:var(--muted);margin-left:auto;">${escHtml(t.category)}</span>`}
          </div>
          <div class="tpl-actions">
            <button type="button" class="tpl-preview-btn" data-prev-tpl="${escHtml(t.id)}">👁️ Vista previa con mi marca</button>
            <button type="button" class="tpl-act-btn ${isStorySel ? 'active' : ''}" data-use-story="${escHtml(t.id)}">${isStorySel ? '✓ Historias' : 'Usar Historias'}</button>
            <button type="button" class="tpl-act-btn ${isFeedSel ? 'active-feed' : ''}" data-use-feed="${escHtml(t.id)}">${isFeedSel ? '✓ Feed' : 'Usar Feed'}</button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('[data-prev-tpl]').forEach((el) => {
    el.addEventListener('click', () => openLiveTemplatePreview(el.dataset.prevTpl, activeTplFormat));
  });
  grid.querySelectorAll('[data-use-story]').forEach((btn) => {
    btn.addEventListener('click', () => saveBrandTemplateSelection({ storyTemplateId: btn.dataset.useStory }));
  });
  grid.querySelectorAll('[data-use-feed]').forEach((btn) => {
    btn.addEventListener('click', () => saveBrandTemplateSelection({ feedTemplateId: btn.dataset.useFeed }));
  });
  grid.querySelectorAll('[data-del-custom]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm('¿Eliminar este template de Mis Templates?')) return;
      await api(`/api/templates/custom/${encodeURIComponent(btn.dataset.delCustom)}`, { method: 'DELETE' });
      await loadTemplateCatalog(true);
      renderTemplateGallery();
    });
  });
}

document.querySelectorAll('.tpl-fmt-btn[data-tpl-format]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeTplFormat = btn.dataset.tplFormat || 'story';
    document.querySelectorAll('.tpl-fmt-btn[data-tpl-format]').forEach((b) => b.classList.toggle('active', b === btn));
    renderTemplateGallery();
  });
});

$('tplSearchInput')?.addEventListener('input', (e) => {
  activeTplQuery = e.target.value || '';
  renderTemplateGallery();
});

$('btnMixCategory')?.addEventListener('click', async () => {
  const mixVal = `mix:${activeTplCategory}`;
  await saveBrandTemplateSelection({
    templateCategory: activeTplCategory === 'all' ? 'energeticos' : activeTplCategory,
    storyTemplateId: mixVal,
    feedTemplateId: mixVal
  });
});

$('btnCloseTplPreview')?.addEventListener('click', () => $('tplPreviewModal')?.classList.remove('open'));
$('btnPrevFmtStory')?.addEventListener('click', () => openLiveTemplatePreview(previewModalTplId, 'story'));
$('btnPrevFmtFeed')?.addEventListener('click', () => openLiveTemplatePreview(previewModalTplId, 'feed'));
$('btnPrevUseStory')?.addEventListener('click', async () => {
  if (!previewModalTplId) return;
  await saveBrandTemplateSelection({ storyTemplateId: previewModalTplId });
  $('tplPreviewModal')?.classList.remove('open');
});
$('btnPrevUseFeed')?.addEventListener('click', async () => {
  if (!previewModalTplId) return;
  await saveBrandTemplateSelection({ feedTemplateId: previewModalTplId });
  $('tplPreviewModal')?.classList.remove('open');
});

async function refreshSessionAndBrands() {
  const [cfgRes, plansRes, me] = await Promise.all([
    api('/api/auth/config').catch(() => ({})),
    api('/api/plans').catch(() => ({ plans: [] })),
    api('/api/auth/me'),
    loadTemplateCatalog()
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
    if ($('connBadgesRow')) {
      const fbLabel = c.facebook?.oauthConnected
        ? `OAuth · ${c.facebook.oauthPageName || c.facebook.oauthUserName || 'Conectada'}`
        : c.facebook?.oauthUserConnected
          ? `Sin Páginas (${c.facebook.oauthUserName || 'Cuenta personal'})`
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
            ? `Páginas encontradas en Facebook (${pages.length}) · Elige cuál conectar:`
            : `Cuenta Facebook conectada (${c.facebook?.oauthUserName || 'Usuario'}) · 0 Páginas encontradas`;
        }
        if ($('metaPagesList')) {
          if (!pages.length) {
            $('metaPagesList').innerHTML = `
              <div style="padding:10px 12px;border-radius:6px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:12.5px;line-height:1.45;">
                <strong>❌ Esta cuenta no tiene ninguna Página de Facebook.</strong><br/>
                Las cuentas personales sin Página <strong>no sirven</strong> para publicar automático en Meta. Crea una Página de negocio en Facebook y vuelve a presionar <strong>Conectar Facebook (OAuth)</strong>.
                <div style="margin-top:8px;">
                  <a href="https://www.facebook.com/pages/create" target="_blank" rel="noopener" class="pill-nav" style="font-size:11.5px;background:#fff;">Crear Página en Facebook ↗</a>
                </div>
              </div>
            `;
          } else {
            $('metaPagesList').innerHTML = pages.map((p) => {
              const selected = p.id === c.facebook?.oauthPageId;
              const badge = p.statusCode === 'ready_both'
                ? '<span class="badge ok">✅ Sirve (FB + IG)</span>'
                : p.statusCode === 'fb_only'
                  ? '<span class="badge warn">⚠️ Sirve solo FB (sin IG)</span>'
                  : '<span class="badge" style="background:#fee2e2;color:#991b1b;">❌ No sirve (sin permiso)</span>';
              const igTxt = p.igUsername ? `Instagram: ${escHtml(p.igUsername)}` : 'Sin Instagram Profesional vinculado';
              return `
                <button type="button" class="meta-page-choice" data-page-id="${escHtml(p.id)}" style="text-align:left;padding:10px 12px;border-radius:8px;border:1.5px solid ${selected ? 'var(--pink)' : 'var(--border)'};background:${selected ? '#fff1f8' : '#fff'};cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                  <div>
                    <strong style="font-size:13px;color:var(--ink);">${selected ? '● ' : ''}${escHtml(p.name)}</strong>
                    <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${igTxt} · ${escHtml(p.statusReason || '')}</div>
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
        if ($('metaPageSelect')) {
          $('metaPageSelect').innerHTML = pages.map((p) => `<option value="${escHtml(p.id)}" ${p.id === c.facebook?.oauthPageId ? 'selected' : ''}>${escHtml(p.name)}</option>`).join('');
        }
      } else {
        $('metaPageSelectWrap').style.display = 'none';
      }
    }
    renderMultiPagesPanel();
    renderDeepProfileBox(b);
    renderContentStrategyTab(b);
    renderDailyProductControls(b);
    renderTemplateGallery();
  }
}

$('btnAddPageWorkspace')?.addEventListener('click', async () => {
  const name = prompt('Nombre de la nueva página / negocio que vas a conectar:');
  if (!name) return;
  try {
    const res = await api('/api/brands', { method: 'POST', body: JSON.stringify({ name }) });
    activeBrandId = res.brand.id;
    await refreshSessionAndBrands();
    $('credsMsg').textContent = `✅ Espacio "${res.brand.name}" creado. Ahora conecta su cuenta Meta (OAuth) arriba.`;
  } catch (err) {
    alert(err.message);
  }
});

$('btnSyncAllMetaPages')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  $('btnSyncAllMetaPages').disabled = true;
  try {
    const res = await api(`/api/brands/${activeBrandId}/oauth/sync-pages`, { method: 'POST' });
    $('credsMsg').textContent = `✅ ${res.synced?.length || 0} páginas separadas y organizadas con su propio espacio y templates.`;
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
    $('contentStrategyMsg').textContent = '⚠️ Selecciona al menos una opción de contenido.';
    return;
  }
  try {
    await api('/api/brands', {
      method: 'POST',
      body: JSON.stringify({
        id: activeBrandId,
        contentAngles: checked,
        contentCustomPrompt: $('contentCustomPrompt')?.value?.trim() || ''
      })
    });
    $('contentStrategyMsg').textContent = `✅ Enfoque guardado (${checked.length} opciones seleccionadas). Tus próximos flyers y descripciones lo aplicarán automáticamente.`;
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
      description: desc || `${name} con atención directa y rápida en ${b.name}`,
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
  $('customTplMsg').textContent = '🎨 Analizando paleta y estilo de tu imagen de referencia...';
  try {
    const fd = new FormData();
    fd.append('image', file);
    fd.append('name', $('customTplName')?.value?.trim() || file.name.replace(/\.[^.]+$/, ''));
    fd.append('styleMode', $('customTplStyleMode')?.value || 'custom_reference');
    const res = await api('/api/templates/custom', { method: 'POST', body: fd });
    await loadTemplateCatalog(true);
    activeTplCategory = 'mis-templates';
    if ($('customTplName')) $('customTplName').value = '';
    if ($('customTplFile')) $('customTplFile').value = '';
    $('customTplMsg').textContent = `✅ "${res.template.name}" creado y guardado en ⭐ Mis Templates. Ya puedes aplicarlo a Historias o Feed.`;
    renderTemplateGallery();
  } catch (err) {
    $('customTplMsg').textContent = `❌ ${err.message}`;
  } finally {
    $('btnCreateCustomTpl').disabled = false;
  }
});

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

function startOfficialOAuthPopup(platform) {
  const mapChk = { instagram: 'chkIg', facebook: 'chkFb' };
  const targetChk = $(mapChk[platform]);
  if (targetChk && !targetChk.checked) {
    targetChk.checked = true;
    refreshRecommendedPlan();
  }
  const url = `${API_BASE}/api/oauth/${encodeURIComponent(platform)}/start?brandId=${encodeURIComponent(activeBrandId)}&channel=web${authToken ? `&token=${encodeURIComponent(authToken)}` : ''}`;
  $('credsMsg').textContent = `🔗 Abriendo autorización oficial OAuth de ${platform.toUpperCase()}...`;
  const pop = window.open(url, 'trimix_oauth_popup', 'width=540,height=720,menubar=no,toolbar=no,status=no');
  if (!pop) {
    window.location.href = url;
  }
}

async function handleOAuthDonePayload(data) {
  if (!data || data.type !== 'trimix_oauth_done') return;
  if (data.ok) {
    $('credsMsg').textContent = `✅ ${data.accountLabel || data.platform} conectado por OAuth. Revisa abajo tus Páginas compatibles.`;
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
    startOfficialOAuthPopup(plat);
  });
});

$('btnAnalyze').addEventListener('click', async () => {
  $('btnAnalyze').disabled = true;
  $('analyzeResult').textContent = '🧠 Leyendo en profundidad tu perfil, publicaciones y contenido...';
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
    const recCat = res.analyzed?.templateCategory || 'all';
    const prodsCount = Number(res.analyzed?.products?.length || res.analyzed?.deepProfile?.productsFound || 0);
    $('analyzeResult').innerHTML = `✅ <strong>${escHtml(res.analyzed.name)}</strong> analizada (${Number(res.analyzed?.deepProfile?.postsAnalyzed || 0)} posts · <strong>${prodsCount} productos identificados</strong>). Rotación diaria lista · Categoría: <strong>${escHtml(recCat)}</strong>.`;
    activeTplCategory = recCat;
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
      $('captionProductBadge').textContent = fp
        ? `📦 Hoy: ${fp.name}${fp.nextProductName ? ` · Mañana: ${fp.nextProductName}` : ''}`
        : '✨ Listo para publicar';
    }
  }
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
  const focusVal = $('productFocusSelect')?.value;
  const productIndex = (focusVal && focusVal !== 'auto' && !Number.isNaN(Number(focusVal))) ? Number(focusVal) : null;
  $('btnPreview').disabled = true;
  $('btnPublish').disabled = true;
  $('consoleBox').textContent = '✨ Preparando tus diseños del producto del día...';
  try {
    const { job } = await api('/api/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ brandId: activeBrandId, mode, targets, ...(productIndex !== null ? { productIndex } : {}) })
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

$('btnCopyCaption')?.addEventListener('click', async () => {
  const txt = $('captionPreviewText')?.textContent || '';
  if (!txt) return;
  try {
    await navigator.clipboard.writeText(txt);
    $('btnCopyCaption').textContent = '✅ ¡Copiado!';
    setTimeout(() => { $('btnCopyCaption').textContent = '📋 Copiar descripción'; }, 1800);
  } catch {}
});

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
