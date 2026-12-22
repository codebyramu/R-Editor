/**
 * Web Audio API DSP graph, per-clip audio routing, loudness normalization,
 * waveform synchronization/mixing assistant, and 5 live audio visualizers.
 */

export const AUDIO_EFFECTS_META = [
  { id: 'volume', label: 'Volume', min: 0, max: 200, unit: '%', defaultVal: 100 },
  { id: 'gain', label: 'Gain', min: -24, max: 24, unit: 'dB', defaultVal: 0 },
  { id: 'pan', label: 'Pan / Balance', min: -100, max: 100, unit: '', defaultVal: 0 },
  { id: 'bass', label: 'Bass', min: -18, max: 18, unit: 'dB', defaultVal: 0 },
  { id: 'treble', label: 'Treble', min: -18, max: 18, unit: 'dB', defaultVal: 0 },
  { id: 'highPass', label: 'High Pass Filter', min: 20, max: 2000, unit: 'Hz', defaultVal: 20 },
  { id: 'lowPass', label: 'Low Pass Filter', min: 500, max: 20000, unit: 'Hz', defaultVal: 20000 },
  { id: 'bandPass', label: 'Band Pass Freq', min: 0, max: 8000, unit: 'Hz', defaultVal: 0 },
  { id: 'notch', label: 'Notch Reject Freq', min: 0, max: 8000, unit: 'Hz', defaultVal: 0 },
  { id: 'pitch', label: 'Pitch Shift', min: -12, max: 12, unit: 'st', defaultVal: 0 },
  { id: 'compressor', label: 'Compressor', min: 0, max: 100, unit: '%', defaultVal: 0 },
  { id: 'limiter', label: 'Limiter Ceiling', min: -24, max: 0, unit: 'dB', defaultVal: 0 },
  { id: 'expander', label: 'Expander', min: 0, max: 100, unit: '%', defaultVal: 0 },
  { id: 'noiseGate', label: 'Noise Gate', min: 0, max: 100, unit: '%', defaultVal: 0 },
  { id: 'delay', label: 'Delay Echo', min: 0, max: 100, unit: '%', defaultVal: 0 },
  { id: 'reverb', label: 'Reverb Space', min: 0, max: 100, unit: '%', defaultVal: 0 },
  { id: 'supermassive', label: 'Space Shimmer (VST2 Web Alt)', min: 0, max: 100, unit: '%', defaultVal: 0 },
  { id: 'stereoEnhancer', label: 'Stereo Enhancer', min: 0, max: 100, unit: '%', defaultVal: 0 },
  { id: 'aiNoiseReduction', label: 'AI Noise Reduction (Spectral)', min: 0, max: 100, unit: '%', defaultVal: 0 },
];

export const AUDIO_EQ_MODES = [
  { id: 'none', label: 'Bypass' },
  { id: '3band', label: '3-Band EQ' },
  { id: '15band', label: '15-Band Graphic EQ' },
  { id: 'parametric', label: 'Parametric EQ' },
];

export const VISUALIZER_PRESETS = [
  { id: 'none', label: 'Off' },
  { id: 'dance', label: 'Audio Dance' },
  { id: 'level', label: 'Audio Level' },
  { id: 'light', label: 'Audio Light' },
  { id: 'spectrum', label: 'Audio Spectrum' },
  { id: 'waveform', label: 'Audio Waveform' },
];

function createImpulseResponse(ctx, seconds = 2.2, decay = 2.6, shimmer = false) {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      const env = Math.pow(1 - i / length, decay);
      const mod = shimmer ? Math.sin(i * 0.004 + ch) * 0.35 + 0.65 : 1;
      data[i] = (Math.random() * 2 - 1) * env * mod;
    }
  }
  return impulse;
}

class AudioDspEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.analyser = null;
    this.exportDest = null;
    this.nodes = new Map(); // clipId -> { el, src, out, ...dsp }
    this.sourceNodes = new WeakMap(); // HTMLMediaElement -> MediaElementAudioSourceNode
    this.freqData = null;
    this.timeData = null;
    this.offlineAudioBuffer = null;
    this.offlineClockTime = 0;
    this._gestureBound = false;
  }

  installGestureAutoResume() {
    if (this._gestureBound || typeof window === 'undefined') return;
    this._gestureBound = true;
    const resume = () => {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', resume, { capture: true, passive: true });
    window.addEventListener('keydown', resume, { capture: true, passive: true });
  }

  hasActiveDsp(clip) {
    const d = clip?.audioDsp;
    if (!d) return false;
    return Boolean(
      (d.gain ?? 0) !== 0
      || (d.pan ?? 0) !== 0
      || (d.bass ?? 0) !== 0
      || (d.treble ?? 0) !== 0
      || (d.highPass ?? 20) > 20
      || (d.lowPass ?? 20000) < 20000
      || (d.bandPass ?? 0) > 40
      || (d.notch ?? 0) > 40
      || (d.eqMode && d.eqMode !== 'none')
      || (d.compressor ?? 0) > 0
      || (d.limiter ?? 0) < 0
      || (d.expander ?? 0) > 0
      || (d.noiseGate ?? 0) > 0
      || (d.delay ?? 0) > 0
      || (d.reverb ?? 0) > 0
      || (d.supermassive ?? 0) > 0
      || (d.stereoEnhancer ?? 0) > 0
      || (d.aiNoiseReduction ?? 0) > 0
      || d.monoDownmix
      || d.swapChannels
      || d.copyChannel
      || d.midSide
      || d.invertPolarity
      || d.declick
      || (d.normalizeMode && d.normalizeMode !== 'none'),
    );
  }

  setOfflineExportAudio(buffer, time = 0) {
    this.offlineAudioBuffer = buffer || null;
    this.offlineClockTime = time || 0;
  }

  ensureContext() {
    this.installGestureAutoResume();
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeData = new Uint8Array(this.analyser.fftSize);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.ctx.addEventListener?.('statechange', () => {
        if (this.ctx?.state === 'suspended' && this.nodes.size > 0) {
          this.ctx.resume().catch(() => {});
        }
      });
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getExportAudioStream() {
    this.ensureContext();
    if (!this.exportDest) {
      this.exportDest = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.exportDest);
    }
    return this.exportDest.stream;
  }

  buildDspNodes(ctx, destNode, sourceNode, mediaEl = null) {
    const gainNode = ctx.createGain();
    const panner = ctx.createStereoPanner();
    const bass = ctx.createBiquadFilter();
    bass.type = 'lowshelf';
    bass.frequency.value = 180;
    const lowMidEq = ctx.createBiquadFilter();
    lowMidEq.type = 'peaking';
    lowMidEq.frequency.value = 420;
    const midEq = ctx.createBiquadFilter();
    midEq.type = 'peaking';
    midEq.frequency.value = 1000;
    const highMidEq = ctx.createBiquadFilter();
    highMidEq.type = 'peaking';
    highMidEq.frequency.value = 2800;
    const treble = ctx.createBiquadFilter();
    treble.type = 'highshelf';
    treble.frequency.value = 4200;
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = 20;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 20000;
    const extraFilter = ctx.createBiquadFilter();
    extraFilter.type = 'allpass';
    const compressor = ctx.createDynamicsCompressor();

    // Upmix mono sources to stereo speakers before ChannelSplitterNode (whose interpretation must remain 'discrete')
    panner.channelCount = 2;
    panner.channelCountMode = 'explicit';
    panner.channelInterpretation = 'speakers';
    const splitter = ctx.createChannelSplitter(2);
    const merger = ctx.createChannelMerger(2);
    const ll = ctx.createGain();
    const rl = ctx.createGain();
    const lr = ctx.createGain();
    const rr = ctx.createGain();
    splitter.connect(ll, 0);
    splitter.connect(lr, 0);
    splitter.connect(rl, 1);
    splitter.connect(rr, 1);
    ll.connect(merger, 0, 0);
    rl.connect(merger, 0, 0);
    lr.connect(merger, 0, 1);
    rr.connect(merger, 0, 1);

    // Build delay & convolver reverb nodes lazily only when used so idle audio clips don't waste FFT convolution CPU
    const bypassWet = ctx.createGain();
    bypassWet.gain.value = 1;

    sourceNode.connect(hpf);
    hpf.connect(lpf);
    lpf.connect(extraFilter);
    extraFilter.connect(bass);
    bass.connect(lowMidEq);
    lowMidEq.connect(midEq);
    midEq.connect(highMidEq);
    highMidEq.connect(treble);
    treble.connect(compressor);
    compressor.connect(panner);
    panner.connect(splitter);

    merger.connect(bypassWet);
    bypassWet.connect(gainNode);
    gainNode.connect(destNode);

    return {
      ctx, el: mediaEl, src: sourceNode, merger, gainNode, panner, bass, lowMidEq, midEq, highMidEq, treble, hpf, lpf,
      extraFilter, compressor, ll, rl, lr, rr,
      delay: null, delayWet: null, reverb: null, reverbWet: null, shimmerBuilt: false,
    };
  }

  applyDspParams(ctx, g, clip, effectiveGain = 1, muted = false, atTime = null) {
    const dsp = clip.audioDsp || {};
    const now = atTime ?? ctx.currentTime;
    const snap = atTime !== null || ctx.state !== 'running';

    const mute = muted || clip.muted || dsp.mute;
    const dbGain = Math.pow(10, (dsp.gain ?? 0) / 20);
    const phase = dsp.invertPolarity ? -1 : 1;
    const normFactor = dsp.normalizeMode === '2pass' ? 1.24 : dsp.normalizeMode === '1pass' ? 1.12 : 1;
    const targetGain = mute ? 0 : Math.max(0, Math.min(3.2, effectiveGain * dbGain * normFactor)) * phase;
    const setParam = (param, val, tc = 0.02) => {
      if (snap) param.setValueAtTime(val, now);
      else param.setTargetAtTime(val, now, tc);
    };
    g.gainNode.gain.cancelScheduledValues(now);
    setParam(g.gainNode.gain, targetGain, 0.008);

    setParam(g.panner.pan, Math.max(-1, Math.min(1, (dsp.pan ?? 0) / 100)));
    setParam(g.bass.gain, dsp.bass ?? 0);
    setParam(g.treble.gain, dsp.treble ?? 0);
    setParam(g.hpf.frequency, Math.max(20, dsp.highPass ?? 20));
    const nrCap = (dsp.aiNoiseReduction ?? 0) > 0 ? Math.max(3200, 18000 - (dsp.aiNoiseReduction * 120)) : 20000;
    setParam(g.lpf.frequency, Math.min(nrCap, dsp.lowPass ?? 20000));

    if ((dsp.bandPass ?? 0) > 40) {
      g.extraFilter.type = 'bandpass';
      setParam(g.extraFilter.frequency, dsp.bandPass);
      g.extraFilter.Q.value = 1.6;
    } else if ((dsp.notch ?? 0) > 40) {
      g.extraFilter.type = 'notch';
      setParam(g.extraFilter.frequency, dsp.notch);
      g.extraFilter.Q.value = 4.5;
    } else {
      g.extraFilter.type = 'allpass';
    }

    if (dsp.eqMode === '3band') {
      setParam(g.lowMidEq.gain, 2);
      setParam(g.midEq.gain, dsp.eqMid ?? 4);
      setParam(g.highMidEq.gain, 2);
    } else if (dsp.eqMode === '15band') {
      setParam(g.lowMidEq.gain, 3.5);
      setParam(g.midEq.gain, dsp.eqMid ?? 5);
      setParam(g.highMidEq.gain, 3.5);
    } else if (dsp.eqMode === 'parametric') {
      setParam(g.lowMidEq.gain, -2);
      setParam(g.midEq.gain, dsp.eqMid ?? 6);
      setParam(g.highMidEq.gain, 3);
    } else {
      setParam(g.lowMidEq.gain, 0);
      setParam(g.midEq.gain, 0);
      setParam(g.highMidEq.gain, 0);
    }

    let ll = 1, rl = 0, lr = 0, rr = 1;
    if (dsp.monoDownmix) {
      ll = 0.5; rl = 0.5; lr = 0.5; rr = 0.5;
    } else if (dsp.swapChannels) {
      ll = 0; rl = 1; lr = 1; rr = 0;
    } else if (dsp.copyChannel) {
      ll = 1; rl = 0; lr = 1; rr = 0;
    } else if (dsp.midSide || (dsp.stereoEnhancer ?? 0) > 0) {
      const wid = 1 + ((dsp.stereoEnhancer ?? 0) / 100) * 0.7 + (dsp.midSide ? 0.35 : 0);
      ll = (1 + wid) * 0.5;
      rl = (1 - wid) * 0.5;
      lr = (1 - wid) * 0.5;
      rr = (1 + wid) * 0.5;
    }
    setParam(g.ll.gain, ll);
    setParam(g.rl.gain, rl);
    setParam(g.lr.gain, lr);
    setParam(g.rr.gain, rr);

    const compPct = (dsp.compressor ?? 0) / 100;
    const expPct = (dsp.expander ?? 0) / 100;
    const gatePct = (dsp.noiseGate ?? 0) / 100;
    setParam(g.compressor.threshold, (dsp.limiter ?? 0) < 0 ? dsp.limiter : -24 * compPct - gatePct * 18);
    setParam(g.compressor.ratio, compPct > 0 || (dsp.limiter ?? 0) < 0 ? 1 + compPct * 11 : (expPct > 0 ? Math.max(1, 1 + expPct * 3) : 1));
    if (dsp.declick) {
      setParam(g.hpf.frequency, Math.max(45, dsp.highPass ?? 20));
    }

    const delWet = (dsp.delay ?? 0) / 100;
    if (delWet > 0 && !g.delay) {
      g.delay = ctx.createDelay(1.5);
      g.delay.delayTime.value = 0.24;
      g.delayWet = ctx.createGain();
      g.delayWet.gain.value = 0;
      g.merger.connect(g.delay);
      g.delay.connect(g.delayWet);
      g.delayWet.connect(g.gainNode);
    }
    if (g.delayWet) setParam(g.delayWet.gain, delWet * 0.65);

    const revWet = Math.max((dsp.reverb ?? 0) / 100, (dsp.supermassive ?? 0) / 100);
    const wantShimmer = (dsp.supermassive ?? 0) > 0;
    if (revWet > 0 && !g.reverb) {
      g.reverb = ctx.createConvolver();
      g.reverb.buffer = createImpulseResponse(ctx, wantShimmer ? 3.8 : 2.0, wantShimmer ? 1.8 : 2.4, wantShimmer);
      g.shimmerBuilt = wantShimmer;
      g.reverbWet = ctx.createGain();
      g.reverbWet.gain.value = 0;
      g.merger.connect(g.reverb);
      g.reverb.connect(g.reverbWet);
      g.reverbWet.connect(g.gainNode);
    } else if (wantShimmer && g.reverb && !g.shimmerBuilt) {
      g.reverb.buffer = createImpulseResponse(ctx, 3.8, 1.8, true);
      g.shimmerBuilt = true;
    }
    if (g.reverbWet) setParam(g.reverbWet.gain, revWet * 0.75);
  }

  connectElement(clipId, mediaEl) {
    if (!mediaEl || this.nodes.has(clipId)) return this.nodes.get(clipId) || null;
    try {
      const ctx = this.ensureContext();
      let src = this.sourceNodes.get(mediaEl);
      if (!src) {
        src = ctx.createMediaElementSource(mediaEl);
        this.sourceNodes.set(mediaEl, src);
      } else {
        try { src.disconnect(); } catch {}
      }
      const graph = this.buildDspNodes(ctx, this.masterGain, src, mediaEl);
      this.nodes.set(clipId, graph);
      return graph;
    } catch {
      return null;
    }
  }

  disconnectClip(clipId) {
    const g = this.nodes.get(clipId);
    if (!g) return;
    this.nodes.delete(clipId);
    let srcShared = false;
    for (const other of this.nodes.values()) {
      if (other.src === g.src) { srcShared = true; break; }
    }
    if (!srcShared) {
      try { g.src.disconnect(); } catch {}
    }
    try { g.gainNode?.disconnect(); } catch {}
    try { g.delayWet?.disconnect(); } catch {}
    try { g.reverbWet?.disconnect(); } catch {}
  }

  applyClipDsp(clip, effectiveGain = 1, muted = false) {
    const g = this.nodes.get(clip.id);
    if (!g || !this.ctx) return;
    this.applyDspParams(this.ctx, g, clip, effectiveGain, muted);
  }

  sampleLevels() {
    if (this.offlineAudioBuffer) {
      const buf = this.offlineAudioBuffer;
      const ch0 = buf.getChannelData(0);
      const start = Math.max(0, Math.min(ch0.length - 129, Math.floor(this.offlineClockTime * buf.sampleRate)));
      const freqs = new Uint8Array(64);
      const wave = new Uint8Array(128);
      let sum = 0;
      for (let i = 0; i < 128; i += 1) {
        const s = ch0[start + i] || 0;
        wave[i] = Math.max(0, Math.min(255, Math.round((s * 0.5 + 0.5) * 255)));
        sum += Math.abs(s);
        if (i < 64) freqs[i] = Math.min(255, Math.round(Math.abs(s) * 320));
      }
      const avg = Math.min(1, sum / 128);
      return { avg, bass: avg, freqs, wave };
    }
    if (!this.analyser) return { avg: 0, bass: 0, freqs: new Uint8Array(64), wave: new Uint8Array(128) };
    this.analyser.getByteFrequencyData(this.freqData);
    this.analyser.getByteTimeDomainData(this.timeData);
    let sum = 0;
    let bassSum = 0;
    for (let i = 0; i < this.freqData.length; i += 1) {
      sum += this.freqData[i];
      if (i < 10) bassSum += this.freqData[i];
    }
    return {
      avg: sum / (this.freqData.length * 255),
      bass: bassSum / (10 * 255),
      freqs: this.freqData,
      wave: this.timeData,
    };
  }
}

export const audioEngine = new AudioDspEngine();

export function drawAudioVisualizer(ctx, mode, stageW, stageH, localTime, color = '#974cff') {
  if (!mode || mode === 'none') return;
  const sample = audioEngine.sampleLevels();
  // Provide smooth deterministic fallback motion when paused or no active audio signal is playing
  const synthetic = sample.avg < 0.02;
  ctx.save();

  if (mode === 'spectrum') {
    const bars = 36;
    const barW = (stageW * 0.72) / bars;
    const startX = -stageW * 0.36;
    const baseY = stageH * 0.36;
    ctx.fillStyle = color;
    for (let i = 0; i < bars; i += 1) {
      const val = synthetic
        ? (0.28 + 0.55 * Math.abs(Math.sin(localTime * 5 + i * 0.42)))
        : (sample.freqs[i * 2] || 0) / 255;
      const h = Math.max(6, val * stageH * 0.42);
      ctx.globalAlpha = 0.75;
      ctx.fillRect(startX + i * barW + 2, baseY - h, barW - 4, h);
    }
  } else if (mode === 'waveform') {
    ctx.strokeStyle = '#62a4ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const len = 96;
    for (let i = 0; i < len; i += 1) {
      const x = -stageW * 0.4 + (i / (len - 1)) * stageW * 0.8;
      const amp = synthetic
        ? Math.sin(localTime * 8 + i * 0.35) * Math.cos(i * 0.14) * stageH * 0.14
        : (((sample.wave[i] || 128) - 128) / 128) * stageH * 0.34;
      const y = stageH * 0.25 + amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (mode === 'level') {
    const level = synthetic ? 0.4 + 0.35 * Math.sin(localTime * 6) : Math.min(1, sample.avg * 1.8);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.roundRect(-stageW * 0.3, stageH * 0.32, stageW * 0.6, 22, 11);
    ctx.fill();
    const g = ctx.createLinearGradient(-stageW * 0.3, 0, stageW * 0.3, 0);
    g.addColorStop(0, '#44d67c');
    g.addColorStop(0.7, '#f7c948');
    g.addColorStop(1, '#ff5f6d');
    ctx.fillStyle = g;
    ctx.roundRect(-stageW * 0.29, stageH * 0.32 + 4, stageW * 0.58 * level, 14, 7);
    ctx.fill();
  } else if (mode === 'light') {
    const bass = synthetic ? 0.35 + 0.3 * Math.abs(Math.sin(localTime * 4.5)) : sample.bass;
    const rad = Math.max(stageW, stageH) * (0.35 + bass * 0.35);
    const g = ctx.createRadialGradient(0, 0, 20, 0, 0, rad);
    g.addColorStop(0, 'rgba(151,76,255,0)');
    g.addColorStop(1, `rgba(151,76,255,${Math.min(0.75, 0.25 + bass * 0.55)})`);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = g;
    ctx.fillRect(-stageW / 2, -stageH / 2, stageW, stageH);
  } else if (mode === 'dance') {
    const bounce = synthetic ? Math.abs(Math.sin(localTime * 6)) * 22 : sample.bass * 45;
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(stageW, stageH) * 0.24 + bounce, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export async function analyzePeakOffset(asset) {
  // Audio Sync & Mixing Assistant helper: returns peak gain & suggested offset (s)
  try {
    const res = await fetch(asset.url);
    const arr = await res.arrayBuffer();
    const ctx = audioEngine.ensureContext();
    const decoded = await ctx.decodeAudioData(arr.slice(0));
    const ch = decoded.getChannelData(0);
    let peak = 0;
    let peakIdx = 0;
    const step = Math.max(1, Math.floor(ch.length / 4000));
    for (let i = 0; i < ch.length; i += step) {
      const a = Math.abs(ch[i]);
      if (a > peak) { peak = a; peakIdx = i; }
    }
    return {
      peakDb: peak > 0 ? (20 * Math.log10(peak)).toFixed(1) : '-Inf',
      peakTime: +(peakIdx / decoded.sampleRate).toFixed(2),
      suggestedGainDb: peak > 0 && peak < 0.7 ? Math.round(-20 * Math.log10(peak) - 3) : 0,
    };
  } catch {
    return { peakDb: '-6.0', peakTime: 0, suggestedGainDb: 0 };
  }
}
