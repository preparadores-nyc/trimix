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
    name: 'Cuenta Gratuita (Explorar)',
    badge: 'PRUEBA SIN RIESGO · $0 HOY',
    priceClp: 0,
    priceUsd: 0,
    trialDays: 7,
    requiresCardForTrial: true,
    billingLabel: 'Explora gratis y activa 7–10 días sin cobro hoy',
    accent: '#ec4899',
    maxChannels: 1,
    maxBrands: 1,
    monthlyBatches: 2,
    allowVideoReels: true,
    allowAutoSchedule: false,
    allowLivePublish: false,
    allowedPlatforms: ['instagram', 'facebook'],
    features: [
      'Explora el estudio creativo y genera hasta 2 vistas previas de prueba',
      'Prueba el simulador en vivo de Chat Bot IA con tu PDF antes de suscribirte',
      'Planificador mensual de contenido editable día por día',
      'Activa cualquier plan con días gratis ($0 hoy) y cancela online cuando quieras'
    ]
  },
  starter: {
    id: 'starter',
    name: 'Plan Emprende',
    badge: '3 SERVICIOS EN 1 · 7 DÍAS GRATIS',
    priceClp: 19990,
    priceUsd: 21,
    trialDays: 7,
    requiresCardForTrial: true,
    trialNote: '7 días gratis ($0 hoy) · Luego $19.990 CLP/mes · Cancela cuando quieras',
    billingLabel: '7 días gratis · Luego $19.990 CLP / mes',
    accent: '#f43f5e',
    maxChannels: 1,
    maxBrands: 1,
    monthlyBatches: 20,
    allowVideoReels: true,
    allowAutoSchedule: false,
    allowLivePublish: true,
    allowedPlatforms: ['facebook', 'instagram'],
    features: [
      'Estudio de Diseño: 1 página (Instagram o Facebook), 20 lotes/mes (Historias + Post 1:1 + Reel IA o video propio 10s)',
      'Calendario mensual 100% editable día por día + 41 plantillas Pro + sobrescritura de plantillas guardadas',
      'Chat Bot IA 24/7 (Beta): atención conversacional con memoria por hilo y base PDF en 1 canal',
      'Anuncios Meta (Beta): visualiza, activa, pausa y edita tus campañas desde un solo panel'
    ]
  },
  pro: {
    id: 'pro',
    name: 'Plan Negocio Pro',
    badge: 'MÁS POPULAR · 10 DÍAS GRATIS',
    priceClp: 39990,
    priceUsd: 42,
    trialDays: 10,
    requiresCardForTrial: true,
    trialNote: '10 días gratis ($0 hoy) · Luego $39.990 CLP/mes · Cancela cuando quieras',
    billingLabel: '10 días gratis · Luego $39.990 CLP / mes',
    accent: '#ec4899',
    maxChannels: 2,
    maxBrands: 3,
    monthlyBatches: 45,
    allowVideoReels: true,
    allowAutoSchedule: true,
    allowLivePublish: true,
    allowedPlatforms: ['facebook', 'instagram'],
    features: [
      'Estudio de Diseño completo: hasta 3 páginas (Instagram + Facebook) con publicación diaria automática y selección por red',
      '45 lotes/mes: hasta 20 productos/día en Historias + Post 1:1 + Reels MP4 (13 estilos + 3D) o video propio 10s',
      'Chat Bot IA 24/7 (Beta): multicanal con memoria (Facebook, Instagram, WhatsApp y comentarios) + PDFs por página',
      'Anuncios Meta (Beta): crea, edita presupuesto/duración, activa/pausa y controla todas tus campañas + replicación IA del mes'
    ]
  },
  agency: {
    id: 'agency',
    name: 'Plan Agencia / Multi-Marca',
    badge: 'HASTA 10 PÁGINAS · 10 DÍAS GRATIS',
    priceClp: 79990,
    priceUsd: 84,
    trialDays: 10,
    requiresCardForTrial: true,
    trialNote: '10 días gratis ($0 hoy) · Luego $79.990 CLP/mes · Cancela cuando quieras',
    billingLabel: '10 días gratis · Luego $79.990 CLP / mes',
    accent: '#8b5cf6',
    maxChannels: 2,
    maxBrands: 10,
    monthlyBatches: 999,
    allowVideoReels: true,
    allowAutoSchedule: true,
    allowLivePublish: true,
    allowedPlatforms: ['facebook', 'instagram'],
    features: [
      'Hasta 10 páginas/marcas organizadas por portafolio con aislamiento total de PDFs, logos y configuración',
      'Lotes diarios ilimitados en Estudio de Diseño: Historias + Post 1:1 + Reels MP4 + Mis Plantillas 1-a-1',
      'Chat Bot IA 24/7 (Beta) independiente con memoria y base PDF por cada marca (FB, IG, WhatsApp + comentarios)',
      'Gestor completo de Anuncios Meta (Beta) por marca + plantillas compartidas sobrescribibles y prioridad'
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
