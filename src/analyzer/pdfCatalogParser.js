'use strict';

/**
 * Parser de documentos PDF de catálogo / descripción de negocio por página:
 * - Lee PDFs subidos por el cliente (catálogo de productos, lista de precios,
 *   presentación comercial, descripción del negocio) con pdf-parse.
 * - Extrae texto completo limpio, resumen del negocio, precios/ofertas,
 *   contacto (web/WhatsApp), y productos/servicios estructurados para
 *   alimentar con máxima precisión los flyers, historias, reels y captions.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const pdfParse = require('pdf-parse/lib/pdf-parse');

const NOISE_PDF_LINE_RE = /^(?:p[aá]gina\s+\d+|page\s+\d+|\d+\s*\/\s*\d+|indice|índice|tabla\s+de\s+contenidos|cat[aá]logo\s+(?:de\s+productos|de\s+servicios|oficial|general)\b.*|lista\s+de\s+precios\b.*|portafolio\s+de\s+servicios\b.*|cont[aá]ctanos|contacto|informaci[oó]n\s+general|sobre\s+nosotros|qui[eé]nes\s+somos|gracias\s+por|derechos\s+reservados|copyright)$/i;

function slugify(text, fallbackIdx = 1) {
  return String(text || `pdf-prod-${fallbackIdx}`)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 38) || `pdf-prod-${fallbackIdx}`;
}

function truncateClean(txt, maxLen = 160) {
  const s = String(txt || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const sp = cut.lastIndexOf(' ');
  return (sp > 20 ? cut.slice(0, sp) : cut).trim();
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
  if (s.length < 3 || s.length > 72) return false;
  if (NOISE_PDF_LINE_RE.test(s)) return false;
  if (/^(?:https?:\/\/|www\.|mailto:|@|\+?\d[\d\s\-()]{6,}$)/i.test(s)) return false;
  if (/^(?:incluye|beneficios|c[oó]mo\s+solicitar|requisitos|horario|ubicaci[oó]n|tel[eé]fono|whatsapp|correo|email|web|sitio\s+web|precio|valor|nota|importante|condiciones|garant[ií]a)\b/i.test(s)) return false;
  if (/^\d+[.,]?\d*%?$/.test(s)) return false;
  return true;
}

/**
 * Extrae información comercial estructurada y lista de productos/servicios desde texto plano de PDF.
 */
function parseCatalogTextIntoStructuredData(rawText, fileName = 'catalogo.pdf', docId = '') {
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

  // Detectar contacto, web, ofertas y diferenciales del negocio
  const urlMatch = normalized.match(/(?:https?:\/\/[^\s"'<>()]+|www\.[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s"'<>()]*)?)/i);
  const detectedWebsite = urlMatch ? urlMatch[0].replace(/[.,;:!?)]+$/, '') : '';
  const phoneMatch = normalized.match(/(?:\+?56\s?9\s?\d{4}\s?\d{4}|\+?\d{1,3}[\s-]?\d{3,4}[\s-]?\d{4})/);
  const detectedWhatsapp = phoneMatch ? phoneMatch[0].trim() : '';
  const emailMatch = normalized.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/);
  const detectedEmail = emailMatch ? emailMatch[0].trim() : '';

  const priceMatches = normalized.match(/(?:\$\s?\d{1,3}(?:[.,]\d{3})+(?:\s*CLP)?|\d{1,2}%\s*(?:dcto|descuento|off)|2x1|(?:vista\s+previa|env[ií]o|prueba)\s+gratis)/gi) || [];
  const offers = [...new Set(priceMatches.map((x) => x.replace(/\s+/g, ' ').trim()))].slice(0, 8);

  // Resumen ejecutivo del negocio (primeros párrafos descriptivos que no sean ruido)
  const introCandidates = lines.filter((l) => l.length >= 35 && l.length <= 260 && !NOISE_PDF_LINE_RE.test(l) && !/^\d+\s*[.)]/.test(l));
  const businessSummary = truncateClean(introCandidates.slice(0, 3).join(' '), 420);

  // Extraer productos/servicios por patrones comunes en catálogos PDF
  const products = [];
  const seen = new Set();

  const pushProduct = (rawName, { description = '', price = '', features = [], howToOrder = [], benefits = [] } = {}) => {
    const name = cleanPdfTitle(rawName);
    if (!isValidPdfProductName(name)) return;
    const key = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const existing = products.find((p) => p._key === key);
    if (existing) {
      if (description && description.length > existing.description.length) {
        existing.description = truncateClean(description, 260);
        existing.summary = truncateClean(description, 150);
      }
      if (!existing.price && price) existing.price = price;
      if (features.length) existing.features = [...new Set([...existing.features, ...features])].slice(0, 4);
      if (howToOrder.length) existing.howToOrder = [...new Set([...existing.howToOrder, ...howToOrder])].slice(0, 3);
      if (benefits.length) existing.benefits = [...new Set([...existing.benefits, ...benefits])].slice(0, 3);
      return;
    }
    seen.add(key);
    products.push({
      _key: key,
      id: `pdf-${slugify(name, products.length + 1)}`,
      name,
      summary: truncateClean(description || `${name} — incluido en catálogo oficial (${fileName}).`, 150),
      description: truncateClean(description || `${name} detallado en el catálogo oficial de la empresa.`, 260),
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

  const cleanProducts = products.slice(0, 30).map(({ _key, ...rest }) => rest);

  return {
    textLength: normalized.length,
    rawTextExcerpt: normalized.slice(0, 12000),
    businessSummary,
    detectedWebsite,
    detectedWhatsapp,
    detectedEmail,
    offers,
    products: cleanProducts
  };
}

async function parseBusinessPdfBuffer(buffer, originalName = 'catalogo.pdf') {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error('Archivo PDF vacío o inválido.');
  }
  // Garantiza byteOffset === 0 y ArrayBuffer exacto (evita bug de pdf.js con slabs de Buffer pool en PDFs pequeños)
  const isolatedBytes = Buffer.from(Uint8Array.from(buffer).buffer);
  const parsed = await pdfParse(isolatedBytes);
  const rawText = String(parsed?.text || '').trim();
  if (rawText.length < 15) {
    throw new Error('No se pudo extraer texto legible del PDF (verifica que no sea solo una imagen escaneada sin texto).');
  }
  const docId = `pdf_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const structured = parseCatalogTextIntoStructuredData(rawText, originalName, docId);
  return {
    id: docId,
    fileName: path.basename(String(originalName || 'catalogo.pdf')),
    numPages: Number(parsed?.numpages || 1),
    uploadedAt: new Date().toISOString(),
    ...structured
  };
}

async function parseBusinessPdfFile(filePath, originalName = '') {
  if (!fs.existsSync(filePath)) throw new Error('Archivo PDF no encontrado.');
  const buf = fs.readFileSync(filePath);
  const res = await parseBusinessPdfBuffer(buf, originalName || path.basename(filePath));
  return {
    ...res,
    storedFileName: path.basename(filePath),
    storedPath: filePath
  };
}

module.exports = {
  parseBusinessPdfBuffer,
  parseBusinessPdfFile,
  parseCatalogTextIntoStructuredData
};
