'use strict';

/**
 * Genera vistas previas JPG reales (518x648) de las 22 plantillas 1-a-1 Trimix
 * dentro de docs/assets/templates/<id>.jpg para la galería instantánea.
 */

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { TEMPLATES } = require('../src/creative/templateCatalog');
const { buildHtmlFlyer } = require('../src/creative/htmlTemplates');
const { detectChromiumExecutable, resolveLogoDataUri, buildSampleTopicForTemplate } = require('../src/creative/trimixRenderer');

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
      deviceScaleFactor: 0.48
    });

    for (const tpl of TEMPLATES) {
      const sampleTopic = buildSampleTopicForTemplate(tpl);
      const html = buildHtmlFlyer({
        brand: sampleBrand,
        topic: sampleTopic,
        template: tpl,
        format: 'feed',
        slideIndex: 0,
        logoDataUri
      });

      await page.setContent(html, { waitUntil: 'networkidle', timeout: 25000 }).catch(async () => {
        await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 25000 });
      });

      await page.evaluate(async () => {
        const wait3d = new Promise((resolve) => {
          if (window.__TRIMIX_3D_READY__) return resolve();
          const t0 = Date.now();
          const iv = setInterval(() => {
            if (window.__TRIMIX_3D_READY__ || Date.now() - t0 > 3000) {
              clearInterval(iv);
              resolve();
            }
          }, 25);
        });
        const waitFonts = document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve();
        await Promise.race([Promise.all([wait3d, waitFonts]), new Promise((r) => setTimeout(r, 3000))]);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });

      const outPath = path.join(OUT_DIR, `${tpl.id}.jpg`);
      await page.screenshot({ path: outPath, type: 'jpeg', quality: 90 });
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
