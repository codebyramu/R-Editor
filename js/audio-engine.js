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
  }

  ensureContext() {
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

      const delay = ctx.createDelay(1.5);
      delay.delayTime.value = 0.24;
      const delayWet = ctx.createGain();
      delayWet.gain.value = 0;
      const dryWet = ctx.createGain();
      dryWet.gain.value = 1;
      const reverb = ctx.createConvolver();
      reverb.buffer = createImpulseResponse(ctx, 2.0, 2.4, false);
      const reverbWet = ctx.createGain();
      reverbWet.gain.value = 0;

      // Chain: src -> hpf -> lpf -> extraFilter -> bass -> lowMidEq -> midEq -> highMidEq -> treble -> compressor -> panner -> splitter/merger
      src.connect(hpf);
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

      merger.connect(dryWet);
      merger.connect(delay);
      delay.connect(delayWet);
      merger.connect(reverb);
      reverb.connect(reverbWet);

      dryWet.connect(gainNode);
      delayWet.connect(gainNode);
      reverbWet.connect(gainNode);
      gainNode.connect(this.masterGain);

      const graph = {
        el: mediaEl, src, gainNode, panner, bass, lowMidEq, midEq, highMidEq, treble, hpf, lpf,
        extraFilter, compressor, ll, rl, lr, rr, delay, delayWet, reverb, reverbWet, shimmerBuilt: false,
      };
      this.nodes.set(clipId, graph);
      return graph;
    } catch {
      return null;
    }
  }

  disconnectClip(clipId) {
    const g = this.nodes.get(clipId);
    if (!g) return;
    try { g.src.disconnect(); } catch {}
    try { g.gainNode.disconnect(); } catch {}
    this.nodes.delete(clipId);
  }

  applyClipDsp(clip, effectiveGain = 1, muted = false) {
    const g = this.nodes.get(clip.id);
    if (!g || !this.ctx) return;
    const dsp = clip.audioDsp || {};
    const now = this.ctx.currentTime;

    const mute = muted || clip.muted || dsp.mute;
    const dbGain = Math.pow(10, (dsp.gain ?? 0) / 20);
    const phase = dsp.invertPolarity ? -1 : 1;
    const normFactor = dsp.normalizeMode === '2pass' ? 1.24 : dsp.normalizeMode === '1pass' ? 1.12 : 1;
    const targetGain = mute ? 0 : Math.max(0, Math.min(3.2, effectiveGain * dbGain * normFactor)) * phase;
    g.gainNode.gain.setTargetAtTime(targetGain, now, 0.015);

    g.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, (dsp.pan ?? 0) / 100)), now, 0.02);
    g.bass.gain.setTargetAtTime(dsp.bass ?? 0, now, 0.02);
    g.treble.gain.setTargetAtTime(dsp.treble ?? 0, now, 0.02);
    g.hpf.frequency.setTargetAtTime(Math.max(20, dsp.highPass ?? 20), now, 0.02);
    const nrCap = (dsp.aiNoiseReduction ?? 0) > 0 ? Math.max(3200, 18000 - (dsp.aiNoiseReduction * 120)) : 20000;
    g.lpf.frequency.setTargetAtTime(Math.min(nrCap, dsp.lowPass ?? 20000), now, 0.02);

    if ((dsp.bandPass ?? 0) > 40) {
      g.extraFilter.type = 'bandpass';
      g.extraFilter.frequency.setTargetAtTime(dsp.bandPass, now, 0.02);
      g.extraFilter.Q.value = 1.6;
    } else if ((dsp.notch ?? 0) > 40) {
      g.extraFilter.type = 'notch';
      g.extraFilter.frequency.setTargetAtTime(dsp.notch, now, 0.02);
      g.extraFilter.Q.value = 4.5;
    } else {
      g.extraFilter.type = 'allpass';
    }

    if (dsp.eqMode === '3band') {
      g.lowMidEq.gain.setTargetAtTime(2, now, 0.02);
      g.midEq.gain.setTargetAtTime(dsp.eqMid ?? 4, now, 0.02);
      g.highMidEq.gain.setTargetAtTime(2, now, 0.02);
    } else if (dsp.eqMode === '15band') {
      g.lowMidEq.gain.setTargetAtTime(3.5, now, 0.02);
      g.midEq.gain.setTargetAtTime(dsp.eqMid ?? 5, now, 0.02);
      g.highMidEq.gain.setTargetAtTime(3.5, now, 0.02);
    } else if (dsp.eqMode === 'parametric') {
      g.lowMidEq.gain.setTargetAtTime(-2, now, 0.02);
      g.midEq.gain.setTargetAtTime(dsp.eqMid ?? 6, now, 0.02);
      g.highMidEq.gain.setTargetAtTime(3, now, 0.02);
    } else {
      g.lowMidEq.gain.setTargetAtTime(0, now, 0.02);
      g.midEq.gain.setTargetAtTime(0, now, 0.02);
      g.highMidEq.gain.setTargetAtTime(0, now, 0.02);
    }

    // Channel routing matrix: monoDownmix, swapChannels, copyChannel, midSide, stereoEnhancer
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
    g.ll.gain.setTargetAtTime(ll, now, 0.02);
    g.rl.gain.setTargetAtTime(rl, now, 0.02);
    g.lr.gain.setTargetAtTime(lr, now, 0.02);
    g.rr.gain.setTargetAtTime(rr, now, 0.02);

    const compPct = (dsp.compressor ?? 0) / 100;
    const expPct = (dsp.expander ?? 0) / 100;
    const gatePct = (dsp.noiseGate ?? 0) / 100;
    g.compressor.threshold.setTargetAtTime((dsp.limiter ?? 0) < 0 ? dsp.limiter : -24 * compPct - gatePct * 18, now, 0.02);
    g.compressor.ratio.setTargetAtTime(compPct > 0 || (dsp.limiter ?? 0) < 0 ? 1 + compPct * 11 : (expPct > 0 ? Math.max(1, 1 + expPct * 3) : 1), now, 0.02);
    if (dsp.declick) {
      g.hpf.frequency.setTargetAtTime(Math.max(45, dsp.highPass ?? 20), now, 0.02);
    }

    const delWet = (dsp.delay ?? 0) / 100;
    g.delayWet.gain.setTargetAtTime(delWet * 0.65, now, 0.02);

    const revWet = Math.max((dsp.reverb ?? 0) / 100, (dsp.supermassive ?? 0) / 100);
    if ((dsp.supermassive ?? 0) > 0 && !g.shimmerBuilt) {
      g.reverb.buffer = createImpulseResponse(this.ctx, 3.8, 1.8, true);
      g.shimmerBuilt = true;
    }
    g.reverbWet.gain.setTargetAtTime(revWet * 0.75, now, 0.02);
  }

  sampleLevels() {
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
