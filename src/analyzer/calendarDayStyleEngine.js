'use strict';

function sanitizeDayCopyItem(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const k of ['tag', 'headline', 'accent', 'detailDescription', 'ctaLabel', 'winMsg', 'painMsg']) {
    if (raw[k] !== undefined) out[k] = String(raw[k] || '').trim().slice(0, k === 'detailDescription' ? 600 : 180);
  }
  if (Array.isArray(raw.cards)) {
    out.cards = raw.cards.slice(0, 4).map((c) => ({
      icon: String(c?.icon || '✦').slice(0, 8),
      title: String(c?.title || '').trim().slice(0, 90),
      desc: String(c?.desc || '').trim().slice(0, 180)
    }));
  }
  return Object.keys(out).length ? out : null;
}

function sanitizePublishMatrix(raw = null) {
  if (!raw || typeof raw !== 'object') return null;
  const mode = raw.mode === 'per_network' ? 'per_network' : 'uniform';
  const normNet = (n = {}) => ({
    enabled: n.enabled !== false,
    stories: n.stories !== false,
    feedPost: n.feedPost !== false,
    reel: n.reel !== false
  });
  const ig = normNet(raw.instagram || {});
  const fb = normNet(raw.facebook || {});
  if (mode === 'uniform') {
    const u = {
      stories: raw.uniform?.stories !== undefined ? Boolean(raw.uniform.stories) : (ig.stories || fb.stories),
      feedPost: raw.uniform?.feedPost !== undefined ? Boolean(raw.uniform.feedPost) : (ig.feedPost || fb.feedPost),
      reel: raw.uniform?.reel !== undefined ? Boolean(raw.uniform.reel) : (ig.reel || fb.reel)
    };
    return {
      mode: 'uniform',
      uniform: u,
      instagram: { enabled: ig.enabled, ...u },
      facebook: { enabled: fb.enabled, ...u }
    };
  }
  return {
    mode: 'per_network',
    uniform: {
      stories: ig.stories || fb.stories,
      feedPost: ig.feedPost || fb.feedPost,
      reel: ig.reel || fb.reel
    },
    instagram: ig,
    facebook: fb
  };
}

function sanitizeCustomReelVideo(raw = null) {
  if (!raw || typeof raw !== 'object' || !raw.fileName) return null;
  return {
    fileName: String(raw.fileName || '').trim().slice(0, 140),
    originalName: String(raw.originalName || raw.fileName || 'video.mp4').trim().slice(0, 140),
    durationSec: Math.max(0.5, Math.min(10, Number(raw.durationSec || 10))),
    sizeBytes: Math.max(0, Number(raw.sizeBytes || 0)),
    uploadedAt: raw.uploadedAt || new Date().toISOString()
  };
}

function sanitizeDayPlan(raw = {}) {
  if (!raw || typeof raw !== 'object') return {};
  const copy = (raw.copyDraft && typeof raw.copyDraft === 'object') ? raw.copyDraft : {};
  const styleOv = (raw.flyerStyleOverrides && typeof raw.flyerStyleOverrides === 'object') ? raw.flyerStyleOverrides : {};
  const reelOv = (raw.reelConfigOverrides && typeof raw.reelConfigOverrides === 'object') ? raw.reelConfigOverrides : {};
  const stories = Array.isArray(copy.stories)
    ? copy.stories.slice(0, 20).map(sanitizeDayCopyItem)
    : [];
  const feed = sanitizeDayCopyItem(copy.feed);
  const reel = (copy.reel && typeof copy.reel === 'object')
    ? {
        title: String(copy.reel.title || '').trim().slice(0, 140),
        hook: String(copy.reel.hook || '').trim().slice(0, 220),
        ctaLabel: String(copy.reel.ctaLabel || '').trim().slice(0, 80)
      }
    : null;

  const cleanOverrides = {};
  if (['auto', 'light', 'dark', 'none'].includes(String(styleOv.logoVariant || '').toLowerCase())) {
    cleanOverrides.logoVariant = String(styleOv.logoVariant).toLowerCase();
  }
  if (styleOv.logoScale !== undefined && Number.isFinite(Number(styleOv.logoScale))) {
    cleanOverrides.logoScale = Math.max(0.6, Math.min(1.8, Math.round(Number(styleOv.logoScale) * 100) / 100));
  }
  if (styleOv.fontScale !== undefined && Number.isFinite(Number(styleOv.fontScale))) {
    cleanOverrides.fontScale = Math.max(0.65, Math.min(1.65, Math.round(Number(styleOv.fontScale) * 100) / 100));
  }
  if (['original', 'random'].includes(String(styleOv.colorMode || '').toLowerCase())) {
    cleanOverrides.colorMode = String(styleOv.colorMode).toLowerCase();
  }
  if (['gradient', 'solid', 'gradient_transparent'].includes(String(styleOv.colorFillMode || '').toLowerCase())) {
    cleanOverrides.colorFillMode = String(styleOv.colorFillMode).toLowerCase();
  }

  const cleanReelOv = {};
  if (reelOv.prompt !== undefined) cleanReelOv.prompt = String(reelOv.prompt || '').trim().slice(0, 500);
  if (reelOv.durationSec !== undefined && Number.isFinite(Number(reelOv.durationSec))) {
    cleanReelOv.durationSec = Math.max(5, Math.min(30, Math.round(Number(reelOv.durationSec))));
  }
  if (reelOv.audioMode) cleanReelOv.audioMode = String(reelOv.audioMode).trim().slice(0, 40);
  if (reelOv.pace) cleanReelOv.pace = String(reelOv.pace).trim().slice(0, 30);

  const customReelVideo = sanitizeCustomReelVideo(raw.customReelVideo);
  const publishMatrix = sanitizePublishMatrix(raw.publishMatrix);

  return {
    productId: String(raw.productId || '').trim().slice(0, 80),
    topicTitle: String(raw.topicTitle || '').trim().slice(0, 160),
    postDescription: String(raw.postDescription || '').trim().slice(0, 2200),
    storyTemplateId: String(raw.storyTemplateId || '').trim().slice(0, 80),
    feedTemplateId: String(raw.feedTemplateId || '').trim().slice(0, 80),
    reelStyle: String(raw.reelStyle || '').trim().slice(0, 60),
    appliedTextPresetId: String(raw.appliedTextPresetId || '').trim().slice(0, 80),
    philosophyTag: String(raw.philosophyTag || '').trim().slice(0, 120),
    flyerStyleOverrides: cleanOverrides,
    ...(Object.keys(cleanReelOv).length ? { reelConfigOverrides: cleanReelOv } : {}),
    ...(customReelVideo ? { customReelVideo } : {}),
    ...(publishMatrix ? { publishMatrix } : {}),
    copyDraft: {
      ...(stories.some(Boolean) ? { stories } : {}),
      ...(feed ? { feed } : {}),
      ...(reel && (reel.title || reel.hook || reel.ctaLabel) ? { reel } : {})
    },
    updatedAt: new Date().toISOString()
  };
}

function applyDayPlanToDraft(baseDraft = {}, dayPlan = null) {
  if (!dayPlan || typeof dayPlan !== 'object') return baseDraft;
  const out = JSON.parse(JSON.stringify(baseDraft || {}));
  const copy = dayPlan.copyDraft || {};

  if (Array.isArray(copy.stories) && Array.isArray(out.stories)) {
    for (let i = 0; i < out.stories.length; i++) {
      const ov = copy.stories[i];
      if (!ov) continue;
      out.stories[i] = {
        ...out.stories[i],
        ...(ov.tag ? { tag: ov.tag } : {}),
        ...(ov.headline ? { headline: ov.headline } : {}),
        ...(ov.accent ? { accent: ov.accent } : {}),
        ...(ov.detailDescription ? { detailDescription: ov.detailDescription } : {}),
        ...(ov.ctaLabel ? { ctaLabel: ov.ctaLabel } : {}),
        ...(ov.winMsg ? { winMsg: ov.winMsg } : {}),
        ...(ov.painMsg ? { painMsg: ov.painMsg } : {}),
        ...(Array.isArray(ov.cards) && ov.cards.length ? { cards: ov.cards } : {})
      };
    }
  }

  if (copy.feed && out.feed) {
    out.feed = {
      ...out.feed,
      ...(copy.feed.tag ? { tag: copy.feed.tag } : {}),
      ...(copy.feed.headline ? { headline: copy.feed.headline } : {}),
      ...(copy.feed.accent ? { accent: copy.feed.accent } : {}),
      ...(copy.feed.detailDescription ? { detailDescription: copy.feed.detailDescription } : {}),
      ...(copy.feed.ctaLabel ? { ctaLabel: copy.feed.ctaLabel } : {}),
      ...(Array.isArray(copy.feed.cards) && copy.feed.cards.length ? { cards: copy.feed.cards } : {})
    };
  }

  if (copy.reel && out.reel) {
    if (copy.reel.ctaLabel) out.reel.ctaLabel = copy.reel.ctaLabel;
    if (Array.isArray(out.reel.scenes) && out.reel.scenes.length) {
      if (copy.reel.title) out.reel.scenes[0].headline = copy.reel.title;
      if (copy.reel.hook) out.reel.scenes[0].body = copy.reel.hook;
    }
  }

  if (dayPlan.postDescription) {
    out.caption = dayPlan.postDescription;
  }

  return out;
}

function escapeRegExp(s) {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function adaptTextForProduct(templateText, sourceProduct, targetProduct) {
  let out = String(templateText || '').trim();
  if (!out) return '';
  const srcName = String(sourceProduct?.name || '').trim();
  const srcPrice = String(sourceProduct?.price || '').trim();
  const tgtName = String(targetProduct?.name || '').trim();
  const tgtPrice = String(targetProduct?.price || '').trim();

  if (srcName && tgtName && srcName.toLowerCase() !== tgtName.toLowerCase()) {
    const re = new RegExp(escapeRegExp(srcName), 'gi');
    if (re.test(out)) {
      out = out.replace(re, tgtName);
    }
  }
  if (srcPrice && tgtPrice && srcPrice !== tgtPrice) {
    out = out.split(srcPrice).join(tgtPrice);
  }
  return out;
}

function extractStandardFreePhilosophy({ sourceDayPlan, sourceDraft, sourceProduct }) {
  const s0 = sourceDayPlan?.copyDraft?.stories?.[0] || sourceDraft?.stories?.[0] || {};
  const feed = sourceDayPlan?.copyDraft?.feed || sourceDraft?.feed || {};
  const caption = String(sourceDayPlan?.postDescription || sourceDraft?.caption || '').trim();
  const captionLines = caption.split('\n').map((l) => l.trim()).filter(Boolean);
  const emojiMatches = caption.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) || [];
  const usesEmojis = emojiMatches.length > 0;
  const cta = String(s0.ctaLabel || feed.ctaLabel || 'SOLICITAR AHORA').trim();
  const kickerStyle = String(s0.tag || feed.tag || 'DESTACADO DEL DÍA').trim();
  const isUppercaseHeadline = s0.headline && s0.headline === s0.headline.toUpperCase();
  return {
    engine: 'standard_free_analyzer',
    label: 'Análisis estándar gratuito (sin costo IA)',
    summary: `Replica tu formato editorial (${isUppercaseHeadline ? 'titulares en MAYÚSCULAS' : 'titulares directos'}, CTA "${cta}", ${usesEmojis ? 'con emoticonos energéticos' : 'estilo limpio y corporativo'}) adaptado al producto de cada día.`,
    kickerStyle,
    ctaLabel: cta,
    isUppercaseHeadline,
    usesEmojis,
    headlineSample: String(s0.headline || sourceProduct?.name || '').trim(),
    accentSample: String(s0.accent || '').trim(),
    detailSample: String(s0.detailDescription || '').trim(),
    captionLead: captionLines[0] || '',
    captionFooter: captionLines.length > 1 ? captionLines[captionLines.length - 1] : ''
  };
}

async function analyzeDayPhilosophyFree({ sourceDayPlan, sourceDraft, sourceProduct, useAi = true, fetchImpl = fetch }) {
  const standard = extractStandardFreePhilosophy({ sourceDayPlan, sourceDraft, sourceProduct });
  if (!useAi) return standard;

  const samplePayload = {
    sourceProduct: sourceProduct?.name || '',
    story1: sourceDayPlan?.copyDraft?.stories?.[0] || sourceDraft?.stories?.[0] || {},
    feed: sourceDayPlan?.copyDraft?.feed || sourceDraft?.feed || {},
    caption: String(sourceDayPlan?.postDescription || sourceDraft?.caption || '').slice(0, 600)
  };
  const prompt = `Analiza el estilo y filosofía de redacción de este día de calendario de redes sociales y devuelve SOLO un JSON válido con las claves:
{"summary":"resumen breve en español de la filosofía y temas","kickerPattern":"ej: OFERTA · {PRODUCTO}","headlinePattern":"ej: Descubre {PRODUCTO}","accentPattern":"ej: con atención rápida {PRECIO}","ctaLabel":"CTA corto","captionLeadPattern":"primera línea usando {PRODUCTO} y {PRECIO}","captionFooter":"cierre / llamado a la acción"}
Ejemplo editado por el cliente:
${JSON.stringify(samplePayload)}`;

  const tryParseJson = (txt) => {
    const m = String(txt || '').match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch { return null; }
  };

  // 1) Gemini Free Tier
  const gemKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (gemKey) {
    try {
      const res = await fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(gemKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 350 }
          })
        }
      );
      if (res.ok) {
        const data = await res.json();
        const txt = data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || '').join('') || '';
        const parsed = tryParseJson(txt);
        if (parsed?.summary) {
          return { ...standard, ...parsed, engine: 'gemini_free', label: 'Analizado con IA gratuita' };
        }
      }
    } catch {}
  }

  // 2) Groq Free Tier
  const groqKey = String(process.env.GROQ_API_KEY || '').trim();
  if (groqKey) {
    try {
      const res = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          temperature: 0.3,
          max_tokens: 350,
          messages: [{ role: 'user', content: prompt }]
        })
      });
      if (res.ok) {
        const data = await res.json();
        const parsed = tryParseJson(data?.choices?.[0]?.message?.content || '');
        if (parsed?.summary) {
          return { ...standard, ...parsed, engine: 'groq_free', label: 'Analizado con IA gratuita' };
        }
      }
    } catch {}
  }

  return standard;
}

async function replicateDayPhilosophyToMonth({
  brand,
  sourceDateKey,
  sourceDayPlan,
  sourceDraft,
  sourceProduct,
  calendar = [],
  useAi = true,
  includeVisualDesign = true,
  fetchImpl = fetch
}) {
  const philosophy = await analyzeDayPhilosophyFree({
    sourceDayPlan,
    sourceDraft,
    sourceProduct,
    useAi,
    fetchImpl
  });

  const existingDayPlans = { ...(brand?.calendarConfig?.dayPlans || {}) };
  let replicatedCount = 0;

  const fillPattern = (pat, prod, fallback) => {
    if (!pat) return fallback;
    return String(pat)
      .replace(/\{PRODUCTO\}/gi, prod?.name || brand?.name || 'Nuestro servicio')
      .replace(/\{PRECIO\}/gi, prod?.price || '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  };

  for (const day of calendar.slice(0, 30)) {
    const dk = String(day?.date || '').trim();
    if (!dk || dk === sourceDateKey) continue;
    const prod = day.product || sourceProduct || { name: brand?.name || 'Tu servicio', price: '', description: '' };
    const pName = String(prod.name || brand?.name || 'Servicio destacado').trim();
    const pPrice = String(prod.price || '').trim();
    const pDesc = String(prod.summary || prod.description || `Conoce ${pName} con atención rápida y personalizada.`).trim();

    const baseStories = (sourceDayPlan?.copyDraft?.stories?.length ? sourceDayPlan.copyDraft.stories : (sourceDraft?.stories || [])).slice(0, 3);
    const adaptedStories = [0, 1, 2].map((idx) => {
      const ref = baseStories[idx] || baseStories[0] || {};
      const rawHeadline = philosophy.headlinePattern && idx === 0
        ? fillPattern(philosophy.headlinePattern, prod, pName)
        : (adaptTextForProduct(ref.headline, sourceProduct, prod) || pName);
      const finalHeadline = philosophy.isUppercaseHeadline ? rawHeadline.toUpperCase() : rawHeadline;
      const finalAccent = philosophy.accentPattern && idx === 0
        ? fillPattern(philosophy.accentPattern, prod, pPrice || 'Disponible hoy')
        : (adaptTextForProduct(ref.accent, sourceProduct, prod) || pPrice || 'Atención inmediata');
      const finalDetail = idx === 0
        ? `${pDesc}${pPrice ? ` Valor: ${pPrice}.` : ''}`
        : (adaptTextForProduct(ref.detailDescription, sourceProduct, prod) || pDesc);
      return {
        tag: philosophy.kickerPattern
          ? fillPattern(philosophy.kickerPattern, prod, philosophy.kickerStyle)
          : (adaptTextForProduct(ref.tag, sourceProduct, prod) || philosophy.kickerStyle),
        headline: finalHeadline.slice(0, 140),
        accent: finalAccent.slice(0, 120),
        detailDescription: finalDetail.slice(0, 420),
        ctaLabel: philosophy.ctaLabel || ref.ctaLabel || 'SOLICITAR AHORA'
      };
    });

    const refFeed = sourceDayPlan?.copyDraft?.feed || sourceDraft?.feed || adaptedStories[0];
    const adaptedFeed = {
      tag: adaptedStories[0].tag,
      headline: adaptedStories[0].headline,
      accent: adaptedStories[0].accent,
      detailDescription: `${pDesc}${pPrice ? ` · Valor: ${pPrice}.` : ''}`,
      ctaLabel: philosophy.ctaLabel || refFeed.ctaLabel || 'SOLICITAR AHORA'
    };

    const refCaption = String(sourceDayPlan?.postDescription || sourceDraft?.caption || '').trim();
    const adaptedCaption = refCaption
      ? (adaptTextForProduct(refCaption, sourceProduct, prod).includes(pName)
          ? adaptTextForProduct(refCaption, sourceProduct, prod)
          : `${fillPattern(philosophy.captionLeadPattern, prod, `${pName}${pPrice ? ` (${pPrice})` : ''}`)}\n\n${pDesc}\n\n${philosophy.captionFooter || `Escríbenos hoy mismo.${brand?.website ? ` ${brand.website}` : ''}`}`.trim())
      : `${pName}${pPrice ? ` — ${pPrice}` : ''}\n\n${pDesc}`;

    existingDayPlans[dk] = sanitizeDayPlan({
      productId: prod.id || '',
      topicTitle: pName,
      postDescription: adaptedCaption,
      ...(includeVisualDesign ? {
        storyTemplateId: sourceDayPlan?.storyTemplateId || '',
        feedTemplateId: sourceDayPlan?.feedTemplateId || '',
        reelStyle: sourceDayPlan?.reelStyle || '',
        flyerStyleOverrides: sourceDayPlan?.flyerStyleOverrides || {}
      } : {}),
      appliedTextPresetId: sourceDayPlan?.appliedTextPresetId || '',
      philosophyTag: philosophy.label,
      copyDraft: {
        stories: adaptedStories,
        feed: adaptedFeed,
        reel: {
          title: adaptedStories[0].headline,
          hook: pDesc.slice(0, 180),
          ctaLabel: philosophy.ctaLabel || 'SOLICITAR AHORA'
        }
      }
    });
    replicatedCount += 1;
  }

  return {
    philosophy,
    dayPlans: existingDayPlans,
    replicatedCount
  };
}

module.exports = {
  sanitizePublishMatrix,
  sanitizeCustomReelVideo,
  sanitizeDayPlan,
  applyDayPlanToDraft,
  analyzeDayPhilosophyFree,
  replicateDayPhilosophyToMonth
};
