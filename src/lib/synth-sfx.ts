/**
 * Native Web Audio API synthesizer for Neon Noir Wrapped edit SFX.
 * Generates bass sub-drops, filtered noise whooshes, and magnetic lock chimes
 * without external audio assets.
 */

export type SfxCueType = "subDrop" | "whooshIn" | "whooshOut" | "lockSlam";

export interface SfxCue {
  id: string;
  atMs: number;
  type: SfxCueType;
}

export const TIMELINE_SFX_CUES: readonly SfxCue[] = [
  { id: "intro-slam", atMs: 160, type: "subDrop" },
  { id: "intro-exit", atMs: 760, type: "whooshOut" },
  { id: "card-1-in", atMs: 900, type: "whooshIn" },
  { id: "card-1-out", atMs: 1620, type: "whooshOut" },
  { id: "card-2-in", atMs: 1800, type: "whooshIn" },
  { id: "card-2-out", atMs: 2520, type: "whooshOut" },
  { id: "card-3-in", atMs: 2700, type: "whooshIn" },
  { id: "card-3-out", atMs: 3420, type: "whooshOut" },
  { id: "card-4-in", atMs: 3600, type: "whooshIn" },
  { id: "converge-whoosh", atMs: 4500, type: "whooshOut" },
  { id: "master-lock", atMs: 5380, type: "lockSlam" },
];

let sharedAudioCtx: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  if (sharedAudioCtx) {
    return sharedAudioCtx;
  }

  const win = window as Window & {
    webkitAudioContext?: typeof AudioContext;
  };
  const AudioCtx = window.AudioContext || win.webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }

  sharedAudioCtx = new AudioCtx();
  return sharedAudioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }

  const length = Math.floor(ctx.sampleRate * 0.6);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

/**
 * Create and resume the shared AudioContext inside a user gesture handler.
 */
export async function unlockAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) {
    return false;
  }
  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  return ctx.state === "running";
}

/**
 * Synthesize a punchy Neon Noir bass sub-drop for slam impacts.
 */
export function playSubDrop(intensity = 1): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") {
    return;
  }

  const now = ctx.currentTime;
  const gainScale = Math.max(0.2, Math.min(1.2, intensity));

  // Deep sub body
  const subOsc = ctx.createOscillator();
  const subGain = ctx.createGain();
  subOsc.type = "sine";
  subOsc.frequency.setValueAtTime(135, now);
  subOsc.frequency.exponentialRampToValueAtTime(36, now + 0.32);

  subGain.gain.setValueAtTime(0.001, now);
  subGain.gain.linearRampToValueAtTime(0.45 * gainScale, now + 0.015);
  subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

  subOsc.connect(subGain);
  subGain.connect(ctx.destination);
  subOsc.start(now);
  subOsc.stop(now + 0.38);

  // Crisp attack transient
  const clickOsc = ctx.createOscillator();
  const clickGain = ctx.createGain();
  clickOsc.type = "triangle";
  clickOsc.frequency.setValueAtTime(240, now);
  clickOsc.frequency.exponentialRampToValueAtTime(58, now + 0.055);

  clickGain.gain.setValueAtTime(0.24 * gainScale, now);
  clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

  clickOsc.connect(clickGain);
  clickGain.connect(ctx.destination);
  clickOsc.start(now);
  clickOsc.stop(now + 0.075);
}

/**
 * Synthesize a bandpass-filtered noise whoosh for card whip-pan flips.
 */
export function playNoiseWhoosh(
  direction: "in" | "out" = "in",
  durationSec = 0.22
): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") {
    return;
  }

  const now = ctx.currentTime;
  const dur = Math.max(0.1, Math.min(0.55, durationSec));

  const source = ctx.createBufferSource();
  source.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.setValueAtTime(2.6, now);

  if (direction === "in") {
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(3200, now + dur);
  } else {
    filter.frequency.setValueAtTime(2600, now);
    filter.frequency.exponentialRampToValueAtTime(380, now + dur);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.22, now + dur * 0.42);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  source.start(now);
  source.stop(now + dur + 0.02);
}

/**
 * Synthesize a subtle cyan lock-in harmonic chime paired with a low thud.
 */
export function playLockChime(): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") {
    return;
  }

  const now = ctx.currentTime;
  const notes = [523.25, 783.99]; // C5 -> G5 crisp fifth shimmer

  notes.forEach((freq, idx) => {
    const start = now + idx * 0.045;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.11, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.3);
  });
}

/**
 * Dispatch a timeline SFX cue by type.
 */
export function triggerSfxCue(type: SfxCueType): void {
  switch (type) {
    case "subDrop":
      playSubDrop(1);
      break;
    case "whooshIn":
      playNoiseWhoosh("in", 0.22);
      break;
    case "whooshOut":
      playNoiseWhoosh("out", 0.16);
      break;
    case "lockSlam":
      playSubDrop(0.85);
      playLockChime();
      break;
  }
}
