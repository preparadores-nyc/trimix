'use strict';

const crypto = require('node:crypto');

function verifyMercadoPagoSignature({ headers = {}, dataId = '', secret = '' }) {
  if (!secret) return true;
  const sigHeader = String(headers['x-signature'] || '');
  const reqId = String(headers['x-request-id'] || '');
  if (!sigHeader) return false;

  const parts = Object.fromEntries(
    sigHeader.split(',').map((p) => {
      const idx = p.indexOf('=');
      if (idx < 0) return [p.trim(), ''];
      return [p.slice(0, idx).trim(), p.slice(idx + 1).trim()];
    })
  );
  if (!parts.ts || !parts.v1) return false;

  const rawId = String(dataId || '');
  const candidates = rawId && rawId !== rawId.toLowerCase() ? [rawId, rawId.toLowerCase()] : [rawId];

  for (const idVal of candidates) {
    const manifest = `id:${idVal};request-id:${reqId};ts:${parts.ts};`;
    const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
    const a = Buffer.from(parts.v1, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }
  return false;
}

function parseExternalReference(ref) {
  if (typeof ref !== 'string' || !ref.includes('::')) return null;
  const [userId, planId, checkoutId] = ref.split('::');
  if (!userId || !planId) return null;
  return { userId: userId.trim(), planId: planId.trim(), checkoutId: checkoutId ? checkoutId.trim() : null };
}

async function mpApiRequest({ url, method = 'GET', accessToken, body = null, fetchFn = fetch }) {
  const opts = {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    signal: AbortSignal.timeout(12000)
  };
  if (body !== null) opts.body = JSON.stringify(body);
  const resp = await fetchFn(url, opts);
  const data = await resp.json().catch(() => ({}));
  return { ok: resp.ok, status: resp.status, data };
}

async function cancelPreapprovalOnMp({ preapprovalId, accessToken, fetchFn = fetch }) {
  if (!preapprovalId || !accessToken) return { ok: false, skipped: true };
  return mpApiRequest({
    url: `https://api.mercadopago.com/preapproval/${encodeURIComponent(preapprovalId)}`,
    method: 'PUT',
    accessToken,
    body: { status: 'cancelled' },
    fetchFn
  });
}

async function createPlanCheckoutSession({
  user,
  plan,
  billingType = 'subscription',
  returnBase,
  webhookUrl,
  accessToken,
  store,
  fetchFn = fetch
}) {
  const checkoutId = crypto.randomUUID();
  const cleanBilling = billingType === 'one_time' ? 'one_time' : 'subscription';
  const extRef = `${user.id}::${plan.id}::${checkoutId}`;

  if (cleanBilling === 'one_time') {
    const { ok, data } = await mpApiRequest({
      url: 'https://api.mercadopago.com/checkout/preferences',
      method: 'POST',
      accessToken,
      fetchFn,
      body: {
        items: [
          {
            id: plan.id,
            title: `Trimix — ${plan.name} (1 mes · ${plan.badge})`,
            quantity: 1,
            currency_id: 'CLP',
            unit_price: plan.priceClp
          }
        ],
        payer: { name: user.name, email: user.email },
        external_reference: extRef,
        back_urls: {
          success: `${returnBase}/?mp_status=approved&plan=${plan.id}&ref=${checkoutId}`,
          failure: `${returnBase}/?mp_status=failure&plan=${plan.id}`,
          pending: `${returnBase}/?mp_status=pending&plan=${plan.id}`
        },
        auto_return: 'approved',
        notification_url: webhookUrl
      }
    });
    if (!ok || !data.init_point) {
      throw new Error(data.message || 'Mercado Pago no pudo crear el enlace de pago único.');
    }
    if (store?.savePendingCheckout) {
      store.savePendingCheckout({
        id: checkoutId,
        userId: user.id,
        planId: plan.id,
        billingType: 'one_time',
        mpPreferenceId: data.id || null
      });
    }
    return {
      mode: 'mercadopago',
      billingType: 'one_time',
      initPoint: data.init_point,
      checkoutUrl: data.init_point,
      preferenceId: data.id,
      checkoutId,
      plan
    };
  }

  const trialDays = Math.max(0, Number(plan.trialDays ?? 10));
  const startDate = new Date(Date.now() + 2 * 60 * 1000).toISOString();
  const reason = `Trimix ${plan.name} (${trialDays} días gratis)`.slice(0, 60);
  const preapprovalBody = {
    reason,
    external_reference: extRef,
    payer_email: user.email,
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: plan.priceClp,
      currency_id: 'CLP',
      start_date: startDate,
      ...(trialDays > 0 ? { free_trial: { frequency: trialDays, frequency_type: 'days' } } : {})
    },
    back_url: `${returnBase}/?mp_status=sub_return&plan=${plan.id}&ref=${checkoutId}`,
    status: 'pending'
  };

  let { ok, data } = await mpApiRequest({
    url: 'https://api.mercadopago.com/preapproval',
    method: 'POST',
    accessToken,
    fetchFn,
    body: preapprovalBody
  });

  // Fallback si la cuenta MP no acepta `free_trial`: diferir el primer cobro 10 días vía `start_date`
  if ((!ok || !data.init_point) && trialDays > 0) {
    const deferredStart = new Date(Date.now() + trialDays * 86400 * 1000).toISOString();
    const fallbackBody = {
      ...preapprovalBody,
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: plan.priceClp,
        currency_id: 'CLP',
        start_date: deferredStart
      }
    };
    ({ ok, data } = await mpApiRequest({
      url: 'https://api.mercadopago.com/preapproval',
      method: 'POST',
      accessToken,
      fetchFn,
      body: fallbackBody
    }));
  }

  if (!ok || !data.init_point) {
    throw new Error(data.message || 'Mercado Pago no pudo crear la suscripción con 10 días gratis.');
  }
  if (store?.savePendingCheckout) {
    store.savePendingCheckout({
      id: checkoutId,
      userId: user.id,
      planId: plan.id,
      billingType: 'subscription',
      trialDays,
      mpPreapprovalId: data.id || null
    });
  }
  return {
    mode: 'mercadopago',
    billingType: 'subscription',
    trialDays,
    initPoint: data.init_point,
    checkoutUrl: data.init_point,
    preapprovalId: data.id,
    checkoutId,
    plan
  };
}

function shouldTreatAsCycleRenewal(user, mpPreapprovalId) {
  if (!user || !user.planActivatedAt) return false;
  if (!mpPreapprovalId || user.mpPreapprovalId !== mpPreapprovalId) return false;
  const ageMs = Date.now() - (Date.parse(user.planActivatedAt) || 0);
  return ageMs > 15 * 86400 * 1000;
}

async function reconcilePreapprovalFromMp({
  preapprovalId,
  expectedUserId = null,
  accessToken,
  store,
  plans,
  fetchFn = fetch
}) {
  if (!preapprovalId || !accessToken) return { ok: false, reason: 'MISSING_PARAMS' };
  const { ok, status: httpStatus, data: pre } = await mpApiRequest({
    url: `https://api.mercadopago.com/preapproval/${encodeURIComponent(preapprovalId)}`,
    accessToken,
    fetchFn
  });
  if (!ok) return { ok: false, reason: 'MP_FETCH_ERROR', httpStatus };

  const parsedRef = parseExternalReference(pre.external_reference);
  const pending = store.findPendingCheckout ? store.findPendingCheckout({ preapprovalId }) : null;
  const linkedUser = store.findUserByPreapprovalId ? store.findUserByPreapprovalId(preapprovalId) : null;

  const userId = parsedRef?.userId || pending?.userId || linkedUser?.id || null;
  const planId = parsedRef?.planId || pending?.planId || linkedUser?.planId || null;
  if (expectedUserId && userId && userId !== expectedUserId) return { ok: false, reason: 'USER_MISMATCH' };

  const plan = plans.find((p) => p.id === planId);
  if (!userId || !plan) return { ok: false, reason: 'USER_OR_PLAN_NOT_FOUND', status: pre.status };

  const recurring = pre.auto_recurring || {};
  const amount = Number(recurring.transaction_amount || 0);
  const currencyOk = !recurring.currency_id || String(recurring.currency_id).toUpperCase() === 'CLP';
  if (!currencyOk || amount < plan.priceClp) return { ok: false, reason: 'AMOUNT_MISMATCH' };

  const mpStatus = String(pre.status || '').toLowerCase();
  if (mpStatus === 'authorized') {
    const existingUser = store.getUserById(userId);
    const isCycleRenewal = shouldTreatAsCycleRenewal(existingUser, preapprovalId);
    const result = store.activatePlanForUser(userId, plan.id, {
      paymentRef: `PREAPPROVAL-${preapprovalId}`,
      mpPreapprovalId: preapprovalId,
      billingType: 'subscription',
      autoRenew: true,
      amountClp: amount,
      isCycleRenewal
    });
    if (result.replacedPreapprovalId) {
      await cancelPreapprovalOnMp({ preapprovalId: result.replacedPreapprovalId, accessToken, fetchFn }).catch(() => {});
    }
    return { ok: true, status: 'authorized', activated: !result.duplicate, user: result.user, order: result.order };
  }

  if (mpStatus === 'paused' || mpStatus === 'cancelled') {
    const updated = store.updateSubscriptionStatusFromMp({
      preapprovalId,
      userId,
      status: mpStatus,
      chargeFailed: mpStatus === 'paused',
      reason: mpStatus === 'paused' ? 'Suscripción pausada por fallo de cobro.' : 'Suscripción cancelada en Mercado Pago.'
    });
    return { ok: true, status: mpStatus, user: updated };
  }

  return { ok: true, status: mpStatus || 'pending' };
}

async function reconcilePaymentFromMp({ paymentId, expectedUserId = null, accessToken, store, plans, fetchFn = fetch }) {
  if (!paymentId || !accessToken) return { ok: false, reason: 'MISSING_PARAMS' };
  const { ok, status: httpStatus, data: payment } = await mpApiRequest({
    url: `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,
    accessToken,
    fetchFn
  });
  if (!ok) return { ok: false, reason: 'MP_FETCH_ERROR', httpStatus };

  const parsedRef = parseExternalReference(payment.external_reference);
  if (!parsedRef) return { ok: false, reason: 'NO_EXTERNAL_REF' };
  if (expectedUserId && parsedRef.userId !== expectedUserId) return { ok: false, reason: 'USER_MISMATCH' };

  const plan = plans.find((p) => p.id === parsedRef.planId);
  if (!plan) return { ok: false, reason: 'PLAN_NOT_FOUND' };

  const status = String(payment.status || '').toLowerCase();
  const amount = Number(payment.transaction_amount || 0);
  if (status === 'approved' && amount >= plan.priceClp) {
    const result = store.activatePlanForUser(parsedRef.userId, plan.id, {
      paymentRef: `PAYMENT-${paymentId}`,
      billingType: 'one_time',
      autoRenew: false,
      amountClp: amount
    });
    return { ok: true, status: 'approved', activated: !result.duplicate, user: result.user, order: result.order };
  }
  return { ok: true, status };
}

module.exports = {
  verifyMercadoPagoSignature,
  parseExternalReference,
  cancelPreapprovalOnMp,
  createPlanCheckoutSession,
  reconcilePreapprovalFromMp,
  reconcilePaymentFromMp
};
