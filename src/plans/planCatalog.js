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
    name: 'Cuenta Gratuita (Sin tarjeta)',
    badge: 'ACTIVA 10 DÍAS GRATIS CON TARJETA',
    priceClp: 0,
    priceUsd: 0,
    trialDays: 10,
    requiresCardForTrial: true,
    billingLabel: 'Activa tu prueba de 10 días gratis ($0 hoy)',
    accent: '#ec4899',
    maxChannels: 1,
    maxBrands: 1,
    monthlyBatches: 2,
    allowVideoReels: true,
    allowAutoSchedule: false,
    allowLivePublish: false,
    allowedPlatforms: ['instagram', 'facebook'],
    features: [
      'Explora el estudio y genera hasta 2 vistas previas de prueba',
      'Ingresa tu tarjeta/medio de pago para activar 10 días gratis ($0 hoy)',
      'Publicación automática y lotes completos al iniciar tus 10 días gratis',
      'Cancela online antes del día 10 sin ningún cobro'
    ]
  },
  starter: {
    id: 'starter',
    name: 'Plan Emprende',
    badge: '10 DÍAS GRATIS · $0 HOY',
    priceClp: 19990,
    priceUsd: 22,
    trialDays: 10,
    requiresCardForTrial: true,
    trialNote: '10 días gratis ingresando tu tarjeta · Luego $19.990 CLP/mes · Cancela cuando quieras',
    billingLabel: '10 días gratis · Luego $19.990 CLP / mes',
    accent: '#f43f5e',
    maxChannels: 1,
    maxBrands: 1,
    monthlyBatches: 15,
    allowVideoReels: true,
    allowAutoSchedule: false,
    allowLivePublish: true,
    allowedPlatforms: ['facebook', 'instagram'],
    features: [
      '10 días 100% gratis ingresando tu tarjeta ($0 hoy · cancela antes del día 10)',
      '1 página conectada (Instagram Profesional o Página de Facebook)',
      '15 lotes mensuales: Historias 9:16 + Post 1:1 + Video Reel MP4 30fps',
      '41 plantillas Pro + 48 paletas (degradado/fijo) + fotos de producto + plantillas guardables'
    ]
  },
  pro: {
    id: 'pro',
    name: 'Plan Negocio Pro',
    badge: 'MÁS POPULAR · 10 DÍAS GRATIS',
    priceClp: 34990,
    priceUsd: 39,
    trialDays: 10,
    requiresCardForTrial: true,
    trialNote: '10 días gratis ingresando tu tarjeta · Luego $34.990 CLP/mes · Cancela cuando quieras',
    billingLabel: '10 días gratis · Luego $34.990 CLP / mes',
    accent: '#ec4899',
    maxChannels: 2,
    maxBrands: 2,
    monthlyBatches: 30,
    allowVideoReels: true,
    allowAutoSchedule: true,
    allowLivePublish: true,
    allowedPlatforms: ['facebook', 'instagram'],
    features: [
      '10 días 100% gratis ingresando tu tarjeta ($0 hoy · cancela antes del día 10)',
      'Hasta 2 marcas/páginas en simultáneo (Instagram + Facebook)',
      'Publicación diaria automática (05:00–18:00) · 1 a 20 productos/día en Historias + Post + Reel',
      'Flyer Rotativo + Reel Rotativo (13 estilos incl. Presentador HD y 3D) + Mis Plantillas 1-a-1'
    ]
  },
  agency: {
    id: 'agency',
    name: 'Plan Agencia 360°',
    badge: 'MULTI-MARCA · 10 DÍAS GRATIS',
    priceClp: 69990,
    priceUsd: 75,
    trialDays: 10,
    requiresCardForTrial: true,
    trialNote: '10 días gratis ingresando tu tarjeta · Luego $69.990 CLP/mes · Cancela cuando quieras',
    billingLabel: '10 días gratis · Luego $69.990 CLP / mes',
    accent: '#8b5cf6',
    maxChannels: 2,
    maxBrands: 8,
    monthlyBatches: 999,
    allowVideoReels: true,
    allowAutoSchedule: true,
    allowLivePublish: true,
    allowedPlatforms: ['facebook', 'instagram'],
    features: [
      '10 días 100% gratis ingresando tu tarjeta ($0 hoy · cancela antes del día 10)',
      'Hasta 8 marcas/páginas con configuración aislada y plantillas compartidas a nivel cuenta',
      'Lotes diarios ilimitados (1–20 Historias + Post 1:1 + Reels MP4) en Instagram y Facebook',
      'Programación automática prioritaria + catálogos PDF ilimitados + plantillas completas de página'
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
      error: `Activa primero tu prueba de 10 días gratis ($0 hoy) ingresando tu tarjeta en Mercado Pago para publicar automáticamente en tus redes.`
    };
  }

  if (scheduleRequested && !plan.allowAutoSchedule) {
    return {
      ok: false,
      code: 'PLAN_SCHEDULE_LOCKED',
      recommendedPlan: 'pro',
      error: `La programación automática diaria requiere Plan Negocio Pro o Agencia 360° (ambos incluyen 10 días gratis ingresando tu tarjeta).`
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
