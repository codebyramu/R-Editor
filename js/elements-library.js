/**
 * Built-In Elements Library:
 * - 1,199 Animated Emojis across 7 Unicode categories
 * - 17 Vector Graphics & Callouts (Canvas/SVG rendered)
 * - 20 Real Synthesized PCM WAV Sound Effects (insertable & previewable offline)
 * - 4 Starter Intros, 5 Animated Intro (.rawr) Templates, 4 Animated Text Templates
 */

export const EMOJI_CATEGORIES = [
  { id: 'all', label: 'All Emojis (1,199)' },
  { id: 'smileys', label: 'Smileys and Emotion', ranges: [[0x1F600, 0x1F64F], [0x1F910, 0x1F92F], [0x1F970, 0x1F97F]] },
  { id: 'people', label: 'People and Body', ranges: [[0x1F440, 0x1F487], [0x1F574, 0x1F57A], [0x1F645, 0x1F64E], [0x1F930, 0x1F93E], [0x1F9B0, 0x1F9FF]] },
  { id: 'animals', label: 'Animals and Nature', ranges: [[0x1F400, 0x1F43F], [0x1F980, 0x1F9AE], [0x1F330, 0x1F343]] },
  { id: 'food', label: 'Food and Drink', ranges: [[0x1F344, 0x1F37F], [0x1F950, 0x1F96F], [0x1FAD0, 0x1FAD9]] },
  { id: 'travel', label: 'Travel and Places', ranges: [[0x1F300, 0x1F32F], [0x1F3E0, 0x1F3F0], [0x1F680, 0x1F6C5], [0x1F6E0, 0x1F6EC]] },
  { id: 'activities', label: 'Activities', ranges: [[0x1F380, 0x1F3CA], [0x1F93C, 0x1F94F], [0x26BD, 0x26BE]] },
  { id: 'objects', label: 'Objects and Symbols', ranges: [[0x1F4A0, 0x1F4FF], [0x1F500, 0x1F53D], [0x1F550, 0x1F567], [0x2700, 0x27BF], [0x1FA70, 0x1FA9F]] },
];

export const ANIMATED_EMOJIS = (() => {
  const list = [];
  const seen = new Set();
  for (const cat of EMOJI_CATEGORIES) {
    if (!cat.ranges) continue;
    for (const [start, end] of cat.ranges) {
      for (let cp = start; cp <= end; cp += 1) {
        const ch = String.fromCodePoint(cp);
        if (!seen.has(ch)) {
          seen.add(ch);
          list.push({
            id: `emoji_${cp.toString(16)}`,
            char: ch,
            name: `Emoji ${cp.toString(16).toUpperCase()}`,
            category: cat.id,
            categoryLabel: cat.label,
          });
        }
      }
    }
  }
  return list;
})();

export const CALLOUT_GRAPHICS = [
  { id: 'arrow', label: 'Arrow', color: '#974cff', category: 'callouts' },
  { id: 'goldStar', label: 'Gold Star', color: '#f7c948', category: 'callouts' },
  { id: 'greenBox', label: 'Green Box', color: '#33d17a', category: 'callouts' },
  { id: 'loadingIndicator', label: 'Loading Indicator', color: '#62a4ff', category: 'callouts' },
  { id: 'oval', label: 'Oval', color: '#ff6ba6', category: 'callouts' },
  { id: 'roundedRect', label: 'Rounded Rectangle', color: '#974cff', category: 'callouts' },
  { id: 'subscribe', label: 'Subscribe', color: '#ff3b5c', category: 'callouts' },
  { id: 'recBadge', label: 'Recording Badge', color: '#ff3b4e', category: 'callouts' },
  { id: 'shout1', label: 'Shout Design 1', color: '#f7c948', category: 'callouts' },
  { id: 'shout2', label: 'Shout Design 2', color: '#ff7043', category: 'callouts' },
  { id: 'shout3', label: 'Shout Design 3', color: '#26c6da', category: 'callouts' },
  { id: 'speech1', label: 'Speech Bubble 1', color: '#ffffff', category: 'callouts' },
  { id: 'speech2', label: 'Speech Bubble 2', color: '#62a4ff', category: 'callouts' },
  { id: 'speech3', label: 'Speech Bubble 3', color: '#974cff', category: 'callouts' },
  { id: 'thought1', label: 'Thought Bubble 1', color: '#ffffff', category: 'callouts' },
  { id: 'thought2', label: 'Thought Bubble 2', color: '#e2d4ff', category: 'callouts' },
  { id: 'thought3', label: 'Thought Bubble 3', color: '#bce8ff', category: 'callouts' },
];

export const SOUND_EFFECTS_LIST = [
  { id: 'sfx_arrow', label: 'Arrow', duration: 0.6 },
  { id: 'sfx_cardoor', label: 'Car Door', duration: 0.7 },
  { id: 'sfx_bubbles', label: 'Cartoon Bubbles', duration: 1.2 },
  { id: 'sfx_cracking', label: 'Cracking', duration: 0.8 },
  { id: 'sfx_ding', label: 'Ding', duration: 1.0 },
  { id: 'sfx_dogbarks', label: 'Dog Barks', duration: 0.9 },
  { id: 'sfx_fire', label: 'Fire', duration: 1.8 },
  { id: 'sfx_gameentry', label: 'Game Entry Happy', duration: 1.1 },
  { id: 'sfx_exhale', label: 'Human Exhale', duration: 1.2 },
  { id: 'sfx_ui_accept', label: 'Interface Accept/Deny', duration: 0.7 },
  { id: 'sfx_kalimba', label: 'Kalimba', duration: 1.2 },
  { id: 'sfx_laugh', label: 'Laugh', duration: 1.3 },
  { id: 'sfx_musicbox', label: 'Music Box Ting', duration: 1.4 },
  { id: 'sfx_pageturn', label: 'Page Turn', duration: 0.7 },
  { id: 'sfx_rattle', label: 'Rattle', duration: 0.9 },
  { id: 'sfx_flush', label: 'Toilet Flush', duration: 1.8 },
  { id: 'sfx_velcro', label: 'Velcro Rip', duration: 0.6 },
  { id: 'sfx_whistle', label: 'Whistle', duration: 1.1 },
  { id: 'sfx_woosh', label: 'Woosh', duration: 0.8 },
  { id: 'sfx_xylophone', label: 'Xylophone', duration: 1.2 },
];

export const STARTER_INTROS = [
  { id: 'cleanTitle', label: 'Clean Title', desc: 'Zoom In + Fade Out', animIn: 'zoomIn', animLoop: 'none', animOut: 'fadeOut', textStyle: 'title', text: 'CLEAN TITLE' },
  { id: 'popOpener', label: 'Pop Opener', desc: 'Pop In + Zoom Out', animIn: 'popIn', animLoop: 'none', animOut: 'zoomOut', textStyle: 'creator', text: 'POP OPENER' },
  { id: 'lowerThird', label: 'Lower Third', desc: 'Slide Left + Fade Out', animIn: 'slideLeft', animLoop: 'none', animOut: 'fadeOut', textStyle: 'lowerThird', text: 'RAMU STUDIO\nCreative Director' },
  { id: 'typewriter', label: 'Typewriter', desc: 'Monospace Cursor + Fade', animIn: 'fadeIn', animLoop: 'none', animOut: 'fadeOut', textStyle: 'typewriter', text: 'Medical research' },
];

export const ANIMATED_INTRO_TEMPLATES = [
  { id: 'concentricCircles', label: 'Centered Concentric Circles', ext: '.rawr', color: '#974cff', secondary: '#62a4ff' },
  { id: 'centeredDiagonal', label: 'Centered Diagonal', ext: '.rawr', color: '#ff4e9b', secondary: '#974cff' },
  { id: 'barnDoor', label: 'Intro Barn Door', ext: '.rawr', color: '#62a4ff', secondary: '#1c1b29' },
  { id: 'introDiagonal', label: 'Intro Diagonal', ext: '.rawr', color: '#33d17a', secondary: '#16282a' },
  { id: 'introXBox', label: 'Intro X Box', ext: '.rawr', color: '#f7c948', secondary: '#974cff' },
];

export const ANIMATED_TEXT_TEMPLATES = [
  { id: 'titleBoxes', label: 'Centered Title Boxes', style: 'textBox', text: 'CHAPTER ONE' },
  { id: 'titleOvals', label: 'Centered Title Ovals', style: 'circular', text: 'FEATURED' },
  { id: 'lowerThirdBar', label: 'Lower Third', style: 'lowerThird', text: 'ALEX MERCER\nLead Editor' },
  { id: 'topBannerBar', label: 'Top Banner', style: 'topBanner', text: 'BREAKING NEWS UPDATE' },
];

export const VIRAL_HUD_ELEMENTS = [
  { id: 'eraScrubber', label: 'Era / Timeline Scrubber', desc: 'Top horizontal year slider bar (2022–2025)', defaultY: -36, defaultDur: 6.0, eras: ['2022', '2023', '2024', '2025'] },
  { id: 'fakeShortsUi', label: 'Fake Shorts / TikTok HUD', desc: 'Bait-and-switch social player UI + rewind indicator', defaultY: 0, defaultDur: 4.0, text: '@ramu.edits' },
  { id: 'incidentBanner', label: 'Incident / VS Header', desc: 'Contrasting NOW vs INCIDENT comparison banner', defaultY: -36, defaultDur: 5.0, topLeft: 'NASA NOW 2026', topRight: 'CREW INCIDENT 2011' },
  { id: 'glowingEyes', label: 'Analog Horror Glowing Eyes', desc: 'Creepypasta silhouette eyes overlay (drag/scale)', defaultY: -12, defaultDur: 4.0, color: '#ffffff' },
  { id: 'tributeRollCall', label: 'Editor Roll-Call Badges', desc: 'AE · AM · Blurr · DaVinci tribute card strip', defaultY: 0, defaultDur: 3.5, text: 'AE • ALIGHT • BLURR • RAMU' },
  { id: 'watermarkSlam', label: 'Creator Watermark Stamp', desc: 'Semi-transparent AE-style creator handle badge', defaultY: 38, defaultDur: 6.0, text: '@RAMU.EDITS' },
];

export function drawViralHudElement(ctx, elementData = {}, width, height, localTime = 0, duration = 4) {
  const hudId = elementData.hudId || 'eraScrubber';
  const color = elementData.color || '#ffffff';
  const dur = Math.max(0.25, duration || 4);
  const prog = Math.max(0, Math.min(1, localTime / dur));

  ctx.save();
  if (hudId === 'eraScrubber') {
    const barW = Math.min(width * 0.9, 980);
    const barH = Math.max(46, height * 0.085);
    const eras = Array.isArray(elementData.eras) && elementData.eras.length >= 2
      ? elementData.eras
      : ['2022', '2023', '2024', '2025'];

    // Translucent dark track backdrop with subtle star specks
    ctx.fillStyle = 'rgba(7, 8, 16, 0.82)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-barW / 2, -barH / 2, barW, barH, 12);
    ctx.fill();
    ctx.stroke();

    const innerLeft = -barW * 0.42;
    const innerW = barW * 0.84;
    const railY = barH * 0.22;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(innerLeft, railY - 1.5, innerW, 3);
    ctx.fillStyle = color;
    ctx.fillRect(innerLeft, railY - 1.5, innerW * prog, 3);

    const activeIdx = Math.min(eras.length - 1, Math.floor(prog * eras.length));
    const fs = Math.max(12, Math.round(barH * 0.34));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    eras.forEach((lbl, idx) => {
      const ex = innerLeft + (idx / Math.max(1, eras.length - 1)) * innerW;
      const active = idx === activeIdx;
      ctx.font = `${active ? '900' : '600'} ${active ? fs + 3 : fs}px "Segoe UI", sans-serif`;
      ctx.fillStyle = active ? '#ffffff' : 'rgba(210, 218, 238, 0.56)';
      ctx.fillText(String(lbl), ex, -barH * 0.14);
      ctx.fillStyle = active ? '#ffffff' : 'rgba(255,255,255,0.35)';
      ctx.fillRect(ex - 1, railY - 5, 2, 10);
    });

    const nx = innerLeft + innerW * prog;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(nx, railY, 6.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (hudId === 'fakeShortsUi') {
    const rightX = width * 0.42;
    const baseY = height * 0.08;
    const gap = Math.max(38, height * 0.11);
    const icons = [
      { sym: '♥', count: '482K' },
      { sym: '💬', count: '3.1K' },
      { sym: '↗', count: 'Share' },
      { sym: '↻', count: 'Remix' },
    ];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    icons.forEach((ic, idx) => {
      const iy = baseY + idx * gap;
      ctx.fillStyle = 'rgba(10,10,18,0.58)';
      ctx.beginPath();
      ctx.arc(rightX, iy, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = idx === 0 ? '#ff375f' : '#ffffff';
      ctx.font = '700 18px sans-serif';
      ctx.fillText(ic.sym, rightX, iy);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px sans-serif';
      ctx.fillText(ic.count, rightX, iy + 25);
    });

    // Bottom handle & red fake scrubber bar
    const handle = elementData.text || '@ramu.edits';
    ctx.textAlign = 'left';
    ctx.font = `700 ${Math.max(13, Math.round(height * 0.025))}px "Segoe UI", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(handle, -width * 0.44, height * 0.37);
    ctx.font = `500 ${Math.max(11, Math.round(height * 0.02))}px "Segoe UI", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillText('♪ Original Sound — Slowed + Reverb', -width * 0.44, height * 0.42);

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(-width / 2, height * 0.485, width, 4);
    ctx.fillStyle = '#ff2846';
    ctx.fillRect(-width / 2, height * 0.485, width * prog, 4);

    // Bait-and-switch center fake pause/rewind flash during first 45%
    if (prog < 0.45) {
      ctx.fillStyle = 'rgba(0,0,0,0.54)';
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(width, height) * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(Math.min(width, height) * 0.05)}px sans-serif`;
      ctx.fillText(prog < 0.25 ? '❚❚' : '↺', 0, 2);
    }
  } else if (hudId === 'incidentBanner') {
    const bw = Math.min(width * 0.92, 960);
    const bh = Math.max(44, height * 0.08);
    const leftLabel = elementData.topLeft || 'NASA NOW 2026';
    const rightLabel = elementData.topRight || 'CREW INCIDENT 2011';
    ctx.fillStyle = 'rgba(8, 10, 18, 0.88)';
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 10);
    ctx.fill();
    ctx.fillStyle = '#1b5cff';
    ctx.beginPath();
    ctx.roundRect(-bw / 2 + 4, -bh / 2 + 4, bw * 0.46, bh - 8, 7);
    ctx.fill();
    ctx.fillStyle = '#d91836';
    ctx.beginPath();
    ctx.roundRect(bw * 0.04, -bh / 2 + 4, bw * 0.46 - 4, bh - 8, 7);
    ctx.fill();

    const fs = Math.max(12, Math.round(bh * 0.36));
    ctx.font = `900 ${fs}px Impact, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(leftLabel, -bw * 0.26, 1);
    ctx.fillText(rightLabel, bw * 0.26, 1);
    ctx.fillStyle = '#ffd026';
    ctx.font = `900 ${Math.round(fs * 0.9)}px Impact, sans-serif`;
    ctx.fillText('VS', 0, 1);
  } else if (hudId === 'glowingEyes') {
    const eyeCol = color || '#ffffff';
    const spread = Math.min(width, height) * 0.085;
    const eyeW = spread * 0.82;
    const eyeH = spread * 0.28 * (0.85 + 0.15 * Math.sin(localTime * 8));
    ctx.shadowColor = eyeCol;
    ctx.shadowBlur = 22;
    ctx.fillStyle = eyeCol;
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.translate(sign * spread, 0);
      ctx.rotate(sign * -0.14);
      ctx.beginPath();
      ctx.moveTo(-eyeW * 0.55, 0);
      ctx.quadraticCurveTo(0, -eyeH, eyeW * 0.55, 0);
      ctx.quadraticCurveTo(0, eyeH, -eyeW * 0.55, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (hudId === 'tributeRollCall') {
    const items = (elementData.text || 'AE • ALIGHT • BLURR • RAMU').split('•').map((s) => s.trim()).filter(Boolean);
    const active = Math.min(items.length - 1, Math.floor(prog * items.length));
    const pillW = Math.min(width * 0.58, 320);
    const pillH = Math.max(52, height * 0.1);
    const pulse = 1 + 0.06 * Math.exp(-((prog * items.length) % 1) * 6);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(12, 12, 22, 0.88)';
    ctx.strokeStyle = '#974cff';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#974cff';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 14);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(pillH * 0.44)}px Impact, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(items[active] || 'RAMU EDITOR', 0, 1);
  } else if (hudId === 'watermarkSlam') {
    const label = elementData.text || '@RAMU.EDITS';
    const fs = Math.max(16, Math.round(height * 0.036));
    ctx.globalAlpha = 0.72 + 0.22 * Math.abs(Math.sin(localTime * 5));
    ctx.font = `900 ${fs}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = color;
    ctx.fillText(label, 0, 0);
  }
  ctx.restore();
}

export function drawCalloutGraphic(ctx, graphicId, width, height, t = 0) {
  const g = CALLOUT_GRAPHICS.find((x) => x.id === graphicId) || CALLOUT_GRAPHICS[0];
  const pulse = 1 + 0.05 * Math.sin(t * 4);
  ctx.save();
  ctx.scale(pulse, pulse);
  ctx.lineWidth = 5;

  if (graphicId === 'arrow') {
    ctx.fillStyle = g.color;
    ctx.beginPath();
    ctx.moveTo(-width * 0.36, -height * 0.14);
    ctx.lineTo(width * 0.08, -height * 0.14);
    ctx.lineTo(width * 0.08, -height * 0.32);
    ctx.lineTo(width * 0.38, 0);
    ctx.lineTo(width * 0.08, height * 0.32);
    ctx.lineTo(width * 0.08, height * 0.14);
    ctx.lineTo(-width * 0.36, height * 0.14);
    ctx.closePath();
    ctx.fill();
  } else if (graphicId === 'goldStar') {
    ctx.fillStyle = '#f7c948';
    ctx.beginPath();
    const spikes = 5;
    const outer = Math.min(width, height) * 0.42;
    const inner = outer * 0.44;
    for (let i = 0; i < spikes * 2; i += 1) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (graphicId === 'greenBox' || graphicId === 'roundedRect') {
    ctx.strokeStyle = g.color;
    ctx.fillStyle = `${g.color}28`;
    ctx.beginPath();
    ctx.roundRect(-width * 0.38, -height * 0.32, width * 0.76, height * 0.64, graphicId === 'roundedRect' ? 22 : 6);
    ctx.fill();
    ctx.stroke();
  } else if (graphicId === 'oval') {
    ctx.strokeStyle = g.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, width * 0.4, height * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (graphicId === 'loadingIndicator') {
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(width, height) * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#62a4ff';
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(width, height) * 0.28, t * 5, t * 5 + Math.PI * 1.15);
    ctx.stroke();
  } else if (graphicId === 'subscribe') {
    ctx.fillStyle = '#ff2e4d';
    ctx.beginPath();
    ctx.roundRect(-width * 0.36, -height * 0.18, width * 0.72, height * 0.36, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(16, Math.round(height * 0.14))}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SUBSCRIBE', 0, 1);
  } else if (graphicId === 'recBadge') {
    ctx.fillStyle = 'rgba(18,18,26,0.85)';
    ctx.beginPath();
    ctx.roundRect(-width * 0.28, -height * 0.16, width * 0.56, height * 0.32, 16);
    ctx.fill();
    ctx.fillStyle = Math.sin(t * 6) > -0.2 ? '#ff3b4e' : '#701824';
    ctx.beginPath();
    ctx.arc(-width * 0.14, 0, height * 0.075, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.max(14, Math.round(height * 0.13))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('REC', width * 0.06, 1);
  } else if (graphicId.startsWith('shout')) {
    ctx.fillStyle = g.color;
    ctx.beginPath();
    const pts = graphicId === 'shout3' ? 16 : 12;
    for (let i = 0; i < pts; i += 1) {
      const a = (i / pts) * Math.PI * 2;
      const rad = (i % 2 === 0 ? 0.44 : 0.26) * Math.min(width, height);
      const x = Math.cos(a) * rad * 1.2;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#121218';
    ctx.font = `900 ${Math.max(14, Math.round(height * 0.13))}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(graphicId === 'shout2' ? 'BOOM!' : graphicId === 'shout3' ? 'WOW!' : 'POW!', 0, 1);
  } else if (graphicId.startsWith('thought')) {
    ctx.fillStyle = g.color;
    ctx.beginPath();
    ctx.arc(-width * 0.12, -height * 0.04, height * 0.16, 0, Math.PI * 2);
    ctx.arc(width * 0.08, -height * 0.08, height * 0.2, 0, Math.PI * 2);
    ctx.arc(width * 0.22, height * 0.02, height * 0.14, 0, Math.PI * 2);
    ctx.arc(0, height * 0.06, height * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-width * 0.22, height * 0.24, height * 0.06, 0, Math.PI * 2);
    ctx.arc(-width * 0.3, height * 0.34, height * 0.035, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Speech bubbles
    ctx.fillStyle = g.color;
    ctx.beginPath();
    ctx.roundRect(-width * 0.36, -height * 0.26, width * 0.72, height * 0.44, 18);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-width * 0.12, height * 0.16);
    ctx.lineTo(-width * 0.22, height * 0.34);
    ctx.lineTo(0, height * 0.16);
    ctx.fill();
  }
  ctx.restore();
}

export function drawAnimatedIntroTemplate(ctx, templateId, width, height, localTime, duration = 2.6) {
  const tpl = ANIMATED_INTRO_TEMPLATES.find((x) => x.id === templateId) || ANIMATED_INTRO_TEMPLATES[0];
  const p = Math.max(0, Math.min(1, localTime / Math.max(0.4, duration)));
  const ease = 1 - Math.pow(1 - p, 3);
  ctx.save();

  if (templateId === 'concentricCircles') {
    for (let i = 0; i < 4; i += 1) {
      const r = Math.max(10, Math.hypot(width, height) * 0.48 * Math.max(0.05, ease - i * 0.12));
      ctx.strokeStyle = i % 2 === 0 ? tpl.color : tpl.secondary;
      ctx.lineWidth = Math.max(4, (1 - p * 0.4) * 18);
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, p - 0.72) * 3.5);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (templateId === 'centeredDiagonal' || templateId === 'introDiagonal') {
    ctx.rotate(-Math.PI / 5);
    const bandW = width * 0.22;
    const sweep = (ease - 0.5) * width * 1.6;
    ctx.fillStyle = tpl.color;
    ctx.fillRect(sweep - bandW, -height, bandW * 0.65, height * 2);
    ctx.fillStyle = tpl.secondary;
    ctx.fillRect(sweep + 12, -height, bandW * 0.35, height * 2);
  } else if (templateId === 'barnDoor') {
    const gap = ease * width * 0.52;
    ctx.fillStyle = '#0e0e18';
    ctx.fillRect(-width / 2, -height / 2, Math.max(0, width / 2 - gap), height);
    ctx.fillRect(gap, -height / 2, Math.max(0, width / 2 - gap), height);
    ctx.fillStyle = tpl.color;
    ctx.fillRect(-gap - 4, -height / 2, 4, height);
    ctx.fillRect(gap, -height / 2, 4, height);
  } else if (templateId === 'introXBox') {
    ctx.strokeStyle = tpl.color;
    ctx.lineWidth = 10 * (1 - p * 0.3);
    const s = ease * Math.min(width, height) * 0.38;
    ctx.beginPath();
    ctx.moveTo(-s, -s); ctx.lineTo(s, s);
    ctx.moveTo(s, -s); ctx.lineTo(-s, s);
    ctx.stroke();
    ctx.strokeStyle = tpl.secondary;
    ctx.strokeRect(-s, -s, s * 2, s * 2);
  }
  ctx.restore();
}

const sfxUrlCache = new Map();

function encodeWavFromFloat32(samples, sampleRate = 22050) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

export function getSoundEffectWavUrl(sfxId) {
  if (sfxUrlCache.has(sfxId)) return sfxUrlCache.get(sfxId);
  const meta = SOUND_EFFECTS_LIST.find((s) => s.id === sfxId) || SOUND_EFFECTS_LIST[0];
  const sr = 22050;
  const len = Math.floor(meta.duration * sr);
  const out = new Float32Array(len);

  for (let i = 0; i < len; i += 1) {
    const t = i / sr;
    const p = i / len;
    const env = Math.exp(-p * 4.5);
    const noise = Math.sin(i * 12.9898) * 43758.5453 % 1 * 2 - 1;
    let val = 0;

    if (sfxId === 'sfx_ding' || sfxId === 'sfx_musicbox') {
      const f = sfxId === 'sfx_ding' ? 1046 : 1318;
      val = (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 2 * t)) * env * 0.7;
    } else if (sfxId === 'sfx_kalimba' || sfxId === 'sfx_xylophone') {
      const notes = sfxId === 'sfx_kalimba' ? [523, 659, 784, 1046] : [587, 740, 880, 1175];
      const step = Math.min(3, Math.floor(p * 4));
      const localEnv = Math.exp(-((p * 4) % 1) * 5);
      val = Math.sin(2 * Math.PI * notes[step] * t) * localEnv * 0.75;
    } else if (sfxId === 'sfx_gameentry') {
      const notes = [440, 554, 659, 880];
      const step = Math.min(3, Math.floor(p * 4));
      val = (Math.sin(2 * Math.PI * notes[step] * t) > 0 ? 0.3 : -0.3) * (1 - p * 0.3);
    } else if (sfxId === 'sfx_ui_accept') {
      val = Math.sin(2 * Math.PI * (p < 0.5 ? 660 : 880) * t) * (1 - ((p * 2) % 1)) * 0.55;
    } else if (sfxId === 'sfx_whistle') {
      val = Math.sin(2 * Math.PI * (1450 + Math.sin(t * 24) * 140) * t) * Math.sin(p * Math.PI) * 0.55;
    } else if (sfxId === 'sfx_bubbles') {
      const f = 300 + ((p * 7) % 1) * 900;
      val = Math.sin(2 * Math.PI * f * t) * Math.sin(((p * 7) % 1) * Math.PI) * 0.5;
    } else if (sfxId === 'sfx_woosh' || sfxId === 'sfx_arrow' || sfxId === 'sfx_pageturn' || sfxId === 'sfx_exhale') {
      const shape = Math.sin(p * Math.PI);
      const tone = sfxId === 'sfx_arrow' ? Math.sin(2 * Math.PI * (900 - 650 * p) * t) * 0.4 : 0;
      val = (noise * 0.45 + tone) * shape;
    } else if (sfxId === 'sfx_cardoor') {
      val = (Math.sin(2 * Math.PI * (95 - 40 * p) * t) + noise * 0.4) * Math.exp(-p * 11);
    } else if (sfxId === 'sfx_dogbarks') {
      const bark = p < 0.4 || (p > 0.5 && p < 0.9) ? 1 : 0;
      val = bark * (Math.sin(2 * Math.PI * (280 - 110 * ((p * 2) % 1)) * t) + noise * 0.25) * 0.65;
    } else if (sfxId === 'sfx_laugh') {
      const pulse = Math.max(0, Math.sin(t * Math.PI * 10));
      val = Math.sin(2 * Math.PI * (340 - p * 80) * t) * pulse * (1 - p * 0.5) * 0.6;
    } else {
      val = (noise * 0.35 + Math.sin(2 * Math.PI * (140 + p * 80) * t) * 0.25) * env;
    }
    out[i] = val;
  }

  const url = encodeWavFromFloat32(out, sr);
  sfxUrlCache.set(sfxId, url);
  return url;
}

let activePreviewAudio = null;
export function previewSoundEffect(sfxId) {
  if (activePreviewAudio) {
    activePreviewAudio.pause();
    activePreviewAudio = null;
  }
  const url = getSoundEffectWavUrl(sfxId);
  const a = new Audio(url);
  activePreviewAudio = a;
  a.play().catch(() => {});
  return url;
}
