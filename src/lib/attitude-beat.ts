/**
 * Procedural 7.5-second, 130 BPM dark trap / phonk attitude beat generator
 * built purely with the native Web Audio API (OfflineAudioContext @ 44.1kHz stereo).
 */

export const BEAT_SAMPLE_RATE = 44100;
export const BEAT_DURATION_SEC = 7.5;
export const BEAT_BPM = 130;

const SIXTEENTH_SEC = 60 / BEAT_BPM / 4; // ~0.115385s

let cachedBufferPromise: Promise<AudioBuffer> | null = null;
let liveAudioCtx: AudioContext | null = null;

function getLiveAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  if (liveAudioCtx) {
    return liveAudioCtx;
  }
  const win = window as Window & {
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctx = window.AudioContext || win.webkitAudioContext;
  if (!Ctx) {
    return null;
  }
  liveAudioCtx = new Ctx();
  return liveAudioCtx;
}

function createNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec: number
): AudioBuffer {
  const frameCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, frameCount, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    let seed = (ch + 1) * 1337;
    for (let i = 0; i < frameCount; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
  }
  return buffer;
}

function createDistortionCurve(drive = 28): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + drive) * x * 20 * (Math.PI / 180)) / (Math.PI + drive * Math.abs(x));
  }
  return curve;
}

function scheduleKick(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  gainAmount = 0.85
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(155, time);
  osc.frequency.exponentialRampToValueAtTime(46, time + 0.09);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.24);
}

function schedule808Bass(
  ctx: BaseAudioContext,
  dest: AudioNode,
  shaperCurve: Float32Array<ArrayBuffer>,
  time: number,
  freqHz: number,
  durationSec: number,
  gainAmount = 0.72,
  distort = true
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = "sine";
  osc.frequency.setValueAtTime(freqHz * 2.4, time);
  osc.frequency.exponentialRampToValueAtTime(freqHz, time + 0.045);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(distort ? 420 : 210, time);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.012);
  gain.gain.setValueAtTime(gainAmount * 0.85, time + Math.max(0.05, durationSec * 0.65));
  gain.gain.exponentialRampToValueAtTime(0.001, time + durationSec);

  if (distort) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = shaperCurve;
    shaper.oversample = "2x";
    osc.connect(shaper);
    shaper.connect(filter);
  } else {
    osc.connect(filter);
  }

  filter.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + durationSec + 0.03);
}

function scheduleSnare(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
  gainAmount = 0.42,
  cutoffHz = 2200
): void {
  // Snappy noise burst
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const hp = ctx.createBiquadFilter();
  hp.type = "bandpass";
  hp.frequency.setValueAtTime(cutoffHz, time);
  hp.Q.setValueAtTime(1.1, time);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.001, time);
  noiseGain.gain.linearRampToValueAtTime(gainAmount, time + 0.004);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

  noise.connect(hp);
  hp.connect(noiseGain);
  noiseGain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.18);

  // Body transient
  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = "triangle";
  body.frequency.setValueAtTime(195, time);
  body.frequency.exponentialRampToValueAtTime(105, time + 0.07);
  bodyGain.gain.setValueAtTime(gainAmount * 0.65, time);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);

  body.connect(bodyGain);
  bodyGain.connect(dest);
  body.start(time);
  body.stop(time + 0.1);
}

function scheduleHiHat(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
  gainAmount = 0.16,
  durationSec = 0.05
): void {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.setValueAtTime(7200, time);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.001, time + durationSec);

  noise.connect(hp);
  hp.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + durationSec + 0.01);
}

function schedulePhonkCowbell(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  rootHz: number,
  durationSec = 0.19,
  gainAmount = 0.24
): void {
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(rootHz * 1.45, time);
  bp.Q.setValueAtTime(2.8, time);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, time + durationSec);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = "square";
  osc2.type = "sawtooth";
  osc1.frequency.setValueAtTime(rootHz, time);
  osc2.frequency.setValueAtTime(rootHz * 1.48, time); // classic cowbell interval

  osc1.connect(bp);
  osc2.connect(bp);
  bp.connect(gain);
  gain.connect(dest);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + durationSec + 0.02);
  osc2.stop(time + durationSec + 0.02);
}

/**
 * Synthesize the complete 7.5s, 130 BPM dark trap/phonk attitude beat offline at 44.1kHz stereo.
 */
export function renderAttitudeAudioBuffer(): Promise<AudioBuffer> {
  if (cachedBufferPromise) {
    return cachedBufferPromise;
  }

  cachedBufferPromise = (async () => {
    if (typeof window === "undefined") {
      throw new Error("OfflineAudioContext is only available in the browser.");
    }

    const win = window as Window & {
      webkitOfflineAudioContext?: typeof OfflineAudioContext;
    };
    const OfflineCtx =
      window.OfflineAudioContext || win.webkitOfflineAudioContext;
    if (!OfflineCtx) {
      throw new Error("OfflineAudioContext is not supported in this browser.");
    }

    const totalFrames = Math.round(BEAT_SAMPLE_RATE * BEAT_DURATION_SEC);
    const ctx = new OfflineCtx(2, totalFrames, BEAT_SAMPLE_RATE);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, 0);
    compressor.knee.setValueAtTime(14, 0);
    compressor.ratio.setValueAtTime(5, 0);
    compressor.attack.setValueAtTime(0.003, 0);
    compressor.release.setValueAtTime(0.16, 0);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.88, 0);
    // Smooth 400ms fade-out at the end (7.10s -> 7.50s)
    masterGain.gain.setValueAtTime(0.88, 7.1);
    masterGain.gain.linearRampToValueAtTime(0.0001, BEAT_DURATION_SEC);

    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    const noiseBuffer = createNoiseBuffer(ctx, 1.2);
    const shaperCurve = createDistortionCurve(34);

    // ------------------------------------------------------------------
    // 1) 0ms - 900ms: Intro Riser (LPF sub-bass swell + crisp snare roll)
    // ------------------------------------------------------------------
    const swellOsc = ctx.createOscillator();
    const swellFilter = ctx.createBiquadFilter();
    const swellGain = ctx.createGain();
    swellOsc.type = "sawtooth";
    swellOsc.frequency.setValueAtTime(41.2, 0); // E1
    swellOsc.frequency.exponentialRampToValueAtTime(61.74, 0.88);
    swellFilter.type = "lowpass";
    swellFilter.frequency.setValueAtTime(95, 0);
    swellFilter.frequency.exponentialRampToValueAtTime(540, 0.88);
    swellGain.gain.setValueAtTime(0.001, 0);
    swellGain.gain.linearRampToValueAtTime(0.42, 0.82);
    swellGain.gain.exponentialRampToValueAtTime(0.001, 0.9);
    swellOsc.connect(swellFilter);
    swellFilter.connect(swellGain);
    swellGain.connect(compressor);
    swellOsc.start(0);
    swellOsc.stop(0.91);

    const introSnareTimes = [0.12, 0.28, 0.44, 0.56, 0.66, 0.74, 0.8, 0.85];
    introSnareTimes.forEach((t, idx) => {
      const intensity = 0.14 + (idx / introSnareTimes.length) * 0.34;
      const cutoff = 1400 + idx * 240;
      scheduleSnare(ctx, compressor, noiseBuffer, t, intensity, cutoff);
    });

    // ------------------------------------------------------------------
    // 2) 900ms - 4500ms: Beat Drop + Phonk Melody aligned to 4 card flips
    //    Flip timestamps: 0.90s, 1.80s, 2.70s, 3.60s
    // ------------------------------------------------------------------
    const flipTimes = [0.9, 1.8, 2.7, 3.6];
    const bassRootsHz = [41.2, 49.0, 36.71, 43.65]; // E1 -> G1 -> D1 -> F1
    const cowbellPatternsHz = [
      [523.25, 622.25, 587.33, 493.88, 523.25, 659.25], // C5 Eb5 D5 B4 C5 E5
      [587.33, 698.46, 622.25, 523.25, 587.33, 783.99],
      [493.88, 587.33, 523.25, 440.0, 493.88, 659.25],
      [523.25, 622.25, 698.46, 783.99, 659.25, 587.33],
    ];

    flipTimes.forEach((barStart, barIdx) => {
      const root = bassRootsHz[barIdx];
      // Heavy distorted 808 + kick locked to card-flip slam
      schedule808Bass(ctx, compressor, shaperCurve, barStart, root, 0.52, 0.78, true);
      scheduleKick(ctx, compressor, barStart, 0.9);
      scheduleKick(ctx, compressor, barStart + SIXTEENTH_SEC * 2.5, 0.55);
      schedule808Bass(
        ctx,
        compressor,
        shaperCurve,
        barStart + SIXTEENTH_SEC * 5,
        root * 1.122,
        0.28,
        0.54,
        true
      );

      // Crisp snare backbeat at midpoint of each 900ms card window
      scheduleSnare(ctx, compressor, noiseBuffer, barStart + 0.45, 0.48, 2400);

      // Driving phonk cowbell melody quantized to 130 BPM 16ths inside the 900ms window
      const melody = cowbellPatternsHz[barIdx];
      melody.forEach((freq, noteIdx) => {
        const noteTime = barStart + noteIdx * SIXTEENTH_SEC * 1.25;
        if (noteTime < barStart + 0.84) {
          schedulePhonkCowbell(ctx, compressor, noteTime, freq, 0.16, 0.22);
        }
      });

      // Crisp hi-hats + rapid roll leading into next flip
      for (let h = 0; h < 7; h += 1) {
        const ht = barStart + h * SIXTEENTH_SEC;
        if (ht < barStart + 0.78) {
          scheduleHiHat(ctx, compressor, noiseBuffer, ht, h % 2 === 0 ? 0.18 : 0.1, 0.045);
        }
      }
      // 32nd-note trap hi-hat roll at end of card flip
      for (let r = 0; r < 3; r += 1) {
        const rt = barStart + 0.74 + r * 0.045;
        scheduleHiHat(ctx, compressor, noiseBuffer, rt, 0.14 + r * 0.03, 0.035);
      }
    });

    // ------------------------------------------------------------------
    // 3) 4500ms - 5500ms: Convergence Impact (Deep sub-drop + reverse cymbal)
    // ------------------------------------------------------------------
    schedule808Bass(ctx, compressor, shaperCurve, 4.5, 41.2, 0.85, 0.76, true);
    scheduleKick(ctx, compressor, 4.5, 0.85);

    // Reverse cymbal whoosh rising into 5.500s Master Card lock
    const revNoise = ctx.createBufferSource();
    revNoise.buffer = noiseBuffer;
    const revFilter = ctx.createBiquadFilter();
    revFilter.type = "bandpass";
    revFilter.Q.setValueAtTime(1.8, 4.5);
    revFilter.frequency.setValueAtTime(360, 4.5);
    revFilter.frequency.exponentialRampToValueAtTime(7800, 5.48);

    const revGain = ctx.createGain();
    revGain.gain.setValueAtTime(0.001, 4.5);
    revGain.gain.exponentialRampToValueAtTime(0.45, 5.47);
    revGain.gain.exponentialRampToValueAtTime(0.001, 5.55);

    revNoise.connect(revFilter);
    revFilter.connect(revGain);
    revGain.connect(compressor);
    revNoise.start(4.5);
    revNoise.stop(5.58);

    // Master lock impact at 5500ms
    scheduleKick(ctx, compressor, 5.5, 0.92);
    scheduleSnare(ctx, compressor, noiseBuffer, 5.5, 0.36, 2600);

    // ------------------------------------------------------------------
    // 4) 5500ms - 7500ms: Outro Groove (clean bassline loop + 400ms fade)
    // ------------------------------------------------------------------
    const outroBassSteps = [
      { t: 5.5, freq: 41.2, dur: 0.42 },
      { t: 5.96, freq: 49.0, dur: 0.38 },
      { t: 6.42, freq: 41.2, dur: 0.42 },
      { t: 6.88, freq: 55.0, dur: 0.56 },
    ];
    for (const note of outroBassSteps) {
      schedule808Bass(
        ctx,
        compressor,
        shaperCurve,
        note.t,
        note.freq,
        note.dur,
        0.62,
        false // clean bassline in outro
      );
    }

    // Light groove pulse in outro
    [5.5, 6.42].forEach((kt) => scheduleKick(ctx, compressor, kt, 0.65));
    [5.96, 6.88].forEach((st) =>
      scheduleSnare(ctx, compressor, noiseBuffer, st, 0.28, 2100)
    );
    for (let t = 5.5; t < 7.35; t += SIXTEENTH_SEC * 2) {
      scheduleHiHat(ctx, compressor, noiseBuffer, t, 0.11, 0.045);
    }
    schedulePhonkCowbell(ctx, compressor, 5.5, 523.25, 0.22, 0.14);
    schedulePhonkCowbell(ctx, compressor, 6.42, 659.25, 0.22, 0.13);

    return ctx.startRendering();
  })().catch((err) => {
    cachedBufferPromise = null;
    throw err;
  });

  return cachedBufferPromise;
}

export interface AttitudeBeatController {
  setEnabled: (enabled: boolean, currentOffsetMs?: number) => Promise<boolean>;
  syncToOffset: (offsetMs: number) => void;
  stop: () => void;
  isEnabled: () => boolean;
}

/**
 * Create a live playback controller that keeps the rendered 130 BPM beat
 * synchronized with AttitudeEditPlayer's requestAnimationFrame timeline.
 */
export function createAttitudeBeatController(): AttitudeBeatController {
  let enabled = false;
  let activeSource: AudioBufferSourceNode | null = null;
  let activeGain: GainNode | null = null;
  let cachedBuffer: AudioBuffer | null = null;

  function stopActiveSource(): void {
    if (activeSource) {
      try {
        activeSource.stop();
      } catch {
        // Ignore already-stopped source.
      }
      activeSource.disconnect();
      activeSource = null;
    }
    if (activeGain) {
      activeGain.disconnect();
      activeGain = null;
    }
  }

  function startSourceAt(offsetMs: number): void {
    stopActiveSource();
    if (!enabled || !cachedBuffer) {
      return;
    }
    const ctx = getLiveAudioContext();
    if (!ctx || ctx.state !== "running") {
      return;
    }

    const offsetSec = Math.max(0, offsetMs / 1000);
    if (offsetSec >= cachedBuffer.duration - 0.04) {
      return;
    }

    const source = ctx.createBufferSource();
    source.buffer = cachedBuffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(1, ctx.currentTime);

    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0, offsetSec);

    activeSource = source;
    activeGain = gain;
  }

  return {
    async setEnabled(nextEnabled: boolean, currentOffsetMs = 0): Promise<boolean> {
      if (!nextEnabled) {
        enabled = false;
        stopActiveSource();
        return false;
      }

      const ctx = getLiveAudioContext();
      if (!ctx) {
        enabled = false;
        return false;
      }
      if (ctx.state === "suspended") {
        try {
          await ctx.resume();
        } catch {
          enabled = false;
          return false;
        }
      }
      if (ctx.state !== "running") {
        enabled = false;
        return false;
      }

      if (!cachedBuffer) {
        cachedBuffer = await renderAttitudeAudioBuffer();
      }

      enabled = true;
      if (currentOffsetMs < BEAT_DURATION_SEC * 1000 - 40) {
        startSourceAt(currentOffsetMs);
      }
      return true;
    },

    syncToOffset(offsetMs: number): void {
      if (!enabled) return;
      if (!cachedBuffer) {
        void renderAttitudeAudioBuffer().then((buf) => {
          cachedBuffer = buf;
          if (enabled) startSourceAt(offsetMs);
        });
        return;
      }
      startSourceAt(offsetMs);
    },

    stop(): void {
      stopActiveSource();
    },

    isEnabled(): boolean {
      return enabled;
    },
  };
}
