'use strict';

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
    allowVideoReels: false,
    allowAutoSchedule: false,
    allowLivePublish: false,
    allowedPlatforms: ['instagram', 'facebook'],
    features: [
      'Análisis automático de tu página o perfil',
      '2 vistas previas gratis (3 Historias + 1 Flyer 4:5)',
      'Diseño editorial 3D rosado & moderno',
      'Sin tarjeta de crédito para probar'
    ]
  },
  starter: {
    id: 'starter',
    name: 'Plan Impulso',
    badge: '1 RED SOCIAL',
    priceClp: 19990,
    priceUsd: 22,
    billingLabel: '$19.990 CLP / mes',
    accent: '#f43f5e',
    maxChannels: 1,
    maxBrands: 1,
    monthlyBatches: 12,
    allowVideoReels: false,
    allowAutoSchedule: false,
    allowLivePublish: true,
    allowedPlatforms: ['facebook', 'instagram', 'tiktok'],
    features: [
      'Conecta 1 red (IG, FB o TikTok — incluso perfil personal)',
      'Análisis inteligente automático de tu página',
      '12 lotes mensuales (36 Historias + 12 Flyers Feed)',
      'Publicación invisible en 1 clic sin ventanas'
    ]
  },
  pro: {
    id: 'pro',
    name: 'Plan Pro Viral',
    badge: 'MÁS POPULAR · 2 REDES',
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
    allowedPlatforms: ['facebook', 'instagram', 'tiktok'],
    features: [
      'Meta Business Suite o 2 redes (Facebook + Instagram)',
      '30 lotes diarios: 90 Historias + 30 Videos Reels MP4',
      'Publicación automática diaria programada 24/7',
      'Análisis profundo + paleta rosado & editorial premium'
    ]
  },
  agency: {
    id: 'agency',
    name: 'Plan Full 360°',
    badge: '3 REDES + MULTI-MARCA',
    priceClp: 59990,
    priceUsd: 65,
    billingLabel: '$59.990 CLP / mes',
    accent: '#8b5cf6',
    maxChannels: 3,
    maxBrands: 5,
    monthlyBatches: 999,
    allowVideoReels: true,
    allowAutoSchedule: true,
    allowLivePublish: true,
    allowedPlatforms: ['facebook', 'instagram', 'tiktok'],
    features: [
      'Facebook + Instagram + Meta Suite + TikTok simultáneos',
      'Hasta 5 marcas/empresas administradas en un panel',
      'Videos Reels MP4 + Historias + Flyers ilimitados',
      'Programación diaria automática con prioridad máxima'
    ]
  }
};

function getPlan(planId) {
  return PLANS[planId] || PLANS.trial;
}

function listPlans() {
  return Object.values(PLANS);
}

/**
 * Calcula qué plan mínimo necesita el cliente según los canales elegidos y funciones deseadas.
 */
function recommendPlanForSelection({ channels = [], wantVideoReels = true, wantDailyAuto = true } = {}) {
  const unique = [...new Set(channels.filter((c) => ['facebook', 'instagram', 'tiktok'].includes(c)))];
  if (unique.length >= 3) return PLANS.agency;
  if (unique.length === 2 || wantVideoReels || wantDailyAuto) return PLANS.pro;
  if (unique.length === 1) return PLANS.starter;
  return PLANS.pro;
}

function assertPlanAllowsAction(user, { targets = [], mode = 'preview', wantVideo = false, scheduleRequested = false }) {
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
  getPlan,
  listPlans,
  recommendPlanForSelection,
  assertPlanAllowsAction
};
