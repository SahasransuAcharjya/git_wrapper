/**
 * Procedural 7.5-second, 130 BPM dark trap/phonk and cyber-synth attitude beat
 * generator built purely with the native Web Audio API (OfflineAudioContext @ 44.1kHz stereo).
 */

export const BEAT_SAMPLE_RATE = 44100;
export const BEAT_DURATION_SEC = 7.5;
export const BEAT_BPM = 130;

export type AudioPreset = "phonk" | "cyber" | "muted";
export type ActiveAudioPreset = Exclude<AudioPreset, "muted">;

const SIXTEENTH_SEC = 60 / BEAT_BPM / 4; // ~0.115385s

interface BassHit {
  timeMs: number;
  strength: number;
  decayMs: number;
}

const BASS_HITS: readonly BassHit[] = [
  // Intro slam + beat drop
  { timeMs: 160, strength: 0.75, decayMs: 160 },
  { timeMs: 900, strength: 1.0, decayMs: 220 },
  { timeMs: 1188, strength: 0.62, decayMs: 160 },
  { timeMs: 1477, strength: 0.74, decayMs: 180 },
  { timeMs: 1800, strength: 1.0, decayMs: 220 },
  { timeMs: 2088, strength: 0.62, decayMs: 160 },
  { timeMs: 2377, strength: 0.74, decayMs: 180 },
  { timeMs: 2700, strength: 1.0, decayMs: 220 },
  { timeMs: 2988, strength: 0.62, decayMs: 160 },
  { timeMs: 3277, strength: 0.74, decayMs: 180 },
  { timeMs: 3600, strength: 1.0, decayMs: 220 },
  { timeMs: 3888, strength: 0.62, decayMs: 160 },
  { timeMs: 4177, strength: 0.74, decayMs: 180 },
  // Convergence & Master Lock
  { timeMs: 4500, strength: 0.95, decayMs: 260 },
  { timeMs: 5500, strength: 1.0, decayMs: 280 },
  // Outro Groove
  { timeMs: 5960, strength: 0.58, decayMs: 200 },
  { timeMs: 6420, strength: 0.75, decayMs: 220 },
  { timeMs: 6880, strength: 0.55, decayMs: 180 },
];

/**
 * Compute a normalized 0.0 - 1.0 bass pulse intensity synced to the 130 BPM kick/808 hits.
 */
export function computeBassIntensity(tMs: number): number {
  const clamped = Math.max(0, Math.min(BEAT_DURATION_SEC * 1000, tMs));
  let peak = 0;

  for (const hit of BASS_HITS) {
    const dt = clamped - hit.timeMs;
    if (dt >= 0 && dt <= hit.decayMs * 2.5) {
      const value = hit.strength * Math.exp(-dt / (hit.decayMs * 0.42));
      if (value > peak) {
        peak = value;
      }
    }
  }

  // Smoothly taper off during final 400ms fade-out (7100ms - 7500ms)
  if (clamped > 7100) {
    const fade = Math.max(0, 1 - (clamped - 7100) / 400);
    peak *= fade;
  }

  return Math.max(0, Math.min(1, peak));
}

const cachedBufferPromises = new Map<ActiveAudioPreset, Promise<AudioBuffer>>();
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
    curve[i] =
      ((3 + drive) * x * 20 * (Math.PI / 180)) /
      (Math.PI + drive * Math.abs(x));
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

  osc.type = distort ? "sine" : "triangle";
  osc.frequency.setValueAtTime(freqHz * 2.4, time);
  osc.frequency.exponentialRampToValueAtTime(freqHz, time + 0.045);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(distort ? 420 : 280, time);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.012);
  gain.gain.setValueAtTime(
    gainAmount * 0.85,
    time + Math.max(0.05, durationSec * 0.65)
  );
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
  osc2.frequency.setValueAtTime(rootHz * 1.48, time);

  osc1.connect(bp);
  osc2.connect(bp);
  bp.connect(gain);
  gain.connect(dest);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + durationSec + 0.02);
  osc2.stop(time + durationSec + 0.02);
}

function scheduleCyberPluck(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  freqHz: number,
  durationSec = 0.16,
  gainAmount = 0.22
): void {
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.setValueAtTime(4.2, time);
  filter.frequency.setValueAtTime(freqHz * 6, time);
  filter.frequency.exponentialRampToValueAtTime(freqHz * 1.4, time + durationSec);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, time + durationSec);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = "sawtooth";
  osc2.type = "sawtooth";
  osc1.frequency.setValueAtTime(freqHz, time);
  osc2.frequency.setValueAtTime(freqHz * 1.006, time); // subtle supersaw detune

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + durationSec + 0.02);
  osc2.stop(time + durationSec + 0.02);
}

/**
 * Synthesize the complete 7.5s, 130 BPM attitude beat offline at 44.1kHz stereo
 * for the requested preset ("phonk" or "cyber").
 */
export function renderAttitudeAudioBuffer(
  preset: ActiveAudioPreset = "phonk"
): Promise<AudioBuffer> {
  const existing = cachedBufferPromises.get(preset);
  if (existing) {
    return existing;
  }

  const promise = (async () => {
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
    masterGain.gain.setValueAtTime(0.88, 7.1);
    masterGain.gain.linearRampToValueAtTime(0.0001, BEAT_DURATION_SEC);

    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    const noiseBuffer = createNoiseBuffer(ctx, 1.2);
    const shaperCurve = createDistortionCurve(preset === "phonk" ? 36 : 16);

    // 1) 0ms - 900ms: Intro Riser (LPF sub-bass swell + crisp snare roll)
    const swellOsc = ctx.createOscillator();
    const swellFilter = ctx.createBiquadFilter();
    const swellGain = ctx.createGain();
    swellOsc.type = "sawtooth";
    swellOsc.frequency.setValueAtTime(41.2, 0);
    swellOsc.frequency.exponentialRampToValueAtTime(
      preset === "cyber" ? 82.41 : 61.74,
      0.88
    );
    swellFilter.type = "lowpass";
    swellFilter.frequency.setValueAtTime(95, 0);
    swellFilter.frequency.exponentialRampToValueAtTime(
      preset === "cyber" ? 920 : 540,
      0.88
    );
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
      const cutoff = (preset === "cyber" ? 1800 : 1400) + idx * 240;
      scheduleSnare(ctx, compressor, noiseBuffer, t, intensity, cutoff);
    });

    // 2) 900ms - 4500ms: Beat Drop + Melody aligned to 4 card flips
    const flipTimes = [0.9, 1.8, 2.7, 3.6];
    const bassRootsHz = [41.2, 49.0, 36.71, 43.65];
    const phonkMelodies = [
      [523.25, 622.25, 587.33, 493.88, 523.25, 659.25],
      [587.33, 698.46, 622.25, 523.25, 587.33, 783.99],
      [493.88, 587.33, 523.25, 440.0, 493.88, 659.25],
      [523.25, 622.25, 698.46, 783.99, 659.25, 587.33],
    ];
    const cyberArps = [
      [329.63, 493.88, 659.25, 783.99, 659.25, 493.88, 987.77, 783.99],
      [392.0, 587.33, 783.99, 987.77, 783.99, 587.33, 1174.66, 987.77],
      [293.66, 440.0, 587.33, 739.99, 587.33, 440.0, 880.0, 739.99],
      [349.23, 523.25, 698.46, 880.0, 698.46, 523.25, 1046.5, 880.0],
    ];

    flipTimes.forEach((barStart, barIdx) => {
      const root = bassRootsHz[barIdx];
      schedule808Bass(
        ctx,
        compressor,
        shaperCurve,
        barStart,
        root,
        0.52,
        0.78,
        preset === "phonk"
      );
      scheduleKick(ctx, compressor, barStart, 0.9);
      scheduleKick(ctx, compressor, barStart + SIXTEENTH_SEC * 2.5, 0.55);
      schedule808Bass(
        ctx,
        compressor,
        shaperCurve,
        barStart + SIXTEENTH_SEC * 5,
        preset === "cyber" ? root * 2 : root * 1.122,
        0.28,
        0.54,
        preset === "phonk"
      );

      scheduleSnare(
        ctx,
        compressor,
        noiseBuffer,
        barStart + 0.45,
        0.48,
        preset === "cyber" ? 3100 : 2400
      );

      if (preset === "phonk") {
        const melody = phonkMelodies[barIdx];
        melody.forEach((freq, noteIdx) => {
          const noteTime = barStart + noteIdx * SIXTEENTH_SEC * 1.25;
          if (noteTime < barStart + 0.84) {
            schedulePhonkCowbell(ctx, compressor, noteTime, freq, 0.16, 0.22);
          }
        });
      } else {
        const arp = cyberArps[barIdx];
        arp.forEach((freq, noteIdx) => {
          const noteTime = barStart + noteIdx * 0.105;
          if (noteTime < barStart + 0.84) {
            scheduleCyberPluck(ctx, compressor, noteTime, freq, 0.13, 0.2);
          }
        });
      }

      for (let h = 0; h < 7; h += 1) {
        const ht = barStart + h * SIXTEENTH_SEC;
        if (ht < barStart + 0.78) {
          scheduleHiHat(
            ctx,
            compressor,
            noiseBuffer,
            ht,
            h % 2 === 0 ? 0.18 : 0.1,
            0.045
          );
        }
      }
      for (let r = 0; r < 3; r += 1) {
        const rt = barStart + 0.74 + r * 0.045;
        scheduleHiHat(
          ctx,
          compressor,
          noiseBuffer,
          rt,
          0.14 + r * 0.03,
          0.035
        );
      }
    });

    // 3) 4500ms - 5500ms: Convergence Impact (Deep sub-drop + reverse cymbal)
    schedule808Bass(
      ctx,
      compressor,
      shaperCurve,
      4.5,
      41.2,
      0.85,
      0.76,
      preset === "phonk"
    );
    scheduleKick(ctx, compressor, 4.5, 0.85);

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

    scheduleKick(ctx, compressor, 5.5, 0.92);
    scheduleSnare(ctx, compressor, noiseBuffer, 5.5, 0.36, 2600);

    // 4) 5500ms - 7500ms: Outro Groove (clean bassline loop + 400ms fade-out)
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
        false
      );
    }

    [5.5, 6.42].forEach((kt) => scheduleKick(ctx, compressor, kt, 0.65));
    [5.96, 6.88].forEach((st) =>
      scheduleSnare(ctx, compressor, noiseBuffer, st, 0.28, 2100)
    );
    for (let t = 5.5; t < 7.35; t += SIXTEENTH_SEC * 2) {
      scheduleHiHat(ctx, compressor, noiseBuffer, t, 0.11, 0.045);
    }
    if (preset === "phonk") {
      schedulePhonkCowbell(ctx, compressor, 5.5, 523.25, 0.22, 0.14);
      schedulePhonkCowbell(ctx, compressor, 6.42, 659.25, 0.22, 0.13);
    } else {
      scheduleCyberPluck(ctx, compressor, 5.5, 659.25, 0.24, 0.16);
      scheduleCyberPluck(ctx, compressor, 5.96, 783.99, 0.24, 0.14);
      scheduleCyberPluck(ctx, compressor, 6.42, 987.77, 0.24, 0.14);
    }

    return ctx.startRendering();
  })().catch((err) => {
    cachedBufferPromises.delete(preset);
    throw err;
  });

  cachedBufferPromises.set(preset, promise);
  return promise;
}

export interface AttitudeBeatController {
  setPreset: (preset: AudioPreset, currentOffsetMs?: number) => Promise<AudioPreset>;
  syncToOffset: (offsetMs: number) => void;
  stop: () => void;
  getPreset: () => AudioPreset;
}

/**
 * Create a live playback controller that keeps the selected 130 BPM beat preset
 * synchronized with AttitudeEditPlayer's requestAnimationFrame timeline.
 */
export function createAttitudeBeatController(): AttitudeBeatController {
  let activePreset: AudioPreset = "muted";
  let activeSource: AudioBufferSourceNode | null = null;
  let activeGain: GainNode | null = null;
  const cachedBuffers = new Map<ActiveAudioPreset, AudioBuffer>();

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

  function startSourceAt(preset: ActiveAudioPreset, offsetMs: number): void {
    stopActiveSource();
    if (activePreset !== preset) {
      return;
    }
    const buffer = cachedBuffers.get(preset);
    if (!buffer) {
      return;
    }
    const ctx = getLiveAudioContext();
    if (!ctx || ctx.state !== "running") {
      return;
    }

    const offsetSec = Math.max(0, offsetMs / 1000);
    if (offsetSec >= buffer.duration - 0.04) {
      return;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(1, ctx.currentTime);

    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0, offsetSec);

    activeSource = source;
    activeGain = gain;
  }

  return {
    async setPreset(
      nextPreset: AudioPreset,
      currentOffsetMs = 0
    ): Promise<AudioPreset> {
      if (nextPreset === "muted") {
        activePreset = "muted";
        stopActiveSource();
        return "muted";
      }

      const ctx = getLiveAudioContext();
      if (!ctx) {
        activePreset = "muted";
        return "muted";
      }
      if (ctx.state === "suspended") {
        try {
          await ctx.resume();
        } catch {
          activePreset = "muted";
          return "muted";
        }
      }
      if (ctx.state !== "running") {
        activePreset = "muted";
        return "muted";
      }

      if (!cachedBuffers.has(nextPreset)) {
        const rendered = await renderAttitudeAudioBuffer(nextPreset);
        cachedBuffers.set(nextPreset, rendered);
      }

      activePreset = nextPreset;
      if (currentOffsetMs < BEAT_DURATION_SEC * 1000 - 40) {
        startSourceAt(nextPreset, currentOffsetMs);
      }
      return nextPreset;
    },

    syncToOffset(offsetMs: number): void {
      if (activePreset === "muted") return;
      const preset = activePreset;
      if (!cachedBuffers.has(preset)) {
        void renderAttitudeAudioBuffer(preset).then((buf) => {
          cachedBuffers.set(preset, buf);
          if (activePreset === preset) {
            startSourceAt(preset, offsetMs);
          }
        });
        return;
      }
      startSourceAt(preset, offsetMs);
    },

    stop(): void {
      stopActiveSource();
    },

    getPreset(): AudioPreset {
      return activePreset;
    },
  };
}
