'use strict';

/**
 * Motor HTML + CSS + SVG + Canvas 3D de Plantillas Trimix (100% Gratis · Playwright/Chromium)
 * 22 plantillas 1-a-1 convertidas fielmente desde `flyers plantillas` con tipografía
 * profesional estilo Photoshop, sombreado 3D procedural y composición original sin cuadros ni emojis.
 */

const { extractFlyerData } = require('./templateUtils');
const {
  renderGlassNeon,
  renderGlassBlush,
  renderGlassBlack,
  renderGlassGrey,
  renderGlassRed,
  renderAbstractCoil,
  renderFluidAqua,
  renderY2kEnergy,
  renderChromePink,
  renderLiquidPromo
} = require('./templatesGlassAnd3d');
const {
  renderSuperSale,
  renderUltimateSale,
  renderSocialPop,
  renderNeonBlobs,
  renderChromeKnot,
  renderGoldStage,
  renderBoltSaas,
  renderBuzzProof,
  renderSignpost3d,
  renderRoulette3d,
  renderCustomEditorialStudio
} = require('./templatesPromoAndSaas');

const RENDERERS = {
  'glass-pink': (d) => renderGlassNeon(d, 'glass-pink'),
  'glass-blue': (d) => renderGlassNeon(d, 'glass-blue'),
  'glass-green': (d) => renderGlassNeon(d, 'glass-green'),
  'glass-pink-3d': renderGlassBlush,
  'glass-black': renderGlassBlack,
  'glass-grey': renderGlassGrey,
  'glass-red': renderGlassRed,
  'abstract-3d-coil': renderAbstractCoil,
  'fluid-aqua-3d': renderFluidAqua,
  'trimix-y2k-3d': renderY2kEnergy,
  'chrome-3d-pink': renderChromePink,
  'gradient-liquid-bf': renderLiquidPromo,
  'super-sale-bolt': renderSuperSale,
  'ultimate-sale-neon': renderUltimateSale,
  'social-media-pop': renderSocialPop,
  'neon-blobs-party': renderNeonBlobs,
  'fluzzz-chrome-knot': renderChromeKnot,
  'gold-stage-3d': renderGoldStage,
  'bolt-saas-glow': renderBoltSaas,
  'buzz-social-proof': renderBuzzProof,
  'signpost-choice-3d': renderSignpost3d,
  'roulette-wheel-3d': renderRoulette3d
};

function buildHtmlFlyer({ brand, topic, productOfTheDay = null, template, format = 'story', slideIndex = 0, logoDataUri = '', customTopic = '' }) {
  const data = extractFlyerData({ brand, topic, productOfTheDay, format, slideIndex, logoDataUri, customTopic });
  const tplId = String(template?.id || 'glass-pink').trim();

  if (template?.isCustom) {
    return renderCustomEditorialStudio(data, template);
  }
  const fn = RENDERERS[tplId] || RENDERERS['glass-pink'];
  return fn(data, template);
}

module.exports = {
  RENDERERS,
  extractFlyerData,
  buildHtmlFlyer
};
