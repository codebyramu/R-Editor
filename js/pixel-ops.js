/**
 * Reusable pixel-buffer kernels for convolutions, UV-warp distortions,
 * color/stylization transforms, glitch slicing, and chroma/luma keying.
 */

const workBuffers = [];

function createCanvas2d(w = 1, h = 1) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return new OffscreenCanvas(w, h);
}

function getWorkBuffer(w, h, sourceEl) {
  let buffer = workBuffers.find((item) => item.canvas !== sourceEl);
  if (!buffer) {
    const canvas = createCanvas2d(w, h);
    buffer = { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) };
    workBuffers.push(buffer);
  }
  if (buffer.canvas.width !== w || buffer.canvas.height !== h) {
    buffer.canvas.width = w;
    buffer.canvas.height = h;
  }
  return buffer;
}

export function hexToRgb(hex = '#00b140') {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

export function runPixelPass(sourceEl, w, h, passFn, maxDim = 480) {
  const scale = Math.min(1, maxDim / Math.max(1, w, h));
  const bw = Math.max(24, Math.round(w * scale));
  const bh = Math.max(24, Math.round(h * scale));
  const { canvas, ctx } = getWorkBuffer(bw, bh, sourceEl);
  ctx.clearRect(0, 0, bw, bh);
  ctx.drawImage(sourceEl, 0, 0, bw, bh);
  const imgData = ctx.getImageData(0, 0, bw, bh);
  passFn(imgData.data, bw, bh);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function applyConvolution3x3(data, w, h, kernel, bias = 0, mix = 1, mode = 'replace', tintRgb = null) {
  const src = new Uint8ClampedArray(data);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      let r = bias, g = bias, b = bias;
      let ki = 0;
      for (let ky = -1; ky <= 1; ky += 1) {
        for (let kx = -1; kx <= 1; kx += 1) {
          const k = kernel[ki++];
          const sIdx = ((y + ky) * w + (x + kx)) * 4;
          r += src[sIdx] * k;
          g += src[sIdx + 1] * k;
          b += src[sIdx + 2] * k;
        }
      }
      const dIdx = (y * w + x) * 4;
      if (mode === 'edgeNeon') {
        const mag = clamp255((Math.abs(r) + Math.abs(g) + Math.abs(b)) * 0.45);
        data[dIdx] = clamp255(src[dIdx] * 0.35 + mag * 0.55);
        data[dIdx + 1] = clamp255(src[dIdx + 1] * 0.35 + mag * 0.25);
        data[dIdx + 2] = clamp255(src[dIdx + 2] * 0.35 + mag * 1.1);
      } else if (mode === 'edgeAlphaOnly') {
        const edgeStrength = (Math.abs(r) + Math.abs(g) + Math.abs(b)) * 0.5;
        const rgb = tintRgb || [151, 76, 255];
        if (edgeStrength < 32) {
          data[dIdx + 3] = 0;
        } else {
          const norm = Math.min(1, (edgeStrength - 32) / 140);
          const hot = Math.max(0, norm - 0.55) * 180;
          data[dIdx] = clamp255(rgb[0] * norm + hot);
          data[dIdx + 1] = clamp255(rgb[1] * norm + hot);
          data[dIdx + 2] = clamp255(rgb[2] * norm + hot);
          data[dIdx + 3] = clamp255(Math.round(norm * 255));
        }
      } else {
        data[dIdx] = clamp255(src[dIdx] * (1 - mix) + r * mix);
        data[dIdx + 1] = clamp255(src[dIdx + 1] * (1 - mix) + g * mix);
        data[dIdx + 2] = clamp255(src[dIdx + 2] * (1 - mix) + b * mix);
      }
    }
  }
}

export function applyUvWarp(data, w, h, uvMapper) {
  const src = new Uint8ClampedArray(data);
  for (let y = 0; y < h; y += 1) {
    const ny = (y / h) * 2 - 1;
    for (let x = 0; x < w; x += 1) {
      const nx = (x / w) * 2 - 1;
      const [sxNorm, syNorm] = uvMapper(nx, ny);
      const sx = Math.round(((sxNorm + 1) * 0.5) * (w - 1));
      const sy = Math.round(((syNorm + 1) * 0.5) * (h - 1));
      const dIdx = (y * w + x) * 4;
      if (sx < 0 || sx >= w || sy < 0 || sy >= h) {
        data[dIdx + 3] = 0;
      } else {
        const sIdx = (sy * w + sx) * 4;
        data[dIdx] = src[sIdx];
        data[dIdx + 1] = src[sIdx + 1];
        data[dIdx + 2] = src[sIdx + 2];
        data[dIdx + 3] = src[sIdx + 3];
      }
    }
  }
}

function rgbDist(r, g, b, tr, tg, tb) {
  return Math.sqrt((r - tr) ** 2 + (g - tg) ** 2 + (b - tb) ** 2);
}

export function applyDuotone(data, colDark, colLight, mix) {
  const [r1, g1, b1] = hexToRgb(colDark);
  const [r2, g2, b2] = hexToRgb(colLight);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const luma = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    data[i] = data[i] * (1 - mix) + (r1 + (r2 - r1) * luma) * mix;
    data[i + 1] = data[i + 1] * (1 - mix) + (g1 + (g2 - g1) * luma) * mix;
    data[i + 2] = data[i + 2] * (1 - mix) + (b1 + (b2 - b1) * luma) * mix;
  }
}

function applyTritone(data, colLow, colMid, colHigh) {
  const [r1, g1, b1] = hexToRgb(colLow);
  const [r2, g2, b2] = hexToRgb(colMid);
  const [r3, g3, b3] = hexToRgb(colHigh);
  for (let i = 0; i < data.length; i += 4) {
    const t = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    if (t < 0.5) {
      const k = t * 2;
      data[i] = r1 + (r2 - r1) * k;
      data[i + 1] = g1 + (g2 - g1) * k;
      data[i + 2] = b1 + (b2 - b1) * k;
    } else {
      const k = (t - 0.5) * 2;
      data[i] = r2 + (r3 - r2) * k;
      data[i + 1] = g2 + (g3 - g2) * k;
      data[i + 2] = b2 + (b3 - b2) * k;
    }
  }
}

function applyThermal(data) {
  for (let i = 0; i < data.length; i += 4) {
    const t = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    if (t < 0.33) {
      const k = t / 0.33;
      data[i] = 20 * k; data[i + 1] = 10; data[i + 2] = 120 + 135 * k;
    } else if (t < 0.66) {
      const k = (t - 0.33) / 0.33;
      data[i] = 20 + 230 * k; data[i + 1] = 40 + 120 * k; data[i + 2] = 255 * (1 - k);
    } else {
      const k = (t - 0.66) / 0.34;
      data[i] = 255; data[i + 1] = 160 + 95 * k; data[i + 2] = 220 * k;
    }
  }
}

function applyBlockQuantize(data, w, h, bs, levels = 4) {
  const step = Math.max(1, Math.round(255 / levels));
  for (let y = 0; y < h; y += bs) {
    for (let x = 0; x < w; x += bs) {
      const idx = (y * w + x) * 4;
      const r = levels > 0 ? Math.round(data[idx] / step) * step : data[idx];
      const g = levels > 0 ? Math.round(data[idx + 1] / step) * step : data[idx + 1];
      const b = levels > 0 ? Math.round(data[idx + 2] / step) * step : data[idx + 2];
      for (let dy = 0; dy < bs && y + dy < h; dy += 1) {
        for (let dx = 0; dx < bs && x + dx < w; dx += 1) {
          const t = ((y + dy) * w + (x + dx)) * 4;
          data[t] = r; data[t + 1] = g; data[t + 2] = b;
        }
      }
    }
  }
}

function applyChromaSplit(data, w, h, shiftX, shiftY = 0) {
  const src = new Uint8ClampedArray(data);
  const sx = Math.round(shiftX);
  const sy = Math.round(shiftY);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const rx = Math.max(0, Math.min(w - 1, x + sx));
      const ry = Math.max(0, Math.min(h - 1, y + sy));
      const bx = Math.max(0, Math.min(w - 1, x - sx));
      const by = Math.max(0, Math.min(h - 1, y - sy));
      data[idx] = src[(ry * w + rx) * 4];
      data[idx + 2] = src[(by * w + bx) * 4 + 2];
    }
  }
}

function applyBayerDither(data, w, h) {
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const th = (bayer[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 90;
      data[idx] = data[idx] + th > 128 ? 255 : 18;
      data[idx + 1] = data[idx + 1] + th > 128 ? 255 : 18;
      data[idx + 2] = data[idx + 2] + th > 128 ? 255 : 28;
    }
  }
}

function applyPixelSort(data, w, h, intensity) {
  const minL = 70;
  const maxL = 225;
  const stride = Math.max(1, Math.round(3 - intensity));
  for (let y = 0; y < h; y += stride) {
    let runStart = -1;
    const rowVals = [];
    for (let x = 0; x <= w; x += 1) {
      const idx = (y * w + x) * 4;
      const l = x < w ? 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2] : -1;
      if (l >= minL && l <= maxL) {
        if (runStart === -1) runStart = x;
        rowVals.push([l, data[idx], data[idx + 1], data[idx + 2]]);
      } else if (runStart !== -1) {
        rowVals.sort((a, b) => a[0] - b[0]);
        for (let k = 0; k < rowVals.length; k += 1) {
          const t = (y * w + runStart + k) * 4;
          data[t] = rowVals[k][1];
          data[t + 1] = rowVals[k][2];
          data[t + 2] = rowVals[k][3];
        }
        runStart = -1;
        rowVals.length = 0;
      }
    }
  }
}

export function processPixelEffect(sourceEl, w, h, clip, localTime) {
  const effId = clip.effectPreset || 'none';
  const intensity = (clip.effectIntensity ?? 50) / 50;
  const speed = (clip.effectSpeed ?? 50) / 50;

  return runPixelPass(sourceEl, w, h, (data, bw, bh) => {
    // A. Basic pixel kernels
    if (effId === 'sharpen') applyConvolution3x3(data, bw, bh, [0, -1, 0, -1, 5, -1, 0, -1, 0], 0, Math.min(1, 0.7 * intensity));
    else if (effId === 'topazCrisp') {
      applyConvolution3x3(data, bw, bh, [-1, -1, -1, -1, 9, -1, -1, -1, -1], 0, Math.min(0.85, 0.55 * intensity));
      for (let i = 0; i < data.length; i += 4) {
        data[i] = clamp255(128 + (data[i] - 128) * 1.14);
        data[i + 1] = clamp255(128 + (data[i + 1] - 128) * 1.14);
        data[i + 2] = clamp255(128 + (data[i + 2] - 128) * 1.14);
      }
    } else if (effId === 'auraContrast') {
      applyConvolution3x3(data, bw, bh, [0, -1, 0, -1, 5, -1, 0, -1, 0], 0, 0.45);
      for (let i = 0; i < data.length; i += 4) {
        const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const lift = l < 48 ? 0.45 : l > 180 ? 1.12 : 1.0;
        data[i] = clamp255((128 + (data[i] - 128) * 1.25) * lift * 0.94);
        data[i + 1] = clamp255((128 + (data[i + 1] - 128) * 1.25) * lift * 0.99);
        data[i + 2] = clamp255((128 + (data[i + 2] - 128) * 1.28) * lift * 1.06);
      }
    } else if (effId === 'corruptedSilhouette') {
      const cut = 110 + (1 - Math.min(1.5, intensity)) * 30;
      for (let i = 0; i < data.length; i += 4) {
        const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (l < cut) {
          data[i] = clamp255(6 + (l / Math.max(1, cut)) * 22);
          data[i + 1] = 4;
          data[i + 2] = 8;
        } else if (l > 215) {
          data[i] = 248;
          data[i + 1] = 235;
          data[i + 2] = 235;
        } else {
          data[i] = clamp255((l - cut) * 1.9);
          data[i + 1] = clamp255((l - cut) * 0.35);
          data[i + 2] = clamp255((l - cut) * 0.4);
        }
      }
    } else if (effId === 'whiteRimOutline') {
      const rgb = hexToRgb(clip.customColor || '#ffffff');
      const src = new Uint8ClampedArray(data);
      const gain = 0.65 * Math.max(0.5, intensity);
      for (let y = 1; y < bh - 1; y += 1) {
        for (let x = 1; x < bw - 1; x += 1) {
          const idx = (y * bw + x) * 4;
          if (src[idx + 3] < 20) continue;
          const lIdx = (y * bw + (x - 1)) * 4;
          const rIdx = (y * bw + (x + 1)) * 4;
          const uIdx = ((y - 1) * bw + x) * 4;
          const dIdx = ((y + 1) * bw + x) * 4;
          const lum = (k) => 0.299 * src[k] + 0.587 * src[k + 1] + 0.114 * src[k + 2];
          const gx = Math.abs(lum(rIdx) - lum(lIdx));
          const gy = Math.abs(lum(dIdx) - lum(uIdx));
          const edgeAlphaMiss = (src[lIdx + 3] < 25 || src[rIdx + 3] < 25 || src[uIdx + 3] < 25 || src[dIdx + 3] < 25) ? 140 : 0;
          const mag = Math.min(255, Math.hypot(gx, gy) * gain + edgeAlphaMiss);
          if (mag > 42) {
            const w = Math.min(1, (mag - 42) / 130);
            data[idx] = clamp255(src[idx] * (1 - w) + rgb[0] * w);
            data[idx + 1] = clamp255(src[idx + 1] * (1 - w) + rgb[1] * w);
            data[idx + 2] = clamp255(src[idx + 2] * (1 - w) + rgb[2] * w);
          }
        }
      }
    }
    else if (effId === 'unsharpMask') applyConvolution3x3(data, bw, bh, [-1, -1, -1, -1, 9, -1, -1, -1, -1], 0, Math.min(1, 0.45 * intensity));
    else if (effId === 'smooth') applyConvolution3x3(data, bw, bh, [1/9, 1/9, 1/9, 1/9, 1/9, 1/9, 1/9, 1/9, 1/9], 0, Math.min(1, 0.8 * intensity));
    else if (effId === 'edgeDetection') applyConvolution3x3(data, bw, bh, [-1, -1, -1, -1, 8, -1, -1, -1, -1], 0, 1);
    else if (effId === 'outline' || effId === 'edgeGlow' || effId === 'neonGlow') applyConvolution3x3(data, bw, bh, [-1, -1, -1, -1, 8, -1, -1, -1, -1], 0, 1, 'edgeNeon');
    else if (effId === 'glowOutlineOnly') {
      const rgb = hexToRgb(clip.customColor || '#974cff');
      applyConvolution3x3(data, bw, bh, [-1, -1, -1, -1, 8, -1, -1, -1, -1], 0, 1, 'edgeAlphaOnly', rgb);
      // Draw bright perimeter outline and keep interior flat pixels transparent
      const borderW = Math.max(2, Math.round(Math.min(bw, bh) * 0.015 * Math.max(0.6, intensity)));
      for (let y = 0; y < bh; y += 1) {
        for (let x = 0; x < bw; x += 1) {
          if (x < borderW || x >= bw - borderW || y < borderW || y >= bh - borderW) {
            const idx = (y * bw + x) * 4;
            data[idx] = clamp255(rgb[0] + 60);
            data[idx + 1] = clamp255(rgb[1] + 60);
            data[idx + 2] = clamp255(rgb[2] + 60);
            data[idx + 3] = 255;
          }
        }
      }
    }
    else if (effId === 'emboss') applyConvolution3x3(data, bw, bh, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 128, Math.min(1, intensity));
    else if (effId === 'bevel') applyConvolution3x3(data, bw, bh, [-1, -1, 0, -1, 1, 1, 0, 1, 1], 40, Math.min(1, 0.75 * intensity));
    else if (effId === 'invert' || effId === 'negative') {
      for (let i = 0; i < data.length; i += 4) { data[i] = 255 - data[i]; data[i + 1] = 255 - data[i + 1]; data[i + 2] = 255 - data[i + 2]; }
    } else if (effId === 'bloom') {
      for (let i = 0; i < data.length; i += 4) {
        const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (l > 165) {
          const boost = (l - 165) * 0.7 * intensity;
          data[i] = clamp255(data[i] + boost);
          data[i + 1] = clamp255(data[i + 1] + boost);
          data[i + 2] = clamp255(data[i + 2] + boost);
        }
      }
    }

    // C. Glitch & Digital pixel passes
    else if (effId === 'rgbSplit' || effId === 'chromatic') applyChromaSplit(data, bw, bh, 5 * intensity, 0);
    else if (effId === 'chromaticShift') applyChromaSplit(data, bw, bh, 9 * intensity, 4 * intensity);
    else if (effId === 'pixelation') applyBlockQuantize(data, bw, bh, Math.max(3, Math.round(6 * intensity)), 0);
    else if (effId === 'mosaic') applyBlockQuantize(data, bw, bh, Math.max(5, Math.round(11 * intensity)), 0);
    else if (effId === 'retroGraphics') applyBlockQuantize(data, bw, bh, Math.max(4, Math.round(5 * intensity)), 4);
    else if (effId === 'pixelSorting') applyPixelSort(data, bw, bh, intensity);
    else if (effId === 'digitalNoise' || effId === 'tvStatic') {
      const amp = (effId === 'tvStatic' ? 140 : 55) * intensity;
      const seed = Math.floor(localTime * 30) + 1;
      for (let i = 0; i < data.length; i += 4) {
        const n = (Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453) % 1;
        const v = (n - 0.5) * amp;
        if (effId === 'tvStatic') {
          data[i] = clamp255(data[i] * 0.4 + 128 + v);
          data[i + 1] = clamp255(data[i + 1] * 0.4 + 128 + v);
          data[i + 2] = clamp255(data[i + 2] * 0.4 + 128 + v);
        } else {
          data[i] = clamp255(data[i] + v); data[i + 1] = clamp255(data[i + 1] + v); data[i + 2] = clamp255(data[i + 2] + v);
        }
      }
    } else if (effId === 'datamosh' || effId === 'datamoshSmear') {
      const src = new Uint8ClampedArray(data);
      const block = effId === 'datamoshSmear' ? 20 : 14;
      const smearAmp = (effId === 'datamoshSmear' ? 42 : 24) * intensity;
      for (let y = 0; y < bh; y += 1) {
        const band = Math.floor(y / block);
        const bandShift = Math.sin(band * 3.1 + localTime * 9) > 0.15 ? Math.round(Math.sin(y * 0.09 + localTime * 13) * smearAmp) : 0;
        const holdY = effId === 'datamoshSmear' && (band % 4 === 1) ? Math.max(0, band * block - block) : y;
        for (let x = 0; x < bw; x += 1) {
          const sx = Math.max(0, Math.min(bw - 1, x + bandShift));
          const dIdx = (y * bw + x) * 4;
          const sIdx = (holdY * bw + sx) * 4;
          data[dIdx] = src[sIdx];
          data[dIdx + 1] = src[sIdx + 1];
          if (effId === 'datamoshSmear' && bandShift !== 0) data[dIdx + 2] = src[(y * bw + Math.max(0, Math.min(bw - 1, x - Math.round(bandShift * 0.5)))) * 4 + 2];
        }
      }
    }

    // D. Color & Stylization pixel passes
    else if (effId === 'posterize') {
      const step = Math.max(16, Math.round(64 * intensity));
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.round(data[i] / step) * step;
        data[i + 1] = Math.round(data[i + 1] / step) * step;
        data[i + 2] = Math.round(data[i + 2] / step) * step;
      }
    } else if (effId === 'solarize') {
      const cut = 135;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > cut) data[i] = 255 - data[i];
        if (data[i + 1] > cut) data[i + 1] = 255 - data[i + 1];
        if (data[i + 2] > cut) data[i + 2] = 255 - data[i + 2];
      }
    } else if (effId === 'threshold') {
      const cut = 128;
      for (let i = 0; i < data.length; i += 4) {
        const v = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) >= cut ? 255 : 0;
        data[i] = v; data[i + 1] = v; data[i + 2] = v;
      }
    } else if (effId === 'comic' || effId === 'cartoon') {
      const levels = effId === 'cartoon' ? 5 : 3;
      const step = Math.round(255 / levels);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.round(data[i] / step) * step;
        data[i + 1] = Math.round(data[i + 1] / step) * step;
        data[i + 2] = Math.round(data[i + 2] / step) * step;
      }
      applyConvolution3x3(data, bw, bh, [-1, -1, -1, -1, 8, -1, -1, -1, -1], 0, 0.35);
    } else if (effId === 'pencilSketch') {
      applyConvolution3x3(data, bw, bh, [-1, -1, -1, -1, 8, -1, -1, -1, -1], 0, 1);
      for (let i = 0; i < data.length; i += 4) {
        const inv = 255 - clamp255((data[i] + data[i + 1] + data[i + 2]) / 3 * 1.4);
        data[i] = inv; data[i + 1] = inv; data[i + 2] = inv;
      }
    } else if (effId === 'oilPainting') {
      applyBlockQuantize(data, bw, bh, 3, 6);
    } else if (effId === 'watercolor') {
      applyConvolution3x3(data, bw, bh, [1/9, 1/9, 1/9, 1/9, 1/9, 1/9, 1/9, 1/9, 1/9], 8, 0.9);
      applyBlockQuantize(data, bw, bh, 2, 7);
    } else if (effId === 'halftone') {
      const cell = 6;
      for (let y = 0; y < bh; y += 1) {
        for (let x = 0; x < bw; x += 1) {
          const idx = (y * bw + x) * 4;
          const l = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
          const dx = (x % cell) - cell / 2;
          const dy = (y % cell) - cell / 2;
          const on = Math.sqrt(dx * dx + dy * dy) < l * (cell * 0.56);
          const v = on ? 235 : 22;
          data[idx] = on ? data[idx] : v; data[idx + 1] = on ? data[idx + 1] : v; data[idx + 2] = on ? data[idx + 2] : v;
        }
      }
    } else if (effId === 'dithering') applyBayerDither(data, bw, bh);
    else if (effId === 'duotone') applyDuotone(data, '#280056', clip.customColor || '#e560ff', 0.9);
    else if (effId === 'tritone') applyTritone(data, '#120829', '#7611f0', '#ffd07b');
    else if (effId === 'thermalVision') applyThermal(data);
    else if (effId === 'xrayStyle') {
      for (let i = 0; i < data.length; i += 4) {
        const l = 255 - (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        data[i] = l * 0.35; data[i + 1] = l * 0.85; data[i + 2] = clamp255(l * 1.15);
      }
    } else if (effId === 'infraredStyle') {
      for (let i = 0; i < data.length; i += 4) {
        const g = data[i + 1];
        data[i] = clamp255(g * 1.35); data[i + 1] = data[i + 2] * 0.45; data[i + 2] = clamp255(data[i] * 0.8);
      }
    } else if (effId === 'colorIsolation' || effId === 'selectiveColor') {
      const [tr, tg, tb] = hexToRgb(clip.customColor || '#e44f5b');
      for (let i = 0; i < data.length; i += 4) {
        if (rgbDist(data[i], data[i + 1], data[i + 2], tr, tg, tb) > 135) {
          const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          data[i] = l; data[i + 1] = l; data[i + 2] = l;
        }
      }
    } else if (effId === 'colorReplacement') {
      const [tr, tg, tb] = hexToRgb(clip.customColor || '#7c2ae8');
      for (let i = 0; i < data.length; i += 4) {
        if (rgbDist(data[i], data[i + 1], data[i + 2], tr, tg, tb) < 120) {
          data[i] = 255 - data[i]; data[i + 1] = 255 - data[i + 1]; data[i + 2] = 255 - data[i + 2];
        }
      }
    }

    // E. Distortion UV-warp passes
    else if (effId === 'fisheye') applyUvWarp(data, bw, bh, (nx, ny) => {
      const r = Math.hypot(nx, ny);
      if (r >= 1) return [nx, ny];
      const theta = Math.atan2(ny, nx);
      const nr = Math.pow(r, 1.55);
      return [nr * Math.cos(theta), nr * Math.sin(theta)];
    });
    else if (effId === 'barrelDistortion' || effId === 'lensDistortion') applyUvWarp(data, bw, bh, (nx, ny) => {
      const r2 = nx * nx + ny * ny;
      const k = 0.45 * intensity;
      const f = 1 + k * r2;
      return [nx * f, ny * f];
    });
    else if (effId === 'pincushionDistortion') applyUvWarp(data, bw, bh, (nx, ny) => {
      const r2 = nx * nx + ny * ny;
      const f = 1 - 0.35 * intensity * r2;
      return [nx * f, ny * f];
    });
    else if (effId === 'waterRipple') applyUvWarp(data, bw, bh, (nx, ny) => {
      const r = Math.hypot(nx, ny);
      const wave = Math.sin(r * 22 - localTime * 7 * speed) * 0.035;
      return [nx + wave, ny + wave];
    });
    else if (effId === 'wave') applyUvWarp(data, bw, bh, (nx, ny) => [
      nx + Math.sin(ny * 8 + localTime * 5 * speed) * 0.06,
      ny + Math.cos(nx * 6 + localTime * 4 * speed) * 0.03,
    ]);
    else if (effId === 'heatwave') applyUvWarp(data, bw, bh, (nx, ny) => [
      nx + Math.sin(ny * 26 + localTime * 14) * 0.018 * intensity,
      ny + Math.cos(nx * 22 + localTime * 12) * 0.012 * intensity,
    ]);
    else if (effId === 'liquidDistortion' || effId === 'displacement') applyUvWarp(data, bw, bh, (nx, ny) => [
      nx + Math.sin(ny * 6 + localTime * 3) * Math.cos(nx * 5) * 0.08 * intensity,
      ny + Math.cos(nx * 7 - localTime * 2.5) * Math.sin(ny * 4) * 0.08 * intensity,
    ]);
    else if (effId === 'swirl' || effId === 'twirl') applyUvWarp(data, bw, bh, (nx, ny) => {
      const r = Math.hypot(nx, ny);
      const ang = (1 - Math.min(1, r)) * (effId === 'twirl' ? 3.2 : 2.4) * intensity;
      const s = Math.sin(ang), c = Math.cos(ang);
      return [nx * c - ny * s, nx * s + ny * c];
    });
    else if (effId === 'bulge') applyUvWarp(data, bw, bh, (nx, ny) => {
      const r = Math.hypot(nx, ny);
      if (r > 0.85) return [nx, ny];
      const f = Math.pow(r / 0.85, 0.55) * (0.85 / Math.max(0.001, r));
      return [nx * f, ny * f];
    });
    else if (effId === 'pinch') applyUvWarp(data, bw, bh, (nx, ny) => {
      const r = Math.hypot(nx, ny);
      if (r > 0.85) return [nx, ny];
      const f = Math.pow(r / 0.85, 1.8) * (0.85 / Math.max(0.001, r));
      return [nx * f, ny * f];
    });
    else if (effId === 'perspectiveWarp' || effId === 'perspectiveScaling') applyUvWarp(data, bw, bh, (nx, ny) => {
      const s = 1 + ny * 0.32 * intensity;
      return [nx / Math.max(0.4, s), ny];
    });
    else if (effId === 'meshWarp') applyUvWarp(data, bw, bh, (nx, ny) => [
      nx + Math.sin(ny * 10) * 0.06 * intensity,
      ny + Math.sin(nx * 10) * 0.06 * intensity,
    ]);
    else if (effId === 'magnifyingGlass') applyUvWarp(data, bw, bh, (nx, ny) => {
      const r = Math.hypot(nx, ny);
      return r < 0.48 ? [nx * 0.52, ny * 0.52] : [nx, ny];
    });

    // H. Background & Masking pixel passes
    else if (['greenScreen', 'blueScreen', 'chromaKey', 'screenThreshold', 'screenColor', 'customColorKey', 'colorRangeRemoval'].includes(effId)) {
      let [tr, tg, tb] = [0, 177, 64];
      if (effId === 'blueScreen' || clip.chromaColor === 'blue') [tr, tg, tb] = [0, 71, 187];
      else if (clip.chromaColor === 'red') [tr, tg, tb] = [210, 35, 45];
      if (effId === 'customColorKey' || effId === 'colorRangeRemoval') [tr, tg, tb] = hexToRgb(clip.customColor || '#00b140');
      else if (clip.chromaKeyColor) [tr, tg, tb] = hexToRgb(clip.chromaKeyColor);
      const cutoff = 50 + (clip.chromaThreshold ?? 35) * 1.9;
      for (let i = 0; i < data.length; i += 4) {
        const d = rgbDist(data[i], data[i + 1], data[i + 2], tr, tg, tb);
        if (d < cutoff) data[i + 3] = 0;
        else if (d < cutoff + 32) data[i + 3] = Math.round(data[i + 3] * ((d - cutoff) / 32));
      }
    } else if (effId === 'spillSuppression') {
      for (let i = 0; i < data.length; i += 4) {
        const avg = (data[i] + data[i + 2]) * 0.5;
        if (data[i + 1] > avg) data[i + 1] = avg + (data[i + 1] - avg) * (1 - Math.min(1, 0.8 * intensity));
      }
    } else if (effId === 'bwRemoval' || effId === 'lumaKey') {
      const lim = (clip.bwThreshold ?? 28) * 2.3;
      const mode = clip.bwMode || 'black';
      for (let i = 0; i < data.length; i += 4) {
        const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if ((mode === 'white' && l > 255 - lim) || (mode !== 'white' && l < lim)) data[i + 3] = 0;
      }
    } else if (effId === 'invertedMask') {
      for (let i = 0; i < data.length; i += 4) data[i + 3] = 255 - data[i + 3];
    } else if (effId === 'gradientMask') {
      const ang = ((clip.effectAngle ?? 0) * Math.PI) / 180;
      for (let y = 0; y < bh; y += 1) {
        for (let x = 0; x < bw; x += 1) {
          const p = (x / bw) * Math.cos(ang) + (y / bh) * Math.sin(ang);
          const idx = (y * bw + x) * 4;
          data[idx + 3] = Math.round(data[idx + 3] * Math.max(0, Math.min(1, 1 - p * 0.9)));
        }
      }
    } else if (effId === 'edgeFeathering' || effId === 'alphaMasking') {
      const m = Math.max(8, Math.round(Math.min(bw, bh) * 0.16 * intensity));
      for (let y = 0; y < bh; y += 1) {
        for (let x = 0; x < bw; x += 1) {
          const edge = Math.min(x, y, bw - 1 - x, bh - 1 - y);
          if (edge < m) {
            const idx = (y * bw + x) * 4;
            data[idx + 3] = Math.round(data[idx + 3] * (edge / m));
          }
        }
      }
    }

    // J. Extended Section 5 & Section 8 (360° & VR) pixel passes
    else if (effId === 'deconvolution') {
      const k = 1 + 1.2 * intensity;
      applyConvolution3x3(data, bw, bh, [0, -k, 0, -k, 1 + 4 * k, -k, 0, -k, 0], 0, 1);
    } else if (effId === 'smartBlur' || effId === 'quantizationNr' || effId === 'hqdn3d' || effId === 'waveletNr') {
      const src = new Uint8ClampedArray(data);
      const thresh = 22 * intensity + 10;
      for (let y = 1; y < bh - 1; y += 1) {
        for (let x = 1; x < bw - 1; x += 1) {
          const idx = (y * bw + x) * 4;
          let sr = 0, sg = 0, sb = 0, cnt = 0;
          for (let ky = -1; ky <= 1; ky += 1) {
            for (let kx = -1; kx <= 1; kx += 1) {
              const sIdx = ((y + ky) * bw + (x + kx)) * 4;
              if (Math.abs(src[sIdx] - src[idx]) + Math.abs(src[sIdx + 1] - src[idx + 1]) < thresh * 2) {
                sr += src[sIdx]; sg += src[sIdx + 1]; sb += src[sIdx + 2]; cnt += 1;
              }
            }
          }
          if (cnt > 0) {
            data[idx] = sr / cnt; data[idx + 1] = sg / cnt; data[idx + 2] = sb / cnt;
          }
        }
      }
    } else if (effId === 'debanding') {
      for (let i = 0; i < data.length; i += 4) {
        const d = ((Math.sin(i * 12.9898) * 43758.5453) % 1 - 0.5) * 10 * intensity;
        data[i] = clamp255(data[i] + d);
        data[i + 1] = clamp255(data[i + 1] + d);
        data[i + 2] = clamp255(data[i + 2] + d);
      }
    } else if (effId === 'spotRemover') {
      const src = new Uint8ClampedArray(data);
      for (let y = 1; y < bh - 1; y += 1) {
        for (let x = 1; x < bw - 1; x += 1) {
          const idx = (y * bw + x) * 4;
          const up = ((y - 1) * bw + x) * 4;
          const dn = ((y + 1) * bw + x) * 4;
          const lf = (y * bw + x - 1) * 4;
          const rt = (y * bw + x + 1) * 4;
          const avg = (src[up] + src[dn] + src[lf] + src[rt]) * 0.25;
          if (Math.abs(src[idx] - avg) > 36 / Math.max(0.4, intensity)) {
            data[idx] = avg;
            data[idx + 1] = (src[up + 1] + src[dn + 1] + src[lf + 1] + src[rt + 1]) * 0.25;
            data[idx + 2] = (src[up + 2] + src[dn + 2] + src[lf + 2] + src[rt + 2]) * 0.25;
          }
        }
      }
    } else if (effId === 'alphaChannel') {
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        data[i] = a; data[i + 1] = a; data[i + 2] = a; data[i + 3] = 255;
      }
    } else if (effId === 'unpremultiplyAlpha') {
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3] / 255;
        if (a > 0.02 && a < 1) {
          data[i] = clamp255(data[i] / a);
          data[i + 1] = clamp255(data[i + 1] / a);
          data[i + 2] = clamp255(data[i + 2] / a);
        }
      }
    } else if (effId === 'technicolor') {
      const m = Math.min(1, 0.75 * intensity);
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const tr = clamp255(r * 1.25 - g * 0.12 - b * 0.12);
        const tg = clamp255(g * 1.18 - r * 0.14);
        const tb = clamp255((g + b) * 0.52);
        data[i] = r * (1 - m) + tr * m;
        data[i + 1] = g * (1 - m) + tg * m;
        data[i + 2] = b * (1 - m) + tb * m;
      }
    } else if (effId === 'levels' || effId === 'hslControls') {
      const lo = 18 * intensity;
      const hi = Math.max(lo + 30, 255 - 18 * intensity);
      const scale = 255 / (hi - lo);
      for (let i = 0; i < data.length; i += 4) {
        if (effId === 'levels') {
          data[i] = clamp255((data[i] - lo) * scale);
          data[i + 1] = clamp255((data[i + 1] - lo) * scale);
          data[i + 2] = clamp255((data[i + 2] - lo) * scale);
        } else {
          const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
          const sat = 1 + 0.65 * intensity;
          data[i] = clamp255(avg + (data[i] - avg) * sat);
          data[i + 1] = clamp255(avg + (data[i + 1] - avg) * sat);
          data[i + 2] = clamp255(avg + (data[i + 2] - avg) * sat);
        }
      }
    } else if (effId === 'ntscEffect') {
      applyChromaSplit(data, bw, bh, 3 * intensity, 0);
      for (let y = 0; y < bh; y += 2) {
        for (let x = 0; x < bw; x += 1) {
          const idx = (y * bw + x) * 4;
          const phase = ((x + y) % 3 === 0) ? 1.08 : 0.92;
          data[idx] = clamp255(data[idx] * phase);
          data[idx + 2] = clamp255(data[idx + 2] * (2 - phase));
        }
      }
    } else if (effId === 'reflect') {
      applyUvWarp(data, bw, bh, (nx, ny) => [nx, ny > 0 ? -ny : ny]);
    } else if (effId === 'cornerPin') {
      const pinch = 0.25 * intensity;
      applyUvWarp(data, bw, bh, (nx, ny) => [
        nx / Math.max(0.4, 1 - ny * pinch),
        ny / Math.max(0.4, 1 + nx * pinch * 0.6),
      ]);
    } else if (effId === 'equirectToRectilinear') {
      const yaw = ((clip.effectAngle ?? 0) * Math.PI) / 180;
      const fov = 1.15 * Math.max(0.5, intensity);
      applyUvWarp(data, bw, bh, (nx, ny) => {
        const vx = nx * fov;
        const vy = ny * fov * 0.7;
        const r = Math.hypot(vx, vy);
        const theta = Math.atan2(vx, 1) + yaw;
        const phi = Math.atan(vy / Math.max(0.01, Math.hypot(1, vx)));
        let u = theta / Math.PI;
        while (u > 1) u -= 2;
        while (u < -1) u += 2;
        return [u, Math.max(-1, Math.min(1, (phi / (Math.PI / 2)) * (1 + r * 0.05)))];
      });
    } else if (effId === 'equirectToStereographic') {
      applyUvWarp(data, bw, bh, (nx, ny) => {
        const r = Math.hypot(nx, ny);
        const theta = Math.atan2(ny, nx);
        const lat = 2 * Math.atan(r * 0.85 * Math.max(0.4, intensity)) - Math.PI / 2;
        return [theta / Math.PI, Math.max(-1, Math.min(1, lat / (Math.PI / 2)))];
      });
    } else if (effId === 'equirectangularWrap' || effId === 'transform360') {
      const yaw = (((clip.effectAngle ?? 45) * Math.PI) / 180) / Math.PI;
      const tilt = effId === 'transform360' ? Math.sin(localTime * 0.8) * 0.14 : 0;
      applyUvWarp(data, bw, bh, (nx, ny) => {
        let u = nx + yaw;
        while (u > 1) u -= 2;
        while (u < -1) u += 2;
        return [u, Math.max(-1, Math.min(1, ny + tilt * intensity))];
      });
    } else if (effId === 'hemisphericalToEquirect') {
      applyUvWarp(data, bw, bh, (nx, ny) => {
        const lon = nx * Math.PI * 0.5;
        const lat = ny * Math.PI * 0.5;
        const r = Math.acos(Math.max(-1, Math.min(1, Math.cos(lat) * Math.cos(lon)))) / (Math.PI * 0.5);
        const th = Math.atan2(Math.sin(lat), Math.cos(lat) * Math.sin(lon));
        return [r * Math.cos(th), r * Math.sin(th)];
      });
    } else if (effId === 'rectilinearToEquirect') {
      applyUvWarp(data, bw, bh, (nx, ny) => {
        const x = Math.tan(nx * 0.85 * intensity);
        const y = Math.tan(ny * 0.72 * intensity) / Math.max(0.25, Math.cos(nx * 0.85));
        return [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))];
      });
    }
  });
}
