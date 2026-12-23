'use strict';

/**
 * Catálogo profesional de 60 plantillas de flyers Trimix
 * Organizadas en 12 categorías (5 modelos únicos por categoría),
 * construidas sobre 12 arquetipos estructurales distintos,
 * cada una optimizada para Historias (9:16) y Feed (4:5).
 */

const { listCustomTemplates, getCustomTemplateById } = require('./customTemplateStore');

const TEMPLATE_CATEGORIES = [
  { id: 'startups', name: 'Startups & SaaS', icon: '🚀', desc: 'Estética tech, Bento grids, vidrio oscuro y lanzamientos de software.' },
  { id: 'corporativos', name: 'Corporativos & B2B', icon: '🏛️', desc: 'Grillas suizas, KPIs ejecutivos, consultoría, finanzas y legal.' },
  { id: 'energeticos', name: 'Energéticos & Virales', icon: '⚡', desc: 'Alto impacto, neo-brutalismo, 3D rosado y pruebas sociales virales.' },
  { id: 'sport', name: 'Sport & Fitness', icon: '🏋️', desc: 'Cortes diagonales, tipografía atlética, energía extrema y rendimiento.' },
  { id: 'belleza', name: 'Belleza & Estética', icon: '✨', desc: 'Arcos editoriales, lujo suave, skincare, salones y moda femenina.' },
  { id: 'gastronomia', name: 'Gastronomía & Food', icon: '🍔', desc: 'Menús audaces, tonos cálidos, promos combo y estética artesanal.' },
  { id: 'ecommerce', name: 'E-Commerce & Retail', icon: '🛍️', desc: 'Nuevos drops, descuentos de alto CTR, lookbooks y ofertas flash.' },
  { id: 'salud', name: 'Salud & Clínicas', icon: '🩺', desc: 'Confianza clínica limpia, dental, bienestar y reservas claras.' },
  { id: 'inmobiliaria', name: 'Inmobiliaria & Arq.', icon: '🏢', desc: 'Propiedades premium, inversión ROI, planos y marcos arquitectónicos.' },
  { id: 'educacion', name: 'Educación & Cursos', icon: '🎓', desc: 'Masterclasses, webinars, bootcamps, academias y programas online.' },
  { id: 'eventos', name: 'Eventos & Música', icon: '🎟️', desc: 'Pósters de festival, pases VIP, fiestas, lanzamientos y conferencias.' },
  { id: 'minimalista', name: 'Minimalista & Editorial', icon: '◻️', desc: 'Estilo Apple/Notion, revistas de diseño, tipografía pura y aire.' }
];

const ARCHETYPES = [
  'bento_saas',
  'editorial_swiss',
  'social_proof_3d',
  'kinetic_sport',
  'luxury_arch',
  'brutalist_pop',
  'glass_neon',
  'magazine_cover',
  'split_showcase',
  'ticket_vip',
  'kpi_executive',
  'minimal_clean'
];

const TEMPLATES = [
  // =========================================================================
  // 1. STARTUPS & SAAS (5)
  // =========================================================================
  {
    id: 'startup-linear-bento',
    name: 'Linear Dark Bento',
    category: 'startups',
    archetype: 'bento_saas',
    badge: 'TOP SAAS',
    tagline: 'Grilla modular oscura estilo Linear & Vercel',
    dark: true,
    decor: 'grid',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#09090b', bg2: '#111827', surface: '#14161f', surface2: '#1e2230', accent: '#6366f1', accent2: '#22d3ee', ink: '#f8fafc', muted: '#94a3b8', border: 'rgba(148,163,184,0.22)' }
  },
  {
    id: 'startup-cyber-glass',
    name: 'AI Glass Horizon',
    category: 'startups',
    archetype: 'glass_neon',
    badge: 'IA & TECH',
    tagline: 'Tarjetas translúcidas con halo violeta y cian',
    dark: true,
    decor: 'mesh',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#070b19', bg2: '#130f2d', surface: 'rgba(255,255,255,0.07)', surface2: 'rgba(255,255,255,0.12)', accent: '#a855f7', accent2: '#06b6d4', ink: '#ffffff', muted: '#cbd5e1', border: 'rgba(168,85,247,0.38)' }
  },
  {
    id: 'startup-product-launch',
    name: 'Product Launch Clean',
    category: 'startups',
    archetype: 'minimal_clean',
    badge: 'LANZAMIENTO',
    tagline: 'Blanco clínico estilo Stripe con acento índigo',
    dark: false,
    decor: 'dots',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#f8fafc', surface: '#f8fafc', surface2: '#eef2ff', accent: '#4f46e5', accent2: '#ec4899', ink: '#0f172a', muted: '#475569', border: '#e2e8f0' }
  },
  {
    id: 'startup-metrics-kpi',
    name: 'Growth Metrics Deck',
    category: 'startups',
    archetype: 'kpi_executive',
    badge: 'GROWTH',
    tagline: 'Enfocado en tracción, velocidad y métricas clave',
    dark: true,
    decor: 'grid',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#0b1120', bg2: '#0f172a', surface: '#162033', surface2: '#1e293b', accent: '#10b981', accent2: '#38bdf8', ink: '#f8fafc', muted: '#94a3b8', border: 'rgba(56,189,248,0.25)' }
  },
  {
    id: 'startup-split-code',
    name: 'Dev Split Studio',
    category: 'startups',
    archetype: 'split_showcase',
    badge: 'TECH PRO',
    tagline: 'Banda superior eléctrica + panel limpio de beneficios',
    dark: false,
    decor: 'grid',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#0d1117', surface: '#f1f5f9', surface2: '#ffffff', accent: '#2563eb', accent2: '#06b6d4', ink: '#0f172a', muted: '#475569', border: '#cbd5e1' }
  },

  // =========================================================================
  // 2. CORPORATIVOS & B2B (5)
  // =========================================================================
  {
    id: 'corp-swiss-navy',
    name: 'Swiss Executive Navy',
    category: 'corporativos',
    archetype: 'editorial_swiss',
    badge: 'EJECUTIVO',
    tagline: 'Grilla suiza de consultora con azul marino y oro',
    dark: true,
    decor: 'grid',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#0a192f', bg2: '#112240', surface: '#13284a', surface2: '#1b355e', accent: '#eab308', accent2: '#38bdf8', ink: '#f8fafc', muted: '#cbd5e1', border: 'rgba(234,179,8,0.34)' }
  },
  {
    id: 'corp-consulting-kpi',
    name: 'B2B Impact Report',
    category: 'corporativos',
    archetype: 'kpi_executive',
    badge: 'B2B PRO',
    tagline: 'Cifras de respaldo corporativo en formato limpio',
    dark: false,
    decor: 'clean',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#f8fafc', bg2: '#ffffff', surface: '#ffffff', surface2: '#eff6ff', accent: '#1d4ed8', accent2: '#0f172a', ink: '#0f172a', muted: '#475569', border: '#cbd5e1' }
  },
  {
    id: 'corp-legal-pillar',
    name: 'Estudio Legal & Finanzas',
    category: 'corporativos',
    archetype: 'split_showcase',
    badge: 'CONFIANZA',
    tagline: 'Sobriedad institucional en grafito y champagne',
    dark: false,
    decor: 'clean',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#fafaf9', bg2: '#1c1917', surface: '#ffffff', surface2: '#f5f5f4', accent: '#b45309', accent2: '#292524', ink: '#1c1917', muted: '#57534e', border: '#d6d3d1' }
  },
  {
    id: 'corp-bento-enterprise',
    name: 'Enterprise Grid Slate',
    category: 'corporativos',
    archetype: 'bento_saas',
    badge: 'EMPRESAS',
    tagline: 'Bloques estructurados para servicios B2B modernos',
    dark: false,
    decor: 'grid',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#f1f5f9', bg2: '#e2e8f0', surface: '#ffffff', surface2: '#f8fafc', accent: '#0369a1', accent2: '#0f766e', ink: '#0f172a', muted: '#475569', border: '#cbd5e1' }
  },
  {
    id: 'corp-annual-magazine',
    name: 'Corporate Digest Cover',
    category: 'corporativos',
    archetype: 'magazine_cover',
    badge: 'EDITORIAL',
    tagline: 'Estilo portada Forbes / HBR de alta autoridad',
    dark: true,
    decor: 'clean',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#111827', bg2: '#1f2937', surface: '#1e293b', surface2: '#0f172a', accent: '#3b82f6', accent2: '#f59e0b', ink: '#ffffff', muted: '#cbd5e1', border: 'rgba(255,255,255,0.16)' }
  },

  // =========================================================================
  // 3. ENERGÉTICOS & VIRALES (5)
  // =========================================================================
  {
    id: 'energetic-trimix-3d',
    name: 'Trimix Viral 3D Pink',
    category: 'energeticos',
    archetype: 'social_proof_3d',
    badge: 'BESTSELLER',
    tagline: 'El clásico viral Trimix con burbujas 3D y rosado pop',
    dark: false,
    decor: 'dots',
    legacyPalette: 'trimixPink',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#fdf2f8', surface: '#ffffff', surface2: '#fce7f3', accent: '#ec4899', accent2: '#8b5cf6', ink: '#09090b', muted: '#52525b', border: '#fbcfe8' }
  },
  {
    id: 'energetic-brutal-yellow',
    name: 'Neo-Brutalist Volt Pop',
    category: 'energeticos',
    archetype: 'brutalist_pop',
    badge: 'ALTO CTR',
    tagline: 'Amarillo eléctrico + bordes negros gruesos y stickers',
    dark: false,
    decor: 'dots',
    fonts: { display: 'Impact, "Arial Black", system-ui, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#fef08a', bg2: '#fde047', surface: '#ffffff', surface2: '#f472b6', accent: '#ec4899', accent2: '#111827', ink: '#09090b', muted: '#27272a', border: '#09090b' }
  },
  {
    id: 'energetic-hyper-neon',
    name: 'Hyper Magenta Pulse',
    category: 'energeticos',
    archetype: 'glass_neon',
    badge: 'VIRAL',
    tagline: 'Explosión neón fucsia y naranja sobre noche profunda',
    dark: true,
    decor: 'mesh',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#12051d', bg2: '#23082e', surface: 'rgba(255,255,255,0.08)', surface2: 'rgba(236,72,153,0.18)', accent: '#f43f5e', accent2: '#fb923c', ink: '#ffffff', muted: '#f5d0fe', border: 'rgba(244,63,94,0.45)' }
  },
  {
    id: 'energetic-coral-social',
    name: 'Coral Conversión 3D',
    category: 'energeticos',
    archetype: 'social_proof_3d',
    badge: 'VENTAS',
    tagline: 'Antes vs Después en naranja coral de máxima atención',
    dark: false,
    decor: 'dots',
    legacyPalette: 'nycCoral',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#fff1f2', surface: '#ffffff', surface2: '#ffedd5', accent: '#f97316', accent2: '#e11d48', ink: '#09090b', muted: '#52525b', border: '#fed7aa' }
  },
  {
    id: 'energetic-flash-ticket',
    name: 'Flash Promo Pass',
    category: 'energeticos',
    archetype: 'ticket_vip',
    badge: 'PROMO HOY',
    tagline: 'Pase vibrante estilo cupón irresistible con CTA',
    dark: false,
    decor: 'stripes',
    fonts: { display: '"Arial Black", system-ui, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#ffedd5', bg2: '#fed7aa', surface: '#ffffff', surface2: '#fff7ed', accent: '#ea580c', accent2: '#dc2626', ink: '#18181b', muted: '#52525b', border: '#18181b' }
  },

  // =========================================================================
  // 4. SPORT & FITNESS (5)
  // =========================================================================
  {
    id: 'sport-kinetic-volt',
    name: 'Kinetic Volt Athlete',
    category: 'sport',
    archetype: 'kinetic_sport',
    badge: 'PRO SPORT',
    tagline: 'Cortes diagonales neón lima sobre carbono puro',
    dark: true,
    decor: 'diagonal',
    fonts: { display: '"Arial Black", Impact, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: true, upper: true },
    colors: { bg: '#09090b', bg2: '#18181b', surface: '#18181b', surface2: '#27272a', accent: '#a3e635', accent2: '#22c55e', ink: '#ffffff', muted: '#a1a1aa', border: 'rgba(163,230,53,0.45)' }
  },
  {
    id: 'sport-crimson-combat',
    name: 'Redline Training',
    category: 'sport',
    archetype: 'kinetic_sport',
    badge: 'CROSSFIT',
    tagline: 'Rojo adrenalina y acero oscuro de alto impacto',
    dark: true,
    decor: 'diagonal',
    fonts: { display: '"Arial Black", Impact, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: true, upper: true },
    colors: { bg: '#0f0a0a', bg2: '#1f1212', surface: '#1c1917', surface2: '#292524', accent: '#ef4444', accent2: '#f97316', ink: '#ffffff', muted: '#d6d3d1', border: 'rgba(239,68,68,0.45)' }
  },
  {
    id: 'sport-performance-kpi',
    name: 'Runner Performance Lab',
    category: 'sport',
    archetype: 'kpi_executive',
    badge: 'RUNNING',
    tagline: 'Métricas de entrenamiento en azul eléctrico y hielo',
    dark: true,
    decor: 'stripes',
    fonts: { display: '"Arial Black", system-ui, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: true, upper: true },
    colors: { bg: '#020617', bg2: '#0f172a', surface: '#0f172a', surface2: '#1e293b', accent: '#38bdf8', accent2: '#facc15', ink: '#f8fafc', muted: '#94a3b8', border: 'rgba(56,189,248,0.35)' }
  },
  {
    id: 'sport-brutal-gym',
    name: 'Gym Hardcore Poster',
    category: 'sport',
    archetype: 'brutalist_pop',
    badge: 'GYM',
    tagline: 'Afiche de gimnasio brutalista naranja y negro',
    dark: false,
    decor: 'stripes',
    fonts: { display: 'Impact, "Arial Black", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#f97316', bg2: '#ea580c', surface: '#ffffff', surface2: '#ffedd5', accent: '#111827', accent2: '#facc15', ink: '#09090b', muted: '#27272a', border: '#09090b' }
  },
  {
    id: 'sport-hydro-split',
    name: 'Aqua Endurance Split',
    category: 'sport',
    archetype: 'split_showcase',
    badge: 'FITNESS',
    tagline: 'Bloque turquesa deportivo + ficha de beneficios',
    dark: false,
    decor: 'diagonal',
    fonts: { display: '"Arial Black", system-ui, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: true, upper: true },
    colors: { bg: '#ffffff', bg2: '#042f2e', surface: '#f0fdfa', surface2: '#ffffff', accent: '#0d9488', accent2: '#06b6d4', ink: '#0f172a', muted: '#475569', border: '#99f6e4' }
  },

  // =========================================================================
  // 5. BELLEZA & ESTÉTICA (5)
  // =========================================================================
  {
    id: 'beauty-rose-arch',
    name: 'Atelier Rose Silk',
    category: 'belleza',
    archetype: 'luxury_arch',
    badge: 'GLOW',
    tagline: 'Arco editorial en rosa empolvado y serif elegante',
    dark: false,
    decor: 'arch',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#fff5f7', bg2: '#fce7f3', surface: '#ffffff', surface2: '#fdf2f8', accent: '#be185d', accent2: '#f472b6', ink: '#3b0723', muted: '#831843', border: '#fbcfe8' }
  },
  {
    id: 'beauty-champagne-luxe',
    name: 'Champagne Editorial',
    category: 'belleza',
    archetype: 'luxury_arch',
    badge: 'PREMIUM',
    tagline: 'Crema arena, bronce suave y aire de revista Vogue',
    dark: false,
    decor: 'arch',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#faf6f0', bg2: '#f3ebe0', surface: '#ffffff', surface2: '#f7f1e8', accent: '#a16207', accent2: '#d97706', ink: '#292524', muted: '#78716c', border: '#e7dcc8' }
  },
  {
    id: 'beauty-vogue-cover',
    name: 'Beauty Cover Story',
    category: 'belleza',
    archetype: 'magazine_cover',
    badge: 'REVISTA',
    tagline: 'Portada fashion moderna para salones y skincare',
    dark: false,
    decor: 'clean',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: true },
    colors: { bg: '#fdf4ff', bg2: '#fae8ff', surface: '#ffffff', surface2: '#fdf2f8', accent: '#c026d3', accent2: '#ec4899', ink: '#1e1b4b', muted: '#6b21a8', border: '#f0abfc' }
  },
  {
    id: 'beauty-velvet-night',
    name: 'Velvet Noir Salon',
    category: 'belleza',
    archetype: 'glass_neon',
    badge: 'NOCTURNO',
    tagline: 'Negro aterciopelado con reflejos oro rosa',
    dark: true,
    decor: 'rings',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#140c14', bg2: '#221321', surface: 'rgba(255,255,255,0.07)', surface2: 'rgba(244,114,182,0.14)', accent: '#f472b6', accent2: '#fbbf24', ink: '#fff1f2', muted: '#f5d0fe', border: 'rgba(244,114,182,0.35)' }
  },
  {
    id: 'beauty-glow-minimal',
    name: 'Skincare Pure Minimal',
    category: 'belleza',
    archetype: 'minimal_clean',
    badge: 'SKINCARE',
    tagline: 'Minimalismo suave para tratamientos faciales y spa',
    dark: false,
    decor: 'clean',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#fffaf7', bg2: '#fef2eb', surface: '#ffffff', surface2: '#fff1e6', accent: '#db2777', accent2: '#fb7185', ink: '#1f2937', muted: '#6b7280', border: '#fde2e4' }
  },

  // =========================================================================
  // 6. GASTRONOMÍA & FOOD (5)
  // =========================================================================
  {
    id: 'food-burger-pop',
    name: 'Street Food Pop',
    category: 'gastronomia',
    archetype: 'brutalist_pop',
    badge: 'DELIVERY',
    tagline: 'Rojo apetitoso + amarillo mostaza de alto antojo',
    dark: false,
    decor: 'dots',
    fonts: { display: 'Impact, "Arial Black", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#dc2626', bg2: '#b91c1c', surface: '#fffbeb', surface2: '#fef08a', accent: '#facc15', accent2: '#111827', ink: '#18181b', muted: '#44403c', border: '#18181b' }
  },
  {
    id: 'food-bistro-dark',
    name: 'Bistró Nocturno & Grill',
    category: 'gastronomia',
    archetype: 'luxury_arch',
    badge: 'GOURMET',
    tagline: 'Pizarra oscura y ámbar dorado para restaurantes',
    dark: true,
    decor: 'arch',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#141210', bg2: '#1f1b17', surface: '#231e19', surface2: '#2d261f', accent: '#f59e0b', accent2: '#fb923c', ink: '#fef3c7', muted: '#d6d3d1', border: 'rgba(245,158,11,0.38)' }
  },
  {
    id: 'food-combo-ticket',
    name: 'Menú Combo Cupón',
    category: 'gastronomia',
    archetype: 'ticket_vip',
    badge: '2X1 / COMBO',
    tagline: 'Formato ticket promocional para pedidos hoy',
    dark: false,
    decor: 'stripes',
    fonts: { display: '"Arial Black", system-ui, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#fef3c7', bg2: '#fde68a', surface: '#ffffff', surface2: '#fffbeb', accent: '#d97706', accent2: '#dc2626', ink: '#1c1917', muted: '#57534e', border: '#1c1917' }
  },
  {
    id: 'food-cafe-cream',
    name: 'Specialty Coffee Editorial',
    category: 'gastronomia',
    archetype: 'editorial_swiss',
    badge: 'CAFÉ & BAKERY',
    tagline: 'Estética cafetería de especialidad en crema y espresso',
    dark: false,
    decor: 'clean',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#f6f1e7', bg2: '#ede4d3', surface: '#fffdf9', surface2: '#f2e8d8', accent: '#7c2d12', accent2: '#b45309', ink: '#291d16', muted: '#6b5548', border: '#d6c7b2' }
  },
  {
    id: 'food-fresh-split',
    name: 'Fresh Kitchen Split',
    category: 'gastronomia',
    archetype: 'split_showcase',
    badge: 'SALUDABLE',
    tagline: 'Verde albahaca vibrante + menú limpio y moderno',
    dark: false,
    decor: 'clean',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#14532d', surface: '#f0fdf4', surface2: '#ffffff', accent: '#16a34a', accent2: '#eab308', ink: '#14532d', muted: '#4b5563', border: '#bbf7d0' }
  },

  // =========================================================================
  // 7. E-COMMERCE & RETAIL (5)
  // =========================================================================
  {
    id: 'ecom-flash-drop',
    name: 'Streetwear New Drop',
    category: 'ecommerce',
    archetype: 'brutalist_pop',
    badge: 'NEW DROP',
    tagline: 'Lanzamiento urbano de alto contraste para tiendas',
    dark: false,
    decor: 'grid',
    fonts: { display: '"Arial Black", Impact, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#e0e7ff', bg2: '#c7d2fe', surface: '#ffffff', surface2: '#eef2ff', accent: '#4f46e5', accent2: '#ec4899', ink: '#09090b', muted: '#3f3f46', border: '#09090b' }
  },
  {
    id: 'ecom-sale-ticket',
    name: 'Cyber Sale Pass',
    category: 'ecommerce',
    archetype: 'ticket_vip',
    badge: 'OFERTA FLASH',
    tagline: 'Cupón de descuento con código y llamado directo',
    dark: true,
    decor: 'stripes',
    fonts: { display: '"Arial Black", system-ui, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#09090b', bg2: '#18181b', surface: '#18181b', surface2: '#27272a', accent: '#ec4899', accent2: '#facc15', ink: '#ffffff', muted: '#d4d4d8', border: '#ec4899' }
  },
  {
    id: 'ecom-lookbook-mag',
    name: 'Lookbook Fashion Cover',
    category: 'ecommerce',
    archetype: 'magazine_cover',
    badge: 'LOOKBOOK',
    tagline: 'Portada de colección para vestuario y accesorios',
    dark: false,
    decor: 'clean',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: true },
    colors: { bg: '#f5f5f4', bg2: '#e7e5e4', surface: '#ffffff', surface2: '#fafaf9', accent: '#18181b', accent2: '#e11d48', ink: '#18181b', muted: '#57534e', border: '#d6d3d1' }
  },
  {
    id: 'ecom-bento-catalog',
    name: 'Store Bento Showcase',
    category: 'ecommerce',
    archetype: 'bento_saas',
    badge: 'CATÁLOGO',
    tagline: 'Tarjetas de beneficios de compra, envío y cuotas',
    dark: false,
    decor: 'dots',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#fdf2f8', surface: '#f8fafc', surface2: '#fdf2f8', accent: '#e11d48', accent2: '#f97316', ink: '#0f172a', muted: '#475569', border: '#e2e8f0' }
  },
  {
    id: 'ecom-split-retail',
    name: 'Retail Express Banner',
    category: 'ecommerce',
    archetype: 'split_showcase',
    badge: 'ENVÍO HOY',
    tagline: 'Mitad negro de lujo, mitad ficha de oferta clara',
    dark: false,
    decor: 'clean',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#111827', surface: '#f9fafb', surface2: '#ffffff', accent: '#ec4899', accent2: '#111827', ink: '#111827', muted: '#4b5563', border: '#e5e7eb' }
  },

  // =========================================================================
  // 8. SALUD & CLÍNICAS (5)
  // =========================================================================
  {
    id: 'health-clinical-mint',
    name: 'Clínica Clean Mint',
    category: 'salud',
    archetype: 'minimal_clean',
    badge: 'CLÍNICO',
    tagline: 'Estética médica confiable en blanco y verde menta',
    dark: false,
    decor: 'clean',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#f0fdfa', bg2: '#ffffff', surface: '#ffffff', surface2: '#ccfbf1', accent: '#0d9488', accent2: '#0284c7', ink: '#0f172a', muted: '#475569', border: '#99f6e4' }
  },
  {
    id: 'health-dental-bento',
    name: 'Dental & Estética Pro',
    category: 'salud',
    archetype: 'bento_saas',
    badge: 'AGENDA HOY',
    tagline: 'Grilla limpia para odontología y especialidades',
    dark: false,
    decor: 'dots',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#f0f9ff', bg2: '#e0f2fe', surface: '#ffffff', surface2: '#f0f9ff', accent: '#0284c7', accent2: '#06b6d4', ink: '#0c4a6e', muted: '#475569', border: '#bae6fd' }
  },
  {
    id: 'health-holistic-arch',
    name: 'Bienestar & Terapia',
    category: 'salud',
    archetype: 'luxury_arch',
    badge: 'WELLNESS',
    tagline: 'Tonos salvia y arena cálida para nutrición y psicología',
    dark: false,
    decor: 'arch',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#f6f7f2', bg2: '#e9ede0', surface: '#ffffff', surface2: '#f1f5eb', accent: '#4d7c0f', accent2: '#15803d', ink: '#1a2e05', muted: '#4b5563', border: '#d9e2c8' }
  },
  {
    id: 'health-trust-kpi',
    name: 'Centro Médico Confianza',
    category: 'salud',
    archetype: 'kpi_executive',
    badge: 'VERIFICADO',
    tagline: 'Indicadores de atención rápida y equipo profesional',
    dark: false,
    decor: 'clean',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#ecfdf5', surface: '#f8fafc', surface2: '#d1fae5', accent: '#059669', accent2: '#0284c7', ink: '#0f172a', muted: '#475569', border: '#a7f3d0' }
  },
  {
    id: 'health-social-care',
    name: 'Salud Cero Esperas',
    category: 'salud',
    archetype: 'social_proof_3d',
    badge: 'PACIENTES',
    tagline: 'Formato comparativo 3D en azul salud y esmeralda',
    dark: false,
    decor: 'dots',
    legacyPalette: 'nycTeal',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#ecfdf5', surface: '#ffffff', surface2: '#d1fae5', accent: '#059669', accent2: '#0284c7', ink: '#09090b', muted: '#52525b', border: '#a7f3d0' }
  },

  // =========================================================================
  // 9. INMOBILIARIA & ARQUITECTURA (5)
  // =========================================================================
  {
    id: 'real-estate-marble',
    name: 'Luxury Estate Noir',
    category: 'inmobiliaria',
    archetype: 'luxury_arch',
    badge: 'EXCLUSIVO',
    tagline: 'Arquitectura de lujo en obsidiana y oro cepillado',
    dark: true,
    decor: 'arch',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#0c0d10', bg2: '#17191f', surface: '#16181d', surface2: '#20232b', accent: '#d4af37', accent2: '#f59e0b', ink: '#f8fafc', muted: '#cbd5e1', border: 'rgba(212,175,55,0.38)' }
  },
  {
    id: 'real-estate-blueprint',
    name: 'Architectural Blueprint',
    category: 'inmobiliaria',
    archetype: 'editorial_swiss',
    badge: 'ARQUITECTURA',
    tagline: 'Estética plano técnico en azul cobalto y blanco',
    dark: true,
    decor: 'grid',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: true },
    colors: { bg: '#0b2545', bg2: '#133c6e', surface: '#10315a', surface2: '#17447a', accent: '#38bdf8', accent2: '#f8fafc', ink: '#ffffff', muted: '#bae6fd', border: 'rgba(186,230,253,0.3)' }
  },
  {
    id: 'real-estate-roi',
    name: 'Inversión Inmobiliaria KPI',
    category: 'inmobiliaria',
    archetype: 'kpi_executive',
    badge: 'INVERSIÓN',
    tagline: 'Destaca rentabilidad, ubicación y financiamiento',
    dark: false,
    decor: 'clean',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#f8f7f4', bg2: '#efede8', surface: '#ffffff', surface2: '#f5f3ee', accent: '#0f766e', accent2: '#b45309', ink: '#1c1917', muted: '#57534e', border: '#d6d3d1' }
  },
  {
    id: 'real-estate-split',
    name: 'Corredora Moderna Split',
    category: 'inmobiliaria',
    archetype: 'split_showcase',
    badge: 'PROPIEDADES',
    tagline: 'Encabezado esmeralda profundo + ficha de atributos',
    dark: false,
    decor: 'clean',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#064e3b', surface: '#f8fafc', surface2: '#ffffff', accent: '#047857', accent2: '#d97706', ink: '#0f172a', muted: '#475569', border: '#cbd5e1' }
  },
  {
    id: 'real-estate-magazine',
    name: 'Living Magazine Frame',
    category: 'inmobiliaria',
    archetype: 'magazine_cover',
    badge: 'DESIGN',
    tagline: 'Portada de diseño interior y corretaje boutique',
    dark: false,
    decor: 'clean',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: true },
    colors: { bg: '#fafaf9', bg2: '#f5f5f4', surface: '#ffffff', surface2: '#f5f5f4', accent: '#292524', accent2: '#a16207', ink: '#1c1917', muted: '#57534e', border: '#d6d3d1' }
  },

  // =========================================================================
  // 10. EDUCACIÓN & CURSOS (5)
  // =========================================================================
  {
    id: 'edu-masterclass-bento',
    name: 'Masterclass Academy Bento',
    category: 'educacion',
    archetype: 'bento_saas',
    badge: 'CURSO ONLINE',
    tagline: 'Temario claro en tarjetas modernas índigo y violeta',
    dark: true,
    decor: 'grid',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#111029', bg2: '#1c1845', surface: '#1d1a40', surface2: '#292459', accent: '#818cf8', accent2: '#f472b6', ink: '#ffffff', muted: '#c7d2fe', border: 'rgba(129,140,248,0.34)' }
  },
  {
    id: 'edu-webinar-ticket',
    name: 'Webinar Live Pass',
    category: 'educacion',
    archetype: 'ticket_vip',
    badge: 'CUPOS HOY',
    tagline: 'Entrada digital para talleres y clases en vivo',
    dark: false,
    decor: 'dots',
    fonts: { display: '"Arial Black", system-ui, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#ede9fe', bg2: '#ddd6fe', surface: '#ffffff', surface2: '#f5f3ff', accent: '#7c3aed', accent2: '#ec4899', ink: '#1e1b4b', muted: '#4c1d95', border: '#1e1b4b' }
  },
  {
    id: 'edu-bootcamp-swiss',
    name: 'Bootcamp Syllabus Grid',
    category: 'educacion',
    archetype: 'editorial_swiss',
    badge: 'CERTIFICADO',
    tagline: 'Estructura académica profesional de alta claridad',
    dark: false,
    decor: 'grid',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#eff6ff', surface: '#f8fafc', surface2: '#dbeafe', accent: '#2563eb', accent2: '#0f172a', ink: '#0f172a', muted: '#475569', border: '#93c5fd' }
  },
  {
    id: 'edu-coach-split',
    name: 'Mentoría & Coaching Split',
    category: 'educacion',
    archetype: 'split_showcase',
    badge: 'MENTORÍA',
    tagline: 'Liderazgo visual para coaches y consultores',
    dark: false,
    decor: 'clean',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#312e81', surface: '#eef2ff', surface2: '#ffffff', accent: '#4f46e5', accent2: '#f59e0b', ink: '#1e1b4b', muted: '#475569', border: '#c7d2fe' }
  },
  {
    id: 'edu-minimal-guide',
    name: 'Notion Playbook Clean',
    category: 'educacion',
    archetype: 'minimal_clean',
    badge: 'GUÍA PRO',
    tagline: 'Estilo cuaderno digital limpio y ultra legible',
    dark: false,
    decor: 'clean',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#f4f4f5', surface: '#fafafa', surface2: '#f4f4f5', accent: '#18181b', accent2: '#6366f1', ink: '#18181b', muted: '#52525b', border: '#e4e4e7' }
  },

  // =========================================================================
  // 11. EVENTOS & MÚSICA (5)
  // =========================================================================
  {
    id: 'event-club-neon',
    name: 'Nightclub Laser Neon',
    category: 'eventos',
    archetype: 'glass_neon',
    badge: 'EN VIVO',
    tagline: 'Glow electrónico púrpura, cian y magenta',
    dark: true,
    decor: 'rings',
    fonts: { display: '"Arial Black", Impact, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#05020d', bg2: '#13072e', surface: 'rgba(255,255,255,0.08)', surface2: 'rgba(6,182,212,0.16)', accent: '#06b6d4', accent2: '#ec4899', ink: '#ffffff', muted: '#bae6fd', border: 'rgba(6,182,212,0.45)' }
  },
  {
    id: 'event-vip-ticket',
    name: 'All-Access VIP Pass',
    category: 'eventos',
    archetype: 'ticket_vip',
    badge: 'VIP PASS',
    tagline: 'Boleto de evento nocturno con código y sello dorado',
    dark: true,
    decor: 'stripes',
    fonts: { display: '"Arial Black", system-ui, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#0f172a', bg2: '#1e1b4b', surface: '#111827', surface2: '#1f2937', accent: '#f59e0b', accent2: '#ec4899', ink: '#ffffff', muted: '#cbd5e1', border: '#f59e0b' }
  },
  {
    id: 'event-festival-brutal',
    name: 'Festival Poster Acid',
    category: 'eventos',
    archetype: 'brutalist_pop',
    badge: 'FESTIVAL',
    tagline: 'Poster ácido lima y magenta imposible de ignorar',
    dark: false,
    decor: 'stripes',
    fonts: { display: 'Impact, "Arial Black", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#a3e635', bg2: '#84cc16', surface: '#ffffff', surface2: '#f0fdf4', accent: '#db2777', accent2: '#111827', ink: '#09090b', muted: '#27272a', border: '#09090b' }
  },
  {
    id: 'event-keynote-cover',
    name: 'Summit Keynote Cover',
    category: 'eventos',
    archetype: 'magazine_cover',
    badge: 'SUMMIT',
    tagline: 'Banner de conferencia, charla o lanzamiento',
    dark: true,
    decor: 'mesh',
    fonts: { display: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#0a0a0f', bg2: '#1a102b', surface: '#151520', surface2: '#1f1d36', accent: '#f43f5e', accent2: '#8b5cf6', ink: '#ffffff', muted: '#cbd5e1', border: 'rgba(244,63,94,0.35)' }
  },
  {
    id: 'event-kinetic-tour',
    name: 'Live Tour Kinetic',
    category: 'eventos',
    archetype: 'kinetic_sport',
    badge: 'SHOW LIVE',
    tagline: 'Diagonales escénicas en fucsia y azul eléctrico',
    dark: true,
    decor: 'diagonal',
    fonts: { display: '"Arial Black", Impact, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: true, upper: true },
    colors: { bg: '#09071a', bg2: '#1c103b', surface: '#15102b', surface2: '#231942', accent: '#ec4899', accent2: '#38bdf8', ink: '#ffffff', muted: '#cbd5e1', border: 'rgba(236,72,153,0.45)' }
  },

  // =========================================================================
  // 12. MINIMALISTA & EDITORIAL (5)
  // =========================================================================
  {
    id: 'min-apple-white',
    name: 'Pure Studio White',
    category: 'minimalista',
    archetype: 'minimal_clean',
    badge: 'APPLE STYLE',
    tagline: 'Blanco impoluto, tipografía audaz y cero ruido',
    dark: false,
    decor: 'clean',
    fonts: { display: 'system-ui, -apple-system, sans-serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#ffffff', bg2: '#f9fafb', surface: '#f5f5f7', surface2: '#ffffff', accent: '#111827', accent2: '#2563eb', ink: '#111827', muted: '#6b7280', border: '#e5e7eb' }
  },
  {
    id: 'min-graphite-dark',
    name: 'Monochrome Graphite',
    category: 'minimalista',
    archetype: 'minimal_clean',
    badge: 'DARK MINIMAL',
    tagline: 'Minimalismo oscuro de estudio de diseño industrial',
    dark: true,
    decor: 'clean',
    fonts: { display: 'system-ui, -apple-system, sans-serif', body: 'system-ui, sans-serif', weight: 800, italic: false, upper: false },
    colors: { bg: '#0d0d0f', bg2: '#16161a', surface: '#18181c', surface2: '#222228', accent: '#ffffff', accent2: '#a1a1aa', ink: '#fafafa', muted: '#a1a1aa', border: 'rgba(255,255,255,0.14)' }
  },
  {
    id: 'min-swiss-bauhaus',
    name: 'Bauhaus Swiss Red',
    category: 'minimalista',
    archetype: 'editorial_swiss',
    badge: 'BAUHAUS',
    tagline: 'Diseño gráfico suizo clásico en hueso, negro y rojo',
    dark: false,
    decor: 'grid',
    fonts: { display: 'Helvetica, Arial, system-ui, sans-serif', body: 'system-ui, sans-serif', weight: 900, italic: false, upper: true },
    colors: { bg: '#f4f1ea', bg2: '#ebe6dc', surface: '#ffffff', surface2: '#f4f1ea', accent: '#dc2626', accent2: '#111827', ink: '#111827', muted: '#52525b', border: '#111827' }
  },
  {
    id: 'min-monocle-cover',
    name: 'Editorial Magazine Mono',
    category: 'minimalista',
    archetype: 'magazine_cover',
    badge: 'EDITORIAL',
    tagline: 'Portada editorial minimalista de alta gama',
    dark: false,
    decor: 'clean',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#fdfcf8', bg2: '#f5f2eb', surface: '#ffffff', surface2: '#f9f7f2', accent: '#0f172a', accent2: '#ec4899', ink: '#0f172a', muted: '#64748b', border: '#e2e8f0' }
  },
  {
    id: 'min-sand-arch',
    name: 'Warm Sand Gallery',
    category: 'minimalista',
    archetype: 'luxury_arch',
    badge: 'GALERÍA',
    tagline: 'Minimalismo orgánico en piedra cálida y terracota',
    dark: false,
    decor: 'arch',
    fonts: { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, sans-serif', weight: 700, italic: false, upper: false },
    colors: { bg: '#f5f0ea', bg2: '#eae2d7', surface: '#ffffff', surface2: '#faf7f2', accent: '#c2410c', accent2: '#78350f', ink: '#292524', muted: '#78716c', border: '#dfd3c3' }
  }
];

function getTemplateById(id, ownerId = null) {
  const clean = String(id || '').trim();
  if (clean.startsWith('custom_')) {
    return getCustomTemplateById(clean, ownerId);
  }
  return TEMPLATES.find((t) => t.id === clean) || null;
}

function listCategories(ownerId = null) {
  const customList = ownerId ? listCustomTemplates(ownerId) : [];
  const cats = [
    {
      id: 'mis-templates',
      name: 'Mis Templates',
      icon: '⭐',
      desc: 'Templates creados a partir de tus propias imágenes de referencia.',
      count: customList.length
    },
    ...TEMPLATE_CATEGORIES.map((c) => ({
      ...c,
      count: TEMPLATES.filter((t) => t.category === c.id).length
    }))
  ];
  return cats;
}

function listTemplates({ category = '', q = '', format = '', ownerId = null } = {}) {
  const cleanCat = String(category || '').toLowerCase().trim();
  const cleanQ = String(q || '').toLowerCase().trim();
  const customList = ownerId ? listCustomTemplates(ownerId) : [];
  const combined = [...customList, ...TEMPLATES];

  return combined.filter((t) => {
    if (cleanCat && cleanCat !== 'all' && t.category !== cleanCat) return false;
    if (cleanQ) {
      const hay = `${t.id} ${t.name} ${t.category} ${t.archetype} ${t.badge} ${t.tagline}`.toLowerCase();
      if (!hay.includes(cleanQ)) return false;
    }
    return true;
  }).map((t) => ({
    id: t.id,
    name: t.name,
    category: t.category,
    archetype: t.archetype,
    badge: t.badge,
    tagline: t.tagline,
    dark: t.dark,
    isCustom: Boolean(t.isCustom),
    referenceImageUrl: t.referenceImageUrl || null,
    colors: t.colors,
    formats: ['story', 'feed'],
    thumbStoryUrl: `/api/templates/${t.id}/thumb.svg?format=story`,
    thumbFeedUrl: `/api/templates/${t.id}/thumb.svg?format=feed`,
    ...(format ? { activeFormat: format } : {})
  }));
}

/**
 * Recomienda categoría y plantillas óptimas según el análisis profundo de la marca.
 */
function recommendTemplatesForContext(text = '') {
  const low = String(text || '').toLowerCase();
  let category = 'energeticos';
  if (/gym|fitness|crossfit|sport|deport|entren|running|atleta|futbol|padel|yoga|pilates/.test(low)) category = 'sport';
  else if (/saas|startup|software|app|ia\b|inteligencia artificial|tech|tecnolog|automatiz|digital|plataforma|codigo|dev/.test(low)) category = 'startups';
  else if (/abogad|legal|contab|finanz|consultor|b2b|corporat|auditor|tributar|empresa|notar|asesor/.test(low)) category = 'corporativos';
  else if (/belleza|estétic|estetic|uñas|salon|salón|spa|skincare|makeup|peluquer|barber|pestañ|cejas/.test(low)) category = 'belleza';
  else if (/restaur|burger|pizza|sushi|café|cafe|comida|delivery|gastronom|panader|pastel|bar\b|cocina/.test(low)) category = 'gastronomia';
  else if (/tienda|ropa|moda|calzado|zapatill|ecommerce|e-commerce|shop|store|catálogo|catalogo|ofertas|envíos/.test(low)) category = 'ecommerce';
  else if (/clínic|clinic|dent|médic|medic|salud|kinesi|psicólog|nutric|doctor|farmac|veterin/.test(low)) category = 'salud';
  else if (/inmob|propiedad|departament|casa|arriendo|corredor|arquitect|construc|terreno|hipotec/.test(low)) category = 'inmobiliaria';
  else if (/curso|academia|clase|taller|webinar|bootcamp|colegio|universidad|diplomado|mentor|capacit/.test(low)) category = 'educacion';
  else if (/evento|fiesta|concert|música|musica|dj\b|festival|entrada|ticket|show|club|teatro/.test(low)) category = 'eventos';
  else if (/diseño|estudio|galer|minimal|fotograf|editorial|boutique|arte/.test(low)) category = 'minimalista';

  const catList = TEMPLATES.filter((t) => t.category === category);
  return {
    category,
    storyTemplateId: catList[0]?.id || 'energetic-trimix-3d',
    feedTemplateId: catList[1]?.id || catList[0]?.id || 'energetic-trimix-3d',
    recommendedIds: catList.map((t) => t.id)
  };
}

/**
 * Resuelve la plantilla real para cada pieza del lote (soporta ID fijo, 'auto' o 'mix:<categoria>').
 */
function resolveTemplateForSlot(brand, format = 'story', slotIndex = 0) {
  const chosen = format === 'feed'
    ? (brand.feedTemplateId || brand.templateId || '')
    : (brand.storyTemplateId || brand.templateId || '');

  if (chosen && chosen.startsWith('mix:')) {
    const cat = chosen.slice(4);
    const customPool = brand?.ownerId ? listCustomTemplates(brand.ownerId) : [];
    const pool = cat === 'mis-templates'
      ? customPool
      : (cat === 'all' ? [...customPool, ...TEMPLATES] : TEMPLATES.filter((t) => t.category === cat));
    if (pool.length) return pool[Math.abs(slotIndex) % pool.length];
  }

  if (chosen === 'auto') {
    const cat = brand.templateCategory || recommendTemplatesForContext(`${brand.name} ${brand.uniqueBadge} ${brand.deepProfile?.summary || ''}`).category;
    const pool = TEMPLATES.filter((t) => t.category === cat);
    if (pool.length) return pool[Math.abs(slotIndex + (format === 'feed' ? 1 : 0)) % pool.length];
  }

  const exact = getTemplateById(chosen, brand?.ownerId || null);
  if (exact) return exact;

  // Compatibilidad por defecto: mantiene Trimix 3D Pink / paleta clásica si no eligió otra plantilla
  if (brand.templateCategory) {
    const pool = TEMPLATES.filter((t) => t.category === brand.templateCategory);
    if (pool.length) return pool[Math.abs(slotIndex) % pool.length];
  }
  return getTemplateById('energetic-trimix-3d');
}

/**
 * Genera una miniatura SVG vectorial fiel al arquetipo y paleta de cada plantilla
 * (carga instantánea en galería web y móvil sin depender de capturas pesadas).
 */
function buildTemplateThumbnailSvg(tpl, format = 'story') {
  const t = typeof tpl === 'string' ? (getTemplateById(tpl) || TEMPLATES[0]) : (tpl || TEMPLATES[0]);
  const isStory = format !== 'feed';
  const W = 240;
  const H = isStory ? 380 : 300;
  const c = t.colors;
  const surf = c.surface.startsWith('rgba') ? (t.dark ? '#1f2335' : '#ffffff') : c.surface;
  const surf2 = c.surface2.startsWith('rgba') ? (t.dark ? '#282d44' : '#f1f5f9') : c.surface2;
  const bdr = c.border.startsWith('rgba') ? (t.dark ? '#475569' : '#cbd5e1') : c.border;

  let bodySvg = '';
  switch (t.archetype) {
    case 'bento_saas':
      bodySvg = `
        <rect x="18" y="22" width="70" height="14" rx="7" fill="${c.accent}" opacity="0.9"/>
        <rect x="18" y="48" width="165" height="20" rx="4" fill="${c.ink}"/>
        <rect x="18" y="74" width="128" height="18" rx="4" fill="${c.accent2}"/>
        <rect x="18" y="108" width="126" height="${isStory ? 96 : 76}" rx="12" fill="${surf}" stroke="${bdr}" stroke-width="1.5"/>
        <rect x="152" y="108" width="70" height="${isStory ? 96 : 76}" rx="12" fill="${c.accent}" opacity="0.22" stroke="${c.accent}" stroke-width="1.5"/>
        <rect x="18" y="${isStory ? 214 : 194}" width="204" height="${isStory ? 74 : 48}" rx="12" fill="${surf2}" stroke="${bdr}" stroke-width="1.5"/>
        <rect x="30" y="${isStory ? 232 : 206}" width="110" height="10" rx="3" fill="${c.ink}" opacity="0.85"/>
        <rect x="30" y="${isStory ? 250 : 222}" width="150" height="8" rx="3" fill="${c.muted}" opacity="0.65"/>
        <rect x="18" y="${H - 46}" width="204" height="28" rx="10" fill="${c.accent}"/>
      `;
      break;
    case 'kinetic_sport':
      bodySvg = `
        <polygon points="0,0 ${W},0 ${W},115 0,165" fill="${c.accent}" opacity="0.18"/>
        <polygon points="0,${H - 95} ${W},${H - 135} ${W},${H} 0,${H}" fill="${c.accent}" opacity="0.22"/>
        <rect x="18" y="24" width="82" height="16" rx="3" fill="${c.accent}" transform="skewX(-12)"/>
        <rect x="18" y="58" width="180" height="26" rx="3" fill="${c.ink}" transform="skewX(-8)"/>
        <rect x="18" y="92" width="145" height="24" rx="3" fill="${c.accent}" transform="skewX(-8)"/>
        <rect x="18" y="${isStory ? 148 : 132}" width="204" height="36" rx="6" fill="${surf}" stroke="${c.accent}" stroke-width="1.5"/>
        <rect x="18" y="${isStory ? 196 : 176}" width="204" height="36" rx="6" fill="${surf2}" stroke="${bdr}" stroke-width="1"/>
        ${isStory ? `<rect x="18" y="244" width="204" height="36" rx="6" fill="${surf}" stroke="${bdr}" stroke-width="1"/>` : ''}
        <rect x="18" y="${H - 48}" width="204" height="30" rx="5" fill="${c.accent}"/>
      `;
      break;
    case 'luxury_arch':
      bodySvg = `
        <path d="M24,110 A96,92 0 0,1 216,110 L216,${H - 22} L24,${H - 22} Z" fill="${surf}" stroke="${c.accent}" stroke-width="1.6"/>
        <circle cx="120" cy="60" r="14" fill="${c.accent}" opacity="0.22" stroke="${c.accent}" stroke-width="1.2"/>
        <rect x="52" y="92" width="136" height="18" rx="3" fill="${c.ink}"/>
        <rect x="68" y="118" width="104" height="14" rx="3" fill="${c.accent}"/>
        <line x1="78" y1="146" x2="162" y2="146" stroke="${c.accent}" stroke-width="1.4"/>
        <rect x="44" y="164" width="152" height="22" rx="6" fill="${surf2}"/>
        <rect x="44" y="194" width="152" height="22" rx="6" fill="${surf2}"/>
        ${isStory ? `<rect x="44" y="224" width="152" height="22" rx="6" fill="${surf2}"/>` : ''}
        <rect x="52" y="${H - 64}" width="136" height="26" rx="13" fill="${c.accent}"/>
      `;
      break;
    case 'brutalist_pop':
      bodySvg = `
        <rect x="22" y="24" width="90" height="20" rx="4" fill="${c.accent}" stroke="${c.ink}" stroke-width="2.5"/>
        <rect x="22" y="60" width="196" height="${isStory ? 86 : 68}" rx="8" fill="${surf}" stroke="${c.ink}" stroke-width="3"/>
        <rect x="18" y="56" width="196" height="${isStory ? 86 : 68}" rx="8" fill="${surf}" stroke="${c.ink}" stroke-width="3"/>
        <rect x="30" y="70" width="150" height="20" rx="3" fill="${c.ink}"/>
        <rect x="30" y="96" width="120" height="18" rx="3" fill="${c.accent}"/>
        <rect x="22" y="${isStory ? 168 : 144}" width="196" height="${isStory ? 92 : 68}" rx="8" fill="${surf2}" stroke="${c.ink}" stroke-width="3"/>
        <rect x="34" y="${isStory ? 184 : 158}" width="140" height="12" rx="2" fill="${c.ink}"/>
        <rect x="34" y="${isStory ? 206 : 178}" width="166" height="10" rx="2" fill="${c.muted}"/>
        <rect x="22" y="${H - 52}" width="196" height="32" rx="6" fill="${c.ink}"/>
      `;
      break;
    case 'glass_neon':
      bodySvg = `
        <circle cx="195" cy="60" r="72" fill="${c.accent}" opacity="0.34"/>
        <circle cx="42" cy="${H - 60}" r="76" fill="${c.accent2}" opacity="0.28"/>
        <rect x="18" y="22" width="76" height="14" rx="7" fill="${c.accent}"/>
        <rect x="18" y="50" width="176" height="22" rx="4" fill="${c.ink}"/>
        <rect x="18" y="78" width="142" height="18" rx="4" fill="${c.accent2}"/>
        <rect x="18" y="114" width="204" height="${isStory ? 156 : 108}" rx="16" fill="${surf}" stroke="${c.accent}" stroke-width="1.5" opacity="0.92"/>
        <rect x="32" y="132" width="150" height="14" rx="4" fill="${c.ink}" opacity="0.88"/>
        <rect x="32" y="156" width="174" height="12" rx="4" fill="${c.muted}" opacity="0.6"/>
        <rect x="32" y="180" width="136" height="12" rx="4" fill="${c.accent2}" opacity="0.8"/>
        <rect x="18" y="${H - 48}" width="204" height="30" rx="15" fill="${c.accent}"/>
      `;
      break;
    case 'editorial_swiss':
      bodySvg = `
        <line x1="18" y1="42" x2="222" y2="42" stroke="${bdr}" stroke-width="1.5"/>
        <rect x="18" y="20" width="60" height="12" rx="2" fill="${c.accent}"/>
        <rect x="170" y="20" width="52" height="12" rx="2" fill="${c.muted}" opacity="0.5"/>
        <rect x="18" y="56" width="184" height="24" rx="2" fill="${c.ink}"/>
        <rect x="18" y="88" width="146" height="22" rx="2" fill="${c.accent}"/>
        <line x1="18" y1="126" x2="222" y2="126" stroke="${bdr}" stroke-width="1.5"/>
        <line x1="94" y1="126" x2="94" y2="${H - 58}" stroke="${bdr}" stroke-width="1.5"/>
        <rect x="18" y="142" width="62" height="44" rx="4" fill="${c.accent}" opacity="0.2"/>
        <rect x="108" y="142" width="110" height="12" rx="2" fill="${c.ink}"/>
        <rect x="108" y="162" width="96" height="9" rx="2" fill="${c.muted}"/>
        <rect x="108" y="186" width="110" height="12" rx="2" fill="${c.ink}"/>
        <rect x="108" y="206" width="88" height="9" rx="2" fill="${c.muted}"/>
        <rect x="18" y="${H - 44}" width="204" height="26" rx="4" fill="${c.accent}"/>
      `;
      break;
    case 'ticket_vip':
      bodySvg = `
        <rect x="18" y="22" width="204" height="${H - 44}" rx="16" fill="${surf}" stroke="${c.accent}" stroke-width="2"/>
        <circle cx="18" cy="${Math.round(H * 0.62)}" r="12" fill="${c.bg}"/>
        <circle cx="222" cy="${Math.round(H * 0.62)}" r="12" fill="${c.bg}"/>
        <line x1="34" y1="${Math.round(H * 0.62)}" x2="206" y2="${Math.round(H * 0.62)}" stroke="${bdr}" stroke-width="2" stroke-dasharray="5 5"/>
        <rect x="34" y="40" width="84" height="16" rx="8" fill="${c.accent}"/>
        <rect x="34" y="70" width="166" height="22" rx="4" fill="${c.ink}"/>
        <rect x="34" y="100" width="132" height="18" rx="4" fill="${c.accent2}"/>
        <rect x="34" y="${Math.round(H * 0.62) + 22}" width="172" height="26" rx="8" fill="${c.accent}"/>
      `;
      break;
    case 'magazine_cover':
      bodySvg = `
        <rect x="18" y="18" width="204" height="28" rx="3" fill="${c.ink}"/>
        <line x1="18" y1="54" x2="222" y2="54" stroke="${c.accent}" stroke-width="2.5"/>
        <rect x="18" y="70" width="170" height="26" rx="3" fill="${c.ink}"/>
        <rect x="18" y="104" width="150" height="24" rx="3" fill="${c.accent}"/>
        <rect x="18" y="${isStory ? 156 : 144}" width="204" height="${isStory ? 120 : 86}" rx="10" fill="${surf}" stroke="${bdr}" stroke-width="1.5"/>
        <rect x="32" y="${isStory ? 174 : 160}" width="120" height="12" rx="3" fill="${c.accent}"/>
        <rect x="32" y="${isStory ? 196 : 182}" width="166" height="10" rx="3" fill="${c.muted}"/>
        <rect x="18" y="${H - 46}" width="204" height="28" rx="4" fill="${c.accent}"/>
      `;
      break;
    case 'split_showcase':
      bodySvg = `
        <rect x="0" y="0" width="${W}" height="${Math.round(H * 0.44)}" fill="${c.bg2}"/>
        <rect x="18" y="24" width="74" height="14" rx="7" fill="${c.accent}"/>
        <rect x="18" y="50" width="178" height="22" rx="4" fill="#ffffff"/>
        <rect x="18" y="78" width="138" height="18" rx="4" fill="${c.accent}"/>
        <rect x="18" y="${Math.round(H * 0.44) + 16}" width="204" height="34" rx="8" fill="${surf}" stroke="${bdr}" stroke-width="1.2"/>
        <rect x="18" y="${Math.round(H * 0.44) + 58}" width="204" height="34" rx="8" fill="${surf}" stroke="${bdr}" stroke-width="1.2"/>
        <rect x="18" y="${H - 46}" width="204" height="28" rx="8" fill="${c.accent}"/>
      `;
      break;
    case 'kpi_executive':
      bodySvg = `
        <rect x="18" y="22" width="84" height="14" rx="4" fill="${c.accent}"/>
        <rect x="18" y="48" width="182" height="20" rx="3" fill="${c.ink}"/>
        <rect x="18" y="74" width="142" height="16" rx="3" fill="${c.accent}"/>
        <rect x="18" y="106" width="62" height="58" rx="10" fill="${surf}" stroke="${bdr}" stroke-width="1.2"/>
        <rect x="89" y="106" width="62" height="58" rx="10" fill="${surf}" stroke="${bdr}" stroke-width="1.2"/>
        <rect x="160" y="106" width="62" height="58" rx="10" fill="${surf}" stroke="${bdr}" stroke-width="1.2"/>
        <rect x="18" y="178" width="204" height="${isStory ? 110 : 58}" rx="10" fill="${surf2}" stroke="${bdr}" stroke-width="1.2"/>
        <rect x="18" y="${H - 44}" width="204" height="26" rx="8" fill="${c.accent}"/>
      `;
      break;
    case 'minimal_clean':
      bodySvg = `
        <circle cx="30" cy="30" r="10" fill="${c.accent}"/>
        <rect x="48" y="24" width="76" height="12" rx="3" fill="${c.ink}" opacity="0.7"/>
        <rect x="18" y="64" width="176" height="22" rx="4" fill="${c.ink}"/>
        <rect x="18" y="94" width="142" height="18" rx="4" fill="${c.accent}"/>
        <line x1="18" y1="130" x2="88" y2="130" stroke="${c.accent}" stroke-width="3"/>
        <rect x="18" y="148" width="204" height="${isStory ? 130 : 80}" rx="14" fill="${surf}" stroke="${bdr}" stroke-width="1.2"/>
        <rect x="18" y="${H - 46}" width="142" height="26" rx="13" fill="${c.accent}"/>
      `;
      break;
    default: // social_proof_3d
      bodySvg = `
        <circle cx="212" cy="32" r="46" fill="${c.accent}" opacity="0.22"/>
        <rect x="18" y="22" width="84" height="16" rx="8" fill="${surf2}" stroke="${c.accent}" stroke-width="1"/>
        <rect x="18" y="50" width="166" height="20" rx="4" fill="${c.ink}"/>
        <rect x="18" y="76" width="136" height="18" rx="4" fill="${c.accent}"/>
        <rect x="18" y="112" width="194" height="36" rx="12" fill="${surf}" stroke="${bdr}" stroke-width="1.4"/>
        <circle cx="206" cy="112" r="9" fill="#ef4444"/>
        <rect x="28" y="160" width="194" height="36" rx="12" fill="${surf}" stroke="${c.accent}" stroke-width="1.4"/>
        <circle cx="216" cy="160" r="9" fill="#22c55e"/>
        <rect x="18" y="${isStory ? 214 : 206}" width="204" height="${isStory ? 88 : 42}" rx="12" fill="${surf2}" stroke="${bdr}" stroke-width="1.2"/>
        <rect x="18" y="${H - 44}" width="204" height="26" rx="10" fill="${c.accent}"/>
      `;
      break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c.bg}"/>
        <stop offset="100%" stop-color="${c.bg2}"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${bodySvg}
  </svg>`;
}

module.exports = {
  TEMPLATE_CATEGORIES,
  ARCHETYPES,
  TEMPLATES,
  getTemplateById,
  listCategories,
  listTemplates,
  recommendTemplatesForContext,
  resolveTemplateForSlot,
  buildTemplateThumbnailSvg
};
