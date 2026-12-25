'use strict';

const DEFAULT_ADMIN_EMAILS = [
  'msepulvedavargass@gmail.com',
  'josselinesepulveda947@gmail.com'
];

function isUnlimitedAdminEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return false;
  const extra = String(process.env.TRIMIX_ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return DEFAULT_ADMIN_EMAILS.includes(clean) || extra.includes(clean);
}

const PLANS = {
  trial: {
    id: 'trial',
    name: 'Demo Gratis',
    badge: 'PRUEBA INMEDIATA',
    priceClp: 0,
    priceUsd: 0,
    billingLabel: 'Gratis para probar',
    accent: '#ec4899',
    maxChannels: 1,
    maxBrands: 1,
    monthlyBatches: 2,
    allowVideoReels: true,
    allowAutoSchedule: false,
    allowLivePublish: false,
    allowedPlatforms: ['instagram', 'facebook'],
    features: [
      'Análisis automático de tu página o perfil Meta',
      '2 vistas previas gratis (3 Historias + 1 Video Reel MP4)',
      'Diseño editorial 3D rosado & moderno',
      'Sin tarjeta de crédito para probar'
    ]
  },
  starter: {
    id: 'starter',
    name: 'Plan Impulso',
    badge: '1 RED META',
    priceClp: 19990,
    priceUsd: 22,
    billingLabel: '$19.990 CLP / mes',
    accent: '#f43f5e',
    maxChannels: 1,
    maxBrands: 1,
    monthlyBatches: 12,
    allowVideoReels: true,
    allowAutoSchedule: false,
    allowLivePublish: true,
    allowedPlatforms: ['facebook', 'instagram'],
    features: [
      'Conecta 1 cuenta compatible Meta (Instagram Profesional o Página FB)',
      'Análisis inteligente automático de tu marca',
      '12 lotes mensuales (36 Historias + 12 Videos Reels MP4)',
      'Publicación automática en 1 clic por Meta OAuth'
    ]
  },
  pro: {
    id: 'pro',
    name: 'Plan Pro Viral',
    badge: 'MÁS POPULAR · 2 REDES META',
    priceClp: 34990,
    priceUsd: 39,
    billingLabel: '$34.990 CLP / mes',
    accent: '#ec4899',
    maxChannels: 2,
    maxBrands: 2,
    monthlyBatches: 30,
    allowVideoReels: true,
    allowAutoSchedule: true,
    allowLivePublish: true,
    allowedPlatforms: ['facebook', 'instagram'],
    features: [
      'Facebook + Instagram + Meta Business Suite juntos',
      '30 lotes diarios: 90 Historias + 30 Videos Reels MP4',
      'Publicación automática diaria programada 24/7',
      'Análisis profundo + paleta rosado & editorial premium'
    ]
  },
  agency: {
    id: 'agency',
    name: 'Plan Full 360°',
    badge: 'MULTI-MARCA + ILIMITADO',
    priceClp: 59990,
    priceUsd: 65,
    billingLabel: '$59.990 CLP / mes',
    accent: '#8b5cf6',
    maxChannels: 2,
    maxBrands: 5,
    monthlyBatches: 999,
    allowVideoReels: true,
    allowAutoSchedule: true,
    allowLivePublish: true,
    allowedPlatforms: ['facebook', 'instagram'],
    features: [
      'Facebook + Instagram + Meta Business Suite ilimitados',
      'Hasta 5 marcas/empresas administradas en un panel',
      'Videos Reels MP4 + Historias + Flyers ilimitados',
      'Programación diaria automática con prioridad máxima'
    ]
  }
};

function getPlan(planId, user = null) {
  if (user && (user.isUnlimited || isUnlimitedAdminEmail(user.email))) {
    return {
      ...PLANS.agency,
      id: 'agency',
      name: 'Admin Ilimitado',
      badge: 'PRODUCCIÓN SIN LÍMITE',
      priceClp: 0,
      priceUsd: 0,
      billingLabel: 'Cuenta Administrador · Sin Cobro',
      maxChannels: 2,
      maxBrands: 99,
      monthlyBatches: 999999,
      allowVideoReels: true,
      allowAutoSchedule: true,
      allowLivePublish: true,
      isUnlimited: true
    };
  }
  return PLANS[planId] || PLANS.trial;
}

function listPlans() {
  return Object.values(PLANS);
}

/**
 * Calcula qué plan mínimo necesita el cliente según los canales elegidos y funciones deseadas.
 */
function recommendPlanForSelection({ channels = [], wantVideoReels = true, wantDailyAuto = true } = {}) {
  const unique = [...new Set(channels.filter((c) => ['facebook', 'instagram'].includes(c)))];
  if (unique.length >= 2 || wantVideoReels || wantDailyAuto) return PLANS.pro;
  if (unique.length === 1) return PLANS.starter;
  return PLANS.pro;
}

function assertPlanAllowsAction(user, { targets = [], mode = 'preview', wantVideo = false, scheduleRequested = false }) {
  if (user && (user.isUnlimited || isUnlimitedAdminEmail(user.email))) {
    return { ok: true, plan: getPlan('agency', user), allowVideoReels: true, isUnlimited: true };
  }
  const plan = getPlan(user?.planId || 'trial');
  const cleanTargets = [...new Set((targets || []).filter(Boolean))];

  if (mode === 'publish' && !plan.allowLivePublish) {
    return {
      ok: false,
      code: 'PLAN_UPGRADE_REQUIRED',
      recommendedPlan: recommendPlanForSelection({ channels: cleanTargets, wantVideoReels: wantVideo, wantDailyAuto: false }).id,
      error: `Tu plan actual (${plan.name}) solo incluye Vista Previa. Elige Starter, Pro Viral o Full 360° para publicar automáticamente en tus redes.`
    };
  }

  if (scheduleRequested && !plan.allowAutoSchedule) {
    return {
      ok: false,
      code: 'PLAN_SCHEDULE_LOCKED',
      recommendedPlan: 'pro',
      error: `La programación automática diaria requiere Plan Pro Viral o Full 360°.`
    };
  }

  if (cleanTargets.length > plan.maxChannels) {
    return {
      ok: false,
      code: 'PLAN_CHANNEL_LIMIT',
      recommendedPlan: cleanTargets.length >= 3 ? 'agency' : 'pro',
      error: `Tu plan ${plan.name} permite hasta ${plan.maxChannels} red(es) simultáneas y seleccionaste ${cleanTargets.length}.`
    };
  }

  const monthKey = new Date().toISOString().slice(0, 7);
  const used = user?.usage?.month === monthKey ? Number(user.usage.batches || 0) : 0;
  if (used >= plan.monthlyBatches) {
    return {
      ok: false,
      code: 'PLAN_QUOTA_REACHED',
      recommendedPlan: plan.id === 'trial' ? 'starter' : plan.id === 'starter' ? 'pro' : 'agency',
      error: `Alcanzaste el límite de ${plan.monthlyBatches} lotes este mes en tu plan ${plan.name}.`
    };
  }

  return { ok: true, plan, allowVideoReels: plan.allowVideoReels };
}

module.exports = {
  PLANS,
  isUnlimitedAdminEmail,
  getPlan,
  listPlans,
  recommendPlanForSelection,
  assertPlanAllowsAction
};
