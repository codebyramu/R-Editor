/**
 * Deterministic Canvas 2D overlay renderers for Lighting, Procedural Particles,
 * Mask clip shapes, Glitch overlays, and Camera Depth-of-Field passes.
 */

function prng(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function applyClipMaskPath(ctx, effId, drawW, drawH, localTime, speed) {
  if (effId === 'rectangleMask' || effId === 'rectangleCrop') {
    ctx.beginPath();
    ctx.roundRect(-drawW * 0.38, -drawH * 0.36, drawW * 0.76, drawH * 0.72, effId === 'rectangleCrop' ? 0 : 14);
    ctx.clip();
  } else if (effId === 'sourceCrop') {
    ctx.beginPath();
    ctx.rect(-drawW * 0.42, -drawH * 0.4, drawW * 0.84, drawH * 0.8);
    ctx.clip();
  } else if (effId === 'circleMask' || effId === 'circleCrop' || effId === 'animatedMask') {
    const pulse = effId === 'animatedMask' ? 0.28 + 0.16 * Math.sin(localTime * 3 * speed) : 0.38;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(drawW, drawH) * pulse, 0, Math.PI * 2);
    ctx.clip();
  } else if (effId === 'ellipseMask' || effId === 'equirectangularMask') {
    ctx.beginPath();
    ctx.ellipse(0, 0, drawW * 0.44, drawH * 0.35, 0, 0, Math.PI * 2);
    ctx.clip();
  } else if (effId === 'handDrawnMask' || effId === 'importedMask') {
    ctx.beginPath();
    ctx.moveTo(-drawW * 0.32, -drawH * 0.24);
    ctx.quadraticCurveTo(0, -drawH * 0.44, drawW * 0.34, -drawH * 0.18);
    ctx.quadraticCurveTo(drawW * 0.42, drawH * 0.26, 0, drawH * 0.38);
    ctx.quadraticCurveTo(-drawW * 0.4, drawH * 0.28, -drawW * 0.32, -drawH * 0.24);
    ctx.closePath();
    ctx.clip();
  } else if (effId === 'polygonMask') {
    const r = Math.min(drawW, drawH) * 0.42;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.clip();
  } else if (effId === 'customPathMask') {
    ctx.beginPath();
    ctx.moveTo(0, -drawH * 0.4);
    ctx.bezierCurveTo(drawW * 0.42, -drawH * 0.32, drawW * 0.44, drawH * 0.34, 0, drawH * 0.4);
    ctx.bezierCurveTo(-drawW * 0.44, drawH * 0.34, -drawW * 0.42, -drawH * 0.32, 0, -drawH * 0.4);
    ctx.closePath();
    ctx.clip();
  }
}

function drawVignette(ctx, drawW, drawH, color, strength, inner = false) {
  ctx.save();
  const rMax = Math.hypot(drawW, drawH) * 0.56;
  const g = ctx.createRadialGradient(0, 0, rMax * 0.32, 0, 0, rMax);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, color.replace('{a}', String(Math.min(0.95, strength))));
  ctx.fillStyle = g;
  ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
  if (inner) {
    ctx.strokeStyle = color.replace('{a}', String(Math.min(0.8, strength * 0.7)));
    ctx.lineWidth = Math.max(6, Math.min(drawW, drawH) * 0.04);
    ctx.strokeRect(-drawW / 2, -drawH / 2, drawW, drawH);
  }
  ctx.restore();
}

export function drawPostEffectOverlay(ctx, drawable, clip, localTime, drawW, drawH) {
  const effId = clip.effectPreset || 'none';
  const intensity = (clip.effectIntensity ?? 50) / 50;
  const speed = (clip.effectSpeed ?? 50) / 50;
  const col = clip.customColor || '#974cff';

  // A. Basic overlays
  if (effId === 'vignette') drawVignette(ctx, drawW, drawH, 'rgba(0,0,0,{a})', 0.72 * intensity);
  else if (effId === 'innerShadow') drawVignette(ctx, drawW, drawH, 'rgba(0,0,0,{a})', 0.8 * intensity, true);
  else if (effId === 'glow' || effId === 'outerGlow' || effId === 'diffusion') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = (effId === 'diffusion' ? 0.38 : 0.48) * Math.min(1.4, intensity);
    ctx.filter = `blur(${effId === 'diffusion' ? 14 : 10}px)`;
    ctx.drawImage(drawable, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else if (effId === 'hollowBorderGlow' || effId === 'glowOutlineOnly') {
    ctx.save();
    const bw = Math.max(3, Math.round(4 * Math.max(0.6, intensity)));
    ctx.shadowColor = col;
    ctx.shadowBlur = Math.round(18 * Math.max(0.7, intensity));
    ctx.strokeStyle = col;
    ctx.lineWidth = bw;
    ctx.strokeRect(-drawW / 2 + bw / 2, -drawH / 2 + bw / 2, drawW - bw, drawH - bw);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = Math.max(1.2, bw * 0.4);
    ctx.strokeRect(-drawW / 2 + bw / 2, -drawH / 2 + bw / 2, drawW - bw, drawH - bw);
    ctx.restore();
  }

  // B. Motion radial / zoom / directional blur passes
  else if (effId === 'motionBlur' || effId === 'directionalBlur') {
    const ang = ((clip.effectAngle ?? 0) * Math.PI) / 180;
    ctx.save();
    ctx.globalAlpha = 0.22;
    for (let k = -2; k <= 2; k += 1) {
      if (k === 0) continue;
      ctx.drawImage(drawable, -drawW / 2 + Math.cos(ang) * k * 6 * intensity, -drawH / 2 + Math.sin(ang) * k * 6 * intensity, drawW, drawH);
    }
    ctx.restore();
  } else if (effId === 'radialBlur' || effId === 'zoomBlur') {
    ctx.save();
    ctx.globalAlpha = 0.2;
    for (let k = 1; k <= 3; k += 1) {
      const s = 1 + k * 0.035 * intensity;
      ctx.drawImage(drawable, (-drawW * s) / 2, (-drawH * s) / 2, drawW * s, drawH * s);
    }
    ctx.restore();
  }

  // C. Glitch overlays
  else if (effId === 'scanlines' || effId === 'vhs' || effId === 'crtMonitor' || effId === 'hologram' || effId === 'badTv') {
    ctx.save();
    if (effId === 'crtMonitor') {
      ctx.fillStyle = 'rgba(20, 220, 110, 0.14)';
      ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    } else if (effId === 'hologram') {
      ctx.fillStyle = 'rgba(0, 210, 255, 0.24)';
      ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    }
    ctx.fillStyle = `rgba(0,0,0,${Math.min(0.6, 0.25 * intensity)})`;
    for (let y = -drawH / 2; y < drawH / 2; y += 5) {
      ctx.fillRect(-drawW / 2, y, drawW, 2);
    }
    ctx.restore();
  }

  // D. Color & Stylization overlays
  else if (effId === 'nightVision') {
    ctx.save();
    ctx.fillStyle = 'rgba(32, 235, 92, 0.26)';
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    drawVignette(ctx, drawW, drawH, 'rgba(0,18,6,{a})', 0.82);
    ctx.restore();
  }

  // E. Glass ribbed overlay
  else if (effId === 'glass') {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let x = -drawW / 2; x < drawW / 2; x += 12) ctx.fillRect(x, -drawH / 2, 4, drawH);
    ctx.restore();
  }

  // F. Lighting overlays
  else if (effId === 'innerGlow' || effId === 'rimLight' || effId === 'lightWrap') {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = effId === 'rimLight' ? 12 : 20;
    ctx.filter = 'blur(8px)';
    ctx.strokeRect(-drawW / 2 + 4, -drawH / 2 + 4, drawW - 8, drawH - 8);
    ctx.restore();
  } else if (effId === 'lensFlare' || effId === 'pointLight') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const fx = -drawW * 0.18;
    const fy = -drawH * 0.16;
    const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, drawW * 0.42);
    g.addColorStop(0, 'rgba(255,245,210,0.92)');
    g.addColorStop(0.35, 'rgba(255,175,90,0.38)');
    g.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    if (effId === 'lensFlare') {
      ctx.fillStyle = 'rgba(180,220,255,0.22)';
      ctx.beginPath(); ctx.arc(drawW * 0.12, drawH * 0.1, drawW * 0.05, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(drawW * 0.24, drawH * 0.2, drawW * 0.03, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else if (effId === 'lightRays' || effId === 'godRays') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const rays = 8;
    const rot = effId === 'lightRays' ? localTime * 0.4 * speed : -0.35;
    ctx.translate(effId === 'godRays' ? -drawW * 0.35 : 0, -drawH * 0.42);
    ctx.rotate(rot);
    for (let i = 0; i < rays; i += 1) {
      ctx.rotate((Math.PI * 2) / rays);
      const g = ctx.createLinearGradient(0, 0, 0, drawH * 1.3);
      g.addColorStop(0, `rgba(255,240,200,${0.28 * intensity})`);
      g.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-drawW * 0.12, drawH * 1.3); ctx.lineTo(drawW * 0.12, drawH * 1.3); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  } else if (effId === 'spotlight') {
    ctx.save();
    const g = ctx.createRadialGradient(0, 0, Math.min(drawW, drawH) * 0.16, 0, 0, Math.min(drawW, drawH) * 0.56);
    g.addColorStop(0, 'rgba(255,255,255,0.08)');
    g.addColorStop(0.65, 'rgba(0,0,0,0.4)');
    g.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = g;
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else if (effId === 'ambientLight') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else if (effId === 'directionalLight' || effId === 'shadowCasting') {
    ctx.save();
    const ang = ((clip.effectAngle ?? 30) * Math.PI) / 180;
    const g = ctx.createLinearGradient(-drawW * 0.5 * Math.cos(ang), -drawH * 0.5 * Math.sin(ang), drawW * 0.5 * Math.cos(ang), drawH * 0.5 * Math.sin(ang));
    if (effId === 'shadowCasting') {
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.72)');
    } else {
      g.addColorStop(0, 'rgba(255,240,200,0.34)');
      g.addColorStop(1, 'rgba(0,0,0,0.2)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else if (effId === 'lightSweep') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const pos = ((localTime * 0.65 * speed) % 1.6) - 0.3;
    const cx = -drawW / 2 + pos * drawW;
    const g = ctx.createLinearGradient(cx - drawW * 0.18, -drawH / 2, cx + drawW * 0.18, drawH / 2);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.48)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else if (effId === 'lightLeak') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createLinearGradient(-drawW / 2, -drawH / 2, drawW * 0.25, drawH * 0.3);
    g.addColorStop(0, 'rgba(255,90,30,0.62)');
    g.addColorStop(0.5, 'rgba(255,190,60,0.24)');
    g.addColorStop(1, 'rgba(255,100,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else if (effId === 'animatedGradient') {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    const shift = Math.sin(localTime * 1.5 * speed) * 0.3;
    const g = ctx.createLinearGradient(-drawW * (0.5 + shift), -drawH / 2, drawW * (0.5 + shift), drawH / 2);
    g.addColorStop(0, 'rgba(124,42,232,0.55)');
    g.addColorStop(0.5, 'rgba(229,96,255,0.35)');
    g.addColorStop(1, 'rgba(0,168,239,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  // G. Procedural Particles & Environment
  else if (effId === 'smoke' || effId === 'fog' || effId === 'mist' || effId === 'clouds') {
    ctx.save();
    const count = effId === 'fog' ? 5 : 4;
    for (let i = 0; i < count; i += 1) {
      const drift = Math.sin(localTime * (0.5 + i * 0.15) * speed + i) * drawW * 0.18;
      const cy = effId === 'fog' ? drawH * 0.24 : effId === 'clouds' ? -drawH * 0.2 + i * drawH * 0.14 : (i - 1.5) * drawH * 0.16;
      const r = drawW * (effId === 'fog' ? 0.65 : 0.45);
      const g = ctx.createRadialGradient(drift, cy, 10, drift, cy, r);
      const op = effId === 'mist' ? 0.22 : effId === 'fog' ? 0.38 : 0.3;
      g.addColorStop(0, `rgba(225,232,245,${Math.min(0.65, op * intensity)})`);
      g.addColorStop(1, 'rgba(225,232,245,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    }
    ctx.restore();
  } else if (effId === 'rain') {
    ctx.save();
    ctx.strokeStyle = 'rgba(190,220,255,0.65)';
    ctx.lineWidth = 1.6;
    const count = Math.round(55 * intensity);
    for (let i = 0; i < count; i += 1) {
      const x = (prng(i * 3) - 0.5) * drawW;
      const y = (((prng(i * 7) + localTime * 1.9) % 1) - 0.5) * drawH;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 20); ctx.stroke();
    }
    ctx.restore();
  } else if (effId === 'snow' || effId === 'dust' || effId === 'floatingParticles' || effId === 'fireflies' || effId === 'bokeh' || effId === 'starfield') {
    ctx.save();
    if (effId === 'fireflies' || effId === 'bokeh') ctx.globalCompositeOperation = 'screen';
    const count = effId === 'bokeh' ? 18 : effId === 'starfield' ? 75 : Math.round(40 * intensity);
    for (let i = 0; i < count; i += 1) {
      const sx = (prng(i * 5) - 0.5) * drawW + Math.sin(localTime * 1.4 + i) * 14;
      const speedY = effId === 'snow' ? 0.35 : effId === 'starfield' ? 0 : -0.15;
      const sy = (((prng(i * 11) + localTime * speedY + 10) % 1) - 0.5) * drawH;
      const rad = effId === 'bokeh' ? 10 + prng(i * 13) * 24 : effId === 'starfield' ? 1 + prng(i * 13) * 2 : 2 + prng(i * 13) * 3.5;
      ctx.fillStyle = effId === 'fireflies' ? 'rgba(210,255,95,0.75)'
        : effId === 'bokeh' ? `hsla(${(i * 37) % 360},85%,70%,0.28)`
        : effId === 'dust' ? 'rgba(255,235,190,0.45)'
        : 'rgba(255,255,255,0.78)';
      ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else if (effId === 'fire' || effId === 'sparks' || effId === 'embers') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if (effId === 'fire') {
      const g = ctx.createLinearGradient(0, drawH / 2, 0, -drawH * 0.15);
      g.addColorStop(0, 'rgba(255,110,15,0.78)');
      g.addColorStop(0.5, 'rgba(255,45,10,0.36)');
      g.addColorStop(1, 'rgba(255,45,10,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    }
    const count = Math.round(35 * intensity);
    for (let i = 0; i < count; i += 1) {
      const x = (prng(i * 9) - 0.5) * drawW + Math.sin(localTime * 3 + i) * 12;
      const y = (0.5 - ((prng(i * 13) + localTime * 0.7) % 1)) * drawH;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,195,60,0.9)' : 'rgba(255,85,20,0.85)';
      ctx.beginPath(); ctx.arc(x, y, effId === 'embers' ? 3 : 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else if (effId === 'confetti') {
    ctx.save();
    const cols = ['#ff5ec4', '#7c2ae8', '#00a8ef', '#ffd026', '#37ba9d'];
    for (let i = 0; i < 45; i += 1) {
      const x = (prng(i * 4) - 0.5) * drawW;
      const y = (((prng(i * 6) + localTime * 0.55) % 1) - 0.5) * drawH;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(localTime * 4 + i);
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(-5, -3, 10, 6);
      ctx.restore();
    }
    ctx.restore();
  } else if (effId === 'lightning') {
    ctx.save();
    const flash = Math.sin(localTime * 11 * speed) > 0.75;
    if (flash) {
      ctx.fillStyle = 'rgba(210,230,255,0.22)';
      ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    }
    ctx.strokeStyle = '#d9f2ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -drawH / 2);
    for (let k = 1; k <= 6; k += 1) {
      ctx.lineTo((prng(k + Math.floor(localTime * 5)) - 0.5) * drawW * 0.35, -drawH / 2 + (k / 6) * drawH);
    }
    ctx.stroke();
    ctx.restore();
  } else if (effId === 'energyWaves') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = '#2abcff';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      const p = (localTime * 0.7 * speed + i * 0.25) % 1;
      ctx.globalAlpha = 1 - p;
      ctx.beginPath(); ctx.arc(0, 0, p * Math.max(drawW, drawH) * 0.55, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  } else if (effId === 'speedLines') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i += 1) {
      const y = (prng(i * 8) - 0.5) * drawH;
      const x = (((prng(i * 3) + localTime * 2.5 * speed) % 1) - 0.5) * drawW;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + drawW * 0.25, y); ctx.stroke();
    }
    ctx.restore();
  } else if (effId === 'radialSpeedLines') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    const radMax = Math.hypot(drawW, drawH) * 0.55;
    for (let i = 0; i < 28; i += 1) {
      const a = (i / 28) * Math.PI * 2 + Math.floor(localTime * 12 * speed) * 0.1;
      const r0 = radMax * (0.45 + prng(i) * 0.15);
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * radMax, Math.sin(a) * radMax); ctx.stroke();
    }
    ctx.restore();
  } else if (effId === 'particleDissolve') {
    ctx.save();
    ctx.fillStyle = '#090911';
    const bs = 10;
    const thresh = 0.25 + 0.45 * Math.abs(Math.sin(localTime * 0.8));
    for (let y = -drawH / 2; y < drawH / 2; y += bs) {
      for (let x = -drawW / 2; x < drawW / 2; x += bs) {
        if (prng(x * 31 + y * 17) < thresh * 0.45 * intensity) ctx.fillRect(x, y, bs, bs);
      }
    }
    ctx.restore();
  }

  // I. Camera & Depth blur/focus passes
  else if (effId === 'depthOfField' || effId === 'cameraFocus' || effId === 'rackFocus' || effId === 'cameraBackgroundBlur' || effId === 'backgroundBlur' || effId === 'tiltShift' || effId === 'foregroundBlur' || effId === 'nearFarClipping') {
    ctx.save();
    ctx.filter = `blur(${Math.round(8 * intensity)}px)`;
    if (effId === 'tiltShift') {
      ctx.beginPath();
      ctx.rect(-drawW / 2, -drawH / 2, drawW, drawH * 0.3);
      ctx.rect(-drawW / 2, drawH * 0.2, drawW, drawH * 0.3);
      ctx.clip();
      ctx.drawImage(drawable, -drawW / 2, -drawH / 2, drawW, drawH);
    } else if (effId === 'foregroundBlur') {
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(drawW, drawH) * 0.28, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(drawable, -drawW / 2, -drawH / 2, drawW, drawH);
    } else {
      const rFocus = effId === 'rackFocus'
        ? Math.min(drawW, drawH) * (0.2 + 0.18 * Math.sin(localTime * 2 * speed))
        : Math.min(drawW, drawH) * 0.32;
      ctx.beginPath();
      ctx.rect(-drawW / 2, -drawH / 2, drawW, drawH);
      ctx.arc(0, 0, Math.max(20, rFocus), 0, Math.PI * 2, true);
      ctx.clip('evenodd');
      ctx.drawImage(drawable, -drawW / 2, -drawH / 2, drawW, drawH);
      if (effId === 'nearFarClipping') {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
      }
    }
    ctx.restore();
  }

  // K. Extended Section 5 & VR overlays
  else if (effId === 'cap360TopBottom') {
    ctx.save();
    ctx.fillStyle = '#0e0e18';
    const capH = drawH * 0.14 * Math.min(1.6, intensity);
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, capH);
    ctx.fillRect(-drawW / 2, drawH / 2 - capH, drawW, capH);
    ctx.restore();
  } else if (effId === 'gridOverlay') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 1;
    const cols = 3, rows = 3;
    for (let i = 1; i < cols; i += 1) {
      const x = -drawW / 2 + (drawW * i) / cols;
      ctx.beginPath(); ctx.moveTo(x, -drawH / 2); ctx.lineTo(x, drawH / 2); ctx.stroke();
    }
    for (let j = 1; j < rows; j += 1) {
      const y = -drawH / 2 + (drawH * j) / rows;
      ctx.beginPath(); ctx.moveTo(-drawW / 2, y); ctx.lineTo(drawW / 2, y); ctx.stroke();
    }
    ctx.restore();
  } else if (effId === 'timerOverlay') {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.roundRect(-72, -drawH / 2 + 12, 144, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const sec = Math.max(0, localTime).toFixed(2);
    ctx.fillText(`00:${sec.padStart(5, '0')}`, 0, -drawH / 2 + 29);
    ctx.restore();
  } else if (effId === 'gpsGraphics') {
    ctx.save();
    ctx.fillStyle = 'rgba(12,18,28,0.72)';
    ctx.roundRect(-drawW / 2 + 14, drawH / 2 - 58, 196, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#4de1c1';
    ctx.font = '600 12px monospace';
    ctx.fillText(`SPD ${Math.round(38 + Math.sin(localTime) * 14)} km/h | ALT 142m`, -drawW / 2 + 22, drawH / 2 - 39);
    ctx.fillStyle = '#d8dce8';
    ctx.fillText(`37.7749° N  122.4194° W`, -drawW / 2 + 22, drawH / 2 - 22);
    ctx.restore();
  } else if (effId === 'oldFilmProjector' || effId === 'oldFilmDust' || effId === 'oldFilmGrain' || effId === 'oldFilmScratches') {
    ctx.save();
    if (effId === 'oldFilmProjector') {
      const gate = 0.85 + 0.15 * Math.sin(localTime * 22 * speed);
      ctx.fillStyle = `rgba(25,18,8,${0.18 * (1.2 - gate)})`;
      ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    }
    const count = effId === 'oldFilmGrain' ? 85 : 28;
    ctx.fillStyle = 'rgba(255,250,235,0.45)';
    for (let i = 0; i < count; i += 1) {
      const rx = (prng(i * 19 + Math.floor(localTime * 15)) - 0.5) * drawW;
      const ry = (prng(i * 37 + Math.floor(localTime * 15)) - 0.5) * drawH;
      if (effId === 'oldFilmScratches') {
        ctx.fillRect(rx, -drawH / 2, 1.2, drawH);
      } else {
        ctx.fillRect(rx, ry, effId === 'oldFilmDust' ? 3 : 1.5, effId === 'oldFilmDust' ? 3 : 1.5);
      }
    }
    ctx.restore();
  } else if (effId === 'vertigo') {
    ctx.save();
    ctx.globalAlpha = 0.34;
    for (let k = 1; k <= 3; k += 1) {
      const s = 1 + Math.sin(localTime * 2.5 * speed + k) * 0.08 * intensity;
      ctx.drawImage(drawable, (-drawW * s) / 2, (-drawH * s) / 2, drawW * s, drawH * s);
    }
    ctx.restore();
  } else if (effId === 'motionTracking') {
    ctx.save();
    const tx = Math.sin(localTime * 1.4) * drawW * 0.12;
    const ty = Math.cos(localTime * 1.1) * drawH * 0.08;
    ctx.strokeStyle = '#62a4ff';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(tx - 32, ty - 32, 64, 64);
    ctx.setLineDash([]);
    ctx.fillStyle = '#62a4ff';
    ctx.font = '600 10px sans-serif';
    ctx.fillText('TRACK LOCK', tx - 30, ty - 38);
    ctx.restore();
  } else if (effId === 'whiteBorderFrame' || effId === 'polaroidCard') {
    ctx.save();
    const isPolaroid = effId === 'polaroidCard';
    const borderCol = clip.customColor || '#ffffff';
    const pad = Math.max(5, Math.round(Math.min(drawW, drawH) * 0.022));
    const botPad = isPolaroid ? Math.round(pad * 3.1) : pad;
    ctx.shadowColor = 'rgba(0,0,0,0.68)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = pad;
    ctx.beginPath();
    ctx.roundRect(-drawW / 2 + pad / 2, -drawH / 2 + pad / 2, drawW - pad, drawH - pad, isPolaroid ? 4 : 10);
    ctx.stroke();
    if (isPolaroid) {
      ctx.shadowBlur = 0;
      ctx.fillStyle = borderCol;
      ctx.fillRect(-drawW / 2, drawH / 2 - botPad, drawW, botPad);
    }
    ctx.restore();
  } else if (effId === 'cinemaLetterbox') {
    ctx.save();
    const barH = Math.round(drawH * Math.min(0.22, 0.115 * Math.max(0.6, intensity)));
    ctx.fillStyle = '#040407';
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, barH);
    ctx.fillRect(-drawW / 2, drawH / 2 - barH, drawW, barH);
    ctx.restore();
  } else if (effId === 'softVignetteRed') {
    drawVignette(ctx, drawW, drawH, 'rgba(165, 6, 18, {a})', 0.9 * intensity, true);
  } else if (effId === 'bloodDrip') {
    ctx.save();
    drawVignette(ctx, drawW, drawH, 'rgba(120, 0, 8, {a})', 0.78 * intensity, false);
    const cols = 14;
    for (let i = 0; i < cols; i += 1) {
      const rx = -drawW / 2 + ((i + 0.5) / cols) * drawW + (prng(i * 7) - 0.5) * 12;
      const dropLen = (0.14 + prng(i * 19) * 0.34) * drawH * Math.min(1.4, intensity);
      const slide = (Math.sin(localTime * 0.9 + i) * 0.08 + 0.95) * dropLen;
      const rad = 5 + prng(i * 23) * 8;
      const g = ctx.createLinearGradient(rx, -drawH / 2, rx, -drawH / 2 + slide);
      g.addColorStop(0, 'rgba(125, 0, 10, 0.92)');
      g.addColorStop(1, 'rgba(195, 8, 22, 0.85)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(rx - rad * 0.55, -drawH / 2, rad * 1.1, slide, rad * 0.55);
      ctx.fill();
    }
    ctx.restore();
  } else if (effId === 'vhsTrackingError') {
    ctx.save();
    const bandY = -drawH / 2 + (((localTime * 0.42 * speed) % 1.2) - 0.1) * drawH;
    const bandH = Math.max(18, drawH * 0.11 * intensity);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(-drawW / 2, bandY, drawW, bandH);
    for (let i = 0; i < 36; i += 1) {
      const sx = (prng(i * 11 + Math.floor(localTime * 24)) - 0.5) * drawW;
      const sy = bandY + prng(i * 29 + Math.floor(localTime * 24)) * bandH;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(0,255,240,0.65)' : 'rgba(255,255,255,0.82)';
      ctx.fillRect(sx, sy, 10 + prng(i) * 28, 2);
    }
    ctx.restore();
  } else if (effId === 'numberRainBg') {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 6, 12, 0.52)';
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    const cols = 7;
    const rows = 9;
    const tick = Math.floor(localTime * 9 * speed);
    const fs = Math.max(12, Math.round(drawW / 22));
    ctx.font = `700 ${fs}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tokens = ['2882', '3100', '99.4', '0xF4', '1480', '88.1', '4040', '2755', 'A1', '0110', '999+', '0.02'];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const seed = r * 17 + c * 31 + tick * 7;
        const x = -drawW * 0.43 + (c / Math.max(1, cols - 1)) * drawW * 0.86;
        const y = -drawH * 0.43 + (r / Math.max(1, rows - 1)) * drawH * 0.86;
        const bright = prng(seed) > 0.65;
        ctx.fillStyle = bright ? 'rgba(255,255,255,0.78)' : 'rgba(175,188,225,0.28)';
        ctx.fillText(tokens[Math.floor(prng(seed + 3) * tokens.length)], x, y);
      }
    }
    ctx.restore();
  } else if (effId === 'bgFlicker') {
    ctx.save();
    const beatStep = Math.floor(localTime * 16 * speed);
    if (beatStep % 3 === 0) {
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.45, 0.22 * intensity)})`;
      ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    }
    ctx.restore();
  }
}
