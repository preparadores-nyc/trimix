'use strict';

/**
 * Parser inteligente de PDFs de catálogo / base de conocimiento por página:
 * 1) Extrae texto + coordenadas espaciales (x, y) con `pdfjs-dist` moderno (compatible con
 *    PDFs incrementales, tablas multicolumna y celdas multilínea; nunca falla con "bad XRef entry").
 * 2) Envía el PDF real + texto tabular reconstruido a nuestra IA (`analyzePdfCatalogWithAI`:
 *    Google Gemini nativo multimodal sobre PDF -> respaldo OpenAI gpt-4o-mini).
 * 3) Si no hay clave IA o falla la red, aplica un motor determinista con reconstrucción espacial
 *    de tablas (Producto | Qué ofrece | Valor), manejo de categorías numeradas y fusión automática
 *    de sub-tablas de tarifas por cantidad.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { analyzePdfCatalogWithAI } = require('./aiBusinessAnalyzer');

const NOISE_PDF_LINE_RE = /^(?:p[aá]gina\s+\d+|page\s+\d+|\d+\s*\/\s*\d+|indice|índice|tabla\s+de\s+contenidos|cat[aá]logo\s+(?:de\s+productos|de\s+servicios|oficial|general)\b.*|lista\s+de\s+precios\b.*|portafolio\s+de\s+servicios\b.*|cont[aá]ctanos|contacto|informaci[oó]n\s+general|sobre\s+nosotros|qui[eé]nes\s+somos|gracias\s+por|derechos\s+reservados|copyright|nota:.*)$/i;
const TABLE_HEADER_COL0_RE = /^(?:producto|servicio|productos|servicios|plan|planes|paquete|item|ítem|nombre|tratamiento|documento)$/i;
const SECTION_HEADING_RE = /^(?:\d{1,2}\s*[.)]\s+)(?:certificados|informes|servicios|edici[oó]n|aplicaciones|productos|categor[ií]a|secci[oó]n|documentos|tr[aá]mites|paquetes|planes|soluciones|herramientas|otros)\b/i;

function slugify(text, fallbackIdx = 1) {
  return String(text || `pdf-prod-${fallbackIdx}`)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || `pdf-prod-${fallbackIdx}`;
}

function truncateClean(txt, maxLen = 260) {
  const s = String(txt || '').replace(/\s+/g, ' ').trim();
  if (!s || s.length <= maxLen) return s;
  // Conservar únicamente oraciones completas (jamás cortar a mitad de frase)
  const sentences = s.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [s];
  let acc = '';
  for (const rawSent of sentences) {
    const sent = rawSent.trim();
    if (!sent) continue;
    const cand = acc ? `${acc} ${sent}` : sent;
    if (cand.length <= maxLen) {
      acc = cand;
    } else if (!acc) {
      acc = sent;
      break;
    } else {
      break;
    }
  }
  return acc.trim();
}

function extractFirstPrice(text) {
  const m = String(text || '').match(/(?:\$\s?\d{1,3}(?:[.,]\d{3})+(?:\s*(?:CLP|USD|MXN))?|(?:USD|CLP|UF)\s?\d+(?:[.,]\d+)?|\d{1,2}%\s*(?:dcto|descuento|off)|2x1|(?:vista\s+previa|env[ií]o|prueba|evaluaci[oó]n)\s+gratis)/i);
  return m ? m[0].replace(/\s+/g, ' ').trim() : '';
}

function cleanPdfTitle(raw) {
  return String(raw || '')
    .replace(/^[\d]{1,2}\s*[.)\-–—:]\s*/, '')
    .replace(/^[•·▪▸►➤✓✔✅⭐★🚀🔥💎📦✨\-\s]+/u, '')
    .replace(/^(?:producto|servicio|plan|paquete|opci[oó]n)\s*\d*\s*[:\-–—]\s*/i, '')
    .replace(/\s*[.\-–—·]{2,}\s*\$.*$/, '')
    .replace(/\s*\(\s*\$\s?\d[\d.,]*.*?\)\s*$/, '')
    .replace(/\s*[:\-–—]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidPdfProductName(name) {
  const s = cleanPdfTitle(name);
  if (s.length < 3 || s.length > 76) return false;
  if (NOISE_PDF_LINE_RE.test(s)) return false;
  if (TABLE_HEADER_COL0_RE.test(s)) return false;
  if (/^(?:https?:\/\/|www\.|mailto:|@|\+?\d[\d\s\-()]{6,}$)/i.test(s)) return false;
  if (/^(?:incluye|beneficios|c[oó]mo\s+solicitar|requisitos|horario|ubicaci[oó]n|tel[eé]fono|whatsapp|correo|email|web|sitio\s+web|precio|valor|nota|importante|condiciones|garant[ií]a|tarifas\s+de\b)\b/i.test(s)) return false;
  if (/^\d+[.,]?\d*%?$/.test(s)) return false;
  return true;
}

/**
 * Extrae páginas con texto + elementos espaciales (x, y) usando `pdfjs-dist` moderno.
 * Si `pdfjs-dist` no estuviera disponible, hace fallback a `pdf-parse`.
 */
async function extractPdfPagesWithSpatialLayout(buffer) {
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0
    });
    const doc = await loadingTask.promise;
    const pages = [];

    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const items = [];
      for (const it of tc.items || []) {
        const str = String(it?.str || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
        if (!str) continue;
        const x = Number(it.transform?.[4] || 0);
        const y = Number(it.transform?.[5] || 0);
        const h = Math.abs(Number(it.height || it.transform?.[3] || 10));
        // Ignorar pie de página repetitivo muy abajo (y < 36) si dice "Página X" o encabezado de catálogo
        if (y < 36 && (/^p[aá]gina\s+\d+$/i.test(str) || /cat[aá]logo/i.test(str))) continue;
        items.push({ x, y, h, str });
      }

      // Agrupar items en líneas visuales por coordenada Y (tolerancia ±3.5pt), ordenados de arriba hacia abajo
      items.sort((a, b) => (Math.abs(b.y - a.y) > 3.5 ? b.y - a.y : a.x - b.x));
      const rows = [];
      for (const it of items) {
        const last = rows[rows.length - 1];
        if (last && Math.abs(last.y - it.y) <= 3.5) {
          last.items.push(it);
        } else {
          rows.push({ y: it.y, items: [it] });
        }
      }
      for (const r of rows) {
        r.items.sort((a, b) => a.x - b.x);
      }

      pages.push({
        pageNum,
        width: viewport.width,
        height: viewport.height,
        rows
      });
    }

    await doc.destroy().catch(() => {});
    return { numPages: doc.numPages, pages, extractor: 'pdfjs_dist' };
  } catch (pdfjsErr) {
    // Fallback de emergencia con pdf-parse clásico
    try {
      const pdfParse = require('pdf-parse/lib/pdf-parse');
      const isolated = Buffer.from(Uint8Array.from(buffer).buffer);
      const parsed = await pdfParse(isolated);
      const rawLines = String(parsed?.text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      return {
        numPages: Number(parsed?.numpages || 1),
        pages: [{
          pageNum: 1,
          width: 595,
          height: 842,
          rows: rawLines.map((str, i) => ({ y: 800 - i * 14, items: [{ x: 50, y: 800 - i * 14, h: 10, str }] }))
        }],
        extractor: 'pdf_parse_fallback'
      };
    } catch {
      throw pdfjsErr;
    }
  }
}

/**
 * Reconstruye texto limpio y extrae tablas espaciales (Producto | Descripción | Valor)
 * desde las coordenadas exactas de `pdfjs-dist`.
 */
function parseSpatialTablesAndBuildText(pages = [], fileName = 'catalogo.pdf', docId = '') {
  const formattedLines = [];
  const tableProducts = [];
  const subTierTables = [];
  let currentCategory = '';
  let currentSubTableTitle = '';

  for (const page of pages) {
    let colBounds = null; // { col1X, col2X, col3X } cuando estamos dentro de una tabla
    let activeRow = null;
    let isTierSubTable = false;

    const flushTableRow = () => {
      if (!activeRow) return;
      const col0 = activeRow.c0.join(' ').replace(/\s+/g, ' ').trim();
      const col1 = activeRow.c1.join(' ').replace(/\s+/g, ' ').trim();
      const col2 = activeRow.c2.join(' ').replace(/\s+/g, ' ').trim();
      activeRow = null;
      if (!col0 || TABLE_HEADER_COL0_RE.test(col0)) return;
      if (/^nota:/i.test(col0)) return;

      if (isTierSubTable) {
        subTierTables.push({
          tableTitle: currentSubTableTitle,
          tierName: col0,
          tierDesc: col1,
          tierPrice: col2
        });
        formattedLines.push(`  - ${col0} | ${col1} | ${col2}`);
        return;
      }

      if (!isValidPdfProductName(col0)) return;
      const cleanName = col0.replace(/\s+/g, ' ').trim();
      const cleanDesc = col1.replace(/\s+/g, ' ').trim();
      const cleanPrice = col2.replace(/\s+/g, ' ').trim();
      const priceNormalized = /^(?:precio\s+no\s+publicado|sin\s+precio|n\/a)$/i.test(cleanPrice) ? '' : cleanPrice;

      // Separar descripción y pasos de solicitud si la columna menciona cómo se solicita
      const howSteps = [];
      if (/formulario|ingreso|selecci[oó]n|carga\s+de|solicitud|whatsapp/i.test(cleanDesc)) {
        howSteps.push(truncateClean(cleanDesc, 260));
      }

      const features = [];
      if (cleanDesc) {
        const parts = cleanDesc.split(/[.;]\s+/).map((x) => x.trim()).filter((x) => x.length >= 10);
        for (const pt of parts.slice(0, 3)) features.push(truncateClean(pt, 240));
      }
      if (priceNormalized && !/seg[uú]n\s+cantidad/i.test(priceNormalized)) {
        features.push(`Valor: ${priceNormalized}`);
      }

      tableProducts.push({
        id: `pdf-${slugify(cleanName, tableProducts.length + 1)}`,
        name: cleanName,
        category: currentCategory || '',
        summary: truncateClean(cleanDesc || `${cleanName}${priceNormalized ? ` (${priceNormalized})` : ''}`, 280),
        description: truncateClean(cleanDesc || `${cleanName} incluido en ${fileName}.`, 380),
        price: priceNormalized,
        features: [...new Set(features)].slice(0, 4),
        howToOrder: howSteps.slice(0, 3),
        benefits: [],
        ctaUrl: '',
        source: 'pdf_catalog',
        sourceDocId: docId || '',
        sourceFile: fileName
      });
      formattedLines.push(`${cleanName} | ${cleanDesc} | ${cleanPrice}`);
    };

    let prevY = null;

    for (const row of page.rows || []) {
      const joined = row.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
      if (!joined) continue;

      // Detectar nota al pie -> cerrar tabla activa
      if (/^nota:/i.test(joined)) {
        flushTableRow();
        colBounds = null;
        isTierSubTable = false;
        formattedLines.push(joined);
        prevY = row.y;
        continue;
      }

      // Detectar encabezado de categoría numerada ("1. Certificados y documentación personal") o sub-tabla ("Tarifas de ...")
      if (/^\d{1,2}\.\s+\S+/.test(joined) && row.items.length <= 2) {
        flushTableRow();
        colBounds = null;
        isTierSubTable = false;
        currentCategory = joined.replace(/^\d{1,2}\.\s+/, '').trim();
        currentSubTableTitle = '';
        formattedLines.push(`\n## ${joined}`);
        prevY = row.y;
        continue;
      }
      if (/^tarifas\s+de\b|^valores\s+de\b|^precios\s+de\b/i.test(joined) && row.items.length <= 2) {
        flushTableRow();
        colBounds = null;
        isTierSubTable = true;
        currentSubTableTitle = joined;
        formattedLines.push(`\n### ${joined}`);
        prevY = row.y;
        continue;
      }

      // Detectar fila de cabecera de tabla: Producto/Servicio | Descripción/Qué ofrece | Valor/Precio
      if (row.items.length >= 2) {
        const firstText = row.items[0].str.trim();
        const restText = row.items.slice(1).map((x) => x.str).join(' ');
        if (TABLE_HEADER_COL0_RE.test(firstText) && /ofrece|solicita|descrip|detalle|valor|precio|tarifa/i.test(restText)) {
          flushTableRow();
          const c0x = row.items[0].x;
          const c1x = row.items[1].x;
          const c2x = row.items.length >= 3 ? row.items[row.items.length - 1].x : (page.width * 0.75);
          colBounds = { c0x, c1x, c2x };
          formattedLines.push(`[TABLA] ${row.items.map((x) => x.str).join(' | ')}`);
          prevY = row.y;
          continue;
        }
      }

      // Si estamos dentro de una tabla detectada por coordenadas, asignar cada item a su columna
      if (colBounds) {
        const c0Parts = [];
        const c1Parts = [];
        const c2Parts = [];
        const split01 = colBounds.c1x - 14;
        const split12 = colBounds.c2x - 18;

        for (const it of row.items) {
          if (it.x < split01) c0Parts.push(it.str);
          else if (it.x < split12) c1Parts.push(it.str);
          else c2Parts.push(it.str);
        }

        const hasCol0 = c0Parts.length > 0;
        const hasCol1 = c1Parts.length > 0;
        const hasCol2 = c2Parts.length > 0;
        const yGap = prevY !== null ? (prevY - row.y) : 99;

        // Dentro de una tabla PDF, las líneas envueltas dentro de la MISMA fila tienen un interlineado
        // estrecho (<= 13.5pt), mientras que el salto entre filas distintas incluye padding/borde (>= 17pt).
        const isContinuationOfSameCell = Boolean(
          activeRow &&
          yGap <= 13.5 &&
          (
            !hasCol0 ||
            yGap <= 12.5
          )
        );

        if (isContinuationOfSameCell) {
          if (hasCol0) activeRow.c0.push(c0Parts.join(' '));
          if (hasCol1) activeRow.c1.push(c1Parts.join(' '));
          if (hasCol2) activeRow.c2.push(c2Parts.join(' '));
        } else {
          flushTableRow();
          activeRow = {
            c0: c0Parts.length ? [c0Parts.join(' ')] : [],
            c1: c1Parts.length ? [c1Parts.join(' ')] : [],
            c2: c2Parts.length ? [c2Parts.join(' ')] : []
          };
        }

        prevY = row.y;
        continue;
      }

      formattedLines.push(joined);
      prevY = row.y;
    }

    flushTableRow();
  }

  // Fusionar sub-tablas de tarifas por cantidad (ej: "Tarifas de Boletas de Honorarios Electrónicas") en su producto padre
  if (subTierTables.length && tableProducts.length) {
    const groups = new Map();
    for (const row of subTierTables) {
      const k = row.tableTitle || 'tarifas';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(row);
    }
    for (const [title, tiers] of groups.entries()) {
      const targetSubject = title.replace(/^(?:tarifas|valores|precios)\s+de\s+/i, '').trim().toLowerCase();
      const parent = tableProducts.find((p) =>
        p.name.toLowerCase().includes(targetSubject) || targetSubject.includes(p.name.toLowerCase())
      );
      if (parent) {
        const tierSummary = tiers.map((t) => `${t.tierName}: ${t.tierPrice}`).join(' · ');
        const firstPrice = tiers.map((t) => extractFirstPrice(t.tierPrice)).find(Boolean) || '';
        const lastPrice = [...tiers].reverse().map((t) => extractFirstPrice(t.tierPrice)).find(Boolean) || '';
        if (!parent.price || /seg[uú]n\s+cantidad/i.test(parent.price)) {
          parent.price = firstPrice && lastPrice && firstPrice !== lastPrice
            ? `Desde ${firstPrice} hasta ${lastPrice}`
            : (firstPrice || parent.price);
        }
        parent.features = [
          ...parent.features.filter((f) => !/^Valor:/i.test(f)),
          `Tarifas: ${tierSummary}`
        ].slice(0, 4);
        parent.description = truncateClean(`${parent.description} Tarifas: ${tierSummary}.`, 300);
      }
    }
  }

  return {
    formattedText: formattedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
    tableProducts
  };
}

/**
 * Extrae información comercial estructurada y lista de productos/servicios desde texto plano de PDF
 * (fallback para PDFs no tabulares tipo listas numeradas, viñetas o folletos).
 */
function parseCatalogTextIntoStructuredData(rawText, fileName = 'catalogo.pdf', docId = '', preExtractedTableProducts = []) {
  const normalized = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const lines = normalized
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const urlMatch = normalized.match(/(?:https?:\/\/[^\s"'<>()]+|www\.[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s"'<>()]*)?)/i);
  const detectedWebsite = urlMatch ? urlMatch[0].replace(/[.,;:!?)]+$/, '') : '';
  const phoneMatch = normalized.match(/(?:\+?56\s?9\s?\d{4}\s?\d{4}|\+?\d{1,3}[\s-]?\d{3,4}[\s-]?\d{4})/);
  const detectedWhatsapp = phoneMatch ? phoneMatch[0].trim() : '';
  const emailMatch = normalized.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/);
  const detectedEmail = emailMatch ? emailMatch[0].trim() : '';

  const priceMatches = normalized.match(/(?:\$\s?\d{1,3}(?:[.,]\d{3})+(?:\s*CLP)?|\d{1,2}%\s*(?:dcto|descuento|off)|2x1|(?:vista\s+previa|env[ií]o|prueba)\s+gratis)/gi) || [];
  const offers = [...new Set(priceMatches.map((x) => x.replace(/\s+/g, ' ').trim()))].slice(0, 10);

  // Si ya tenemos productos limpios extraídos de tablas espaciales, usarlos directamente sin contaminar con encabezados
  if (Array.isArray(preExtractedTableProducts) && preExtractedTableProducts.length >= 2) {
    const cleanTableProds = preExtractedTableProducts.slice(0, 40).map((p) => ({
      ...p,
      ctaUrl: p.ctaUrl || detectedWebsite
    }));
    const catNames = [...new Set(cleanTableProds.map((p) => p.category).filter(Boolean))];
    const businessSummary = catNames.length
      ? truncateClean(`Catálogo oficial (${fileName}) con ${cleanTableProds.length} servicios en: ${catNames.join(', ')}.`, 360)
      : truncateClean(`Catálogo oficial (${fileName}) con ${cleanTableProds.length} productos y servicios disponibles.`, 360);

    return {
      textLength: normalized.length,
      rawTextExcerpt: normalized.slice(0, 16000),
      businessSummary,
      detectedWebsite,
      detectedWhatsapp,
      detectedEmail,
      offers,
      products: cleanTableProds
    };
  }

  const introCandidates = lines.filter((l) => l.length >= 35 && l.length <= 260 && !NOISE_PDF_LINE_RE.test(l) && !/^\d+\s*[.)]/.test(l) && !/^\[TABLA\]|^##/.test(l));
  const businessSummary = truncateClean(introCandidates.slice(0, 3).join(' '), 420);

  const products = [];
  const pushProduct = (rawName, { description = '', price = '', features = [], howToOrder = [], benefits = [] } = {}) => {
    const name = cleanPdfTitle(rawName);
    if (!isValidPdfProductName(name)) return;
    if (SECTION_HEADING_RE.test(String(rawName || '').trim())) return;
    const key = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const existing = products.find((p) => p._key === key);
    if (existing) {
      if (description && description.length > existing.description.length) {
        existing.description = truncateClean(description, 280);
        existing.summary = truncateClean(description, 155);
      }
      if (!existing.price && price) existing.price = price;
      if (features.length) existing.features = [...new Set([...existing.features, ...features])].slice(0, 4);
      if (howToOrder.length) existing.howToOrder = [...new Set([...existing.howToOrder, ...howToOrder])].slice(0, 3);
      if (benefits.length) existing.benefits = [...new Set([...existing.benefits, ...benefits])].slice(0, 3);
      return;
    }
    products.push({
      _key: key,
      id: `pdf-${slugify(name, products.length + 1)}`,
      name,
      summary: truncateClean(description || `${name} — incluido en catálogo oficial (${fileName}).`, 155),
      description: truncateClean(description || `${name} detallado en el catálogo oficial de la empresa.`, 280),
      price: price || '',
      features: features.filter(Boolean).slice(0, 4),
      howToOrder: howToOrder.filter(Boolean).slice(0, 3),
      benefits: benefits.filter(Boolean).slice(0, 3),
      ctaUrl: detectedWebsite,
      source: 'pdf_catalog',
      sourceDocId: docId || '',
      sourceFile: fileName
    });
  };

  let current = null;
  const flushCurrent = () => {
    if (!current) return;
    pushProduct(current.name, {
      description: current.descLines.join(' '),
      price: current.price,
      features: current.features,
      howToOrder: current.howToOrder,
      benefits: current.benefits
    });
    current = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nextLine = lines[i + 1] || '';

    // Saltar encabezados de sección numerados
    if (SECTION_HEADING_RE.test(line)) {
      flushCurrent();
      continue;
    }

    // Patrón A: Línea con precio tabular tipo "Corte Premium ........ $15.000 CLP" o "Carpeta Tributaria - $90.000"
    const inlinePriceRow = line.match(/^([^$]{4,68}?)(?:\s*[.\-–—:|]{2,}\s*|\s+-\s+|\s+:\s+)(\$\s?\d{1,3}(?:[.,]\d{3})+(?:\s*(?:CLP|USD))?.*)$/i);
    if (inlinePriceRow && isValidPdfProductName(inlinePriceRow[1])) {
      flushCurrent();
      const extraDesc = (!extractFirstPrice(nextLine) && nextLine.length >= 20 && nextLine.length <= 220 && !/^\d+\s*[.)]/.test(nextLine))
        ? nextLine
        : '';
      current = {
        name: inlinePriceRow[1],
        price: extractFirstPrice(inlinePriceRow[2]),
        descLines: extraDesc ? [extraDesc] : [],
        features: [],
        howToOrder: [],
        benefits: []
      };
      if (extraDesc) i += 1;
      continue;
    }

    // Patrón B: Ítem numerado o etiquetado explícitamente ("1. Nombre", "Servicio: Nombre")
    const numberedMatch = line.match(/^(?:(?:\d{1,2}\s*[.)\-–—])|(?:producto|servicio|plan|paquete)\s*\d*\s*[:\-–—])\s*(.+)$/i);
    if (numberedMatch) {
      const rest = numberedMatch[1].trim();
      const splitColon = rest.match(/^([^:–—]{4,64})[:–—]\s*(.{12,})$/);
      const candName = splitColon ? splitColon[1].trim() : rest;
      if (isValidPdfProductName(candName)) {
        flushCurrent();
        current = {
          name: candName,
          price: extractFirstPrice(line),
          descLines: splitColon ? [splitColon[2].trim()] : [],
          features: [],
          howToOrder: [],
          benefits: []
        };
        continue;
      }
    }

    // Patrón C: Viñeta con nombre + descripción
    const bulletColon = line.match(/^[•·▪▸►➤✓✔✅\-*]\s*([^:–—]{4,58})[:–—]\s*(.{12,})$/);
    if (bulletColon && isValidPdfProductName(bulletColon[1])) {
      if (current && /^(?:incluye|entrega|tiempo|formato|duraci[oó]n|garant[ií]a|beneficio|paso|precio|valor|modalidad|requisito)/i.test(bulletColon[1].trim())) {
        const cleanVal = `${bulletColon[1].trim()}: ${bulletColon[2].trim()}`;
        if (/^paso|c[oó]mo\s+solicitar/i.test(bulletColon[1].trim())) current.howToOrder.push(bulletColon[2].trim());
        else if (/^beneficio|ventaja/i.test(bulletColon[1].trim())) current.benefits.push(bulletColon[2].trim());
        else current.features.push(truncateClean(cleanVal, 100));
        if (!current.price) current.price = extractFirstPrice(line);
        continue;
      }
      flushCurrent();
      current = {
        name: bulletColon[1].trim(),
        price: extractFirstPrice(line),
        descLines: [bulletColon[2].trim()],
        features: [],
        howToOrder: [],
        benefits: []
      };
      continue;
    }

    // Patrón D: Encabezado corto seguido por descripción o precio
    const looksLikeHeading =
      line.length >= 4 &&
      line.length <= 56 &&
      !/[.!?]$/.test(line) &&
      (line === line.toUpperCase() || (nextLine && (extractFirstPrice(nextLine) || /^[•·\-✓]/.test(nextLine) || nextLine.length >= 42))) &&
      isValidPdfProductName(line) &&
      line.split(/\s+/).length <= 7;

    if (looksLikeHeading && (!current || current.descLines.length > 0 || current.features.length > 0 || current.price)) {
      flushCurrent();
      current = {
        name: line,
        price: extractFirstPrice(line),
        descLines: [],
        features: [],
        howToOrder: [],
        benefits: []
      };
      continue;
    }

    if (current) {
      const pHere = extractFirstPrice(line);
      if (pHere && !current.price) current.price = pHere;
      if (/^[•·▪▸►➤✓✔✅\-*]\s+/.test(line)) {
        const cleanB = line.replace(/^[•·▪▸►➤✓✔✅\-*\s]+/u, '').trim();
        if (cleanB.length >= 8) current.features.push(truncateClean(cleanB, 100));
      } else if (/^(?:c[oó]mo\s+solicitar|paso\s*\d)/i.test(line)) {
        current.howToOrder.push(truncateClean(line.replace(/^(?:c[oó]mo\s+solicitar[:\s]*)/i, ''), 100));
      } else if (/^(?:beneficios?|ventajas?)[:\s]/i.test(line)) {
        current.benefits.push(truncateClean(line.replace(/^(?:beneficios?|ventajas?)[:\s]*/i, ''), 100));
      } else if (line.length >= 16 && current.descLines.length < 3) {
        current.descLines.push(line);
      }
    }
  }
  flushCurrent();

  const cleanProducts = products.slice(0, 60).map(({ _key, ...rest }) => rest);

  // Extraer temas/categorías y preguntas frecuentes (FAQ) reales del PDF para enriquecer flyers y agenda diaria
  const themeSet = new Set();
  for (const p of cleanProducts) {
    if (p.category && p.category.length >= 3) themeSet.add(p.category.trim());
  }
  const headingMatches = normalized.match(/^#{2,3}\s+(.+)$/gm) || [];
  for (const hm of headingMatches) {
    const t = hm.replace(/^#{2,3}\s+/, '').replace(/^\d{1,2}\.\s+/, '').trim();
    if (t.length >= 3 && t.length <= 64 && !/^tarifas\s+de\b/i.test(t)) themeSet.add(t);
  }
  const faqs = [];
  const rawLinesFaq = normalized.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < rawLinesFaq.length && faqs.length < 8; i++) {
    const ln = rawLinesFaq[i];
    if (/^[¿?].+\?$/.test(ln) && ln.length >= 10 && ln.length <= 130) {
      const next = rawLinesFaq[i + 1] || '';
      if (next.length >= 12 && !/^[¿?]/.test(next)) {
        faqs.push({ q: truncateClean(ln, 120), a: truncateClean(next, 220) });
      }
    }
  }

  return {
    textLength: normalized.length,
    rawTextExcerpt: normalized.slice(0, 36000),
    businessSummary,
    detectedWebsite,
    detectedWhatsapp,
    detectedEmail,
    offers,
    themes: [...themeSet].slice(0, 12),
    faqs,
    products: cleanProducts
  };
}

/**
 * Parsea y analiza un PDF con IA (Gemini multimodal sobre PDF -> respaldo OpenAI -> parser espacial de tablas).
 */
async function parseBusinessPdfBuffer(buffer, originalName = 'catalogo.pdf', {
  docId = '',
  brandName = '',
  brandWebsite = '',
  useAi = true,
  fetchImpl = fetch
} = {}) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error('Archivo PDF vacío o inválido.');
  }

  const finalDocId = docId || `pdf_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const safeFileName = path.basename(String(originalName || 'catalogo.pdf'));

  // 1) Extracción espacial de páginas y tablas con pdfjs-dist moderno
  let extracted = { numPages: 1, pages: [], extractor: 'none' };
  let formattedText = '';
  let tableProducts = [];
  try {
    extracted = await extractPdfPagesWithSpatialLayout(buffer);
    const spatial = parseSpatialTablesAndBuildText(extracted.pages, safeFileName, finalDocId);
    formattedText = spatial.formattedText;
    tableProducts = spatial.tableProducts;
  } catch (err) {
    // Si incluso pdfjs-dist falla (ej. PDF puramente escaneado) aún podemos intentar Gemini multimodal
    if (!useAi) throw err;
  }

  // 2) Análisis con IA (Gemini multimodal directo sobre PDF + texto tabular, o OpenAI fallback)
  let aiResult = null;
  if (useAi) {
    aiResult = await analyzePdfCatalogWithAI({
      pdfBuffer: buffer,
      extractedText: formattedText,
      fileName: safeFileName,
      docId: finalDocId,
      brandName,
      brandWebsite,
      fetchImpl
    }).catch(() => null);
  }

  // 3) Resultado heurístico / tabla espacial (sirve como fallback o complemento)
  const heuristic = formattedText.length >= 15
    ? parseCatalogTextIntoStructuredData(formattedText, safeFileName, finalDocId, tableProducts)
    : {
        textLength: 0,
        rawTextExcerpt: '',
        businessSummary: '',
        detectedWebsite: '',
        detectedWhatsapp: '',
        detectedEmail: '',
        offers: [],
        products: []
      };

  if (!aiResult && heuristic.textLength < 15) {
    throw new Error('No se pudo extraer texto legible del PDF (verifica que el archivo no esté dañado o vacío).');
  }

  // Fusionar IA + tablas espaciales para no perder ningún producto/precio en PDFs extensos
  const normProdKey = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  let finalProducts = [];
  if (aiResult?.products?.length) {
    const seen = new Set();
    for (const p of aiResult.products) {
      const k = normProdKey(p.name);
      if (k && !seen.has(k)) {
        seen.add(k);
        finalProducts.push(p);
      }
    }
    for (const hp of heuristic.products || []) {
      const k = normProdKey(hp.name);
      if (k && !seen.has(k) && finalProducts.length < 60) {
        seen.add(k);
        finalProducts.push(hp);
      }
    }
  } else {
    finalProducts = heuristic.products;
  }

  const analysisEngine = aiResult
    ? aiResult.analysisEngine
    : (tableProducts.length >= 2 ? 'spatial_table_parser' : 'text_parser');

  const mergedThemes = [...new Set([
    ...finalProducts.map((p) => String(p.category || '').trim()).filter(Boolean),
    ...(heuristic.themes || [])
  ])].slice(0, 14);

  return {
    id: finalDocId,
    fileName: safeFileName,
    numPages: Number(extracted.numPages || 1),
    uploadedAt: new Date().toISOString(),
    analysisEngine,
    aiModel: aiResult?.aiModel || '',
    businessName: aiResult?.businessName || '',
    businessSummary: aiResult?.businessSummary || heuristic.businessSummary,
    tone: aiResult?.tone || '',
    uniqueValueProps: aiResult?.uniqueValueProps || [],
    detectedWebsite: aiResult?.detectedWebsite || heuristic.detectedWebsite,
    detectedWhatsapp: aiResult?.detectedWhatsapp || heuristic.detectedWhatsapp,
    detectedEmail: aiResult?.detectedEmail || heuristic.detectedEmail,
    offers: aiResult?.offers?.length ? aiResult.offers : heuristic.offers,
    themes: mergedThemes,
    faqs: heuristic.faqs || [],
    textLength: Math.max(heuristic.textLength, formattedText.length),
    rawTextExcerpt: heuristic.rawTextExcerpt || formattedText.slice(0, 36000),
    products: finalProducts
  };
}

async function parseBusinessPdfFile(filePath, originalName = '', opts = {}) {
  if (!fs.existsSync(filePath)) throw new Error('Archivo PDF no encontrado.');
  const buf = fs.readFileSync(filePath);
  const res = await parseBusinessPdfBuffer(buf, originalName || path.basename(filePath), opts);
  return {
    ...res,
    storedFileName: path.basename(filePath),
    storedPath: filePath
  };
}

/**
 * Re-analiza un documento PDF ya guardado (desde disco si existe el archivo, o desde su texto guardado).
 */
async function reanalyzeSavedPdfDoc(docRecord, pdfDiskPath = '', { brandName = '', brandWebsite = '', useAi = true, fetchImpl = fetch } = {}) {
  if (!docRecord) throw new Error('Documento PDF no encontrado.');
  if (pdfDiskPath && fs.existsSync(pdfDiskPath)) {
    const res = await parseBusinessPdfFile(pdfDiskPath, docRecord.fileName, {
      docId: docRecord.id,
      brandName,
      brandWebsite,
      useAi,
      fetchImpl
    });
    return {
      ...res,
      uploadedAt: docRecord.uploadedAt || res.uploadedAt
    };
  }
  const text = String(docRecord.rawTextExcerpt || docRecord.businessSummary || '').trim();
  if (text.length < 15) {
    throw new Error('El archivo PDF original no está disponible en disco; vuelve a subir el PDF para re-analizarlo.');
  }
  let aiResult = null;
  if (useAi) {
    aiResult = await analyzePdfCatalogWithAI({
      pdfBuffer: null,
      extractedText: text,
      fileName: docRecord.fileName || 'catalogo.pdf',
      docId: docRecord.id,
      brandName,
      brandWebsite,
      fetchImpl
    }).catch(() => null);
  }
  const heuristic = parseCatalogTextIntoStructuredData(text, docRecord.fileName, docRecord.id);
  return {
    ...docRecord,
    analysisEngine: aiResult ? aiResult.analysisEngine : 'text_parser',
    aiModel: aiResult?.aiModel || '',
    businessName: aiResult?.businessName || docRecord.businessName || '',
    businessSummary: aiResult?.businessSummary || heuristic.businessSummary || docRecord.businessSummary || '',
    tone: aiResult?.tone || docRecord.tone || '',
    uniqueValueProps: aiResult?.uniqueValueProps || docRecord.uniqueValueProps || [],
    detectedWebsite: aiResult?.detectedWebsite || heuristic.detectedWebsite || docRecord.detectedWebsite || '',
    detectedWhatsapp: aiResult?.detectedWhatsapp || heuristic.detectedWhatsapp || docRecord.detectedWhatsapp || '',
    offers: aiResult?.offers?.length ? aiResult.offers : (heuristic.offers || docRecord.offers || []),
    products: aiResult?.products?.length ? aiResult.products : heuristic.products
  };
}

module.exports = {
  parseBusinessPdfBuffer,
  parseBusinessPdfFile,
  reanalyzeSavedPdfDoc,
  extractPdfPagesWithSpatialLayout,
  parseSpatialTablesAndBuildText,
  parseCatalogTextIntoStructuredData
};
