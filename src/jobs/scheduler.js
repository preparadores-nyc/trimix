'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {
  DATA_DIR,
  getBrandCredentialSummary,
  getDecryptedBrandCredentials,
  selectMetaOAuthPage,
  mergeBrandVaultEntry
} = require('../vault/cryptoVault');
const { generateTrimixBatch } = require('../creative/trimixRenderer');
const { publishToMetaSuiteHeadless, publishToTikTokHeadless, testBrandConnectionsHeadless } = require('../rpa/socialPublisher');
const { getPlan, assertPlanAllowsAction } = require('../plans/planCatalog');
const { getUserById, incrementUserUsage } = require('../auth/userStore');
const { sanitizeReelConfig, resolveReelStyleForDay } = require('../creative/reelDirector');
const { sanitizeTemplateRotation } = require('../creative/templateCatalog');
const { sanitizeColorVariationConfig } = require('../creative/colorPaletteEngine');
const { normalizeProductImageConfig } = require('../creative/templateUtils');
const { sanitizeChatbotConfig } = require('../chatbot/chatbotEngine');
const { sanitizeAdsConfig } = require('../ads/metaAdsManager');

const STATE_FILE = path.join(DATA_DIR, 'trimix-state.json');
const BATCHES_DIR = path.join(DATA_DIR, 'batches');

const ALLOWED_SCHEDULE_HOURS = [
  '05:00', '06:00', '07:00', '08:00', '09:00', '10:00', '11:00',
  '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'
];

function sanitizeScheduleTime(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '11:00';
  let hh = Number(m[1]);
  let mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return '11:00';
  if (hh < 5) { hh = 5; mm = 0; }
  if (hh > 18 || (hh === 18 && mm > 0)) { hh = 18; mm = 0; }
  mm = Math.max(0, Math.min(59, mm));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function defaultBrands(ownerId = 'guest') {
  return [
    {
      id: ownerId === 'guest' ? 'marca-demo' : `marca-${ownerId.slice(-6)}`,
      ownerId,
      name: 'Tu Marca Aquí',
      shortBadge: 'AUTOMATIZADO 24/7',
      uniqueBadge: 'TU MARCA · AUTOMATIZADO 24/7',
      pillWin: 'Rápido · Claro · Sin esperas',
      website: '',
      whatsapp: '',
      logoUrl: '/assets/trimix-symbol.png',
      logoCustom: false,
      logoLightUrl: '',
      logoLightCustom: false,
      logoDarkUrl: '',
      logoDarkCustom: false,
      flyerStyleConfig: {
        logoVariant: 'auto',
        logoScale: 1.0,
        fontScale: 1.0,
        textSizes: {
          brand: 1.0,
          tag: 1.0,
          title: 1.0,
          accent: 1.0,
          price: 1.0,
          detail: 1.0,
          points: 1.0,
          bubble: 1.0,
          cta: 1.0,
          footer: 1.0
        },
        colorVariation: {
          mode: 'original',
          frequency: 'per_piece',
          fillMode: 'gradient',
          applyToReel: true,
          gradientColors: []
        },
        productImageConfig: {
          posX: 50,
          posY: 24,
          sizePct: 36,
          frameMode: 'framed',
          wrapMode: 'tight',
          borderWidth: 6,
          borderRadius: 20,
          borderColor: '#ffffff'
        }
      },
      palette: 'nycCoral',
      templateCategory: 'glassmorphism',
      storyTemplateId: 'glass-pink',
      feedTemplateId: 'glass-pink',
      templateRotation: {
        enabled: false,
        templateIds: []
      },
      topicMode: 'auto',
      dailyStoriesProductCount: 1,
      customScope: 'all_days',
      customTopic: '',
      dailyCustomTopics: {},
      analysisOptions: { useWeb: true, usePdf: true },
      analysisSourceUrl: '',
      contentAngles: ['detallar_pedido', 'como_solicitar', 'beneficios_diferenciales'],
      contentCustomPrompt: '',
      reelConfig: {
        style: 'flyer_sync',
        pace: 'balanced',
        audioMode: 'upbeat_pop',
        prompt: '',
        showCaptions: true,
        rotation: {
          enabled: false,
          styles: []
        },
        colorVariation: {
          mode: 'original',
          frequency: 'per_piece',
          fillMode: 'gradient',
          applyToReel: true,
          gradientColors: []
        }
      },
      products: [],
      businessDocs: [],
      calendarConfig: {
        startDate: null,
        disabledProductIds: [],
        dateOverrides: {},
        dayPlans: {}
      },
      chatbot: sanitizeChatbotConfig({}),
      adsConfig: sanitizeAdsConfig({}),
      schedule: {
        enabled: false,
        time: '11:00',
        timezone: 'America/Santiago',
        targets: ['instagram', 'facebook'],
        lastRunDate: null
      },
      topics: [
        {
          slug: 'servicio-estrella',
          tag: 'NUEVO LANZAMIENTO · 24/7',
          headline: 'Resultados reales',
          accent: 'en menos de 2 min',
          painUser: '@cliente_actual',
          painMsg: 'Tardan horas en responder y todo es súper lento.',
          painPill: 'Respuestas lentas y procesos manuales',
          winUser: '@cliente_feliz',
          winMsg: '¡Súper rápido, claro y directo al grano! 💖',
          panelTitle: 'PANEL INTELIGENTE 24/7',
          ctaLabel: 'CONOCER MÁS AHORA',
          ctaUrl: 'tumarca.cl',
          palette: 'nycCoral',
          cards: [
            { icon: '⚡', title: 'Atención inmediata', desc: 'Sin filas ni esperas', tag: 'RÁPIDO', time: '< 2 min' },
            { icon: '💎', title: 'Calidad garantizada', desc: 'Diseño y servicio premium', tag: 'TOP', time: '24/7' },
            { icon: '📲', title: 'Directo a tu móvil', desc: '100% digital y simple', tag: 'ONLINE', time: 'AHORA' }
          ]
        },
        {
          slug: 'confianza-cliente',
          tag: 'CLIENTES VERIFICADOS',
          headline: 'Olvídate de esperar',
          accent: 'por una respuesta',
          painUser: '@buscando_opcion',
          painMsg: 'Escribo a mil lugares y nadie responde claro.',
          painPill: 'Sin seguimiento ni claridad',
          winUser: '@cliente_vip',
          winMsg: '¡Me atendieron al instante y sin complicaciones! ✨',
          panelTitle: 'EXPERIENCIA SIN FRICCIÓN',
          ctaLabel: 'PROBAR HOY MISMO',
          ctaUrl: 'tumarca.cl',
          palette: 'nycIndigo',
          cards: [
            { icon: '🎯', title: 'Todo en 1 clic', desc: 'Proceso guiado paso a paso', tag: 'FÁCIL', time: '0:30 min' },
            { icon: '🛡️', title: 'Compra transparente', desc: 'Sabes todo desde el inicio', tag: 'SEGURO', time: '100%' },
            { icon: '🚀', title: 'Entrega el mismo día', desc: 'Velocidad garantizada', tag: 'EXPRESS', time: '< 2 min' }
          ]
        },
        {
          slug: 'oferta-hoy',
          tag: 'EXCLUSIVO ONLINE',
          headline: 'Impulsa tu día',
          accent: 'con calidad real',
          painUser: '@usuario_cl',
          painMsg: '¿De verdad funciona tan rápido como dicen?',
          painPill: 'Dudas antes de elegir',
          winUser: '@recomendado_ok',
          winMsg: '¡100% recomendado, volvería a elegirlos! ⭐',
          panelTitle: 'GARANTÍA DE MARCA',
          ctaLabel: 'EMPEZAR AHORA',
          ctaUrl: 'tumarca.cl',
          palette: 'nycTeal',
          cards: [
            { icon: '🔥', title: 'Alta demanda', desc: 'Cupos y atención diaria', tag: 'HOY', time: 'ACTIVO' },
            { icon: '💬', title: 'Soporte directo', desc: 'Acompañamiento personalizado', tag: 'DIRECTO', time: '24/7' },
            { icon: '🏆', title: 'Marca verificada', desc: 'Cientos de clientes felices', tag: '5 ★', time: 'TOP' }
          ]
        }
      ]
    }
  ];
}

function readState() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BATCHES_DIR, { recursive: true });
  if (!fs.existsSync(STATE_FILE)) {
    const initial = { brands: defaultBrands('guest'), jobs: [] };
    fs.writeFileSync(STATE_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (!Array.isArray(parsed.brands)) parsed.brands = defaultBrands('guest');
    if (!Array.isArray(parsed.jobs)) parsed.jobs = [];
    // Limpieza automática: nunca exponer marcas internas de otros proyectos ni filtrar datos reales en modo visitante (guest)
    parsed.brands = parsed.brands
      .filter((b) => !['preparadores-nyc', 'zarate'].includes(b.id))
      .map((b) => {
        if ((b.ownerId || 'guest') === 'guest') {
          const blob = JSON.stringify({
            name: b.name,
            website: b.website,
            products: b.products,
            topics: b.topics,
            deepProfile: b.deepProfile
          }).toLowerCase();
          if (/preparadores|certificado de defunci|zarate|medirama|localcheck/i.test(blob)) {
            return defaultBrands('guest')[0];
          }
        }
        return b;
      });
    if (!parsed.brands.length) parsed.brands = defaultBrands('guest');
    return parsed;
  } catch {
    return { brands: defaultBrands('guest'), jobs: [] };
  }
}

function writeState(state) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, STATE_FILE);
}

function sanitizeProductImageConfig(raw = {}) {
  return normalizeProductImageConfig(raw, {}, true);
}

function sanitizeStyleOverrideEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  if (typeof raw.templateId === 'string' && raw.templateId.trim()) out.templateId = raw.templateId.trim();
  if (['auto', 'light', 'dark', 'none'].includes(String(raw.logoVariant || '').toLowerCase())) {
    out.logoVariant = String(raw.logoVariant).toLowerCase();
  }
  if (raw.logoScale !== undefined && Number.isFinite(Number(raw.logoScale))) {
    out.logoScale = Math.max(0.6, Math.min(1.8, Math.round(Number(raw.logoScale) * 100) / 100));
  }
  if (raw.fontScale !== undefined && Number.isFinite(Number(raw.fontScale))) {
    out.fontScale = Math.max(0.65, Math.min(1.65, Math.round(Number(raw.fontScale) * 100) / 100));
  }
  if (raw.textSizes && typeof raw.textSizes === 'object') {
    const tsOut = {};
    for (const k of ['brand', 'tag', 'title', 'accent', 'price', 'detail', 'points', 'bubble', 'cta', 'footer']) {
      if (raw.textSizes[k] !== undefined && Number.isFinite(Number(raw.textSizes[k]))) {
        tsOut[k] = Math.max(0.55, Math.min(1.85, Math.round(Number(raw.textSizes[k]) * 100) / 100));
      }
    }
    if (Object.keys(tsOut).length) out.textSizes = tsOut;
  }
  if (raw.colorVariation && typeof raw.colorVariation === 'object') {
    out.colorVariation = sanitizeColorVariationConfig(raw.colorVariation);
  }
  if (raw.productImageConfig && typeof raw.productImageConfig === 'object') {
    out.productImageConfig = sanitizeProductImageConfig(raw.productImageConfig);
  }
  return Object.keys(out).length ? out : null;
}

function sanitizeFlyerStyleConfig(raw = {}) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const variant = ['auto', 'light', 'dark', 'none'].includes(String(src.logoVariant || '').toLowerCase())
    ? String(src.logoVariant).toLowerCase()
    : 'auto';
  const rawLogoScale = Number(src.logoScale);
  const logoScale = Number.isFinite(rawLogoScale) ? Math.max(0.6, Math.min(1.8, Math.round(rawLogoScale * 100) / 100)) : 1.0;
  const rawFontScale = Number(src.fontScale);
  const fontScale = Number.isFinite(rawFontScale) ? Math.max(0.65, Math.min(1.65, Math.round(rawFontScale * 100) / 100)) : 1.0;
  const clampTxt = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0.55, Math.min(1.85, Math.round(n * 100) / 100)) : 1.0;
  };
  const ts = (src.textSizes && typeof src.textSizes === 'object') ? src.textSizes : {};
  const textSizes = {
    brand: clampTxt(ts.brand),
    tag: clampTxt(ts.tag),
    title: clampTxt(ts.title),
    accent: clampTxt(ts.accent),
    price: clampTxt(ts.price),
    detail: clampTxt(ts.detail),
    points: clampTxt(ts.points),
    bubble: clampTxt(ts.bubble),
    cta: clampTxt(ts.cta),
    footer: clampTxt(ts.footer)
  };
  const colorVariation = sanitizeColorVariationConfig(src.colorVariation);
  const productImageConfig = sanitizeProductImageConfig(src.productImageConfig);
  const storyOverrides = {};
  if (src.storyOverrides && typeof src.storyOverrides === 'object') {
    for (const [k, v] of Object.entries(src.storyOverrides)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && idx >= 0 && idx < 20) {
        const clean = sanitizeStyleOverrideEntry(v);
        if (clean) storyOverrides[String(idx)] = clean;
      }
    }
  }
  const feedOverride = sanitizeStyleOverrideEntry(src.feedOverride);
  return {
    logoVariant: variant,
    logoScale,
    fontScale,
    textSizes,
    colorVariation,
    productImageConfig,
    ...(Object.keys(storyOverrides).length ? { storyOverrides } : {}),
    ...(feedOverride ? { feedOverride } : {})
  };
}

function deepCloneSafe(val) {
  try {
    return JSON.parse(JSON.stringify(val));
  } catch {
    return val;
  }
}

function buildFactoryDefaultsSnapshot(brand = {}, source = 'analysis') {
  const cleanProducts = Array.isArray(brand.products)
    ? deepCloneSafe(brand.products).map((p) => {
        if (!p || typeof p !== 'object') return p;
        const { preferredTemplateId, imageConfig, ...rest } = p;
        return rest;
      })
    : [];
  const defaultStyle = sanitizeFlyerStyleConfig({});
  const defaultReel = sanitizeReelConfig({
    style: 'flyer_sync',
    pace: 'balanced',
    durationSec: 12,
    audioMode: 'upbeat_pop',
    prompt: '',
    showCaptions: true,
    rotation: { enabled: false, styles: [] },
    colorVariation: { mode: 'original', frequency: 'per_piece', fillMode: 'gradient', applyToReel: true, gradientColors: [] }
  });
  return {
    capturedAt: new Date().toISOString(),
    source: String(source || 'analysis'),
    connect: {
      targets: ['instagram', 'facebook']
    },
    business: {
      name: String(brand.name || 'Tu Marca Aquí'),
      website: String(brand.website || ''),
      whatsapp: String(brand.whatsapp || ''),
      analysisSourceUrl: String(brand.analysisSourceUrl || brand.website || ''),
      analysisOptions: {
        useWeb: brand.analysisOptions?.useWeb !== false,
        usePdf: brand.analysisOptions?.usePdf !== false
      }
    },
    topics: {
      topicMode: 'auto',
      dailyStoriesProductCount: 1,
      customScope: 'all_days',
      customTopic: '',
      dailyCustomTopics: {},
      contentAngles: ['detallar_pedido', 'como_solicitar', 'beneficios_diferenciales'],
      contentCustomPrompt: '',
      productPostDescription: '',
      products: cleanProducts,
      calendarConfig: {
        startDate: brand.calendarConfig?.startDate || null,
        viewMode: 'two_weeks',
        disabledProductIds: [],
        dateOverrides: {}
      }
    },
    style: {
      storyTemplateId: 'glass-pink',
      feedTemplateId: 'glass-pink',
      templateRotation: { enabled: false, templateIds: [] },
      flyerStyleConfig: defaultStyle,
      reelConfig: defaultReel
    },
    publish: {
      schedule: {
        enabled: false,
        time: '11:00',
        timezone: 'America/Santiago',
        targets: ['instagram', 'facebook']
      }
    }
  };
}

function buildResetPatchForTab(brand = {}, rawTab = '') {
  const tab = String(rawTab || '').trim().toLowerCase();
  const validTabs = ['connect', 'business', 'topics', 'style', 'publish'];
  if (!validTabs.includes(tab)) {
    throw new Error('Pestaña no válida para reestablecer.');
  }
  const defaults = (brand.factoryDefaults && typeof brand.factoryDefaults === 'object')
    ? brand.factoryDefaults
    : buildFactoryDefaultsSnapshot(brand, 'fallback');

  if (tab === 'connect') {
    const targets = Array.isArray(defaults.connect?.targets) && defaults.connect.targets.length
      ? defaults.connect.targets
      : ['instagram', 'facebook'];
    return {
      schedule: {
        ...(brand.schedule || {}),
        targets
      }
    };
  }
  if (tab === 'business') {
    const bDef = defaults.business || {};
    return {
      name: bDef.name !== undefined ? bDef.name : brand.name,
      website: bDef.website !== undefined ? bDef.website : '',
      whatsapp: bDef.whatsapp !== undefined ? bDef.whatsapp : '',
      analysisSourceUrl: bDef.analysisSourceUrl !== undefined ? bDef.analysisSourceUrl : (bDef.website || ''),
      analysisOptions: {
        useWeb: bDef.analysisOptions?.useWeb !== false,
        usePdf: bDef.analysisOptions?.usePdf !== false
      }
    };
  }
  if (tab === 'topics') {
    const tDef = defaults.topics || {};
    return {
      topicMode: tDef.topicMode === 'custom' ? 'custom' : 'auto',
      dailyStoriesProductCount: sanitizeDailyStoriesProductCount(tDef.dailyStoriesProductCount || 1),
      customScope: tDef.customScope === 'per_day' ? 'per_day' : 'all_days',
      customTopic: String(tDef.customTopic || ''),
      dailyCustomTopics: deepCloneSafe(tDef.dailyCustomTopics || {}),
      contentAngles: Array.isArray(tDef.contentAngles) && tDef.contentAngles.length
        ? tDef.contentAngles
        : ['detallar_pedido', 'como_solicitar', 'beneficios_diferenciales'],
      contentCustomPrompt: String(tDef.contentCustomPrompt || ''),
      productPostDescription: String(tDef.productPostDescription || ''),
      ...(Array.isArray(tDef.products) && tDef.products.length ? { products: deepCloneSafe(tDef.products) } : {}),
      calendarConfig: {
        startDate: tDef.calendarConfig?.startDate || null,
        viewMode: ['week', 'two_weeks', 'month'].includes(String(tDef.calendarConfig?.viewMode || ''))
          ? String(tDef.calendarConfig.viewMode)
          : 'two_weeks',
        disabledProductIds: [],
        dateOverrides: {}
      }
    };
  }
  if (tab === 'style') {
    const sDef = defaults.style || {};
    return {
      storyTemplateId: String(sDef.storyTemplateId || 'glass-pink'),
      feedTemplateId: String(sDef.feedTemplateId || 'glass-pink'),
      templateRotation: sanitizeTemplateRotation(sDef.templateRotation || { enabled: false, templateIds: [] }),
      flyerStyleConfig: sanitizeFlyerStyleConfig(sDef.flyerStyleConfig || {}),
      reelConfig: sanitizeReelConfig(sDef.reelConfig || {})
    };
  }
  // publish
  const pDef = defaults.publish?.schedule || {};
  return {
    schedule: {
      ...(brand.schedule || {}),
      enabled: Boolean(pDef.enabled),
      time: sanitizeScheduleTime(pDef.time || '11:00'),
      timezone: pDef.timezone || 'America/Santiago',
      targets: Array.isArray(pDef.targets) && pDef.targets.length ? pDef.targets : ['instagram', 'facebook']
    }
  };
}

function sanitizeDailyStoriesProductCount(raw) {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.max(1, Math.min(20, n));
}

function normalizeLogoPublicUrl(raw) {
  let u = String(raw || '').trim();
  if (!u) return '';
  if (!u.startsWith('http://') && !u.startsWith('https://') && !u.startsWith('/') && !u.startsWith('data:')) {
    const base = path.basename(u);
    if (base) u = `/api/logos/${encodeURIComponent(base)}`;
  } else if (/[/\\]logos[/\\]/i.test(u) && !u.startsWith('/api/logos/')) {
    const base = path.basename(u);
    if (base) u = `/api/logos/${encodeURIComponent(base)}`;
  }
  return u;
}

function normalizeBrandRecord(b) {
  if (!b || typeof b !== 'object') return b;
  let logoUrl = normalizeLogoPublicUrl(b.logoUrl);
  let logoCustom = Boolean(b.logoCustom) || Boolean(logoUrl && logoUrl.startsWith('/api/logos/'));
  const logoLightUrl = normalizeLogoPublicUrl(b.logoLightUrl) || (logoCustom ? logoUrl : '');
  const logoLightCustom = Boolean(b.logoLightCustom) || Boolean(logoLightUrl && logoLightUrl !== '/assets/trimix-symbol.png');
  const logoDarkUrl = normalizeLogoPublicUrl(b.logoDarkUrl);
  const logoDarkCustom = Boolean(b.logoDarkCustom) || Boolean(logoDarkUrl && logoDarkUrl !== '/assets/trimix-symbol.png');
  const rawWeb = String(b.website || '').trim();
  const cleanWeb = /^(?:https?:\/\/)?(?:www\.)?(?:tumarca\.cl|trimix\.cl)$/i.test(rawWeb) ? '' : rawWeb;
  const rawWa = String(b.whatsapp || '').trim();
  const cleanWa = (rawWa === '+56 9 0000 0000' || rawWa === '56900000000') ? '' : rawWa;
  const inferredTopicMode = ['auto', 'custom'].includes(String(b.topicMode || '').toLowerCase())
    ? String(b.topicMode).toLowerCase()
    : (String(b.customTopic || '').trim() ? 'custom' : 'auto');
  const inferredCustomScope = String(b.customScope || '').toLowerCase() === 'per_day' ? 'per_day' : 'all_days';
  return {
    ...b,
    metaPageId: String(b.metaPageId || '').trim(),
    metaPortfolioName: String(b.metaPortfolioName || '').trim(),
    website: cleanWeb,
    whatsapp: cleanWa,
    logoUrl: logoUrl || '/assets/trimix-symbol.png',
    logoCustom,
    logoLightUrl,
    logoLightCustom,
    logoDarkUrl,
    logoDarkCustom,
    flyerStyleConfig: sanitizeFlyerStyleConfig(b.flyerStyleConfig),
    topicMode: inferredTopicMode,
    dailyStoriesProductCount: sanitizeDailyStoriesProductCount(b.dailyStoriesProductCount),
    customScope: inferredCustomScope,
    dailyCustomTopics: (b.dailyCustomTopics && typeof b.dailyCustomTopics === 'object') ? b.dailyCustomTopics : {},
    analysisOptions: {
      useWeb: b.analysisOptions?.useWeb !== false,
      usePdf: b.analysisOptions?.usePdf !== false
    },
    templateRotation: sanitizeTemplateRotation(b.templateRotation),
    reelConfig: sanitizeReelConfig(b.reelConfig),
    analysisSourceUrl: String(b.analysisSourceUrl || '').trim(),
    products: Array.isArray(b.products) ? b.products : [],
    businessDocs: Array.isArray(b.businessDocs) ? b.businessDocs : [],
    productPostDescription: String(b.productPostDescription || '').trim(),
    calendarConfig: {
      startDate: b.calendarConfig?.startDate || null,
      viewMode: ['week', 'two_weeks', 'month'].includes(String(b.calendarConfig?.viewMode || ''))
        ? String(b.calendarConfig.viewMode)
        : 'two_weeks',
      disabledProductIds: Array.isArray(b.calendarConfig?.disabledProductIds) ? b.calendarConfig.disabledProductIds : [],
      dateOverrides: (b.calendarConfig?.dateOverrides && typeof b.calendarConfig.dateOverrides === 'object') ? b.calendarConfig.dateOverrides : {},
      dayPlans: (b.calendarConfig?.dayPlans && typeof b.calendarConfig.dayPlans === 'object') ? b.calendarConfig.dayPlans : {}
    },
    chatbot: sanitizeChatbotConfig(b.chatbot),
    adsConfig: sanitizeAdsConfig(b.adsConfig)
  };
}

function brandRichnessScore(b, credSummary) {
  let score = 0;
  if (!b) return -1;
  if (b.logoCustom || b.logoLightCustom) score += 50;
  if (b.logoDarkCustom) score += 15;
  score += Math.min(120, (Array.isArray(b.businessDocs) ? b.businessDocs.length : 0) * 30);
  score += Math.min(80, (Array.isArray(b.products) ? b.products.length : 0) * 4);
  if (b.schedule?.enabled) score += 25;
  if (b.deepProfile?.analyzedAt) score += 15;
  if (b.metaPortfolioName || credSummary?.facebook?.oauthPortfolioName) score += 8;
  if (credSummary?.facebook?.oauthConnected) score += 20;
  if (credSummary?.instagram?.oauthConnected) score += 12;
  if (String(b.customTopic || '').trim() || String(b.contentCustomPrompt || '').trim() || String(b.productPostDescription || '').trim()) score += 10;
  if (b.factoryDefaults) score += 6;
  return score;
}

function isBlankPlaceholderBrand(b, credSummary) {
  if (!b) return false;
  const nm = String(b.name || '').trim().toLowerCase();
  const isDefaultName = !nm || ['tu marca aquí', 'tu marca aqui', 'mi marca', 'mi página', 'mi pagina'].includes(nm);
  const hasOAuth = Boolean(credSummary?.facebook?.oauthConnected || credSummary?.facebook?.oauthUserConnected || credSummary?.instagram?.oauthConnected);
  const hasMetaPage = Boolean(String(b.metaPageId || credSummary?.facebook?.oauthPageId || '').trim());
  const hasData = Boolean(
    b.logoCustom ||
    b.logoLightCustom ||
    (Array.isArray(b.businessDocs) && b.businessDocs.length > 0) ||
    (Array.isArray(b.products) && b.products.length > 0) ||
    b.schedule?.enabled ||
    String(b.website || '').trim()
  );
  return isDefaultName && !hasOAuth && !hasMetaPage && !hasData;
}

function normalizeWebsiteDomainKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .trim();
}

const GENERIC_BRAND_SUFFIXES = new Set([
  'app', 'chile', 'cl', 'oficial', 'official', 'boletas', 'sii', 'spa', 'ltda',
  'sa', 'store', 'tienda', 'web', 'online', 'pro', '2', '3', 'nuevo', 'nueva',
  'copia', 'test', 'prueba', 'pagina', 'page', 'fb', 'ig', 'com'
]);

function extractBrandCoreRoot(normName) {
  const tokens = String(normName || '').split(/\s+/).filter(Boolean);
  if (!tokens.length) return '';
  if (tokens.length === 1) return tokens[0].length >= 4 ? tokens[0] : '';
  const nonGeneric = tokens.filter((t) => !GENERIC_BRAND_SUFFIXES.has(t));
  if (nonGeneric.length === 1 && nonGeneric[0].length >= 4) return nonGeneric[0];
  return '';
}

function normalizeBrandNameKey(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function deduplicateOwnerBrands(ownerId = 'guest') {
  const state = readState();
  const ownerIndexes = [];
  for (let i = 0; i < state.brands.length; i++) {
    if ((state.brands[i]?.ownerId || 'guest') === ownerId) ownerIndexes.push(i);
  }
  if (ownerIndexes.length <= 1) {
    return { removedIds: [], keptCount: ownerIndexes.length };
  }

  const removedIds = new Set();
  const summaries = new Map();
  const getSummary = (id) => {
    if (!summaries.has(id)) {
      summaries.set(id, getBrandCredentialSummary(id, { includeOwnerHandles: true }));
    }
    return summaries.get(id);
  };

  let mutated = false;

  // 1) Re-fijar e hidratar metaPageId y metaPortfolioName desde vault
  for (const idx of ownerIndexes) {
    const b = state.brands[idx];
    const sum = getSummary(b.id);
    const vaultPageId = String(sum?.facebook?.oauthPageId || '').trim();
    const vaultPageName = String(sum?.facebook?.oauthPageName || '').trim();
    let vaultPortfolio = String(sum?.facebook?.oauthPortfolioName || '').trim();

    // Si este espacio ya pertenecía a una Página Meta distinta (b.metaPageId) que sigue en el catálogo OAuth,
    // re-fijar su vault a esa Página para evitar que muestre el nombre de meta.primary (ej. 3 veces "Zarate").
    if (b.metaPageId && vaultPageId && String(b.metaPageId) !== vaultPageId) {
      try {
        const dec = getDecryptedBrandCredentials(b.id);
        const oFb = dec?.oauth?.facebook;
        const pinned = Array.isArray(oFb?.pages)
          ? oFb.pages.find((p) => String(p.id) === String(b.metaPageId))
          : null;
        if (pinned) {
          selectMetaOAuthPage(b.id, String(pinned.id));
          summaries.delete(b.id);
        }
      } catch {}
    }

    const freshSum = getSummary(b.id);
    const freshVaultPageId = String(freshSum?.facebook?.oauthPageId || '').trim();
    const freshVaultPageName = String(freshSum?.facebook?.oauthPageName || '').trim();
    vaultPortfolio = String(freshSum?.facebook?.oauthPortfolioName || '').trim();
    if (!vaultPortfolio && freshVaultPageId && Array.isArray(freshSum?.facebook?.oauthPages)) {
      const matchPg = freshSum.facebook.oauthPages.find((p) => String(p.id) === freshVaultPageId);
      if (matchPg?.portfolioName) vaultPortfolio = String(matchPg.portfolioName).trim();
    }

    if (!b.metaPageId && freshVaultPageId) {
      b.metaPageId = freshVaultPageId;
      mutated = true;
    }
    if (!b.metaPortfolioName && vaultPortfolio) {
      b.metaPortfolioName = vaultPortfolio;
      mutated = true;
    }
    const curNm = String(b.name || '').trim().toLowerCase();
    if ((!curNm || ['tu marca aquí', 'tu marca aqui', 'mi marca', 'mi página', 'mi pagina'].includes(curNm)) && (freshVaultPageName || vaultPageName)) {
      b.name = freshVaultPageName || vaultPageName;
      mutated = true;
    }
  }

  // 2) Agrupar duplicados por Página Meta efectiva (prioriza oauthPageId real conectado, luego metaPageId)
  const byPageId = new Map();
  for (const idx of ownerIndexes) {
    const b = state.brands[idx];
    const sum = getSummary(b.id);
    const pid = String(sum?.facebook?.oauthPageId || b.metaPageId || '').trim();
    if (!pid) continue;
    if (!byPageId.has(pid)) byPageId.set(pid, []);
    byPageId.get(pid).push(idx);
  }

  const mergeLoserIntoWinner = (winner, loser) => {
    if (!winner.metaPortfolioName && loser.metaPortfolioName) winner.metaPortfolioName = loser.metaPortfolioName;
    if (!winner.website && loser.website) winner.website = loser.website;
    if (!winner.whatsapp && loser.whatsapp) winner.whatsapp = loser.whatsapp;
    if (!winner.logoCustom && loser.logoCustom && loser.logoUrl) {
      winner.logoUrl = loser.logoUrl;
      winner.logoCustom = true;
      if (loser.logoLightUrl) {
        winner.logoLightUrl = loser.logoLightUrl;
        winner.logoLightCustom = Boolean(loser.logoLightCustom);
      }
    }
    if (!winner.logoDarkCustom && loser.logoDarkCustom && loser.logoDarkUrl) {
      winner.logoDarkUrl = loser.logoDarkUrl;
      winner.logoDarkCustom = true;
    }
    if ((!Array.isArray(winner.businessDocs) || !winner.businessDocs.length) && Array.isArray(loser.businessDocs) && loser.businessDocs.length) {
      winner.businessDocs = loser.businessDocs;
    }
    if ((!Array.isArray(winner.products) || !winner.products.length) && Array.isArray(loser.products) && loser.products.length) {
      winner.products = loser.products;
    }
    if (!winner.deepProfile && loser.deepProfile) winner.deepProfile = loser.deepProfile;
    if (!winner.factoryDefaults && loser.factoryDefaults) winner.factoryDefaults = loser.factoryDefaults;
    try {
      mergeBrandVaultEntry(winner.id, loser.id);
    } catch {}
  };

  for (const groupIdxs of byPageId.values()) {
    if (groupIdxs.length < 2) continue;
    const sorted = [...groupIdxs].sort((ia, ib) => {
      const ba = state.brands[ia];
      const bb = state.brands[ib];
      return brandRichnessScore(bb, getSummary(bb.id)) - brandRichnessScore(ba, getSummary(ba.id));
    });
    const winner = state.brands[sorted[0]];
    for (let k = 1; k < sorted.length; k++) {
      const loser = state.brands[sorted[k]];
      mergeLoserIntoWinner(winner, loser);
      removedIds.add(loser.id);
      mutated = true;
    }
  }

  // 2.5) Agrupar duplicados que compartan exactamente la misma cuenta de Instagram conectada
  const afterPageId = ownerIndexes.filter((idx) => !removedIds.has(state.brands[idx].id));
  const byIgHandle = new Map();
  for (const idx of afterPageId) {
    const b = state.brands[idx];
    const igKey = normalizeBrandNameKey(getSummary(b.id)?.instagram?.oauthUsername);
    if (!igKey) continue;
    if (!byIgHandle.has(igKey)) byIgHandle.set(igKey, []);
    byIgHandle.get(igKey).push(idx);
  }
  for (const groupIdxs of byIgHandle.values()) {
    if (groupIdxs.length < 2) continue;
    const sorted = [...groupIdxs].sort((ia, ib) => {
      const ba = state.brands[ia];
      const bb = state.brands[ib];
      return brandRichnessScore(bb, getSummary(bb.id)) - brandRichnessScore(ba, getSummary(ba.id));
    });
    const winner = state.brands[sorted[0]];
    for (let k = 1; k < sorted.length; k++) {
      const loser = state.brands[sorted[k]];
      mergeLoserIntoWinner(winner, loser);
      removedIds.add(loser.id);
      mutated = true;
    }
  }

  // 2.7) Agrupar duplicados que compartan exactamente el mismo sitio web oficial (ej. zarateapp.cl)
  const afterIg = ownerIndexes.filter((idx) => !removedIds.has(state.brands[idx].id));
  const byDomain = new Map();
  for (const idx of afterIg) {
    const b = state.brands[idx];
    const dom = normalizeWebsiteDomainKey(b.website);
    if (!dom || dom.length < 4 || /facebook\.com|instagram\.com|linktr\.ee|wa\.me/i.test(dom)) continue;
    if (!byDomain.has(dom)) byDomain.set(dom, []);
    byDomain.get(dom).push(idx);
  }
  for (const groupIdxs of byDomain.values()) {
    if (groupIdxs.length < 2) continue;
    const sorted = [...groupIdxs].sort((ia, ib) => {
      const ba = state.brands[ia];
      const bb = state.brands[ib];
      const sa = getSummary(ba.id);
      const sb = getSummary(bb.id);
      const readyDiff = ((sb?.facebook?.oauthConnected && sb?.instagram?.oauthConnected) ? 1 : 0)
        - ((sa?.facebook?.oauthConnected && sa?.instagram?.oauthConnected) ? 1 : 0);
      if (readyDiff !== 0) return readyDiff;
      return brandRichnessScore(bb, sb) - brandRichnessScore(ba, sa);
    });
    const winner = state.brands[sorted[0]];
    const wIg = normalizeBrandNameKey(getSummary(winner.id)?.instagram?.oauthUsername);
    for (let k = 1; k < sorted.length; k++) {
      const loser = state.brands[sorted[k]];
      const lIg = normalizeBrandNameKey(getSummary(loser.id)?.instagram?.oauthUsername);
      if (wIg && lIg && wIg !== lIg) continue;
      mergeLoserIntoWinner(winner, loser);
      removedIds.add(loser.id);
      mutated = true;
    }
  }

  // 3) Consolidar duplicados con el mismo nombre visible (oauthPageName o name — ej. 2-3 "Zarate" en Meta)
  // Solo se mantienen separados si representan cuentas Instagram reales distintas.
  const remainingIndexes = ownerIndexes.filter((idx) => !removedIds.has(state.brands[idx].id));
  const byName = new Map();
  for (const idx of remainingIndexes) {
    const b = state.brands[idx];
    const sum = getSummary(b.id);
    const displayName = String(sum?.facebook?.oauthPageName || b.name || '').trim();
    const key = normalizeBrandNameKey(displayName);
    if (!key) continue;
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(idx);
  }
  for (const groupIdxs of byName.values()) {
    if (groupIdxs.length < 2) continue;
    const sorted = [...groupIdxs].sort((ia, ib) => {
      const ba = state.brands[ia];
      const bb = state.brands[ib];
      const sa = getSummary(ba.id);
      const sb = getSummary(bb.id);
      const readyDiff = ((sb?.facebook?.oauthConnected && sb?.instagram?.oauthConnected) ? 1 : 0)
        - ((sa?.facebook?.oauthConnected && sa?.instagram?.oauthConnected) ? 1 : 0);
      if (readyDiff !== 0) return readyDiff;
      const scoreDiff = brandRichnessScore(bb, sb) - brandRichnessScore(ba, sa);
      if (scoreDiff !== 0) return scoreDiff;
      return (bb.metaPageId ? 1 : 0) - (ba.metaPageId ? 1 : 0);
    });
    const keptIdxs = [];
    for (const idx of sorted) {
      const cand = state.brands[idx];
      const candSum = getSummary(cand.id);
      const candIg = normalizeBrandNameKey(candSum?.instagram?.oauthUsername);
      const conflictIdx = keptIdxs.find((kIdx) => {
        const kSum = getSummary(state.brands[kIdx].id);
        const kIg = normalizeBrandNameKey(kSum?.instagram?.oauthUsername);
        if (candIg && kIg && candIg !== kIg) return false;
        return true;
      });
      if (conflictIdx !== undefined) {
        mergeLoserIntoWinner(state.brands[conflictIdx], cand);
        removedIds.add(cand.id);
        mutated = true;
      } else {
        keptIdxs.push(idx);
      }
    }
  }

  // 3.5) Consolidar variantes de la misma marca (ej. "Zarate" vs "Zarate App" / "Zarate Boletas" / "Zarate Chile")
  // cuando comparten la misma raíz de marca y NO tienen dos cuentas de Instagram distintas.
  const afterExactName = ownerIndexes.filter((idx) => !removedIds.has(state.brands[idx].id));
  const byCoreRoot = new Map();
  for (const idx of afterExactName) {
    const b = state.brands[idx];
    const sum = getSummary(b.id);
    const displayName = String(sum?.facebook?.oauthPageName || b.name || '').trim();
    const root = extractBrandCoreRoot(normalizeBrandNameKey(displayName));
    if (!root) continue;
    if (!byCoreRoot.has(root)) byCoreRoot.set(root, []);
    byCoreRoot.get(root).push(idx);
  }
  for (const groupIdxs of byCoreRoot.values()) {
    if (groupIdxs.length < 2) continue;
    const sorted = [...groupIdxs].sort((ia, ib) => {
      const ba = state.brands[ia];
      const bb = state.brands[ib];
      const sa = getSummary(ba.id);
      const sb = getSummary(bb.id);
      const readyDiff = ((sb?.facebook?.oauthConnected && sb?.instagram?.oauthConnected) ? 1 : 0)
        - ((sa?.facebook?.oauthConnected && sa?.instagram?.oauthConnected) ? 1 : 0);
      if (readyDiff !== 0) return readyDiff;
      const fbDiff = (sb?.facebook?.oauthConnected ? 1 : 0) - (sa?.facebook?.oauthConnected ? 1 : 0);
      if (fbDiff !== 0) return fbDiff;
      return brandRichnessScore(bb, sb) - brandRichnessScore(ba, sa);
    });
    const keptIdxs = [];
    for (const idx of sorted) {
      const cand = state.brands[idx];
      const candSum = getSummary(cand.id);
      const candIg = normalizeBrandNameKey(candSum?.instagram?.oauthUsername);
      const conflictIdx = keptIdxs.find((kIdx) => {
        const kSum = getSummary(state.brands[kIdx].id);
        const kIg = normalizeBrandNameKey(kSum?.instagram?.oauthUsername);
        if (candIg && kIg && candIg !== kIg) return false;
        return true;
      });
      if (conflictIdx !== undefined) {
        mergeLoserIntoWinner(state.brands[conflictIdx], cand);
        removedIds.add(cand.id);
        mutated = true;
      } else {
        keptIdxs.push(idx);
      }
    }
  }

  // 4) Si el dueño ya tiene al menos una página real conectada y además quedó un "Tu Marca Aquí" totalmente vacío, retirarlo
  const afterName = ownerIndexes.filter((idx) => !removedIds.has(state.brands[idx].id));
  if (afterName.length > 1) {
    const hasConnectedReal = afterName.some((idx) => {
      const b = state.brands[idx];
      return Boolean(b.metaPageId || getSummary(b.id)?.facebook?.oauthConnected);
    });
    if (hasConnectedReal) {
      for (const idx of afterName) {
        const b = state.brands[idx];
        if (isBlankPlaceholderBrand(b, getSummary(b.id))) {
          removedIds.add(b.id);
          mutated = true;
        }
      }
    }
  }

  if (mutated) {
    if (removedIds.size > 0) {
      state.brands = state.brands.filter((b) => !removedIds.has(b.id));
    }
    writeState(state);
  }
  return { removedIds: Array.from(removedIds), keptCount: ownerIndexes.length - removedIds.size };
}

function listBrands(ownerId = 'guest') {
  deduplicateOwnerBrands(ownerId);
  const state = readState();
  const mine = state.brands.filter((b) => (b.ownerId || 'guest') === ownerId);
  if (!mine.length && ownerId !== 'guest') {
    const seeded = defaultBrands(ownerId)[0];
    state.brands.push(seeded);
    writeState(state);
    return [normalizeBrandRecord(seeded)];
  }
  return mine.map(normalizeBrandRecord);
}

function listAllBrandsInternal() {
  return readState().brands.map(normalizeBrandRecord);
}

function getBrand(brandId, ownerId = null) {
  const b = readState().brands.find((x) => x.id === brandId) || null;
  if (!b) return null;
  if (ownerId && (b.ownerId || 'guest') !== ownerId) return null;
  return normalizeBrandRecord(b);
}

function upsertBrand(payload, ownerId = 'guest') {
  const state = readState();
  const rawId = String(payload.id || payload.name || `marca-${Date.now()}`)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || `marca-${Date.now()}`;

  const baseId = payload.id ? rawId : `${ownerId.slice(-4)}-${rawId}`;
  let id = baseId;
  // Evitar duplicados por metaPageId, dominio o mismo nombre/raíz al crear sin payload.id
  if (!payload.id) {
    const pid = String(payload.metaPageId || '').trim();
    const normNm = normalizeBrandNameKey(payload.name);
    const coreRoot = extractBrandCoreRoot(normNm);
    const existingMatch = state.brands.find((b) => {
      if ((b.ownerId || 'guest') !== ownerId) return false;
      if (pid && String(b.metaPageId || '').trim() === pid) return true;
      const bNorm = normalizeBrandNameKey(b.name);
      if (normNm && bNorm && bNorm === normNm) return true;
      if (coreRoot && extractBrandCoreRoot(bNorm) === coreRoot) return true;
      return false;
    });
    if (existingMatch) {
      id = existingMatch.id;
    }
  }
  // Si es creación nueva (sin payload.id) y el slug ya existe para otra página distinta, evitar sobrescribirla
  if (!payload.id && id === baseId && state.brands.some((b) => b.id === id && (b.ownerId || 'guest') === ownerId)) {
    const suffix = payload.metaPageId
      ? String(payload.metaPageId).slice(-6)
      : crypto.randomBytes(2).toString('hex');
    id = `${baseId}-${suffix}`;
  }
  const idx = state.brands.findIndex((b) => b.id === id && (b.ownerId || 'guest') === ownerId);

  if (idx < 0 && ownerId !== 'guest') {
    const user = getUserById(ownerId);
    const plan = getPlan(user?.planId || 'trial', user);
    const existingCount = state.brands.filter((b) => b.ownerId === ownerId).length;
    if (!plan.isUnlimited && existingCount >= plan.maxBrands) {
      throw new Error(`Tu plan ${plan.name} permite hasta ${plan.maxBrands} marca(s)/página(s). Mejora a Full 360° para gestionar múltiples páginas.`);
    }
  }

  const prev = idx >= 0 ? state.brands[idx] : {
    id,
    ownerId,
    topics: defaultBrands(ownerId)[0].topics,
    schedule: { enabled: false, time: '11:00', timezone: 'America/Santiago', targets: ['instagram', 'facebook'], lastRunDate: null }
  };

  const prevProductsById = new Map(
    (Array.isArray(prev.products) ? prev.products : []).map((p) => [String(p?.id || ''), p])
  );
  const mergedProducts = Array.isArray(payload.products)
    ? payload.products.map((p) => {
        const old = prevProductsById.get(String(p?.id || ''));
        if (!old) return p;
        return {
          ...p,
          imageUrl: p.imageUrl !== undefined ? p.imageUrl : (old.imageUrl || ''),
          imageConfig: p.imageConfig !== undefined ? p.imageConfig : old.imageConfig,
          preferredTemplateId: p.preferredTemplateId !== undefined ? p.preferredTemplateId : (old.preferredTemplateId || '')
        };
      })
    : (Array.isArray(prev.products) ? prev.products : []);

  const merged = normalizeBrandRecord({
    ...prev,
    ...payload,
    id,
    ownerId,
    products: mergedProducts,
    businessDocs: Array.isArray(payload.businessDocs) ? payload.businessDocs : (Array.isArray(prev.businessDocs) ? prev.businessDocs : []),
    calendarConfig: {
      ...(prev.calendarConfig || { startDate: null, disabledProductIds: [], dateOverrides: {}, dayPlans: {} }),
      ...(payload.calendarConfig || {}),
      dayPlans: payload.calendarConfig?.dayPlans !== undefined
        ? payload.calendarConfig.dayPlans
        : (prev.calendarConfig?.dayPlans || {})
    },
    adsConfig: sanitizeAdsConfig(
      payload.adsConfig !== undefined
        ? {
            ...(prev.adsConfig || {}),
            ...(payload.adsConfig || {}),
            localAds: payload.adsConfig.localAds !== undefined ? payload.adsConfig.localAds : prev.adsConfig?.localAds
          }
        : prev.adsConfig
    ),
    chatbot: sanitizeChatbotConfig(
      payload.chatbot !== undefined
        ? {
            ...(prev.chatbot || {}),
            ...(payload.chatbot || {}),
            channels: { ...(prev.chatbot?.channels || {}), ...(payload.chatbot?.channels || {}) },
            comments: { ...(prev.chatbot?.comments || {}), ...(payload.chatbot?.comments || {}) },
            whatsappConfig: { ...(prev.chatbot?.whatsappConfig || {}), ...(payload.chatbot?.whatsappConfig || {}) },
            metaSubscription: { ...(prev.chatbot?.metaSubscription || {}), ...(payload.chatbot?.metaSubscription || {}) },
            stats: { ...(prev.chatbot?.stats || {}), ...(payload.chatbot?.stats || {}) },
            knowledgeDocs: payload.chatbot.knowledgeDocs !== undefined ? payload.chatbot.knowledgeDocs : prev.chatbot?.knowledgeDocs,
            recentLogs: payload.chatbot.recentLogs !== undefined ? payload.chatbot.recentLogs : prev.chatbot?.recentLogs,
            conversations: payload.chatbot.conversations !== undefined ? payload.chatbot.conversations : prev.chatbot?.conversations
          }
        : prev.chatbot
    ),
    templateRotation: sanitizeTemplateRotation(
      payload.templateRotation !== undefined ? payload.templateRotation : prev.templateRotation
    ),
    flyerStyleConfig: sanitizeFlyerStyleConfig({
      ...(prev.flyerStyleConfig || {}),
      ...(payload.flyerStyleConfig || {}),
      textSizes: {
        ...(prev.flyerStyleConfig?.textSizes || {}),
        ...(payload.flyerStyleConfig?.textSizes || {})
      },
      colorVariation: {
        ...(prev.flyerStyleConfig?.colorVariation || {}),
        ...(payload.flyerStyleConfig?.colorVariation || {})
      },
      productImageConfig: {
        ...(prev.flyerStyleConfig?.productImageConfig || {}),
        ...(payload.flyerStyleConfig?.productImageConfig || {})
      },
      ...(payload.flyerStyleConfig?.storyOverrides !== undefined
        ? { storyOverrides: payload.flyerStyleConfig.storyOverrides }
        : (prev.flyerStyleConfig?.storyOverrides ? { storyOverrides: prev.flyerStyleConfig.storyOverrides } : {})),
      ...(payload.flyerStyleConfig?.feedOverride !== undefined
        ? { feedOverride: payload.flyerStyleConfig.feedOverride }
        : (prev.flyerStyleConfig?.feedOverride ? { feedOverride: prev.flyerStyleConfig.feedOverride } : {}))
    }),
    factoryDefaults: payload.factoryDefaults !== undefined
      ? payload.factoryDefaults
      : (prev.factoryDefaults || null),
    dailyStoriesProductCount: sanitizeDailyStoriesProductCount(
      payload.dailyStoriesProductCount !== undefined ? payload.dailyStoriesProductCount : prev.dailyStoriesProductCount
    ),
    reelConfig: {
      ...sanitizeReelConfig({
        ...(prev.reelConfig || {}),
        ...(payload.reelConfig || {}),
        rotation: payload.reelConfig?.rotation !== undefined
          ? payload.reelConfig.rotation
          : prev.reelConfig?.rotation,
        colorVariation: {
          ...(prev.reelConfig?.colorVariation || {}),
          ...(payload.reelConfig?.colorVariation || {})
        }
      }),
      ...(payload.reelConfig?.customVideo !== undefined
        ? { customVideo: payload.reelConfig.customVideo }
        : (prev.reelConfig?.customVideo ? { customVideo: prev.reelConfig.customVideo } : {}))
    },
    ...(payload.publishMatrix !== undefined
      ? { publishMatrix: payload.publishMatrix }
      : (prev.publishMatrix ? { publishMatrix: prev.publishMatrix } : {})),
    schedule: {
      ...(prev.schedule || {}),
      ...(payload.schedule || {}),
      time: sanitizeScheduleTime(payload.schedule?.time || prev.schedule?.time || '11:00')
    },
    topics: Array.isArray(payload.topics) && payload.topics.length ? payload.topics : prev.topics
  });

  if (idx >= 0) state.brands[idx] = merged;
  else state.brands.push(merged);
  writeState(state);
  return merged;
}

function deleteBrand(brandId, ownerId = 'guest') {
  const state = readState();
  const mine = state.brands.filter((b) => (b.ownerId || 'guest') === ownerId);
  if (mine.length <= 1) {
    throw new Error('Debes mantener al menos una marca/página activa en tu cuenta.');
  }
  const next = state.brands.filter((b) => !(b.id === brandId && (b.ownerId || 'guest') === ownerId));
  if (next.length === state.brands.length) return false;
  state.brands = next;
  writeState(state);
  return true;
}

function estimateJobTotalSeconds({ mode = 'preview', includeVideo = true, reelStyle = 'flyer_sync', storiesCount = 3 } = {}) {
  const safeStories = Math.max(1, Math.min(20, Number(storiesCount || 3)));
  let total = Math.round(3 + safeStories * 2.5); // N Historias + 1 Post Cuadrado en Chromium
  if (includeVideo) {
    total += reelStyle === 'cinema_3d' ? 38 : 22;
  }
  if (mode === 'publish') {
    total += Math.round(8 + safeStories * 2.2);
  }
  return total;
}

function attachLiveJobTiming(job) {
  if (!job || typeof job !== 'object') return job;
  const startedMs = Number(job.startedAtMs || Date.parse(job.createdAt || '') || Date.now());
  const estTotal = Math.max(8, Number(job.estimatedTotalSec || 30));
  const finishedMs = job.finishedAt ? Date.parse(job.finishedAt) : null;
  const elapsedSec = Math.max(0, Math.round(((finishedMs || Date.now()) - startedMs) / 1000));

  if (job.status !== 'running' && job.status !== 'waiting_2fa') {
    return {
      ...job,
      startedAtMs: startedMs,
      estimatedTotalSec: estTotal,
      elapsedSec,
      etaSeconds: 0
    };
  }

  const pct = Math.max(5, Math.min(98, Number(job.progress || 8)));
  const wallRem = estTotal - elapsedSec;
  const progRem = pct >= 18 ? Math.round((elapsedSec * (100 - pct)) / pct) : wallRem;
  const blended = pct >= 22 ? Math.round(wallRem * 0.45 + progRem * 0.55) : wallRem;
  const etaSeconds = Math.max(3, blended);
  return {
    ...job,
    startedAtMs: startedMs,
    estimatedTotalSec: estTotal,
    elapsedSec,
    etaSeconds
  };
}

function listJobs(ownerId = 'guest', limit = 25, brandId = null) {
  return readState().jobs
    .filter((j) => (j.ownerId || 'guest') === ownerId && (!brandId || j.brandId === brandId))
    .slice(0, limit)
    .map(attachLiveJobTiming);
}

function getJob(jobId, ownerId = null) {
  const j = readState().jobs.find((x) => x.id === jobId) || null;
  if (!j) return null;
  if (ownerId && (j.ownerId || 'guest') !== ownerId) return null;
  return attachLiveJobTiming(j);
}

function saveJob(job) {
  const state = readState();
  const idx = state.jobs.findIndex((j) => j.id === job.id);
  if (idx >= 0) state.jobs[idx] = job;
  else state.jobs.unshift(job);
  state.jobs = state.jobs.slice(0, 60);
  writeState(state);
  return job;
}

function resolveDefaultPublicBaseUrl() {
  if (process.env.PUBLIC_BASE_URL) return String(process.env.PUBLIC_BASE_URL).replace(/\/+$/, '');
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`.replace(/\/+$/, '');
  return `http://localhost:${process.env.PORT || 3600}`;
}

function startTrimixBatchJob({
  brandId,
  ownerId = 'guest',
  mode = 'preview',
  targets = ['facebook', 'instagram'],
  publishMatrix = null,
  dayOffset = 0,
  productIndex = null,
  customTopic = '',
  customCopy = null,
  storyTemplateId,
  feedTemplateId,
  templateCategory,
  templateRotation,
  reelConfig,
  publicBaseUrl = ''
}) {
  const rawBrand = getBrand(brandId, ownerId);
  const resolvedBaseUrl = String(publicBaseUrl || resolveDefaultPublicBaseUrl()).replace(/\/+$/, '');
  if (!rawBrand) throw new Error('Marca no encontrada en tu cuenta.');
  const { sanitizePublishMatrix } = require('../analyzer/calendarDayStyleEngine');
  const { getLocalDateKey } = require('../analyzer/contentStrategy');
  const tzForDay = rawBrand?.schedule?.timezone || 'America/Santiago';
  const dayDateKey = getLocalDateKey(tzForDay, dayOffset);
  const savedDayPlanForJob = dayDateKey ? rawBrand?.calendarConfig?.dayPlans?.[dayDateKey] : null;
  const effectivePublishMatrix = sanitizePublishMatrix(
    publishMatrix || savedDayPlanForJob?.publishMatrix || rawBrand?.publishMatrix || null
  );
  const effectiveTargets = effectivePublishMatrix
    ? [
        ...(effectivePublishMatrix.instagram?.enabled ? ['instagram'] : []),
        ...(effectivePublishMatrix.facebook?.enabled ? ['facebook'] : [])
      ]
    : targets;
  const finalTargets = effectiveTargets.length ? effectiveTargets : targets;
  const hasExplicitCustomTopic = Object.prototype.hasOwnProperty.call(arguments[0] || {}, 'customTopic');
  const brand = {
    ...rawBrand,
    ...(templateCategory ? { templateCategory } : {}),
    ...(storyTemplateId ? { storyTemplateId } : {}),
    ...(feedTemplateId ? { feedTemplateId } : {}),
    ...(templateRotation && typeof templateRotation === 'object' ? { templateRotation: sanitizeTemplateRotation(templateRotation) } : {}),
    ...(reelConfig && typeof reelConfig === 'object' ? { reelConfig: sanitizeReelConfig({ ...(rawBrand.reelConfig || {}), ...reelConfig }) } : {}),
    ...(hasExplicitCustomTopic ? { customTopic: String(customTopic || '').trim() } : {})
  };

  const user = ownerId !== 'guest' ? getUserById(ownerId) : { id: 'guest', planId: 'trial', usage: { month: new Date().toISOString().slice(0, 7), batches: 0 } };
  const gate = assertPlanAllowsAction(user, { targets, mode, wantVideo: true });
  if (!gate.ok) {
    const err = new Error(gate.error);
    err.code = gate.code;
    err.recommendedPlan = gate.recommendedPlan;
    err.status = 403;
    throw err;
  }

  if (ownerId !== 'guest') incrementUserUsage(ownerId);

  const jobId = `job_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const outDir = path.join(BATCHES_DIR, jobId);
  const startedAtMs = Date.now();
  const resolvedReelForDay = resolveReelStyleForDay(brand, dayOffset);
  const expectedStoriesCount = (brand.topicMode !== 'custom' && Number(brand.dailyStoriesProductCount || 1) > 1)
    ? Math.min(20, Number(brand.dailyStoriesProductCount))
    : 3;
  const estimatedTotalSec = estimateJobTotalSeconds({
    mode,
    includeVideo: Boolean(gate.allowVideoReels),
    reelStyle: resolvedReelForDay.style,
    storiesCount: expectedStoriesCount
  });

  const job = {
    id: jobId,
    ownerId,
    brandId: brand.id,
    brandName: brand.name,
    mode,
    targets,
    planId: gate.plan.id,
    reelStyle: resolvedReelForDay.style,
    status: 'running',
    progress: 8,
    startedAtMs,
    estimatedTotalSec,
    etaSeconds: estimatedTotalSec,
    stage: 'preparing',
    stageTitle: 'Preparando tus diseños',
    stageDetail: 'Organizando el contenido y adaptando la plantilla a tu mensaje...',
    errorFriendly: '',
    needs2FA: null,
    createdAt: new Date(startedAtMs).toISOString(),
    finishedAt: null,
    logs: [`[${new Date().toLocaleTimeString('es-CL', { hour12: false })}] Preparando el contenido de tu página...`],
    manifest: null,
    results: null
  };
  saveJob(job);

  const updateJobProgress = (progress, stage, stageTitle, stageDetail) => {
    job.progress = Math.max(job.progress || 0, Math.min(100, Number(progress || 0)));
    if (stage) job.stage = stage;
    if (stageTitle) job.stageTitle = stageTitle;
    if (stageDetail) job.stageDetail = stageDetail;
    const timed = attachLiveJobTiming(job);
    job.etaSeconds = timed.etaSeconds;
    job.elapsedSec = timed.elapsedSec;
    saveJob(job);
  };

  const appendLog = (msg) => {
    const clean = String(msg || '')
      .replace(/playwright|chromium|ffmpeg|gemini|openai|nano\s*banana|gpt-4[a-z0-9-]*/gi, 'IA')
      .replace(/\/app[^\s]*/g, '');
    job.logs.push(`[${new Date().toLocaleTimeString('es-CL', { hour12: false })}] ${clean}`);
    // Inferir avance amigable y recalibrar el reloj contador en cada paso real
    const isPub = mode === 'publish';
    const reelPctMatch = clean.match(/Renderizando Video Reel\s*\((\d+)%\)/i);
    const storyMatch = clean.match(/Renderizando Historia\s+(\d+)\/(\d+)/i);
    if (storyMatch) {
      const curS = Number(storyMatch[1] || 1);
      const totS = Math.max(1, Number(storyMatch[2] || 3));
      const basePct = isPub ? 12 : 16;
      const spanPct = isPub ? 24 : 38;
      const mapped = Math.round(basePct + ((curS / totS) * spanPct));
      updateJobProgress(mapped, `story_${curS}`, `Creando Historia ${curS} de ${totS}`, 'Adaptando tu producto y estilo visual en formato vertical.');
    } else if (/Post Cuadrado 1:1|Flyer Feed 4:5/i.test(clean)) {
      updateJobProgress(isPub ? 38 : 60, 'feed', 'Diseñando Post Cuadrado 1:1', 'Componiendo la pieza principal del Feed en alta definición.');
    } else if (reelPctMatch) {
      const rp = Math.max(0, Math.min(100, Number(reelPctMatch[1] || 0)));
      const mapped = isPub ? Math.round(44 + rp * 0.24) : Math.round(66 + rp * 0.30);
      updateJobProgress(mapped, 'reel', `Renderizando Video Reel (${rp}%)`, 'Generando animación, subtítulos dinámicos y pista musical.');
    } else if (/Creando Video Reel|Ensamblando Video Reel/i.test(clean)) {
      updateJobProgress(isPub ? 44 : 66, 'reel', 'Armando tu Video Reel MP4', 'Iniciando animación vertical en alta definición con música y subtítulos.');
    } else if (/Publicando.*Instagram/i.test(clean)) {
      updateJobProgress(78, 'publishing_ig', 'Publicando en Instagram', clean);
    } else if (/Publicando.*Facebook/i.test(clean)) {
      updateJobProgress(88, 'publishing_fb', 'Publicando en Facebook', clean);
    } else {
      saveJob(job);
    }
  };

  setImmediate(async () => {
    try {
      const manifest = await generateTrimixBatch({
        brand,
        outDir,
        batchId: jobId,
        dayOffset,
        productIndex,
        customTopic,
        customCopy,
        includeVideo: Boolean(gate.allowVideoReels),
        onProgress: appendLog
      });
      job.manifest = manifest;
      const storiesGenerated = Array.isArray(manifest?.stories) ? manifest.stories.length : 3;
      const doneGenMsg = gate.allowVideoReels
        ? `¡Listo! Se crearon tus ${storiesGenerated} Historias, 1 Post Cuadrado y 1 Video Reel.`
        : `¡Listo! Se crearon tus ${storiesGenerated} Historias y 1 Post Cuadrado.`;
      appendLog(doneGenMsg);

      if (mode === 'publish') {
        updateJobProgress(70, 'publishing', 'Publicando en tus redes', 'Conectando con tus canales autorizados para subir el lote...');
        const results = { meta: null, tiktok: null };

        if (finalTargets.includes('facebook') || finalTargets.includes('instagram')) {
          results.meta = await publishToMetaSuiteHeadless({
            brandId: brand.id,
            manifest,
            outDir,
            jobId,
            targets: finalTargets,
            publishMatrix: effectivePublishMatrix,
            publicBaseUrl: resolvedBaseUrl,
            log: appendLog,
            onNeed2FA: (platform) => {
              job.needs2FA = platform;
              job.status = 'waiting_2fa';
              updateJobProgress(80, 'waiting_2fa', 'Verificación requerida', 'Ingresa el código de verificación para completar la publicación.');
            }
          });
          job.needs2FA = null;
          if (results.meta.ok) {
            appendLog(`Publicado en Meta: ${results.meta.storiesPublished} historias + 1 ${results.meta.feedType === 'reel_video' ? 'Reel' : 'Post'}.`);
            // Liberar espacio en servidor: eliminar video personalizado (máx 10s) tras publicarse exitosamente
            if (manifest?.feedReel?.isCustomUploadedVideo && manifest.feedReel.customVideoFileName) {
              try {
                const { CUSTOM_REELS_DISK_DIR } = require('../creative/trimixRenderer');
                const diskPath = path.join(CUSTOM_REELS_DISK_DIR, path.basename(manifest.feedReel.customVideoFileName));
                if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
                const latestBrand = getBrand(brand.id, ownerId);
                if (latestBrand) {
                  const dk = manifest.feedReel.customVideoDateKey;
                  if (dk && latestBrand.calendarConfig?.dayPlans?.[dk]) {
                    const nextPlans = { ...(latestBrand.calendarConfig.dayPlans || {}) };
                    const pClone = { ...nextPlans[dk] };
                    delete pClone.customReelVideo;
                    nextPlans[dk] = pClone;
                    upsertBrand({ id: brand.id, calendarConfig: { ...latestBrand.calendarConfig, dayPlans: nextPlans } }, ownerId);
                  } else if (latestBrand.reelConfig?.customVideo) {
                    const rcClone = { ...latestBrand.reelConfig };
                    delete rcClone.customVideo;
                    upsertBrand({ id: brand.id, reelConfig: rcClone }, ownerId);
                  }
                }
                appendLog('Video personalizado eliminado del servidor automáticamente tras publicarse para ahorrar espacio.');
              } catch {}
            }
          } else {
            appendLog(`Aviso Meta: ${results.meta.message}`);
          }
        }

        if (targets.includes('tiktok')) {
          results.tiktok = await publishToTikTokHeadless({
            brandId: brand.id,
            manifest,
            outDir,
            publicBaseUrl: resolvedBaseUrl,
            log: appendLog
          });
          if (results.tiktok.ok) {
            appendLog('Video publicado en TikTok.');
          } else {
            appendLog(`Aviso TikTok: ${results.tiktok.message}`);
          }
        }

        job.results = results;
        const anyError =
          (results.meta && !results.meta.ok) ||
          (results.tiktok && !results.tiktok.ok && !results.tiktok.skipped);
        if (anyError) {
          job.status = 'completed_with_warnings';
          job.progress = 100;
          job.stage = 'warning';
          job.stageTitle = 'Flyers creados con aviso al publicar';
          job.stageDetail = results.meta?.message || results.tiktok?.message || 'Tus flyers se crearon, pero revisa la conexión de tu cuenta Meta.';
          job.errorFriendly = job.stageDetail;
        } else {
          job.status = 'completed';
          job.progress = 100;
          job.stage = 'done';
          job.stageTitle = '¡Publicado con éxito!';
          const stCount = Number(results.meta?.storiesPublished || 0);
          const ft = results.meta?.feedType;
          const feedLabel = ft === 'square_post_and_reel'
            ? '1 Post cuadrado y 1 Video Reel'
            : (ft === 'reel_video' ? '1 Reel' : '1 Post cuadrado');
          job.stageDetail = `Se subieron ${stCount} historias, ${feedLabel} en tus redes conectadas.`;
        }
      } else {
        job.status = 'completed';
        job.progress = 100;
        job.stage = 'done';
        job.stageTitle = '¡Tus flyers se crearon con éxito!';
        job.stageDetail = doneGenMsg;
      }
    } catch (err) {
      appendLog(`Error en el proceso: ${err.message}`);
      job.status = 'failed';
      job.progress = 100;
      job.stage = 'failed';
      job.stageTitle = mode === 'publish' ? 'No se pudo completar la publicación' : 'No se pudieron generar los flyers';
      job.stageDetail = String(err.message || 'Ocurrió un inconveniente al crear tu lote. Inténtalo nuevamente.')
        .replace(/playwright|chromium|ffmpeg|gemini|openai|nano\s*banana|gpt-4[a-z0-9-]*/gi, 'la IA');
      job.errorFriendly = job.stageDetail;
    } finally {
      job.finishedAt = new Date().toISOString();
      saveJob(job);
    }
  });

  return job;
}

function getLocalClock(tz = 'America/Santiago') {
  const now = new Date();
  const dateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
  const hm = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(now);
  return { dateKey, hm };
}

let schedulerTimer = null;
function startDailyScheduler() {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(() => {
    try {
      const state = readState();
      for (const brand of state.brands) {
        const sc = brand.schedule || {};
        if (!sc.enabled || !sc.time) continue;
        const ownerId = brand.ownerId || 'guest';
        if (ownerId === 'guest') continue;
        const user = getUserById(ownerId);
        const plan = getPlan(user?.planId || 'trial', user);
        if (!plan.allowAutoSchedule) continue;
        const { dateKey, hm } = getLocalClock(sc.timezone || 'America/Santiago');
        if (hm === sc.time && sc.lastRunDate !== dateKey) {
          sc.lastRunDate = dateKey;
          writeState(state);
          startTrimixBatchJob({
            brandId: brand.id,
            ownerId,
            mode: 'publish',
            targets: sc.targets || ['facebook', 'instagram'],
            dayOffset: 0
          });
        }
      }
    } catch {}
  }, 30000);
}

function startConnectionTestJob({ brandId, ownerId = 'guest', platforms = ['instagram', 'facebook', 'tiktok'], publicBaseUrl = '' }) {
  const brand = getBrand(brandId, ownerId);
  if (!brand) throw new Error('Marca no encontrada en tu cuenta.');
  const resolvedBaseUrl = String(publicBaseUrl || resolveDefaultPublicBaseUrl()).replace(/\/+$/, '');

  const jobId = `conn_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const job = {
    id: jobId,
    ownerId,
    brandId: brand.id,
    brandName: brand.name,
    mode: 'test_connection',
    targets: platforms,
    status: 'running',
    needs2FA: null,
    createdAt: new Date().toISOString(),
    finishedAt: null,
    logs: [`[${new Date().toLocaleTimeString('es-CL', { hour12: false })}] Probando acceso a tus redes conectadas...`],
    results: null
  };
  saveJob(job);

  const appendLog = (msg) => {
    job.logs.push(`[${new Date().toLocaleTimeString('es-CL', { hour12: false })}] ${msg}`);
    saveJob(job);
  };

  setImmediate(async () => {
    try {
      const results = await testBrandConnectionsHeadless({
        brandId: brand.id,
        platforms,
        jobId,
        publicBaseUrl: resolvedBaseUrl,
        log: appendLog,
        onNeed2FA: (platform) => {
          job.needs2FA = platform;
          job.status = 'waiting_2fa';
          saveJob(job);
        }
      });
      job.needs2FA = null;
      job.results = results;
      const entries = Object.entries(results);
      if (!entries.length) {
        appendLog('Ingresa primero usuario y clave de al menos una red.');
        job.status = 'completed_with_warnings';
      } else {
        let allOk = true;
        for (const [plat, res] of entries) {
          if (res.ok) appendLog(`✅ ${plat.toUpperCase()}: Conexión verificada y lista.`);
          else {
            allOk = false;
            appendLog(`⚠️ ${plat.toUpperCase()}: ${res.message}`);
          }
        }
        job.status = allOk ? 'completed' : 'completed_with_warnings';
      }
    } catch (err) {
      appendLog(`Error probando conexión: ${err.message}`);
      job.status = 'failed';
    } finally {
      job.finishedAt = new Date().toISOString();
      saveJob(job);
    }
  });

  return job;
}

module.exports = {
  BATCHES_DIR,
  ALLOWED_SCHEDULE_HOURS,
  sanitizeScheduleTime,
  sanitizeFlyerStyleConfig,
  buildFactoryDefaultsSnapshot,
  buildResetPatchForTab,
  listBrands,
  listAllBrandsInternal,
  deduplicateOwnerBrands,
  getBrand,
  upsertBrand,
  deleteBrand,
  listJobs,
  getJob,
  startTrimixBatchJob,
  startConnectionTestJob,
  startDailyScheduler
};
