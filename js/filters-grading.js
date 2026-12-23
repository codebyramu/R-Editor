/**
 * Complete Color Filters catalog (112 filters across 7 categories), Filter Sets,
 * Custom .cube 3D LUT parser & evaluator, and Basic/Advanced Color Grading pipeline.
 */

export const FILTER_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'retro', label: 'Retro' },
  { id: 'natural', label: 'Natural' },
  { id: 'mood', label: 'Mood' },
  { id: 'bw', label: 'B&W' },
  { id: 'duotone', label: 'Duotone' },
  { id: 'overlay', label: 'Overlays' },
];

const flt = (id, label, category, extra = {}) => ({ id, label, category, ...extra });

export const FILTERS = [
  { id: 'none', label: 'None', category: 'all', css: '' },

  // Cinematic (18)
  flt('cinematic', 'Cinematic', 'cinematic', { css: 'contrast(118%) saturate(92%) brightness(97%)' }),
  flt('orangeTeal', 'Orange and Teal', 'cinematic', { duotone: ['#0d5c63', '#ff8c42'], mix: 0.48 }),
  flt('filmic', 'Filmic', 'cinematic', { css: 'contrast(116%) saturate(90%) sepia(14%)' }),
  flt('film35mm', '35mm', 'cinematic', { css: 'contrast(118%) saturate(92%) sepia(16%) brightness(98%)' }),
  flt('film16mm', '16mm', 'cinematic', { css: 'contrast(124%) saturate(84%) sepia(22%) brightness(95%)' }),
  flt('cineWarm', 'Cinematic Warm', 'cinematic', { css: 'contrast(116%) sepia(24%) saturate(112%)' }),
  flt('cineCool', 'Cinematic Cool', 'cinematic', { css: 'contrast(116%) saturate(95%) hue-rotate(14deg)' }),
  flt('hollywood', 'Hollywood', 'cinematic', { css: 'contrast(128%) saturate(114%) brightness(102%)' }),
  flt('blockbuster', 'Blockbuster', 'cinematic', { duotone: ['#103b54', '#f29e4c'], mix: 0.42, css: 'contrast(122%)' }),
  flt('noir', 'Noir', 'cinematic', { css: 'grayscale(100%) contrast(155%) brightness(88%)' }),
  flt('moody', 'Moody', 'cinematic', { css: 'contrast(126%) saturate(72%) brightness(88%)' }),
  flt('darkCine', 'Dark Cinematic', 'cinematic', { css: 'contrast(132%) saturate(82%) brightness(82%)' }),
  flt('fadedFilm', 'Faded Film', 'cinematic', { css: 'contrast(86%) brightness(108%) saturate(85%) sepia(12%)' }),
  flt('matteFilm', 'Matte Film', 'cinematic', { css: 'contrast(82%) brightness(106%) saturate(90%)' }),
  flt('highContrast', 'High Contrast', 'cinematic', { css: 'contrast(152%) saturate(112%)' }),
  flt('lowContrast', 'Low Contrast', 'cinematic', { css: 'contrast(74%) brightness(104%)' }),
  flt('bleachBypass', 'Bleach Bypass', 'cinematic', { css: 'contrast(148%) saturate(52%) brightness(98%)' }),
  flt('vintageCinema', 'Vintage Cinema', 'cinematic', { css: 'sepia(36%) contrast(118%) saturate(85%)' }),
  flt('auraSigma', 'Aura / Sigma Hard', 'cinematic', { duotone: ['#09131d', '#9dc6de'], mix: 0.34, css: 'contrast(145%) saturate(80%) brightness(93%)' }),
  flt('topazLux', 'Topaz / AE Polish', 'cinematic', { css: 'contrast(120%) saturate(118%) brightness(104%)' }),
  flt('analogHorror', 'Analog Horror', 'cinematic', { tint: 'rgba(130, 6, 16, 0.24)', css: 'contrast(165%) saturate(55%) brightness(78%)' }),
  flt('phonkCrimson', 'Phonk Crimson', 'cinematic', { duotone: ['#0d0614', '#e53955'], mix: 0.44, css: 'contrast(142%)' }),

  // Retro (12)
  flt('retro', 'Retro', 'retro', { css: 'sepia(35%) contrast(115%) saturate(88%) brightness(96%)' }),
  flt('vintage', 'Vintage', 'retro', { css: 'sepia(42%) contrast(104%) brightness(98%) saturate(86%)' }),
  flt('vhsFilter', 'VHS', 'retro', { css: 'contrast(125%) saturate(135%) hue-rotate(-8deg)' }),
  flt('y1970s', '1970s', 'retro', { css: 'sepia(48%) saturate(126%) contrast(106%) brightness(102%)' }),
  flt('y1980s', '1980s', 'retro', { tint: 'rgba(218, 66, 198, 0.16)', css: 'contrast(120%) saturate(140%)' }),
  flt('y1990s', '1990s', 'retro', { css: 'contrast(112%) saturate(92%) brightness(104%)' }),
  flt('oldWestern', 'Old Western', 'retro', { css: 'sepia(74%) contrast(122%) brightness(94%)' }),
  flt('sepia', 'Sepia', 'retro', { css: 'sepia(88%)' }),
  flt('polaroid', 'Polaroid', 'retro', { tint: 'rgba(255, 240, 200, 0.14)', css: 'contrast(108%) saturate(114%) brightness(105%)' }),
  flt('retroFilm', 'Retro Film', 'retro', { css: 'sepia(28%) contrast(120%) saturate(95%)' }),
  flt('fadedVintage', 'Faded Vintage', 'retro', { css: 'sepia(38%) contrast(84%) brightness(108%)' }),
  flt('disposableCam', 'Disposable Camera', 'retro', { tint: 'rgba(65, 190, 115, 0.12)', css: 'contrast(124%) saturate(118%)' }),

  // Natural & Seasonal (23)
  flt('goldenHour', 'Golden Hour', 'natural', { css: 'sepia(32%) saturate(142%) brightness(106%)' }),
  flt('golden', 'Golden', 'natural', { css: 'sepia(42%) saturate(148%) brightness(105%)' }),
  flt('sunrise', 'Sunrise', 'natural', { tint: 'rgba(255, 138, 76, 0.22)', css: 'saturate(132%) brightness(105%)' }),
  flt('sunset', 'Sunset', 'natural', { tint: 'rgba(255, 92, 68, 0.22)', css: 'contrast(114%) saturate(136%)' }),
  flt('winterSunset', 'Winter Sunset', 'natural', { tint: 'rgba(214, 96, 152, 0.24)', css: 'contrast(115%) brightness(102%)' }),
  flt('fall', 'Fall', 'natural', { css: 'sepia(28%) saturate(135%) hue-rotate(-10deg)' }),
  flt('winter', 'Winter', 'natural', { css: 'brightness(106%) saturate(78%) hue-rotate(15deg) contrast(112%)' }),
  flt('summer', 'Summer', 'natural', { css: 'brightness(108%) saturate(144%) contrast(108%)' }),
  flt('spring', 'Spring', 'natural', { css: 'brightness(107%) saturate(128%) hue-rotate(-4deg)' }),
  flt('warmCoastline', 'Warm Coastline', 'natural', { css: 'sepia(20%) saturate(128%) brightness(106%)' }),
  flt('coolCoastline', 'Cool Coastline', 'natural', { css: 'saturate(116%) hue-rotate(18deg) brightness(104%)' }),
  flt('warmCountryside', 'Warm Countryside', 'natural', { css: 'sepia(24%) saturate(122%) contrast(106%)' }),
  flt('coolCountryside', 'Cool Countryside', 'natural', { css: 'saturate(96%) hue-rotate(12deg) contrast(108%)' }),
  flt('scenery', 'Scenery', 'natural', { css: 'contrast(116%) saturate(138%) brightness(103%)' }),
  flt('portrait', 'Portrait', 'natural', { css: 'contrast(106%) saturate(108%) brightness(104%)' }),
  flt('indoors', 'Indoors', 'natural', { css: 'brightness(112%) contrast(108%) saturate(106%)' }),
  flt('outdoors', 'Outdoors', 'natural', { css: 'contrast(114%) saturate(126%) brightness(102%)' }),
  flt('tropical', 'Tropical', 'natural', { css: 'saturate(156%) contrast(112%) brightness(105%)' }),
  flt('forest', 'Forest', 'natural', { tint: 'rgba(34, 139, 84, 0.16)', css: 'contrast(114%) saturate(118%)' }),
  flt('desert', 'Desert', 'natural', { css: 'sepia(34%) saturate(136%) contrast(116%)' }),
  flt('ocean', 'Ocean', 'natural', { tint: 'rgba(0, 148, 216, 0.2)', css: 'contrast(112%) saturate(122%)' }),
  flt('rainyDay', 'Rainy Day', 'natural', { tint: 'rgba(72, 110, 155, 0.2)', css: 'saturate(74%) contrast(108%)' }),
  flt('cloudyDay', 'Cloudy Day', 'natural', { css: 'saturate(82%) contrast(94%) brightness(103%)' }),

  // Color & Mood (25)
  flt('boldBlue', 'Bold and Blue', 'mood', { css: 'contrast(124%) saturate(118%) hue-rotate(-14deg)' }),
  flt('vibrantVlogger', 'Vibrant Vlogger', 'mood', { css: 'contrast(114%) saturate(155%) brightness(105%)' }),
  flt('purpleUndertone', 'Purple Undertone', 'mood', { tint: 'rgba(130, 56, 220, 0.24)', css: 'contrast(112%)' }),
  flt('dreamscape', 'Dreamscape', 'mood', { css: 'brightness(110%) saturate(126%) contrast(94%) blur(0.6px)' }),
  flt('warmToneFilm', 'Warm Tone Film', 'mood', { css: 'sepia(26%) contrast(114%) saturate(108%)' }),
  flt('coolTone', 'Cool Tone', 'mood', { tint: 'rgba(58, 134, 255, 0.2)', css: 'contrast(110%) saturate(95%)' }),
  flt('pastelDreams', 'Pastel Dreams', 'mood', { css: 'brightness(114%) saturate(85%) contrast(90%)', tint: 'rgba(236, 180, 255, 0.2)' }),
  flt('increased', 'Increased Saturation', 'mood', { css: 'contrast(120%) saturate(165%) brightness(104%)' }),
  flt('muted', 'Muted', 'mood', { css: 'saturate(58%) contrast(96%) brightness(102%)' }),
  flt('gloomy', 'Gloomy', 'mood', { css: 'grayscale(65%) contrast(138%) brightness(84%)' }),
  flt('deepFried', 'Deep Fried', 'mood', { css: 'contrast(210%) saturate(260%) brightness(108%)' }),
  flt('euphoric', 'Euphoric', 'mood', { tint: 'rgba(84, 107, 255, 0.28)', css: 'contrast(130%) saturate(145%)' }),
  flt('neonNight', 'Neon Night', 'mood', { tint: 'rgba(180, 40, 255, 0.24)', css: 'contrast(136%) saturate(165%)' }),
  flt('nightCity', 'Night City', 'mood', { tint: 'rgba(20, 90, 210, 0.24)', css: 'contrast(128%) brightness(92%)' }),
  flt('horrorGreen', 'Horror Green', 'mood', { tint: 'rgba(28, 135, 58, 0.3)', css: 'contrast(138%) saturate(75%)' }),
  flt('coldBlue', 'Cold Blue', 'mood', { tint: 'rgba(42, 132, 238, 0.26)', css: 'saturate(85%) contrast(114%)' }),
  flt('warmOrange', 'Warm Orange', 'mood', { tint: 'rgba(240, 118, 28, 0.25)', css: 'saturate(124%) contrast(110%)' }),
  flt('dreamGlow', 'Dream Glow', 'mood', { css: 'brightness(112%) contrast(92%) saturate(118%) blur(0.8px)' }),
  flt('softPastel', 'Soft Pastel', 'mood', { css: 'brightness(112%) saturate(82%) contrast(88%)' }),
  flt('desaturated', 'Desaturated', 'mood', { css: 'saturate(36%)' }),
  flt('vibrant', 'Vibrant', 'mood', { css: 'saturate(150%) contrast(114%)' }),
  flt('fade', 'Fade', 'mood', { css: 'contrast(78%) brightness(108%)' }),
  flt('emerald', 'Emerald', 'mood', { tint: 'rgba(16, 165, 118, 0.22)', css: 'contrast(114%) saturate(122%)' }),
  flt('lavender', 'Lavender', 'mood', { tint: 'rgba(176, 136, 255, 0.24)', css: 'brightness(104%)' }),
  flt('cyberpunk', 'Cyberpunk', 'mood', { duotone: ['#14083a', '#ff3ec8'], mix: 0.45, css: 'contrast(132%) saturate(165%)' }),

  // Black & White (10)
  flt('bw1', 'Black and White 1', 'bw', { css: 'grayscale(100%) contrast(120%)' }),
  flt('bw2', 'Black and White 2', 'bw', { css: 'grayscale(100%) contrast(150%) brightness(98%)' }),
  flt('softBw', 'Soft B&W', 'bw', { css: 'grayscale(100%) contrast(92%) brightness(108%)' }),
  flt('mutedBw', 'Muted B&W', 'bw', { css: 'grayscale(100%) contrast(86%) brightness(102%)' }),
  flt('highContrastBw', 'High Contrast B&W', 'bw', { css: 'grayscale(100%) contrast(185%)' }),
  flt('lowContrastBw', 'Low Contrast B&W', 'bw', { css: 'grayscale(100%) contrast(75%) brightness(106%)' }),
  flt('vintageBw', 'Vintage B&W', 'bw', { css: 'grayscale(100%) sepia(22%) contrast(114%)' }),
  flt('silverTone', 'Silver Tone', 'bw', { css: 'grayscale(100%) contrast(132%) brightness(104%)' }),
  flt('darkMonochrome', 'Dark Monochrome', 'bw', { css: 'grayscale(100%) contrast(140%) brightness(82%)' }),
  flt('fadedMonochrome', 'Faded Monochrome', 'bw', { css: 'grayscale(100%) contrast(78%) brightness(110%)' }),

  // Duotone (11)
  flt('yellowOrangeDuo', 'Yellow and Orange', 'duotone', { duotone: ['#a83800', '#ffd026'], mix: 0.92 }),
  flt('pinkPurpleDuo', 'Pink and Purple', 'duotone', { duotone: ['#3e008d', '#ff5ec4'], mix: 0.92 }),
  flt('bluePinkDuo', 'Blue and Pink', 'duotone', { duotone: ['#1e1965', '#e560ff'], mix: 0.92 }),
  flt('greenBlueDuo', 'Green and Blue', 'duotone', { duotone: ['#003875', '#2ae88a'], mix: 0.92 }),
  flt('redBlackDuo', 'Red and Black', 'duotone', { duotone: ['#090911', '#e44f5b'], mix: 0.92 }),
  flt('orangeBlackDuo', 'Orange and Black', 'duotone', { duotone: ['#090911', '#ff8c00'], mix: 0.92 }),
  flt('purpleBlackDuo', 'Purple and Black', 'duotone', { duotone: ['#090911', '#974cff'], mix: 0.92 }),
  flt('cyanMagentaDuo', 'Cyan and Magenta', 'duotone', { duotone: ['#005e92', '#fa5eaf'], mix: 0.92 }),
  flt('blueWhiteDuo', 'Blue and White', 'duotone', { duotone: ['#1a2d78', '#f5f5fa'], mix: 0.92 }),
  flt('goldBlackDuo', 'Gold and Black', 'duotone', { duotone: ['#090911', '#ffd026'], mix: 0.92 }),
  flt('customDuotone', 'Custom Duotone', 'duotone', { duotone: ['#1a0b38', '#e560ff'], mix: 0.9, customDuo: true }),

  // Color Overlays (13)
  flt('whiteOverlay', 'White', 'overlay', { tint: 'rgba(255, 255, 255, 0.38)' }),
  flt('blackOverlay', 'Black', 'overlay', { tint: 'rgba(0, 0, 0, 0.45)' }),
  flt('yellowOverlay', 'Yellow', 'overlay', { tint: 'rgba(243, 195, 1, 0.42)' }),
  flt('orangeOverlay', 'Orange', 'overlay', { tint: 'rgba(235, 118, 22, 0.42)' }),
  flt('redOverlay', 'Red', 'overlay', { tint: 'rgba(220, 48, 62, 0.44)' }),
  flt('pinkOverlay', 'Pink', 'overlay', { tint: 'rgba(233, 72, 154, 0.44)' }),
  flt('purpleOverlay', 'Purple', 'overlay', { tint: 'rgba(137, 47, 255, 0.44)' }),
  flt('blueOverlay', 'Blue', 'overlay', { tint: 'rgba(47, 110, 240, 0.44)' }),
  flt('turquoiseOverlay', 'Turquoise', 'overlay', { tint: 'rgba(0, 188, 212, 0.44)' }),
  flt('greenOverlay', 'Green', 'overlay', { tint: 'rgba(46, 172, 118, 0.44)' }),
  flt('cyanOverlay', 'Cyan', 'overlay', { tint: 'rgba(0, 215, 255, 0.4)' }),
  flt('customColorOverlay', 'Custom Color', 'overlay', { customOverlay: true }),
  flt('gradientOverlay', 'Gradient Overlay', 'overlay', { gradientOverlay: true }),
];

export const FILTER_SETS = [
  { id: 'glowIntensity', label: 'Glow Intensity', apply: (c) => ({ ...c, effectPreset: 'glow', effectIntensity: 85, exposure: 112, contrast: 118 }) },
  { id: 'obscureBlur', label: 'Obscure With Blur', apply: (c) => ({ ...c, effectPreset: 'blur', effectIntensity: 110, filterPreset: 'muted' }) },
  { id: 'obscureMosaic', label: 'Obscure With Mosaic', apply: (c) => ({ ...c, effectPreset: 'mosaic', effectIntensity: 95 }) },
  { id: 'softFocus', label: 'Soft Focus', apply: (c) => ({ ...c, effectPreset: 'diffusion', effectIntensity: 70, filterPreset: 'dreamscape' }) },
  { id: 'textGradientBg', label: 'Text With Gradient Background', apply: (c) => ({ ...c, filterPreset: 'gradientOverlay', effectPreset: 'vignette' }) },
];

export const FILTER_MAP = Object.fromEntries(FILTERS.map((f) => [f.id, f]));

/**
 * Parses an Adobe .cube 3D LUT file into a compact { size, data } lookup object.
 */
export function parseCubeLut(cubeText) {
  const lines = cubeText.split(/\r?\n/);
  let size = 0;
  let title = 'Custom LUT';
  const values = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('TITLE')) {
      title = line.replace(/^TITLE\s+"?([^"]*)"?/, '$1') || title;
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      size = parseInt(line.split(/\s+/)[1], 10) || 0;
      continue;
    }
    if (/^[A-Z_]+/.test(line)) continue;
    const parts = line.split(/\s+/).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every((n) => Number.isFinite(n))) {
      values.push(parts[0], parts[1], parts[2]);
    }
  }
  if (!size || values.length < size * size * size * 3) {
    throw new Error('Invalid or unsupported .cube 3D LUT file.');
  }
  return { title, size, data: values };
}

export function applyLutToPixels(data, lut) {
  const { size, data: table } = lut;
  const maxIdx = size - 1;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = Math.round((data[i] / 255) * maxIdx);
    const g = Math.round((data[i + 1] / 255) * maxIdx);
    const b = Math.round((data[i + 2] / 255) * maxIdx);
    const idx = ((b * size * size) + (g * size) + r) * 3;
    data[i] = Math.max(0, Math.min(255, Math.round(table[idx] * 255)));
    data[i + 1] = Math.max(0, Math.min(255, Math.round(table[idx + 1] * 255)));
    data[i + 2] = Math.max(0, Math.min(255, Math.round(table[idx + 2] * 255)));
  }
}

function hexTintOffset(hex = '#808080', strength = 0.65) {
  const c = hex.replace('#', '');
  if (c.length !== 6) return [0, 0, 0];
  return [
    (parseInt(c.slice(0, 2), 16) - 128) * strength,
    (parseInt(c.slice(2, 4), 16) - 128) * strength,
    (parseInt(c.slice(4, 6), 16) - 128) * strength,
  ];
}

export function applyAdvancedColorPixels(data, clip) {
  const g = clip.grading ? { ...clip, ...clip.grading } : clip;
  const gammaRaw = g.gamma ?? 100;
  const gamma = Math.max(0.2, Math.min(3, gammaRaw > 10 ? gammaRaw / 100 : gammaRaw));
  const gain = (g.gain ?? 100) / 100;
  const offset = (g.offset ?? 0) * 2.55;
  const vibrance = (g.vibrance ?? 0) / 100;
  const highlights = (g.highlights ?? 0) * 1.4;
  const shadows = (g.shadows ?? 0) * 1.4;
  const whites = (g.whites ?? 0) * 1.2;
  const blacks = (g.blacks ?? 0) * 1.2;
  const tint = g.tint ?? 0;
  const rMul = (g.rgbR ?? 100) / 100;
  const gMul = (g.rgbG ?? 100) / 100;
  const bMul = (g.rgbB ?? 100) / 100;
  const hslLight = (g.hslLightness ?? 0) * 2.2;
  const curveMid = (g.curveMid ?? 0) * 1.1;
  const [liftR, liftG, liftB] = g.wheelLift ? hexTintOffset(g.wheelLift, 0.5) : [0, 0, 0];
  const [gamR, gamG, gamB] = g.wheelGamma ? hexTintOffset(g.wheelGamma, 0.5) : [0, 0, 0];
  const [gainR, gainG, gainB] = g.wheelGain ? hexTintOffset(g.wheelGain, 0.5) : [0, 0, 0];
  const invGamma = 1 / gamma;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let r = data[i] * rMul;
    let gr = data[i + 1] * gMul + tint * 0.6;
    let b = data[i + 2] * bMul - tint * 0.4;

    const l = (0.299 * r + 0.587 * gr + 0.114 * b) / 255;
    if (l > 0.65) { r += highlights + whites + gainR; gr += highlights + whites + gainG; b += highlights + whites + gainB; }
    else if (l < 0.35) { r += shadows - blacks + liftR; gr += shadows - blacks + liftG; b += shadows - blacks + liftB; }
    else { r += curveMid + gamR; gr += curveMid + gamG; b += curveMid + gamB; }

    if (hslLight !== 0) { r += hslLight; gr += hslLight; b += hslLight; }

    if (vibrance !== 0) {
      const mx = Math.max(r, gr, b);
      const avg = (r + gr + b) / 3;
      const amt = ((Math.abs(mx - avg) * 2) / 255) * -vibrance;
      r += (mx - r) * amt;
      gr += (mx - gr) * amt;
      b += (mx - b) * amt;
    }

    r = Math.pow(Math.max(0, Math.min(1, (r * gain + offset) / 255)), invGamma) * 255;
    gr = Math.pow(Math.max(0, Math.min(1, (gr * gain + offset) / 255)), invGamma) * 255;
    b = Math.pow(Math.max(0, Math.min(1, (b * gain + offset) / 255)), invGamma) * 255;

    data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    data[i + 1] = gr < 0 ? 0 : gr > 255 ? 255 : gr;
    data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }
}

export function hasAdvancedGrading(clip) {
  const g = clip.grading ? { ...clip, ...clip.grading } : clip;
  if (!g) return false;
  const gammaNorm = (g.gamma ?? 100) > 10 ? (g.gamma ?? 100) / 100 : (g.gamma ?? 1);
  return (
    Math.abs(gammaNorm - 1) > 0.02 || (g.gain ?? 100) !== 100 || (g.offset ?? 0) !== 0 ||
    (g.vibrance ?? 0) !== 0 || (g.highlights ?? 0) !== 0 || (g.shadows ?? 0) !== 0 ||
    (g.whites ?? 0) !== 0 || (g.blacks ?? 0) !== 0 || (g.tint ?? 0) !== 0 ||
    (g.rgbR ?? 100) !== 100 || (g.rgbG ?? 100) !== 100 || (g.rgbB ?? 100) !== 100 ||
    (g.hslLightness ?? 0) !== 0 || (g.curveMid ?? 0) !== 0 ||
    Boolean(g.wheelLift && g.wheelLift !== '#808080') ||
    Boolean(g.wheelGamma && g.wheelGamma !== '#808080') ||
    Boolean(g.wheelGain && g.wheelGain !== '#808080')
  );
}
