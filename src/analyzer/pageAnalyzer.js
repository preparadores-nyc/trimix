'use strict';

/**
 * Analizador inteligente de página / perfil conectado:
 * Inspecciona la URL o perfil público conectado (Instagram, Facebook, TikTok o Sitio Web)
 * y extrae automáticamente nombre, descripción, colores, logo y temas rotativos
 * listos para generar 3 Historias + 1 Video Reel/Feed en diseño v2.5 sin exponer backend alguno.
 */

function stripTags(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchMeta(html, attrName, attrVal) {
  const re1 = new RegExp(`<meta[^>]+${attrName}=["']${attrVal}["'][^>]+content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${attrVal}["']`, 'i');
  return (html.match(re1)?.[1] || html.match(re2)?.[1] || '').trim();
}

function pickPaletteFromContext(text, themeColor) {
  const low = `${text} ${themeColor}`.toLowerCase();
  if (/belleza|estética|spa|moda|uñas|ropa|pink|rosa|cosmét|makeup|salon/.test(low)) return 'nycCoral';
  if (/salud|clínica|dent|médic|eco|natural|nutri|fit/.test(low)) return 'nycTeal';
  if (/tech|ia|app|soft|agencia|marketing|creative/.test(low)) return 'nycIndigo';
  if (/legal|inmob|corredora|abogad|finanz|empresa|contab/.test(low)) return 'nycRoyal';
  return 'nycCoral';
}

function inferBrandFromTarget({ sourceUrl = '', platform = 'instagram', handle = '', businessName = '', niche = '' }) {
  let cleanUrl = String(sourceUrl || '').trim();
  const cleanHandle = String(handle || '').replace(/^@/, '').trim();

  if (!cleanUrl && cleanHandle) {
    if (platform === 'instagram') cleanUrl = `https://www.instagram.com/${cleanHandle}/`;
    else if (platform === 'tiktok') cleanUrl = `https://www.tiktok.com/@${cleanHandle}`;
    else if (platform === 'facebook') cleanUrl = `https://www.facebook.com/${cleanHandle}`;
  }
  if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
    cleanUrl = `https://${cleanUrl}`;
  }

  return { cleanUrl, cleanHandle };
}

async function analyzeConnectedPage({ sourceUrl = '', platform = 'instagram', handle = '', businessName = '', niche = '', whatsapp = '' }) {
  const { cleanUrl, cleanHandle } = inferBrandFromTarget({ sourceUrl, platform, handle, businessName, niche });

  let title = '';
  let description = '';
  let ogImage = '';
  let themeColor = '';
  let snippet = '';

  if (cleanUrl) {
    try {
      const res = await fetch(cleanUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; TrimixBrandAnalyzer/1.0)',
          'Accept-Language': 'es-CL,es;q=0.9,en;q=0.8'
        },
        signal: AbortSignal.timeout(7500)
      });
      if (res.ok) {
        const html = await res.text();
        title = matchMeta(html, 'property', 'og:title') ||
          matchMeta(html, 'name', 'twitter:title') ||
          (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim();
        description = matchMeta(html, 'property', 'og:description') ||
          matchMeta(html, 'name', 'description') || '';
        ogImage = matchMeta(html, 'property', 'og:image') || '';
        themeColor = matchMeta(html, 'name', 'theme-color') || '';
        snippet = stripTags(html).slice(0, 600);
      }
    } catch {
      // Fallback limpio usando los datos ingresados por el usuario
    }
  }

  // Limpia títulos típicos de redes sociales ("Nombre (@user) • Instagram photos...")
  const cleanedTitle = title
    .replace(/\(@[^)]+\)/g, '')
    .replace(/[•|·\-–]\s*(Instagram|TikTok|Facebook).*$/i, '')
    .trim();

  const resolvedName = String(businessName || cleanedTitle || cleanHandle || 'Mi Marca').slice(0, 36).trim();
  const domainDisplay = cleanUrl
    ? cleanUrl.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
    : (cleanHandle ? `${platform}.com/${cleanHandle}` : 'tumarca.cl');
  const contextText = `${resolvedName} ${description} ${niche} ${snippet}`.trim();
  const palette = pickPaletteFromContext(contextText, themeColor);

  const truncateWords = (txt, maxLen = 56) => {
    const clean = String(txt || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    const cut = clean.slice(0, maxLen);
    const sp = cut.lastIndexOf(' ');
    return (sp > 20 ? cut.slice(0, sp) : cut).trim();
  };
  const summaryDesc = description
    ? description.slice(0, 120)
    : `Automatiza tus publicaciones y clientes de ${resolvedName} sin esperas.`;
  const shortNiche = String(niche || 'MARCA AUTOMATIZADA').toUpperCase().slice(0, 28);

  const topics = [
    {
      slug: 'propuesta-principal',
      tag: `${shortNiche} · 24/7`,
      headline: `${resolvedName}`,
      accent: 'en piloto automático',
      painUser: '@cliente_actual',
      painMsg: 'Tardan horas en responder y todo es súper lento.',
      painPill: 'Respuestas lentas y procesos manuales',
      winUser: '@cliente_feliz',
      winMsg: `¡Con ${resolvedName} fue súper rápido y claro! 💖`,
      panelTitle: `SOLUCIÓN ${resolvedName.toUpperCase()}`,
      ctaLabel: 'VER MÁS AHORA',
      ctaUrl: domainDisplay,
      palette,
      cards: [
        { icon: '⚡', title: 'Respuesta inmediata', desc: truncateWords(summaryDesc, 56), tag: 'RÁPIDO', time: '< 2 min' },
        { icon: '💎', title: 'Calidad garantizada', desc: 'Atención clara paso a paso', tag: 'TOP', time: '24/7' },
        { icon: '📲', title: 'Directo a tu móvil', desc: `Disponible vía ${domainDisplay}`, tag: 'ONLINE', time: 'AHORA' }
      ]
    },
    {
      slug: 'beneficio-clave',
      tag: 'CLIENTES FELICES · CHILE',
      headline: 'Olvídate de esperar',
      accent: 'por atención lenta',
      painUser: '@buscando_opcion',
      painMsg: 'Escribo a mil partes y nadie da precios claros.',
      painPill: 'Sin información ni seguimiento',
      winUser: '@recomendado_ok',
      winMsg: '¡Aquí revisé todo al instante y sin rodeos! ✨',
      panelTitle: 'EXPERIENCIA DIGITAL',
      ctaLabel: 'SOLICITAR HOY',
      ctaUrl: domainDisplay,
      palette: 'nycIndigo',
      cards: [
        { icon: '🎯', title: 'Todo en un clic', desc: 'Sin filas ni formularios largos', tag: 'FÁCIL', time: '0:30 min' },
        { icon: '🛡️', title: 'Compra segura', desc: 'Transparencia desde el inicio', tag: 'SEGURO', time: '100%' },
        { icon: '🚀', title: 'Entrega récord', desc: 'Resultados el mismo día', tag: 'EXPRESS', time: '< 2 min' }
      ]
    },
    {
      slug: 'oferta-destacada',
      tag: `EXCLUSIVO · ${resolvedName.toUpperCase()}`,
      headline: 'Tu mejor decisión',
      accent: 'disponible hoy',
      painUser: '@cliente_dudoso',
      painMsg: '¿De verdad funciona tan rápido como dicen?',
      painPill: 'Miedo a perder tiempo y dinero',
      winUser: '@cliente_vip',
      winMsg: `¡100% real! Lo mejor de ${resolvedName} ⭐`,
      panelTitle: 'SISTEMA INTELIGENTE',
      ctaLabel: 'EMPEZAR AHORA',
      ctaUrl: domainDisplay,
      palette: 'nycTeal',
      cards: [
        { icon: '🔥', title: 'Alta conversión', desc: 'Pensado para resolver hoy', tag: 'HOY', time: 'ACTIVO' },
        { icon: '💬', title: 'Contacto directo', desc: whatsapp || 'Soporte personalizado 24/7', tag: 'DIRECTO', time: '24/7' },
        { icon: '🏆', title: 'Marca verificada', desc: resolvedName, tag: 'OFICIAL', time: '5 ★' }
      ]
    }
  ];

  return {
    ok: true,
    analyzed: {
      sourceUrl: cleanUrl,
      platform,
      name: resolvedName,
      description: summaryDesc,
      logoUrl: ogImage || '',
      palette,
      website: domainDisplay,
      whatsapp: whatsapp || '',
      uniqueBadge: `${resolvedName.toUpperCase()} · AUTOMATIZADO 24/7`,
      shortBadge: 'MARCA ANALIZADA',
      pillWin: 'Rápido · Simple · Sin esperas',
      topics
    }
  };
}

module.exports = {
  analyzeConnectedPage
};