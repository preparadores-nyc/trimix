'use strict';

/**
 * Genera vistas previas JPG reales (432x540) de las 18 plantillas HTML+CSS+SVG
 * dentro de docs/assets/templates/<id>.jpg para la galería instantánea de Trimix.
 */

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { TEMPLATES } = require('../src/creative/templateCatalog');
const { buildHtmlFlyer } = require('../src/creative/htmlTemplates');
const { detectChromiumExecutable, resolveLogoDataUri } = require('../src/creative/trimixRenderer');

const OUT_DIR = path.join(__dirname, '..', 'docs', 'assets', 'templates');

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const logoDataUri = await resolveLogoDataUri(path.join(__dirname, '..', 'docs', 'assets', 'trimix-symbol.png'));

  const sampleBrand = {
    name: 'Trimix Studio',
    website: 'trimix.cl',
    whatsapp: '+56 9 1234 5678'
  };

  const browser = await chromium.launch({
    headless: true,
    executablePath: detectChromiumExecutable(),
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage({
      viewport: { width: 1080, height: 1350 },
      deviceScaleFactor: 0.42
    });

    for (const tpl of TEMPLATES) {
      const sampleTopic = {
        tag: tpl.badge || 'DESTACADO HOY',
        headline: tpl.name.split(' ').slice(0, 2).join(' '),
        accent: 'Promo especial',
        productPrice: '$19.990',
        detailDescription: 'Diseño profesional listo para Instagram y Facebook con tu marca y tus productos.',
        ctaLabel: 'SOLICITAR AHORA',
        cards: [
          { title: 'Listo en segundos', desc: 'Adaptado a tu negocio automáticamente' },
          { title: 'Alta conversión', desc: 'Textos claros y diseño editorial' },
          { title: '3 Historias + Reel', desc: 'Publicación directa en redes' }
        ]
      };

      const html = buildHtmlFlyer({
        brand: sampleBrand,
        topic: sampleTopic,
        template: tpl,
        format: 'feed',
        slideIndex: 0,
        logoDataUri
      });

      await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await page.evaluate(async () => {
        try {
          await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]);
        } catch {}
      });

      const outPath = path.join(OUT_DIR, `${tpl.id}.jpg`);
      await page.screenshot({ path: outPath, type: 'jpeg', quality: 86 });
      console.log(`OK ${tpl.id}.jpg`);
    }
  } finally {
    await browser.close();
  }
  console.log(`Generated ${TEMPLATES.length} template thumbnails in ${OUT_DIR}`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
