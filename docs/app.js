'use strict';

const API_BASE = window.TRIMIX_API_BASE || '';
let authToken = localStorage.getItem('trimix_token') || '';
let authConfig = {};
let plansList = [];
let currentUser = null;
let currentPlan = null;
let brands = [];
let activeBrandId = localStorage.getItem('trimix_active_brand_id') || '';
let lastRenderedBrandId = '';
let activeBrandJobs = [];
let dragProdIndex = -1;
let selectedCheckoutPlanId = 'pro';
let currentJobId = null;
let pollTimer = null;
let etaClockTimer = null;
let etaTargetMs = 0;
let etaStartedMs = 0;
let etaActive = false;
let myTemplates = [];
let templateCategories = [];
let activeTplCategory = 'all';
let contentAngleOptions = [];
let reelStyleOptions = [
  { id: 'flyer_sync', name: 'Sincronizado con tus Flyers', badge: 'Flyer + Motion', desc: 'Anima tus 3 Historias con zoom Ken Burns, resortes, subtítulos cinéticos y cierre CTA.', independent: false },
  { id: 'cinema_3d', name: 'Animación 3D Cinematográfica', badge: '3D Pixar', desc: 'Mundo 3D real con personaje estilizado, puertas mágicas iluminadas, cámara de cine, partículas y cierre con fuegos artificiales.', independent: true },
  { id: 'animation_2d', name: 'Animación 2D / Explicativo', badge: 'Animación', desc: 'Personaje 2D animado, íconos ilustrados en movimiento, fondos vibrantes y tarjetas explicativas (independiente del flyer).', independent: true },
  { id: 'paper_cut', name: 'Papel Recortado (Paper Cut)', badge: 'Artesanal 3D', desc: 'Capas de papel texturizado con sombras reales, cintas doradas y sellos animados estilo estudio.', independent: true },
  { id: 'kinetic_neon', name: 'Tipografía Cinética Neón', badge: 'Viral Alto Impacto', desc: 'Fondo oscuro con ondas neón al ritmo de la música, tipografía gigante y alto contraste para retención máxima.', independent: true },
  { id: 'stick_story', name: 'Stick Story (Paso a Paso)', badge: 'Storytelling', desc: 'Personaje ilustrado expresivo que cuenta problema → solución paso a paso → resultado feliz.', independent: true },
  { id: 'minimal_luxury', name: 'Editorial Minimalista / Premium', badge: 'Elegante', desc: 'Estética de revista limpia, líneas geométricas animadas, luz cálida y ritmo cinematográfico.', independent: true }
];
let aiEngineStatus = { enabled: true, primaryModel: 'Trimix HTML Pro (100% Gratis)' };
let activeView = 'inicio';
let workingCalendarDay = null; // null = Modo General (HOY / todo el mes); { dayOffset, dateKey, label, isToday, productName } = Día específico
let lightboxItems = [];
let lightboxIndex = 0;
let analysisOptionsSavePromise = Promise.resolve();
let reelConfigSavePromise = Promise.resolve();

const VIEW_META = {
  inicio: { title: 'Inicio', stepIndex: 0 },
  'paso-conectar': { title: 'Paso 1 · Conectar redes', stepIndex: 1 },
  'paso-negocio': { title: 'Paso 2 · Analizar negocio', stepIndex: 2 },
  'paso-tema': { title: 'Paso 3 · Tema y calendario', stepIndex: 3 },
  'paso-estilo': { title: 'Paso 4 · Plantilla de flyer', stepIndex: 4 },
  'paso-publicar': { title: 'Paso 5 · Generar y publicar', stepIndex: 5 },
  chatbot: { title: 'Chat Bot IA (Beta)', stepIndex: 0 },
  anuncios: { title: 'Anuncios Meta (Beta)', stepIndex: 0 },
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

  if (target === 'paso-estilo') {
    requestAnimationFrame(() => {
      if (typeof fitLiveDesignIframeScale === 'function') fitLiveDesignIframeScale();
      if (typeof scheduleLiveDesignPreviewReload === 'function') scheduleLiveDesignPreviewReload(false);
    });
  }

  if (target === 'paso-publicar') {
    updateLaunchSummary();
    syncPublishMatrixUi();
  }

  if (target === 'chatbot') {
    renderChatbotSection();
  }

  if (target === 'anuncios') {
    loadAdsSection();
  }

  renderStudioWorkingScopeBanner();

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
  const rot = brand?.templateRotation;
  if (rot?.enabled) {
    const ids = Array.isArray(rot.templateIds) ? rot.templateIds : [];
    const pool = ids.length ? ids : myTemplates.map((t) => t.id);
    return `Rotativo (${pool.length} plantilla${pool.length === 1 ? '' : 's'})`;
  }
  const sid = brand?.storyTemplateId || 'glass-pink';
  const found = myTemplates.find((t) => t.id === sid);
  if (found) return found.name;
  return 'Glass Neon Pink';
}

function resolveReelStyleName(brand) {
  const rot = brand?.reelConfig?.rotation;
  if (rot?.enabled) {
    const ids = Array.isArray(rot.styles) ? rot.styles : [];
    const count = ids.length || reelStyleOptions.length;
    return `Rotativo (${count} estilo${count === 1 ? '' : 's'})`;
  }
  const rid = brand?.reelConfig?.style || 'flyer_sync';
  const found = reelStyleOptions.find((x) => x.id === rid);
  return found ? found.name : 'Sincronizado con tus Flyers';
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

function resolveLogoSrc(brand) {
  const raw = String(brand?.logoUrl || '').trim();
  if (!raw) return `${API_BASE}/assets/trimix-symbol.png`;
  if (/^(https?:|data:)/i.test(raw)) return raw;
  return `${API_BASE}${raw.startsWith('/') ? '' : '/'}${raw}`;
}

function formatProductWithPrice(p) {
  if (!p) return '';
  const name = String(p.name || '').trim();
  const price = String(p.price || '').trim();
  return price ? `${name} · ${price}` : name;
}

function getTodayProductFromBrand(b) {
  const cal = Array.isArray(b?.calendar) ? b.calendar : [];
  if (cal[0]?.product?.name) return cal[0].product;
  const prods = Array.isArray(b?.products) ? b.products : [];
  if (!prods.length) return null;
  const daySeed = Math.floor(Date.now() / 86400000);
  return prods[Math.abs(daySeed) % prods.length];
}

function getSelectedTopicMode() {
  return $('radioModeCustom')?.checked ? 'custom' : 'auto';
}

function getSelectedCustomScope() {
  return $('radioScopePerDay')?.checked ? 'per_day' : 'all_days';
}

function collectPerDayPlannerFromDom() {
  const out = {};
  document.querySelectorAll('#perDayPlannerGrid .per-day-row').forEach((row) => {
    const dayKey = row.dataset.dayKey;
    const sel = row.querySelector('select');
    const inp = row.querySelector('input[type="text"]');
    const productId = sel?.value?.trim() || '';
    const text = inp?.value?.trim() || '';
    if (productId) out[dayKey] = { productId, text: '' };
    else if (text) out[dayKey] = { productId: '', text };
  });
  return out;
}

function syncTopicModePanels() {
  const mode = getSelectedTopicMode();
  const scope = getSelectedCustomScope();
  $('modeCardAuto')?.classList.toggle('selected', mode === 'auto');
  $('modeCardCustom')?.classList.toggle('selected', mode === 'custom');
  if ($('panelTopicAuto')) $('panelTopicAuto').style.display = mode === 'auto' ? 'block' : 'none';
  if ($('panelTopicCustom')) $('panelTopicCustom').style.display = mode === 'custom' ? 'block' : 'none';
  $('pillScopeAll')?.classList.toggle('active', scope === 'all_days');
  $('pillScopePerDay')?.classList.toggle('active', scope === 'per_day');
  if ($('panelCustomAllDays')) $('panelCustomAllDays').style.display = scope === 'all_days' ? 'block' : 'none';
  if ($('panelCustomPerDay')) $('panelCustomPerDay').style.display = scope === 'per_day' ? 'block' : 'none';
  updateLaunchSummary();
}

function syncAnalysisSourcePanels() {
  const useWeb = Boolean($('chkAnalyzeWeb')?.checked);
  const usePdf = Boolean($('chkAnalyzePdf')?.checked);
  $('srcCardWeb')?.classList.toggle('selected', useWeb);
  $('srcCardPdf')?.classList.toggle('selected', usePdf);
  if ($('panelAnalyzeWeb')) $('panelAnalyzeWeb').style.display = useWeb ? 'block' : 'none';
  if ($('panelAnalyzePdf')) $('panelAnalyzePdf').style.display = usePdf ? 'block' : 'none';
  if ($('btnAnalyze')) {
    $('btnAnalyze').textContent = (useWeb && usePdf)
      ? 'Analizar negocio (Página + PDF)'
      : useWeb
        ? 'Analizar negocio (Página)'
        : usePdf
          ? 'Analizar negocio (PDF)'
          : 'Selecciona al menos una opción';
    $('btnAnalyze').disabled = !useWeb && !usePdf;
  }
}

function persistAnalysisSourceOptions() {
  if (!activeBrandId) return Promise.resolve();
  const useWeb = Boolean($('chkAnalyzeWeb')?.checked);
  const usePdf = Boolean($('chkAnalyzePdf')?.checked);
  const idx = brands.findIndex((x) => x.id === activeBrandId);
  if (idx >= 0) {
    brands[idx] = {
      ...brands[idx],
      analysisOptions: { useWeb, usePdf }
    };
  }
  const req = api('/api/brands', {
    method: 'POST',
    body: JSON.stringify({
      id: activeBrandId,
      analysisOptions: { useWeb, usePdf }
    })
  }).catch(() => {});
  analysisOptionsSavePromise = req;
  return req;
}

function formatClockMMSS(totalSec) {
  const s = Math.max(0, Math.round(Number(totalSec || 0)));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function stopEtaCountdown({ showCompletedElapsed = false, elapsedSec = null } = {}) {
  clearInterval(etaClockTimer);
  etaClockTimer = null;
  etaActive = false;
  const badge = $('vpCountdownBadge');
  const txt = $('vpCountdownText');
  if (!badge || !txt) return;
  if (showCompletedElapsed) {
    const secs = elapsedSec !== null && elapsedSec !== undefined
      ? Number(elapsedSec)
      : (etaStartedMs ? Math.max(1, Math.round((Date.now() - etaStartedMs) / 1000)) : 0);
    if (secs > 0) {
      badge.style.display = 'inline-flex';
      txt.textContent = `Listo en ${formatClockMMSS(secs)}`;
      return;
    }
  }
  badge.style.display = 'none';
}

function renderEtaTick() {
  const badge = $('vpCountdownBadge');
  const txt = $('vpCountdownText');
  if (!badge || !txt || !etaActive) return;
  badge.style.display = 'inline-flex';
  const remSec = Math.ceil((etaTargetMs - Date.now()) / 1000);
  if (remSec > 2) {
    txt.textContent = `Quedan aprox. ${formatClockMMSS(remSec)}`;
  } else {
    const elapsed = etaStartedMs ? Math.max(1, Math.round((Date.now() - etaStartedMs) / 1000)) : 0;
    txt.textContent = `Finalizando… (${formatClockMMSS(elapsed)})`;
  }
}

function startOrSyncEtaCountdown({ etaSeconds = 30, startedAtMs = null } = {}) {
  const safeEta = Math.max(4, Number(etaSeconds || 30));
  if (!etaActive) {
    etaActive = true;
    etaStartedMs = Number(startedAtMs || Date.now());
    etaTargetMs = Date.now() + safeEta * 1000;
    clearInterval(etaClockTimer);
    renderEtaTick();
    etaClockTimer = setInterval(renderEtaTick, 1000);
  } else {
    // Reconciliación suave con el servidor para evitar saltos bruscos
    const desiredTarget = Date.now() + safeEta * 1000;
    etaTargetMs = Math.round(etaTargetMs * 0.45 + desiredTarget * 0.55);
    renderEtaTick();
  }
}

function updateVisualProgressCard({ state = 'idle', progress = 0, title = '', detail = '', mode = 'preview', stage = '' } = {}) {
  const card = $('visualProgressCard');
  if (!card) return;
  card.className = `visual-progress-card ${state}`;
  if ($('vpTitle')) $('vpTitle').textContent = title || 'Listo para crear tus flyers';
  if ($('jobStatusLine')) $('jobStatusLine').textContent = detail || '';
  if ($('vpPercent')) $('vpPercent').textContent = `${Math.max(0, Math.min(100, Math.round(Number(progress || 0))))}%`;
  if ($('vpBarFill')) $('vpBarFill').style.width = `${Math.max(0, Math.min(100, Math.round(Number(progress || 0))))}%`;

  const glyph = card.querySelector('.vp-glyph');
  if (glyph) {
    if (state === 'done') glyph.textContent = '✓';
    else if (state === 'warning') glyph.textContent = '!';
    else if (state === 'failed') glyph.textContent = '✕';
    else glyph.textContent = '✦';
  }

  const pubStep = card.querySelector('[data-vp-step="publish"]');
  if (pubStep) pubStep.style.display = mode === 'publish' ? 'inline-flex' : 'none';

  const setStep = (key, cls) => {
    const el = card.querySelector(`[data-vp-step="${key}"]`);
    if (!el) return;
    el.classList.remove('active', 'done');
    if (cls) el.classList.add(cls);
  };

  if (state === 'idle') {
    ['stories', 'feed', 'reel', 'publish'].forEach((k) => setStep(k, ''));
    return;
  }
  if (state === 'done') {
    ['stories', 'feed', 'reel', ...(mode === 'publish' ? ['publish'] : [])].forEach((k) => setStep(k, 'done'));
    return;
  }
  const pct = Number(progress || 0);
  setStep('stories', pct >= 66 || stage === 'feed' || stage === 'reel' || stage.startsWith('publish') ? 'done' : 'active');
  setStep('feed', pct >= 82 || stage === 'reel' || stage.startsWith('publish') ? 'done' : (stage === 'feed' ? 'active' : ''));
  setStep('reel', pct >= 95 || stage.startsWith('publish') ? 'done' : (stage === 'reel' ? 'active' : ''));
  if (mode === 'publish') {
    setStep('publish', state === 'warning' ? 'active' : (stage.startsWith('publish') ? 'active' : ''));
  }
}

function updateLaunchSummary() {
  const b = getActiveBrandObj();
  if (!b) return;
  if ($('sumBrandName')) $('sumBrandName').textContent = b.name || 'Tu Marca';
  if ($('sumStyleName')) $('sumStyleName').textContent = resolveStyleName(b);
  if ($('sumReelStyleName')) {
    const rName = resolveReelStyleName(b);
    const hasPrompt = Boolean(($('reelCustomPrompt')?.value || b.reelConfig?.prompt || '').trim());
    $('sumReelStyleName').textContent = hasPrompt ? `${rName} · Prompt` : rName;
  }

  const channels = selectedChannels().map((c) => (c === 'instagram' ? 'Instagram' : 'Facebook'));
  if ($('sumChannelsName')) $('sumChannelsName').textContent = channels.join(' · ');

  const mode = getSelectedTopicMode();
  const scope = getSelectedCustomScope();
  const prods = Array.isArray(b.products) ? b.products : [];
  let topicLabel = 'Rotación diaria automática';

  if (mode === 'custom') {
    if (scope === 'per_day') {
      const todayDayKey = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()];
      const map = collectPerDayPlannerFromDom();
      const entry = map[todayDayKey] || b.dailyCustomTopics?.[todayDayKey];
      if (entry?.productId) {
        const found = prods.find((p) => p.id === entry.productId);
        topicLabel = found ? `Hoy: ${formatProductWithPrice(found)}` : 'Personalizado por día';
      } else if (entry?.text) {
        topicLabel = `Hoy: ${entry.text}`;
      } else {
        topicLabel = 'Personalizado por día';
      }
    } else {
      const customVal = ($('customTopicInput')?.value || b.customTopic || '').trim();
      topicLabel = customVal ? `Todos los días: ${customVal}` : 'Tema personalizado (escribe arriba)';
    }
  } else {
    const focusVal = $('productFocusSelect')?.value || 'auto';
    if (focusVal !== 'auto' && prods[Number(focusVal)]) {
      topicLabel = formatProductWithPrice(prods[Number(focusVal)]);
    } else {
      const todayP = getTodayProductFromBrand(b);
      if (todayP?.name) topicLabel = `Auto · Hoy: ${formatProductWithPrice(todayP)}`;
    }
  }
  if ($('sumTopicName')) $('sumTopicName').textContent = topicLabel;
}

async function loadMyTemplatesAndAngles(force = false, brandId = null) {
  if (!force && contentAngleOptions.length && myTemplates) return;
  try {
    const qs = brandId ? `?brandId=${encodeURIComponent(brandId)}` : '';
    const [res, angRes, reelRes] = await Promise.all([
      api(`/api/templates${qs}`),
      contentAngleOptions.length ? Promise.resolve({ options: contentAngleOptions }) : api('/api/content-angles').catch(() => ({ options: [] })),
      api('/api/reel-styles').catch(() => ({ styles: [] }))
    ]);
    myTemplates = Array.isArray(res.templates) ? res.templates : [];
    templateCategories = Array.isArray(res.categories) ? res.categories : [];
    if (res.aiEngine) aiEngineStatus = res.aiEngine;
    if (Array.isArray(angRes?.options) && angRes.options.length) {
      contentAngleOptions = angRes.options;
    }
    if (Array.isArray(reelRes?.styles) && reelRes.styles.length) {
      reelStyleOptions = reelRes.styles;
    }
  } catch {}
}

function sourceLabelSpanish(src) {
  const s = String(src || '').toLowerCase();
  if (s.includes('pdf')) return 'PDF';
  if (s.includes('playwright') || s.includes('web')) return 'Web';
  if (s.includes('manual')) return 'Manual';
  if (s.includes('facebook') || s.includes('instagram') || s.includes('meta')) return 'FB/IG';
  if (s.includes('ai')) return 'IA';
  return 'Auto';
}

function resolvePortfolioGroupName(rawName) {
  const clean = String(rawName || '').trim();
  return clean || 'Páginas independientes';
}

function groupByBusinessPortfolio(items = [], getPortfolio) {
  const map = new Map();
  for (const item of items) {
    const raw = String(getPortfolio(item) || '').trim();
    const isStandalone = !raw;
    const key = isStandalone ? '__standalone__' : raw.toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        name: resolvePortfolioGroupName(raw),
        isStandalone,
        items: []
      });
    }
    map.get(key).items.push(item);
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.isStandalone !== b.isStandalone) return a.isStandalone ? 1 : -1;
    return a.name.localeCompare(b.name, 'es');
  });
}

const PORTFOLIO_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/></svg>';
const STANDALONE_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>';

let celebrationTimerId = null;
let lastCelebrationKey = '';
let lastCelebrationAt = 0;

function hidePageConnectedCelebration() {
  const overlay = $('connectCelebrationOverlay');
  if (!overlay) return;
  overlay.classList.remove('show');
  overlay.setAttribute('aria-hidden', 'true');
  if (celebrationTimerId) {
    clearTimeout(celebrationTimerId);
    celebrationTimerId = null;
  }
}

function showPageConnectedCelebration({ pageName = '', portfolioName = '', igUsername = '' } = {}) {
  const overlay = $('connectCelebrationOverlay');
  if (!overlay) return;
  const dedupeKey = `${String(pageName || '').trim().toLowerCase()}|${String(portfolioName || '').trim().toLowerCase()}`;
  const now = Date.now();
  if (dedupeKey && dedupeKey === lastCelebrationKey && now - lastCelebrationAt < 1800) {
    return;
  }
  lastCelebrationKey = dedupeKey;
  lastCelebrationAt = now;

  if ($('tcTitle')) {
    $('tcTitle').textContent = '¡Página conectada exitosamente!';
  }
  if ($('tcSubtitle')) {
    $('tcSubtitle').textContent = pageName
      ? `"${pageName}" quedó vinculada oficialmente en Trimix y lista para operar.`
      : 'Tu página quedó vinculada oficialmente en Trimix y lista para operar.';
  }
  if ($('tcMetaPills')) {
    const pills = [];
    if (pageName) pills.push(`<span class="tc-meta-pill">Página: ${escHtml(pageName)}</span>`);
    if (portfolioName) pills.push(`<span class="tc-meta-pill">Portafolio: ${escHtml(portfolioName)}</span>`);
    if (igUsername) pills.push(`<span class="tc-meta-pill">Instagram: ${escHtml(igUsername.startsWith('@') ? igUsername : `@${igUsername}`)}</span>`);
    $('tcMetaPills').innerHTML = pills.join('');
  }

  const stage = $('tcConfettiStage');
  if (stage) {
    const colors = ['#ec4899', '#8b5cf6', '#06b6d4', '#f59e0b', '#10b981', '#f43f5e', '#38bdf8'];
    const particles = [];
    for (let i = 0; i < 24; i++) {
      const angle = (Math.PI * 2 * i) / 24 + (i % 3) * 0.14;
      const dist = 135 + (i % 4) * 58;
      const tx = Math.round(Math.cos(angle) * dist);
      const ty = Math.round(Math.sin(angle) * dist * 0.85 - 24);
      const tz = Math.round((i % 2 === 0 ? 1 : -1) * (60 + (i % 3) * 45));
      const sz = 7 + (i % 4) * 3;
      const sh = i % 3 === 0 ? sz * 1.9 : sz;
      const rad = i % 2 === 0 ? '999px' : '3px';
      const col = colors[i % colors.length];
      const del = `${((i % 6) * 0.055).toFixed(3)}s`;
      const dur = `${(1.75 + (i % 4) * 0.32).toFixed(2)}s`;
      particles.push(
        `<span class="tc-particle" style="--tx:${tx}px;--ty:${ty}px;--tz:${tz}px;--sz:${sz}px;--sh:${sh}px;--rad:${rad};--col:${col};--del:${del};--dur:${dur};--rx:${240 + i * 25}deg;--ry:${300 + i * 22}deg;--rz:${120 + i * 18}deg;"></span>`
      );
    }
    stage.innerHTML = particles.join('');
  }

  // Reiniciar animaciones si ya estaba visible
  overlay.classList.remove('show');
  void overlay.offsetWidth;
  overlay.classList.add('show');
  overlay.setAttribute('aria-hidden', 'false');

  if (celebrationTimerId) clearTimeout(celebrationTimerId);
  celebrationTimerId = setTimeout(hidePageConnectedCelebration, 3900);
}

$('btnCloseCelebration')?.addEventListener('click', hidePageConnectedCelebration);
$('connectCelebrationOverlay')?.addEventListener('click', (evt) => {
  if (evt.target === $('connectCelebrationOverlay')) hidePageConnectedCelebration();
});

// Persistir preferencia colapsado/expandido del panel "Tus páginas conectadas"
(function initConnectedPagesAccordion() {
  const acc = $('accConnectedPages');
  if (!acc) return;
  try {
    const saved = localStorage.getItem('trimix_acc_connected_pages');
    if (saved === 'closed') acc.open = false;
    else if (saved === 'open') acc.open = true;
  } catch {}
  acc.addEventListener('toggle', () => {
    try {
      localStorage.setItem('trimix_acc_connected_pages', acc.open ? 'open' : 'closed');
    } catch {}
  });
})();

function normalizeUiPageKey(val) {
  return String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// =========================================================================
// RENDERERS POR PASO
// =========================================================================
function renderMultiPagesPanel() {
  const list = $('multiPagesGrid');
  if (!list) return;
  const active = getActiveBrandObj();

  // Defensa extra contra duplicados por oauthPageId, metaPageId o mismo nombre visible sin IG distinto
  const seenKeys = new Set();
  const seenByNameIg = new Map();
  const uniqueBrands = [];
  for (const b of brands) {
    const pid = String(b.credentials?.facebook?.oauthPageId || b.metaPageId || '').trim();
    const k = pid ? `meta:${pid}` : `id:${b.id}`;
    if (seenKeys.has(k)) continue;
    const dispKey = normalizeUiPageKey(b.credentials?.facebook?.oauthPageName || b.name);
    const igKey = normalizeUiPageKey(b.credentials?.instagram?.oauthUsername);
    if (dispKey && seenByNameIg.has(dispKey)) {
      const prevIgs = seenByNameIg.get(dispKey);
      if (!igKey || prevIgs.has(igKey) || prevIgs.has('')) continue;
      prevIgs.add(igKey);
    } else if (dispKey) {
      seenByNameIg.set(dispKey, new Set([igKey]));
    }
    seenKeys.add(k);
    uniqueBrands.push(b);
  }

  if ($('connectedPagesCountBadge')) {
    const n = uniqueBrands.length;
    $('connectedPagesCountBadge').textContent = n === 1 ? '1 página' : `${n} páginas`;
  }
  if ($('connectedPagesActiveSummary')) {
    const activeName = active?.credentials?.facebook?.oauthPageName || active?.name || '';
    $('connectedPagesActiveSummary').textContent = activeName ? `Activa: ${activeName}` : '';
  }

  const portfolioGroups = groupByBusinessPortfolio(
    uniqueBrands,
    (b) => b.metaPortfolioName || b.credentials?.facebook?.oauthPortfolioName || ''
  );

  list.innerHTML = `<div class="org-portfolio-stack">${portfolioGroups.map((grp) => {
    const countLabel = grp.items.length === 1 ? '1 página' : `${grp.items.length} páginas`;
    const childrenHtml = grp.items.map((b) => {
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
      const docsCount = Array.isArray(b.businessDocs) ? b.businessDocs.length : 0;
      const schedTxt = b.schedule?.enabled ? `Auto ${b.schedule.time || '11:00'}` : 'Manual';
      const logoSrc = resolveLogoSrc(b);

      return `
        <div class="org-portfolio-leaf ${isAct ? 'is-active' : ''}">
          <div class="page-row ${isAct ? 'active' : ''}">
            <div class="page-row-brand-wrap">
              <img src="${escHtml(logoSrc)}" alt="${escHtml(fbName)}" class="page-row-logo" />
              <div class="page-row-info">
                <strong>${escHtml(fbName)}</strong>
                <span>${igHandle ? `${escHtml(igHandle)} · ` : ''}${prodsCount} productos${docsCount ? ` · ${docsCount} PDF` : ''} · ${escHtml(schedTxt)}</span>
              </div>
            </div>
            <div class="inline-actions">
              ${statusBadge}
              <button type="button" class="${isAct ? 'btn-primary' : 'btn-subtle'} btn-sm" data-mp-select="${escHtml(b.id)}">
                ${isAct ? 'Trabajando aquí' : 'Abrir página'}
              </button>
              ${uniqueBrands.length > 1 ? `<button type="button" class="text-btn danger" data-mp-delete="${escHtml(b.id)}" title="Eliminar esta página">✕</button>` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <details class="org-portfolio-branch" open>
        <summary class="org-portfolio-root ${grp.isStandalone ? 'is-standalone' : ''}">
          <span class="org-portfolio-icon">${grp.isStandalone ? STANDALONE_ICON_SVG : PORTFOLIO_ICON_SVG}</span>
          <div class="org-portfolio-heading">
            <span class="org-portfolio-kicker">${grp.isStandalone ? 'Espacio independiente' : 'Portafolio comercial'}</span>
            <strong class="org-portfolio-name">${escHtml(grp.name)}</strong>
          </div>
          <span class="org-portfolio-count">${escHtml(countLabel)}</span>
          <span class="org-portfolio-chevron" aria-hidden="true">▾</span>
        </summary>
        <div class="org-portfolio-trunk">${childrenHtml}</div>
      </details>
    `;
  }).join('')}</div>`;

  list.querySelectorAll('[data-mp-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchActiveBrand(btn.dataset.mpSelect);
    });
  });
  list.querySelectorAll('[data-mp-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('¿Eliminar este espacio de página y su configuración?')) return;
      try {
        await api(`/api/brands/${encodeURIComponent(btn.dataset.mpDelete)}`, { method: 'DELETE' });
        if (activeBrandId === btn.dataset.mpDelete) {
          activeBrandId = '';
          localStorage.removeItem('trimix_active_brand_id');
        }
        await refreshSessionAndBrands();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

function renderSavedLogoPanel(b) {
  const img = $('savedLogoPreview');
  const badge = $('savedLogoBadge');
  const hint = $('savedLogoHint');
  const resetBtn = $('btnResetLogo');
  const logoSrc = resolveLogoSrc(b);

  if (img) img.src = `${logoSrc}${logoSrc.includes('?') ? '&' : '?'}v=${Date.now()}`;
  if ($('sidebarBrandLogo')) $('sidebarBrandLogo').src = logoSrc;
  if ($('savedLogoTitle')) $('savedLogoTitle').textContent = `Logo Claro · ${b.name || 'esta página'}`;
  if (badge) {
    badge.textContent = (b.logoLightCustom || b.logoCustom) ? 'Guardado en esta página' : 'Por defecto';
    badge.className = `badge ${(b.logoLightCustom || b.logoCustom) ? 'ok' : ''}`;
  }
  if (hint) {
    hint.textContent = (b.logoLightCustom || b.logoCustom)
      ? `Logo Light guardado exclusivamente para "${b.name}".`
      : 'Se usa automáticamente en flyers de fondo claro o al elegir versión Light.';
  }
  if (resetBtn) resetBtn.style.display = (b.logoLightCustom || b.logoCustom) ? 'inline-flex' : 'none';

  const darkImg = $('savedLogoDarkPreview');
  const darkBadge = $('savedLogoDarkBadge');
  const darkReset = $('btnResetLogoDark');
  const hasDark = Boolean(b.logoDarkCustom && b.logoDarkUrl);
  const darkSrc = hasDark ? resolveLogoSrc({ logoUrl: b.logoDarkUrl }) : `${API_BASE}/assets/trimix-symbol.png`;
  if (darkImg) darkImg.src = `${darkSrc}${darkSrc.includes('?') ? '&' : '?'}v=${Date.now()}`;
  if (darkBadge) {
    darkBadge.textContent = hasDark ? 'Guardado en esta página' : 'Opcional';
    darkBadge.className = `badge ${hasDark ? 'ok' : ''}`;
  }
  if (darkReset) darkReset.style.display = hasDark ? 'inline-flex' : 'none';
}

function formatAiEngineBadge(engine) {
  if (engine === 'gemini_ai' || engine === 'openai_ai') return '✨ Analizado con IA';
  if (engine === 'spatial_table_parser') return 'Catálogo estructurado';
  return 'Base de conocimiento';
}

function renderBrandPdfList(b) {
  const wrap = $('brandPdfList');
  const badge = $('brandPdfCountBadge');
  const docs = Array.isArray(b?.businessDocs) ? b.businessDocs : [];
  if (badge) {
    badge.textContent = `${docs.length} PDF${docs.length === 1 ? '' : 's'} (solo esta página)`;
    badge.className = `badge ${docs.length ? 'ok' : ''}`;
  }
  if (!wrap) return;
  if (!docs.length) {
    wrap.innerHTML = `<p class="muted-sub" style="margin-top:4px;">Aún no has cargado ningún PDF para "${escHtml(b?.name || 'esta página')}". Los PDFs que subas aquí serán base de conocimiento exclusiva de esta página.</p>`;
    return;
  }
  wrap.innerHTML = docs.map((d) => {
    const engLabel = formatAiEngineBadge(d.analysisEngine, d.aiModel);
    const isAi = d.analysisEngine === 'gemini_ai' || d.analysisEngine === 'openai_ai';
    const tokQ = authToken ? `token=${encodeURIComponent(authToken)}` : '';
    const viewUrl = `${API_BASE}/api/brands/${encodeURIComponent(activeBrandId)}/pdf/${encodeURIComponent(d.id)}/download${tokQ ? `?${tokQ}` : ''}`;
    const dlUrl = `${API_BASE}/api/brands/${encodeURIComponent(activeBrandId)}/pdf/${encodeURIComponent(d.id)}/download?download=1${tokQ ? `&${tokQ}` : ''}`;
    return `
      <div class="pdf-doc-row">
        <div style="flex:1;min-width:220px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong>📄 ${escHtml(d.fileName || 'catalogo.pdf')}</strong>
            <span class="badge ${isAi ? 'ok' : ''}">${escHtml(engLabel)}</span>
            <span class="badge">${Number(d.productsCount || 0)} productos</span>
          </div>
          <span>${Number(d.numPages || 1)} pág. · Guardado en "${escHtml(b?.name || 'esta página')}" · ${new Date(d.uploadedAt || Date.now()).toLocaleDateString('es-CL')}</span>
          ${d.businessSummary ? `<span style="margin-top:4px;color:var(--ink-soft);">${escHtml(d.businessSummary.slice(0, 220))}${d.businessSummary.length > 220 ? '…' : ''}</span>` : ''}
        </div>
        <div class="inline-actions" style="flex-shrink:0;flex-wrap:wrap;">
          <a href="${escHtml(viewUrl)}" target="_blank" rel="noopener" class="btn-subtle btn-sm">Ver PDF</a>
          <a href="${escHtml(dlUrl)}" download="${escHtml(d.fileName || 'catalogo.pdf')}" class="btn-subtle btn-sm">Descargar</a>
          <button type="button" class="btn-subtle btn-sm" data-reanalyze-pdf="${escHtml(d.id)}">Re-analizar con IA</button>
          <button type="button" class="text-btn danger" data-del-pdf="${escHtml(d.id)}">Quitar</button>
        </div>
      </div>
    `;
  }).join('');

  wrap.querySelectorAll('[data-reanalyze-pdf]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const docId = btn.dataset.reanalyzePdf;
      btn.disabled = true;
      btn.textContent = 'Analizando con IA...';
      if ($('brandPdfMsg')) $('brandPdfMsg').textContent = 'Re-analizando PDF con IA para actualizar todos los productos y precios de esta página...';
      try {
        const res = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/pdf/${encodeURIComponent(docId)}/reanalyze`, { method: 'POST' });
        const eng = formatAiEngineBadge(res.doc?.analysisEngine, res.doc?.aiModel);
        if ($('brandPdfMsg')) {
          $('brandPdfMsg').textContent = `PDF re-analizado (${eng}): ${res.doc?.productsCount || 0} productos extraídos con precisión para esta página.`;
        }
        await refreshSessionAndBrands();
      } catch (err) {
        if ($('brandPdfMsg')) $('brandPdfMsg').textContent = err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Re-analizar con IA';
      }
    });
  });

  wrap.querySelectorAll('[data-del-pdf]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('¿Quitar este PDF y sus productos exclusivos de esta página?')) return;
      try {
        await api(`/api/brands/${encodeURIComponent(activeBrandId)}/pdf/${encodeURIComponent(btn.dataset.delPdf)}`, { method: 'DELETE' });
        if ($('brandPdfMsg')) $('brandPdfMsg').textContent = 'PDF eliminado de esta página.';
        await refreshSessionAndBrands();
      } catch (err) {
        if ($('brandPdfMsg')) $('brandPdfMsg').textContent = err.message;
      }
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
    const aiTag = dp.aiEngine === 'gemini_ai' || dp.aiEngine === 'openai_ai'
      ? '✨ Analizado con IA'
      : '';
    const engineLabel = dp.crawledPagesCount > 0
      ? `Página analizada (${Number(dp.crawledPagesCount || 1)} pág.)`
      : dp.sources?.includes('facebook_oauth') || dp.sources?.includes('instagram_oauth')
        ? 'Redes conectadas'
        : 'Perfil analizado';
    const crawledUrls = Array.isArray(dp.crawledUrls) ? dp.crawledUrls : [];
    const postsTxt = dp.postsAnalyzed ? ` · ${dp.postsAnalyzed} posts` : '';
    const pdfTxt = dp.pdfDocsCount ? ` · ${dp.pdfDocsCount} PDF` : '';

    box.style.display = 'block';
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <strong>Resumen de ${escHtml(b.name || 'tu negocio')}</strong>
        <span class="badge ok">${aiTag ? `${escHtml(aiTag)} · ` : ''}${escHtml(engineLabel)}${escHtml(postsTxt)}${escHtml(pdfTxt)} · ${prods.length} productos</span>
      </div>
      <p class="muted-sub" style="margin-top:6px;">${escHtml(dp.summary || '')}</p>
      ${dp.tone ? `<div style="margin-top:6px;font-size:12px;color:var(--ink-soft);"><strong>Tono detectado:</strong> ${escHtml(dp.tone)}${dp.offers?.length ? ` · <strong>Valores / Ofertas:</strong> ${escHtml(dp.offers.slice(0, 4).join(', '))}` : ''}</div>` : ''}
      ${crawledUrls.length ? `
        <details class="minimal-details" style="margin-top:8px;">
          <summary>Ver ${crawledUrls.length} enlace(s) analizados</summary>
          <ul>${crawledUrls.map((u) => `<li>${escHtml(u)}</li>`).join('')}</ul>
        </details>
      ` : ''}
    `;
  } else {
    box.style.display = 'none';
  }

  if (prodBox) {
    if (prods.length) {
      const todayProd = getTodayProductFromBrand(b);
      prodBox.style.display = 'block';
      prodBox.innerHTML = `
        <strong style="font-size:13px;display:block;">Productos detectados en esta página (${prods.length}) — organízalos en el Paso 3</strong>
        <div class="chips-flow">
          ${prods.slice(0, 14).map((p) => {
            const isToday = todayProd && todayProd.id === p.id;
            return `
              <span class="soft-chip ${isToday ? 'highlight' : ''}">
                ${isToday ? 'Hoy · ' : ''}${escHtml(p.name)}${p.price ? ` (${escHtml(p.price)})` : ''}
              </span>
            `;
          }).join('')}
          ${prods.length > 14 ? `<span class="soft-chip">+${prods.length - 14} más</span>` : ''}
        </div>
      `;
    } else {
      prodBox.style.display = 'none';
    }
  }
}

async function saveBrandProductOrder(nextProducts, extra = {}) {
  if (!activeBrandId) return;
  if ($('orderSaveMsg')) $('orderSaveMsg').textContent = 'Guardando orden del calendario...';
  try {
    const res = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/products/order`, {
      method: 'PUT',
      body: JSON.stringify({
        products: nextProducts,
        ...extra
      })
    });
    const idx = brands.findIndex((x) => x.id === activeBrandId);
    if (idx >= 0 && res.brand) {
      brands[idx] = { ...res.brand, calendar: res.calendar || [] };
    }
    const fresh = getActiveBrandObj();
    renderContentAndTopicTab(fresh);
    renderDeepProfileBox(fresh);
    updateLaunchSummary();
    if ($('orderSaveMsg')) $('orderSaveMsg').textContent = 'Orden y calendario guardados para esta página.';
  } catch (err) {
    if ($('orderSaveMsg')) $('orderSaveMsg').textContent = err.message;
  }
}

let activeCalendarViewMode = 'two_weeks'; // 'week' (7) | 'two_weeks' (14) | 'month' (30)
let expandedCalendarDayOffset = null;
let expandedCalendarDayData = null;
let expandedCalendarDayTab = 'stories';
let workingDayPreSnapshot = null;

function renderStudioWorkingScopeBanner() {
  const bar = $('studioWorkingScopeBanner');
  if (!bar) return;
  const inContentSteps = ['paso-tema', 'paso-estilo', 'paso-publicar'].includes(activeView);
  const isDay = Boolean(workingCalendarDay && workingCalendarDay.dateKey);
  // NUNCA mostrar barra ni mensaje "Modo general" cuando se trabaja en general: SOLO cuando se edita un día específico
  if (!inContentSteps || !isDay) {
    bar.style.display = 'none';
    if ($('reelSectionTitle')) $('reelSectionTitle').textContent = 'Estilo del Video Reel';
    if ($('reelCustomVideoTitle')) $('reelCustomVideoTitle').textContent = 'Reemplazar Reel con tu propio video (máx. 10 segundos)';
    if ($('publishMatrixTitle')) $('publishMatrixTitle').textContent = 'Qué contenido publicar en cada red';
    syncCustomReelVideoUi();
    return;
  }
  bar.style.display = 'flex';
  bar.classList.add('is-specific-day');
  const dayLbl = workingCalendarDay.label || workingCalendarDay.dateKey;
  if ($('studioScopeTitle')) {
    $('studioScopeTitle').textContent = `📅 Editando: ${dayLbl} (${workingCalendarDay.dateKey})`;
  }
  if ($('studioScopeSub')) {
    $('studioScopeSub').textContent = `Todos tus cambios en Tema, Plantilla, Reel y Publicación se aplicarán solo a ${dayLbl}.`;
  }
  if ($('reelSectionTitle')) $('reelSectionTitle').textContent = `Customizar Reel de ${dayLbl}`;
  if ($('reelCustomVideoTitle')) $('reelCustomVideoTitle').textContent = `Subir tu propio video Reel para ${dayLbl} (máx. 10s)`;
  if ($('publishMatrixTitle')) $('publishMatrixTitle').textContent = `Qué contenido publicar en cada red para ${dayLbl}`;
  syncCustomReelVideoUi();
  syncPublishMatrixUi();
}

function enterWorkingCalendarDay({ dayOffset, dateKey, label, isToday = false, productName = '' }) {
  const b = getActiveBrandObj();
  const prevDayPlan = (b?.calendarConfig?.dayPlans && b.calendarConfig.dayPlans[dateKey])
    ? JSON.parse(JSON.stringify(b.calendarConfig.dayPlans[dateKey]))
    : null;
  workingDayPreSnapshot = {
    brandId: activeBrandId,
    dateKey: String(dateKey || ''),
    dayOffset: Number(dayOffset || 0),
    hadPrevPlan: Boolean(prevDayPlan),
    prevDayPlan,
    prevCopyDraft: copyDraftState ? JSON.parse(JSON.stringify(copyDraftState)) : null,
    prevCopyDirty: copyDraftDirty
  };
  workingCalendarDay = {
    dayOffset: Number(dayOffset || 0),
    dateKey: String(dateKey || ''),
    label: String(label || dateKey || ''),
    isToday: Boolean(isToday),
    productName: String(productName || '')
  };
  renderStudioWorkingScopeBanner();
  if (typeof scheduleLiveDesignPreviewReload === 'function') scheduleLiveDesignPreviewReload(true);
}

function exitWorkingCalendarDay() {
  workingCalendarDay = null;
  workingDayPreSnapshot = null;
  renderStudioWorkingScopeBanner();
  syncPublishMatrixUi();
  if (typeof scheduleLiveDesignPreviewReload === 'function') scheduleLiveDesignPreviewReload(true);
}

async function discardWorkingCalendarDay() {
  const snap = workingDayPreSnapshot;
  const dk = workingCalendarDay?.dateKey;
  if (snap && dk && activeBrandId === snap.brandId) {
    try {
      if (snap.hadPrevPlan && snap.prevDayPlan) {
        await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-plan`, {
          method: 'PUT',
          body: JSON.stringify({ dateKey: dk, dayOffset: snap.dayOffset, dayPlan: snap.prevDayPlan })
        });
      } else {
        await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-plan/${encodeURIComponent(dk)}`, {
          method: 'DELETE'
        });
      }
      copyDraftState = snap.prevCopyDraft;
      copyDraftDirty = Boolean(snap.prevCopyDirty);
      await refreshSessionAndBrands();
    } catch {}
  }
  exitWorkingCalendarDay();
  if ($('contentStrategyMsg')) $('contentStrategyMsg').textContent = 'Cambios del día descartados.';
}

async function saveFinalConfigForWorkingDay() {
  if (!workingCalendarDay || !workingCalendarDay.dateKey || !activeBrandId) return;
  const b = getActiveBrandObj();
  const existing = (b?.calendarConfig?.dayPlans && b.calendarConfig.dayPlans[workingCalendarDay.dateKey]) || {};
  const styleCfg = typeof collectFlyerStyleConfigFromDom === 'function' ? collectFlyerStyleConfigFromDom() : {};
  const reelCfg = typeof collectReelConfigFromDom === 'function' ? collectReelConfigFromDom() : {};
  const pmCfg = collectPublishMatrixFromDom();
  const nextPlan = {
    ...existing,
    storyTemplateId: b?.storyTemplateId && b.storyTemplateId !== 'ai-auto' ? b.storyTemplateId : (existing.storyTemplateId || ''),
    feedTemplateId: b?.feedTemplateId && b.feedTemplateId !== 'ai-auto' ? b.feedTemplateId : (existing.feedTemplateId || ''),
    reelStyle: reelCfg?.style || existing.reelStyle || '',
    reelConfigOverrides: {
      ...(existing.reelConfigOverrides || {}),
      ...(reelCfg?.prompt !== undefined ? { prompt: reelCfg.prompt } : {}),
      ...(reelCfg?.durationSec ? { durationSec: reelCfg.durationSec } : {}),
      ...(reelCfg?.audioMode ? { audioMode: reelCfg.audioMode } : {}),
      ...(reelCfg?.pace ? { pace: reelCfg.pace } : {})
    },
    publishMatrix: pmCfg,
    flyerStyleOverrides: {
      ...(existing.flyerStyleOverrides || {}),
      logoVariant: styleCfg?.logoVariant || existing.flyerStyleOverrides?.logoVariant || 'auto',
      logoScale: styleCfg?.logoScale || existing.flyerStyleOverrides?.logoScale || 1,
      fontScale: styleCfg?.fontScale || existing.flyerStyleOverrides?.fontScale || 1,
      colorMode: styleCfg?.colorVariation?.mode || existing.flyerStyleOverrides?.colorMode || 'original'
    },
    ...(copyDraftDirty && copyDraftState ? {
      copyDraft: {
        ...(existing.copyDraft || {}),
        ...(copyDraftState.stories ? { stories: copyDraftState.stories } : {}),
        ...(copyDraftState.feed ? { feed: copyDraftState.feed } : {}),
        ...(copyDraftState.reel ? { reel: copyDraftState.reel } : {})
      },
      ...(copyDraftState.caption ? { postDescription: copyDraftState.caption } : {})
    } : {})
  };
  try {
    await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-plan`, {
      method: 'PUT',
      body: JSON.stringify({
        dateKey: workingCalendarDay.dateKey,
        dayOffset: workingCalendarDay.dayOffset,
        dayPlan: nextPlan
      })
    });
    const savedLabel = workingCalendarDay.label;
    await refreshSessionAndBrands();
    exitWorkingCalendarDay();
    if ($('schedMsg')) $('schedMsg').textContent = `✓ Configuración guardada exclusivamente para ${savedLabel}.`;
    if ($('contentStrategyMsg')) $('contentStrategyMsg').textContent = `✓ Configuración guardada exclusivamente para ${savedLabel}.`;
  } catch (err) {
    alert(err.message || 'No se pudo guardar la configuración del día.');
  }
}

$('btnScopeSaveFinalDay')?.addEventListener('click', saveFinalConfigForWorkingDay);
$('btnScopeDiscardDay')?.addEventListener('click', discardWorkingCalendarDay);

// ---- Video Reel propio (máx. 10s) con auto-limpieza tras publicar ----
function syncCustomReelVideoUi() {
  const b = getActiveBrandObj();
  const dk = workingCalendarDay?.dateKey || '';
  const vid = dk
    ? b?.calendarConfig?.dayPlans?.[dk]?.customReelVideo
    : b?.reelConfig?.customVideo;
  const badge = $('reelCustomVideoBadge');
  const status = $('reelCustomVideoStatus');
  const rmBtn = $('btnRemoveCustomReelVideo');
  if (vid && vid.fileName) {
    if (badge) { badge.textContent = `Video activo · ${Number(vid.durationSec || 10).toFixed(1)}s`; badge.className = 'badge ok'; }
    if (status) status.textContent = `Archivo listo: "${vid.originalName || vid.fileName}" (${Number(vid.durationSec || 10).toFixed(1)}s). Reemplazará al Reel generado y se borrará del servidor al publicarse.`;
    if (rmBtn) rmBtn.style.display = 'inline-flex';
  } else {
    if (badge) { badge.textContent = 'Opcional'; badge.className = 'badge'; }
    if (status) status.textContent = 'Sube un MP4/MOV/WebM de hasta 10s. Al publicarse se borra automáticamente de nuestros servidores para ahorrar espacio.';
    if (rmBtn) rmBtn.style.display = 'none';
  }
}

function measureLocalVideoDurationSec(file) {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => {
        const dur = Number.isFinite(v.duration) ? v.duration : 0;
        URL.revokeObjectURL(url);
        resolve(dur);
      };
      v.onerror = () => { URL.revokeObjectURL(url); resolve(0); };
      v.src = url;
    } catch { resolve(0); }
  });
}

async function uploadCustomReelVideoFile(file, overrideDateKey = null) {
  if (!file || !activeBrandId) return;
  const status = $('reelCustomVideoStatus');
  const dur = await measureLocalVideoDurationSec(file);
  if (dur > 10.5) {
    const msg = `Tu video dura ${dur.toFixed(1)} segundos. El límite máximo es de 10 segundos.`;
    if (status) status.textContent = msg;
    alert(msg);
    return;
  }
  const dk = overrideDateKey !== null ? overrideDateKey : (workingCalendarDay?.dateKey || '');
  if (status) status.textContent = 'Subiendo video personalizado (máx. 10s)...';
  const fd = new FormData();
  fd.append('video', file);
  if (dk) fd.append('dateKey', dk);
  if (dur > 0) fd.append('durationSec', String(Math.round(dur * 10) / 10));
  const r = await fetch(`${API_BASE}/api/brands/${encodeURIComponent(activeBrandId)}/reel-video`, {
    method: 'POST',
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    body: fd
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.ok) throw new Error(data.error || 'No se pudo subir el video.');
  await refreshSessionAndBrands();
  syncCustomReelVideoUi();
  return data;
}

$('reelCustomVideoInput')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    await uploadCustomReelVideoFile(file);
  } catch (err) {
    if ($('reelCustomVideoStatus')) $('reelCustomVideoStatus').textContent = err.message;
    alert(err.message);
  }
});

$('btnRemoveCustomReelVideo')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  const dk = workingCalendarDay?.dateKey || '';
  try {
    await api(`/api/brands/${encodeURIComponent(activeBrandId)}/reel-video${dk ? `?dateKey=${encodeURIComponent(dk)}` : ''}`, { method: 'DELETE' });
    await refreshSessionAndBrands();
    syncCustomReelVideoUi();
  } catch (err) {
    if ($('reelCustomVideoStatus')) $('reelCustomVideoStatus').textContent = err.message;
  }
});

// ---- Distribución granular de formatos por red (Uniforme vs Personalizado por red) ----
let publishMatrixMode = 'uniform';

function collectPublishMatrixFromDom() {
  if (publishMatrixMode === 'per_network') {
    const ig = {
      enabled: Boolean($('chkPmIgEnabled')?.checked),
      stories: Boolean($('chkPmIgStories')?.checked),
      feedPost: Boolean($('chkPmIgFeed')?.checked),
      reel: Boolean($('chkPmIgReel')?.checked)
    };
    const fb = {
      enabled: Boolean($('chkPmFbEnabled')?.checked),
      stories: Boolean($('chkPmFbStories')?.checked),
      feedPost: Boolean($('chkPmFbFeed')?.checked),
      reel: Boolean($('chkPmFbReel')?.checked)
    };
    return { mode: 'per_network', instagram: ig, facebook: fb };
  }
  const u = {
    stories: Boolean($('chkPmUniformStories')?.checked),
    feedPost: Boolean($('chkPmUniformFeed')?.checked),
    reel: Boolean($('chkPmUniformReel')?.checked)
  };
  return {
    mode: 'uniform',
    uniform: u,
    instagram: { enabled: Boolean($('chkPmUniformIg')?.checked), ...u },
    facebook: { enabled: Boolean($('chkPmUniformFb')?.checked), ...u }
  };
}

function setPublishMatrixModeUi(mode) {
  publishMatrixMode = mode === 'per_network' ? 'per_network' : 'uniform';
  $('btnPmModeUniform')?.classList.toggle('active', publishMatrixMode === 'uniform');
  $('btnPmModePerNet')?.classList.toggle('active', publishMatrixMode === 'per_network');
  if ($('pmUniformWrap')) $('pmUniformWrap').style.display = publishMatrixMode === 'uniform' ? 'flex' : 'none';
  if ($('pmPerNetWrap')) $('pmPerNetWrap').style.display = publishMatrixMode === 'per_network' ? 'grid' : 'none';
}

function syncPublishMatrixUi() {
  const b = getActiveBrandObj();
  if (!b) return;
  const dk = workingCalendarDay?.dateKey || '';
  const pm = (dk ? b?.calendarConfig?.dayPlans?.[dk]?.publishMatrix : null) || b?.publishMatrix || {
    mode: 'uniform',
    uniform: { stories: true, feedPost: true, reel: true },
    instagram: { enabled: true, stories: true, feedPost: true, reel: true },
    facebook: { enabled: true, stories: true, feedPost: true, reel: true }
  };
  const stCount = (b.topicMode !== 'custom' && Number(b.dailyStoriesProductCount || 1) > 1) ? Number(b.dailyStoriesProductCount) : 3;
  if ($('lblPmStoriesCount')) $('lblPmStoriesCount').textContent = `Historias (${stCount})`;
  setPublishMatrixModeUi(pm.mode || 'uniform');
  if ($('chkPmUniformIg')) $('chkPmUniformIg').checked = pm.instagram?.enabled !== false;
  if ($('chkPmUniformFb')) $('chkPmUniformFb').checked = pm.facebook?.enabled !== false;
  if ($('chkPmUniformStories')) $('chkPmUniformStories').checked = (pm.uniform?.stories ?? pm.instagram?.stories) !== false;
  if ($('chkPmUniformFeed')) $('chkPmUniformFeed').checked = (pm.uniform?.feedPost ?? pm.instagram?.feedPost) !== false;
  if ($('chkPmUniformReel')) $('chkPmUniformReel').checked = (pm.uniform?.reel ?? pm.instagram?.reel) !== false;
  if ($('chkPmIgEnabled')) $('chkPmIgEnabled').checked = pm.instagram?.enabled !== false;
  if ($('chkPmIgStories')) $('chkPmIgStories').checked = pm.instagram?.stories !== false;
  if ($('chkPmIgFeed')) $('chkPmIgFeed').checked = pm.instagram?.feedPost !== false;
  if ($('chkPmIgReel')) $('chkPmIgReel').checked = pm.instagram?.reel !== false;
  if ($('chkPmFbEnabled')) $('chkPmFbEnabled').checked = pm.facebook?.enabled !== false;
  if ($('chkPmFbStories')) $('chkPmFbStories').checked = pm.facebook?.stories !== false;
  if ($('chkPmFbFeed')) $('chkPmFbFeed').checked = pm.facebook?.feedPost !== false;
  if ($('chkPmFbReel')) $('chkPmFbReel').checked = pm.facebook?.reel !== false;
}

async function persistPublishMatrixNow() {
  if (!activeBrandId) return;
  const pm = collectPublishMatrixFromDom();
  const dk = workingCalendarDay?.dateKey || '';
  try {
    if (dk) {
      const b = getActiveBrandObj();
      const prev = b?.calendarConfig?.dayPlans?.[dk] || {};
      await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-plan`, {
        method: 'PUT',
        body: JSON.stringify({ dateKey: dk, dayOffset: workingCalendarDay.dayOffset, dayPlan: { ...prev, publishMatrix: pm } })
      });
    } else {
      await api('/api/brands', { method: 'POST', body: JSON.stringify({ id: activeBrandId, publishMatrix: pm }) });
    }
    if ($('pmSaveMsg')) $('pmSaveMsg').textContent = dk ? `✓ Selección guardada para ${workingCalendarDay.label}.` : '✓ Selección de publicación guardada.';
  } catch (err) {
    if ($('pmSaveMsg')) $('pmSaveMsg').textContent = err.message;
  }
}

document.querySelectorAll('[data-pm-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setPublishMatrixModeUi(btn.dataset.pmMode);
    persistPublishMatrixNow();
  });
});
['chkPmUniformIg', 'chkPmUniformFb', 'chkPmUniformStories', 'chkPmUniformFeed', 'chkPmUniformReel',
  'chkPmIgEnabled', 'chkPmIgStories', 'chkPmIgFeed', 'chkPmIgReel',
  'chkPmFbEnabled', 'chkPmFbStories', 'chkPmFbFeed', 'chkPmFbReel'].forEach((id) => {
  $(id)?.addEventListener('change', persistPublishMatrixNow);
});

function getCalendarDaysCountForView(viewMode) {
  if (viewMode === 'week') return 7;
  if (viewMode === 'month') return 30;
  return 14;
}

function renderExpandedCalendarDayPanel() {
  const panel = $('calDayExpandedPanel');
  if (!panel) return;
  if (expandedCalendarDayOffset === null || !expandedCalendarDayData) {
    panel.style.display = 'none';
    panel.innerHTML = '';
    return;
  }
  const b = getActiveBrandObj();
  const d = expandedCalendarDayData;
  const day = d.day || {};
  const dateKey = String(d.dateKey || day.date || '').trim();
  const draft = d.draft || {};
  const savedPlan = d.dayPlan || {};
  const savedCopy = savedPlan.copyDraft || {};
  const rawStories = Array.isArray(draft.stories) ? draft.stories : [];
  const stories = [0, 1, 2].map((idx) => ({
    ...(rawStories[idx] || {}),
    ...(Array.isArray(savedCopy.stories) && savedCopy.stories[idx] ? savedCopy.stories[idx] : {})
  }));
  const feed = { ...(draft.feed || {}), ...(savedCopy.feed || {}) };
  const reel = draft.reel || {};
  const scenes = Array.isArray(reel.scenes) ? reel.scenes : [];
  const caption = savedPlan.postDescription !== undefined && savedPlan.postDescription !== ''
    ? String(savedPlan.postDescription)
    : String(draft.caption || '');
  const styleOv = savedPlan.flyerStyleOverrides || {};
  const prods = Array.isArray(b?.products) ? b.products : [];
  const selectedProdId = savedPlan.productId || day.product?.id || '';
  const dayTitle = `${day.isToday ? 'HOY' : (day.isTomorrow ? 'MAÑANA' : (day.weekday || 'Día'))} · ${day.dayLabel || day.date || ''}`;
  const tokQs = authToken ? `&token=${encodeURIComponent(authToken)}` : '';
  const storyPrevUrl = d.previewUrls?.story1 ? `${API_BASE}${d.previewUrls.story1}${tokQs}` : '';
  const feedPrevUrl = d.previewUrls?.feed ? `${API_BASE}${d.previewUrls.feed}${tokQs}` : '';

  const allTpls = Array.isArray(myTemplates) ? myTemplates : [];
  const textPresets = [
    ...(Array.isArray(accountCopyTemplates) ? accountCopyTemplates.map((t) => ({ id: `copy:${t.id}`, name: t.name, copy: t.copy })) : []),
    ...(Array.isArray(accountPresetTemplates) ? accountPresetTemplates.filter((p) => p.section === 'full_page' && p.config?.copy).map((p) => ({ id: `preset:${p.id}`, name: p.name, copy: p.config.copy })) : [])
  ];
  const curStoryTplId = savedPlan.storyTemplateId || d.template?.storyId || '';
  const curFeedTplId = savedPlan.feedTemplateId || d.template?.feedId || curStoryTplId;
  const curReelStyleId = savedPlan.reelStyle || d.reel?.styleId || 'flyer_sync';

  const s0 = stories[0] || {};
  const s1 = stories[1] || {};
  const s2 = stories[2] || {};
  const r0 = {
    ...(scenes[0] || {}),
    ...(savedCopy.reel?.title ? { headline: savedCopy.reel.title } : {}),
    ...(savedCopy.reel?.hook ? { body: savedCopy.reel.hook } : {})
  };

  let tabContentHtml = '';
  if (expandedCalendarDayTab === 'stories') {
    tabContentHtml = `
      <div class="cal-day-editor-grid">
        ${[s0, s1, s2].map((st, idx) => `
          <div class="cal-day-editor-card">
            <h5 style="font-size:12px;color:var(--pink-deep);text-transform:uppercase;">Historia ${idx + 1} de 3</h5>
            <div><label>Etiqueta / Kicker</label><input type="text" data-cal-st-field="tag" data-cal-st-idx="${idx}" value="${escHtml(st.tag || '')}" /></div>
            <div><label>Titular principal</label><input type="text" data-cal-st-field="headline" data-cal-st-idx="${idx}" value="${escHtml(st.headline || '')}" /></div>
            <div><label>Subtítulo / Acento</label><input type="text" data-cal-st-field="accent" data-cal-st-idx="${idx}" value="${escHtml(st.accent || '')}" /></div>
            <div><label>Texto descriptivo</label><textarea rows="2" data-cal-st-field="detailDescription" data-cal-st-idx="${idx}">${escHtml(st.detailDescription || '')}</textarea></div>
            <div><label>Botón / CTA</label><input type="text" data-cal-st-field="ctaLabel" data-cal-st-idx="${idx}" value="${escHtml(st.ctaLabel || '')}" /></div>
          </div>
        `).join('')}
      </div>
    `;
  } else if (expandedCalendarDayTab === 'feed') {
    tabContentHtml = `
      <div class="cal-day-editor-card" style="margin-top:10px;">
        <h5 style="font-size:12px;color:var(--pink-deep);text-transform:uppercase;">Post Cuadrado 1:1</h5>
        <div class="cal-day-editor-grid" style="margin-top:0;">
          <div><label>Etiqueta / Kicker</label><input type="text" id="calEditFeedTag" value="${escHtml(feed.tag || '')}" /></div>
          <div><label>Botón / CTA</label><input type="text" id="calEditFeedCta" value="${escHtml(feed.ctaLabel || '')}" /></div>
          <div><label>Titular principal</label><input type="text" id="calEditFeedHeadline" value="${escHtml(feed.headline || '')}" /></div>
          <div><label>Subtítulo / Acento</label><input type="text" id="calEditFeedAccent" value="${escHtml(feed.accent || '')}" /></div>
        </div>
        <div><label>Texto descriptivo del Post</label><textarea rows="3" id="calEditFeedDetail">${escHtml(feed.detailDescription || '')}</textarea></div>
      </div>
    `;
  } else if (expandedCalendarDayTab === 'reel') {
    tabContentHtml = `
      <div class="cal-day-editor-card" style="margin-top:10px;">
        <h5 style="font-size:12px;color:var(--pink-deep);text-transform:uppercase;">Video Reel del día</h5>
        <div class="cal-day-editor-grid" style="margin-top:0;">
          <div>
            <label>Estilo visual del Reel</label>
            <select id="calEditReelStyle">
              <option value="flyer_sync" ${curReelStyleId === 'flyer_sync' ? 'selected' : ''}>Sincronizado con tus Flyers</option>
              <option value="cinema_3d" ${curReelStyleId === 'cinema_3d' ? 'selected' : ''}>Animación 3D Cinematográfica</option>
              <option value="presenter_hd" ${curReelStyleId === 'presenter_hd' ? 'selected' : ''}>Presentador explicando producto HD</option>
              <option value="animation_2d" ${curReelStyleId === 'animation_2d' ? 'selected' : ''}>Animación 2D Explicativa</option>
              <option value="energetic_sport" ${curReelStyleId === 'energetic_sport' ? 'selected' : ''}>Energético / Alto impacto</option>
              <option value="corporate_exec" ${curReelStyleId === 'corporate_exec' ? 'selected' : ''}>Corporativo elegante</option>
              <option value="luxury_editorial" ${curReelStyleId === 'luxury_editorial' ? 'selected' : ''}>Editorial de lujo</option>
            </select>
          </div>
          <div><label>CTA de cierre del Reel</label><input type="text" id="calEditReelCta" value="${escHtml(reel.ctaLabel || 'SOLICITAR AHORA')}" /></div>
          <div><label>Titular apertura (Escena 1)</label><input type="text" id="calEditReelTitle" value="${escHtml(r0.headline || '')}" /></div>
          <div><label>Hook / mensaje central</label><input type="text" id="calEditReelHook" value="${escHtml(r0.body || '')}" /></div>
        </div>
        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--hairline);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div>
            <strong style="font-size:12.5px;">Video propio para el Reel de ${escHtml(dayTitle)} (máx. 10s)</strong>
            <div class="muted-sub" style="font-size:11.5px;">${savedPlan.customReelVideo?.fileName ? `Activo: ${escHtml(savedPlan.customReelVideo.originalName || savedPlan.customReelVideo.fileName)} (${Number(savedPlan.customReelVideo.durationSec || 10).toFixed(1)}s) · Se borrará tras publicarse.` : 'Opcional: reemplaza el Reel generado con un video tuyo de hasta 10 segundos.'}</div>
          </div>
          <div class="inline-actions">
            <label class="btn-subtle btn-sm" style="cursor:pointer;">
              📹 Subir video (≤ 10s)
              <input type="file" id="calDayCustomReelInput" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" style="display:none;" />
            </label>
            ${savedPlan.customReelVideo?.fileName ? '<button type="button" id="btnCalDayRemoveReelVid" class="text-btn danger">Quitar</button>' : ''}
          </div>
        </div>
      </div>
    `;
  } else if (expandedCalendarDayTab === 'design') {
    tabContentHtml = `
      <div class="cal-day-editor-card" style="margin-top:10px;">
        <h5 style="font-size:12px;color:var(--pink-deep);text-transform:uppercase;">Plantilla y ajustes profundos exclusivos para este día</h5>
        <div class="cal-day-editor-grid" style="margin-top:0;">
          <div>
            <label>Plantilla para Historias</label>
            <select id="calEditStoryTpl">
              <option value="">Usar plantilla por defecto de la página</option>
              ${allTpls.map((t) => `<option value="${escHtml(t.id)}" ${curStoryTplId === t.id ? 'selected' : ''}>${escHtml(t.name || t.id)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>Plantilla para Post Cuadrado 1:1</label>
            <select id="calEditFeedTpl">
              <option value="">Igual a Historias / defecto</option>
              ${allTpls.map((t) => `<option value="${escHtml(t.id)}" ${curFeedTplId === t.id ? 'selected' : ''}>${escHtml(t.name || t.id)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>Versión de Logo</label>
            <select id="calEditLogoVariant">
              <option value="auto" ${(styleOv.logoVariant || 'auto') === 'auto' ? 'selected' : ''}>Automático</option>
              <option value="light" ${styleOv.logoVariant === 'light' ? 'selected' : ''}>Claro (Light)</option>
              <option value="dark" ${styleOv.logoVariant === 'dark' ? 'selected' : ''}>Oscuro (Dark)</option>
              <option value="none" ${styleOv.logoVariant === 'none' ? 'selected' : ''}>Sin logo</option>
            </select>
          </div>
          <div>
            <label>Paleta de colores del día</label>
            <select id="calEditColorMode">
              <option value="original" ${(styleOv.colorMode || 'original') === 'original' ? 'selected' : ''}>Color original de la plantilla</option>
              <option value="random" ${styleOv.colorMode === 'random' ? 'selected' : ''}>Paleta profesional aleatoria</option>
            </select>
          </div>
          <div>
            <label>Escala de Logo (${Math.round((styleOv.logoScale || 1) * 100)}%)</label>
            <input type="range" id="calEditLogoScale" min="0.6" max="1.6" step="0.05" value="${styleOv.logoScale || 1}" />
          </div>
          <div>
            <label>Escala de Textos (${Math.round((styleOv.fontScale || 1) * 100)}%)</label>
            <input type="range" id="calEditFontScale" min="0.7" max="1.5" step="0.05" value="${styleOv.fontScale || 1}" />
          </div>
        </div>
      </div>
    `;
  } else {
    tabContentHtml = `
      <div class="cal-day-editor-card" style="margin-top:10px;">
        <h5 style="font-size:12px;color:var(--pink-deep);text-transform:uppercase;">Descripción completa para Post Cuadrado y Reel de este día</h5>
        <textarea id="calEditCaption" rows="5">${escHtml(caption)}</textarea>
      </div>
    `;
  }

  panel.style.display = 'block';
  panel.innerHTML = `
    <div class="cal-exp-head">
      <div>
        <strong style="font-size:15.5px;color:var(--ink);">Editar día completo · ${escHtml(dayTitle)} ${d.hasCustomDayPlan ? '<span class="badge ok" style="margin-left:6px;">Personalizado</span>' : ''}</strong>
        <div class="cal-exp-meta-pills">
          <span class="badge">Flyer: ${escHtml(d.template?.storyName || 'Plantilla')}</span>
          <span class="badge">Reel: ${escHtml(d.reel?.styleName || 'Sincronizado')}</span>
          ${savedPlan.philosophyTag ? `<span class="badge ok">${escHtml(savedPlan.philosophyTag)}</span>` : ''}
        </div>
      </div>
      <div class="inline-actions">
        ${storyPrevUrl ? `<a href="${escHtml(storyPrevUrl)}" target="_blank" rel="noopener" class="btn-subtle btn-sm">Ver Historia ↗</a>` : ''}
        ${feedPrevUrl ? `<a href="${escHtml(feedPrevUrl)}" target="_blank" rel="noopener" class="btn-subtle btn-sm">Ver Post ↗</a>` : ''}
        <button type="button" id="btnCloseCalDayExpanded" class="btn-ghost btn-sm">Cerrar ✕</button>
      </div>
    </div>

    <div class="cal-day-editor-grid" style="margin-bottom:10px;">
      <div class="cal-day-editor-card">
        <label for="calEditDayProduct">Producto destacado para este día</label>
        <select id="calEditDayProduct">
          <option value="">Automático según rotación</option>
          ${prods.map((p) => `<option value="${escHtml(p.id)}" ${selectedProdId === p.id ? 'selected' : ''}>${escHtml(formatProductWithPrice(p))}</option>`).join('')}
        </select>
      </div>
      <div class="cal-day-editor-card">
        <label for="calEditDayTextPreset">Aplicar plantilla guardada de textos de flyers</label>
        <div style="display:flex;gap:6px;">
          <select id="calEditDayTextPreset" style="flex:1;">
            <option value="">Elegir plantilla guardada...</option>
            ${textPresets.map((p) => `<option value="${escHtml(p.id)}" ${savedPlan.appliedTextPresetId === p.id ? 'selected' : ''}>${escHtml(p.name)}</option>`).join('')}
          </select>
          <button type="button" id="btnCalApplyTextPreset" class="btn-subtle btn-sm">Cargar</button>
        </div>
      </div>
    </div>

    <div class="cal-exp-tabs">
      <button type="button" class="cal-exp-tab ${expandedCalendarDayTab === 'stories' ? 'active' : ''}" data-cal-exp-tab="stories">Historias (3)</button>
      <button type="button" class="cal-exp-tab ${expandedCalendarDayTab === 'feed' ? 'active' : ''}" data-cal-exp-tab="feed">Post 1:1</button>
      <button type="button" class="cal-exp-tab ${expandedCalendarDayTab === 'reel' ? 'active' : ''}" data-cal-exp-tab="reel">Video Reel</button>
      <button type="button" class="cal-exp-tab ${expandedCalendarDayTab === 'caption' ? 'active' : ''}" data-cal-exp-tab="caption">Descripción</button>
      <button type="button" class="cal-exp-tab ${expandedCalendarDayTab === 'design' ? 'active' : ''}" data-cal-exp-tab="design">Plantilla y diseño</button>
    </div>

    ${tabContentHtml}

    <div class="cal-day-actions-footer">
      <div class="inline-actions">
        <button type="button" id="btnCalSaveDayPlan" class="btn-primary btn-sm">Guardar este día</button>
        <button type="button" id="btnCalFocusFullStudio" class="btn-subtle btn-sm">🎯 Trabajar este día en Tema → Plantilla → Publicar</button>
        <button type="button" id="btnCalReplicateMonth" class="btn-dark btn-sm">✨ Replicar formato y filosofía al resto del mes</button>
        ${d.hasCustomDayPlan ? '<button type="button" id="btnCalResetDayPlan" class="text-btn danger">Restaurar día</button>' : ''}
      </div>
      <span id="calDayEditorMsg" class="feedback-line" style="margin:0;"></span>
    </div>
  `;

  const collectCurrentDayEdits = () => {
    const nextPlan = JSON.parse(JSON.stringify(d.dayPlan || {}));
    nextPlan.copyDraft = nextPlan.copyDraft || {};
    nextPlan.flyerStyleOverrides = nextPlan.flyerStyleOverrides || {};
    if ($('calEditDayProduct')) nextPlan.productId = $('calEditDayProduct').value || '';
    if ($('calEditDayTextPreset') && $('calEditDayTextPreset').value) {
      nextPlan.appliedTextPresetId = $('calEditDayTextPreset').value;
    }

    if (expandedCalendarDayTab === 'stories') {
      const stArr = [0, 1, 2].map((idx) => ({ ...(stories[idx] || {}), ...(nextPlan.copyDraft.stories?.[idx] || {}) }));
      panel.querySelectorAll('[data-cal-st-field]').forEach((inp) => {
        const idx = Number(inp.dataset.calStIdx);
        const f = inp.dataset.calStField;
        if (stArr[idx]) stArr[idx][f] = inp.value;
      });
      nextPlan.copyDraft.stories = stArr;
    } else if (expandedCalendarDayTab === 'feed') {
      nextPlan.copyDraft.feed = {
        ...(feed || {}),
        tag: $('calEditFeedTag')?.value || '',
        headline: $('calEditFeedHeadline')?.value || '',
        accent: $('calEditFeedAccent')?.value || '',
        detailDescription: $('calEditFeedDetail')?.value || '',
        ctaLabel: $('calEditFeedCta')?.value || ''
      };
    } else if (expandedCalendarDayTab === 'reel') {
      nextPlan.reelStyle = $('calEditReelStyle')?.value || '';
      nextPlan.copyDraft.reel = {
        title: $('calEditReelTitle')?.value || '',
        hook: $('calEditReelHook')?.value || '',
        ctaLabel: $('calEditReelCta')?.value || ''
      };
    } else if (expandedCalendarDayTab === 'caption') {
      nextPlan.postDescription = $('calEditCaption')?.value || '';
    } else if (expandedCalendarDayTab === 'design') {
      nextPlan.storyTemplateId = $('calEditStoryTpl')?.value || '';
      nextPlan.feedTemplateId = $('calEditFeedTpl')?.value || '';
      nextPlan.flyerStyleOverrides = {
        logoVariant: $('calEditLogoVariant')?.value || 'auto',
        colorMode: $('calEditColorMode')?.value || 'original',
        logoScale: Number($('calEditLogoScale')?.value || 1),
        fontScale: Number($('calEditFontScale')?.value || 1)
      };
    }
    d.dayPlan = nextPlan;
    return nextPlan;
  };

  panel.querySelectorAll('[data-cal-exp-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      collectCurrentDayEdits();
      expandedCalendarDayTab = btn.dataset.calExpTab || 'stories';
      renderExpandedCalendarDayPanel();
    });
  });

  $('btnCalApplyTextPreset')?.addEventListener('click', () => {
    const pid = $('calEditDayTextPreset')?.value || '';
    const preset = textPresets.find((p) => p.id === pid);
    if (!preset) return;
    const snap = preset.copy || {};
    const nextPlan = collectCurrentDayEdits();
    nextPlan.appliedTextPresetId = pid;
    if (snap.stories) nextPlan.copyDraft.stories = snap.stories;
    if (snap.feed) nextPlan.copyDraft.feed = snap.feed;
    if (snap.caption) nextPlan.postDescription = snap.caption;
    d.dayPlan = nextPlan;
    if (snap.stories) d.draft.stories = snap.stories;
    if (snap.feed) d.draft.feed = snap.feed;
    if (snap.caption) d.draft.caption = snap.caption;
    renderExpandedCalendarDayPanel();
    if ($('calDayEditorMsg')) $('calDayEditorMsg').textContent = `Plantilla "${preset.name}" cargada en este día. Guarda o replícala al mes.`;
  });

  $('calDayCustomReelInput')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      await uploadCustomReelVideoFile(f, dateKey);
      expandedCalendarDayData = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-preview?dayOffset=${expandedCalendarDayOffset}`);
      renderExpandedCalendarDayPanel();
    } catch (err) {
      if ($('calDayEditorMsg')) $('calDayEditorMsg').textContent = err.message;
    }
  });

  $('btnCalDayRemoveReelVid')?.addEventListener('click', async () => {
    try {
      await api(`/api/brands/${encodeURIComponent(activeBrandId)}/reel-video?dateKey=${encodeURIComponent(dateKey)}`, { method: 'DELETE' });
      await refreshSessionAndBrands();
      expandedCalendarDayData = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-preview?dayOffset=${expandedCalendarDayOffset}`);
      renderExpandedCalendarDayPanel();
    } catch (err) {
      if ($('calDayEditorMsg')) $('calDayEditorMsg').textContent = err.message;
    }
  });

  $('btnCalFocusFullStudio')?.addEventListener('click', async () => {
    const plan = collectCurrentDayEdits();
    try {
      await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-plan`, {
        method: 'PUT',
        body: JSON.stringify({ dateKey, dayOffset: expandedCalendarDayOffset, dayPlan: plan })
      });
      await refreshSessionAndBrands();
    } catch {}
    enterWorkingCalendarDay({
      dayOffset: expandedCalendarDayOffset,
      dateKey,
      label: dayTitle,
      isToday: Boolean(day.isToday),
      productName: formatProductWithPrice(day.product) || ''
    });
    navigateTo('paso-estilo');
  });

  $('btnCalSaveDayPlan')?.addEventListener('click', async () => {
    const plan = collectCurrentDayEdits();
    if ($('calDayEditorMsg')) $('calDayEditorMsg').textContent = 'Guardando día...';
    try {
      await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-plan`, {
        method: 'PUT',
        body: JSON.stringify({ dateKey, dayOffset: expandedCalendarDayOffset, dayPlan: plan })
      });
      await refreshSessionAndBrands();
      expandedCalendarDayData = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-preview?dayOffset=${expandedCalendarDayOffset}`);
      renderExpandedCalendarDayPanel();
      if ($('calDayEditorMsg')) $('calDayEditorMsg').textContent = '✓ Día guardado con todos tus textos, plantilla y ajustes.';
    } catch (err) {
      if ($('calDayEditorMsg')) $('calDayEditorMsg').textContent = err.message;
    }
  });

  $('btnCalReplicateMonth')?.addEventListener('click', async () => {
    const plan = collectCurrentDayEdits();
    if ($('calDayEditorMsg')) $('calDayEditorMsg').textContent = 'Analizando filosofía de escritura y replicando a los 30 días del mes...';
    try {
      const res = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/apply-style-to-month`, {
        method: 'POST',
        body: JSON.stringify({
          dateKey,
          dayOffset: expandedCalendarDayOffset,
          dayPlan: plan,
          useAi: true,
          includeVisualDesign: true
        })
      });
      await refreshSessionAndBrands();
      expandedCalendarDayData = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-preview?dayOffset=${expandedCalendarDayOffset}`);
      renderExpandedCalendarDayPanel();
      if ($('calDayEditorMsg')) {
        $('calDayEditorMsg').textContent = `✓ Replicado a ${res.replicatedCount || 29} días del mes (${res.philosophy?.label || 'Análisis gratuito'}).`;
      }
    } catch (err) {
      if ($('calDayEditorMsg')) $('calDayEditorMsg').textContent = err.message;
    }
  });

  $('btnCalResetDayPlan')?.addEventListener('click', async () => {
    if (!dateKey) return;
    try {
      await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-plan/${encodeURIComponent(dateKey)}`, { method: 'DELETE' });
      await refreshSessionAndBrands();
      expandedCalendarDayData = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-preview?dayOffset=${expandedCalendarDayOffset}`);
      renderExpandedCalendarDayPanel();
    } catch (err) {
      if ($('calDayEditorMsg')) $('calDayEditorMsg').textContent = err.message;
    }
  });

  $('btnCloseCalDayExpanded')?.addEventListener('click', () => {
    expandedCalendarDayOffset = null;
    expandedCalendarDayData = null;
    renderExpandedCalendarDayPanel();
    document.querySelectorAll('.cal-day-cell.expanded-selected').forEach((el) => el.classList.remove('expanded-selected'));
  });
}

async function openCalendarDayPreview(dayOffset) {
  if (!activeBrandId) return;
  const panel = $('calDayExpandedPanel');
  if (expandedCalendarDayOffset === dayOffset && expandedCalendarDayData) {
    expandedCalendarDayOffset = null;
    expandedCalendarDayData = null;
    renderExpandedCalendarDayPanel();
    document.querySelectorAll('.cal-day-cell.expanded-selected').forEach((el) => el.classList.remove('expanded-selected'));
    return;
  }
  expandedCalendarDayOffset = dayOffset;
  expandedCalendarDayTab = 'stories';
  document.querySelectorAll('.cal-day-cell').forEach((el) => {
    el.classList.toggle('expanded-selected', Number(el.dataset.calOffset) === dayOffset);
  });
  if (panel) {
    panel.style.display = 'block';
    panel.innerHTML = '<p class="muted-sub">Cargando textos, escenas y vista multimedia de este día...</p>';
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  try {
    const res = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-preview?dayOffset=${dayOffset}`);
    expandedCalendarDayData = res;
    renderExpandedCalendarDayPanel();
  } catch (err) {
    if (panel) panel.innerHTML = `<p class="feedback-line">${escHtml(err.message)}</p>`;
  }
}

function renderProductCalendarGrid(b) {
  const grid = $('productCalendarGrid');
  if (!grid) return;
  const cal = Array.isArray(b?.calendar) ? b.calendar : [];
  const prods = Array.isArray(b?.products) ? b.products : [];
  const overrides = b?.calendarConfig?.dateOverrides || {};
  const savedView = ['week', 'two_weeks', 'month'].includes(b?.calendarConfig?.viewMode) ? b.calendarConfig.viewMode : activeCalendarViewMode;
  activeCalendarViewMode = savedView;
  const daysLimit = getCalendarDaysCountForView(activeCalendarViewMode);
  const rangeName = activeCalendarViewMode === 'week' ? 'próxima semana (7 días)' : (activeCalendarViewMode === 'month' ? 'mes completo (30 días)' : 'próximas 2 semanas (14 días)');

  if ($('calendarRangeTitle')) $('calendarRangeTitle').textContent = `Calendario de lanzamientos (${rangeName})`;
  document.querySelectorAll('[data-cal-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.calView === activeCalendarViewMode);
  });
  grid.classList.toggle('view-week', activeCalendarViewMode === 'week');
  grid.classList.toggle('view-month', activeCalendarViewMode === 'month');

  if ($('calendarScheduleHint')) {
    const sc = b?.schedule || {};
    $('calendarScheduleHint').textContent = sc.enabled
      ? `Publicación automática activa a las ${sc.time || '11:00'} hrs. Toca cualquier día para expandir y ver el contenido completo de sus flyers.`
      : `Modo manual (${sc.time || '11:00'} hrs). Toca cualquier día para ver los textos, Historias, Post cuadrado, Reel y descripción de ese día.`;
  }

  if (!prods.length || !cal.length) {
    grid.innerHTML = '<div class="empty-state-clean" style="grid-column:1/-1;">Analiza tu página, sube un PDF o agrega productos para ver el calendario de lanzamientos.</div>';
    return;
  }

  grid.innerHTML = cal.slice(0, daysLimit).map((day, dayIdx) => {
    const ovProdId = overrides[day.date] || '';
    const dayTag = day.isToday ? 'HOY' : day.isTomorrow ? 'MAÑANA' : day.weekday;
    const prodLabel = day.product ? formatProductWithPrice(day.product) : 'Sin producto';
    const themeLabel = day.themeLabel || day.product?.category || '';
    const angleLabel = day.recommendedAngleLabel || '';
    const dayImgSrc = day.product?.imageUrl ? (/^https?:/i.test(day.product.imageUrl) ? day.product.imageUrl : `${API_BASE}${day.product.imageUrl}`) : '';
    const isExp = expandedCalendarDayOffset === dayIdx;
    return `
      <div class="cal-day-cell ${day.isToday ? 'today' : ''} ${day.isOverride ? 'override' : ''} ${isExp ? 'expanded-selected' : ''}" data-cal-offset="${dayIdx}">
        <div class="cal-day-head">
          <span>${escHtml(dayTag)} · ${escHtml(day.dayLabel)}</span>
          <span>${escHtml(day.scheduledTime || '11:00')}</span>
        </div>
        ${themeLabel ? `<span class="cal-day-theme" title="${escHtml(themeLabel)}">${escHtml(themeLabel)}</span>` : ''}
        <div class="cal-day-prod-row">
          ${dayImgSrc ? `<img src="${escHtml(dayImgSrc)}" alt="${escHtml(day.product?.name || 'Producto')}" class="cal-day-thumb" data-zoom-prod-img="${escHtml(dayImgSrc)}" title="Clic para ampliar" />` : ''}
          <div class="cal-day-prod" title="${escHtml(prodLabel)}">${escHtml(prodLabel)}</div>
        </div>
        ${angleLabel ? `<span class="cal-day-angle">${escHtml(angleLabel)}</span>` : ''}
        <button type="button" class="cal-day-expand-btn" data-expand-cal-day="${dayIdx}">${isExp ? 'Ocultar contenido ▲' : 'Ver contenido del día ▾'}</button>
        <select class="cal-day-select" data-cal-date="${escHtml(day.date)}" aria-label="Producto para ${escHtml(day.date)}">
          <option value="">Auto (secuencia)</option>
          ${prods.map((p, idx) => `<option value="${escHtml(p.id)}" ${ovProdId === p.id ? 'selected' : ''}>${idx + 1}. ${escHtml(formatProductWithPrice(p).slice(0, 36))}</option>`).join('')}
        </select>
        ${day.product ? `
          <div class="cal-day-actions">
            ${dayImgSrc ? `<label class="text-btn" style="font-size:11px;cursor:pointer;">Cambiar foto<input type="file" accept="image/png,image/jpeg,image/webp,image/heic,image/heif" data-cal-upload-img="${escHtml(day.product.id)}" style="display:none;" /></label>` : ''}
            <button type="button" class="text-btn" style="font-size:11px;" data-cal-edit-prod="${escHtml(day.product.id)}">Editar</button>
            <button type="button" class="text-btn danger" style="font-size:11px;" data-cal-del-prod="${escHtml(day.product.id)}">Quitar</button>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  grid.querySelectorAll('[data-expand-cal-day]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openCalendarDayPreview(Number(btn.dataset.expandCalDay || 0));
    });
  });
  grid.querySelectorAll('.cal-day-cell').forEach((cell) => {
    cell.addEventListener('click', (ev) => {
      if (ev.target.closest('select, button, label, input, img')) return;
      openCalendarDayPreview(Number(cell.dataset.calOffset || 0));
    });
  });

  grid.querySelectorAll('[data-zoom-prod-img]').forEach((imgEl) => {
    imgEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      window.open(imgEl.dataset.zoomProdImg, '_blank', 'noopener');
    });
  });
  grid.querySelectorAll('[data-cal-upload-img]').forEach((inp) => {
    inp.addEventListener('change', async () => {
      const file = inp.files?.[0];
      const pid = inp.dataset.calUploadImg;
      if (!file || !pid || !activeBrandId) return;
      try {
        const fd = new FormData();
        fd.append('image', file);
        await api(`/api/brands/${encodeURIComponent(activeBrandId)}/products/${encodeURIComponent(pid)}/image`, {
          method: 'POST',
          body: fd
        });
        await refreshSessionAndBrands();
        if (typeof loadMediaLibrary === 'function') loadMediaLibrary();
        if (typeof scheduleLiveDesignPreviewReload === 'function') scheduleLiveDesignPreviewReload(true);
      } catch (err) {
        if ($('orderSaveMsg')) $('orderSaveMsg').textContent = err.message;
      }
    });
  });

  grid.querySelectorAll('[data-cal-edit-prod]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      editProductById(btn.dataset.calEditProd);
    });
  });
  grid.querySelectorAll('[data-cal-del-prod]').forEach((btn) => {
    btn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const pid = btn.dataset.calDelProd;
      const curBrand = getActiveBrandObj();
      if (!curBrand) return;
      const nextProds = (curBrand.products || []).filter((p) => p.id !== pid);
      await saveBrandProductOrder(nextProds);
    });
  });

  grid.querySelectorAll('[data-cal-date]').forEach((selEl) => {
    selEl.addEventListener('change', async () => {
      const dateKey = selEl.dataset.calDate;
      const val = selEl.value;
      const curBrand = getActiveBrandObj();
      if (!curBrand) return;
      const nextOverrides = { ...(curBrand.calendarConfig?.dateOverrides || {}) };
      if (val) nextOverrides[dateKey] = val;
      else delete nextOverrides[dateKey];
      await saveBrandProductOrder(curBrand.products || [], {
        calendarConfig: {
          ...(curBrand.calendarConfig || {}),
          dateOverrides: nextOverrides
        }
      });
    });
  });
}

document.querySelectorAll('[data-cal-view]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const viewMode = btn.dataset.calView || 'two_weeks';
    activeCalendarViewMode = viewMode;
    expandedCalendarDayOffset = null;
    expandedCalendarDayData = null;
    renderExpandedCalendarDayPanel();
    const b = getActiveBrandObj();
    if (b) {
      b.calendarConfig = { ...(b.calendarConfig || {}), viewMode };
      renderProductCalendarGrid(b);
      if (activeBrandId) {
        api(`/api/brands/${encodeURIComponent(activeBrandId)}/products/order`, {
          method: 'PUT',
          body: JSON.stringify({ calendarConfig: { ...(b.calendarConfig || {}), viewMode } })
        }).catch(() => {});
      }
    }
  });
});

const PLANNER_WEEKDAYS = [
  { key: 'mon', label: 'Lunes' },
  { key: 'tue', label: 'Martes' },
  { key: 'wed', label: 'Miércoles' },
  { key: 'thu', label: 'Jueves' },
  { key: 'fri', label: 'Viernes' },
  { key: 'sat', label: 'Sábado' },
  { key: 'sun', label: 'Domingo' }
];

function renderCustomTopicAssistants(b) {
  const prods = Array.isArray(b?.products) ? b.products : [];
  const quickWrap = $('customQuickProductsWrap');
  if (quickWrap) {
    if (prods.length) {
      quickWrap.innerHTML = `
        <span class="field-hint">O elige con 1 clic un producto detectado (con su precio):</span>
        <div class="chips-flow" style="margin-top:4px;">
          ${prods.slice(0, 20).map((p) => {
            const label = formatProductWithPrice(p);
            return `<button type="button" class="quick-prod-chip" data-pick-custom="${escHtml(label)}">${escHtml(p.name)}${p.price ? ` <em>${escHtml(p.price)}</em>` : ''}</button>`;
          }).join('')}
        </div>
      `;
      quickWrap.querySelectorAll('[data-pick-custom]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if ($('customTopicInput')) {
            $('customTopicInput').value = btn.dataset.pickCustom;
            updateLaunchSummary();
          }
        });
      });
    } else {
      quickWrap.innerHTML = '<span class="field-hint">Cuando analices tu página o subas un PDF en el Paso 2, aquí aparecerán tus productos con sus precios listos para elegir.</span>';
    }
  }

  const perDayGrid = $('perDayPlannerGrid');
  if (perDayGrid) {
    const savedMap = (b?.dailyCustomTopics && typeof b.dailyCustomTopics === 'object') ? b.dailyCustomTopics : {};
    const todayKey = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()];
    perDayGrid.innerHTML = PLANNER_WEEKDAYS.map((day) => {
      const entry = savedMap[day.key] || {};
      const selId = typeof entry === 'object' ? (entry.productId || '') : '';
      const txtVal = typeof entry === 'string' ? entry : (entry.text || '');
      const isToday = day.key === todayKey;
      return `
        <div class="per-day-row ${isToday ? 'is-today' : ''}" data-day-key="${day.key}">
          <div class="per-day-label">${escHtml(day.label)}${isToday ? ' · Hoy' : ''}</div>
          <select class="per-day-prod-sel" aria-label="Producto para ${day.label}">
            <option value="">Escribir tema libre →</option>
            ${prods.map((p) => `<option value="${escHtml(p.id)}" ${selId === p.id ? 'selected' : ''}>${escHtml(formatProductWithPrice(p))}</option>`).join('')}
          </select>
          <input type="text" class="per-day-text-inp" value="${escHtml(txtVal)}" placeholder="${selId ? 'Usando producto seleccionado' : 'Ej: Promo del día o producto + precio...'}" ${selId ? 'disabled' : ''} />
        </div>
      `;
    }).join('');

    perDayGrid.querySelectorAll('.per-day-row').forEach((row) => {
      const sel = row.querySelector('.per-day-prod-sel');
      const inp = row.querySelector('.per-day-text-inp');
      sel?.addEventListener('change', () => {
        if (sel.value) {
          inp.value = '';
          inp.disabled = true;
          inp.placeholder = 'Usando producto seleccionado';
        } else {
          inp.disabled = false;
          inp.placeholder = 'Ej: Promo del día o producto + precio...';
        }
        updateLaunchSummary();
      });
      inp?.addEventListener('input', () => {
        if (inp.value.trim() && sel) sel.value = '';
        updateLaunchSummary();
      });
    });
  }
}

function renderContentAndTopicTab(b) {
  if (!b) return;
  const grid = $('contentAnglesGrid');
  const rotBox = $('dailyRotationBox');
  const sel = $('productFocusSelect');

  const topicMode = b.topicMode === 'custom' ? 'custom' : 'auto';
  const customScope = b.customScope === 'per_day' ? 'per_day' : 'all_days';
  if ($('radioModeAuto')) $('radioModeAuto').checked = topicMode === 'auto';
  if ($('radioModeCustom')) $('radioModeCustom').checked = topicMode === 'custom';
  if ($('radioScopeAll')) $('radioScopeAll').checked = customScope === 'all_days';
  if ($('radioScopePerDay')) $('radioScopePerDay').checked = customScope === 'per_day';
  if ($('dailyStoriesCountSelect')) {
    const cnt = Math.max(1, Math.min(20, Number(b.dailyStoriesProductCount || 1)));
    const selEl = $('dailyStoriesCountSelect');
    if (![...selEl.options].some((o) => Number(o.value) === cnt)) {
      const opt = document.createElement('option');
      opt.value = String(cnt);
      opt.textContent = `${cnt} productos distintos al día (${cnt} Historias)`;
      selEl.appendChild(opt);
    }
    selEl.value = String(cnt);
  }

  if ($('customTopicInput')) $('customTopicInput').value = b.customTopic || '';
  if ($('contentCustomPrompt')) $('contentCustomPrompt').value = b.contentCustomPrompt || '';
  if ($('topicProductDescInput')) $('topicProductDescInput').value = b.productPostDescription || '';
  if ($('topicProductDescBadge')) {
    $('topicProductDescBadge').textContent = b.productPostDescription
      ? 'Personalizada · Expandir'
      : 'Automática · Ver y modificar';
  }

  const selected = new Set(Array.isArray(b.contentAngles) && b.contentAngles.length
    ? b.contentAngles
    : ['detallar_pedido', 'como_solicitar', 'beneficios_diferenciales']);
  if ($('contentAnglesCountBadge')) {
    $('contentAnglesCountBadge').textContent = `${selected.size} enfoque${selected.size === 1 ? '' : 's'} · Expandir`;
  }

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
  const cal = Array.isArray(b.calendar) ? b.calendar : [];
  const disabledSet = new Set(Array.isArray(b.calendarConfig?.disabledProductIds) ? b.calendarConfig.disabledProductIds : []);
  const todayProd = getTodayProductFromBrand(b);

  const nextDateByProdId = new Map();
  for (const day of cal) {
    if (day?.product?.id && !nextDateByProdId.has(day.product.id)) {
      nextDateByProdId.set(day.product.id, day);
    }
  }

  if (sel) {
    const prevVal = sel.value || 'auto';
    sel.innerHTML = [
      `<option value="auto">Automático — hoy: ${escHtml(todayProd ? formatProductWithPrice(todayProd) : 'rotación diaria')}</option>`,
      ...prods.map((p, i) => `<option value="${i}">${i + 1}. ${escHtml(formatProductWithPrice(p))}</option>`)
    ].join('');
    if ([...sel.options].some((o) => o.value === prevVal)) sel.value = prevVal;
    else sel.value = 'auto';
  }

  renderCustomTopicAssistants(b);
  syncTopicModePanels();

  if (rotBox) {
    if (!prods.length) {
      rotBox.innerHTML = '<p class="muted-sub">Aún no hay productos cargados en esta página. Analiza tu página o sube un PDF en el Paso 2, o agrega uno manualmente abajo.</p>';
    } else {
      rotBox.innerHTML = prods.map((p, i) => {
        const isPaused = disabledSet.has(p.id);
        const nextDay = nextDateByProdId.get(p.id);
        const isToday = !isPaused && todayProd && todayProd.id === p.id;
        const whenBadge = isPaused
          ? '<span class="badge">Pausado</span>'
          : isToday
            ? '<span class="badge ok">Hoy</span>'
            : nextDay?.isTomorrow
              ? '<span class="badge warn">Mañana</span>'
              : nextDay
                ? `<span class="badge">${escHtml(nextDay.weekday)} ${escHtml(nextDay.dayLabel)}</span>`
                : '';

        const prodImgSrc = p.imageUrl ? (/^https?:/i.test(p.imageUrl) ? p.imageUrl : `${API_BASE}${p.imageUrl}`) : '';
        const prefTplId = String(p.preferredTemplateId || '').trim();
        const prefTplObj = prefTplId ? myTemplates.find((t) => t.id === prefTplId) : null;

        // Si el producto NO tiene imagen ni plantilla específica, mostrar ultra-compacto y colapsado para optimizar espacio
        const hasMediaUsed = Boolean(prodImgSrc || prefTplId);
        return `
          <div class="rotation-row-shell rotation-row ${isToday ? 'today' : ''} ${isPaused ? 'paused' : ''}" draggable="true" data-prod-idx="${i}">
            <div class="rotation-row-main">
              <div class="rot-left">
                <span class="drag-handle" title="Arrastra para reordenar">⋮⋮</span>
                <span class="rot-order-num">${i + 1}</span>
                ${prodImgSrc
                  ? `<img src="${escHtml(prodImgSrc)}" alt="${escHtml(p.name)}" class="rot-prod-thumb" data-zoom-prod-img="${escHtml(prodImgSrc)}" title="Vista previa · Clic para ampliar" />`
                  : ''}
                <div class="rot-info">
                  <strong>${escHtml(p.name)}</strong>
                  <div class="rot-meta">
                    ${p.price ? `<span class="accent-text" style="font-weight:600;">${escHtml(p.price)}</span>` : ''}
                    ${prefTplObj ? `<span class="badge ok">Flyer: ${escHtml(prefTplObj.name)}</span>` : ''}
                    ${whenBadge}
                  </div>
                </div>
              </div>
              <div class="rot-controls">
                <button type="button" class="mini-move-btn" data-move-up="${i}" ${i === 0 ? 'disabled' : ''} title="Subir en el orden">↑</button>
                <button type="button" class="mini-move-btn" data-move-down="${i}" ${i === prods.length - 1 ? 'disabled' : ''} title="Bajar en el orden">↓</button>
                <button type="button" class="text-btn" data-edit-prod="${i}">Editar</button>
                <button type="button" class="text-btn" data-toggle-pause="${escHtml(p.id)}" title="${isPaused ? 'Reactivar en el calendario' : 'Pausar temporalmente'}">${isPaused ? 'Activar' : 'Pausar'}</button>
                <button type="button" class="text-btn danger" data-del-prod="${i}">Eliminar</button>
              </div>
            </div>
            <details class="rot-media-collapsible" ${hasMediaUsed ? '' : ''}>
              <summary>${prodImgSrc ? '🖼 Foto y plantilla del producto ▾' : '+ Agregar foto o plantilla específica (opcional) ▾'}</summary>
              <div class="rot-media-collapsible-body">
                <div class="rot-controls" style="justify-content:flex-start;">
                  <label class="btn-subtle btn-sm" style="cursor:pointer;">
                    ${prodImgSrc ? '↻ Reemplazar foto' : '+ Subir foto'}
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/heic,image/heif" data-upload-prod-img="${escHtml(p.id)}" style="display:none;" />
                  </label>
                  <button type="button" class="text-btn" data-pick-lib-prod="${escHtml(p.id)}">📁 Biblioteca</button>
                  ${prodImgSrc ? `<button type="button" class="text-btn danger" data-del-prod-img="${escHtml(p.id)}">Eliminar foto</button>` : ''}
                  ${prodImgSrc ? `<button type="button" class="btn-subtle btn-sm" data-goto-photo-design="${escHtml(p.id)}">✥ Posición y marco en Diseño ↗</button>` : ''}
                </div>
                <div class="rot-product-custom-row" style="margin-top:0;padding-top:0;border-top:none;">
                  <div>
                    <label>Plantilla de flyer para este producto</label>
                    <select data-prod-tpl-id="${escHtml(p.id)}">
                      <option value="">Usar plantilla general de la página</option>
                      ${myTemplates.map((t) => `<option value="${escHtml(t.id)}" ${prefTplId === t.id ? 'selected' : ''}>${escHtml(t.name)}</option>`).join('')}
                    </select>
                  </div>
                </div>
              </div>
            </details>
          </div>
        `;
      }).join('');

      // Drag & Drop reordenamiento
      rotBox.querySelectorAll('.rotation-row').forEach((row) => {
        row.addEventListener('dragstart', (e) => {
          dragProdIndex = Number(row.dataset.prodIdx);
          row.classList.add('dragging');
          if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        });
        row.addEventListener('dragend', () => {
          row.classList.remove('dragging');
          rotBox.querySelectorAll('.drag-over').forEach((x) => x.classList.remove('drag-over'));
        });
        row.addEventListener('dragover', (e) => {
          e.preventDefault();
          row.classList.add('drag-over');
        });
        row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
        row.addEventListener('drop', async (e) => {
          e.preventDefault();
          row.classList.remove('drag-over');
          const targetIdx = Number(row.dataset.prodIdx);
          if (dragProdIndex < 0 || dragProdIndex === targetIdx) return;
          const reordered = [...prods];
          const [moved] = reordered.splice(dragProdIndex, 1);
          reordered.splice(targetIdx, 0, moved);
          dragProdIndex = -1;
          await saveBrandProductOrder(reordered, { resetStartToday: true });
        });
      });

      rotBox.querySelectorAll('[data-move-up]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const i = Number(btn.dataset.moveUp);
          if (i <= 0) return;
          const next = [...prods];
          [next[i - 1], next[i]] = [next[i], next[i - 1]];
          await saveBrandProductOrder(next, { resetStartToday: true });
        });
      });

      rotBox.querySelectorAll('[data-move-down]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const i = Number(btn.dataset.moveDown);
          if (i >= prods.length - 1) return;
          const next = [...prods];
          [next[i + 1], next[i]] = [next[i], next[i + 1]];
          await saveBrandProductOrder(next, { resetStartToday: true });
        });
      });

      rotBox.querySelectorAll('[data-toggle-pause]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const pid = btn.dataset.togglePause;
          const nextDisabled = new Set(b.calendarConfig?.disabledProductIds || []);
          if (nextDisabled.has(pid)) nextDisabled.delete(pid);
          else nextDisabled.add(pid);
          await saveBrandProductOrder(prods, {
            calendarConfig: {
              ...(b.calendarConfig || {}),
              disabledProductIds: [...nextDisabled]
            }
          });
        });
      });

      rotBox.querySelectorAll('[data-edit-prod]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.editProd);
          if (prods[idx]) editProductById(prods[idx].id, idx);
        });
      });

      rotBox.querySelectorAll('[data-del-prod]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const idx = Number(btn.dataset.delProd);
          const nextProds = prods.filter((_, i) => i !== idx);
          await saveBrandProductOrder(nextProds);
        });
      });

      rotBox.querySelectorAll('[data-zoom-prod-img]').forEach((imgEl) => {
        imgEl.addEventListener('click', () => window.open(imgEl.dataset.zoomProdImg, '_blank', 'noopener'));
      });

      rotBox.querySelectorAll('[data-upload-prod-img]').forEach((inp) => {
        inp.addEventListener('change', async () => {
          const file = inp.files?.[0];
          const pid = inp.dataset.uploadProdImg;
          if (!file || !pid || !activeBrandId) return;
          if ($('orderSaveMsg')) $('orderSaveMsg').textContent = 'Subiendo foto y guardándola en tu Biblioteca...';
          try {
            const fd = new FormData();
            fd.append('image', file);
            if (activeMediaFolderId && activeMediaFolderId !== 'all' && activeMediaFolderId !== 'unfiled') {
              fd.append('folderId', activeMediaFolderId);
            }
            await api(`/api/brands/${encodeURIComponent(activeBrandId)}/products/${encodeURIComponent(pid)}/image`, {
              method: 'POST',
              body: fd
            });
            if ($('orderSaveMsg')) $('orderSaveMsg').textContent = 'Foto guardada en el producto y en tu Biblioteca de Imágenes.';
            await refreshSessionAndBrands();
            if (typeof loadMediaLibrary === 'function') loadMediaLibrary();
            if (typeof scheduleLiveDesignPreviewReload === 'function') scheduleLiveDesignPreviewReload(true);
          } catch (err) {
            if ($('orderSaveMsg')) $('orderSaveMsg').textContent = err.message;
          }
        });
      });

      rotBox.querySelectorAll('[data-pick-lib-prod]').forEach((btn) => {
        btn.addEventListener('click', () => {
          pendingMediaAssignProductId = btn.dataset.pickLibProd || '';
          const acc = $('accMediaLibrary');
          if (acc) {
            acc.open = true;
            acc.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          if (typeof loadMediaLibrary === 'function') loadMediaLibrary();
        });
      });

      rotBox.querySelectorAll('[data-goto-photo-design]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (typeof switchView === 'function') switchView('diseno');
          const acc = $('accProdPhoto');
          if (acc) {
            acc.open = true;
            setTimeout(() => acc.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
          }
        });
      });

      rotBox.querySelectorAll('[data-del-prod-img]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const pid = btn.dataset.delProdImg;
          if (!pid || !activeBrandId) return;
          try {
            await api(`/api/brands/${encodeURIComponent(activeBrandId)}/products/${encodeURIComponent(pid)}/image`, { method: 'DELETE' });
            if ($('orderSaveMsg')) $('orderSaveMsg').textContent = 'Foto quitada de este producto (sigue disponible en tu Biblioteca).';
            await refreshSessionAndBrands();
            if (typeof scheduleLiveDesignPreviewReload === 'function') scheduleLiveDesignPreviewReload(true);
          } catch (err) {
            if ($('orderSaveMsg')) $('orderSaveMsg').textContent = err.message;
          }
        });
      });

      rotBox.querySelectorAll('[data-prod-tpl-id]').forEach((selEl) => {
        selEl.addEventListener('change', async () => {
          const pid = selEl.dataset.prodTplId;
          if (!pid || !activeBrandId) return;
          try {
            await api(`/api/brands/${encodeURIComponent(activeBrandId)}/products/${encodeURIComponent(pid)}`, {
              method: 'PATCH',
              body: JSON.stringify({ preferredTemplateId: selEl.value || '' })
            });
            if ($('orderSaveMsg')) $('orderSaveMsg').textContent = 'Plantilla asignada específicamente a este producto.';
            await refreshSessionAndBrands();
          } catch (err) {
            if ($('orderSaveMsg')) $('orderSaveMsg').textContent = err.message;
          }
        });
      });
    }
  }

  renderProductCalendarGrid(b);
}

async function editProductById(prodId, fallbackIdx = -1) {
  const b = getActiveBrandObj();
  if (!b) return;
  const prods = Array.isArray(b.products) ? [...b.products] : [];
  const idx = prods.findIndex((p) => p.id === prodId);
  const targetIdx = idx >= 0 ? idx : fallbackIdx;
  if (targetIdx < 0 || !prods[targetIdx]) return;
  const cur = prods[targetIdx];
  const nextName = prompt('Nombre del producto o tema:', cur.name || '');
  if (nextName === null) return;
  const cleanName = nextName.trim();
  if (!cleanName) return;
  const nextPrice = prompt('Precio o promoción (opcional):', cur.price || '');
  if (nextPrice === null) return;
  const nextDesc = prompt('Descripción breve (opcional):', cur.description || cur.summary || '');
  if (nextDesc === null) return;
  prods[targetIdx] = {
    ...cur,
    name: cleanName,
    price: nextPrice.trim(),
    description: nextDesc.trim() || cur.description || '',
    summary: nextDesc.trim() || cur.summary || ''
  };
  await saveBrandProductOrder(prods);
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

let templateRotationSavePromise = Promise.resolve();
function persistTemplateRotation(nextRot) {
  if (!activeBrandId) return Promise.resolve();
  const cleanRot = {
    enabled: Boolean(nextRot?.enabled),
    templateIds: [...new Set((Array.isArray(nextRot?.templateIds) ? nextRot.templateIds : []).map(String).filter(Boolean))]
  };
  const idx = brands.findIndex((x) => x.id === activeBrandId);
  if (idx >= 0) {
    brands[idx] = { ...brands[idx], templateRotation: cleanRot };
  }
  renderMyTemplatesGallery();
  updateLaunchSummary();
  const req = api('/api/brands', {
    method: 'POST',
    body: JSON.stringify({ id: activeBrandId, templateRotation: cleanRot })
  }).catch((err) => {
    alert(err.message);
  });
  templateRotationSavePromise = req;
  return req;
}

function updateTemplateCarouselButtons() {
  const track = $('tplGalleryGrid');
  const btnPrev = $('btnTplPrev');
  const btnNext = $('btnTplNext');
  if (!track || !btnPrev || !btnNext) return;
  const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth - 4);
  btnPrev.disabled = track.scrollLeft <= 4;
  btnNext.disabled = track.scrollLeft >= maxScroll;
}

function renderMyTemplatesGallery({ scrollToActive = false } = {}) {
  const grid = $('tplGalleryGrid');
  const tabsWrap = $('tplCategoryTabs');
  if (!grid) return;

  const b = getActiveBrandObj();
  const activeTplId = b?.storyTemplateId && b.storyTemplateId !== 'ai-auto' ? b.storyTemplateId : 'glass-pink';
  const rotEnabled = Boolean(b?.templateRotation?.enabled);
  const rotIds = Array.isArray(b?.templateRotation?.templateIds) ? b.templateRotation.templateIds : [];
  const rotSet = new Set(rotIds);

  if ($('chkTemplateRotation')) $('chkTemplateRotation').checked = rotEnabled;
  if ($('tplRotationBar')) $('tplRotationBar').classList.toggle('active', rotEnabled);
  if ($('tplRotationControls')) $('tplRotationControls').style.display = rotEnabled ? 'flex' : 'none';
  if ($('tplRotationSummary')) {
    if (!rotEnabled) {
      $('tplRotationSummary').textContent = 'Desactivado · Se usa siempre la plantilla fija elegida.';
    } else if (!rotIds.length) {
      $('tplRotationSummary').textContent = `Activo · Rotará automáticamente entre todas las plantillas (${myTemplates.length}) o elige abajo cuáles quieres rotar.`;
    } else {
      $('tplRotationSummary').textContent = `Activo · Rotando 1 distinta cada día entre ${rotIds.length} plantilla${rotIds.length === 1 ? '' : 's'} seleccionada${rotIds.length === 1 ? '' : 's'} para esta página.`;
    }
  }
  if ($('tplCarouselHint')) {
    $('tplCarouselHint').textContent = rotEnabled
      ? 'Modo rotativo activo: haz clic en las plantillas que deseas incluir o quitar de la rotación diaria.'
      : 'Desliza hacia los lados (o usa las flechas) para explorar y elegir tu plantilla.';
  }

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
        if (grid) grid.scrollTo({ left: 0, behavior: 'smooth' });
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
        Sube tu propia imagen de referencia abajo para convertirla automáticamente al motor Pro, o desliza en "Todas".
      </div>
    `;
    updateTemplateCarouselButtons();
    return;
  }

  const fsc = b?.flyerStyleConfig || { logoVariant: 'auto', logoScale: 1.0, fontScale: 1.0, textSizes: {} };
  const ts = fsc.textSizes || {};
  if ($('flyerLogoVariant')) $('flyerLogoVariant').value = fsc.logoVariant || 'auto';
  if ($('flyerLogoScale')) $('flyerLogoScale').value = String(Math.round((Number(fsc.logoScale) || 1.0) * 100));
  if ($('flyerLogoScaleVal')) $('flyerLogoScaleVal').textContent = `${Math.round((Number(fsc.logoScale) || 1.0) * 100)}%`;
  if ($('flyerFontScale')) $('flyerFontScale').value = String(Math.round((Number(fsc.fontScale) || 1.0) * 100));
  if ($('flyerFontScaleVal')) $('flyerFontScaleVal').textContent = `${Math.round((Number(fsc.fontScale) || 1.0) * 100)}%`;
  renderDynamicTextSlotsForActiveTemplate(activeTplId, ts);
  const cv = fsc.colorVariation || { mode: 'original', frequency: 'per_piece', fillMode: 'gradient', applyToReel: true, gradientColors: [] };
  const safeFlyerFill = cv.fillMode === 'solid' ? 'solid' : (cv.fillMode === 'gradient_transparent' ? 'gradient_transparent' : 'gradient');
  if ($('colorVariationModeSelect')) $('colorVariationModeSelect').value = cv.mode === 'random' ? 'random' : 'original';
  if ($('colorVariationFillSelect')) $('colorVariationFillSelect').value = safeFlyerFill;
  if ($('colorVariationFreqSelect')) $('colorVariationFreqSelect').value = cv.frequency === 'daily' ? 'daily' : 'per_piece';
  if ($('chkColorApplyReel')) $('chkColorApplyReel').checked = cv.applyToReel !== false;
  const gCols = Array.isArray(cv.gradientColors) ? cv.gradientColors.filter(Boolean) : [];
  if ($('flyerGradientColorsWrap')) $('flyerGradientColorsWrap').style.display = safeFlyerFill === 'gradient' ? 'block' : 'none';
  if ($('chkFlyerCustomGrad')) $('chkFlyerCustomGrad').checked = gCols.length >= 2;
  if ($('flyerGradPickersRow')) $('flyerGradPickersRow').style.display = (safeFlyerFill === 'gradient' && gCols.length >= 2) ? 'flex' : 'none';
  if (gCols[0] && $('flyerGradColor1')) $('flyerGradColor1').value = gCols[0];
  if (gCols[1] && $('flyerGradColor2')) $('flyerGradColor2').value = gCols[1];
  if ($('chkFlyerGrad3')) $('chkFlyerGrad3').checked = gCols.length >= 3;
  if ($('flyerGradColor3')) {
    $('flyerGradColor3').disabled = gCols.length < 3;
    if (gCols[2]) $('flyerGradColor3').value = gCols[2];
  }
  const isRandColor = cv.mode === 'random';
  const fillLbl = safeFlyerFill === 'solid' ? 'Color fijo' : (safeFlyerFill === 'gradient_transparent' ? 'Color → transparente' : 'Color → color');
  if ($('colorVariationFreqWrap')) $('colorVariationFreqWrap').style.display = isRandColor ? 'grid' : 'none';
  if ($('colorVariationExtraWrap')) $('colorVariationExtraWrap').style.display = isRandColor ? 'block' : 'none';
  if ($('btnShuffleLivePalette')) $('btnShuffleLivePalette').style.display = isRandColor ? 'inline-flex' : 'none';
  if ($('colorVariationBadge')) {
    $('colorVariationBadge').textContent = !isRandColor
      ? `Original · ${fillLbl}`
      : (cv.frequency === 'daily' ? `Random 1/día · ${fillLbl}` : `Random c/pieza · ${fillLbl}`);
    $('colorVariationBadge').className = `badge ${(isRandColor || cv.fillMode === 'solid' || gCols.length >= 2) ? 'ok' : ''}`;
  }
  if ($('tplRotPillBadge')) {
    $('tplRotPillBadge').textContent = rotEnabled ? `Activo (${rotIds.length || myTemplates.length})` : 'Opcional';
  }
  const pic = fsc.productImageConfig || {};
  const posX = Number.isFinite(Number(pic.posX)) ? Number(pic.posX) : 50;
  const posY = Number.isFinite(Number(pic.posY)) ? Number(pic.posY) : 24;
  const sizePct = Number.isFinite(Number(pic.sizePct)) ? Number(pic.sizePct) : 36;
  const frameMode = ['framed', 'feathered', 'none'].includes(String(pic.frameMode || '')) ? String(pic.frameMode) : 'framed';
  const wrapMode = String(pic.wrapMode || '') === 'front' ? 'front' : 'tight';
  const borderWidth = Number.isFinite(Number(pic.borderWidth)) ? Number(pic.borderWidth) : 6;
  const borderRadius = Number.isFinite(Number(pic.borderRadius)) ? Number(pic.borderRadius) : 20;
  const borderColor = /^#[0-9a-fA-F]{3,6}$/.test(String(pic.borderColor || '')) ? String(pic.borderColor) : '#ffffff';
  if ($('prodImgPosX')) $('prodImgPosX').value = String(posX);
  if ($('prodImgPosXVal')) $('prodImgPosXVal').textContent = `${posX}%`;
  if ($('prodImgPosY')) $('prodImgPosY').value = String(posY);
  if ($('prodImgPosYVal')) $('prodImgPosYVal').textContent = `${posY}%`;
  if ($('prodImgSizePct')) $('prodImgSizePct').value = String(sizePct);
  if ($('prodImgSizePctVal')) $('prodImgSizePctVal').textContent = `${sizePct}%`;
  if ($('prodImgFrameModeSelect')) $('prodImgFrameModeSelect').value = frameMode;
  if ($('prodImgWrapModeSelect')) $('prodImgWrapModeSelect').value = wrapMode;
  if ($('prodImgBorderWidth')) $('prodImgBorderWidth').value = String(borderWidth);
  if ($('prodImgBorderWidthVal')) $('prodImgBorderWidthVal').textContent = `${borderWidth}px`;
  if ($('prodImgBorderRadius')) $('prodImgBorderRadius').value = String(borderRadius);
  if ($('prodImgBorderRadiusVal')) $('prodImgBorderRadiusVal').textContent = `${borderRadius}%`;
  if ($('prodImgBorderColor')) $('prodImgBorderColor').value = borderColor;
  if (typeof syncProdPhotoControlsUi === 'function') syncProdPhotoControlsUi(b);
  scheduleLiveDesignPreviewReload(false);

  grid.innerHTML = filtered.map((t) => {
    const isSel = !rotEnabled && activeTplId === t.id;
    const inRot = rotEnabled && rotSet.has(t.id);
    const rotOrder = inRot ? (rotIds.indexOf(t.id) + 1) : 0;
    const imgSrc = t.thumbFeedUrl ? `${API_BASE}${t.thumbFeedUrl}` : `${API_BASE}/api/templates/${encodeURIComponent(t.id)}/thumb.svg`;
    const tokenParam = authToken ? `&token=${encodeURIComponent(authToken)}` : '';
    const previewUrl = `${API_BASE}/api/templates/${encodeURIComponent(t.id)}/preview?format=feed&brandId=${encodeURIComponent(activeBrandId || '')}${tokenParam}`;
    const cardCls = rotEnabled ? (inRot ? 'in-rotation' : '') : (isSel ? 'active' : '');
    const tagCls = rotEnabled ? (inRot ? 'rot' : '') : (isSel ? 'active' : '');
    const tagTxt = rotEnabled
      ? (inRot ? `Rotación #${rotOrder}` : escHtml(t.badge || 'PRO'))
      : (isSel ? 'Activa' : escHtml(t.badge || 'PRO'));
    const btnCls = rotEnabled ? (inRot ? 'btn-primary' : 'btn-dark') : (isSel ? 'btn-primary' : 'btn-dark');
    const btnTxt = rotEnabled ? (inRot ? '✓ En rotación' : '+ Incluir') : (isSel ? 'Seleccionada' : 'Usar plantilla');
    return `
      <article class="my-tpl-item ${cardCls}" data-tpl-card="${escHtml(t.id)}">
        <div class="my-tpl-thumb">
          <span class="my-tpl-tag ${tagCls}">${tagTxt}</span>
          <img src="${imgSrc}" alt="${escHtml(t.name)}" loading="lazy" />
        </div>
        <div class="my-tpl-meta">
          <div class="my-tpl-meta-head">
            <strong>${escHtml(t.name)}</strong>
            ${t.isCustom ? `
              <span style="display:inline-flex;gap:6px;">
                <button type="button" class="text-btn" style="font-size:12px;" data-rename-custom="${escHtml(t.id)}" data-cur-name="${escHtml(t.name)}">Renombrar</button>
                <button type="button" class="text-btn danger" style="font-size:12px;" data-del-custom="${escHtml(t.id)}">Eliminar</button>
              </span>
            ` : ''}
          </div>
          <p>${escHtml(t.tagline || 'Plantilla Pro renderizada en alta definición con tu marca.')}</p>
          <div class="my-tpl-actions">
            <button type="button" class="${btnCls} btn-sm" style="flex:1;justify-content:center;" data-use-tpl="${escHtml(t.id)}">
              ${btnTxt}
            </button>
            <a href="${previewUrl}" target="_blank" rel="noopener" class="btn-subtle btn-sm" title="Ver en vivo con el producto de hoy de esta página">Ver</a>
          </div>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('[data-rename-custom]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const next = prompt('Nuevo nombre para tu plantilla:', btn.dataset.curName || '');
      if (!next || !next.trim()) return;
      try {
        await api(`/api/templates/custom/${encodeURIComponent(btn.dataset.renameCustom)}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: next.trim() })
        });
        await loadMyTemplatesAndAngles(true, activeBrandId);
  await loadAccountPresetTemplates().catch(() => {});
        renderMyTemplatesGallery();
        updateLaunchSummary();
      } catch (err) {
        alert(err.message);
      }
    });
  });

  grid.querySelectorAll('[data-use-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.useTpl;
      if (rotEnabled) {
        const nextSet = new Set(rotIds);
        if (nextSet.has(tid)) nextSet.delete(tid);
        else nextSet.add(tid);
        persistTemplateRotation({ enabled: true, templateIds: [...nextSet] });
      } else {
        saveBrandStyleSelection(tid);
      }
    });
  });
  grid.querySelectorAll('[data-del-custom]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('¿Eliminar este template de Mis Templates?')) return;
      await api(`/api/templates/custom/${encodeURIComponent(btn.dataset.delCustom)}`, { method: 'DELETE' });
      if (activeTplId === btn.dataset.delCustom) {
        await saveBrandStyleSelection('glass-pink');
      }
      await loadMyTemplatesAndAngles(true, activeBrandId);
  await loadAccountPresetTemplates().catch(() => {});
      renderMyTemplatesGallery();
      updateLaunchSummary();
    });
  });

  if (scrollToActive) {
    const activeCard = grid.querySelector('.my-tpl-item.active, .my-tpl-item.in-rotation');
    if (activeCard) {
      activeCard.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }
  requestAnimationFrame(updateTemplateCarouselButtons);
}

function collectReelConfigFromDom(overrideStyle = null, overrideRotation = null) {
  const b = getActiveBrandObj();
  const activeStyle = overrideStyle || $('reelStyleSelect')?.value || b?.reelConfig?.style || 'flyer_sync';
  const prevRot = b?.reelConfig?.rotation || { enabled: false, styles: [] };
  const nextRot = overrideRotation || {
    enabled: $('chkReelRotation') ? Boolean($('chkReelRotation').checked) : Boolean(prevRot.enabled),
    styles: Array.isArray(prevRot.styles) ? prevRot.styles : []
  };
  const durVal = Number($('reelDurationSelect')?.value || b?.reelConfig?.durationSec || 12);
  const reelColorMode = $('reelColorModeSelect')?.value === 'random' ? 'random' : 'original';
  const rawReelFill = $('reelColorFillSelect')?.value || 'gradient';
  const reelColorFill = rawReelFill === 'solid' ? 'solid' : (rawReelFill === 'gradient_transparent' ? 'gradient_transparent' : 'gradient');
  const reelColorFreq = $('reelColorFreqSelect')?.value === 'daily' ? 'daily' : 'per_piece';
  let reelGradColors = [];
  if (reelColorFill === 'gradient' && $('chkReelCustomGrad')?.checked) {
    const c1 = $('reelGradColor1')?.value || '#130829';
    let c2 = $('reelGradColor2')?.value || '#ec4899';
    if (c1.toLowerCase() === c2.toLowerCase()) c2 = '#ec4899';
    reelGradColors = [c1, c2];
    if ($('chkReelGrad3')?.checked && $('reelGradColor3')?.value) reelGradColors.push($('reelGradColor3').value);
  }
  return {
    style: activeStyle,
    prompt: $('reelCustomPrompt')?.value?.trim() || '',
    durationSec: Number.isFinite(durVal) && durVal >= 6 ? durVal : 12,
    pace: $('reelPaceSelect')?.value || 'balanced',
    audioMode: $('reelAudioSelect')?.value || 'upbeat_pop',
    showCaptions: $('chkReelCaptions') ? Boolean($('chkReelCaptions').checked) : true,
    rotation: {
      enabled: Boolean(nextRot.enabled),
      styles: [...new Set((Array.isArray(nextRot.styles) ? nextRot.styles : []).map(String).filter(Boolean))]
    },
    colorVariation: {
      mode: reelColorMode,
      frequency: reelColorFreq,
      fillMode: reelColorFill,
      applyToReel: true,
      gradientColors: reelGradColors
    }
  };
}

function persistReelConfig(overrideStyle = null, showFeedback = false, overrideRotation = null) {
  if (!activeBrandId) return Promise.resolve();
  const nextCfg = collectReelConfigFromDom(overrideStyle, overrideRotation);
  const idx = brands.findIndex((x) => x.id === activeBrandId);
  if (idx >= 0) {
    brands[idx] = { ...brands[idx], reelConfig: nextCfg };
  }
  renderReelCustomizer(getActiveBrandObj());
  updateLaunchSummary();
  const req = api('/api/brands', {
    method: 'POST',
    body: JSON.stringify({ id: activeBrandId, reelConfig: nextCfg })
  }).then(() => {
    if (showFeedback && $('reelConfigMsg')) {
      if (nextCfg.rotation?.enabled) {
        const cnt = nextCfg.rotation.styles.length || reelStyleOptions.length;
        $('reelConfigMsg').textContent = `Reel Rotativo guardado para esta página (${cnt} estilo${cnt === 1 ? '' : 's'} en rotación diaria).`;
      } else {
        const styleObj = reelStyleOptions.find((x) => x.id === nextCfg.style);
        $('reelConfigMsg').textContent = `Estilo "${styleObj?.name || nextCfg.style}" y preferencias de Reel guardadas para esta página.`;
      }
    }
  }).catch((err) => {
    if (showFeedback && $('reelConfigMsg')) $('reelConfigMsg').textContent = err.message;
  });
  reelConfigSavePromise = req;
  return req;
}

function renderReelCustomizer(b) {
  const grid = $('reelStylesGrid');
  if (!grid || !b) return;
  const rc = b.reelConfig || { style: 'flyer_sync', pace: 'balanced', audioMode: 'music_sfx', prompt: '', showCaptions: true, rotation: { enabled: false, styles: [] } };
  const activeStyle = rc.style || 'flyer_sync';
  const rotEnabled = Boolean(rc.rotation?.enabled);
  const rotStyles = Array.isArray(rc.rotation?.styles) ? rc.rotation.styles : [];
  const rotSet = new Set(rotStyles);

  if ($('chkReelRotation')) $('chkReelRotation').checked = rotEnabled;
  if ($('reelRotationBar')) $('reelRotationBar').classList.toggle('active', rotEnabled);
  if ($('reelRotationControls')) $('reelRotationControls').style.display = rotEnabled ? 'flex' : 'none';
  if ($('reelRotationSummary')) {
    if (!rotEnabled) {
      $('reelRotationSummary').textContent = 'Desactivado · Se usa siempre el estilo de Reel activo.';
    } else if (!rotStyles.length) {
      $('reelRotationSummary').textContent = `Activo · Rotará automáticamente entre los ${reelStyleOptions.length} estilos o selecciona abajo cuáles quieres rotar.`;
    } else {
      $('reelRotationSummary').textContent = `Activo · Rotando 1 estilo distinto cada día entre ${rotStyles.length} seleccionado${rotStyles.length === 1 ? '' : 's'} para esta página.`;
    }
  }

  if ($('reelStyleActiveBadge')) {
    if (rotEnabled) {
      const cnt = rotStyles.length || reelStyleOptions.length;
      $('reelStyleActiveBadge').textContent = `Rotativo (${cnt} estilos)`;
    } else {
      const found = reelStyleOptions.find((x) => x.id === activeStyle);
      $('reelStyleActiveBadge').textContent = found ? found.name : 'Sincronizado con tus Flyers';
    }
  }
  if ($('reelStyleSelect')) {
    $('reelStyleSelect').innerHTML = reelStyleOptions.map((o) => `<option value="${escHtml(o.id)}" ${o.id === activeStyle ? 'selected' : ''}>${escHtml(o.name)} (${escHtml(o.badge || 'Reel')})</option>`).join('');
    $('reelStyleSelect').value = activeStyle;
  }
  if ($('reelCustomPrompt') && document.activeElement !== $('reelCustomPrompt')) {
    $('reelCustomPrompt').value = rc.prompt || '';
  }
  if ($('reelDurationSelect')) $('reelDurationSelect').value = String(Math.round(Number(rc.durationSec || 12)));
  if ($('reelPaceSelect')) $('reelPaceSelect').value = rc.pace || 'balanced';
  if ($('reelAudioSelect')) {
    const mappedAudio = rc.audioMode === 'music_sfx' ? 'upbeat_pop' : (rc.audioMode === 'music_soft' ? 'lofi_chill' : (rc.audioMode || 'upbeat_pop'));
    $('reelAudioSelect').value = mappedAudio;
  }
  if ($('chkReelCaptions')) $('chkReelCaptions').checked = rc.showCaptions !== false;
  const rcv = rc.colorVariation || { mode: 'original', frequency: 'per_piece', fillMode: 'gradient', gradientColors: [] };
  const rRand = rcv.mode === 'random';
  const safeReelFill = rcv.fillMode === 'solid' ? 'solid' : (rcv.fillMode === 'gradient_transparent' ? 'gradient_transparent' : 'gradient');
  const rFillLbl = safeReelFill === 'solid' ? 'Color fijo' : (safeReelFill === 'gradient_transparent' ? 'Color → transparente' : 'Color → color');
  const rGrad = Array.isArray(rcv.gradientColors) ? rcv.gradientColors.filter(Boolean) : [];
  if ($('reelColorModeSelect')) $('reelColorModeSelect').value = rRand ? 'random' : 'original';
  if ($('reelColorFillSelect')) $('reelColorFillSelect').value = safeReelFill;
  if ($('reelColorFreqSelect')) $('reelColorFreqSelect').value = rcv.frequency === 'daily' ? 'daily' : 'per_piece';
  if ($('reelColorFreqWrap')) $('reelColorFreqWrap').style.display = rRand ? 'flex' : 'none';
  if ($('reelGradientColorsWrap')) $('reelGradientColorsWrap').style.display = safeReelFill === 'gradient' ? 'block' : 'none';
  if ($('chkReelCustomGrad')) $('chkReelCustomGrad').checked = rGrad.length >= 2;
  if ($('reelGradPickersRow')) $('reelGradPickersRow').style.display = (safeReelFill === 'gradient' && rGrad.length >= 2) ? 'flex' : 'none';
  if (rGrad[0] && $('reelGradColor1')) $('reelGradColor1').value = rGrad[0];
  if (rGrad[1] && $('reelGradColor2')) $('reelGradColor2').value = rGrad[1];
  if ($('chkReelGrad3')) $('chkReelGrad3').checked = rGrad.length >= 3;
  if ($('reelGradColor3')) {
    $('reelGradColor3').disabled = rGrad.length < 3;
    if (rGrad[2]) $('reelGradColor3').value = rGrad[2];
  }
  if ($('reelColorBadge')) {
    $('reelColorBadge').textContent = !rRand
      ? `Original · ${rFillLbl}`
      : (rcv.frequency === 'daily' ? `Random 1/día · ${rFillLbl}` : `Random c/Reel · ${rFillLbl}`);
    $('reelColorBadge').className = `badge ${(rRand || rcv.fillMode === 'solid' || rGrad.length >= 2) ? 'ok' : ''}`;
  }

  const activeStyleObj = reelStyleOptions.find((x) => x.id === activeStyle);
  if ($('reelStyleSelectedDesc')) {
    $('reelStyleSelectedDesc').textContent = rotEnabled
      ? 'Reel Rotativo activo: selecciona abajo qué estilos quieres rotar cada día.'
      : (activeStyleObj?.desc || '');
  }

  // Mostrar la grilla de tarjetas SOLO cuando Reel Rotativo está activado (evita duplicar el dropdown de estilos)
  grid.style.display = rotEnabled ? 'grid' : 'none';
  if (!rotEnabled) {
    grid.innerHTML = '';
    return;
  }

  grid.innerHTML = reelStyleOptions.map((opt) => {
    const isSel = !rotEnabled && opt.id === activeStyle;
    const inRot = rotEnabled && rotSet.has(opt.id);
    const cardCls = rotEnabled ? (inRot ? 'in-rotation' : '') : (isSel ? 'selected' : '');
    const badgeCls = (isSel || inRot) ? 'ok' : '';
    const badgeTxt = rotEnabled
      ? (inRot ? `✓ Rotación #${rotStyles.indexOf(opt.id) + 1}` : '+ Incluir')
      : (isSel ? 'Activo' : escHtml(opt.badge || 'Reel'));
    return `
      <button type="button" class="reel-style-card ${cardCls}" data-reel-style="${escHtml(opt.id)}">
        <div class="reel-style-head">
          <strong>${escHtml(opt.name)}</strong>
          <span class="badge ${badgeCls}">${badgeTxt}</span>
        </div>
        <p>${escHtml(opt.desc)}</p>
      </button>
    `;
  }).join('');

  grid.querySelectorAll('[data-reel-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.dataset.reelStyle;
      if (rotEnabled) {
        const nextSet = new Set(rotStyles);
        if (nextSet.has(sid)) nextSet.delete(sid);
        else nextSet.add(sid);
        persistReelConfig(null, true, { enabled: true, styles: [...nextSet] });
      } else {
        persistReelConfig(sid, true);
      }
    });
  });
}

async function loadActiveBrandJobs(brandId) {
  const histSec = $('pageHistorySection');
  const histBox = $('pageJobsHistory');
  if (!brandId) return;
  try {
    const res = await api(`/api/jobs?brandId=${encodeURIComponent(brandId)}`);
    activeBrandJobs = Array.isArray(res.jobs) ? res.jobs.filter((j) => j.mode !== 'test_connection') : [];
  } catch {
    activeBrandJobs = [];
  }

  const withManifest = activeBrandJobs.filter((j) => j.manifest);
  if (!withManifest.length) {
    if (histSec) histSec.style.display = 'none';
    if ($('previewGallerySection')) $('previewGallerySection').style.display = 'none';
    if ($('previewGrid')) $('previewGrid').innerHTML = '';
    if ($('captionPreviewWrap')) $('captionPreviewWrap').style.display = 'none';
    updateVisualProgressCard({
      state: 'idle',
      progress: 0,
      title: 'Listo para crear tus flyers',
      detail: 'Aún no hay flyers generados para esta página. Pulsa "Generar vista previa" para comenzar.'
    });
    return;
  }

  // Mostrar el último lote de ESTA página (nunca mezclado con otras páginas)
  const latest = withManifest[0];
  renderBatchPreviews(latest);
  updateVisualProgressCard({
    state: latest.status === 'failed' ? 'failed' : latest.status === 'completed_with_warnings' ? 'warning' : 'done',
    progress: 100,
    mode: latest.mode || 'preview',
    title: latest.stageTitle || 'Último lote listo',
    detail: latest.stageDetail || `Creado el ${new Date(latest.createdAt).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })}.`
  });

  if (histSec && histBox) {
    histSec.style.display = 'block';
    histBox.innerHTML = withManifest.slice(0, 6).map((j, idx) => {
      const prodTitle = j.manifest?.featuredProduct?.name || 'Lote';
      const dt = new Date(j.createdAt).toLocaleDateString('es-CL', { day: '2-digit', month: 'short' });
      return `
        <button type="button" class="job-pill-btn ${idx === 0 ? 'active' : ''}" data-open-job="${escHtml(j.id)}">
          <span>${escHtml(dt)}</span>
          <strong>${escHtml(prodTitle.slice(0, 26))}</strong>
        </button>
      `;
    }).join('');
    histBox.querySelectorAll('[data-open-job]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = withManifest.find((x) => x.id === btn.dataset.openJob);
        if (!chosen) return;
        histBox.querySelectorAll('.job-pill-btn').forEach((x) => x.classList.toggle('active', x === btn));
        renderBatchPreviews(chosen);
      });
    });
  }
}

function clearTransientPageFeedback() {
  ['analyzeResult', 'brandPdfMsg', 'brandMsg', 'credsMsg', 'schedMsg', 'orderSaveMsg', 'contentStrategyMsg', 'customTplMsg', 'reelConfigMsg'].forEach((id) => {
    if ($(id)) $(id).textContent = '';
  });
}

async function switchActiveBrand(newBrandId) {
  if (!newBrandId) return;
  clearTimeout(pollTimer);
  stopEtaCountdown();
  currentJobId = null;
  activeBrandId = newBrandId;
  activeTplCategory = 'all';
  localStorage.setItem('trimix_active_brand_id', newBrandId);
  clearTransientPageFeedback();
  // Limpiar campos transitorios de la página anterior para evitar mezclas visuales
  ['customTopicInput', 'contentCustomPrompt', 'reelCustomPrompt', 'mName', 'mWeb', 'mWa', 'anSource', 'anWa'].forEach((id) => {
    if ($(id)) $(id).value = '';
  });
  await refreshSessionAndBrands();
}

$('btnUseAiAuto')?.addEventListener('click', () => saveBrandStyleSelection('ai-auto'));
$('customTopicInput')?.addEventListener('input', updateLaunchSummary);
$('productFocusSelect')?.addEventListener('change', updateLaunchSummary);
['radioModeAuto', 'radioModeCustom', 'radioScopeAll', 'radioScopePerDay'].forEach((id) => {
  $(id)?.addEventListener('change', syncTopicModePanels);
});
['chkAnalyzeWeb', 'chkAnalyzePdf'].forEach((id) => {
  $(id)?.addEventListener('change', () => {
    syncAnalysisSourcePanels();
    persistAnalysisSourceOptions();
  });
});
$('chkTemplateRotation')?.addEventListener('change', () => {
  const b = getActiveBrandObj();
  const enabled = Boolean($('chkTemplateRotation').checked);
  const existing = Array.isArray(b?.templateRotation?.templateIds) ? b.templateRotation.templateIds : [];
  const seed = existing.length ? existing : (b?.storyTemplateId && b.storyTemplateId !== 'ai-auto' ? [b.storyTemplateId] : []);
  persistTemplateRotation({ enabled, templateIds: seed });
});
$('btnRotSelectVisible')?.addEventListener('click', () => {
  const b = getActiveBrandObj();
  const existing = new Set(Array.isArray(b?.templateRotation?.templateIds) ? b.templateRotation.templateIds : []);
  const visible = activeTplCategory === 'all' ? myTemplates : myTemplates.filter((t) => t.category === activeTplCategory);
  visible.forEach((t) => existing.add(t.id));
  persistTemplateRotation({ enabled: true, templateIds: [...existing] });
});
$('btnRotSelectAll')?.addEventListener('click', () => {
  persistTemplateRotation({ enabled: true, templateIds: myTemplates.map((t) => t.id) });
});
$('btnRotClear')?.addEventListener('click', () => {
  persistTemplateRotation({ enabled: true, templateIds: [] });
});

$('chkReelRotation')?.addEventListener('change', () => {
  const b = getActiveBrandObj();
  const enabled = Boolean($('chkReelRotation').checked);
  const existing = Array.isArray(b?.reelConfig?.rotation?.styles) ? b.reelConfig.rotation.styles : [];
  const seed = existing.length ? existing : [b?.reelConfig?.style || 'flyer_sync'];
  persistReelConfig(null, true, { enabled, styles: seed });
});
$('btnReelRotAll')?.addEventListener('click', () => {
  persistReelConfig(null, true, { enabled: true, styles: reelStyleOptions.map((o) => o.id) });
});
$('btnReelRotClear')?.addEventListener('click', () => {
  persistReelConfig(null, true, { enabled: true, styles: [] });
});

$('btnSaveReelConfig')?.addEventListener('click', () => persistReelConfig(null, true));
$('reelStyleSelect')?.addEventListener('change', () => persistReelConfig($('reelStyleSelect').value, true));
['reelDurationSelect', 'reelPaceSelect', 'reelAudioSelect', 'chkReelCaptions', 'reelColorModeSelect', 'reelColorFillSelect', 'reelColorFreqSelect'].forEach((id) => {
  $(id)?.addEventListener('change', () => persistReelConfig(null, true));
});

const ALL_TEXT_SLOTS_FALLBACK = [
  { id: 'brand', label: 'Nombre de marca / Encabezado' },
  { id: 'tag', label: 'Etiqueta / Categoría superior' },
  { id: 'title', label: 'Titular principal' },
  { id: 'accent', label: 'Subtítulo / Destacado' },
  { id: 'price', label: 'Precio / Chip de oferta' },
  { id: 'detail', label: 'Descripción / Texto principal' },
  { id: 'points', label: 'Puntos destacados / Pasos' },
  { id: 'bubble', label: 'Mensajes / Comparativa / Tarjetas' },
  { id: 'cta', label: 'Botón de acción (CTA)' },
  { id: 'footer', label: 'Pie / Sitio web / Contacto' }
];

let liveDesignFormat = 'story';
let liveDesignSeedSalt = 0;
let livePreviewTimer = null;
let lastLivePreviewUrl = '';

function fitLiveDesignIframeScale() {
  const vp = $('liveDesignViewport');
  const ifr = $('liveDesignIframe');
  if (!vp || !ifr) return;
  const vw = vp.clientWidth || 300;
  const scale = vw / 1080;
  ifr.style.transform = `scale(${scale})`;
}

window.addEventListener('resize', fitLiveDesignIframeScale);

function collectFlyerStyleConfigFromDom() {
  const b = getActiveBrandObj();
  const prevTs = b?.flyerStyleConfig?.textSizes || {};
  const textSizes = {
    brand: Number(prevTs.brand || 1.0),
    tag: Number(prevTs.tag || 1.0),
    title: Number(prevTs.title || 1.0),
    accent: Number(prevTs.accent || 1.0),
    price: Number(prevTs.price || 1.0),
    detail: Number(prevTs.detail || 1.0),
    points: Number(prevTs.points || 1.0),
    bubble: Number(prevTs.bubble || 1.0),
    cta: Number(prevTs.cta || 1.0),
    footer: Number(prevTs.footer || 1.0)
  };
  document.querySelectorAll('[data-text-slot-slider]').forEach((inp) => {
    const slotId = inp.dataset.textSlotSlider;
    if (slotId) textSizes[slotId] = Number(inp.value || 100) / 100;
  });
  let flyerGradColors = [];
  const rawFlyerFill = $('colorVariationFillSelect')?.value || 'gradient';
  const flyerFill = rawFlyerFill === 'solid' ? 'solid' : (rawFlyerFill === 'gradient_transparent' ? 'gradient_transparent' : 'gradient');
  if (flyerFill === 'gradient' && $('chkFlyerCustomGrad')?.checked) {
    const c1 = $('flyerGradColor1')?.value || '#1e1b4b';
    let c2 = $('flyerGradColor2')?.value || '#ec4899';
    if (c1.toLowerCase() === c2.toLowerCase()) c2 = '#ec4899';
    flyerGradColors = [c1, c2];
    if ($('chkFlyerGrad3')?.checked && $('flyerGradColor3')?.value) flyerGradColors.push($('flyerGradColor3').value);
  }
  return {
    logoVariant: $('flyerLogoVariant')?.value || 'auto',
    logoScale: Number($('flyerLogoScale')?.value || 100) / 100,
    fontScale: Number($('flyerFontScale')?.value || 100) / 100,
    textSizes,
    colorVariation: {
      mode: $('colorVariationModeSelect')?.value === 'random' ? 'random' : 'original',
      frequency: $('colorVariationFreqSelect')?.value === 'daily' ? 'daily' : 'per_piece',
      fillMode: flyerFill,
      applyToReel: $('chkColorApplyReel') ? Boolean($('chkColorApplyReel').checked) : true,
      gradientColors: flyerGradColors
    },
    productImageConfig: {
      posX: Math.max(8, Math.min(92, Number($('prodImgPosX')?.value || 50))),
      posY: Math.max(10, Math.min(88, Number($('prodImgPosY')?.value || 24))),
      sizePct: Math.max(16, Math.min(72, Number($('prodImgSizePct')?.value || 36))),
      frameMode: $('prodImgFrameModeSelect')?.value || 'framed',
      wrapMode: $('prodImgWrapModeSelect')?.value === 'front' ? 'front' : 'tight',
      borderWidth: Math.max(0, Math.min(24, Number($('prodImgBorderWidth')?.value || 6))),
      borderRadius: Math.max(0, Math.min(50, Number($('prodImgBorderRadius')?.value || 20))),
      borderColor: $('prodImgBorderColor')?.value || '#ffffff'
    }
  };
}

function syncProdPhotoControlsUi(b = null) {
  const brandObj = b || getActiveBrandObj();
  const prods = Array.isArray(brandObj?.products) ? brandObj.products : [];
  const hasPhotoProd = prods.find((p) => p?.imageUrl);
  const frameMode = $('prodImgFrameModeSelect')?.value || 'framed';
  if ($('prodImgBorderWidthWrap')) $('prodImgBorderWidthWrap').style.display = frameMode === 'framed' ? 'flex' : 'none';
  if ($('prodImgBorderColorWrap')) $('prodImgBorderColorWrap').style.display = frameMode === 'framed' ? 'flex' : 'none';
  if ($('prodImgBorderRadiusWrap')) $('prodImgBorderRadiusWrap').style.display = frameMode === 'feathered' ? 'none' : 'flex';
  if ($('btnRemoveActiveProdImg')) $('btnRemoveActiveProdImg').style.display = hasPhotoProd ? 'inline-flex' : 'none';
  if ($('prodPhotoSummaryBadge')) {
    const lbl = frameMode === 'feathered' ? 'Difuminado' : (frameMode === 'none' ? 'Sin marco' : `Marco ${$('prodImgBorderWidth')?.value || 6}px`);
    $('prodPhotoSummaryBadge').textContent = hasPhotoProd
      ? `X:${$('prodImgPosX')?.value || 50}% Y:${$('prodImgPosY')?.value || 24}% · ${lbl}`
      : 'Sin foto cargada · Opcional';
  }
  updateLivePhotoDragBoxPosition();
}

let photoDragModeActive = false;
function updateLivePhotoDragBoxPosition() {
  const ov = $('livePhotoDragOverlay');
  const box = $('livePhotoDragBox');
  if (!ov || !box) return;
  const brandObj = getActiveBrandObj();
  const hasPhoto = (brandObj?.products || []).some((p) => p?.imageUrl);
  ov.style.display = (photoDragModeActive && hasPhoto) ? 'block' : 'none';
  if (!photoDragModeActive || !hasPhoto) return;
  const posX = Math.max(8, Math.min(92, Number($('prodImgPosX')?.value || 50)));
  const posY = Math.max(10, Math.min(88, Number($('prodImgPosY')?.value || 24)));
  const sizePct = Math.max(16, Math.min(72, Number($('prodImgSizePct')?.value || 36)));
  box.style.left = `${posX}%`;
  box.style.top = `${posY}%`;
  box.style.width = `${sizePct}%`;
  box.style.height = liveDesignFormat === 'feed' ? `${sizePct}%` : `${Math.min(48, Math.round(sizePct * (1080 / 1920)))}%`;
}

function pushInstantLiveStyleToIframe() {
  const cfg = collectFlyerStyleConfigFromDom();
  updateLivePhotoDragBoxPosition();
  if (typeof updateFsPhotoOverlayBox === 'function') updateFsPhotoOverlayBox();
  const payload = {
    type: 'trimix-live-style',
    fontScale: cfg.fontScale,
    logoScale: cfg.logoScale,
    textSizes: cfg.textSizes,
    productImageConfig: cfg.productImageConfig
  };
  [$('liveDesignIframe'), $('fsDesignIframe')].forEach((ifr) => {
    if (!ifr || !ifr.contentWindow) return;
    try { ifr.contentWindow.postMessage(payload, '*'); } catch {}
  });
}

function buildLiveDesignPreviewUrl() {
  const b = getActiveBrandObj();
  const activeTplId = b?.storyTemplateId && b.storyTemplateId !== 'ai-auto' ? b.storyTemplateId : 'glass-pink';
  const cfg = collectFlyerStyleConfigFromDom();
  const params = new URLSearchParams({
    format: liveDesignFormat,
    brandId: activeBrandId || '',
    dayOffset: String(workingCalendarDay ? workingCalendarDay.dayOffset : 0),
    logoVariant: cfg.logoVariant,
    logoScale: String(cfg.logoScale),
    fontScale: String(cfg.fontScale),
    textSizes: JSON.stringify(cfg.textSizes),
    colorMode: cfg.colorVariation.mode,
    colorFreq: cfg.colorVariation.frequency,
    colorFill: cfg.colorVariation.fillMode,
    seedSalt: String(liveDesignSeedSalt),
    prodImgX: String(cfg.productImageConfig.posX),
    prodImgY: String(cfg.productImageConfig.posY),
    prodImgSizePct: String(cfg.productImageConfig.sizePct),
    prodImgFrameMode: cfg.productImageConfig.frameMode,
    prodImgWrapMode: cfg.productImageConfig.wrapMode,
    prodImgBorderWidth: String(cfg.productImageConfig.borderWidth),
    prodImgBorderRadius: String(cfg.productImageConfig.borderRadius),
    prodImgBorderColor: cfg.productImageConfig.borderColor
  });
  if (Array.isArray(cfg.colorVariation.gradientColors) && cfg.colorVariation.gradientColors.length >= 2) {
    params.set('gradColors', cfg.colorVariation.gradientColors.join(','));
  }
  if (authToken) params.set('token', authToken);
  return `${API_BASE}/api/templates/${encodeURIComponent(activeTplId)}/preview?${params.toString()}`;
}

function scheduleLiveDesignPreviewReload(force = false) {
  clearTimeout(livePreviewTimer);
  livePreviewTimer = setTimeout(() => {
    const ifr = $('liveDesignIframe');
    const vp = $('liveDesignViewport');
    if (!ifr || !vp) return;
    const b = getActiveBrandObj();
    const activeTplId = b?.storyTemplateId && b.storyTemplateId !== 'ai-auto' ? b.storyTemplateId : 'glass-pink';
    const tplObj = myTemplates.find((x) => x.id === activeTplId);
    if ($('liveDesignTitle')) $('liveDesignTitle').textContent = tplObj?.name || activeTplId;
    vp.classList.toggle('is-story', liveDesignFormat === 'story');
    vp.classList.toggle('is-feed', liveDesignFormat === 'feed');
    fitLiveDesignIframeScale();
    const nextUrl = buildLiveDesignPreviewUrl();
    if ($('liveDesignOpenLink')) $('liveDesignOpenLink').href = nextUrl;
    if (!force && nextUrl === lastLivePreviewUrl) return;
    lastLivePreviewUrl = nextUrl;
    if ($('liveDesignLoader')) $('liveDesignLoader').classList.add('visible');
    ifr.onload = () => {
      if ($('liveDesignLoader')) $('liveDesignLoader').classList.remove('visible');
      fitLiveDesignIframeScale();
    };
    ifr.src = nextUrl;
  }, force ? 40 : 220);
}

function renderDynamicTextSlotsForActiveTemplate(activeTplId, savedTextSizes = {}) {
  const container = $('dynamicTextSlotsGrid');
  if (!container) return;
  const tplObj = myTemplates.find((x) => x.id === activeTplId);
  const slots = Array.isArray(tplObj?.textSlots) && tplObj.textSlots.length
    ? tplObj.textSlots
    : ALL_TEXT_SLOTS_FALLBACK;
  if ($('accTextsCountBadge')) {
    $('accTextsCountBadge').textContent = `${slots.length} textos detectados · Opcional`;
  }
  if ($('tplSlotsHint')) {
    $('tplSlotsHint').textContent = `Plantilla "${tplObj?.name || activeTplId}": ${slots.length} bloques de texto editables en vivo.`;
  }
  container.innerHTML = slots.map((s) => {
    const pct = Math.round((Number(savedTextSizes?.[s.id]) || 1.0) * 100);
    return `
      <div class="field-clean">
        <label for="slotSlider_${escHtml(s.id)}">${escHtml(s.label)}: <strong id="slotVal_${escHtml(s.id)}">${pct}%</strong></label>
        <input id="slotSlider_${escHtml(s.id)}" type="range" min="55" max="185" step="5" value="${pct}" data-text-slot-slider="${escHtml(s.id)}" />
      </div>
    `;
  }).join('');

  container.querySelectorAll('[data-text-slot-slider]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const sid = inp.dataset.textSlotSlider;
      if ($(`slotVal_${sid}`)) $(`slotVal_${sid}`).textContent = `${inp.value}%`;
      pushInstantLiveStyleToIframe();
    });
    inp.addEventListener('change', () => {
      persistFlyerStyleConfig(false);
    });
  });
}

let flyerStyleSavePromise = Promise.resolve();
function persistFlyerStyleConfig(reloadPreview = true) {
  if (!activeBrandId) return Promise.resolve();
  const cfg = collectFlyerStyleConfigFromDom();
  const isRandColor = cfg.colorVariation.mode === 'random';
  const fillLbl = cfg.colorVariation.fillMode === 'solid'
    ? 'Color fijo'
    : (cfg.colorVariation.fillMode === 'gradient_transparent' ? 'Color → transparente' : 'Color → color');
  if ($('colorVariationFreqWrap')) $('colorVariationFreqWrap').style.display = isRandColor ? 'grid' : 'none';
  if ($('colorVariationExtraWrap')) $('colorVariationExtraWrap').style.display = isRandColor ? 'block' : 'none';
  if ($('btnShuffleLivePalette')) $('btnShuffleLivePalette').style.display = isRandColor ? 'inline-flex' : 'none';
  if ($('flyerGradientColorsWrap')) $('flyerGradientColorsWrap').style.display = cfg.colorVariation.fillMode === 'gradient' ? 'block' : 'none';
  if ($('flyerGradPickersRow')) $('flyerGradPickersRow').style.display = (cfg.colorVariation.fillMode === 'gradient' && $('chkFlyerCustomGrad')?.checked) ? 'flex' : 'none';
  if ($('flyerGradColor3')) $('flyerGradColor3').disabled = !$('chkFlyerGrad3')?.checked;
  if ($('colorVariationBadge')) {
    $('colorVariationBadge').textContent = !isRandColor
      ? `Original · ${fillLbl}`
      : (cfg.colorVariation.frequency === 'daily' ? `Random 1/día · ${fillLbl}` : `Random c/pieza · ${fillLbl}`);
    $('colorVariationBadge').className = `badge ${(isRandColor || cfg.colorVariation.fillMode === 'solid' || (cfg.colorVariation.gradientColors?.length >= 2)) ? 'ok' : ''}`;
  }
  if ($('flyerLogoScaleVal')) $('flyerLogoScaleVal').textContent = `${Math.round(cfg.logoScale * 100)}%`;
  if ($('flyerFontScaleVal')) $('flyerFontScaleVal').textContent = `${Math.round(cfg.fontScale * 100)}%`;
  syncProdPhotoControlsUi();
  const idx = brands.findIndex((x) => x.id === activeBrandId);
  if (idx >= 0) brands[idx] = { ...brands[idx], flyerStyleConfig: cfg };
  if (reloadPreview) {
    scheduleLiveDesignPreviewReload(true);
  } else {
    pushInstantLiveStyleToIframe();
  }
  const req = api('/api/brands', {
    method: 'POST',
    body: JSON.stringify({ id: activeBrandId, flyerStyleConfig: cfg })
  }).catch(() => {});
  flyerStyleSavePromise = req;
  return req;
}

['flyerLogoScale', 'flyerFontScale'].forEach((id) => {
  $(id)?.addEventListener('input', () => {
    if ($(`${id}Val`) && $(id)) $(`${id}Val`).textContent = `${$(id).value}%`;
    pushInstantLiveStyleToIframe();
  });
  $(id)?.addEventListener('change', () => persistFlyerStyleConfig(false));
});

[
  { id: 'prodImgPosX', suffix: '%' },
  { id: 'prodImgPosY', suffix: '%' },
  { id: 'prodImgSizePct', suffix: '%' },
  { id: 'prodImgBorderWidth', suffix: 'px' },
  { id: 'prodImgBorderRadius', suffix: '%' }
].forEach(({ id, suffix }) => {
  $(id)?.addEventListener('input', () => {
    if ($(`${id}Val`) && $(id)) $(`${id}Val`).textContent = `${$(id).value}${suffix}`;
    syncProdPhotoControlsUi();
    pushInstantLiveStyleToIframe();
  });
  $(id)?.addEventListener('change', () => persistFlyerStyleConfig(false));
});

$('prodImgFrameModeSelect')?.addEventListener('change', () => {
  syncProdPhotoControlsUi();
  persistFlyerStyleConfig(false);
});
$('prodImgWrapModeSelect')?.addEventListener('change', () => {
  syncProdPhotoControlsUi();
  persistFlyerStyleConfig(false);
});
$('prodImgBorderColor')?.addEventListener('input', () => pushInstantLiveStyleToIframe());
$('prodImgBorderColor')?.addEventListener('change', () => persistFlyerStyleConfig(false));

$('btnToggleDragPhoto')?.addEventListener('click', () => {
  photoDragModeActive = !photoDragModeActive;
  if ($('btnToggleDragPhoto')) {
    $('btnToggleDragPhoto').textContent = photoDragModeActive ? '✓ Terminar de arrastrar foto' : '✥ Mover arrastrando en la vista previa';
  }
  updateLivePhotoDragBoxPosition();
});

$('btnOpenMediaLibFromDesign')?.addEventListener('click', () => {
  if (typeof switchView === 'function') switchView('temas');
  const acc = $('accMediaLibrary');
  if (acc) {
    acc.open = true;
    setTimeout(() => acc.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
  }
  if (typeof loadMediaLibrary === 'function') loadMediaLibrary();
});

$('btnRemoveActiveProdImg')?.addEventListener('click', async () => {
  const b = getActiveBrandObj();
  const target = (b?.products || []).find((p) => p?.imageUrl);
  if (!b || !target) return;
  try {
    await api(`/api/brands/${encodeURIComponent(b.id)}/products/${encodeURIComponent(target.id)}/image`, { method: 'DELETE' });
    await refreshSessionAndBrands();
    syncProdPhotoControlsUi();
    scheduleLiveDesignPreviewReload(true);
  } catch {}
});

// Arrastre directo con puntero/dedo sobre la vista previa en tiempo real
(function initLivePhotoDrag() {
  const ov = $('livePhotoDragOverlay');
  if (!ov) return;
  let dragging = false;
  const moveToEvent = (ev) => {
    const rect = ov.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xPct = Math.max(8, Math.min(92, Math.round(((ev.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.max(10, Math.min(88, Math.round(((ev.clientY - rect.top) / rect.height) * 100)));
    if ($('prodImgPosX')) $('prodImgPosX').value = String(xPct);
    if ($('prodImgPosXVal')) $('prodImgPosXVal').textContent = `${xPct}%`;
    if ($('prodImgPosY')) $('prodImgPosY').value = String(yPct);
    if ($('prodImgPosYVal')) $('prodImgPosYVal').textContent = `${yPct}%`;
    syncProdPhotoControlsUi();
    pushInstantLiveStyleToIframe();
  };
  ov.addEventListener('pointerdown', (ev) => {
    dragging = true;
    ov.classList.add('is-dragging');
    ov.setPointerCapture?.(ev.pointerId);
    moveToEvent(ev);
  });
  ov.addEventListener('pointermove', (ev) => {
    if (!dragging) return;
    moveToEvent(ev);
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    ov.classList.remove('is-dragging');
    persistFlyerStyleConfig(false);
  };
  ov.addEventListener('pointerup', endDrag);
  ov.addEventListener('pointercancel', endDrag);
})();

[
  'flyerLogoVariant',
  'colorVariationModeSelect',
  'colorVariationFillSelect',
  'colorVariationFreqSelect',
  'chkColorApplyReel',
  'chkFlyerCustomGrad',
  'flyerGradColor1',
  'flyerGradColor2',
  'chkFlyerGrad3',
  'flyerGradColor3'
].forEach((id) => {
  $(id)?.addEventListener('change', () => persistFlyerStyleConfig(true));
});

[
  'chkReelCustomGrad',
  'reelGradColor1',
  'reelGradColor2',
  'chkReelGrad3',
  'reelGradColor3'
].forEach((id) => {
  $(id)?.addEventListener('change', () => persistReelConfig(null, true));
});

// ===== BIBLIOTECA DE IMÁGENES POR CARPETAS (NIVEL CUENTA) =====
let mediaLibraryState = { folders: [], images: [], totalImages: 0, unfiledCount: 0 };
let activeMediaFolderId = 'all';
let pendingMediaAssignProductId = '';

async function loadMediaLibrary() {
  if (!authToken) return;
  try {
    const res = await api(`/api/media-library?folderId=${encodeURIComponent(activeMediaFolderId)}`);
    mediaLibraryState = {
      folders: res.folders || [],
      images: res.images || [],
      totalImages: res.totalImages || 0,
      unfiledCount: res.unfiledCount || 0
    };
    renderMediaLibrary();
  } catch (err) {
    if ($('mediaLibMsg')) $('mediaLibMsg').textContent = err.message;
  }
}

function renderMediaLibrary() {
  const badge = $('mediaLibCountBadge');
  if (badge) {
    badge.textContent = `${mediaLibraryState.totalImages} imagen${mediaLibraryState.totalImages === 1 ? '' : 'es'} · ${mediaLibraryState.folders.length} carpeta${mediaLibraryState.folders.length === 1 ? '' : 's'}`;
  }
  const fBar = $('mediaLibFoldersBar');
  if (fBar) {
    const chips = [
      `<button type="button" class="media-folder-chip ${activeMediaFolderId === 'all' ? 'active' : ''}" data-ml-folder="all">Todas (${mediaLibraryState.totalImages})</button>`,
      `<button type="button" class="media-folder-chip ${activeMediaFolderId === 'unfiled' ? 'active' : ''}" data-ml-folder="unfiled">Sin carpeta (${mediaLibraryState.unfiledCount})</button>`,
      ...mediaLibraryState.folders.map((f) => `
        <span class="media-folder-chip ${activeMediaFolderId === f.id ? 'active' : ''}" data-ml-folder="${escHtml(f.id)}">
          📁 ${escHtml(f.name)} (${f.imageCount || 0})
          <span class="chip-del" data-ml-del-folder="${escHtml(f.id)}" title="Eliminar carpeta (conserva sus fotos)">✕</span>
        </span>
      `)
    ];
    fBar.innerHTML = chips.join('');
    fBar.querySelectorAll('[data-ml-folder]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        if (ev.target?.dataset?.mlDelFolder) return;
        activeMediaFolderId = el.dataset.mlFolder || 'all';
        loadMediaLibrary();
      });
    });
    fBar.querySelectorAll('[data-ml-del-folder]').forEach((del) => {
      del.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const fid = del.dataset.mlDelFolder;
        if (!fid || !confirm('¿Eliminar esta carpeta? Tus imágenes se conservarán en "Sin carpeta".')) return;
        try {
          await api(`/api/media-library/folders/${encodeURIComponent(fid)}`, { method: 'DELETE' });
          if (activeMediaFolderId === fid) activeMediaFolderId = 'all';
          await loadMediaLibrary();
        } catch (err) {
          if ($('mediaLibMsg')) $('mediaLibMsg').textContent = err.message;
        }
      });
    });
  }

  const grid = $('mediaLibGrid');
  if (!grid) return;
  const b = getActiveBrandObj();
  const prods = Array.isArray(b?.products) ? b.products : [];
  const targetProd = pendingMediaAssignProductId
    ? prods.find((p) => p.id === pendingMediaAssignProductId)
    : prods[0];

  if (!mediaLibraryState.images.length) {
    grid.innerHTML = '<p class="muted-sub" style="grid-column:1/-1;">Aún no hay imágenes en esta carpeta. Sube una arriba o desde cualquier producto.</p>';
    return;
  }

  grid.innerHTML = mediaLibraryState.images.map((img) => {
    const src = /^https?:/i.test(img.url) ? img.url : `${API_BASE}${img.url}`;
    const folderOpts = [
      `<option value="" ${!img.folderId ? 'selected' : ''}>Sin carpeta</option>`,
      ...mediaLibraryState.folders.map((f) => `<option value="${escHtml(f.id)}" ${img.folderId === f.id ? 'selected' : ''}>📁 ${escHtml(f.name)}</option>`)
    ].join('');
    return `
      <div class="media-lib-card">
        <img class="media-lib-thumb" src="${escHtml(src)}" alt="${escHtml(img.originalName || 'Imagen')}" loading="lazy" />
        <div class="media-lib-card-body">
          <span class="media-lib-name" title="${escHtml(img.originalName || '')}">${escHtml(img.originalName || 'Imagen')}</span>
          <select class="media-lib-move-sel" data-ml-move-img="${escHtml(img.id)}" title="Mover a carpeta">
            ${folderOpts}
          </select>
          <div class="media-lib-card-actions">
            ${targetProd ? `<button type="button" class="text-btn" data-ml-use-img="${escHtml(img.url)}" title="Asignar a ${escHtml(targetProd.name)}">Usar en "${escHtml(String(targetProd.name || 'producto').slice(0, 14))}"</button>` : ''}
            <button type="button" class="text-btn danger" data-ml-del-img="${escHtml(img.id)}">Borrar</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('[data-ml-move-img]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      try {
        await api(`/api/media-library/images/${encodeURIComponent(sel.dataset.mlMoveImg)}`, {
          method: 'PATCH',
          body: JSON.stringify({ folderId: sel.value || '' })
        });
        await loadMediaLibrary();
      } catch (err) {
        if ($('mediaLibMsg')) $('mediaLibMsg').textContent = err.message;
      }
    });
  });

  grid.querySelectorAll('[data-ml-use-img]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!activeBrandId || !targetProd) return;
      try {
        await api(`/api/brands/${encodeURIComponent(activeBrandId)}/products/${encodeURIComponent(targetProd.id)}/image`, {
          method: 'PUT',
          body: JSON.stringify({ imageUrl: btn.dataset.mlUseImg })
        });
        pendingMediaAssignProductId = '';
        if ($('mediaLibMsg')) $('mediaLibMsg').textContent = `Imagen asignada a "${targetProd.name}".`;
        await refreshSessionAndBrands();
        scheduleLiveDesignPreviewReload(true);
      } catch (err) {
        if ($('mediaLibMsg')) $('mediaLibMsg').textContent = err.message;
      }
    });
  });

  grid.querySelectorAll('[data-ml-del-img]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('¿Eliminar esta imagen de tu Biblioteca de cuenta?')) return;
      try {
        await api(`/api/media-library/images/${encodeURIComponent(btn.dataset.mlDelImg)}`, { method: 'DELETE' });
        await loadMediaLibrary();
      } catch (err) {
        if ($('mediaLibMsg')) $('mediaLibMsg').textContent = err.message;
      }
    });
  });
}

$('btnCreateMediaFolder')?.addEventListener('click', async () => {
  const name = $('mediaFolderNameInput')?.value?.trim() || '';
  if (!name) return;
  try {
    const res = await api('/api/media-library/folders', {
      method: 'POST',
      body: JSON.stringify({ name })
    });
    if ($('mediaFolderNameInput')) $('mediaFolderNameInput').value = '';
    if (res.folder?.id) activeMediaFolderId = res.folder.id;
    await loadMediaLibrary();
  } catch (err) {
    if ($('mediaLibMsg')) $('mediaLibMsg').textContent = err.message;
  }
});

$('mediaLibUploadInput')?.addEventListener('change', async () => {
  const file = $('mediaLibUploadInput')?.files?.[0];
  if (!file) return;
  if ($('mediaLibMsg')) $('mediaLibMsg').textContent = 'Subiendo imagen a tu Biblioteca...';
  try {
    const fd = new FormData();
    fd.append('image', file);
    if (activeMediaFolderId && activeMediaFolderId !== 'all' && activeMediaFolderId !== 'unfiled') {
      fd.append('folderId', activeMediaFolderId);
    }
    await api('/api/media-library/upload', { method: 'POST', body: fd });
    if ($('mediaLibUploadInput')) $('mediaLibUploadInput').value = '';
    if ($('mediaLibMsg')) $('mediaLibMsg').textContent = 'Imagen guardada en tu Biblioteca de cuenta.';
    await loadMediaLibrary();
  } catch (err) {
    if ($('mediaLibMsg')) $('mediaLibMsg').textContent = err.message;
  }
});

$('accMediaLibrary')?.addEventListener('toggle', () => {
  if ($('accMediaLibrary')?.open) loadMediaLibrary();
});

$('btnResetTextSizes')?.addEventListener('click', () => {
  if ($('flyerFontScale')) $('flyerFontScale').value = '100';
  if ($('flyerFontScaleVal')) $('flyerFontScaleVal').textContent = '100%';
  document.querySelectorAll('[data-text-slot-slider]').forEach((inp) => {
    inp.value = '100';
    const sid = inp.dataset.textSlotSlider;
    if ($(`slotVal_${sid}`)) $(`slotVal_${sid}`).textContent = '100%';
  });
  persistFlyerStyleConfig(true);
});

['btnLiveFmtStory', 'btnLiveFmtFeed'].forEach((id) => {
  $(id)?.addEventListener('click', () => {
    liveDesignFormat = $(id).dataset.liveFmt || 'story';
    $('btnLiveFmtStory')?.classList.toggle('active', liveDesignFormat === 'story');
    $('btnLiveFmtFeed')?.classList.toggle('active', liveDesignFormat === 'feed');
    scheduleLiveDesignPreviewReload(true);
  });
});

['btnShuffleLivePalette', 'btnPreviewNextPalette'].forEach((id) => {
  $(id)?.addEventListener('click', () => {
    liveDesignSeedSalt += 1;
    scheduleLiveDesignPreviewReload(true);
  });
});
$('dailyStoriesCountSelect')?.addEventListener('change', async () => {
  if (!activeBrandId) return;
  const cnt = Math.max(1, Math.min(20, Number($('dailyStoriesCountSelect').value || 1)));
  const idx = brands.findIndex((x) => x.id === activeBrandId);
  if (idx >= 0) brands[idx] = { ...brands[idx], dailyStoriesProductCount: cnt };
  await api('/api/brands', {
    method: 'POST',
    body: JSON.stringify({ id: activeBrandId, dailyStoriesProductCount: cnt })
  }).catch(() => {});
  copyDraftState = null;
  if ($('copyEditorPanel')?.open) {
    loadCopyDraftFromServer({ resetDirty: true });
  }
  updateLaunchSummary();
});
$('reelCustomPrompt')?.addEventListener('input', updateLaunchSummary);
document.querySelectorAll('[data-reel-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if ($('reelCustomPrompt')) {
      $('reelCustomPrompt').value = btn.dataset.reelPreset;
      persistReelConfig(null, true);
    }
  });
});

// =========================================================================
// SESIÓN Y MARCAS
// =========================================================================
async function refreshSessionAndBrands() {
  await Promise.all([
    analysisOptionsSavePromise.catch(() => {}),
    templateRotationSavePromise.catch(() => {}),
    reelConfigSavePromise.catch(() => {})
  ]);
  const [cfgRes, plansRes, me, brandsRes] = await Promise.all([
    api('/api/auth/config').catch(() => ({})),
    api('/api/plans').catch(() => ({ plans: [] })),
    api('/api/auth/me'),
    api('/api/brands')
  ]);
  authConfig = cfgRes || {};
  if (cfgRes?.aiEngine) aiEngineStatus = cfgRes.aiEngine;
  if (cfgRes?.androidAppVersion) {
    const verClean = String(cfgRes.androidAppVersion).split('+')[0];
    if ($('androidVersionBadge')) $('androidVersionBadge').textContent = `v${verClean} · App Nativa Android`;
    if ($('btnDlAndroid')) $('btnDlAndroid').href = `/descargar-android?src=web&v=${encodeURIComponent(cfgRes.androidAppVersion)}`;
  }
  plansList = plansRes.plans || [];
  currentUser = me.user;
  currentPlan = me.plan;
  brands = brandsRes.brands || [];
  if (!brands.some((b) => b.id === activeBrandId) && brands[0]) {
    activeBrandId = brands[0].id;
  }
  if (activeBrandId) localStorage.setItem('trimix_active_brand_id', activeBrandId);

  await loadMyTemplatesAndAngles(true, activeBrandId);
  await loadAccountPresetTemplates().catch(() => {});

  updateAiEngineUi();

  // Plan solo se muestra dentro de la página "Planes" y en el modal de cuenta
  const planLabel = currentPlan.isUnlimited ? 'Admin Ilimitado' : currentPlan.name;
  if ($('studioPlanChip')) $('studioPlanChip').textContent = planLabel;

  if ($('btnTopAccount')) $('btnTopAccount').textContent = me.isGuest ? 'Iniciar sesión' : currentUser.name.split(' ')[0];
  if ($('drawerUserName')) $('drawerUserName').textContent = me.isGuest ? 'Iniciar sesión' : currentUser.name;
  if ($('drawerUserEmail')) $('drawerUserEmail').textContent = me.isGuest ? 'Google, Apple o correo' : currentUser.email;
  const userAvatarSrc = (!me.isGuest && currentUser?.picture)
    ? (/^https?:/i.test(currentUser.picture) ? currentUser.picture : `${API_BASE}${currentUser.picture}`)
    : '';
  if ($('sidebarAvatar')) {
    if (userAvatarSrc) {
      $('sidebarAvatar').innerHTML = `<img src="${escHtml(userAvatarSrc)}" alt="Avatar" style="width:100%;height:100%;border-radius:50%;object-fit:cover;" />`;
    } else {
      $('sidebarAvatar').textContent = me.isGuest ? 'T' : (currentUser.name || 'U').trim().charAt(0).toUpperCase();
    }
  }
  if ($('accountAvatarImg')) {
    $('accountAvatarImg').src = userAvatarSrc || `${API_BASE}/assets/trimix-symbol.png`;
  }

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

  $('brandSelect').innerHTML = brands
    .map((b) => `<option value="${b.id}" ${b.id === activeBrandId ? 'selected' : ''}>${escHtml(b.name)}</option>`)
    .join('');

  const b = getActiveBrandObj();
  if (b) {
    const brandSwitched = lastRenderedBrandId !== b.id;
    lastRenderedBrandId = b.id;

    if ($('mName')) $('mName').value = (b.name && b.name !== 'Tu Marca Aquí') ? b.name : '';
    if ($('mWeb')) $('mWeb').value = (b.website && b.website !== 'tumarca.cl') ? b.website : '';
    if ($('mWa')) $('mWa').value = (b.whatsapp && b.whatsapp !== '+56 9 0000 0000') ? b.whatsapp : '';
    if ($('anSource')) $('anSource').value = b.analysisSourceUrl || ((b.website && b.website !== 'tumarca.cl') ? b.website : '');
    if ($('anWa')) $('anWa').value = (b.whatsapp && b.whatsapp !== '+56 9 0000 0000') ? b.whatsapp : '';
    if ($('chkAnalyzeWeb')) $('chkAnalyzeWeb').checked = b.analysisOptions?.useWeb !== false;
    if ($('chkAnalyzePdf')) $('chkAnalyzePdf').checked = b.analysisOptions?.usePdf !== false;
    syncAnalysisSourcePanels();
    const scEnabled = Boolean(b.schedule?.enabled);
    const rawScTime = String(b.schedule?.time || '11:00');
    const scHourNum = Math.max(5, Math.min(18, parseInt(rawScTime.split(':')[0] || '11', 10) || 11));
    const scTime = `${String(scHourNum).padStart(2, '0')}:00`;
    if ($('schedEnabled')) $('schedEnabled').value = String(scEnabled);
    if ($('schedTime')) $('schedTime').value = scTime;
    if ($('schedBrandTitle')) {
      $('schedBrandTitle').textContent = `Finalizar: publica ahora o inicia tu programación diaria · ${b.name || 'Esta página'}`;
    }
    if ($('schedStatusBadge')) {
      $('schedStatusBadge').textContent = scEnabled ? `Programación activa · ${scTime} hrs` : 'Modo manual';
      $('schedStatusBadge').className = `badge ${scEnabled ? 'ok' : ''}`;
    }
    if ($('btnStartSchedule')) {
      $('btnStartSchedule').textContent = scEnabled ? 'Actualizar hora programada' : 'Iniciar programación diaria';
    }
    if ($('btnPauseSchedule')) {
      $('btnPauseSchedule').style.display = scEnabled ? 'inline-flex' : 'none';
    }

    // Sincronizar canales seleccionados con los guardados para ESTA página
    const savedTargets = Array.isArray(b.schedule?.targets) && b.schedule.targets.length ? b.schedule.targets : ['instagram', 'facebook'];
    if ($('chkIg')) {
      $('chkIg').checked = savedTargets.includes('instagram');
      $('tile-ig')?.classList.toggle('on', $('chkIg').checked);
    }
    if ($('chkFb')) {
      $('chkFb').checked = savedTargets.includes('facebook');
      $('tile-fb')?.classList.toggle('on', $('chkFb').checked);
    }

    if ($('sidebarBrandMeta')) {
      const scTxt = b.schedule?.enabled ? `Auto ${b.schedule.time || '11:00'}` : 'Manual';
      const pCount = Array.isArray(b.products) ? b.products.length : 0;
      const dCount = Array.isArray(b.businessDocs) ? b.businessDocs.length : 0;
      $('sidebarBrandMeta').textContent = `${scTxt} · ${pCount} prod.${dCount ? ` · ${dCount} PDF` : ''}`;
    }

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
          const seenPg = new Set();
          const uniquePages = pages.filter((p) => {
            const pid = String(p?.id || '').trim();
            if (!pid || seenPg.has(pid)) return false;
            seenPg.add(pid);
            return true;
          });
          if (!uniquePages.length) {
            $('metaPagesList').innerHTML = '<p class="muted-sub">Esta cuenta no administra una Página de Facebook. Crea una Página de negocio para habilitar la publicación.</p>';
          } else {
            const metaGroups = groupByBusinessPortfolio(uniquePages, (p) => p.portfolioName || '');
            $('metaPagesList').innerHTML = `<div class="org-portfolio-stack">${metaGroups.map((grp) => {
              const countLabel = grp.items.length === 1 ? '1 página' : `${grp.items.length} páginas`;
              const leavesHtml = grp.items.map((p) => {
                const selected = p.id === c.facebook?.oauthPageId;
                const badge = p.statusCode === 'ready_both'
                  ? '<span class="badge ok">Facebook + Instagram</span>'
                  : p.statusCode === 'fb_only'
                    ? '<span class="badge warn">Solo Facebook</span>'
                    : '<span class="badge err">Sin permiso</span>';
                const igLabel = p.igUsername ? p.igUsername : 'Sin Instagram vinculado';
                return `
                  <div class="org-portfolio-leaf ${selected ? 'is-active' : ''}">
                    <button type="button" class="meta-page-btn ${selected ? 'selected' : ''}" data-page-id="${escHtml(p.id)}" data-page-name="${escHtml(p.name || '')}" data-portfolio-name="${escHtml(p.portfolioName || '')}" data-ig-username="${escHtml(p.igUsername || '')}">
                      <div>
                        <strong style="font-size:13.5px;color:var(--ink);">${escHtml(p.name)}</strong>
                        <div class="muted-sub" style="font-size:12px;">${escHtml(igLabel)}</div>
                      </div>
                      ${badge}
                    </button>
                  </div>
                `;
              }).join('');
              return `
                <details class="org-portfolio-branch" open>
                  <summary class="org-portfolio-root ${grp.isStandalone ? 'is-standalone' : ''}">
                    <span class="org-portfolio-icon">${grp.isStandalone ? STANDALONE_ICON_SVG : PORTFOLIO_ICON_SVG}</span>
                    <div class="org-portfolio-heading">
                      <span class="org-portfolio-kicker">${grp.isStandalone ? 'Sin portafolio asignado' : 'Portafolio comercial'}</span>
                      <strong class="org-portfolio-name">${escHtml(grp.name)}</strong>
                    </div>
                    <span class="org-portfolio-count">${escHtml(countLabel)}</span>
                    <span class="org-portfolio-chevron" aria-hidden="true">▾</span>
                  </summary>
                  <div class="org-portfolio-trunk">${leavesHtml}</div>
                </details>
              `;
            }).join('')}</div>`;
            $('metaPagesList').querySelectorAll('.meta-page-btn').forEach((btn) => {
              btn.addEventListener('click', async () => {
                const pageId = btn.dataset.pageId;
                const pageName = btn.dataset.pageName || '';
                const portfolioName = btn.dataset.portfolioName || '';
                const igUsername = btn.dataset.igUsername || '';
                if (!pageId || !activeBrandId) return;
                if ($('credsMsg')) $('credsMsg').textContent = 'Cambiando al espacio independiente de esta página y sincronizando su información...';
                try {
                  const res = await api(`/api/brands/${activeBrandId}/oauth/select-page`, { method: 'POST', body: JSON.stringify({ pageId }) });
                  const nextId = res?.switchedBrandId || res?.brand?.id || activeBrandId;
                  if (nextId && nextId !== activeBrandId) {
                    await switchActiveBrand(nextId);
                  } else {
                    await refreshSessionAndBrands();
                  }
                  const connectedName = res?.brand?.credentials?.facebook?.oauthPageName || res?.brand?.name || pageName;
                  const connectedPortfolio = res?.brand?.metaPortfolioName || res?.brand?.credentials?.facebook?.oauthPortfolioName || portfolioName;
                  const connectedIg = res?.brand?.credentials?.instagram?.oauthUsername || igUsername;
                  showPageConnectedCelebration({
                    pageName: connectedName,
                    portfolioName: connectedPortfolio,
                    igUsername: connectedIg
                  });
                  if ($('credsMsg')) {
                    $('credsMsg').textContent = res?.createdWorkspace
                      ? `Espacio independiente creado para "${connectedName || 'tu página'}". Su configuración no se mezcla con tus otras páginas.`
                      : `Trabajando ahora en "${connectedName || 'tu página'}" con su propia configuración separada.`;
                  }
                  setTimeout(() => { refreshSessionAndBrands().catch(() => {}); }, 4500);
                } catch (err) {
                  if ($('credsMsg')) $('credsMsg').textContent = err.message;
                }
              });
            });
          }
        }
      } else {
        $('metaPageSelectWrap').style.display = 'none';
      }
    }

    renderMultiPagesPanel();
    renderSavedLogoPanel(b);
    renderBrandPdfList(b);
    renderDeepProfileBox(b);
    renderContentAndTopicTab(b);
    renderMyTemplatesGallery();
    renderReelCustomizer(b);
    renderChatbotSection();
    if (activeView === 'anuncios') loadAdsSection();
    updateSidebarStepCompletion(b);
    updateLaunchSummary();
    if (brandSwitched || !tabSavedBrandSnapshots[b.id]) {
      captureTabSnapshotsForBrand(b);
    }
    if (brandSwitched || !currentJobId) {
      await loadActiveBrandJobs(b.id);
    }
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
    await switchActiveBrand(res.brand.id);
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
  const topicMode = getSelectedTopicMode();
  const customScope = getSelectedCustomScope();
  const customTopic = $('customTopicInput')?.value?.trim() || '';
  const dailyCustomTopics = collectPerDayPlannerFromDom();
  const dailyStoriesProductCount = Math.max(1, Math.min(20, Number($('dailyStoriesCountSelect')?.value || 1)));
  try {
    await api('/api/brands', {
      method: 'POST',
      body: JSON.stringify({
        id: activeBrandId,
        topicMode,
        dailyStoriesProductCount,
        customScope,
        customTopic,
        dailyCustomTopics,
        contentAngles: checked,
        contentCustomPrompt: $('contentCustomPrompt')?.value?.trim() || '',
        productPostDescription: $('topicProductDescInput')?.value?.trim() || ''
      })
    });
    $('contentStrategyMsg').textContent = topicMode === 'auto'
      ? (dailyStoriesProductCount > 1
        ? `Guardado: ${dailyStoriesProductCount} productos distintos cada día en Historias (Post Cuadrado y Reel destacan 1 producto).`
        : 'Modo automático guardado: tus productos rotarán día a día.')
      : customScope === 'per_day'
        ? 'Planificación diaria guardada para esta página.'
        : (customTopic ? `Tema diario guardado: "${customTopic}".` : 'Configuración guardada.');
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
  const newProdId = `manual-${Date.now()}`;
  const nextProds = [
    ...existing,
    {
      id: newProdId,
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
  await saveBrandProductOrder(nextProds);
  const imgFile = $('newProdImage')?.files?.[0];
  if (imgFile && activeBrandId) {
    const fd = new FormData();
    fd.append('image', imgFile);
    await api(`/api/brands/${encodeURIComponent(activeBrandId)}/products/${encodeURIComponent(newProdId)}/image`, {
      method: 'POST',
      body: fd
    }).catch(() => {});
    await refreshSessionAndBrands();
  }
  if ($('newProdName')) $('newProdName').value = '';
  if ($('newProdPrice')) $('newProdPrice').value = '';
  if ($('newProdDesc')) $('newProdDesc').value = '';
  if ($('newProdImage')) $('newProdImage').value = '';
});

$('btnAutoOrganizeCalendar')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  if ($('orderSaveMsg')) $('orderSaveMsg').textContent = 'Organizando automáticamente los temas y productos de tus PDFs día por día...';
  try {
    const res = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/auto-organize`, { method: 'POST' });
    const idx = brands.findIndex((x) => x.id === activeBrandId);
    if (idx >= 0 && res.brand) {
      brands[idx] = { ...res.brand, calendar: res.calendar || [] };
    }
    const fresh = getActiveBrandObj();
    renderContentAndTopicTab(fresh);
    renderDeepProfileBox(fresh);
    updateLaunchSummary();
    const themesTxt = Array.isArray(res.themes) && res.themes.length ? ` (${res.themes.length} temas intercalados)` : '';
    if ($('orderSaveMsg')) $('orderSaveMsg').textContent = `¡Calendario organizado! ${res.organizedCount || 0} productos distribuidos día a día${themesTxt}.`;
  } catch (err) {
    if ($('orderSaveMsg')) $('orderSaveMsg').textContent = err.message;
  }
});

$('btnResetOrderToday')?.addEventListener('click', async () => {
  const b = getActiveBrandObj();
  if (!b) return;
  await saveBrandProductOrder(b.products || [], { resetStartToday: true });
});

$('btnUploadBrandPdf')?.addEventListener('click', async () => {
  const files = [...($('brandPdfFile')?.files || [])];
  if (!files.length) {
    if ($('brandPdfMsg')) $('brandPdfMsg').textContent = 'Selecciona primero uno o varios archivos PDF (.pdf).';
    return;
  }
  $('btnUploadBrandPdf').disabled = true;
  try {
    await persistAnalysisSourceOptions();
    let totalExtracted = 0;
    let totalPages = 0;
    let lastRes = null;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if ($('brandPdfMsg')) {
        $('brandPdfMsg').textContent = `Leyendo a profundidad PDF ${i + 1}/${files.length} ("${file.name}") y organizando temas y calendario...`;
      }
      const fd = new FormData();
      fd.append('pdf', file);
      lastRes = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/pdf`, { method: 'POST', body: fd });
      totalExtracted += Number(lastRes?.doc?.productsCount || 0);
      totalPages += Number(lastRes?.doc?.numPages || 1);
    }
    if ($('brandPdfFile')) $('brandPdfFile').value = '';
    if ($('brandPdfMsg')) {
      const eng = formatAiEngineBadge(lastRes?.doc?.analysisEngine);
      const totalBrandProds = lastRes?.brand?.products?.length || totalExtracted;
      $('brandPdfMsg').textContent = files.length === 1
        ? `PDF "${lastRes.doc.fileName}" leído a profundidad (${eng} · ${totalPages} pág. · ${totalBrandProds} productos organizados por tema y día en tu calendario).`
        : `${files.length} PDFs leídos a profundidad (${totalPages} pág. en total · ${totalBrandProds} productos organizados automáticamente por tema y día en el Paso 3).`;
    }
    await refreshSessionAndBrands();
  } catch (err) {
    if ($('brandPdfMsg')) $('brandPdfMsg').textContent = err.message;
  } finally {
    $('btnUploadBrandPdf').disabled = false;
  }
});

$('mLogoFile')?.addEventListener('change', async () => {
  const f = $('mLogoFile')?.files?.[0];
  if (!f || !activeBrandId) return;
  if ($('brandMsg')) $('brandMsg').textContent = 'Guardando logo Light (Día) en esta página...';
  try {
    const fd = new FormData();
    fd.append('logo', f);
    fd.append('variant', 'light');
    await api(`/api/brands/${encodeURIComponent(activeBrandId)}/logo?variant=light`, { method: 'POST', body: fd });
    $('mLogoFile').value = '';
    if ($('brandMsg')) $('brandMsg').textContent = 'Logo Light (Día) guardado permanentemente en esta página.';
    await refreshSessionAndBrands();
  } catch (err) {
    if ($('brandMsg')) $('brandMsg').textContent = err.message;
  }
});

$('mLogoDarkFile')?.addEventListener('change', async () => {
  const f = $('mLogoDarkFile')?.files?.[0];
  if (!f || !activeBrandId) return;
  if ($('brandMsg')) $('brandMsg').textContent = 'Guardando logo Dark (Noche) en esta página...';
  try {
    const fd = new FormData();
    fd.append('logo', f);
    fd.append('variant', 'dark');
    await api(`/api/brands/${encodeURIComponent(activeBrandId)}/logo?variant=dark`, { method: 'POST', body: fd });
    $('mLogoDarkFile').value = '';
    if ($('brandMsg')) $('brandMsg').textContent = 'Logo Dark (Noche) guardado permanentemente en esta página.';
    await refreshSessionAndBrands();
  } catch (err) {
    if ($('brandMsg')) $('brandMsg').textContent = err.message;
  }
});

$('btnResetLogo')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  try {
    await api(`/api/brands/${encodeURIComponent(activeBrandId)}/logo?variant=light`, { method: 'DELETE' });
    if ($('brandMsg')) $('brandMsg').textContent = 'Logo Light quitado de esta página.';
    await refreshSessionAndBrands();
  } catch (err) {
    if ($('brandMsg')) $('brandMsg').textContent = err.message;
  }
});

$('btnResetLogoDark')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  try {
    await api(`/api/brands/${encodeURIComponent(activeBrandId)}/logo?variant=dark`, { method: 'DELETE' });
    if ($('brandMsg')) $('brandMsg').textContent = 'Logo Dark quitado de esta página.';
    await refreshSessionAndBrands();
  } catch (err) {
    if ($('brandMsg')) $('brandMsg').textContent = err.message;
  }
});

$('userAvatarFile')?.addEventListener('change', async () => {
  const f = $('userAvatarFile')?.files?.[0];
  if (!f) return;
  if ($('authMsg')) $('authMsg').textContent = 'Subiendo foto de perfil...';
  try {
    const fd = new FormData();
    fd.append('avatar', f);
    await api('/api/auth/avatar', { method: 'POST', body: fd });
    $('userAvatarFile').value = '';
    if ($('authMsg')) $('authMsg').textContent = 'Foto de perfil actualizada.';
    await refreshSessionAndBrands();
  } catch (err) {
    if ($('authMsg')) $('authMsg').textContent = err.message;
  }
});

$('btnTplPrev')?.addEventListener('click', () => {
  const track = $('tplGalleryGrid');
  if (!track) return;
  track.scrollBy({ left: -Math.max(266, Math.round(track.clientWidth * 0.75)), behavior: 'smooth' });
});
$('btnTplNext')?.addEventListener('click', () => {
  const track = $('tplGalleryGrid');
  if (!track) return;
  track.scrollBy({ left: Math.max(266, Math.round(track.clientWidth * 0.75)), behavior: 'smooth' });
});
$('tplGalleryGrid')?.addEventListener('scroll', updateTemplateCarouselButtons, { passive: true });
window.addEventListener('resize', updateTemplateCarouselButtons);

$('btnCreateCustomTpl')?.addEventListener('click', async () => {
  const file = $('customTplFile')?.files?.[0];
  if (!file) {
    $('customTplMsg').textContent = 'Selecciona primero una imagen de flyer de referencia (PNG, JPG o WEBP).';
    return;
  }
  $('btnCreateCustomTpl').disabled = true;
  let remSec = 18;
  const renderWait = () => {
    if ($('customTplMsg')) {
      $('customTplMsg').textContent = `Analizando tu diseño y convirtiéndolo 1-a-1 a plantilla editable... espera aprox. ${remSec}s`;
    }
  };
  renderWait();
  const waitTimer = setInterval(() => {
    remSec = Math.max(2, remSec - 1);
    renderWait();
  }, 1000);
  try {
    const fd = new FormData();
    fd.append('image', file);
    fd.append('brandId', activeBrandId);
    fd.append('name', $('customTplName')?.value?.trim() || file.name.replace(/\.[^.]+$/, ''));
    const res = await api('/api/templates/custom', { method: 'POST', body: fd });
    await loadMyTemplatesAndAngles(true, activeBrandId);
  await loadAccountPresetTemplates().catch(() => {});
    activeTplCategory = 'mis-templates';
    await saveBrandStyleSelection(res.template.id);
    renderMyTemplatesGallery({ scrollToActive: true });
    if ($('customTplName')) $('customTplName').value = '';
    if ($('customTplFile')) $('customTplFile').value = '';
    $('customTplMsg').textContent = `"${res.template.name}" convertido 1-a-1 y guardado en Mis Plantillas para esta página.`;
  } catch (err) {
    $('customTplMsg').textContent = err.message;
  } finally {
    clearInterval(waitTimer);
    $('btnCreateCustomTpl').disabled = false;
  }
});

$('brandSelect')?.addEventListener('change', (e) => {
  switchActiveBrand(e.target.value);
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

window.__trimixNativeAuthResult = async (payload) => {
  if (payload?.ok && payload.token) {
    authToken = String(payload.token);
    localStorage.setItem('trimix_token', authToken);
    if ($('authMsg')) $('authMsg').textContent = '';
    $('authModal')?.classList.remove('open');
    await refreshSessionAndBrands();
    return;
  }
  if ($('authMsg')) {
    $('authMsg').textContent = payload?.error || 'No se pudo completar el inicio de sesión.';
  }
};

$('btnGoogleAuth')?.addEventListener('click', () => {
  if (window.TrimixNativeAuth && typeof window.TrimixNativeAuth.postMessage === 'function') {
    if ($('authMsg')) $('authMsg').textContent = 'Abriendo inicio de sesión con Google...';
    window.TrimixNativeAuth.postMessage('google');
    return;
  }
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
  if (window.TrimixNativeAuth && typeof window.TrimixNativeAuth.postMessage === 'function') {
    if ($('authMsg')) $('authMsg').textContent = 'Conectando con Apple...';
    window.TrimixNativeAuth.postMessage('apple');
    return;
  }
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
    const label = data.pageName || data.accountLabel || data.platform || 'Tu página';
    const portfolio = data.portfolioName || data.summary?.facebook?.oauthPortfolioName || '';
    const igUser = data.igUsername || data.summary?.instagram?.oauthUsername || '';
    $('credsMsg').textContent = `${label} conectado. Leyendo perfil y productos de tu página...`;
    showPageConnectedCelebration({
      pageName: label,
      portfolioName: portfolio,
      igUsername: igUser
    });
    await refreshSessionAndBrands();
    setTimeout(() => { refreshSessionAndBrands().catch(() => {}); }, 4500);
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

// Analizar negocio con IA usando las fuentes elegidas (página web/redes, PDF, o ambas)
$('btnAnalyze')?.addEventListener('click', async () => {
  const useWeb = Boolean($('chkAnalyzeWeb')?.checked);
  const usePdf = Boolean($('chkAnalyzePdf')?.checked);
  if (!useWeb && !usePdf) {
    $('analyzeResult').textContent = 'Activa al menos una opción: analizar tu página o subir un PDF.';
    return;
  }

  $('btnAnalyze').disabled = true;
  try {
    await persistAnalysisSourceOptions();
    // 1) Si el usuario marcó PDF y seleccionó uno o varios archivos nuevos, subirlos y analizarlos primero para ESTA página
    const pendingPdfs = usePdf ? [...($('brandPdfFile')?.files || [])] : [];
    let pdfSummaryNote = '';
    if (pendingPdfs.length) {
      for (let i = 0; i < pendingPdfs.length; i++) {
        const pf = pendingPdfs[i];
        $('analyzeResult').textContent = `Analizando PDF ${i + 1}/${pendingPdfs.length} ("${pf.name}")...`;
        const fd = new FormData();
        fd.append('pdf', pf);
        const pdfRes = await api(`/api/brands/${encodeURIComponent(activeBrandId)}/pdf`, { method: 'POST', body: fd });
        pdfSummaryNote = `PDF "${pdfRes.doc.fileName}" guardado (${pdfRes.doc.productsCount} productos)`;
      }
      if ($('brandPdfFile')) $('brandPdfFile').value = '';
      if ($('brandPdfMsg')) $('brandPdfMsg').textContent = `${pendingPdfs.length} PDF(s) guardados exclusivamente en esta página.`;
    }

    // 2) Si marcó analizar su página (o tiene PDFs guardados), ejecutar el analizador consolidado
    const activeB = getActiveBrandObj();
    const hasSavedPdfs = Boolean(pendingPdfs.length || (Array.isArray(activeB?.businessDocs) && activeB.businessDocs.length));
    if (useWeb || hasSavedPdfs) {
      $('analyzeResult').textContent = useWeb
        ? 'Analizando tu página y consolidando tus productos con IA...'
        : 'Analizando la base de conocimiento PDF de esta página con IA...';
      const typedName = $('mName')?.value?.trim() || '';
      const typedSource = $('anSource')?.value?.trim() || $('mWeb')?.value?.trim() || '';
      const typedWa = $('anWa')?.value?.trim() || $('mWa')?.value?.trim() || '';
      const res = await api('/api/analyzer', {
        method: 'POST',
        body: JSON.stringify({
          brandId: activeBrandId,
          useWeb,
          usePdf,
          platform: $('anPlatform')?.value || 'instagram',
          sourceUrl: useWeb ? typedSource : '',
          handle: useWeb ? typedSource : '',
          businessName: (typedName && typedName !== 'Tu Marca Aquí') ? typedName : '',
          whatsapp: typedWa
        })
      });
      const prodsCount = Number(res.analyzed?.products?.length || 0);
      const aiUsed = res.analyzed?.deepProfile?.aiEngine === 'gemini_ai' || res.analyzed?.deepProfile?.aiEngine === 'openai_ai';
      $('analyzeResult').textContent = `¡Análisis completado${aiUsed ? ' con IA' : ''}! ${prodsCount} productos listos para esta página.`;
    } else if (!pdfSummaryNote) {
      $('analyzeResult').textContent = 'Selecciona un archivo PDF para subirlo a esta página.';
    }
    await refreshSessionAndBrands();
  } catch (err) {
    $('analyzeResult').textContent = err.message;
  } finally {
    $('btnAnalyze').disabled = false;
    syncAnalysisSourcePanels();
  }
});

// Identidad, enlaces y logo guardados exclusivamente en esta página
$('btnSaveBrand')?.addEventListener('click', async () => {
  try {
    await api('/api/brands', {
      method: 'POST',
      body: JSON.stringify({
        id: activeBrandId,
        name: $('mName')?.value?.trim() || '',
        website: $('mWeb')?.value?.trim() || '',
        whatsapp: $('mWa')?.value?.trim() || '',
        analysisSourceUrl: $('anSource')?.value?.trim() || $('mWeb')?.value?.trim() || '',
        analysisOptions: {
          useWeb: Boolean($('chkAnalyzeWeb')?.checked),
          usePdf: Boolean($('chkAnalyzePdf')?.checked)
        }
      })
    });
    const f = $('mLogoFile')?.files?.[0];
    if (f) {
      const fd = new FormData();
      fd.append('logo', f);
      await api(`/api/brands/${activeBrandId}/logo`, { method: 'POST', body: fd });
    }
    $('brandMsg').textContent = 'Identidad y datos guardados en esta página.';
    await refreshSessionAndBrands();
  } catch (err) {
    $('brandMsg').textContent = err.message;
  }
});

// Visor en detalle (Lightbox) para revisar cada flyer o video generado
function renderLightboxAt(idx) {
  if (!lightboxItems.length) return;
  const total = lightboxItems.length;
  lightboxIndex = ((idx % total) + total) % total;
  const item = lightboxItems[lightboxIndex];
  const stage = $('lbMediaStage');
  if ($('lbTitle')) $('lbTitle').textContent = item.title || 'Vista previa';
  if ($('lbMeta')) $('lbMeta').textContent = item.subtitle || item.badge || '';
  if ($('lbCounter')) $('lbCounter').textContent = `${lightboxIndex + 1} / ${total}`;
  if ($('lbDownloadBtn')) {
    $('lbDownloadBtn').href = item.url;
    $('lbDownloadBtn').setAttribute('download', item.fileName || 'trimix-flyer');
  }
  if ($('btnLbPrev')) $('btnLbPrev').disabled = total <= 1;
  if ($('btnLbNext')) $('btnLbNext').disabled = total <= 1;
  if (stage) {
    if (item.type === 'video') {
      stage.innerHTML = `<video controls autoplay playsinline src="${escHtml(item.url)}"></video>`;
    } else {
      stage.innerHTML = `<img src="${escHtml(item.url)}" alt="${escHtml(item.title || 'Flyer')}" />`;
    }
  }
}

function openMediaLightbox(index = 0) {
  if (!lightboxItems.length) return;
  renderLightboxAt(index);
  $('mediaLightboxModal')?.classList.add('open');
}

function closeMediaLightbox() {
  const modal = $('mediaLightboxModal');
  if (!modal) return;
  modal.classList.remove('open');
  const stage = $('lbMediaStage');
  if (stage) stage.innerHTML = '';
}

$('btnCloseLightbox')?.addEventListener('click', closeMediaLightbox);
$('btnLbPrev')?.addEventListener('click', () => renderLightboxAt(lightboxIndex - 1));
$('btnLbNext')?.addEventListener('click', () => renderLightboxAt(lightboxIndex + 1));
$('mediaLightboxModal')?.addEventListener('click', (e) => {
  if (e.target === $('mediaLightboxModal')) closeMediaLightbox();
});
document.addEventListener('keydown', (e) => {
  const modal = $('mediaLightboxModal');
  if (!modal?.classList.contains('open')) return;
  if (e.key === 'Escape') closeMediaLightbox();
  else if (e.key === 'ArrowLeft') renderLightboxAt(lightboxIndex - 1);
  else if (e.key === 'ArrowRight') renderLightboxAt(lightboxIndex + 1);
});

// Generación y publicación 3+1
function renderBatchPreviews(job, { scrollIntoView = false } = {}) {
  if (!job?.manifest) return;
  const m = job.manifest;
  if ($('captionPreviewWrap') && m.caption) {
    $('captionPreviewWrap').style.display = 'block';
    $('captionPreviewText').textContent = m.caption;
    if ($('captionProductBadge')) {
      const fp = m.featuredProduct;
      const fpLabel = fp ? formatProductWithPrice(fp) : '';
      $('captionProductBadge').textContent = fp?.isCustomTopic
        ? `${fpLabel}`
        : fp
          ? `${fpLabel}${fp.nextProductName ? ` · Próximo: ${fp.nextProductName}` : ''}`
          : '';
    }
  }

  const stamp = Date.now();
  const items = [];
  const totalStories = (m.stories || []).length || 3;
  for (const s of m.stories || []) {
    const palTag = s.colorPaletteName && s.colorPaletteName !== 'Original' ? ` · Paleta: ${s.colorPaletteName}` : '';
    items.push({
      type: 'image',
      badge: `Historia ${s.index}/${totalStories}`,
      title: `Historia ${s.index}/${totalStories} · ${s.title || 'Flyer 9:16'}`,
      subtitle: `${s.productName ? `Producto: ${s.productName}${s.productPrice ? ` (${s.productPrice})` : ''} · ` : ''}Plantilla: ${s.templateName || 'Pro'}${palTag}`,
      fileName: s.fileName,
      url: `${API_BASE}/api/batches/${job.id}/${s.fileName}?t=${stamp}`
    });
  }
  if (m.feedFlyer) {
    const fPal = m.feedFlyer.colorPaletteName && m.feedFlyer.colorPaletteName !== 'Original' ? ` · Paleta: ${m.feedFlyer.colorPaletteName}` : '';
    items.push({
      type: 'image',
      badge: 'Post 1:1',
      title: `Post Cuadrado · ${m.feedFlyer.title || 'Publicación 1:1'}`,
      subtitle: `Formato cuadrado 1:1 · Plantilla: ${m.feedFlyer.templateName || 'Pro'}${fPal}`,
      fileName: m.feedFlyer.fileName,
      url: `${API_BASE}/api/batches/${job.id}/${m.feedFlyer.fileName}?t=${stamp}`
    });
  }
  if (m.feedReel) {
    items.push({
      type: 'video',
      badge: 'Reel MP4',
      title: 'Video Reel MP4',
      subtitle: 'Video vertical animado para Reels',
      fileName: m.feedReel.fileName,
      url: `${API_BASE}/api/batches/${job.id}/${m.feedReel.fileName}?t=${stamp}`
    });
  }

  lightboxItems = items;
  const gallerySec = $('previewGallerySection');
  if (gallerySec) gallerySec.style.display = items.length ? 'block' : 'none';
  if ($('previewCountBadge')) {
    $('previewCountBadge').textContent = `${items.length} contenido${items.length === 1 ? '' : 's'} listo${items.length === 1 ? '' : 's'}`;
  }
  if ($('previewGalleryTitle')) {
    const prodLabel = m.featuredProduct ? formatProductWithPrice(m.featuredProduct) : '';
    $('previewGalleryTitle').textContent = prodLabel ? `Vistas previas · ${prodLabel}` : 'Vistas previas generadas';
  }

  const grid = $('previewGrid');
  if (grid) {
    grid.innerHTML = items.map((item, idx) => `
      <div class="media-card clickable" role="button" tabindex="0" data-lb-idx="${idx}" title="Haz clic para ver en detalle">
        <div class="media-thumb-wrap">
          <span class="media-badge-pill">${escHtml(item.badge)}</span>
          ${item.type === 'video'
            ? `<video muted playsinline preload="metadata" src="${escHtml(item.url)}"></video>`
            : `<img src="${escHtml(item.url)}" alt="${escHtml(item.title)}" loading="lazy" />`}
          <span class="media-zoom-hint">Ver en detalle</span>
        </div>
        <span class="media-card-caption">${escHtml(item.title)}</span>
      </div>
    `).join('');

    grid.querySelectorAll('[data-lb-idx]').forEach((card) => {
      const idx = Number(card.dataset.lbIdx);
      card.addEventListener('click', () => openMediaLightbox(idx));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openMediaLightbox(idx);
        }
      });
    });
  }

  if (scrollIntoView && gallerySec && items.length) {
    gallerySec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function setLaunchButtonsDisabled(disabled) {
  if ($('btnPreview')) $('btnPreview').disabled = disabled;
  if ($('btnPublish')) $('btnPublish').disabled = disabled;
  if ($('btnPublishFinal')) $('btnPublishFinal').disabled = disabled;
}

async function pollJob(jobId) {
  clearTimeout(pollTimer);
  try {
    const { job } = await api(`/api/jobs/${jobId}`);
    const isRunning = job.status === 'running' || job.status === 'waiting_2fa';
    const cardState = job.status === 'completed'
      ? 'done'
      : job.status === 'completed_with_warnings'
        ? 'warning'
        : job.status === 'failed'
          ? 'failed'
          : 'running';

    updateVisualProgressCard({
      state: cardState,
      progress: job.progress ?? (isRunning ? 40 : 100),
      mode: job.mode || 'preview',
      stage: job.stage || '',
      title: job.stageTitle || (cardState === 'done'
        ? (job.mode === 'publish' ? '¡Publicado con éxito!' : '¡Tus flyers se crearon con éxito!')
        : cardState === 'failed'
          ? 'No se pudo completar el proceso'
          : (job.mode === 'publish' ? 'Creando y publicando tus flyers...' : 'Creando tus flyers...')),
      detail: job.stageDetail || job.errorFriendly || 'Procesando tu lote en alta definición...'
    });

    if (isRunning) {
      startOrSyncEtaCountdown({
        etaSeconds: job.etaSeconds ?? 24,
        startedAtMs: job.startedAtMs
      });
    } else {
      stopEtaCountdown({
        showCompletedElapsed: cardState === 'done' || cardState === 'warning',
        elapsedSec: job.elapsedSec
      });
    }

    if (job.manifest) renderBatchPreviews(job, { scrollIntoView: !isRunning });
    $('twoFaModal').classList.toggle('open', job.status === 'waiting_2fa');
    if (isRunning) {
      pollTimer = setTimeout(() => pollJob(jobId), 1500);
    } else {
      setLaunchButtonsDisabled(false);
      await loadActiveBrandJobs(activeBrandId);
    }
  } catch {
    stopEtaCountdown();
    setLaunchButtonsDisabled(false);
  }
}

async function launchJob(mode) {
  const targets = selectedChannels();
  const topicMode = getSelectedTopicMode();
  const customScope = getSelectedCustomScope();
  const customTopic = $('customTopicInput')?.value?.trim() || '';
  const dailyCustomTopics = collectPerDayPlannerFromDom();
  const focusVal = $('productFocusSelect')?.value;
  const productIndex = (topicMode === 'auto' && focusVal && focusVal !== 'auto' && !Number.isNaN(Number(focusVal))) ? Number(focusVal) : null;
  const bActive = getActiveBrandObj();
  const activeReelStyle = bActive?.reelConfig?.style || 'flyer_sync';
  const initialEstSec = (activeReelStyle === 'cinema_3d' ? 48 : 32) + (mode === 'publish' ? 15 : 0);

  setLaunchButtonsDisabled(true);
  stopEtaCountdown();
  startOrSyncEtaCountdown({ etaSeconds: initialEstSec, startedAtMs: Date.now() });
  updateVisualProgressCard({
    state: 'running',
    progress: 10,
    mode,
    stage: 'preparing',
    title: mode === 'publish' ? 'Preparando creación y publicación...' : 'Creando tus flyers...',
    detail: 'Adaptando el mensaje, los precios y el diseño visual de tu página.'
  });

  try {
    // Auto-guardar cambios pendientes de Paso 2 (Identidad/links) y Paso 3 (Modo/tema/enfoque) para ESTA página
    const b = getActiveBrandObj();
    if (b) {
      const mNameVal = $('mName')?.value?.trim() || '';
      const mWebVal = $('mWeb')?.value?.trim() || '';
      const mWaVal = $('mWa')?.value?.trim() || '';
      const anSourceVal = $('anSource')?.value?.trim() || '';
      const promptVal = $('contentCustomPrompt')?.value?.trim() || '';
      const checkedAngles = [...document.querySelectorAll('#contentAnglesGrid input[type="checkbox"]:checked')].map((i) => i.value);
      const patch = {
        topicMode,
        dailyStoriesProductCount: Math.max(1, Math.min(20, Number($('dailyStoriesCountSelect')?.value || b.dailyStoriesProductCount || 1))),
        customScope,
        customTopic,
        dailyCustomTopics,
        analysisSourceUrl: anSourceVal || b.analysisSourceUrl || '',
        analysisOptions: {
          useWeb: Boolean($('chkAnalyzeWeb')?.checked),
          usePdf: Boolean($('chkAnalyzePdf')?.checked)
        },
        reelConfig: collectReelConfigFromDom()
      };
      if (mNameVal && mNameVal !== b.name) patch.name = mNameVal;
      if (mWebVal !== (b.website || '')) patch.website = mWebVal;
      if (mWaVal !== (b.whatsapp || '')) patch.whatsapp = mWaVal;
      if (promptVal !== (b.contentCustomPrompt || '')) patch.contentCustomPrompt = promptVal;
      if (checkedAngles.length) patch.contentAngles = checkedAngles;
      await api('/api/brands', { method: 'POST', body: JSON.stringify({ id: activeBrandId, ...patch }) }).catch(() => {});
    }

    const pm = collectPublishMatrixFromDom();
    const effectiveTargets = [
      ...(pm.instagram?.enabled ? ['instagram'] : []),
      ...(pm.facebook?.enabled ? ['facebook'] : [])
    ];
    const { job } = await api('/api/jobs/run', {
      method: 'POST',
      body: JSON.stringify({
        brandId: activeBrandId,
        mode,
        targets: effectiveTargets.length ? effectiveTargets : targets,
        publishMatrix: pm,
        dayOffset: workingCalendarDay ? workingCalendarDay.dayOffset : 0,
        ...(topicMode === 'custom' && customScope === 'all_days' && customTopic ? { customTopic } : {}),
        ...(productIndex !== null ? { productIndex } : {}),
        ...(copyDraftDirty && copyDraftState ? { customCopy: copyDraftState } : {})
      })
    });
    currentJobId = job.id;
    startOrSyncEtaCountdown({
      etaSeconds: job.etaSeconds ?? initialEstSec,
      startedAtMs: job.startedAtMs
    });
    pollJob(job.id);
  } catch (err) {
    stopEtaCountdown();
    updateVisualProgressCard({
      state: 'failed',
      progress: 100,
      mode,
      title: mode === 'publish' ? 'No se pudo iniciar la publicación' : 'No se pudieron crear los flyers',
      detail: err.message
    });
    setLaunchButtonsDisabled(false);
    if (err.recommendedPlan) {
      navigateTo('planes');
    }
  }
}

$('btnPreview')?.addEventListener('click', () => launchJob('preview'));
$('btnPublish')?.addEventListener('click', () => launchJob('publish'));
$('btnPublishFinal')?.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
  launchJob('publish');
});

$('btnCopyCaption')?.addEventListener('click', async () => {
  const txt = $('captionPreviewText')?.textContent || '';
  if (!txt) return;
  try {
    await navigator.clipboard.writeText(txt);
    $('btnCopyCaption').textContent = 'Copiado';
    setTimeout(() => { $('btnCopyCaption').textContent = 'Copiar texto'; }, 1800);
  } catch {}
});

// =========================================================================
// EDITOR AVANZADO DE TEXTOS PRE-GENERACIÓN (1-20 HISTORIAS + POST + REEL + CAPTION
// + PLANTILLAS GUARDABLES A NIVEL DE CUENTA + TONOS + PROPAGACIÓN INLINE)
// =========================================================================
let copyDraftState = null;
let copyDraftDirty = false;
let copyDraftTab = 'story1';
let copyDraftBrandId = '';
let accountCopyTemplates = [];

function markCopyDraftDirty(msg = '') {
  copyDraftDirty = true;
  if ($('copyEditorStatus')) {
    $('copyEditorStatus').textContent = msg || 'Textos personalizados activos: se usarán exactamente tus textos al generar.';
  }
}

function renderCopyTemplateDropdown() {
  const sel = $('copyTemplateSelect');
  if (!sel) return;
  const prev = sel.value || '';
  sel.innerHTML = [
    '<option value="">Selecciona una plantilla guardada...</option>',
    ...accountCopyTemplates.map((t) => {
      const meta = [
        t.tone ? `tono ${t.tone}` : '',
        t.storiesCount ? `${t.storiesCount} hist.` : ''
      ].filter(Boolean).join(' · ');
      return `<option value="${escHtml(t.id)}">${escHtml(t.name)}${meta ? ` (${escHtml(meta)})` : ''}</option>`;
    })
  ].join('');
  if (prev && accountCopyTemplates.some((t) => t.id === prev)) sel.value = prev;
  const hasSel = Boolean(sel.value);
  if ($('btnOverwriteCopyTemplate')) $('btnOverwriteCopyTemplate').style.display = hasSel ? 'inline-flex' : 'none';
  if ($('btnRenameCopyTemplate')) $('btnRenameCopyTemplate').style.display = hasSel ? 'inline-flex' : 'none';
  if ($('btnDeleteCopyTemplate')) $('btnDeleteCopyTemplate').style.display = hasSel ? 'inline-flex' : 'none';
}

async function loadAccountCopyTemplates() {
  try {
    const res = await api('/api/copy-templates');
    accountCopyTemplates = Array.isArray(res.templates) ? res.templates : [];
    renderCopyTemplateDropdown();
  } catch {}
}

function renderCopyEditorTabs() {
  const tabsWrap = $('copyEditorTabs');
  if (!tabsWrap) return;
  const stories = Array.isArray(copyDraftState?.stories) && copyDraftState.stories.length
    ? copyDraftState.stories
    : [{ index: 1 }, { index: 2 }, { index: 3 }];
  const validIds = new Set([...stories.map((_, i) => `story${i + 1}`), 'feed', 'reel', 'caption']);
  if (!validIds.has(copyDraftTab)) copyDraftTab = 'story1';

  const storyButtons = stories.map((st, i) => {
    const id = `story${i + 1}`;
    const shortProd = st?.productName && stories.length > 3 ? ` · ${st.productName.slice(0, 14)}` : '';
    return `<button type="button" class="copy-tab ${copyDraftTab === id ? 'active' : ''}" data-copy-tab="${id}">Historia ${i + 1}${escHtml(shortProd)}</button>`;
  }).join('');

  tabsWrap.innerHTML = `
    ${storyButtons}
    <button type="button" class="copy-tab ${copyDraftTab === 'feed' ? 'active' : ''}" data-copy-tab="feed">Post Cuadrado</button>
    <button type="button" class="copy-tab ${copyDraftTab === 'reel' ? 'active' : ''}" data-copy-tab="reel">Video Reel</button>
    <button type="button" class="copy-tab ${copyDraftTab === 'caption' ? 'active' : ''}" data-copy-tab="caption">Descripción</button>
  `;
}

function propagateSingleFieldToAllFlyers({ field = '', cardIdx = null, cfield = '', value = '' }) {
  if (!copyDraftState) return;
  const stories = Array.isArray(copyDraftState.stories) ? copyDraftState.stories : [];
  const allTargets = [...stories, ...(copyDraftState.feed ? [copyDraftState.feed] : [])];

  for (const t of allTargets) {
    if (!t || typeof t !== 'object') continue;
    if (cardIdx !== null && cfield) {
      if (!Array.isArray(t.cards)) t.cards = [];
      while (t.cards.length <= cardIdx) t.cards.push({ title: '', desc: '' });
      t.cards[cardIdx][cfield] = value;
    } else if (field) {
      t[field] = value;
    }
  }
  if (copyDraftState.reel && field === 'ctaLabel') {
    copyDraftState.reel.ctaLabel = value;
  }
  if (copyDraftState.reel && Array.isArray(copyDraftState.reel.scenes)) {
    if (field === 'headline') copyDraftState.reel.scenes.forEach((sc) => { sc.headline = value; });
    if (field === 'detailDescription') copyDraftState.reel.scenes.forEach((sc) => { sc.body = value; });
  }
  markCopyDraftDirty(`Campo copiado a los demás flyers (${allTargets.length} piezas actualizadas).`);
}

function getActiveFlyerSlotObj() {
  if (!copyDraftState) return null;
  if (copyDraftTab === 'feed') return copyDraftState.feed || null;
  if (copyDraftTab.startsWith('story')) {
    const idx = Number(copyDraftTab.replace('story', '')) - 1;
    return copyDraftState.stories?.[idx] || copyDraftState.stories?.[0] || null;
  }
  return copyDraftState.stories?.[0] || copyDraftState.feed || null;
}

function cloneFlyerTextsInto(source, dest) {
  if (!source || !dest) return;
  dest.tag = source.tag || '';
  dest.headline = source.headline || '';
  dest.accent = source.accent || '';
  dest.detailDescription = source.detailDescription || '';
  dest.ctaLabel = source.ctaLabel || '';
  dest.cards = (Array.isArray(source.cards) ? source.cards : []).map((c) => ({
    title: c?.title || '',
    desc: c?.desc || ''
  }));
}

function syncCurrentTextsToAllStories() {
  if (!copyDraftState) return;
  const src = getActiveFlyerSlotObj();
  if (!src) return;
  const stories = Array.isArray(copyDraftState.stories) ? copyDraftState.stories : [];
  for (const st of stories) cloneFlyerTextsInto(src, st);
  markCopyDraftDirty(`Mismos textos aplicados a las ${stories.length} Historias.`);
  renderCopyEditorFields();
}

function syncCurrentTextsToAllFiles() {
  if (!copyDraftState) return;
  const src = getActiveFlyerSlotObj();
  if (!src) return;
  const stories = Array.isArray(copyDraftState.stories) ? copyDraftState.stories : [];
  for (const st of stories) cloneFlyerTextsInto(src, st);
  if (copyDraftState.feed) cloneFlyerTextsInto(src, copyDraftState.feed);
  if (copyDraftState.reel && Array.isArray(copyDraftState.reel.scenes)) {
    copyDraftState.reel.scenes = copyDraftState.reel.scenes.map((sc, i) => ({
      ...sc,
      kicker: src.tag || sc.kicker,
      headline: i === 0 ? (src.headline || sc.headline) : (src.cards?.[i]?.title || src.accent || src.headline || sc.headline),
      body: i === 0 ? (src.detailDescription || sc.body) : (src.cards?.[i]?.desc || src.detailDescription || sc.body),
      captionText: i === 0 ? `${src.headline || ''} ${src.accent || ''}`.trim() : (src.cards?.[i]?.title || src.headline || sc.captionText)
    }));
    copyDraftState.reel.ctaLabel = src.ctaLabel || copyDraftState.reel.ctaLabel;
  }
  markCopyDraftDirty(`Mismos textos aplicados a todos los archivos (${stories.length} Historias + Post Cuadrado + Video Reel).`);
  renderCopyEditorFields();
}

function renderCopyEditorFields() {
  const wrap = $('copyEditorFields');
  if (!wrap) return;
  renderCopyEditorTabs();
  if (!copyDraftState) {
    wrap.innerHTML = '<p class="muted-sub">Pulsa "Recargar actuales" o "Llenado sugerido" para ver y editar los textos de cada pieza.</p>';
    return;
  }

  const propBtn = (attrs) => `<button type="button" class="btn-propagate-field" ${attrs} title="Escribir este mismo texto en los demás flyers">En todos</button>`;

  const renderFlyerFields = (slotObj, kind) => {
    const cards = Array.isArray(slotObj.cards) ? slotObj.cards : [];
    const prodBanner = slotObj.productName
      ? `<div class="muted-sub" style="margin-bottom:4px;"><strong>Producto en esta pieza:</strong> ${escHtml(slotObj.productName)}${slotObj.productPrice ? ` · ${escHtml(slotObj.productPrice)}` : ''}</div>`
      : '';
    return `
      ${prodBanner}
      <div class="copy-grid-2">
        <div class="field-clean">
          <label>Etiqueta superior</label>
          <div class="copy-field-row-inline">
            <input type="text" data-cf-kind="${kind}" data-cf-field="tag" value="${escHtml(slotObj.tag || '')}" />
            ${propBtn('data-prop-field="tag"')}
          </div>
        </div>
        <div class="field-clean">
          <label>Botón / Llamado a la acción (CTA)</label>
          <div class="copy-field-row-inline">
            <input type="text" data-cf-kind="${kind}" data-cf-field="ctaLabel" value="${escHtml(slotObj.ctaLabel || '')}" />
            ${propBtn('data-prop-field="ctaLabel"')}
          </div>
        </div>
      </div>
      <div class="copy-grid-2">
        <div class="field-clean">
          <label>Título principal</label>
          <div class="copy-field-row-inline">
            <input type="text" data-cf-kind="${kind}" data-cf-field="headline" value="${escHtml(slotObj.headline || '')}" />
            ${propBtn('data-prop-field="headline"')}
          </div>
        </div>
        <div class="field-clean">
          <label>Subtítulo / Acento destacado</label>
          <div class="copy-field-row-inline">
            <input type="text" data-cf-kind="${kind}" data-cf-field="accent" value="${escHtml(slotObj.accent || '')}" />
            ${propBtn('data-prop-field="accent"')}
          </div>
        </div>
      </div>
      <div class="field-clean">
        <label>Texto descriptivo del flyer</label>
        <div class="copy-field-row-inline">
          <textarea rows="2" data-cf-kind="${kind}" data-cf-field="detailDescription">${escHtml(slotObj.detailDescription || '')}</textarea>
          ${propBtn('data-prop-field="detailDescription"')}
        </div>
      </div>
      ${cards.length ? `
        <div class="copy-cards-sub">
          <span class="copy-cards-heading">Puntos destacados del flyer (puedes copiar cada campo a los demás flyers desde la misma línea)</span>
          ${cards.map((c, idx) => `
            <div class="copy-grid-2">
              <div class="field-clean">
                <label>Punto ${idx + 1} · Título</label>
                <div class="copy-field-row-inline">
                  <input type="text" data-cf-kind="${kind}" data-cf-card="${idx}" data-cf-cfield="title" value="${escHtml(c.title || '')}" />
                  ${propBtn(`data-prop-card="${idx}" data-prop-cfield="title"`)}
                </div>
              </div>
              <div class="field-clean">
                <label>Punto ${idx + 1} · Detalle</label>
                <div class="copy-field-row-inline">
                  <input type="text" data-cf-kind="${kind}" data-cf-card="${idx}" data-cf-cfield="desc" value="${escHtml(c.desc || '')}" />
                  ${propBtn(`data-prop-card="${idx}" data-prop-cfield="desc"`)}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}
    `;
  };

  if (copyDraftTab.startsWith('story')) {
    const idx = Number(copyDraftTab.replace('story', '')) - 1;
    const st = copyDraftState.stories?.[idx] || {};
    wrap.innerHTML = renderFlyerFields(st, copyDraftTab);
  } else if (copyDraftTab === 'feed') {
    wrap.innerHTML = renderFlyerFields(copyDraftState.feed || {}, 'feed');
  } else if (copyDraftTab === 'reel') {
    const reel = copyDraftState.reel || { scenes: [], ctaLabel: '', note: '' };
    const scenes = Array.isArray(reel.scenes) ? reel.scenes : [];
    wrap.innerHTML = `
      <div class="copy-reel-scenes">
        ${scenes.map((sc, idx) => `
          <div class="copy-reel-scene-card">
            <div class="copy-reel-scene-title">Escena ${idx + 1} del Video Reel</div>
            <div class="copy-grid-2">
              <div class="field-clean">
                <label>Etiqueta corta</label>
                <input type="text" data-cf-kind="reel" data-cf-scene="${idx}" data-cf-sfield="kicker" value="${escHtml(sc.kicker || '')}" />
              </div>
              <div class="field-clean">
                <label>Insignia / Precio</label>
                <input type="text" data-cf-kind="reel" data-cf-scene="${idx}" data-cf-sfield="badge" value="${escHtml(sc.badge || '')}" />
              </div>
            </div>
            <div class="field-clean">
              <label>Titular en pantalla</label>
              <input type="text" data-cf-kind="reel" data-cf-scene="${idx}" data-cf-sfield="headline" value="${escHtml(sc.headline || '')}" />
            </div>
            <div class="field-clean">
              <label>Texto de la escena</label>
              <textarea rows="2" data-cf-kind="reel" data-cf-scene="${idx}" data-cf-sfield="body">${escHtml(sc.body || '')}</textarea>
            </div>
            <div class="field-clean">
              <label>Subtítulo animado (palabras clave)</label>
              <input type="text" data-cf-kind="reel" data-cf-scene="${idx}" data-cf-sfield="captionText" value="${escHtml(sc.captionText || '')}" />
            </div>
          </div>
        `).join('')}
        <div class="copy-grid-2">
          <div class="field-clean">
            <label>Botón de cierre del Reel (CTA)</label>
            <input type="text" data-cf-kind="reel" data-cf-field="ctaLabel" value="${escHtml(reel.ctaLabel || '')}" />
          </div>
          <div class="field-clean">
            <label>Nota final opcional</label>
            <input type="text" data-cf-kind="reel" data-cf-field="note" value="${escHtml(reel.note || '')}" />
          </div>
        </div>
      </div>
    `;
  } else if (copyDraftTab === 'caption') {
    wrap.innerHTML = `
      <div class="field-clean">
        <label>Descripción / texto de la publicación en redes</label>
        <textarea rows="6" data-cf-kind="caption" data-cf-field="caption">${escHtml(copyDraftState.caption || '')}</textarea>
      </div>
    `;
  }

  wrap.querySelectorAll('input, textarea').forEach((el) => {
    el.addEventListener('input', () => {
      if (!copyDraftState) return;
      const kind = el.dataset.cfKind;
      if (kind === 'caption') {
        copyDraftState.caption = el.value;
      } else if (kind === 'reel') {
        if (el.dataset.cfScene !== undefined) {
          const si = Number(el.dataset.cfScene);
          if (copyDraftState.reel?.scenes?.[si]) {
            copyDraftState.reel.scenes[si][el.dataset.cfSfield] = el.value;
          }
        } else if (el.dataset.cfField) {
          copyDraftState.reel[el.dataset.cfField] = el.value;
        }
      } else {
        const target = kind === 'feed'
          ? copyDraftState.feed
          : copyDraftState.stories?.[Number(kind.replace('story', '')) - 1];
        if (target) {
          if (el.dataset.cfCard !== undefined) {
            const ci = Number(el.dataset.cfCard);
            if (target.cards?.[ci]) target.cards[ci][el.dataset.cfCfield] = el.value;
          } else if (el.dataset.cfField) {
            target[el.dataset.cfField] = el.value;
          }
        }
      }
      markCopyDraftDirty();
    });
  });

  // Botón inline "En todos" en la misma línea de cada campo de texto
  wrap.querySelectorAll('.btn-propagate-field').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = btn.closest('.copy-field-row-inline');
      const input = row?.querySelector('input, textarea');
      if (!input) return;
      const field = btn.dataset.propField || '';
      const cardIdx = btn.dataset.propCard !== undefined ? Number(btn.dataset.propCard) : null;
      const cfield = btn.dataset.propCfield || '';
      propagateSingleFieldToAllFlyers({ field, cardIdx, cfield, value: input.value });
      btn.classList.add('copied');
      btn.textContent = '✓ Copiado';
      setTimeout(() => {
        btn.classList.remove('copied');
        btn.textContent = 'En todos';
      }, 1400);
    });
  });
}

async function loadCopyDraftFromServer({ resetDirty = true } = {}) {
  if (!activeBrandId) return;
  if ($('copyEditorStatus')) $('copyEditorStatus').textContent = 'Cargando los textos que tendrán tus flyers y Video Reel...';
  try {
    const topicMode = $('radioModeCustom')?.checked ? 'custom' : 'auto';
    const customScope = $('radioScopePerDay')?.checked ? 'per_day' : 'all_days';
    const customTopic = topicMode === 'custom' && customScope === 'all_days'
      ? ($('customTopicInput')?.value?.trim() || '')
      : '';
    const focusVal = $('productFocusSelect')?.value;
    const productIndex = (topicMode === 'auto' && focusVal && focusVal !== 'auto') ? Number(focusVal) : null;
    const dailyStoriesProductCount = Math.max(1, Math.min(20, Number($('dailyStoriesCountSelect')?.value || 1)));
    const [res] = await Promise.all([
      api('/api/jobs/preview-copy', {
        method: 'POST',
        body: JSON.stringify({
          brandId: activeBrandId,
          dailyStoriesProductCount,
          ...(customTopic ? { customTopic } : {}),
          ...(productIndex !== null ? { productIndex } : {})
        })
      }),
      loadAccountCopyTemplates()
    ]);
    copyDraftState = res.draft;
    copyDraftBrandId = activeBrandId;
    if (resetDirty) copyDraftDirty = false;
    const prodLabel = res.draft?.featuredProduct?.name || 'tu tema actual';
    const stCount = Array.isArray(res.draft?.stories) ? res.draft.stories.length : 3;
    if ($('copyEditorStatus')) {
      $('copyEditorStatus').textContent = `Textos cargados (${stCount} Historias + Post Cuadrado + Reel) para "${prodLabel}". Puedes editar, aplicar llenado sugerido por tono o guardar como plantilla.`;
    }
    syncDesignCaptionFromDraft();
    renderCopyEditorFields();
  } catch (err) {
    if ($('copyEditorStatus')) $('copyEditorStatus').textContent = `No se pudieron cargar los textos: ${err.message}`;
  }
}

$('copyEditorTabs')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.copy-tab');
  if (!btn) return;
  copyDraftTab = btn.dataset.copyTab || 'story1';
  renderCopyEditorFields();
});

$('copyEditorPanel')?.addEventListener('toggle', () => {
  if ($('copyEditorPanel')?.open && (!copyDraftState || copyDraftBrandId !== activeBrandId)) {
    loadCopyDraftFromServer({ resetDirty: true });
  }
});

$('btnLoadCopyDraft')?.addEventListener('click', () => loadCopyDraftFromServer({ resetDirty: true }));
$('btnResetCopyDraft')?.addEventListener('click', () => {
  copyDraftState = null;
  copyDraftDirty = false;
  loadCopyDraftFromServer({ resetDirty: true });
});

$('copyTemplateSelect')?.addEventListener('change', () => {
  const hasSel = Boolean($('copyTemplateSelect')?.value);
  if ($('btnOverwriteCopyTemplate')) $('btnOverwriteCopyTemplate').style.display = hasSel ? 'inline-flex' : 'none';
  if ($('btnRenameCopyTemplate')) $('btnRenameCopyTemplate').style.display = hasSel ? 'inline-flex' : 'none';
  if ($('btnDeleteCopyTemplate')) $('btnDeleteCopyTemplate').style.display = hasSel ? 'inline-flex' : 'none';
});

$('btnApplyCopyTemplate')?.addEventListener('click', () => {
  const tid = $('copyTemplateSelect')?.value || '';
  if (!tid) {
    alert('Selecciona primero una plantilla de textos guardada.');
    return;
  }
  const tpl = accountCopyTemplates.find((t) => t.id === tid);
  if (!tpl || !tpl.copy) return;
  const cloned = JSON.parse(JSON.stringify(tpl.copy));
  const curStoriesCount = Array.isArray(copyDraftState?.stories) ? copyDraftState.stories.length : 3;
  // Si la página actual tiene más o menos Historias configuradas, adaptar suavemente manteniendo los textos de la plantilla
  if (Array.isArray(cloned.stories) && cloned.stories.length && cloned.stories.length < curStoriesCount) {
    const baseStories = cloned.stories;
    while (cloned.stories.length < curStoriesCount) {
      const sample = JSON.parse(JSON.stringify(baseStories[cloned.stories.length % baseStories.length]));
      sample.index = cloned.stories.length + 1;
      cloned.stories.push(sample);
    }
  }
  copyDraftState = {
    ...(copyDraftState || {}),
    stories: cloned.stories || copyDraftState?.stories || [],
    feed: cloned.feed || copyDraftState?.feed || null,
    reel: cloned.reel || copyDraftState?.reel || null,
    caption: cloned.caption ?? copyDraftState?.caption ?? ''
  };
  if (tpl.tone && $('copyToneSelect')) $('copyToneSelect').value = tpl.tone;
  markCopyDraftDirty(`Plantilla "${tpl.name}" aplicada a esta página. Puedes editar o generar directo.`);
  renderCopyEditorFields();
});

$('btnSaveCopyTemplate')?.addEventListener('click', async () => {
  if (!copyDraftState) {
    await loadCopyDraftFromServer({ resetDirty: false });
    if (!copyDraftState) return;
  }
  const b = getActiveBrandObj();
  const suggestedName = `${b?.name || 'Mi plantilla'} · ${$('copyToneSelect')?.value || 'moderno'}`;
  const name = prompt('Nombre para guardar esta plantilla de textos (disponible en cualquier página de tu cuenta):', suggestedName);
  if (!name || !name.trim()) return;
  try {
    const res = await api('/api/copy-templates', {
      method: 'POST',
      body: JSON.stringify({
        name: name.trim(),
        tone: $('copyToneSelect')?.value || '',
        sourceBrandName: b?.name || '',
        copy: copyDraftState
      })
    });
    accountCopyTemplates = Array.isArray(res.templates) ? res.templates : accountCopyTemplates;
    renderCopyTemplateDropdown();
      if (res.template?.id && $('copyTemplateSelect')) {
        $('copyTemplateSelect').value = res.template.id;
        if ($('btnOverwriteCopyTemplate')) $('btnOverwriteCopyTemplate').style.display = 'inline-flex';
        if ($('btnRenameCopyTemplate')) $('btnRenameCopyTemplate').style.display = 'inline-flex';
        if ($('btnDeleteCopyTemplate')) $('btnDeleteCopyTemplate').style.display = 'inline-flex';
      }
      if ($('copyEditorStatus')) {
        $('copyEditorStatus').textContent = `Plantilla "${name.trim()}" guardada en tu cuenta. Ya puedes invocarla en cualquier otra página.`;
      }
    } catch (err) {
      alert(err.message);
    }
  });

$('btnOverwriteCopyTemplate')?.addEventListener('click', async () => {
  const tid = $('copyTemplateSelect')?.value || '';
  const tpl = accountCopyTemplates.find((t) => t.id === tid);
  if (!tpl) return;
  if (!copyDraftState) await loadCopyDraftFromServer({ resetDirty: false });
  if (!copyDraftState) return;
  if (!confirm(`¿Sobreescribir la plantilla "${tpl.name}" con los textos actuales?`)) return;
  const b = getActiveBrandObj();
  try {
    const res = await api(`/api/copy-templates/${encodeURIComponent(tid)}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: tpl.name,
        tone: $('copyToneSelect')?.value || tpl.tone || '',
        sourceBrandName: b?.name || '',
        copy: copyDraftState
      })
    });
    accountCopyTemplates = Array.isArray(res.templates) ? res.templates : accountCopyTemplates;
    renderCopyTemplateDropdown();
    if ($('copyTemplateSelect')) $('copyTemplateSelect').value = tid;
    if ($('copyEditorStatus')) $('copyEditorStatus').textContent = `✓ Plantilla "${tpl.name}" sobreescrita con los textos actuales.`;
  } catch (err) {
    alert(err.message);
  }
});

$('btnRenameCopyTemplate')?.addEventListener('click', async () => {
  const tid = $('copyTemplateSelect')?.value || '';
  const tpl = accountCopyTemplates.find((t) => t.id === tid);
  if (!tpl) return;
  const next = prompt('Nuevo nombre para la plantilla de textos:', tpl.name || '');
  if (!next || !next.trim()) return;
  try {
    const res = await api(`/api/copy-templates/${encodeURIComponent(tid)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: next.trim() })
    });
    accountCopyTemplates = Array.isArray(res.templates) ? res.templates : accountCopyTemplates;
    renderCopyTemplateDropdown();
  } catch (err) {
    alert(err.message);
  }
});

$('btnDeleteCopyTemplate')?.addEventListener('click', async () => {
  const tid = $('copyTemplateSelect')?.value || '';
  const tpl = accountCopyTemplates.find((t) => t.id === tid);
  if (!tpl || !confirm(`¿Eliminar la plantilla de textos "${tpl.name}" de tu cuenta?`)) return;
  try {
    const res = await api(`/api/copy-templates/${encodeURIComponent(tid)}`, { method: 'DELETE' });
    accountCopyTemplates = Array.isArray(res.templates) ? res.templates : [];
    renderCopyTemplateDropdown();
  } catch (err) {
    alert(err.message);
  }
});

$('btnSuggestCopyByTone')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  const tone = $('copyToneSelect')?.value || 'moderno';
  const btn = $('btnSuggestCopyByTone');
  if (btn) btn.disabled = true;
  if ($('copyEditorStatus')) $('copyEditorStatus').textContent = `Generando llenado sugerido en tono "${tone}" para tus flyers y descripción...`;
  try {
    const topicMode = $('radioModeCustom')?.checked ? 'custom' : 'auto';
    const customScope = $('radioScopePerDay')?.checked ? 'per_day' : 'all_days';
    const customTopic = topicMode === 'custom' && customScope === 'all_days'
      ? ($('customTopicInput')?.value?.trim() || '')
      : '';
    const focusVal = $('productFocusSelect')?.value;
    const productIndex = (topicMode === 'auto' && focusVal && focusVal !== 'auto') ? Number(focusVal) : null;
    const dailyStoriesProductCount = Math.max(1, Math.min(20, Number($('dailyStoriesCountSelect')?.value || 1)));
    const res = await api('/api/jobs/suggest-copy', {
      method: 'POST',
      body: JSON.stringify({
        brandId: activeBrandId,
        tone,
        dailyStoriesProductCount,
        ...(customTopic ? { customTopic } : {}),
        ...(productIndex !== null ? { productIndex } : {})
      })
    });
    copyDraftState = res.draft;
    copyDraftBrandId = activeBrandId;
    markCopyDraftDirty(`¡Llenado sugerido aplicado en tono "${tone}"! Revisa, ajusta o guarda como plantilla.`);
    syncDesignCaptionFromDraft();
    renderCopyEditorFields();
  } catch (err) {
    if ($('copyEditorStatus')) $('copyEditorStatus').textContent = `Error generando sugerencia: ${err.message}`;
  } finally {
    if (btn) btn.disabled = false;
  }
});

$('btnSyncStoriesCopy')?.addEventListener('click', syncCurrentTextsToAllStories);
$('btnSyncAllFilesCopy')?.addEventListener('click', syncCurrentTextsToAllFiles);

$('btnSend2FA')?.addEventListener('click', async () => {
  const code = $('twoFaInput').value.trim();
  if (!code || !currentJobId) return;
  await api(`/api/jobs/${currentJobId}/2fa`, { method: 'POST', body: JSON.stringify({ code }) });
  $('twoFaInput').value = '';
  $('twoFaModal').classList.remove('open');
});

async function updatePageSchedule(enabled) {
  if (!activeBrandId) return;
  const timeVal = $('schedTime')?.value || '11:00';
  if ($('btnStartSchedule')) $('btnStartSchedule').disabled = true;
  if ($('btnPauseSchedule')) $('btnPauseSchedule').disabled = true;
  try {
    await api(`/api/brands/${activeBrandId}/schedule`, {
      method: 'POST',
      body: JSON.stringify({ enabled, time: timeVal, targets: selectedChannels() })
    });
    if ($('schedMsg')) {
      $('schedMsg').textContent = enabled
        ? `¡Programación diaria iniciada! Se publicará automáticamente todos los días a las ${timeVal} hrs para esta página.`
        : 'Programación diaria pausada. Ahora estás en modo manual para esta página.';
    }
    await refreshSessionAndBrands();
  } catch (err) {
    if ($('schedMsg')) $('schedMsg').textContent = err.message;
  } finally {
    if ($('btnStartSchedule')) $('btnStartSchedule').disabled = false;
    if ($('btnPauseSchedule')) $('btnPauseSchedule').disabled = false;
  }
}

$('btnStartSchedule')?.addEventListener('click', () => updatePageSchedule(true));
$('btnPauseSchedule')?.addEventListener('click', () => updatePageSchedule(false));

// =========================================================================
// PLANTILLAS GUARDABLES POR SECCIÓN Y PLANTILLA COMPLETA (A NIVEL CUENTA)
// =========================================================================
let accountPresetTemplates = [];

async function loadAccountPresetTemplates() {
  try {
    const res = await api('/api/preset-templates');
    accountPresetTemplates = Array.isArray(res.presets) ? res.presets : [];
  } catch {
    accountPresetTemplates = [];
  }
  renderAllPresetTemplateBars();
}

function buildSectionPresetLabel(section) {
  const map = {
    topics: 'Temas y Enfoque',
    flyer_design: 'Diseño de Flyer',
    reel_design: 'Video Reel',
    schedule: 'Horario y Canales',
    full_page: 'Plantilla completa de página'
  };
  return map[section] || 'Plantilla';
}

function renderAllPresetTemplateBars() {
  document.querySelectorAll('[data-preset-bar]').forEach((wrap) => {
    const sec = wrap.dataset.presetBar;
    const list = accountPresetTemplates.filter((p) => p.section === sec);
    const countEl = document.querySelector(`[data-preset-count="${sec}"]`);
    if (countEl) {
      countEl.textContent = list.length
        ? `${list.length} guardada${list.length === 1 ? '' : 's'} · Nivel cuenta`
        : (sec === 'full_page' ? 'Nivel cuenta' : 'Visible en todas tus páginas · Opcional');
    }
    wrap.innerHTML = `
      <div class="preset-bar-row">
        <select data-preset-select="${escHtml(sec)}">
          <option value="">${list.length ? `Elegir plantilla guardada (${list.length})...` : 'Aún no hay plantillas guardadas en esta sección'}</option>
          ${list.map((p) => `<option value="${escHtml(p.id)}">${escHtml(p.name)}${p.sourceBrandName ? ` · (${escHtml(p.sourceBrandName)})` : ''}</option>`).join('')}
        </select>
        <button type="button" class="btn-subtle btn-sm" data-preset-apply="${escHtml(sec)}" ${list.length ? '' : 'disabled'}>Aplicar a esta página</button>
        <button type="button" class="btn-dark btn-sm" data-preset-save="${escHtml(sec)}">${sec === 'full_page' ? 'Guardar nueva' : 'Guardar nueva'}</button>
        <button type="button" class="btn-subtle btn-sm" data-preset-overwrite="${escHtml(sec)}" style="display:none;">Sobreescribir</button>
        <button type="button" class="text-btn danger" data-preset-del="${escHtml(sec)}" style="display:none;">Eliminar</button>
      </div>
      <div class="feedback-line" data-preset-msg="${escHtml(sec)}" style="margin-top:0;"></div>
    `;

    const sel = wrap.querySelector(`[data-preset-select="${sec}"]`);
    const ovBtn = wrap.querySelector(`[data-preset-overwrite="${sec}"]`);
    const delBtn = wrap.querySelector(`[data-preset-del="${sec}"]`);
    const msgEl = wrap.querySelector(`[data-preset-msg="${sec}"]`);

    sel?.addEventListener('change', () => {
      if (ovBtn) ovBtn.style.display = sel.value ? 'inline-flex' : 'none';
      if (delBtn) delBtn.style.display = sel.value ? 'inline-flex' : 'none';
    });

    ovBtn?.addEventListener('click', async () => {
      const pid = sel?.value;
      const existing = list.find((p) => p.id === pid);
      if (!pid || !existing || !activeBrandId) return;
      if (!confirm(`¿Sobreescribir la plantilla "${existing.name}" con la configuración actual de esta página?`)) return;
      const b = getActiveBrandObj();
      if (msgEl) msgEl.textContent = `Sobreescribiendo "${existing.name}"...`;
      try {
        if (sec === 'flyer_design' || sec === 'full_page') await persistFlyerStyleConfig(false).catch(() => {});
        if (sec === 'reel_design' || sec === 'full_page') await persistReelConfig(null, false).catch(() => {});
        await api(`/api/preset-templates/${encodeURIComponent(pid)}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: existing.name,
            brandId: activeBrandId,
            sourceBrandName: b?.name || '',
            copy: sec === 'full_page' ? (copyDraftState || null) : null
          })
        });
        await loadAccountPresetTemplates();
        const nextMsg = document.querySelector(`[data-preset-msg="${sec}"]`);
        if (nextMsg) nextMsg.textContent = `✓ Plantilla "${existing.name}" sobreescrita correctamente.`;
      } catch (err) {
        if (msgEl) msgEl.textContent = err.message;
      }
    });

    wrap.querySelector(`[data-preset-save="${sec}"]`)?.addEventListener('click', async () => {
      if (!activeBrandId) return;
      const b = getActiveBrandObj();
      const suggested = `${b?.name || 'Mi Página'} · ${buildSectionPresetLabel(sec)}`;
      const name = prompt(`Nombre para guardar esta plantilla de "${buildSectionPresetLabel(sec)}" (visible desde cualquier página de tu cuenta):`, suggested);
      if (!name || !name.trim()) return;
      if (msgEl) msgEl.textContent = 'Guardando plantilla en tu cuenta...';
      try {
        // Persistir cambios recientes antes de tomar la foto de configuración
        if (sec === 'flyer_design' || sec === 'full_page') await persistFlyerStyleConfig(false).catch(() => {});
        if (sec === 'reel_design' || sec === 'full_page') await persistReelConfig(null, false).catch(() => {});
        await api('/api/preset-templates', {
          method: 'POST',
          body: JSON.stringify({
            section: sec,
            name: name.trim(),
            brandId: activeBrandId,
            sourceBrandName: b?.name || '',
            copy: sec === 'full_page' ? (copyDraftState || null) : null
          })
        });
        await loadAccountPresetTemplates();
        const nextMsg = document.querySelector(`[data-preset-msg="${sec}"]`);
        if (nextMsg) nextMsg.textContent = `Plantilla "${name.trim()}" guardada a nivel cuenta (visible desde cualquier página).`;
      } catch (err) {
        if (msgEl) msgEl.textContent = err.message;
      }
    });

    wrap.querySelector(`[data-preset-apply="${sec}"]`)?.addEventListener('click', async () => {
      const pid = sel?.value;
      if (!pid || !activeBrandId) return;
      if (msgEl) msgEl.textContent = 'Aplicando plantilla a esta página...';
      try {
        const res = await api(`/api/preset-templates/${encodeURIComponent(pid)}/apply`, {
          method: 'POST',
          body: JSON.stringify({ brandId: activeBrandId })
        });
        if (res.copy) {
          copyDraftState = res.copy;
          copyDraftDirty = true;
        }
        await refreshSessionAndBrands();
        if (typeof scheduleLiveDesignPreviewReload === 'function') scheduleLiveDesignPreviewReload(true);
        const nextMsg = document.querySelector(`[data-preset-msg="${sec}"]`);
        if (nextMsg) nextMsg.textContent = `Plantilla "${res.presetName}" aplicada a esta página y guardada.`;
      } catch (err) {
        if (msgEl) msgEl.textContent = err.message;
      }
    });

    delBtn?.addEventListener('click', async () => {
      const pid = sel?.value;
      if (!pid || !confirm('¿Eliminar esta plantilla de tu cuenta?')) return;
      try {
        await api(`/api/preset-templates/${encodeURIComponent(pid)}`, { method: 'DELETE' });
        await loadAccountPresetTemplates();
      } catch (err) {
        if (msgEl) msgEl.textContent = err.message;
      }
    });
  });
}

$('btnDlAndroid')?.addEventListener('click', () => {
  fetch(`${API_BASE}/api/events/app-download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ platform: 'ANDROID_APK', source: 'dashboard' })
  }).catch(() => {});
});

(async () => {
  const qsInit = new URLSearchParams(window.location.search);
  const splashEl = $('trimixSplashIntro');
  if (splashEl) {
    if (qsInit.get('nosplash') === '1') {
      splashEl.remove();
    } else {
      setTimeout(() => {
        splashEl.classList.add('done');
        setTimeout(() => splashEl.remove(), 480);
      }, 1050);
    }
  }
  const initialHash = window.location.hash.replace(/^#/, '');
  navigateTo(VIEW_META[initialHash] ? initialHash : 'inicio', false);
  await refreshSessionAndBrands().catch(() => {});
  if (initialHash === 'paso-estilo') fitLiveDesignIframeScale();
  const qs = new URLSearchParams(window.location.search);
  if (qs.get('mp_status') && authToken) {
    const preId = qs.get('preapproval_id') || '';
    const payId = qs.get('payment_id') || qs.get('collection_id') || '';
    await api(`/api/plans/verify-return?preapproval_id=${encodeURIComponent(preId)}&payment_id=${encodeURIComponent(payId)}`).catch(() => {});
    await refreshSessionAndBrands().catch(() => {});
    window.history.replaceState({}, '', '/');
  }
})();

// =========================================================================
// DESCRIPCIÓN PARA REDES EN PESTAÑA DISEÑO + BARRA APLICAR/DESCARTAR + REESTABLECER POR PESTAÑA
// =========================================================================
function syncDesignCaptionFromDraft() {}

// ---- Descripción del producto (Post cuadrado y Video Reel) colapsada en Paso 3 "Tema y calendario" ----
$('accTopicProductDesc')?.addEventListener('toggle', async () => {
  const acc = $('accTopicProductDesc');
  const ta = $('topicProductDescInput');
  if (!acc?.open || !ta || ta.value.trim() || !activeBrandId) return;
  if ($('topicProductDescMsg')) $('topicProductDescMsg').textContent = 'Cargando texto sugerido para tu Post cuadrado y Reel...';
  try {
    const res = await api('/api/jobs/preview-copy', {
      method: 'POST',
      body: JSON.stringify({ brandId: activeBrandId })
    });
    if (res.draft?.caption && !ta.value.trim()) {
      ta.placeholder = res.draft.caption.slice(0, 180) + '...';
      if ($('topicProductDescMsg')) $('topicProductDescMsg').textContent = 'Pulsa "Cargar sugerida del día" si quieres editar la redacción automática.';
    }
  } catch {
    if ($('topicProductDescMsg')) $('topicProductDescMsg').textContent = '';
  }
});

$('btnLoadTopicPostDesc')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  if ($('topicProductDescMsg')) $('topicProductDescMsg').textContent = 'Cargando descripción sugerida del día...';
  try {
    const res = await api('/api/jobs/preview-copy', {
      method: 'POST',
      body: JSON.stringify({ brandId: activeBrandId })
    });
    const cap = String(res.draft?.caption || '').trim();
    if ($('topicProductDescInput')) $('topicProductDescInput').value = cap;
    if ($('topicProductDescBadge')) $('topicProductDescBadge').textContent = 'Personalizada · Editando';
    if ($('topicProductDescMsg')) $('topicProductDescMsg').textContent = 'Descripción cargada. Edítala a tu gusto y pulsa "Aplicar" o "Guardar configuración".';
    markTabDirty('topics');
  } catch (err) {
    if ($('topicProductDescMsg')) $('topicProductDescMsg').textContent = err.message;
  }
});

$('btnSuggestTopicPostDesc')?.addEventListener('click', async () => {
  if (!activeBrandId) return;
  const tone = $('topicPostDescTone')?.value || 'moderno';
  if ($('topicProductDescMsg')) $('topicProductDescMsg').textContent = `Redactando descripción en tono "${tone}"...`;
  try {
    const res = await api('/api/jobs/suggest-copy', {
      method: 'POST',
      body: JSON.stringify({ brandId: activeBrandId, tone })
    });
    const cap = String(res.draft?.caption || '').trim();
    if ($('topicProductDescInput')) $('topicProductDescInput').value = cap;
    if ($('topicProductDescBadge')) $('topicProductDescBadge').textContent = `Tono ${tone} · Editando`;
    if ($('topicProductDescMsg')) $('topicProductDescMsg').textContent = `Descripción generada en tono "${tone}". Pulsa "Aplicar" para guardar.`;
    markTabDirty('topics');
  } catch (err) {
    if ($('topicProductDescMsg')) $('topicProductDescMsg').textContent = err.message;
  }
});

$('btnClearTopicPostDesc')?.addEventListener('click', () => {
  if ($('topicProductDescInput')) $('topicProductDescInput').value = '';
  if ($('topicProductDescBadge')) $('topicProductDescBadge').textContent = 'Automática · Ver y modificar';
  if ($('topicProductDescMsg')) $('topicProductDescMsg').textContent = 'Volverá a generarse automáticamente según el producto de cada día. Pulsa "Aplicar" para confirmar.';
  markTabDirty('topics');
});

// ---- Control Aplicar / Descartar / Reestablecer por cada pestaña (Pasos 1 a 5) ----
const TAB_VIEW_TO_KEY = {
  'paso-conectar': 'connect',
  'paso-negocio': 'business',
  'paso-tema': 'topics',
  'paso-estilo': 'style',
  'paso-publicar': 'publish'
};
const tabDirtyState = { connect: false, business: false, topics: false, style: false, publish: false };
let tabSavedBrandSnapshots = {};
let suppressTabDirty = false;

function captureTabSnapshotsForBrand(brandObj) {
  if (!brandObj) return;
  const clone = JSON.parse(JSON.stringify(brandObj));
  tabSavedBrandSnapshots[brandObj.id] = clone;
  Object.keys(tabDirtyState).forEach((k) => setTabDirty(k, false));
}

function setTabDirty(tabKey, isDirty) {
  if (!Object.prototype.hasOwnProperty.call(tabDirtyState, tabKey)) return;
  tabDirtyState[tabKey] = Boolean(isDirty);
  const bar = document.querySelector(`[data-tab-bar="${tabKey}"]`);
  if (bar) bar.style.display = tabDirtyState[tabKey] ? 'flex' : 'none';
}

function markTabDirty(tabKey) {
  if (suppressTabDirty) return;
  setTabDirty(tabKey, true);
}

// Detectar cambios en cualquier campo dentro de cada pestaña
Object.entries(TAB_VIEW_TO_KEY).forEach(([viewId, tabKey]) => {
  const sec = $(`view-${viewId}`);
  if (!sec) return;
  const onMutate = (ev) => {
    const t = ev.target;
    if (!t || t.closest('[data-tab-bar]') || t.type === 'file') return;
    if (t.matches('input, select, textarea')) {
      markTabDirty(tabKey);
    }
  };
  sec.addEventListener('input', onMutate);
  sec.addEventListener('change', onMutate);
});

async function applyTabChanges(tabKey) {
  if (!activeBrandId) return;
  const b = getActiveBrandObj();
  if (!b) return;
  try {
    if (tabKey === 'connect') {
      const targets = selectedChannels();
      await api('/api/brands', {
        method: 'POST',
        body: JSON.stringify({
          id: activeBrandId,
          schedule: { ...(b.schedule || {}), targets }
        })
      });
      if ($('credsMsg')) $('credsMsg').textContent = '✓ Cambios aplicados en Conectar.';
    } else if (tabKey === 'business') {
      await api('/api/brands', {
        method: 'POST',
        body: JSON.stringify({
          id: activeBrandId,
          name: $('mName')?.value?.trim() || b.name,
          website: $('mWeb')?.value?.trim() || '',
          whatsapp: $('mWa')?.value?.trim() || $('anWa')?.value?.trim() || '',
          analysisSourceUrl: $('anSource')?.value?.trim() || '',
          analysisOptions: {
            useWeb: Boolean($('chkAnalyzeWeb')?.checked),
            usePdf: Boolean($('chkAnalyzePdf')?.checked)
          }
        })
      });
      if ($('brandMsg')) $('brandMsg').textContent = '✓ Cambios aplicados en Negocio.';
    } else if (tabKey === 'topics') {
      const checked = [...document.querySelectorAll('#contentAnglesGrid input[type="checkbox"]:checked')].map((i) => i.value);
      await api('/api/brands', {
        method: 'POST',
        body: JSON.stringify({
          id: activeBrandId,
          topicMode: getSelectedTopicMode(),
          dailyStoriesProductCount: Math.max(1, Math.min(20, Number($('dailyStoriesCountSelect')?.value || 1))),
          customScope: getSelectedCustomScope(),
          customTopic: $('customTopicInput')?.value?.trim() || '',
          dailyCustomTopics: collectPerDayPlannerFromDom(),
          contentAngles: checked.length ? checked : ['detallar_pedido'],
          contentCustomPrompt: $('contentCustomPrompt')?.value?.trim() || '',
          productPostDescription: $('topicProductDescInput')?.value?.trim() || ''
        })
      });
      if ($('contentStrategyMsg')) $('contentStrategyMsg').textContent = '✓ Cambios aplicados en Temas.';
    } else if (tabKey === 'style') {
      if (workingCalendarDay && workingCalendarDay.dateKey) {
        const existing = (b?.calendarConfig?.dayPlans && b.calendarConfig.dayPlans[workingCalendarDay.dateKey]) || {};
        const styleCfg = collectFlyerStyleConfigFromDom();
        const reelCfg = collectReelConfigFromDom();
        await api(`/api/brands/${encodeURIComponent(activeBrandId)}/calendar/day-plan`, {
          method: 'PUT',
          body: JSON.stringify({
            dateKey: workingCalendarDay.dateKey,
            dayOffset: workingCalendarDay.dayOffset,
            dayPlan: {
              ...existing,
              storyTemplateId: b.storyTemplateId || existing.storyTemplateId || '',
              feedTemplateId: b.feedTemplateId || existing.feedTemplateId || '',
              reelStyle: reelCfg?.style || existing.reelStyle || '',
              flyerStyleOverrides: {
                ...(existing.flyerStyleOverrides || {}),
                logoVariant: styleCfg.logoVariant,
                logoScale: styleCfg.logoScale,
                fontScale: styleCfg.fontScale,
                colorMode: styleCfg.colorVariation?.mode || 'original'
              },
              ...(copyDraftDirty && copyDraftState ? {
                copyDraft: {
                  ...(existing.copyDraft || {}),
                  ...(copyDraftState.stories ? { stories: copyDraftState.stories } : {}),
                  ...(copyDraftState.feed ? { feed: copyDraftState.feed } : {})
                },
                ...(copyDraftState.caption ? { postDescription: copyDraftState.caption } : {})
              } : {})
            }
          })
        });
      } else {
        await persistFlyerStyleConfig(false);
        await persistReelConfig(null, false);
      }
    } else if (tabKey === 'publish') {
      const enabled = $('schedEnabled')?.value === 'true';
      const timeVal = $('schedTime')?.value || '11:00';
      await api(`/api/brands/${activeBrandId}/schedule`, {
        method: 'POST',
        body: JSON.stringify({ enabled, time: timeVal, targets: selectedChannels() })
      });
      if ($('schedMsg')) $('schedMsg').textContent = '✓ Cambios aplicados en Publicar.';
    }
    suppressTabDirty = true;
    await refreshSessionAndBrands();
    captureTabSnapshotsForBrand(getActiveBrandObj());
    suppressTabDirty = false;
  } catch (err) {
    suppressTabDirty = false;
    alert(err.message || 'No se pudieron aplicar los cambios.');
  }
}

async function discardTabChanges(tabKey) {
  if (!activeBrandId) return;
  const snap = tabSavedBrandSnapshots[activeBrandId];
  if (!snap) {
    suppressTabDirty = true;
    await refreshSessionAndBrands();
    setTabDirty(tabKey, false);
    suppressTabDirty = false;
    return;
  }
  try {
    // Si en Diseño o Temas hubo auto-guardados en vivo, restaurar la versión previa guardada en el servidor
    if (tabKey === 'style') {
      await api('/api/brands', {
        method: 'POST',
        body: JSON.stringify({
          id: activeBrandId,
          storyTemplateId: snap.storyTemplateId,
          feedTemplateId: snap.feedTemplateId,
          templateRotation: snap.templateRotation,
          flyerStyleConfig: snap.flyerStyleConfig,
          reelConfig: snap.reelConfig
        })
      });
    } else if (tabKey === 'topics') {
      await api('/api/brands', {
        method: 'POST',
        body: JSON.stringify({
          id: activeBrandId,
          topicMode: snap.topicMode,
          dailyStoriesProductCount: snap.dailyStoriesProductCount,
          customScope: snap.customScope,
          customTopic: snap.customTopic,
          dailyCustomTopics: snap.dailyCustomTopics,
          contentAngles: snap.contentAngles,
          contentCustomPrompt: snap.contentCustomPrompt
        })
      });
    } else if (tabKey === 'business') {
      await api('/api/brands', {
        method: 'POST',
        body: JSON.stringify({
          id: activeBrandId,
          name: snap.name,
          website: snap.website,
          whatsapp: snap.whatsapp,
          analysisSourceUrl: snap.analysisSourceUrl,
          analysisOptions: snap.analysisOptions
        })
      });
    } else if (tabKey === 'connect' || tabKey === 'publish') {
      await api('/api/brands', {
        method: 'POST',
        body: JSON.stringify({
          id: activeBrandId,
          schedule: snap.schedule
        })
      });
    }
    suppressTabDirty = true;
    await refreshSessionAndBrands();
    setTabDirty(tabKey, false);
    if (tabKey === 'style') scheduleLiveDesignPreviewReload(true);
    suppressTabDirty = false;
  } catch (err) {
    suppressTabDirty = false;
    alert(err.message || 'No se pudieron descartar los cambios.');
  }
}

async function resetTabToFactoryDefaults(tabKey) {
  if (!activeBrandId) return;
  const labelMap = {
    connect: 'Conectar',
    business: 'Negocio',
    topics: 'Temas',
    style: 'Diseño',
    publish: 'Publicar'
  };
  const lbl = labelMap[tabKey] || tabKey;
  if (!confirm(`¿Reestablecer la pestaña "${lbl}" a sus valores de fábrica creados tras analizar tu página o PDF?`)) return;
  try {
    await api(`/api/brands/${encodeURIComponent(activeBrandId)}/reset-tab`, {
      method: 'POST',
      body: JSON.stringify({ tab: tabKey })
    });
    if (tabKey === 'style') {
      copyDraftState = null;
      copyDraftDirty = false;
    }
    suppressTabDirty = true;
    await refreshSessionAndBrands();
    captureTabSnapshotsForBrand(getActiveBrandObj());
    if (tabKey === 'style') scheduleLiveDesignPreviewReload(true);
    suppressTabDirty = false;
  } catch (err) {
    suppressTabDirty = false;
    alert(err.message || 'No se pudo reestablecer esta pestaña.');
  }
}

document.querySelectorAll('[data-tab-apply]').forEach((btn) => {
  btn.addEventListener('click', () => applyTabChanges(btn.dataset.tabApply));
});
document.querySelectorAll('[data-tab-discard]').forEach((btn) => {
  btn.addEventListener('click', () => discardTabChanges(btn.dataset.tabDiscard));
});
document.querySelectorAll('[data-reset-tab]').forEach((btn) => {
  btn.addEventListener('click', () => resetTabToFactoryDefaults(btn.dataset.resetTab));
});

// ===== EDITOR EN PANTALLA COMPLETA CON BARRA CRISTALINA TRANSPARENTE (HISTORIAS 3 JUNTAS / DE A UNA Y POST 1:1) =====
let fsModalOpen = false;
let fsActiveTool = '';
let fsScope = 'stories_all'; // 'stories_all' | 'story_0' | 'story_1' | 'story_2' | 'feed'
let fsPreviewSlideIndex = 0; // 0 | 1 | 2
let fsSnapshotBeforeOpen = null;
let fsDirty = false;
let fsPhotoGrabbed = false;
let fsDraggingNow = false;
let fsHoldTimer = null;
let fsHoldRaf = null;
let fsHoldStartMs = 0;
let fsHoldStartPt = null;
let fsWorkingConfig = null; // copia editable de flyerStyleConfig (incl. storyOverrides y feedOverride)

function setFsDirty(v) {
  fsDirty = Boolean(v);
  if ($('btnFsApply')) $('btnFsApply').style.display = fsDirty ? 'inline-flex' : 'none';
  if ($('btnFsDiscard')) $('btnFsDiscard').style.display = fsDirty ? 'inline-flex' : 'none';
}

function getFsEffectiveFormat() {
  return fsScope === 'feed' ? 'feed' : 'story';
}

function getFsEffectiveSlideIndex() {
  if (fsScope === 'story_0') return 0;
  if (fsScope === 'story_1') return 1;
  if (fsScope === 'story_2') return 2;
  if (fsScope === 'feed') return 0;
  return fsPreviewSlideIndex;
}

function getFsTargetStyleObject() {
  if (!fsWorkingConfig) return collectFlyerStyleConfigFromDom();
  const base = fsWorkingConfig;
  if (fsScope === 'stories_all') return base;
  if (fsScope === 'feed') {
    const ov = base.feedOverride || {};
    return {
      ...base,
      ...ov,
      textSizes: { ...(base.textSizes || {}), ...(ov.textSizes || {}) },
      colorVariation: { ...(base.colorVariation || {}), ...(ov.colorVariation || {}) },
      productImageConfig: { ...(base.productImageConfig || {}), ...(ov.productImageConfig || {}) }
    };
  }
  const idx = String(getFsEffectiveSlideIndex());
  const ov = (base.storyOverrides && base.storyOverrides[idx]) || {};
  return {
    ...base,
    ...ov,
    textSizes: { ...(base.textSizes || {}), ...(ov.textSizes || {}) },
    colorVariation: { ...(base.colorVariation || {}), ...(ov.colorVariation || {}) },
    productImageConfig: { ...(base.productImageConfig || {}), ...(ov.productImageConfig || {}) }
  };
}

function getFsActiveTemplateId() {
  const b = getActiveBrandObj();
  const fallbackTpl = (b?.storyTemplateId && b.storyTemplateId !== 'ai-auto') ? b.storyTemplateId : 'glass-pink';
  if (!fsWorkingConfig) return fallbackTpl;
  if (fsScope === 'feed') return fsWorkingConfig.feedOverride?.templateId || b?.feedTemplateId || fallbackTpl;
  if (fsScope.startsWith('story_')) {
    const idx = String(getFsEffectiveSlideIndex());
    return fsWorkingConfig.storyOverrides?.[idx]?.templateId || fallbackTpl;
  }
  return fallbackTpl;
}

function patchFsWorkingStyle(mutator) {
  if (!fsWorkingConfig) fsWorkingConfig = JSON.parse(JSON.stringify(collectFlyerStyleConfigFromDom()));
  if (fsScope === 'stories_all') {
    mutator(fsWorkingConfig);
  } else if (fsScope === 'feed') {
    if (!fsWorkingConfig.feedOverride) fsWorkingConfig.feedOverride = {};
    mutator(fsWorkingConfig.feedOverride, fsWorkingConfig);
  } else {
    const idx = String(getFsEffectiveSlideIndex());
    if (!fsWorkingConfig.storyOverrides) fsWorkingConfig.storyOverrides = {};
    if (!fsWorkingConfig.storyOverrides[idx]) fsWorkingConfig.storyOverrides[idx] = {};
    mutator(fsWorkingConfig.storyOverrides[idx], fsWorkingConfig);
  }
  setFsDirty(true);
}

function buildFsPreviewUrl() {
  const eff = getFsTargetStyleObject();
  const tplId = getFsActiveTemplateId();
  const fmt = getFsEffectiveFormat();
  const slideIdx = getFsEffectiveSlideIndex();
  const params = new URLSearchParams({
    format: fmt,
    slideIndex: String(slideIdx),
    brandId: activeBrandId || '',
    logoVariant: eff.logoVariant || 'auto',
    logoScale: String(eff.logoScale ?? 1.0),
    fontScale: String(eff.fontScale ?? 1.0),
    textSizes: JSON.stringify(eff.textSizes || {}),
    colorMode: eff.colorVariation?.mode || 'original',
    colorFreq: eff.colorVariation?.frequency || 'per_piece',
    colorFill: eff.colorVariation?.fillMode || 'gradient',
    seedSalt: String(liveDesignSeedSalt),
    prodImgX: String(eff.productImageConfig?.posX ?? 50),
    prodImgY: String(eff.productImageConfig?.posY ?? 24),
    prodImgSizePct: String(eff.productImageConfig?.sizePct ?? 36),
    prodImgFrameMode: eff.productImageConfig?.frameMode || 'framed',
    prodImgWrapMode: eff.productImageConfig?.wrapMode || 'tight',
    prodImgBorderWidth: String(eff.productImageConfig?.borderWidth ?? 6),
    prodImgBorderRadius: String(eff.productImageConfig?.borderRadius ?? 20),
    prodImgBorderColor: eff.productImageConfig?.borderColor || '#ffffff'
  });
  if (Array.isArray(eff.colorVariation?.gradientColors) && eff.colorVariation.gradientColors.length >= 2) {
    params.set('gradColors', eff.colorVariation.gradientColors.join(','));
  }
  // Inyectar textos editados en vivo si existen en copyDraftState
  const slotCopy = fmt === 'feed' ? copyDraftState?.feed : copyDraftState?.stories?.[slideIdx];
  if (slotCopy && copyDraftDirty) {
    if (slotCopy.tag) params.set('overrideTag', slotCopy.tag);
    if (slotCopy.headline) params.set('overrideHeadline', slotCopy.headline);
    if (slotCopy.accent !== undefined) params.set('overrideAccent', slotCopy.accent);
    if (slotCopy.detailDescription) params.set('overrideDetail', slotCopy.detailDescription);
    if (slotCopy.ctaLabel) params.set('overrideCta', slotCopy.ctaLabel);
  }
  if (authToken) params.set('token', authToken);
  return `${API_BASE}/api/templates/${encodeURIComponent(tplId)}/preview?${params.toString()}`;
}

function pushInstantFsStyleToIframe() {
  const eff = getFsTargetStyleObject();
  updateFsPhotoOverlayBox();
  const ifr = $('fsDesignIframe');
  if (!ifr || !ifr.contentWindow) return;
  try {
    ifr.contentWindow.postMessage({
      type: 'trimix-live-style',
      fontScale: eff.fontScale ?? 1.0,
      logoScale: eff.logoScale ?? 1.0,
      textSizes: eff.textSizes || {},
      productImageConfig: eff.productImageConfig || {}
    }, '*');
  } catch {}
}

function fitFullScreenIframe() {
  const modal = $('fullScreenDesignModal');
  const vp = $('fsCanvasViewport');
  const ifr = $('fsDesignIframe');
  const stage = $('fsStageArea');
  if (!modal || !vp || !ifr || !stage || !fsModalOpen) return;
  const maxW = Math.max(240, stage.clientWidth - 28);
  const maxH = Math.max(260, stage.clientHeight - 16);
  const isFeed = getFsEffectiveFormat() === 'feed';
  const aspect = isFeed ? 1 : (9 / 16);
  let targetH = maxH;
  let targetW = targetH * aspect;
  if (targetW > maxW) {
    targetW = maxW;
    targetH = targetW / aspect;
  }
  vp.style.width = `${Math.round(targetW)}px`;
  vp.style.height = `${Math.round(targetH)}px`;
  ifr.style.width = '1080px';
  ifr.style.height = isFeed ? '1080px' : '1920px';
  ifr.style.transform = `scale(${targetW / 1080})`;
  updateFsPhotoOverlayBox();
}

window.addEventListener('resize', () => {
  if (fsModalOpen) fitFullScreenIframe();
});

function updateFsPhotoOverlayBox() {
  const box = $('fsPhotoBox');
  const badge = $('fsPhotoBadge');
  const surf = $('fsDragSurface');
  const chip = $('fsGrabStatusChip');
  const relBtn = $('btnFsReleaseGrab');
  if (!box || !surf) return;
  const b = getActiveBrandObj();
  const hasPhoto = (b?.products || []).some((p) => p?.imageUrl);
  box.style.display = hasPhoto ? 'flex' : 'none';
  if (chip) {
    chip.style.display = hasPhoto ? 'inline-flex' : 'none';
    chip.textContent = fsPhotoGrabbed
      ? '✥ Foto tomada · Arrastra para mover'
      : 'Mantén 2s la foto para agarrar y mover';
    chip.classList.toggle('is-grabbed', fsPhotoGrabbed);
  }
  if (relBtn) relBtn.style.display = (hasPhoto && fsPhotoGrabbed) ? 'inline-flex' : 'none';
  surf.classList.toggle('is-grabbed', fsPhotoGrabbed);
  box.classList.toggle('is-grabbed', fsPhotoGrabbed);
  if (!hasPhoto) return;
  const eff = getFsTargetStyleObject();
  const pic = eff.productImageConfig || {};
  const posX = Math.max(8, Math.min(92, Number(pic.posX ?? 50)));
  const posY = Math.max(10, Math.min(88, Number(pic.posY ?? 24)));
  const sizePct = Math.max(16, Math.min(72, Number(pic.sizePct ?? 36)));
  box.style.left = `${posX}%`;
  box.style.top = `${posY}%`;
  box.style.width = `${sizePct}%`;
  box.style.height = getFsEffectiveFormat() === 'feed'
    ? `${sizePct}%`
    : `${Math.min(48, Math.round(sizePct * (1080 / 1920)))}%`;
  if (badge) {
    badge.textContent = fsPhotoGrabbed ? `✥ Tomada (${posX}%, ${posY}%)` : 'Mantén 2s para agarrar';
  }
}

function reloadFullScreenIframe() {
  const ifr = $('fsDesignIframe');
  if (!ifr || !fsModalOpen) return;
  const tplId = getFsActiveTemplateId();
  const tplObj = myTemplates.find((x) => x.id === tplId);
  const scopeLabel = fsScope === 'stories_all'
    ? `3 Historias juntas (Viendo H${fsPreviewSlideIndex + 1})`
    : fsScope === 'feed'
      ? 'Post Cuadrado 1:1'
      : `Historia ${getFsEffectiveSlideIndex() + 1} individual`;
  if ($('fsStudioTitle')) $('fsStudioTitle').textContent = `${tplObj?.name || tplId} · ${scopeLabel}`;
  document.querySelectorAll('[data-fs-scope]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fsScope === fsScope);
  });
  if ($('fsSlidePreviewPills')) {
    $('fsSlidePreviewPills').style.display = fsScope === 'stories_all' ? 'inline-flex' : 'none';
  }
  document.querySelectorAll('[data-fs-slide]').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.fsSlide) === fsPreviewSlideIndex);
  });
  fitFullScreenIframe();
  ifr.src = buildFsPreviewUrl();
}

function openFullScreenDesignEditor() {
  const modal = $('fullScreenDesignModal');
  const b = getActiveBrandObj();
  if (!modal || !b) return;
  fsModalOpen = true;
  fsPhotoGrabbed = false;
  fsDraggingNow = false;
  fsActiveTool = '';
  fsScope = liveDesignFormat === 'feed' ? 'feed' : 'stories_all';
  fsPreviewSlideIndex = 0;
  const domCfg = collectFlyerStyleConfigFromDom();
  fsWorkingConfig = JSON.parse(JSON.stringify({
    ...domCfg,
    ...(b.flyerStyleConfig?.storyOverrides ? { storyOverrides: b.flyerStyleConfig.storyOverrides } : {}),
    ...(b.flyerStyleConfig?.feedOverride ? { feedOverride: b.flyerStyleConfig.feedOverride } : {})
  }));
  fsSnapshotBeforeOpen = {
    storyTemplateId: b.storyTemplateId,
    feedTemplateId: b.feedTemplateId,
    flyerStyleConfig: JSON.parse(JSON.stringify(fsWorkingConfig)),
    copyDraft: copyDraftState ? JSON.parse(JSON.stringify(copyDraftState)) : null,
    copyDirty: copyDraftDirty
  };
  setFsDirty(false);
  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';
  if ($('fsToolDrawer')) $('fsToolDrawer').style.display = 'none';
  document.querySelectorAll('[data-fs-tool]').forEach((el) => el.classList.remove('active'));
  if (!copyDraftState || copyDraftBrandId !== activeBrandId) {
    loadCopyDraftFromServer({ resetDirty: false }).catch(() => {});
  }
  reloadFullScreenIframe();
}

async function applyFullScreenChanges({ closeAfter = false } = {}) {
  if (!activeBrandId || !fsWorkingConfig) {
    if (closeAfter) closeFullScreenDesignEditor();
    return;
  }
  const b = getActiveBrandObj();
  const nextStoryTpl = b?.storyTemplateId || 'glass-pink';
  const nextFeedTpl = fsWorkingConfig.feedOverride?.templateId || b?.feedTemplateId || nextStoryTpl;
  try {
    await api('/api/brands', {
      method: 'POST',
      body: JSON.stringify({
        id: activeBrandId,
        storyTemplateId: nextStoryTpl,
        feedTemplateId: nextFeedTpl,
        flyerStyleConfig: fsWorkingConfig
      })
    });
    setFsDirty(false);
    suppressTabDirty = true;
    await refreshSessionAndBrands();
    captureTabSnapshotsForBrand(getActiveBrandObj());
    suppressTabDirty = false;
    if (closeAfter) closeFullScreenDesignEditor();
  } catch (err) {
    suppressTabDirty = false;
    alert(err.message || 'No se pudieron aplicar los cambios.');
  }
}

function discardFullScreenChanges() {
  if (!fsSnapshotBeforeOpen) return;
  const b = getActiveBrandObj();
  if (b) {
    b.storyTemplateId = fsSnapshotBeforeOpen.storyTemplateId;
    b.feedTemplateId = fsSnapshotBeforeOpen.feedTemplateId;
    b.flyerStyleConfig = JSON.parse(JSON.stringify(fsSnapshotBeforeOpen.flyerStyleConfig));
  }
  fsWorkingConfig = JSON.parse(JSON.stringify(fsSnapshotBeforeOpen.flyerStyleConfig));
  if (fsSnapshotBeforeOpen.copyDraft) {
    copyDraftState = JSON.parse(JSON.stringify(fsSnapshotBeforeOpen.copyDraft));
    copyDraftDirty = fsSnapshotBeforeOpen.copyDirty;
  }
  setFsDirty(false);
  reloadFullScreenIframe();
  if (fsActiveTool) renderFsToolDrawer(fsActiveTool);
}

function closeFullScreenDesignEditor() {
  const modal = $('fullScreenDesignModal');
  if (!modal) return;
  cancelFsHold();
  fsModalOpen = false;
  fsPhotoGrabbed = false;
  fsDraggingNow = false;
  modal.style.display = 'none';
  document.body.style.overflow = '';
  scheduleLiveDesignPreviewReload(true);
}

function cancelFsHold() {
  if (fsHoldTimer) { clearTimeout(fsHoldTimer); fsHoldTimer = null; }
  if (fsHoldRaf) { cancelAnimationFrame(fsHoldRaf); fsHoldRaf = null; }
  if ($('fsHoldRing')) $('fsHoldRing').style.display = 'none';
}

function renderFsToolDrawer(tool) {
  const drawer = $('fsToolDrawer');
  if (!drawer) return;
  if (!tool) {
    drawer.style.display = 'none';
    drawer.innerHTML = '';
    return;
  }
  const eff = getFsTargetStyleObject();
  const activeTplId = getFsActiveTemplateId();
  const tplObj = myTemplates.find((x) => x.id === activeTplId);
  const slots = Array.isArray(tplObj?.textSlots) && tplObj.textSlots.length ? tplObj.textSlots : ALL_TEXT_SLOTS_FALLBACK;
  const fmt = getFsEffectiveFormat();
  const slideIdx = getFsEffectiveSlideIndex();
  const scopeTag = fsScope === 'stories_all'
    ? 'Las 3 Historias'
    : fsScope === 'feed'
      ? 'Post 1:1'
      : `Historia ${slideIdx + 1}`;

  let bodyHtml = '';
  if (tool === 'photo') {
    const pic = eff.productImageConfig || {};
    bodyHtml = `
      <div class="fs-drawer-head">
        <strong>Foto de producto · ${escHtml(scopeTag)} (mantén 2s para mover)</strong>
        <button type="button" class="fs-drawer-close" data-fs-close-drawer>Ocultar</button>
      </div>
      <div class="fs-drawer-grid">
        <div>
          <label>Posición X: <span id="fsLblX">${pic.posX ?? 50}%</span></label>
          <input type="range" min="8" max="92" step="1" value="${pic.posX ?? 50}" id="fsRngX" />
        </div>
        <div>
          <label>Posición Y: <span id="fsLblY">${pic.posY ?? 24}%</span></label>
          <input type="range" min="10" max="88" step="1" value="${pic.posY ?? 24}" id="fsRngY" />
        </div>
        <div>
          <label>Tamaño de imagen: <span id="fsLblSize">${pic.sizePct ?? 36}%</span></label>
          <input type="range" min="16" max="72" step="1" value="${pic.sizePct ?? 36}" id="fsRngSize" />
        </div>
        <div>
          <label>Ajuste con el contenido</label>
          <select id="fsSelWrap">
            <option value="tight" ${pic.wrapMode !== 'front' ? 'selected' : ''}>Ajuste estrecho (pegado a la imagen)</option>
            <option value="front" ${pic.wrapMode === 'front' ? 'selected' : ''}>Al frente (delante de elementos)</option>
          </select>
        </div>
        <div>
          <label>Marco de la imagen</label>
          <select id="fsSelFrame">
            <option value="framed" ${(pic.frameMode || 'framed') === 'framed' ? 'selected' : ''}>Con marco (grosor ajustable)</option>
            <option value="feathered" ${pic.frameMode === 'feathered' ? 'selected' : ''}>Sin marco (borde difuminado)</option>
            <option value="none" ${pic.frameMode === 'none' ? 'selected' : ''}>Sin marco (eliminación completa)</option>
          </select>
        </div>
        ${(pic.frameMode || 'framed') === 'framed' ? `
          <div>
            <label>Grosor del borde: <span id="fsLblBw">${pic.borderWidth ?? 6}px</span></label>
            <input type="range" min="0" max="24" step="1" value="${pic.borderWidth ?? 6}" id="fsRngBw" />
          </div>
          <div>
            <label>Color del borde</label>
            <input type="color" value="${escHtml(pic.borderColor || '#ffffff')}" id="fsColBorder" style="height:34px;width:64px;padding:2px;" />
          </div>
        ` : ''}
        ${pic.frameMode !== 'feathered' ? `
          <div>
            <label>Esquinas redondeadas: <span id="fsLblBr">${pic.borderRadius ?? 20}%</span></label>
            <input type="range" min="0" max="50" step="2" value="${pic.borderRadius ?? 20}" id="fsRngBr" />
          </div>
        ` : ''}
      </div>
    `;
  } else if (tool === 'text') {
    const slotCopy = fmt === 'feed' ? (copyDraftState?.feed || {}) : (copyDraftState?.stories?.[slideIdx] || {});
    bodyHtml = `
      <div class="fs-drawer-head">
        <strong>Textos y tamaños · ${escHtml(scopeTag)}</strong>
        <button type="button" class="fs-drawer-close" data-fs-close-drawer>Ocultar</button>
      </div>
      <div class="fs-drawer-grid" style="margin-bottom:10px;">
        <div>
          <label>Titular principal (en vivo)</label>
          <input type="text" id="fsTxtHeadline" value="${escHtml(slotCopy.headline || '')}" placeholder="Titular..." />
        </div>
        <div>
          <label>Subtítulo / Acento (en vivo)</label>
          <input type="text" id="fsTxtAccent" value="${escHtml(slotCopy.accent || '')}" placeholder="Subtítulo..." />
        </div>
        <div>
          <label>Botón CTA (en vivo)</label>
          <input type="text" id="fsTxtCta" value="${escHtml(slotCopy.ctaLabel || '')}" placeholder="SOLICITAR AHORA" />
        </div>
        <div>
          <label>Escala general: <span id="fsLblFont">${Math.round((eff.fontScale ?? 1.0) * 100)}%</span></label>
          <input type="range" min="65" max="165" step="5" value="${Math.round((eff.fontScale ?? 1.0) * 100)}" id="fsRngFont" />
        </div>
        ${slots.map((s) => {
          const pct = Math.round((Number(eff.textSizes?.[s.id]) || 1.0) * 100);
          return `<div>
            <label>${escHtml(s.label)}: <span id="fsLblSlot_${escHtml(s.id)}">${pct}%</span></label>
            <input type="range" min="55" max="185" step="5" value="${pct}" data-fs-slot="${escHtml(s.id)}" />
          </div>`;
        }).join('')}
      </div>
    `;
  } else if (tool === 'colors') {
    const cv = eff.colorVariation || {};
    bodyHtml = `
      <div class="fs-drawer-head">
        <strong>Paletas y degradados · ${escHtml(scopeTag)}</strong>
        <button type="button" class="fs-drawer-close" data-fs-close-drawer>Ocultar</button>
      </div>
      <div class="fs-drawer-grid">
        <div>
          <label>Modo de color</label>
          <select id="fsSelColMode">
            <option value="original" ${cv.mode !== 'random' ? 'selected' : ''}>Colores originales</option>
            <option value="random" ${cv.mode === 'random' ? 'selected' : ''}>48 paletas aleatorias Pro</option>
          </select>
        </div>
        <div>
          <label>Acabado</label>
          <select id="fsSelColFill">
            <option value="gradient" ${(cv.fillMode || 'gradient') === 'gradient' ? 'selected' : ''}>Degradado: color a otro color</option>
            <option value="gradient_transparent" ${cv.fillMode === 'gradient_transparent' ? 'selected' : ''}>Degradado: color a transparente</option>
            <option value="solid" ${cv.fillMode === 'solid' ? 'selected' : ''}>Color fijo uniforme</option>
          </select>
        </div>
        ${cv.mode === 'random' ? `
          <div>
            <label>Frecuencia</label>
            <select id="fsSelColFreq">
              <option value="per_piece" ${cv.frequency !== 'daily' ? 'selected' : ''}>Distinta en cada Historia/Post</option>
              <option value="daily" ${cv.frequency === 'daily' ? 'selected' : ''}>Cambiar 1 vez al día</option>
            </select>
          </div>
          <div style="display:flex;align-items:flex-end;">
            <button type="button" id="fsBtnNextPal" class="fs-release-btn" style="background:#ec4899;width:100%;">✦ Probar otra paleta aleatoria</button>
          </div>
        ` : ''}
      </div>
    `;
  } else if (tool === 'logo') {
    bodyHtml = `
      <div class="fs-drawer-head">
        <strong>Logo en el flyer · ${escHtml(scopeTag)}</strong>
        <button type="button" class="fs-drawer-close" data-fs-close-drawer>Ocultar</button>
      </div>
      <div class="fs-drawer-grid">
        <div>
          <label>Versión del logo</label>
          <select id="fsSelLogoVar">
            <option value="auto" ${(eff.logoVariant || 'auto') === 'auto' ? 'selected' : ''}>Automático (Light / Dark)</option>
            <option value="light" ${eff.logoVariant === 'light' ? 'selected' : ''}>Siempre Logo Light</option>
            <option value="dark" ${eff.logoVariant === 'dark' ? 'selected' : ''}>Siempre Logo Dark</option>
            <option value="none" ${eff.logoVariant === 'none' ? 'selected' : ''}>Sin logo</option>
          </select>
        </div>
        <div>
          <label>Tamaño del logo: <span id="fsLblLogo">${Math.round((eff.logoScale ?? 1.0) * 100)}%</span></label>
          <input type="range" min="60" max="180" step="5" value="${Math.round((eff.logoScale ?? 1.0) * 100)}" id="fsRngLogo" />
        </div>
      </div>
    `;
  } else if (tool === 'template') {
    bodyHtml = `
      <div class="fs-drawer-head">
        <strong>Cambiar plantilla en vivo · ${escHtml(scopeTag)}</strong>
        <button type="button" class="fs-drawer-close" data-fs-close-drawer>Ocultar</button>
      </div>
      <div class="fs-tpl-strip">
        ${myTemplates.map((t) => {
          const thumb = t.thumbFeedUrl ? (/^https?:/i.test(t.thumbFeedUrl) ? t.thumbFeedUrl : `${API_BASE}${t.thumbFeedUrl}`) : '';
          return `<button type="button" class="fs-tpl-thumb ${t.id === activeTplId ? 'active' : ''}" data-fs-pick-tpl="${escHtml(t.id)}" title="${escHtml(t.name)}">
            ${thumb ? `<img src="${escHtml(thumb)}" alt="${escHtml(t.name)}" loading="lazy" />` : ''}
            <span>${escHtml(t.name)}</span>
          </button>`;
        }).join('')}
      </div>
    `;
  }

  drawer.innerHTML = bodyHtml;
  drawer.style.display = 'block';

  drawer.querySelector('[data-fs-close-drawer]')?.addEventListener('click', () => {
    fsActiveTool = '';
    document.querySelectorAll('[data-fs-tool]').forEach((b) => b.classList.remove('active'));
    renderFsToolDrawer('');
  });

  // Photo controls
  const updatePicProp = (key, val, instant = true) => {
    patchFsWorkingStyle((t, base) => {
      t.productImageConfig = { ...(base?.productImageConfig || {}), ...(t.productImageConfig || {}), [key]: val };
    });
    if (instant) pushInstantFsStyleToIframe();
    else reloadFullScreenIframe();
  };

  $('fsRngX')?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if ($('fsLblX')) $('fsLblX').textContent = `${v}%`;
    updatePicProp('posX', v, true);
  });
  $('fsRngY')?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if ($('fsLblY')) $('fsLblY').textContent = `${v}%`;
    updatePicProp('posY', v, true);
  });
  $('fsRngSize')?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if ($('fsLblSize')) $('fsLblSize').textContent = `${v}%`;
    updatePicProp('sizePct', v, true);
  });
  $('fsSelWrap')?.addEventListener('change', (e) => updatePicProp('wrapMode', e.target.value, false));
  $('fsSelFrame')?.addEventListener('change', (e) => {
    updatePicProp('frameMode', e.target.value, false);
    renderFsToolDrawer('photo');
  });
  $('fsRngBw')?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if ($('fsLblBw')) $('fsLblBw').textContent = `${v}px`;
    updatePicProp('borderWidth', v, true);
  });
  $('fsColBorder')?.addEventListener('input', (e) => updatePicProp('borderColor', e.target.value, true));
  $('fsRngBr')?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if ($('fsLblBr')) $('fsLblBr').textContent = `${v}%`;
    updatePicProp('borderRadius', v, true);
  });

  // Live text editing + sizes
  let fsTextReloadTimer = null;
  const bindLiveCopyField = (elId, fieldName) => {
    $(elId)?.addEventListener('input', (e) => {
      if (!copyDraftState) return;
      const val = e.target.value;
      if (fmt === 'feed') {
        if (!copyDraftState.feed) copyDraftState.feed = {};
        copyDraftState.feed[fieldName] = val;
      } else if (fsScope === 'stories_all') {
        (copyDraftState.stories || []).forEach((s) => { if (s) s[fieldName] = val; });
      } else if (copyDraftState.stories?.[slideIdx]) {
        copyDraftState.stories[slideIdx][fieldName] = val;
      }
      markCopyDraftDirty();
      setFsDirty(true);
      clearTimeout(fsTextReloadTimer);
      fsTextReloadTimer = setTimeout(() => reloadFullScreenIframe(), 350);
    });
  };
  bindLiveCopyField('fsTxtHeadline', 'headline');
  bindLiveCopyField('fsTxtAccent', 'accent');
  bindLiveCopyField('fsTxtCta', 'ctaLabel');

  $('fsRngFont')?.addEventListener('input', (e) => {
    const v = Number(e.target.value) / 100;
    if ($('fsLblFont')) $('fsLblFont').textContent = `${e.target.value}%`;
    patchFsWorkingStyle((t) => { t.fontScale = v; });
    pushInstantFsStyleToIframe();
  });

  drawer.querySelectorAll('[data-fs-slot]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const sid = inp.dataset.fsSlot;
      const v = Number(inp.value) / 100;
      if ($(`fsLblSlot_${sid}`)) $(`fsLblSlot_${sid}`).textContent = `${inp.value}%`;
      patchFsWorkingStyle((t, base) => {
        t.textSizes = { ...(base?.textSizes || {}), ...(t.textSizes || {}), [sid]: v };
      });
      pushInstantFsStyleToIframe();
    });
  });

  // Colors
  $('fsSelColMode')?.addEventListener('change', (e) => {
    patchFsWorkingStyle((t, base) => {
      t.colorVariation = { ...(base?.colorVariation || {}), ...(t.colorVariation || {}), mode: e.target.value };
    });
    reloadFullScreenIframe();
    renderFsToolDrawer('colors');
  });
  $('fsSelColFill')?.addEventListener('change', (e) => {
    patchFsWorkingStyle((t, base) => {
      t.colorVariation = { ...(base?.colorVariation || {}), ...(t.colorVariation || {}), fillMode: e.target.value };
    });
    reloadFullScreenIframe();
  });
  $('fsSelColFreq')?.addEventListener('change', (e) => {
    patchFsWorkingStyle((t, base) => {
      t.colorVariation = { ...(base?.colorVariation || {}), ...(t.colorVariation || {}), frequency: e.target.value };
    });
    reloadFullScreenIframe();
  });
  $('fsBtnNextPal')?.addEventListener('click', () => {
    liveDesignSeedSalt += 1;
    reloadFullScreenIframe();
  });

  // Logo
  $('fsSelLogoVar')?.addEventListener('change', (e) => {
    patchFsWorkingStyle((t) => { t.logoVariant = e.target.value; });
    reloadFullScreenIframe();
  });
  $('fsRngLogo')?.addEventListener('input', (e) => {
    const v = Number(e.target.value) / 100;
    if ($('fsLblLogo')) $('fsLblLogo').textContent = `${e.target.value}%`;
    patchFsWorkingStyle((t) => { t.logoScale = v; });
    pushInstantFsStyleToIframe();
  });

  // Template picker strip
  drawer.querySelectorAll('[data-fs-pick-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTpl = btn.dataset.fsPickTpl;
      if (!nextTpl) return;
      const b = getActiveBrandObj();
      if (fsScope === 'stories_all' && b) {
        b.storyTemplateId = nextTpl;
        if (!fsWorkingConfig?.feedOverride?.templateId) b.feedTemplateId = nextTpl;
        setFsDirty(true);
      } else {
        patchFsWorkingStyle((t) => { t.templateId = nextTpl; });
      }
      reloadFullScreenIframe();
      renderFsToolDrawer('template');
    });
  });
}

$('btnOpenFullScreenEditor')?.addEventListener('click', openFullScreenDesignEditor);
$('liveDesignViewport')?.addEventListener('click', () => {
  if (photoDragModeActive) return;
  openFullScreenDesignEditor();
});
$('btnFsApply')?.addEventListener('click', () => applyFullScreenChanges({ closeAfter: false }));
$('btnFsDiscard')?.addEventListener('click', discardFullScreenChanges);
$('btnCloseFullScreenEditor')?.addEventListener('click', async () => {
  if (fsDirty) await applyFullScreenChanges({ closeAfter: true });
  else closeFullScreenDesignEditor();
});

document.querySelectorAll('[data-fs-scope]').forEach((btn) => {
  btn.addEventListener('click', () => {
    fsScope = btn.dataset.fsScope || 'stories_all';
    reloadFullScreenIframe();
    if (fsActiveTool) renderFsToolDrawer(fsActiveTool);
  });
});

document.querySelectorAll('[data-fs-slide]').forEach((btn) => {
  btn.addEventListener('click', () => {
    fsPreviewSlideIndex = Number(btn.dataset.fsSlide) || 0;
    reloadFullScreenIframe();
    if (fsActiveTool === 'text') renderFsToolDrawer('text');
  });
});

document.querySelectorAll('[data-fs-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tool = btn.dataset.fsTool || '';
    fsActiveTool = fsActiveTool === tool ? '' : tool;
    document.querySelectorAll('[data-fs-tool]').forEach((b) => b.classList.toggle('active', b.dataset.fsTool === fsActiveTool));
    renderFsToolDrawer(fsActiveTool);
  });
});

$('btnFsReleaseGrab')?.addEventListener('click', () => {
  fsPhotoGrabbed = false;
  fsDraggingNow = false;
  updateFsPhotoOverlayBox();
});

// Mantener presionado 2 segundos sobre la imagen -> queda tomada para arrastrar libremente
(function initFsTwoSecondGrabDrag() {
  const surf = $('fsDragSurface');
  const ring = $('fsHoldRing');
  const ringProg = $('fsHoldRingProg');
  if (!surf) return;

  const movePhotoToPointer = (ev) => {
    const rect = surf.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xPct = Math.max(8, Math.min(92, Math.round(((ev.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.max(10, Math.min(88, Math.round(((ev.clientY - rect.top) / rect.height) * 100)));
    patchFsWorkingStyle((t, base) => {
      t.productImageConfig = { ...(base?.productImageConfig || {}), ...(t.productImageConfig || {}), posX: xPct, posY: yPct };
    });
    if ($('fsRngX')) $('fsRngX').value = String(xPct);
    if ($('fsLblX')) $('fsLblX').textContent = `${xPct}%`;
    if ($('fsRngY')) $('fsRngY').value = String(yPct);
    if ($('fsLblY')) $('fsLblY').textContent = `${yPct}%`;
    pushInstantFsStyleToIframe();
  };

  const animateRing = () => {
    const elapsed = performance.now() - fsHoldStartMs;
    const pct = Math.min(1, elapsed / 2000);
    if (ringProg) ringProg.style.strokeDashoffset = String(113.1 * (1 - pct));
    if (pct < 1 && fsHoldTimer) {
      fsHoldRaf = requestAnimationFrame(animateRing);
    }
  };

  surf.addEventListener('pointerdown', (ev) => {
    const b = getActiveBrandObj();
    const hasPhoto = (b?.products || []).some((p) => p?.imageUrl);
    if (!hasPhoto) return;

    if (fsPhotoGrabbed) {
      fsDraggingNow = true;
      surf.setPointerCapture?.(ev.pointerId);
      movePhotoToPointer(ev);
      return;
    }

    const rect = surf.getBoundingClientRect();
    fsHoldStartPt = { x: ev.clientX, y: ev.clientY };
    fsHoldStartMs = performance.now();
    if (ring) {
      ring.style.left = `${ev.clientX - rect.left}px`;
      ring.style.top = `${ev.clientY - rect.top}px`;
      ring.style.display = 'block';
    }
    if (ringProg) ringProg.style.strokeDashoffset = '113.1';
    surf.setPointerCapture?.(ev.pointerId);

    fsHoldTimer = setTimeout(() => {
      fsHoldTimer = null;
      if (ring) ring.style.display = 'none';
      fsPhotoGrabbed = true;
      fsDraggingNow = true;
      updateFsPhotoOverlayBox();
    }, 2000);
    fsHoldRaf = requestAnimationFrame(animateRing);
  });

  surf.addEventListener('pointermove', (ev) => {
    if (fsPhotoGrabbed && fsDraggingNow) {
      movePhotoToPointer(ev);
      return;
    }
    if (fsHoldTimer && fsHoldStartPt) {
      const dist = Math.hypot(ev.clientX - fsHoldStartPt.x, ev.clientY - fsHoldStartPt.y);
      if (dist > 26) cancelFsHold();
    }
  });

  const endPointer = () => {
    cancelFsHold();
    if (fsDraggingNow) {
      fsDraggingNow = false;
    }
  };
  surf.addEventListener('pointerup', endPointer);
  surf.addEventListener('pointercancel', endPointer);
})();

// =========================================================================
// CHAT BOT IA (BETA) — CONFIGURACIÓN POR PÁGINA, PDFs Y PROBADOR EN VIVO
// =========================================================================
let cbGlobalConfigCache = null;

async function ensureChatbotGlobalConfig() {
  if (cbGlobalConfigCache) return cbGlobalConfigCache;
  try {
    cbGlobalConfigCache = await api('/api/chatbot/config');
  } catch {
    cbGlobalConfigCache = {
      webhookUrl: `${API_BASE || window.location.origin}/api/chatbot/webhook`,
      verifyToken: 'trimix_chatbot_meta_verify_2026'
    };
  }
  return cbGlobalConfigCache;
}

function updateChatbotUiToggles() {
  const isOn = Boolean($('chkCbEnabled')?.checked);
  if ($('cbMasterBar')) $('cbMasterBar').classList.toggle('is-on', isOn);
  if ($('cbPowerLabel')) $('cbPowerLabel').textContent = isOn ? 'Chat Bot encendido' : 'Chat Bot apagado';
  if ($('cbPowerStatusPill')) {
    $('cbPowerStatusPill').textContent = isOn ? 'Activo' : 'Desactivado';
    $('cbPowerStatusPill').className = `badge ${isOn ? 'ok' : ''}`;
  }
  if ($('cbTileFb')) $('cbTileFb').classList.toggle('on', Boolean($('chkCbFb')?.checked));
  if ($('cbTileIg')) $('cbTileIg').classList.toggle('on', Boolean($('chkCbIg')?.checked));
  if ($('cbTileWa')) $('cbTileWa').classList.toggle('on', Boolean($('chkCbWa')?.checked));
  if ($('cbWhatsappConfigWrap')) {
    $('cbWhatsappConfigWrap').style.display = $('chkCbWa')?.checked ? 'block' : 'none';
  }
  if ($('cbCommentsSubOptions')) {
    $('cbCommentsSubOptions').style.display = $('chkCbCommentsEnabled')?.checked ? 'flex' : 'none';
  }
}

function renderChatbotSection() {
  const b = getActiveBrandObj();
  if (!b) return;
  const cb = b.chatbot || {};
  const c = b.credentials || {};
  const fbName = c.facebook?.oauthPageName || b.name || 'Mi Página';

  if ($('cbActivePagePill')) $('cbActivePagePill').textContent = `Activa: ${fbName}`;
  if ($('cbCurrentBrandName')) $('cbCurrentBrandName').textContent = fbName;

  const pagesEl = $('cbPagesSelectorList');
  if (pagesEl) {
    pagesEl.innerHTML = brands.map((br) => {
      const isAct = br.id === b.id;
      const bName = br.credentials?.facebook?.oauthPageName || br.name || 'Sin nombre';
      const bPort = br.metaPortfolioName || br.credentials?.facebook?.oauthPortfolioName || '';
      const bCb = br.chatbot || {};
      const chs = [];
      if (bCb.channels?.facebook !== false) chs.push('FB');
      if (bCb.channels?.instagram !== false) chs.push('IG');
      if (bCb.channels?.whatsapp) chs.push('WA');
      if (bCb.comments?.enabled) chs.push('Comentarios');
      const docsN = (bCb.knowledgeDocs?.length || 0);
      return `
        <button type="button" class="cb-page-item ${isAct ? 'active' : ''}" data-cb-brand="${escHtml(br.id)}">
          <div class="cb-page-item-left">
            <span class="cb-page-dot ${bCb.enabled ? 'on' : ''}"></span>
            <div class="page-row-info">
              <strong>${escHtml(bName)}</strong>
              <span>${bPort ? `${escHtml(bPort)} · ` : ''}${chs.length ? chs.join(' · ') : 'Sin canales'} · ${docsN} PDF bot</span>
            </div>
          </div>
          <span class="badge ${bCb.enabled ? 'ok' : ''}">${bCb.enabled ? 'Encendido' : 'Apagado'}</span>
        </button>
      `;
    }).join('');
    pagesEl.querySelectorAll('[data-cb-brand]').forEach((btn) => {
      btn.addEventListener('click', () => switchActiveBrand(btn.dataset.cbBrand));
    });
  }

  if ($('chkCbEnabled')) $('chkCbEnabled').checked = Boolean(cb.enabled);
  if ($('chkCbFb')) $('chkCbFb').checked = cb.channels?.facebook !== false;
  if ($('chkCbIg')) $('chkCbIg').checked = cb.channels?.instagram !== false;
  if ($('chkCbWa')) $('chkCbWa').checked = Boolean(cb.channels?.whatsapp);
  if ($('cbWaPhoneNumberId')) $('cbWaPhoneNumberId').value = cb.whatsappConfig?.phoneNumberId || '';
  if ($('cbWaDisplayPhone')) $('cbWaDisplayPhone').value = cb.whatsappConfig?.displayPhone || '';

  if ($('chkCbCommentsEnabled')) $('chkCbCommentsEnabled').checked = Boolean(cb.comments?.enabled);
  if ($('chkCbCommentsFb')) $('chkCbCommentsFb').checked = cb.comments?.facebook !== false;
  if ($('chkCbCommentsIg')) $('chkCbCommentsIg').checked = cb.comments?.instagram !== false;
  if ($('chkCbCommentsDm')) $('chkCbCommentsDm').checked = Boolean(cb.comments?.replyInPrivateDm);

  if ($('chkCbUseChatbotPdfs')) $('chkCbUseChatbotPdfs').checked = cb.useChatbotPdfs !== false;
  if ($('chkCbUseBrandCatalog')) $('chkCbUseBrandCatalog').checked = cb.useBrandCatalog !== false;
  if ($('cbToneSelect')) $('cbToneSelect').value = cb.tone || 'amigable';
  if ($('cbWelcomeInput')) {
    $('cbWelcomeInput').value = cb.welcomeMessage || '';
    autoGrowTextarea($('cbWelcomeInput'), 56);
  }
  if ($('cbCustomInstructions')) {
    $('cbCustomInstructions').value = cb.customInstructions || '';
    autoGrowTextarea($('cbCustomInstructions'), 160);
  }
  updateChatbotSourcesBadges();

  if ($('cbFbConnBadge')) {
    const ok = Boolean(c.facebook?.oauthConnected);
    $('cbFbConnBadge').textContent = ok ? 'Conectado' : 'Sin conectar';
    $('cbFbConnBadge').className = `badge ${ok ? 'ok' : ''}`;
  }
  if ($('cbIgConnBadge')) {
    const ok = Boolean(c.instagram?.oauthConnected);
    $('cbIgConnBadge').textContent = ok ? (c.instagram?.oauthUsername || 'Conectado') : 'Sin conectar';
    $('cbIgConnBadge').className = `badge ${ok ? 'ok' : ''}`;
  }
  if ($('cbWaConnBadge')) {
    const ok = Boolean(cb.whatsappConfig?.phoneNumberId);
    $('cbWaConnBadge').textContent = ok ? 'ID listo' : 'Beta';
    $('cbWaConnBadge').className = `badge ${ok ? 'ok' : ''}`;
  }

  const pdfList = $('cbPdfList');
  if (pdfList) {
    const docs = Array.isArray(cb.knowledgeDocs) ? cb.knowledgeDocs : [];
    if (!docs.length) {
      pdfList.innerHTML = '<p class="muted-sub">Aún no has subido un PDF dedicado al Chat Bot de esta página. Sube uno arriba para entrenar sus respuestas.</p>';
    } else {
      pdfList.innerHTML = docs.map((d) => {
        const tokQ = authToken ? `token=${encodeURIComponent(authToken)}` : '';
        const viewUrl = `${API_BASE}/api/brands/${encodeURIComponent(b.id)}/chatbot/pdf/${encodeURIComponent(d.id)}/download${tokQ ? `?${tokQ}` : ''}`;
        const dlUrl = `${API_BASE}/api/brands/${encodeURIComponent(b.id)}/chatbot/pdf/${encodeURIComponent(d.id)}/download?download=1${tokQ ? `&${tokQ}` : ''}`;
        return `
          <div class="cb-pdf-row">
            <div>
              <strong>📄 ${escHtml(d.fileName)}</strong>
              <span>${d.numPages || 1} pág. · ${d.productsCount || 0} productos detectados</span>
            </div>
            <div class="inline-actions" style="flex-wrap:wrap;">
              <a href="${escHtml(viewUrl)}" target="_blank" rel="noopener" class="btn-subtle btn-sm">Ver PDF</a>
              <a href="${escHtml(dlUrl)}" download="${escHtml(d.fileName || 'conocimiento.pdf')}" class="btn-subtle btn-sm">Descargar</a>
              <button type="button" class="text-btn danger" data-cb-del-pdf="${escHtml(d.id)}">Eliminar</button>
            </div>
          </div>
        `;
      }).join('');
      pdfList.querySelectorAll('[data-cb-del-pdf]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('¿Quitar este PDF de la base de conocimiento del Chat Bot?')) return;
          try {
            await api(`/api/brands/${encodeURIComponent(b.id)}/chatbot/pdf/${encodeURIComponent(btn.dataset.cbDelPdf)}`, { method: 'DELETE' });
            if ($('cbPdfMsg')) $('cbPdfMsg').textContent = 'PDF eliminado del Chat Bot.';
            await refreshSessionAndBrands();
          } catch (err) {
            if ($('cbPdfMsg')) $('cbPdfMsg').textContent = err.message;
          }
        });
      });
    }
  }

  const sub = cb.metaSubscription || {};
  if ($('cbSubStatusBadge')) {
    $('cbSubStatusBadge').textContent = cb.stats?.totalReplies ? `${cb.stats.totalReplies} respuestas` : 'Beta';
  }

  // Consultar requisitos limpios en vivo para ESTA página (sin exponer backend)
  api(`/api/brands/${encodeURIComponent(b.id)}/chatbot`).then((cbRes) => {
    const req = cbRes?.requirements;
    if (!req || !$('cbReqBox')) return;
    $('cbReqBox').className = `status-callout ${req.overallStatus === 'ready' ? 'ready' : (req.overallStatus === 'requirements_missing' ? 'incompatible' : 'partial')}`;
    if ($('cbReqHeadline')) $('cbReqHeadline').textContent = req.headline || '';
    if ($('cbReqDetail')) $('cbReqDetail').textContent = req.detail || '';
    if ($('cbReqChecklist')) {
      $('cbReqChecklist').innerHTML = (req.checks || [])
        .map((ck) => `<div>${ck.ok ? '✓' : '·'} <strong>${escHtml(ck.label)}:</strong> ${escHtml(ck.note)}</div>`)
        .join('');
    }
  }).catch(() => {});

  const logsWrap = $('cbRecentLogsWrap');
  if (logsWrap) {
    const logs = Array.isArray(cb.recentLogs) ? cb.recentLogs : [];
    if (!logs.length) {
      logsWrap.innerHTML = '<p class="muted-sub" style="font-size:12px;">Aún no hay mensajes entrantes respondidos automáticamente en esta página.</p>';
    } else {
      logsWrap.innerHTML = `<strong style="font-size:12.5px;display:block;margin-bottom:6px;">Últimas respuestas automáticas (${cb.stats?.totalReplies || logs.length})</strong>` +
        logs.slice(0, 6).map((l) => `
          <div style="font-size:12px;padding:7px 10px;border-radius:8px;background:var(--surface-tint);margin-bottom:6px;">
            <strong>[${escHtml(l.channel.toUpperCase())} · ${l.mode === 'comment' ? 'Comentario' : 'Inbox'}]</strong> ${escHtml(l.userMessage)}
            <div style="color:var(--ink-soft);margin-top:3px;">↳ ${escHtml(l.botReply)}</div>
          </div>
        `).join('');
    }
  }

  updateChatbotUiToggles();
}

async function saveChatbotConfigForActiveBrand(extra = {}) {
  const b = getActiveBrandObj();
  if (!b) return;
  if ($('cbSaveMsg')) $('cbSaveMsg').textContent = 'Guardando configuración del Chat Bot...';
  const payload = {
    enabled: Boolean($('chkCbEnabled')?.checked),
    channels: {
      facebook: Boolean($('chkCbFb')?.checked),
      instagram: Boolean($('chkCbIg')?.checked),
      whatsapp: Boolean($('chkCbWa')?.checked)
    },
    comments: {
      enabled: Boolean($('chkCbCommentsEnabled')?.checked),
      facebook: Boolean($('chkCbCommentsFb')?.checked),
      instagram: Boolean($('chkCbCommentsIg')?.checked),
      replyInPrivateDm: Boolean($('chkCbCommentsDm')?.checked)
    },
    whatsappConfig: {
      phoneNumberId: String($('cbWaPhoneNumberId')?.value || '').trim(),
      displayPhone: String($('cbWaDisplayPhone')?.value || '').trim()
    },
    useChatbotPdfs: Boolean($('chkCbUseChatbotPdfs')?.checked),
    useBrandCatalog: Boolean($('chkCbUseBrandCatalog')?.checked),
    tone: String($('cbToneSelect')?.value || 'amigable'),
    welcomeMessage: String($('cbWelcomeInput')?.value || '').trim(),
    customInstructions: String($('cbCustomInstructions')?.value || '').trim(),
    ...extra
  };
  try {
    const res = await api(`/api/brands/${encodeURIComponent(b.id)}/chatbot`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    const req = res?.requirements;
    if ($('cbSaveMsg')) {
      $('cbSaveMsg').textContent = payload.enabled
        ? (req?.overallStatus === 'ready'
            ? '✓ Chat Bot encendido y activo para esta página.'
            : '✓ Chat Bot encendido. Revisa los requisitos marcados abajo para habilitar respuestas en vivo.')
        : '✓ Chat Bot guardado y apagado.';
    }
    await refreshSessionAndBrands();
  } catch (err) {
    if ($('cbSaveMsg')) $('cbSaveMsg').textContent = err.message;
  }
}

function autoGrowTextarea(el, minHeightPx = 150) {
  if (!el) return;
  el.style.height = 'auto';
  const next = Math.max(minHeightPx, el.scrollHeight + 4);
  el.style.height = `${next}px`;
}

function updateChatbotSourcesBadges() {
  const useBotPdf = Boolean($('chkCbUseChatbotPdfs')?.checked);
  const usePageInfo = Boolean($('chkCbUseBrandCatalog')?.checked);
  if ($('cbSourcePdfBadge')) {
    $('cbSourcePdfBadge').textContent = useBotPdf ? 'Activo' : 'Desactivado';
    $('cbSourcePdfBadge').className = `badge ${useBotPdf ? 'ok' : ''}`;
  }
  if ($('cbSourcePageBadge')) {
    $('cbSourcePageBadge').textContent = usePageInfo ? 'Activo' : 'Desactivado';
    $('cbSourcePageBadge').className = `badge ${usePageInfo ? 'ok' : ''}`;
  }
  if ($('cbSourcesWarnMsg')) {
    if (!useBotPdf && !usePageInfo) {
      $('cbSourcesWarnMsg').style.display = 'block';
      $('cbSourcesWarnMsg').textContent = 'Selecciona al menos una fuente (PDF del Chat Bot o información de la página) para que el bot tenga contenido del cual hablar.';
    } else {
      $('cbSourcesWarnMsg').style.display = 'none';
    }
  }
}

['chkCbUseChatbotPdfs', 'chkCbUseBrandCatalog'].forEach((id) => {
  $(id)?.addEventListener('change', () => {
    updateChatbotSourcesBadges();
    saveChatbotConfigForActiveBrand();
  });
});

$('cbCustomInstructions')?.addEventListener('input', (e) => autoGrowTextarea(e.target, 160));
$('cbWelcomeInput')?.addEventListener('input', (e) => autoGrowTextarea(e.target, 56));
$('accCbPersonality')?.addEventListener('toggle', () => {
  if ($('accCbPersonality')?.open) {
    autoGrowTextarea($('cbCustomInstructions'), 160);
    autoGrowTextarea($('cbWelcomeInput'), 56);
  }
});

['chkCbEnabled', 'chkCbFb', 'chkCbIg', 'chkCbWa', 'chkCbCommentsEnabled'].forEach((id) => {
  $(id)?.addEventListener('change', () => {
    updateChatbotUiToggles();
    if (id === 'chkCbEnabled') {
      saveChatbotConfigForActiveBrand({ resubscribeMeta: Boolean($('chkCbEnabled')?.checked) });
    }
  });
});

$('btnCbSaveConfig')?.addEventListener('click', () => saveChatbotConfigForActiveBrand());

$('btnCbConnectMeta')?.addEventListener('click', () => {
  if (!activeBrandId) return;
  const url = `${API_BASE}/api/brands/${encodeURIComponent(activeBrandId)}/chatbot/oauth/start?channel=web${authToken ? `&token=${encodeURIComponent(authToken)}` : ''}`;
  if ($('cbSaveMsg')) $('cbSaveMsg').textContent = 'Abriendo autorización oficial Meta para Chat Bot...';
  const pop = window.open(url, 'trimix_chatbot_oauth', 'width=540,height=720,menubar=no,toolbar=no,status=no');
  if (!pop) window.location.href = url;
});

$('cbPdfUploadInput')?.addEventListener('change', async (evt) => {
  const file = evt.target.files?.[0];
  evt.target.value = '';
  const b = getActiveBrandObj();
  if (!file || !b) return;
  if ($('cbPdfMsg')) $('cbPdfMsg').textContent = `Analizando PDF "${file.name}" para el Chat Bot de ${b.name}...`;
  try {
    const fd = new FormData();
    fd.append('pdf', file);
    const res = await api(`/api/brands/${encodeURIComponent(b.id)}/chatbot/pdf`, {
      method: 'POST',
      body: fd
    });
    if ($('cbPdfMsg')) {
      $('cbPdfMsg').textContent = `✓ PDF "${res.doc?.fileName || file.name}" agregado a la base de conocimiento (${res.doc?.productsCount || 0} productos extraídos).`;
    }
    await refreshSessionAndBrands();
  } catch (err) {
    if ($('cbPdfMsg')) $('cbPdfMsg').textContent = err.message;
  }
});

async function runChatbotSimulatorTest() {
  const b = getActiveBrandObj();
  const input = $('cbTestInput');
  const stage = $('cbSimMessages');
  if (!b || !input || !stage) return;
  const msg = String(input.value || '').trim();
  if (!msg) return;
  const channel = String($('cbTestChannel')?.value || 'facebook');
  const mode = String($('cbTestMode')?.value || 'dm');
  input.value = '';

  const userDiv = document.createElement('div');
  userDiv.className = 'cb-bubble user';
  userDiv.textContent = msg;
  stage.appendChild(userDiv);

  const waitDiv = document.createElement('div');
  waitDiv.className = 'cb-bubble bot';
  waitDiv.textContent = 'Pensando respuesta con IA...';
  stage.appendChild(waitDiv);
  stage.scrollTop = stage.scrollHeight;

  try {
    const threadId = `sim:${channel}:${mode}`;
    const res = await api(`/api/brands/${encodeURIComponent(b.id)}/chatbot/test`, {
      method: 'POST',
      body: JSON.stringify({ message: msg, channel, mode, threadId })
    });
    const srcTxt = Array.isArray(res.matchedSources) && res.matchedSources.length
      ? `Fuentes: ${res.matchedSources.join(', ')}`
      : 'Conversación continua · IA Trimix';
    waitDiv.innerHTML = `${escHtml(res.reply || '')}<small>${escHtml(srcTxt)}</small>`;
  } catch (err) {
    waitDiv.textContent = `Error: ${err.message}`;
  }
  stage.scrollTop = stage.scrollHeight;
}

$('btnCbResetSim')?.addEventListener('click', async () => {
  const b = getActiveBrandObj();
  const stage = $('cbSimMessages');
  if (!b) return;
  const channel = String($('cbTestChannel')?.value || 'facebook');
  const mode = String($('cbTestMode')?.value || 'dm');
  await api(`/api/brands/${encodeURIComponent(b.id)}/chatbot/test`, {
    method: 'POST',
    body: JSON.stringify({ reset: true, channel, mode, threadId: `sim:${channel}:${mode}` })
  }).catch(() => {});
  if (stage) {
    stage.innerHTML = '<div class="cb-bubble bot">Conversación reiniciada. Escribe el primer mensaje de un cliente para probar un hilo nuevo.</div>';
  }
});

$('btnCbSendTest')?.addEventListener('click', runChatbotSimulatorTest);
$('cbTestInput')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    runChatbotSimulatorTest();
  }
});

// =========================================================================
// ANUNCIOS META (BETA) — CAMPAÑAS PAGADAS POR PÁGINA ACTIVA
// =========================================================================
function renderAdCardHtml(ad) {
  const isAct = ad.status === 'ACTIVE';
  const budgetTxt = Number(ad.dailyBudgetClp || 0).toLocaleString('es-CL');
  const durDays = Number(ad.durationDays || 7);
  const ins = ad.insights || {};
  return `
    <div class="ad-item-card ${isAct ? 'is-active' : ''}">
      <div class="ad-item-info">
        <div class="ad-item-title-row">
          <strong>${escHtml(ad.name)}</strong>
          <span class="badge ${isAct ? 'ok' : ''}">${isAct ? 'Activo' : 'Pausado'}</span>
          <span class="badge">${ad.source === 'meta' ? 'Meta Ads' : 'Borrador Beta'}</span>
        </div>
        ${ad.headline ? `<div style="font-size:13px;color:var(--ink-soft);margin-bottom:2px;">${escHtml(ad.headline)}</div>` : ''}
        ${ad.primaryText ? `<div class="muted-sub" style="font-size:12.5px;">${escHtml(ad.primaryText)}</div>` : ''}
        <div class="ad-item-metrics">
          <span>Valor: <strong>$${escHtml(budgetTxt)} ${escHtml(ad.currency || 'CLP')}/día</strong></span>
          <span>Duración: <strong>${durDays} día${durDays === 1 ? '' : 's'}</strong></span>
          <span>Impresiones: <strong>${Number(ins.impressions || 0).toLocaleString('es-CL')}</strong></span>
          <span>Clics: <strong>${Number(ins.clicks || 0).toLocaleString('es-CL')}</strong></span>
        </div>
      </div>
      <div class="inline-actions">
        <button type="button" class="btn-subtle btn-sm" data-ad-edit="${escHtml(ad.id)}">Editar</button>
        <button type="button" class="${isAct ? 'btn-subtle' : 'btn-primary'} btn-sm" data-ad-toggle="${escHtml(ad.id)}" data-ad-next="${isAct ? 'PAUSED' : 'ACTIVE'}">
          ${isAct ? 'Desactivar' : 'Activar'}
        </button>
        <button type="button" class="text-btn danger" data-ad-delete="${escHtml(ad.id)}">Eliminar</button>
      </div>
    </div>
  `;
}

let loadedAdsCache = [];

function openAdEditModal(ad) {
  if (!ad || !$('adEditModal')) return;
  if ($('adEditId')) $('adEditId').value = ad.id || '';
  if ($('adEditName')) $('adEditName').value = ad.name || '';
  if ($('adEditBudget')) $('adEditBudget').value = ad.dailyBudgetClp || 5000;
  if ($('adEditDuration')) $('adEditDuration').value = ad.durationDays || 7;
  if ($('adEditHeadline')) $('adEditHeadline').value = ad.headline || '';
  if ($('adEditPrimaryText')) $('adEditPrimaryText').value = ad.primaryText || '';
  $('adEditModal').classList.add('open');
}

function closeAdEditModal() {
  $('adEditModal')?.classList.remove('open');
}

$('btnCloseAdEditModal')?.addEventListener('click', closeAdEditModal);
$('btnCancelAdEdit')?.addEventListener('click', closeAdEditModal);
$('btnSaveAdEdit')?.addEventListener('click', async () => {
  const b = getActiveBrandObj();
  const adId = $('adEditId')?.value || '';
  if (!b || !adId) return;
  try {
    await api(`/api/brands/${encodeURIComponent(b.id)}/ads/${encodeURIComponent(adId)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: $('adEditName')?.value || '',
        dailyBudgetClp: Number($('adEditBudget')?.value || 5000),
        durationDays: Number($('adEditDuration')?.value || 7),
        headline: $('adEditHeadline')?.value || '',
        primaryText: $('adEditPrimaryText')?.value || ''
      })
    });
    closeAdEditModal();
    await loadAdsSection();
    if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = '✓ Anuncio actualizado correctamente.';
  } catch (err) {
    if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = err.message;
  }
});

async function loadAdsSection() {
  const b = getActiveBrandObj();
  if (!b) return;
  const bName = b.credentials?.facebook?.oauthPageName || b.name || 'tu página';
  if ($('adsCurrentBrandName')) $('adsCurrentBrandName').textContent = bName;
  if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = 'Cargando anuncios de esta página...';
  try {
    const res = await api(`/api/brands/${encodeURIComponent(b.id)}/ads`);
    const activeAds = Array.isArray(res.activeAds) ? res.activeAds : [];
    const inactiveAds = Array.isArray(res.inactiveAds) ? res.inactiveAds : [];
    loadedAdsCache = [...activeAds, ...inactiveAds];
    const total = activeAds.length + inactiveAds.length;
    const isAdsConnected = Boolean(res.adsConnected);

    // Una vez conectado: ocultar botón "Conectar Meta Ads" arriba y mostrar "Desconectar administrador de anuncios" abajo
    if ($('btnAdsConnectMeta')) $('btnAdsConnectMeta').style.display = isAdsConnected ? 'none' : 'inline-flex';
    if ($('adsDisconnectFooter')) $('adsDisconnectFooter').style.display = isAdsConnected ? 'flex' : 'none';

    if ($('adsCountPill')) $('adsCountPill').textContent = `${total} anuncios`;
    if ($('adsActiveCountBadge')) $('adsActiveCountBadge').textContent = String(activeAds.length);
    if ($('adsInactiveCountBadge')) $('adsInactiveCountBadge').textContent = String(inactiveAds.length);
    if ($('adsMetaStatusSub')) {
      $('adsMetaStatusSub').textContent = res.requirements?.overallStatus === 'ready'
        ? `Cuenta de anuncios conectada para "${bName}".`
        : `Gestiona y prepara campañas exclusivas para "${bName}".`;
    }
    if (res.requirements && $('adsReqBox')) {
      const req = res.requirements;
      $('adsReqBox').className = `status-callout ${req.overallStatus === 'ready' ? 'ready' : (req.overallStatus === 'requirements_missing' ? 'incompatible' : 'partial')}`;
      if ($('adsReqHeadline')) $('adsReqHeadline').textContent = req.headline || '';
      if ($('adsReqDetail')) $('adsReqDetail').textContent = req.detail || '';
      if ($('adsReqChecklist')) {
        $('adsReqChecklist').innerHTML = (req.checks || [])
          .map((ck) => `<div>${ck.ok ? '✓' : '·'} <strong>${escHtml(ck.label)}:</strong> ${escHtml(ck.note)}</div>`)
          .join('');
      }
    }

    const sel = $('adsAccountSelect');
    const accs = Array.isArray(res.adAccounts) ? res.adAccounts : [];
    if (sel) {
      if (accs.length) {
        sel.style.display = 'inline-block';
        sel.innerHTML = accs.map((a) => `<option value="${escHtml(a.id)}" ${res.adsConfig?.adAccountId === a.id ? 'selected' : ''}>${escHtml(a.name)} (${escHtml(a.currency)})</option>`).join('');
      } else {
        sel.style.display = 'none';
      }
    }

    if ($('adsActiveList')) {
      $('adsActiveList').innerHTML = activeAds.length
        ? activeAds.map(renderAdCardHtml).join('')
        : '<p class="muted-sub">No hay anuncios activos actualmente para esta página.</p>';
    }
    if ($('adsInactiveList')) {
      $('adsInactiveList').innerHTML = inactiveAds.length
        ? inactiveAds.map(renderAdCardHtml).join('')
        : '<p class="muted-sub">No hay anuncios pausados ni borradores en esta página.</p>';
    }

    ['adsActiveList', 'adsInactiveList'].forEach((lid) => {
      $(lid)?.querySelectorAll('[data-ad-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const found = loadedAdsCache.find((a) => a.id === btn.dataset.adEdit);
          if (found) openAdEditModal(found);
        });
      });
      $(lid)?.querySelectorAll('[data-ad-toggle]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await api(`/api/brands/${encodeURIComponent(b.id)}/ads/${encodeURIComponent(btn.dataset.adToggle)}/status`, {
              method: 'PATCH',
              body: JSON.stringify({ status: btn.dataset.adNext })
            });
            await loadAdsSection();
          } catch (err) {
            if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = err.message;
          }
        });
      });
      $(lid)?.querySelectorAll('[data-ad-delete]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('¿Eliminar este anuncio definitivamente?')) return;
          try {
            await api(`/api/brands/${encodeURIComponent(b.id)}/ads/${encodeURIComponent(btn.dataset.adDelete)}`, { method: 'DELETE' });
            await loadAdsSection();
          } catch (err) {
            if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = err.message;
          }
        });
      });
    });

    if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = '';
  } catch (err) {
    if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = err.message;
  }
}

$('btnAdsDisconnectMeta')?.addEventListener('click', async () => {
  const b = getActiveBrandObj();
  if (!b || !confirm('¿Desconectar el administrador de anuncios de esta página?')) return;
  try {
    await api(`/api/brands/${encodeURIComponent(b.id)}/ads/disconnect`, { method: 'POST' });
    await loadAdsSection();
    if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = 'Administrador de anuncios desconectado de esta página.';
  } catch (err) {
    if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = err.message;
  }
});

$('adsAccountSelect')?.addEventListener('change', async (e) => {
  const b = getActiveBrandObj();
  if (!b) return;
  await api(`/api/brands/${encodeURIComponent(b.id)}/ads/config`, {
    method: 'PUT',
    body: JSON.stringify({ adAccountId: e.target.value })
  }).catch(() => {});
  await loadAdsSection();
});

$('btnAdsRefresh')?.addEventListener('click', loadAdsSection);

$('btnAdsConnectMeta')?.addEventListener('click', () => {
  if (!activeBrandId) return;
  const url = `${API_BASE}/api/brands/${encodeURIComponent(activeBrandId)}/ads/oauth/start?channel=web${authToken ? `&token=${encodeURIComponent(authToken)}` : ''}`;
  const pop = window.open(url, 'trimix_ads_oauth', 'width=540,height=720,menubar=no,toolbar=no,status=no');
  if (!pop) window.location.href = url;
});

$('btnCreateNewAd')?.addEventListener('click', async () => {
  const b = getActiveBrandObj();
  if (!b) return;
  const name = String($('adNewName')?.value || '').trim();
  if (!name) {
    if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = 'Escribe un nombre para el anuncio.';
    return;
  }
  if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = 'Creando anuncio...';
  try {
    const res = await api(`/api/brands/${encodeURIComponent(b.id)}/ads`, {
      method: 'POST',
      body: JSON.stringify({
        name,
        objective: $('adNewObjective')?.value || 'OUTCOME_TRAFFIC',
        dailyBudgetClp: Number($('adNewBudget')?.value || 5000),
        durationDays: Number($('adNewDuration')?.value || 7),
        status: $('adNewStatus')?.value || 'PAUSED',
        headline: $('adNewHeadline')?.value || '',
        destinationUrl: $('adNewUrl')?.value || b.website || '',
        primaryText: $('adNewPrimaryText')?.value || ''
      })
    });
    if ($('adNewName')) $('adNewName').value = '';
    if ($('adNewHeadline')) $('adNewHeadline').value = '';
    if ($('adNewPrimaryText')) $('adNewPrimaryText').value = '';
    if ($('accCreateNewAd')) $('accCreateNewAd').open = false;
    await loadAdsSection();
    if ($('adsFeedbackMsg')) {
      $('adsFeedbackMsg').textContent = res.syncedToMeta
        ? '✓ Anuncio creado y sincronizado con Meta Ads.'
        : `✓ Anuncio creado en Trimix (${res.metaNote || 'listo para Meta Ads'}).`;
    }
  } catch (err) {
    if ($('adsFeedbackMsg')) $('adsFeedbackMsg').textContent = err.message;
  }
});
