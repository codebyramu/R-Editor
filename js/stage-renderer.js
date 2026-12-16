/**
 * Real-time Canvas 2D compositor supporting:
 * - Dynamic tracks & 26 track blend modes
 * - Per-clip combinable In / Loop / Out animations (0.2s - 5.0s)
 * - Keyframe interpolation & Custom Bezier / Easing evaluation + Speed Ramp
 * - Full 8-category Transitions + Outro transitions + Audio Crossfade
 * - Built-in Elements (1,199 Animated Emojis, 17 Callouts, 5 .rawr Intro Overlays)
 * - Rich / Vector / Secondary Text + 5 Live Audio Visualizers
 * - Web Audio DSP routing & per-clip media sync without asset collision
 */

import {
  EFFECTS,
  EFFECT_CATEGORIES,
  FILTERS,
  buildClipCssFilter,
  drawStyledVisual,
} from './effects-catalog.js';
import {
  evaluateClipAnimations,
  evaluateKeyframes,
  evaluateSpeedRamp,
} from './animations-engine.js';
import {
  TRANSITIONS,
  applyTransitionClip,
  computeTransitionState,
} from './transitions-catalog.js';
import { audioEngine, drawAudioVisualizer } from './audio-engine.js';
import {
  drawAnimatedIntroTemplate,
  drawCalloutGraphic,
} from './elements-library.js';

import { valueAt, motionTime } from './composition.js';

export { EFFECTS, EFFECT_CATEGORIES, FILTERS };

export const TRANSITION_PRESETS = Object.fromEntries(
  TRANSITIONS.map((t) => [t.id, { label: t.label, group: t.group }]),
);

function applyCrop(ctx, crop, width, height) {
  if (!crop) return;
  ctx.beginPath();
  ctx.rect(width * (crop.left / 100 - .5), height * (crop.top / 100 - .5),
    width * (1 - (crop.left + crop.right)/100), height * (1 - (crop.top + crop.bottom)/100));
  ctx.clip();
}

function computeClipEnvelope(clip, time) {
  let localTime = time - clip.start;
  const effId = clip.effectPreset || 'none';
  const speed = (clip.effectSpeed ?? 50) / 50;
  const intensity = (clip.effectIntensity ?? 50) / 50;

  if (effId === 'frameFreeze') localTime = 0;
  else if (effId === 'frameSkipping' || effId === 'choppyEffect') {
    const step = 1 / Math.max(2, Math.round((effId === 'choppyEffect' ? 4 : 6) * speed));
    localTime = Math.floor(localTime / step) * step;
  }

  let alpha = evaluateKeyframes(clip.keyframes?.opacity, localTime, clip.opacity ?? 1);
  const fadeIn = Math.max(0, clip.fadeIn || 0);
  const fadeOut = Math.max(0, clip.fadeOut || 0);
  if (fadeIn > 0 && localTime < fadeIn) alpha *= Math.max(0, localTime / fadeIn);
  if (fadeOut > 0 && clip.duration - localTime < fadeOut) alpha *= Math.max(0, (clip.duration - localTime) / fadeOut);

  let offsetX = 0;
  let offsetY = 0;
  let scaleX = 1;
  let scaleY = 1;
  let rotBoost = 0;
  let extraBlur = 0;

  // Effect motion/camera transforms
  if (effId === 'rotate') rotBoost += clip.effectAngle ?? 12;
  else if (effId === 'pulse') {
    const s = 1 + 0.08 * Math.sin(localTime * 6 * speed);
    scaleX *= s; scaleY *= s;
  } else if (effId === 'flash') {
    alpha *= 0.62 + 0.38 * Math.abs(Math.sin(localTime * 10 * speed));
  } else if (effId === 'strobe') {
    alpha *= Math.sin(localTime * 28 * speed) > 0 ? 1 : 0.15;
  } else if (effId === 'spin') {
    rotBoost += localTime * 45 * speed;
  } else if (effId === 'slowZoom' || effId === 'cameraZoom' || effId === 'cameraDolly') {
    const s = 1 + Math.min(0.38, localTime * 0.055 * speed);
    scaleX *= s; scaleY *= s;
  } else if (effId === 'slowZoomRandom' || effId === 'parallax') {
    const s = 1 + Math.min(0.32, localTime * 0.045 * speed);
    scaleX *= s; scaleY *= s;
    offsetX += Math.sin(localTime * 0.7 * speed) * 0.035;
    offsetY += Math.cos(localTime * 0.6 * speed) * 0.035;
  } else if (effId === 'crashZoom') {
    const dur = Math.max(0.15, 0.45 / speed);
    const s = localTime < dur ? 1.55 - 0.55 * (localTime / dur) : 1;
    scaleX *= s; scaleY *= s;
  } else if (effId === 'cameraShake' || effId === 'camera25dShake' || effId === 'frameJitter') {
    const amp = (effId === 'frameJitter' ? 0.008 : 0.018) * intensity;
    offsetX += Math.sin(localTime * 34) * amp;
    offsetY += Math.cos(localTime * 41) * amp;
    rotBoost += Math.sin(localTime * 27) * 1.4 * intensity;
  } else if (effId === 'earthquakeShake') {
    offsetX += Math.sin(localTime * 58) * 0.045 * intensity;
    offsetY += Math.cos(localTime * 63) * 0.04 * intensity;
    rotBoost += Math.sin(localTime * 47) * 3.2 * intensity;
  } else if (effId === 'horizontalShake') {
    offsetX += Math.sin(localTime * 48) * 0.04 * intensity;
  } else if (effId === 'verticalShake') {
    offsetY += Math.sin(localTime * 48) * 0.04 * intensity;
  } else if (effId === 'bounce') {
    offsetY -= Math.abs(Math.sin(localTime * 4.5 * speed)) * 0.08;
  } else if (effId === 'swing') {
    rotBoost += Math.sin(localTime * 3.5 * speed) * 10;
  } else if (effId === 'wiggle') {
    offsetX += Math.sin(localTime * 11 * speed) * 0.018;
    offsetY += Math.cos(localTime * 13 * speed) * 0.018;
    rotBoost += Math.sin(localTime * 9 * speed) * 3.5;
  } else if (effId === 'floating') {
    offsetY += Math.sin(localTime * 2.2 * speed) * 0.04;
  } else if (effId === 'breathing') {
    offsetY += Math.sin(localTime * 1.8 * speed) * 0.02;
    const s = 1 + 0.03 * Math.sin(localTime * 1.8 * speed);
    scaleX *= s; scaleY *= s;
  } else if (effId === 'stretch') {
    const d = 0.16 * Math.sin(localTime * 5 * speed);
    scaleX *= 1 + d; scaleY *= 1 - d * 0.5;
  } else if (effId === 'squash') {
    const d = 0.16 * Math.sin(localTime * 5 * speed);
    scaleY *= 1 + d; scaleX *= 1 - d * 0.5;
  } else if (effId === 'cameraPan') {
    offsetX += Math.sin(localTime * 0.9 * speed) * 0.09;
    scaleX *= 1.15; scaleY *= 1.15;
  } else if (effId === 'cameraTilt') {
    offsetY += Math.sin(localTime * 0.9 * speed) * 0.09;
    scaleX *= 1.15; scaleY *= 1.15;
  } else if (effId === 'cameraRoll') {
    rotBoost += Math.sin(localTime * 1.6 * speed) * 6;
    scaleX *= 1.12; scaleY *= 1.12;
  } else if (effId === 'cameraOrbit') {
    offsetX += Math.sin(localTime * 1.4 * speed) * 0.05;
    offsetY += Math.cos(localTime * 1.4 * speed) * 0.03;
    scaleX *= 1.1; scaleY *= 1.1;
  } else if (effId === 'depth25d') {
    scaleX *= 1.08 + 0.04 * Math.sin(localTime * 1.5);
    scaleY *= 1.08 + 0.04 * Math.sin(localTime * 1.5);
  } else if (effId === 'rotation3d') {
    scaleX *= Math.cos(localTime * 2.4 * speed);
  } else if (effId === 'orthographicProjection') {
    scaleX *= 0.88; scaleY *= 0.88;
  } else if (effId === 'perspectiveProjection') {
    scaleX *= 1.06; scaleY *= 0.94;
  } else if (effId === 'autoVideoFade') {
    if (localTime < 0.5) alpha *= localTime / 0.5;
    if (clip.duration - localTime < 0.5) alpha *= Math.max(0, (clip.duration - localTime) / 0.5);
  }

  // Combinable Per-Clip Preset Animations (In + Loop + Out)
  const anim = evaluateClipAnimations(clip, localTime);
  alpha *= anim.alpha;
  offsetX += anim.dx;
  offsetY += anim.dy;
  scaleX *= anim.scale;
  scaleY *= anim.scale;
  rotBoost += anim.rot;
  extraBlur += anim.blurPx;

  // Full Transitions Engine (begin / between / end)
  const trans = computeTransitionState(clip, localTime);
  let clipMode = null;
  let flashOverlay = null;
  if (trans) {
    alpha *= trans.alpha;
    offsetX += trans.dx;
    offsetY += trans.dy;
    scaleX *= trans.scaleX;
    scaleY *= trans.scaleY;
    rotBoost += trans.rot;
    extraBlur += trans.blurPx;
    clipMode = trans.clipMode;
    flashOverlay = trans.flashOverlay;
  }

  return { localTime, alpha, offsetX, offsetY, scaleX, scaleY, rotBoost, extraBlur, clipMode, flashOverlay };
}

export class StageRenderer {
  constructor(canvas, getState) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.getState = getState;
    this.trailMap = new Map();
    this.clipMediaCache = new Map(); // clipId -> { assetId, el }
  }

  getPlayableElement(clip, asset) {
    if (!asset?.element) return null;
    if (asset.type !== 'video' && asset.type !== 'audio') return asset.element;
    // Key by clipId so detached audio & video referencing the same assetId never fight over currentTime/mute
    let cached = this.clipMediaCache.get(clip.id);
    if (!cached || cached.assetId !== asset.id) {
      const cloned = asset.element.cloneNode(true);
      cloned.preload = 'auto';
      cloned.crossOrigin = 'anonymous';
      cloned.playsInline = true;
      cached = { assetId: asset.id, el: cloned };
      this.clipMediaCache.set(clip.id, cached);
      audioEngine.connectElement(clip.id, cloned);
    }
    return cached.el;
  }

  captureTrailFrame(clipId, sourceEl) {
    let list = this.trailMap.get(clipId);
    if (!list) {
      list = [];
      this.trailMap.set(clipId, list);
    }
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 90;
    try {
      c.getContext('2d').drawImage(sourceEl, 0, 0, 160, 90);
      list.push(c);
      if (list.length > 4) list.shift();
    } catch {}
    return list;
  }

  getActiveClipsByTrack(project, time) {
    const byTrack = new Map();
    for (const tId of (project.trackOrder || ['text', 'overlay', 'video', 'audio'])) {
      byTrack.set(tId, []);
    }
    for (const clip of project.clips) {
      if (time >= clip.start && time < clip.start + clip.duration) {
        if (!byTrack.has(clip.track)) byTrack.set(clip.track, []);
        byTrack.get(clip.track).push(clip);
      }
    }
    return byTrack;
  }

  drawElementClip(ctx, clip, time, width, height, trackBlend = 'source-over') {
    const env = computeClipEnvelope(clip, time);
    if (env.alpha <= 0.002) return;

    const kfX = evaluateKeyframes(clip.keyframes?.x, env.localTime, clip.x ?? 0);
    const kfY = evaluateKeyframes(clip.keyframes?.y, env.localTime, clip.y ?? 0);
    const kfScale = evaluateKeyframes(clip.keyframes?.scale, env.localTime, (clip.scale ?? 100) / 100);
    const kfRot = evaluateKeyframes(clip.keyframes?.rotation, env.localTime, clip.rotation ?? 0);

    const posX = width / 2 + (kfX / 100) * width + env.offsetX * width;
    const posY = height / 2 + (kfY / 100) * height + env.offsetY * height;
    const ed = clip.elementData;

    ctx.save();
    if (env.clipMode) applyTransitionClip(ctx, env.clipMode, width, height);
    ctx.globalCompositeOperation = clip.blendMode || trackBlend || 'source-over';
    ctx.globalAlpha = Math.max(0, Math.min(1, env.alpha));
    if (env.extraBlur > 0.2) ctx.filter = `blur(${env.extraBlur.toFixed(1)}px)`;
    ctx.translate(posX, posY);
    ctx.rotate(((kfRot + env.rotBoost) * Math.PI) / 180);
    ctx.scale(env.scaleX * kfScale, env.scaleY * kfScale);

    applyCrop(ctx,clip.crop,width,height);
    if (ed.kind === 'emoji') {
      const bounce = 1 + 0.1 * Math.sin(env.localTime * 6);
      ctx.scale(bounce, bounce);
      const sz = Math.round(height * 0.28);
      ctx.font = `${sz}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ed.char, 0, 0);
    } else if (ed.kind === 'callout') {
      drawCalloutGraphic(ctx, ed.graphicId, width * 0.36, height * 0.36, env.localTime);
    } else if (ed.kind === 'introRawr') {
      drawAnimatedIntroTemplate(ctx, ed.templateId, width, height, env.localTime, clip.duration);
    } else if (ed.kind === 'visualizer') {
      drawAudioVisualizer(ctx, ed.mode || 'spectrum', width, height, env.localTime, ed.color || '#974cff');
    }
    ctx.restore();
  }

  drawLayer(ctx, source, assets, time, width, height, blend, depth = 0) {
    const clip = {...source};
    const local = motionTime(clip, time);
    for (const prop of Object.keys(clip.keyframes || {})) {
      if (['exposure','contrast','saturation','effectIntensity','effectSpeed','effectAngle','chromaThreshold','bwThreshold','filterIntensity'].includes(prop)) clip[prop] = valueAt(clip, prop, local);
    }
    if (clip.motionOffset) {
      clip.keyframes = Object.fromEntries(Object.entries(clip.keyframes || {}).map(([p,keys]) =>
        [p, keys.map(k => ({...k, time:k.time - clip.motionOffset}))]));
    }
    if (clip.children) {
      this.buffers ??= [];
      const buffer = this.buffers[depth] ??= document.createElement('canvas');
      if (buffer.width !== width || buffer.height !== height) {buffer.width = width; buffer.height = height;}
      const inner = buffer.getContext('2d');
      inner.clearRect(0,0,width,height);
      const t = time - clip.start + (clip.trimStart || 0);
      inner.save();
      const zoom = valueAt(source,'zoom',local);
      inner.translate(width * (.5 + valueAt(source,'cameraX',local)/100), height * (.5 + valueAt(source,'cameraY',local)/100));
      inner.rotate(valueAt(source,'roll',local)*Math.PI/180);
      inner.scale(zoom,zoom);
      inner.translate(-width/2,-height/2);
      for (let i = clip.children.length-1; i >= 0; i--) {
        const child = clip.children[i];
        if (!child.sourceTrackMeta?.hidden && t >= child.start && t < child.start + child.duration)
          this.drawLayer(inner, child, assets, t, width, height, child.sourceTrackMeta?.blendMode, depth+1);
      }
      inner.restore();
      clip.focusBlur = valueAt(source,'focus',local);
      this.drawVisualClip(ctx, clip, {element:buffer,width,height}, time,width,height,blend);
    } else if (clip.text || clip.track.startsWith('text')) {
      this.drawTextClip(ctx,clip,time,width,height,blend);
    } else if (clip.mediaType !== 'audio') {
      this.drawVisualClip(ctx,clip,assets.get(clip.assetId),time,width,height,blend);
    }
  }

  drawVisualClip(ctx, clip, asset, time, width, height, trackBlend = 'source-over') {
    if (clip.elementData) {
      this.drawElementClip(ctx, clip, time, width, height, trackBlend);
      return;
    }
    const el = asset?.type === 'video' ? this.getPlayableElement(clip, asset) : asset?.element;
    if (!el) return;
    const srcW = asset.width || el.videoWidth || el.naturalWidth || width;
    const srcH = asset.height || el.videoHeight || el.naturalHeight || height;
    if (!srcW || !srcH) return;

    const env = computeClipEnvelope(clip, time);
    if (env.alpha <= 0.002) return;

    const fitScale = Math.min(width / srcW, height / srcH);
    const kfScale = evaluateKeyframes(clip.keyframes?.scale, env.localTime, (clip.scale ?? 100) / 100);
    const kfX = evaluateKeyframes(clip.keyframes?.x, env.localTime, clip.x ?? 0);
    const kfY = evaluateKeyframes(clip.keyframes?.y, env.localTime, clip.y ?? 0);
    const kfRot = evaluateKeyframes(clip.keyframes?.rotation, env.localTime, clip.rotation ?? 0);

    const drawW = srcW * fitScale * kfScale;
    const drawH = srcH * fitScale * kfScale;
    const posX = width / 2 + (kfX / 100) * width + env.offsetX * width;
    const posY = height / 2 + (kfY / 100) * height + env.offsetY * height;
    const rad = ((kfRot + env.rotBoost) * Math.PI) / 180;

    const effId = clip.effectPreset || 'none';
    const needsTrail = ['motionTrail', 'ghosting', 'echo', 'timeEcho'].includes(effId);
    const trailFrames = needsTrail ? this.captureTrailFrame(clip.id, el) : null;

    ctx.save();
    if (env.clipMode) applyTransitionClip(ctx, env.clipMode, width, height);
    ctx.globalCompositeOperation = clip.blendMode || trackBlend || 'source-over';
    ctx.globalAlpha = Math.max(0, Math.min(1, env.alpha));
    const baseFilter = buildClipCssFilter(clip, env.localTime);
    env.extraBlur += clip.focusBlur || 0;
    ctx.filter = env.extraBlur > 0.2
      ? `${baseFilter === 'none' ? '' : `${baseFilter} `}blur(${env.extraBlur.toFixed(1)}px)`
      : baseFilter;
    ctx.translate(posX, posY);
    ctx.rotate(rad);
    ctx.scale(env.scaleX, env.scaleY);

    applyCrop(ctx,clip.crop,drawW,drawH);
    drawStyledVisual({
      ctx,
      sourceEl: el,
      clip,
      localTime: env.localTime,
      drawW,
      drawH,
      stageW: width,
      stageH: height,
      trailFrames,
    });

    ctx.restore();

    if (env.flashOverlay) {
      ctx.save();
      ctx.fillStyle = env.flashOverlay;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  drawTextClip(ctx, clip, time, width, height, trackBlend = 'source-over') {
    const env = computeClipEnvelope(clip, time);
    if (env.alpha <= 0.002) return;

    const textCfg = clip.text || {};
    let textStr = textCfg.content || 'Text';
    const anim = textCfg.animation || 'none';
    const animDur = 0.55;
    let animOffsetY = 0;
    let animScale = 1;
    let animAlpha = 1;

    if (anim !== 'none' && env.localTime < animDur) {
      const p = Math.max(0, Math.min(1, env.localTime / animDur));
      const eased = 1 - Math.pow(1 - p, 3);
      if (anim === 'fade') animAlpha = eased;
      else if (anim === 'slideUp') { animAlpha = eased; animOffsetY = (1 - eased) * 32; }
      else if (anim === 'zoom') { animAlpha = eased; animScale = 0.75 + 0.25 * eased; }
      else if (anim === 'typewriter') {
        const len = Math.max(1, Math.floor(textStr.length * p));
        textStr = `${textStr.slice(0, len)}${Math.floor(env.localTime * 6) % 2 === 0 ? '|' : ''}`;
      }
    } else if (textCfg.stylePreset === 'typewriter' && env.localTime < 2.2) {
      const p = Math.min(1, env.localTime / 1.8);
      textStr = `${textStr.slice(0, Math.max(1, Math.floor(textStr.length * p)))}${Math.floor(env.localTime * 5) % 2 === 0 ? '|' : ''}`;
    }

    const fontSize = ((textCfg.fontSize || 48) * width) / 1280;
    const fontWeight = textCfg.fontWeight || '700';
    const fontStyle = textCfg.italic ? 'italic' : 'normal';
    const fontFamily = textCfg.fontFamily || '"Segoe UI Variable", "Segoe UI", sans-serif';
    const align = textCfg.align || 'center';
    const lines = textStr.split('\n');
    const lineHeight = fontSize * 1.24;

    const kfX = evaluateKeyframes(clip.keyframes?.x, env.localTime, clip.x ?? 0);
    const kfY = evaluateKeyframes(clip.keyframes?.y, env.localTime, clip.y ?? 0);
    const kfScale = evaluateKeyframes(clip.keyframes?.scale, env.localTime, (clip.scale ?? 100) / 100);
    const kfRot = evaluateKeyframes(clip.keyframes?.rotation, env.localTime, clip.rotation ?? 0);

    const posX = width / 2 + (kfX / 100) * width + env.offsetX * width;
    const posY = height / 2 + (kfY / 100) * height + animOffsetY + env.offsetY * height;

    ctx.save();
    ctx.globalCompositeOperation = clip.blendMode || trackBlend || 'source-over';
    ctx.globalAlpha = Math.max(0, Math.min(1, env.alpha * animAlpha));
    ctx.filter = buildClipCssFilter(clip, env.localTime);
    ctx.translate(posX, posY);
    ctx.rotate(((kfRot + env.rotBoost) * Math.PI) / 180);
    ctx.scale(animScale * env.scaleX * kfScale, animScale * env.scaleY * kfScale);
    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';

    const blockH = lines.length * lineHeight;
    const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 60);

    applyCrop(ctx,clip.crop,maxLineW,blockH);
    if (textCfg.bgEnabled && textCfg.bgColor) {
      const padX = fontSize * 0.48;
      const padY = fontSize * 0.28;
      ctx.fillStyle = textCfg.bgColor;
      const boxX = align === 'left' ? -padX : align === 'right' ? -maxLineW - padX : -maxLineW / 2 - padX;
      ctx.beginPath();
      ctx.roundRect(boxX, -blockH / 2 - padY, maxLineW + padX * 2, blockH + padY * 2, textCfg.stylePreset === 'circular' ? 999 : 8);
      ctx.fill();
    }

    if (textCfg.shadowBlur > 0) {
      ctx.shadowColor = 'rgba(0,0,0,0.78)';
      ctx.shadowBlur = textCfg.shadowBlur;
      ctx.shadowOffsetY = 2;
    }

    const hasHtml = textCfg.richHtml && /<\/?(b|i|u|span)/i.test(textStr);
    lines.forEach((line, idx) => {
      const y = (idx - (lines.length - 1) / 2) * lineHeight;
      if (!hasHtml) {
        if ((textCfg.outlineWidth || 0) > 0) {
          ctx.lineWidth = textCfg.outlineWidth;
          ctx.strokeStyle = textCfg.outlineColor || '#090911';
          ctx.strokeText(line, 0, y);
        }
        ctx.fillStyle = textCfg.color || '#ffffff';
        ctx.fillText(line, 0, y);
      } else {
        // Parse lightweight inline Rich Text spans (<b>, <i>, <span style="color:...">)
        const doc = new DOMParser().parseFromString(`<div>${line}</div>`, 'text/html');
        const runs = [];
        const walk = (n, cur) => {
          if (n.nodeType === 3) {
            if (n.textContent) runs.push({ txt: n.textContent, ...cur });
          } else if (n.nodeType === 1) {
            const tag = n.tagName;
            const next = {
              bold: cur.bold || tag === 'B' || tag === 'STRONG',
              italic: cur.italic || tag === 'I' || tag === 'EM',
              color: (tag === 'SPAN' && n.style?.color) ? n.style.color : cur.color,
            };
            n.childNodes.forEach((ch) => walk(ch, next));
          }
        };
        walk(doc.body.firstChild, { bold: fontWeight === '700' || fontWeight === '800', italic: Boolean(textCfg.italic), color: textCfg.color || '#ffffff' });
        const widths = runs.map((r) => {
          ctx.font = `${r.italic ? 'italic' : 'normal'} ${r.bold ? '800' : '500'} ${fontSize}px ${fontFamily}`;
          return ctx.measureText(r.txt).width;
        });
        const tot = widths.reduce((a, b) => a + b, 0);
        let curX = align === 'left' ? 0 : align === 'right' ? -tot : -tot / 2;
        ctx.textAlign = 'left';
        runs.forEach((r, ri) => {
          ctx.font = `${r.italic ? 'italic' : 'normal'} ${r.bold ? '800' : '500'} ${fontSize}px ${fontFamily}`;
          ctx.fillStyle = r.color;
          ctx.fillText(r.txt, curX, y);
          curX += widths[ri];
        });
        ctx.textAlign = align;
      }
    });

    if (textCfg.secondaryText) {
      ctx.font = `500 ${Math.round(fontSize * 0.56)}px ${fontFamily}`;
      ctx.fillStyle = textCfg.secondaryColor || '#c5b8e8';
      ctx.fillText(textCfg.secondaryText, 0, (blockH / 2) + fontSize * 0.45);
    }
    ctx.restore();
  }

  syncMediaElements(project, time, isPlaying, previewMuted) {
    const assetMap = new Map(project.mediaLibrary.map((a) => [a.id, a]));
    const activeIds = new Set();

    const flatten = (clips, clock, muted, gain = 1) => clips.flatMap(c => {
      if (clock < c.start || clock >= c.start + c.duration) return [];
      const silent = muted || c.muted || c.sourceTrackMeta?.muted;
      if (c.children) return flatten(c.children, clock - c.start + (c.trimStart || 0), silent || project.tracks[c.track]?.muted,gain * valueAt(c,'volume',motionTime(c,clock)));
      return [{...c, start:time - (clock - c.start), muted:silent, parentGain:gain}];
    });
    for (const clip of flatten(project.clips, time, false)) {
      if (!clip.assetId) continue;
      const asset = assetMap.get(clip.assetId);
      if (!asset || (asset.type !== 'video' && asset.type !== 'audio')) continue;
      const el = this.getPlayableElement(clip, asset);
      if (!el) continue;

      const isActive = time >= clip.start && time < clip.start + clip.duration;
      if (!isActive) {
        if (!el.paused) el.pause();
        continue;
      }
      activeIds.add(clip.id);

      const trackMuted = project.tracks?.[clip.track]?.muted;
      const shouldMute = previewMuted || trackMuted || !!clip.muted || !isPlaying;
      const { alpha, localTime } = computeClipEnvelope(clip, time);
      const kfVol = evaluateKeyframes(clip.keyframes?.volume, localTime + (clip.motionOffset || 0), clip.volume ?? 1);
      const effectiveGain = shouldMute ? 0 : Math.max(0, Math.min(2, kfVol * alpha * clip.parentGain));

      // Keep HTMLMediaElement audible only if Web Audio DSP isn't capturing it, otherwise route through audioEngine
      if (audioEngine.nodes.has(clip.id)) {
        el.muted = false;
        el.volume = 1;
        audioEngine.applyClipDsp(clip, effectiveGain, shouldMute);
      } else {
        el.muted = shouldMute;
        el.volume = Math.min(1, effectiveGain);
      }

      const pitchSt = clip.audioDsp?.pitch ?? 0;
      const pitchRatio = pitchSt !== 0 ? Math.pow(2, pitchSt / 12) : 1;
      if ('preservesPitch' in el) el.preservesPitch = pitchSt === 0;
      const speed = evaluateSpeedRamp(clip, localTime) * pitchRatio;
      if (Math.abs(el.playbackRate - speed) > 0.02) el.playbackRate = Math.max(0.25, Math.min(4, speed));

      const targetMediaTime = (clip.trimStart || 0) + localTime * (clip.speed ?? 1);
      const drift = Math.abs((el.currentTime || 0) - targetMediaTime);

      if (clip.effectPreset === 'frameFreeze') {
        if (!el.paused) el.pause();
        if (drift > 0.04 && Number.isFinite(targetMediaTime)) {
          try { el.currentTime = Math.max(0, Math.min(asset.duration || targetMediaTime, targetMediaTime)); } catch {}
        }
        continue;
      }

      if (isPlaying) {
        if (drift > 0.28 && Number.isFinite(targetMediaTime)) {
          try { el.currentTime = Math.max(0, Math.min(asset.duration || targetMediaTime, targetMediaTime)); } catch {}
        }
        if (el.paused) el.play().catch(() => {});
      } else {
        if (!el.paused) el.pause();
        if (drift > 0.04 && Number.isFinite(targetMediaTime)) {
          try { el.currentTime = Math.max(0, Math.min(asset.duration || targetMediaTime, targetMediaTime)); } catch {}
        }
      }
    }

    // Pause any cached elements for inactive or deleted clips
    for (const [clipId, cached] of this.clipMediaCache.entries()) {
      if (!activeIds.has(clipId) && cached.el && !cached.el.paused) {
        cached.el.pause();
      }
    }
  }

  renderFrameAt(time, targetCtx = this.ctx, width = this.canvas.width, height = this.canvas.height) {
    const { project, stageVisualizerMode = 'none' } = this.getState();
    if (!project) return;

    targetCtx.save();
    targetCtx.fillStyle = project.backgroundColor || '#000000';
    targetCtx.fillRect(0, 0, width, height);

    const byTrack = this.getActiveClipsByTrack(project, time);
    const assetMap = new Map(project.mediaLibrary.map((a) => [a.id, a]));
    const trackOrder = [...(project.trackOrder || ['text', 'overlay', 'video', 'audio'])].reverse();
    let visualCount = 0;

    // Render bottom-to-top track order (audio -> video -> overlay -> text)
    for (const trackId of trackOrder) {
      const tMeta = project.tracks?.[trackId] || {};
      if (tMeta.hidden) continue;
      if (trackId.startsWith('audio')) continue;
      const clips = byTrack.get(trackId) || [];
      const blend = tMeta.blendMode || 'source-over';
      for (const clip of clips) {
        visualCount += 1;
        this.drawLayer(targetCtx, clip, assetMap, time, width, height, blend);
      }
    }

    if (stageVisualizerMode && stageVisualizerMode !== 'none') {
      targetCtx.save();
      targetCtx.translate(width / 2, height / 2);
      drawAudioVisualizer(targetCtx, stageVisualizerMode, width, height, time);
      targetCtx.restore();
      visualCount += 1;
    }

    if (visualCount === 0) {
      targetCtx.fillStyle = 'rgba(255,255,255,0.22)';
      targetCtx.font = `500 ${Math.round(height * 0.032)}px "Segoe UI", sans-serif`;
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      const msg = project.clips.length === 0
        ? 'Import media or add from Content library to start editing'
        : 'Playhead is in an empty gap';
      targetCtx.fillText(msg, width / 2, height / 2);
    }
    targetCtx.restore();
  }

  render(time, isPlaying, previewMuted) {
    this.syncMediaElements(this.getState().project, time, isPlaying, previewMuted);
    this.renderFrameAt(time);
  }
}
