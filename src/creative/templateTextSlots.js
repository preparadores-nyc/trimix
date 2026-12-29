'use strict';

/**
 * Inspector automático de bloques de texto por plantilla.
 * Consulta la estructura HTML real de cada plantilla elegida (41 plantillas Pro + Mis Plantillas)
 * para ofrecer al usuario controles exactos de tamaño para TODOS los textos presentes en esa plantilla.
 */

const ALL_TEXT_SLOT_DEFS = [
  { id: 'brand', label: 'Nombre de marca / Encabezado', hint: 'Texto superior junto al logo' },
  { id: 'tag', label: 'Etiqueta / Categoría superior', hint: 'Cintillo o badge destacado arriba' },
  { id: 'title', label: 'Titular principal', hint: 'Título grande del producto o tema' },
  { id: 'accent', label: 'Subtítulo / Destacado', hint: 'Segunda línea o frase resaltada' },
  { id: 'price', label: 'Precio / Chip de oferta', hint: 'Valor, promoción o etiqueta de precio' },
  { id: 'detail', label: 'Descripción / Texto principal', hint: 'Párrafo explicativo central' },
  { id: 'points', label: 'Puntos destacados / Pasos', hint: 'Lista de beneficios, pasos o viñetas' },
  { id: 'bubble', label: 'Mensajes / Comparativa / Tarjetas', hint: 'Burbujas, testimonios o columnas comparativas' },
  { id: 'cta', label: 'Botón de acción (CTA)', hint: 'Llamado a la acción (ej. Solicitar ahora)' },
  { id: 'footer', label: 'Pie / Sitio web / Contacto', hint: 'Dominio web, WhatsApp o @usuario inferior' }
];

const TEXT_SLOT_MAP = Object.fromEntries(ALL_TEXT_SLOT_DEFS.map((s) => [s.id, s]));
const SLOT_CACHE = new Map();

function inspectTemplateTextSlots(tpl, { hasPrice = true, hasProductImage = false } = {}) {
  const tplId = String(tpl?.id || 'glass-pink').trim();
  const cacheKey = `${tplId}|${tpl?.isCustom ? 'c' : 'b'}|${hasPrice ? 1 : 0}|${hasProductImage ? 1 : 0}`;
  if (SLOT_CACHE.has(cacheKey)) return SLOT_CACHE.get(cacheKey);

  try {
    const { buildHtmlFlyer } = require('./htmlTemplates');
    const sampleBrand = {
      id: 'slot-probe',
      name: 'PROBE_BRAND_NAME',
      website: 'probe-site.example',
      whatsapp: '+56 9 1111 2222',
      flyerStyleConfig: { logoVariant: 'auto', logoScale: 1, fontScale: 1 },
      products: [
        {
          id: 'p1',
          name: 'PROBE_TITLE_TEXT',
          price: hasPrice ? '$19.990' : '',
          description: 'PROBE_DETAIL_DESCRIPTION completo para pruebas.',
          features: ['PROBE_POINT_ONE', 'PROBE_POINT_TWO', 'PROBE_POINT_THREE']
        }
      ]
    };
    const sampleTopic = {
      tag: 'PROBE_TOP_TAG',
      headline: 'PROBE_TITLE_TEXT',
      accent: 'PROBE_ACCENT_TEXT',
      detailDescription: 'PROBE_DETAIL_DESCRIPTION completo para pruebas.',
      ctaLabel: 'PROBE_CTA_LABEL',
      ctaUrl: 'probe-site.example',
      painUser: '@probe_pain_user',
      painMsg: 'PROBE_BUBBLE_MSG antes del servicio.',
      painPill: 'PROBE_BUBBLE_PILL',
      winUser: '@probe_win_user',
      winMsg: 'PROBE_BUBBLE_WIN excelente atencion.',
      cards: [
        { title: 'PROBE_POINT_ONE', desc: 'Detalle del punto uno', tag: '01' },
        { title: 'PROBE_POINT_TWO', desc: 'Detalle del punto dos', tag: '02' },
        { title: 'PROBE_POINT_THREE', desc: 'Detalle del punto tres', tag: '03' }
      ]
    };

    const htmlStory = buildHtmlFlyer({
      brand: sampleBrand,
      topic: sampleTopic,
      productOfTheDay: sampleBrand.products[0],
      template: tpl || { id: tplId },
      format: 'story',
      productImageDataUri: hasProductImage ? 'data:image/png;base64,iVBORw0KGgo=' : ''
    });
    const body = (htmlStory.split('<body>')[1] || htmlStory).split('<script>')[0];

    const detected = [];
    const addIf = (id, cond) => {
      if (cond && TEXT_SLOT_MAP[id]) detected.push(TEXT_SLOT_MAP[id]);
    };

    addIf('brand', /PROBE_BRAND_NAME/i.test(body));
    addIf('tag', /PROBE_TOP_TAG/i.test(body));
    addIf('title', /PROBE_TITLE_TEXT|PROBE_TITLE/i.test(body));
    addIf('accent', /PROBE_ACCENT_TEXT/i.test(body));
    addIf('price', /19\.990|price-chip|data-text-role="price"/i.test(body));
    addIf('detail', /PROBE_DETAIL_DESCRIPTION/i.test(body));
    addIf('points', /PROBE_POINT_ONE|af-item|af-points/i.test(body));
    addIf('bubble', /PROBE_BUBBLE_MSG|PROBE_BUBBLE_WIN|PROBE_BUBBLE_PILL|@probe_pain_user|vs-row|card-cmp/i.test(body));
    addIf('cta', /PROBE_CTA_LABEL/i.test(body));
    addIf('footer', /probe-site\.example|1111 2222|foot|footer|domain/i.test(body));

    // Garantizar al menos los roles esenciales si es plantilla personalizada
    if (!detected.length) {
      return ALL_TEXT_SLOT_DEFS.slice(0, 8);
    }

    if (SLOT_CACHE.size > 200) SLOT_CACHE.clear();
    SLOT_CACHE.set(cacheKey, detected);
    return detected;
  } catch {
    return ALL_TEXT_SLOT_DEFS;
  }
}

module.exports = {
  ALL_TEXT_SLOT_DEFS,
  TEXT_SLOT_MAP,
  inspectTemplateTextSlots
};
