/**
 * Studio-grade procedural Web Audio API sound-design suite for the
 * RESQ Driver Milestone Celebration.
 *
 * Architecture:
 *   [Voices / StereoPannerNode] -> [Session Bus (instant clean cancellation)]
 *       ├─ dryBus (0.88) ───────────────────────────────┐
 *       └─ reverbSend -> ConvolverNode (0.46s stereo) ──┴─> wetBus (0.18)
 *                                                                 │
 *                                                           masterGain (smooth mute ramp)
 *                                                                 │
 *                                                           softClip (WaveShaper, 2x)
 *                                                                 │
 *                                                       DynamicsCompressorNode
 *                                                        (threshold -10, ratio 6)
 *                                                                 │
 *                                                          ctx.destination
 *
 * Zero external audio files, zero latency, autoplay-safe, strict TypeScript.
 */

export type StatPopStep = 1 | 2 | 3;

export interface SoundOptions {
  /** Skip playback when true. */
  muted?: boolean;
  /** Optional volume multiplier between 0 and 1 (defaults to 1). */
  volume?: number;
  /** Stereo pan position between -1 (left) and +1 (right). */
  pan?: number;
}

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

interface ActiveVoice {
  stop: (fadeSec?: number) => void;
}

interface MasterBus {
  ctx: AudioContext;
  dryBus: GainNode;
  reverbSend: GainNode;
  wetBus: GainNode;
  convolver: ConvolverNode;
  masterGain: GainNode;
  softClip: WaveShaperNode;
  compressor: DynamicsCompressorNode;
}

const DEFAULT_WET_LEVEL = 0.18;
const DEFAULT_DRY_LEVEL = 0.9;

let masterBus: MasterBus | null = null;
let globalMuted = false;
let currentSessionBus: GainNode | null = null;
let emberBedStopper: (() => void) | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;
let cachedNoiseSampleRate = 0;

const activeVoices = new Set<ActiveVoice>();
const activeTimers = new Set<number>();

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithWebkitAudio;
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Generates a subtle analog-style soft-clipping curve to prevent harsh digital edges
 * when brass chords, pops, and embers stack simultaneously.
 */
function createSoftClipCurve(samples = 1024): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(samples);
  const drive = 1.18;
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

/**
 * Procedurally synthesizes a crisp, glossy ~0.46s stereo convolution impulse response
 * shaped from independent L/R pink-weighted noise with a smooth exponential decay
 * and subtle pre-delay so pops and brass sit inside an airy acoustic room.
 */
function createStereoReverbIR(ctx: AudioContext, durationSec = 0.46): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const preDelaySamples = Math.floor(sampleRate * 0.008);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const out = buffer.getChannelData(ch);
    // Paul Kellet pink-noise approximation state for silky, non-hissy tails
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let last = 0;

    for (let i = 0; i < length; i += 1) {
      if (i < preDelaySamples) {
        out[i] = 0;
        continue;
      }
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      const pink = (b0 + b1 + b2 + white * 0.18) * 1.4;

      // One-pole low-pass tilt so upper shimmer feels glossy rather than brittle
      last = last * 0.42 + pink * 0.58;

      const t = (i - preDelaySamples) / Math.max(1, length - preDelaySamples);
      // Fast bloom envelope + smooth exponential room decay
      const attack = Math.min(1, t * 28);
      const decay = Math.pow(1 - t, 1.35) * Math.exp(-t * 6.4);
      out[i] = last * attack * decay;
    }
  }

  return buffer;
}

/**
 * Reuses a 1.5s mono white-noise buffer across whooshes, clicks, and embers.
 */
function getSharedNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseSampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 1.5));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buffer;
  cachedNoiseSampleRate = ctx.sampleRate;
  return buffer;
}

/**
 * Lazily builds the studio Master Dynamics & Space Chain.
 */
function getOrCreateMasterBus(): MasterBus | null {
  if (masterBus && masterBus.ctx.state !== 'closed') {
    return masterBus;
  }

  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return null;

  try {
    const ctx = new AudioCtx();

    const dryBus = ctx.createGain();
    dryBus.gain.setValueAtTime(DEFAULT_DRY_LEVEL, ctx.currentTime);

    const reverbSend = ctx.createGain();
    reverbSend.gain.setValueAtTime(1.0, ctx.currentTime);

    const convolver = ctx.createConvolver();
    convolver.normalize = true;
    convolver.buffer = createStereoReverbIR(ctx, 0.46);

    const wetBus = ctx.createGain();
    wetBus.gain.setValueAtTime(DEFAULT_WET_LEVEL, ctx.currentTime);

    // Gentle high-pass inside reverb return prevents muddy low-end buildup
    const reverbHPF = ctx.createBiquadFilter();
    reverbHPF.type = 'highpass';
    reverbHPF.frequency.setValueAtTime(280, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(globalMuted ? 0 : 1, ctx.currentTime);

    const softClip = ctx.createWaveShaper();
    softClip.curve = createSoftClipCurve(1024);
    softClip.oversample = '2x';

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-10, ctx.currentTime);
    compressor.knee.setValueAtTime(12, ctx.currentTime);
    compressor.ratio.setValueAtTime(6, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.15, ctx.currentTime);

    dryBus.connect(masterGain);
    reverbSend.connect(reverbHPF);
    reverbHPF.connect(convolver);
    convolver.connect(wetBus);
    wetBus.connect(masterGain);

    masterGain.connect(softClip);
    softClip.connect(compressor);
    compressor.connect(ctx.destination);

    masterBus = {
      ctx,
      dryBus,
      reverbSend,
      wetBus,
      convolver,
      masterGain,
      softClip,
      compressor,
    };

    return masterBus;
  } catch {
    return null;
  }
}

/**
 * Ensures there is an active session bus node connected to the master dry bus.
 * Swapping & fading the session bus on rapid replay kills old overlapping tails cleanly.
 */
function getSessionBus(bus: MasterBus): GainNode {
  if (!currentSessionBus) {
    const g = bus.ctx.createGain();
    g.gain.setValueAtTime(1, bus.ctx.currentTime);
    g.connect(bus.dryBus);
    currentSessionBus = g;
  }
  return currentSessionBus;
}

/**
 * Safely creates a StereoPannerNode (with graceful fallback if unsupported).
 */
function createPanner(ctx: AudioContext, pan: number): StereoPannerNode | GainNode {
  if (typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
    return p;
  }
  return ctx.createGain();
}

/**
 * Routes a voice output node through optional stereo panning into dry + reverb send buses.
 */
function routeVoice(
  bus: MasterBus,
  sourceNode: AudioNode,
  pan: number,
  reverbAmount: number,
  targetBus: AudioNode = getSessionBus(bus),
): { panNode: StereoPannerNode | GainNode; sendGain: GainNode | null; cleanupNodes: AudioNode[] } {
  const panNode = createPanner(bus.ctx, pan);
  sourceNode.connect(panNode);
  panNode.connect(targetBus);

  let sendGain: GainNode | null = null;
  const cleanupNodes: AudioNode[] = [panNode];

  if (reverbAmount > 0.001) {
    sendGain = bus.ctx.createGain();
    sendGain.gain.setValueAtTime(reverbAmount, bus.ctx.currentTime);
    panNode.connect(sendGain);
    sendGain.connect(bus.reverbSend);
    cleanupNodes.push(sendGain);
  }

  return { panNode, sendGain, cleanupNodes };
}

function trackTimer(fn: () => void, delayMs: number): number {
  const id = window.setTimeout(() => {
    activeTimers.delete(id);
    fn();
  }, delayMs);
  activeTimers.add(id);
  return id;
}

function registerVoice(
  ctx: AudioContext,
  node: AudioScheduledSourceNode,
  gainNode: GainNode | null,
  cleanupNodes: AudioNode[],
): ActiveVoice {
  let stopped = false;

  const stop = (fadeSec = 0.02) => {
    if (stopped) return;
    stopped = true;
    activeVoices.delete(voice);

    const now = ctx.currentTime;
    try {
      if (gainNode) {
        gainNode.gain.cancelScheduledValues(now);
        const cur = Math.max(0.0001, gainNode.gain.value);
        gainNode.gain.setValueAtTime(cur, now);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
      }
      node.stop(now + fadeSec + 0.015);
    } catch {
      // Source may have already stopped or not started yet.
    }

    trackTimer(() => {
      for (const n of cleanupNodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, Math.ceil((fadeSec + 0.06) * 1000));
  };

  const voice: ActiveVoice = { stop };
  activeVoices.add(voice);

  node.onended = () => {
    if (stopped) return;
    stopped = true;
    activeVoices.delete(voice);
    for (const n of cleanupNodes) {
      try {
        n.disconnect();
      } catch {
        // Already disconnected.
      }
    }
  };

  return voice;
}

/**
 * Safely creates and attempts to resume the shared AudioContext.
 * Always resolves to a boolean indicating whether the context is `running`.
 */
export async function unlockAudioContext(): Promise<boolean> {
  const bus = getOrCreateMasterBus();
  if (!bus) return false;

  if (bus.ctx.state === 'running') return true;

  try {
    await bus.ctx.resume();
    return (bus.ctx.state as AudioContextState) === 'running';
  } catch {
    return false;
  }
}

/**
 * Synchronously nudges the AudioContext to resume inside user gestures.
 */
export function resumeAudioSync(): MasterBus | null {
  const bus = getOrCreateMasterBus();
  if (!bus) return null;

  if (bus.ctx.state === 'suspended') {
    try {
      void bus.ctx.resume().catch(() => {
        // Autoplay restriction — fail silently.
      });
    } catch {
      // Ignore blocked resume calls.
    }
  }

  return bus;
}

/**
 * Attaches one-time pointerdown/keydown listeners to unlock AudioContext
 * automatically on the user's first interaction anywhere on the page.
 * Returns a cleanup callback to remove listeners on unmount.
 */
export function installAutoUnlock(onUnlocked?: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let cleaned = false;
  const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown'];

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    for (const ev of events) {
      window.removeEventListener(ev, handleGesture);
    }
  };

  const handleGesture = () => {
    void unlockAudioContext().then((ready) => {
      if (ready) {
        cleanup();
        onUnlocked?.();
      }
    });
  };

  for (const ev of events) {
    window.addEventListener(ev, handleGesture, { passive: true });
  }

  return cleanup;
}

export function isAudioMuted(): boolean {
  return globalMuted;
}

/**
 * Smoothly ramps master gain to mute/unmute without clicks or pops.
 */
export function setAudioMuted(muted: boolean): void {
  globalMuted = muted;
  const bus = masterBus;
  if (!bus || bus.ctx.state === 'closed') return;

  const now = bus.ctx.currentTime;
  try {
    bus.masterGain.gain.cancelScheduledValues(now);
    const current = bus.masterGain.gain.value;
    bus.masterGain.gain.setValueAtTime(current, now);
    bus.masterGain.gain.linearRampToValueAtTime(muted ? 0 : 1, now + 0.032);
  } catch {
    // Fail silently.
  }

  if (muted) {
    stopEmberAmbientBed();
  }
}

/**
 * Cancels every active voice, timer, idle ember bed, and smoothly ducks
 * lingering reverb energy so rapid Replay never produces echo chaos.
 */
export function stopAllCelebrationSounds(): void {
  stopEmberAmbientBed();

  for (const id of Array.from(activeTimers)) {
    window.clearTimeout(id);
  }
  activeTimers.clear();

  for (const voice of Array.from(activeVoices)) {
    voice.stop(0.018);
  }
  activeVoices.clear();

  const bus = masterBus;
  if (!bus || bus.ctx.state === 'closed') return;

  const now = bus.ctx.currentTime;

  // Smoothly retire previous session bus so zero tails bleed into the next replay
  if (currentSessionBus) {
    const oldBus = currentSessionBus;
    currentSessionBus = null;
    try {
      oldBus.gain.cancelScheduledValues(now);
      oldBus.gain.setValueAtTime(Math.max(0.0001, oldBus.gain.value), now);
      oldBus.gain.linearRampToValueAtTime(0.0001, now + 0.02);
    } catch {
      // Ignore gain errors.
    }
    window.setTimeout(() => {
      try {
        oldBus.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 55);
  }

  // Briefly duck & restore wet reverb bus to flush stale room tails cleanly
  try {
    bus.wetBus.gain.cancelScheduledValues(now);
    bus.wetBus.gain.setValueAtTime(bus.wetBus.gain.value, now);
    bus.wetBus.gain.linearRampToValueAtTime(0.0001, now + 0.022);
    bus.wetBus.gain.linearRampToValueAtTime(DEFAULT_WET_LEVEL, now + 0.09);
  } catch {
    // Ignore errors.
  }
}

function shouldPlay(options?: SoundOptions): MasterBus | null {
  if (options?.muted ?? globalMuted) return null;
  const bus = resumeAudioSync();
  if (!bus) return null;
  // Never schedule stale bursts onto a suspended context.
  if (bus.ctx.state !== 'running') return null;

  // Ensure master gain is open if explicitly overriding muted: false (e.g., audition).
  if (options?.muted === false && bus.masterGain.gain.value < 0.01) {
    const now = bus.ctx.currentTime;
    bus.masterGain.gain.cancelScheduledValues(now);
    bus.masterGain.gain.setValueAtTime(1, now);
  }

  return bus;
}

/**
 * Generates a subtle crisp FM-kissed chime/marimba pluck for crystalline leads and bells.
 */
function scheduleFMChime(
  bus: MasterBus,
  freq: number,
  startTime: number,
  duration: number,
  peakGain: number,
  pan: number,
  reverbSend: number,
  voices: ActiveVoice[],
  opts?: {
    carrierType?: OscillatorType;
    modRatio?: number;
    modIndex?: number;
    attack?: number;
    modDecay?: number;
  },
): void {
  const ctx = bus.ctx;
  const carrier = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const modGain = ctx.createGain();
  const amp = ctx.createGain();

  const carrierType = opts?.carrierType ?? 'triangle';
  const modRatio = opts?.modRatio ?? 2;
  const modIndex = opts?.modIndex ?? 1.6;
  const attack = opts?.attack ?? 0.008;
  const modDecay = opts?.modDecay ?? Math.min(0.11, duration * 0.45);

  carrier.type = carrierType;
  carrier.frequency.setValueAtTime(freq, startTime);

  mod.type = 'sine';
  mod.frequency.setValueAtTime(freq * modRatio, startTime);

  modGain.gain.setValueAtTime(Math.max(0.1, freq * modIndex), startTime);
  modGain.gain.exponentialRampToValueAtTime(0.01, startTime + modDecay);

  amp.gain.setValueAtTime(0.0001, startTime);
  amp.gain.exponentialRampToValueAtTime(peakGain, startTime + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  mod.connect(modGain);
  modGain.connect(carrier.frequency);
  carrier.connect(amp);

  const routed = routeVoice(bus, amp, pan, reverbSend);

  carrier.start(startTime);
  mod.start(startTime);
  carrier.stop(startTime + duration + 0.04);
  mod.stop(startTime + duration + 0.04);

  voices.push(registerVoice(ctx, carrier, amp, [carrier, amp, ...routed.cleanupNodes]));
  voices.push(registerVoice(ctx, mod, null, [mod, modGain]));
}

/**
 * Schedules a warm detuned brass pad voice (±6 cents sawtooth pair + sub-triangle body)
 * through a sweeping resonant low-pass filter (350 Hz -> 3600 Hz -> 1400 Hz).
 */
function scheduleHeroBrassVoice(
  bus: MasterBus,
  freq: number,
  startTime: number,
  duration: number,
  peakGain: number,
  pan: number,
  reverbSend: number,
  voices: ActiveVoice[],
): void {
  const ctx = bus.ctx;
  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  const oscSub = ctx.createOscillator();
  const subGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();

  oscA.type = 'sawtooth';
  oscA.frequency.setValueAtTime(freq, startTime);
  oscA.detune.setValueAtTime(-6, startTime);

  oscB.type = 'sawtooth';
  oscB.frequency.setValueAtTime(freq, startTime);
  oscB.detune.setValueAtTime(6, startTime);

  oscSub.type = 'triangle';
  oscSub.frequency.setValueAtTime(freq * 0.5, startTime);
  subGain.gain.setValueAtTime(0.32, startTime);

  filter.type = 'lowpass';
  filter.Q.setValueAtTime(1.4, startTime);
  filter.frequency.setValueAtTime(350, startTime);
  filter.frequency.exponentialRampToValueAtTime(3600, startTime + 0.095);
  filter.frequency.exponentialRampToValueAtTime(1400, startTime + duration);

  amp.gain.setValueAtTime(0.0001, startTime);
  amp.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.048);
  amp.gain.setValueAtTime(peakGain * 0.85, startTime + Math.min(0.24, duration * 0.42));
  amp.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  oscA.connect(filter);
  oscB.connect(filter);
  oscSub.connect(subGain);
  subGain.connect(filter);
  filter.connect(amp);

  const routed = routeVoice(bus, amp, pan, reverbSend);

  oscA.start(startTime);
  oscB.start(startTime);
  oscSub.start(startTime);
  oscA.stop(startTime + duration + 0.05);
  oscB.stop(startTime + duration + 0.05);
  oscSub.stop(startTime + duration + 0.05);

  voices.push(registerVoice(ctx, oscA, amp, [oscA, filter, amp, ...routed.cleanupNodes]));
  voices.push(registerVoice(ctx, oscB, null, [oscB]));
  voices.push(registerVoice(ctx, oscSub, null, [oscSub, subGain]));
}

/**
 * Schedules a single soft crackling fire micro-burst (used in whoosh + ambient bed).
 */
function scheduleFireCrackleBurst(
  bus: MasterBus,
  startTime: number,
  peakGain: number,
  pan: number,
  voices: ActiveVoice[],
  freq = 3200,
  targetBus?: AudioNode,
): void {
  const ctx = bus.ctx;
  const src = ctx.createBufferSource();
  src.buffer = getSharedNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(freq, startTime);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, startTime);
  amp.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.002);
  amp.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.022);

  src.connect(filter);
  filter.connect(amp);

  const routed = routeVoice(bus, amp, pan, 0.14, targetBus ?? getSessionBus(bus));
  const offset = Math.random() * 1.2;
  src.start(startTime, offset, 0.032);
  src.stop(startTime + 0.035);

  voices.push(registerVoice(ctx, src, amp, [src, filter, amp, ...routed.cleanupNodes]));
}

/**
 * A. 0.00s — Turbo wind/flame Doppler whoosh sweeping Left (-0.85) -> Right (+0.85)
 * with crackling fire sizzle and a punchy sub-bass hero landing slam (140Hz -> 48Hz).
 */
export function playSpeedWhoosh(
  options?: SoundOptions & { includeSlam?: boolean },
): () => void {
  const bus = shouldPlay(options);
  if (!bus) return () => {};

  const ctx = bus.ctx;
  const vol = Math.max(0, Math.min(1, options?.volume ?? 1));
  const t0 = ctx.currentTime + 0.01;
  const voices: ActiveVoice[] = [];

  try {
    // 1. Turbo Wind/Flame Doppler Whoosh (220Hz -> 2400Hz -> 480Hz, Q: 2.5, L->R pan)
    const src = ctx.createBufferSource();
    src.buffer = getSharedNoiseBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.5, t0);
    filter.frequency.setValueAtTime(220, t0);
    filter.frequency.exponentialRampToValueAtTime(2400, t0 + 0.24);
    filter.frequency.exponentialRampToValueAtTime(480, t0 + 0.65);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(0.18 * vol, t0 + 0.16);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);

    src.connect(filter);
    filter.connect(amp);

    const panNode = createPanner(ctx, -0.85);
    if ('pan' in panNode) {
      panNode.pan.setValueAtTime(-0.85, t0);
      panNode.pan.linearRampToValueAtTime(0.85, t0 + 0.64);
    }

    const sendGain = ctx.createGain();
    sendGain.gain.setValueAtTime(0.28, t0);

    amp.connect(panNode);
    panNode.connect(getSessionBus(bus));
    panNode.connect(sendGain);
    sendGain.connect(bus.reverbSend);

    src.start(t0, Math.random() * 0.4, 0.7);
    src.stop(t0 + 0.7);

    voices.push(
      registerVoice(ctx, src, amp, [src, filter, amp, panNode, sendGain]),
    );

    // 2. Layered high-pass fire sizzle micro-clicks riding the ribbon
    for (let i = 0; i < 8; i += 1) {
      const progress = i / 7;
      const burstTime = t0 + 0.05 + progress * 0.48 + Math.random() * 0.03;
      const pan = -0.78 + progress * 1.56;
      const burstFreq = 2600 + Math.random() * 2600;
      const burstGain = (0.045 + Math.random() * 0.04) * vol;
      scheduleFireCrackleBurst(bus, burstTime, burstGain, pan, voices, burstFreq);
    }

    // 3. Punchy Sub-Bass Hero Slam (140Hz -> 48Hz over 0.18s) on ambulance touchdown
    if (options?.includeSlam !== false) {
      const slamAt = t0 + 0.09;
      const sub = ctx.createOscillator();
      const subAmp = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140, slamAt);
      sub.frequency.exponentialRampToValueAtTime(48, slamAt + 0.18);

      subAmp.gain.setValueAtTime(0.0001, slamAt);
      subAmp.gain.exponentialRampToValueAtTime(0.32 * vol, slamAt + 0.009);
      subAmp.gain.exponentialRampToValueAtTime(0.0001, slamAt + 0.22);

      sub.connect(subAmp);
      const routedSub = routeVoice(bus, subAmp, 0, 0.08);
      sub.start(slamAt);
      sub.stop(slamAt + 0.24);
      voices.push(registerVoice(ctx, sub, subAmp, [sub, subAmp, ...routedSub.cleanupNodes]));

      // Tactile transient impact click on top of sub drop
      const click = ctx.createOscillator();
      const clickAmp = ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(260, slamAt);
      click.frequency.exponentialRampToValueAtTime(88, slamAt + 0.028);
      clickAmp.gain.setValueAtTime(0.0001, slamAt);
      clickAmp.gain.exponentialRampToValueAtTime(0.11 * vol, slamAt + 0.003);
      clickAmp.gain.exponentialRampToValueAtTime(0.0001, slamAt + 0.036);
      click.connect(clickAmp);
      const routedClick = routeVoice(bus, clickAmp, 0, 0.06);
      click.start(slamAt);
      click.stop(slamAt + 0.045);
      voices.push(registerVoice(ctx, click, clickAmp, [click, clickAmp, ...routedClick.cleanupNodes]));
    }
  } catch {
    // Gracefully fail without disrupting UI.
  }

  return () => {
    for (const v of voices) v.stop();
  };
}

/**
 * B. 0.15s – 1.25s — Signature "RESQ Hero Fanfare":
 * Warm detuned brass pad + crystalline FM marimba ascending victory motif
 * (F5 -> A5 -> C6 -> E6 -> G6, Fmaj9 resolving smoothly to C major cards!)
 * + ultra-soft siren-inspired high harmonic interval shimmer at the peak.
 */
export function playCelebrationFanfare(options?: SoundOptions): () => void {
  const bus = shouldPlay(options);
  if (!bus) return () => {};

  const vol = Math.max(0, Math.min(1, options?.volume ?? 1));
  const t0 = bus.ctx.currentTime + 0.01;
  const voices: ActiveVoice[] = [];

  try {
    // Voice 1: Warm Brass Pad — soaring Fmaj9 foundation (root -> fifth -> octave -> maj9)
    const chordAt = t0 + 0.06;
    const brassChord: Array<{ freq: number; delay: number; dur: number; gain: number; pan: number }> = [
      { freq: 174.61, delay: 0.0, dur: 1.08, gain: 0.095, pan: -0.18 }, // F3 root
      { freq: 261.63, delay: 0.03, dur: 1.05, gain: 0.082, pan: 0.18 }, // C4 fifth
      { freq: 349.23, delay: 0.08, dur: 1.0, gain: 0.085, pan: -0.12 }, // F4 octave
      { freq: 440.0, delay: 0.14, dur: 0.94, gain: 0.072, pan: 0.14 }, // A4 major third
      { freq: 523.25, delay: 0.22, dur: 0.88, gain: 0.07, pan: -0.06 }, // C5
      { freq: 659.25, delay: 0.3, dur: 0.84, gain: 0.06, pan: 0.22 }, // E5 maj7
      { freq: 783.99, delay: 0.38, dur: 0.8, gain: 0.055, pan: 0.0 }, // G5 maj9
    ];

    for (const v of brassChord) {
      scheduleHeroBrassVoice(
        bus,
        v.freq,
        chordAt + v.delay,
        v.dur,
        v.gain * vol,
        v.pan,
        0.34,
        voices,
      );
    }

    // Voice 2: Crystalline FM Marimba/Sparkle Lead — snappy swung F5 -> A5 -> C6 -> E6 -> G6
    const motif: Array<{ freq: number; offset: number; dur: number; gain: number; pan: number }> = [
      { freq: 698.46, offset: 0.04, dur: 0.34, gain: 0.13, pan: -0.26 }, // F5
      { freq: 880.0, offset: 0.125, dur: 0.34, gain: 0.135, pan: -0.1 }, // A5
      { freq: 1046.5, offset: 0.22, dur: 0.42, gain: 0.145, pan: 0.08 }, // C6
      { freq: 1318.51, offset: 0.33, dur: 0.5, gain: 0.14, pan: 0.24 }, // E6
      { freq: 1567.98, offset: 0.46, dur: 0.68, gain: 0.15, pan: 0.0 }, // G6 (peak!)
    ];

    for (const note of motif) {
      scheduleFMChime(bus, note.freq, t0 + note.offset, note.dur, note.gain * vol, note.pan, 0.42, voices, {
        carrierType: 'triangle',
        modRatio: 2,
        modIndex: 1.45,
        attack: 0.006,
        modDecay: 0.085,
      });
    }

    // Voice 3: Ultra-soft siren-inspired high harmonic shimmer nod right at the peak
    const peakAt = t0 + 0.46;
    const siren = bus.ctx.createOscillator();
    const sirenAmp = bus.ctx.createGain();
    siren.type = 'sine';
    siren.frequency.setValueAtTime(1567.98, peakAt); // G6
    siren.frequency.exponentialRampToValueAtTime(2093.0, peakAt + 0.14); // -> C7
    siren.frequency.exponentialRampToValueAtTime(1760.0, peakAt + 0.3); // -> A6
    siren.frequency.exponentialRampToValueAtTime(2093.0, peakAt + 0.46); // -> C7

    sirenAmp.gain.setValueAtTime(0.0001, peakAt);
    sirenAmp.gain.exponentialRampToValueAtTime(0.017 * vol, peakAt + 0.08);
    sirenAmp.gain.setValueAtTime(0.014 * vol, peakAt + 0.34);
    sirenAmp.gain.exponentialRampToValueAtTime(0.0001, peakAt + 0.62);

    siren.connect(sirenAmp);
    const routedSiren = routeVoice(bus, sirenAmp, 0.15, 0.72);
    siren.start(peakAt);
    siren.stop(peakAt + 0.66);
    voices.push(registerVoice(bus.ctx, siren, sirenAmp, [siren, sirenAmp, ...routedSiren.cleanupNodes]));
  } catch {
    // Gracefully fail.
  }

  return () => {
    for (const v of voices) v.stop();
  };
}

/**
 * C. 1.20s – 1.80s — Crisp ribbon-exit swipe + 5 delicate high-frequency
 * wind-chime/glockenspiel micro-pings (2200Hz–4200Hz) panned softly L/R.
 */
export function playRibbonSwipe(options?: SoundOptions): () => void {
  const bus = shouldPlay(options);
  if (!bus) return () => {};

  const ctx = bus.ctx;
  const vol = Math.max(0, Math.min(1, options?.volume ?? 1));
  const t0 = ctx.currentTime + 0.005;
  const voices: ActiveVoice[] = [];

  try {
    const src = ctx.createBufferSource();
    src.buffer = getSharedNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.Q.setValueAtTime(1.3, t0);
    filter.frequency.setValueAtTime(1100, t0);
    filter.frequency.exponentialRampToValueAtTime(4200, t0 + 0.18);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(0.042 * vol, t0 + 0.04);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.21);

    src.connect(filter);
    filter.connect(amp);

    const panNode = createPanner(ctx, -0.2);
    if ('pan' in panNode) {
      panNode.pan.setValueAtTime(-0.2, t0);
      panNode.pan.linearRampToValueAtTime(0.82, t0 + 0.2);
    }

    amp.connect(panNode);
    panNode.connect(getSessionBus(bus));
    const sendGain = ctx.createGain();
    sendGain.gain.setValueAtTime(0.24, t0);
    panNode.connect(sendGain);
    sendGain.connect(bus.reverbSend);

    src.start(t0, Math.random() * 0.5, 0.24);
    src.stop(t0 + 0.25);

    voices.push(registerVoice(ctx, src, amp, [src, filter, amp, panNode, sendGain]));
  } catch {
    // Ignore errors.
  }

  return () => {
    for (const v of voices) v.stop();
  };
}

/**
 * C. Delicate high-frequency glockenspiel / wind-chime sparkle pings (2200Hz–4200Hz)
 * synced to the twinkling 4-point sparkles in Phase 2.
 */
export function playSparkleShimmer(options?: SoundOptions): () => void {
  const bus = shouldPlay(options);
  if (!bus) return () => {};

  const vol = Math.max(0, Math.min(1, options?.volume ?? 1));
  const t0 = bus.ctx.currentTime + 0.01;
  const voices: ActiveVoice[] = [];

  // Musical crystalline frequencies cleanly between 2200Hz and 4200Hz
  const sparklePool = [2349.32, 2637.02, 2959.96, 3135.96, 3520.0, 3951.07, 4186.01];
  const pingCount = 5;

  try {
    for (let i = 0; i < pingCount; i += 1) {
      const idx = Math.floor(Math.random() * sparklePool.length);
      const baseFreq = sparklePool[idx] * (0.995 + Math.random() * 0.01);
      const offset = i * 0.095 + Math.random() * 0.04;
      const pan = (i % 2 === 0 ? -1 : 1) * (0.28 + Math.random() * 0.36);

      scheduleFMChime(
        bus,
        baseFreq,
        t0 + offset,
        0.52 + Math.random() * 0.16,
        (0.018 + Math.random() * 0.01) * vol,
        pan,
        0.65,
        voices,
        {
          carrierType: 'sine',
          modRatio: 3,
          modIndex: 0.45,
          attack: 0.016,
          modDecay: 0.055,
        },
      );
    }
  } catch {
    // Ignore errors.
  }

  return () => {
    for (const v of voices) v.stop();
  };
}

/**
 * Tiny damped mechanical tick for odometer / percentage counter lock-ins.
 */
function scheduleMicroTick(
  bus: MasterBus,
  freq: number,
  startTime: number,
  peakGain: number,
  pan: number,
  voices: ActiveVoice[],
): void {
  const ctx = bus.ctx;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, startTime);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.56, startTime + 0.022);

  amp.gain.setValueAtTime(0.0001, startTime);
  amp.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.002);
  amp.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.026);

  osc.connect(amp);
  const routed = routeVoice(bus, amp, pan, 0.16);
  osc.start(startTime);
  osc.stop(startTime + 0.032);
  voices.push(registerVoice(ctx, osc, amp, [osc, amp, ...routed.cleanupNodes]));
}

/**
 * D. 2.20s / 2.70s / 3.20s — Two-layer tactile cartoon pop + ascending C-major bell ladder:
 *  - Step 1 (pan -0.35): Warm pop + C6 ding + 3-tick golden odometer ratchet (4 -> 5)
 *  - Step 2 (pan  0.00): Tighter pop + E6 ding + high-speed micro-tick burst -> 100% lock
 *  - Step 3 (pan +0.35): Brightest pop + G6/C7 octave sparkle lock-in chime + shimmer tail
 */
export function playStatPop(step: StatPopStep, options?: SoundOptions): () => void {
  const bus = shouldPlay(options);
  if (!bus) return () => {};

  const ctx = bus.ctx;
  const vol = Math.max(0, Math.min(1, options?.volume ?? 1));
  const t0 = ctx.currentTime + 0.006;
  const voices: ActiveVoice[] = [];

  const specs: Record<
    StatPopStep,
    { pan: number; popFrom: number; popTo: number; popGain: number; chimeFreq: number }
  > = {
    1: { pan: -0.35, popFrom: 260, popTo: 760, popGain: 0.25, chimeFreq: 1046.5 }, // C6
    2: { pan: 0.0, popFrom: 340, popTo: 980, popGain: 0.24, chimeFreq: 1318.51 }, // E6
    3: { pan: 0.35, popFrom: 430, popTo: 1240, popGain: 0.23, chimeFreq: 1567.98 }, // G6
  };

  const spec = specs[step];
  const pan = options?.pan ?? spec.pan;

  try {
    // Layer 1: Juicy cartoon bubble-pop transient
    const popOsc = ctx.createOscillator();
    const popAmp = ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(spec.popFrom, t0);
    popOsc.frequency.exponentialRampToValueAtTime(spec.popTo, t0 + 0.044);

    popAmp.gain.setValueAtTime(0.0001, t0);
    popAmp.gain.exponentialRampToValueAtTime(spec.popGain * vol, t0 + 0.006);
    popAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.072);

    popOsc.connect(popAmp);
    const routedPop = routeVoice(bus, popAmp, pan, 0.14);
    popOsc.start(t0);
    popOsc.stop(t0 + 0.09);
    voices.push(registerVoice(ctx, popOsc, popAmp, [popOsc, popAmp, ...routedPop.cleanupNodes]));

    // Layer 2: Crisp ascending FM-kissed melodic bell chime
    scheduleFMChime(bus, spec.chimeFreq, t0 + 0.016, step === 3 ? 0.62 : 0.44, 0.15 * vol, pan, 0.44, voices, {
      carrierType: 'triangle',
      modRatio: 2,
      modIndex: step === 3 ? 1.8 : 1.3,
      attack: 0.005,
      modDecay: 0.08,
    });

    // Subtle harmonic upper fifth kiss
    scheduleFMChime(
      bus,
      spec.chimeFreq * 1.5,
      t0 + 0.02,
      0.34,
      0.036 * vol,
      pan,
      0.52,
      voices,
      { carrierType: 'sine', modRatio: 3, modIndex: 0.5, attack: 0.008 },
    );

    if (step === 1) {
      // Quick 3-tick golden odometer ratchet as RIDES flips 4 -> 5
      scheduleMicroTick(bus, 1520, t0 + 0.16, 0.038 * vol, pan, voices);
      scheduleMicroTick(bus, 1780, t0 + 0.24, 0.042 * vol, pan, voices);
      scheduleMicroTick(bus, 2093, t0 + 0.32, 0.052 * vol, pan, voices);
    } else if (step === 2) {
      // High-speed micro-tick burst as ON TIME ticks 84% -> 100%, locking crisply
      const tickCount = 7;
      for (let i = 0; i < tickCount; i += 1) {
        const offset = 0.1 + i * 0.058;
        const tickFreq = 1650 + i * 115;
        scheduleMicroTick(bus, tickFreq, t0 + offset, 0.026 * vol, pan, voices);
      }
      scheduleFMChime(bus, 1975.53, t0 + 0.54, 0.26, 0.042 * vol, pan, 0.48, voices, {
        carrierType: 'sine',
        modRatio: 2,
        modIndex: 0.6,
      });
    } else {
      // Step 3: C7 octave sparkle lock-in chime + glossy shimmer resolution tail
      scheduleFMChime(bus, 2093.0, t0 + 0.068, 0.68, 0.11 * vol, pan * 0.6, 0.64, voices, {
        carrierType: 'sine',
        modRatio: 2,
        modIndex: 1.1,
        attack: 0.006,
      });
      scheduleFMChime(bus, 2637.02, t0 + 0.14, 0.58, 0.048 * vol, 0.52, 0.72, voices, {
        carrierType: 'sine',
        modRatio: 3,
        modIndex: 0.45,
        attack: 0.012,
      });
      scheduleFMChime(bus, 3135.96, t0 + 0.21, 0.52, 0.032 * vol, -0.35, 0.78, voices, {
        carrierType: 'sine',
        modRatio: 2,
        modIndex: 0.35,
        attack: 0.015,
      });
    }
  } catch {
    // Gracefully fail.
  }

  return () => {
    for (const v of voices) v.stop();
  };
}

/**
 * E. Subtle warm ember crackle idle bed after 3.8s.
 * Uses occasional soft filtered micro-pops + barely audible hearth noise.
 * Immediately fades out smoothly when stopped, muted, or tapping BACK TO DISPATCH.
 */
export function startEmberAmbientBed(options?: SoundOptions): () => void {
  stopEmberAmbientBed();

  const bus = shouldPlay(options);
  if (!bus) return () => {};

  const ctx = bus.ctx;
  const vol = Math.max(0, Math.min(1, options?.volume ?? 1));
  const bedGain = ctx.createGain();
  bedGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  bedGain.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.35);
  bedGain.connect(bus.dryBus);

  let stopped = false;
  let crackleTimer: number | null = null;
  const bedVoices: ActiveVoice[] = [];

  try {
    // Ultra-subtle warm low-passed hearth whisper panned gently toward the flaming rear tail
    const hiss = ctx.createBufferSource();
    hiss.buffer = getSharedNoiseBuffer(ctx);
    hiss.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, ctx.currentTime);
    filter.Q.setValueAtTime(0.9, ctx.currentTime);

    const hissAmp = ctx.createGain();
    hissAmp.gain.setValueAtTime(0.0055 * vol, ctx.currentTime);

    const pan = createPanner(ctx, -0.26);
    hiss.connect(filter);
    filter.connect(hissAmp);
    hissAmp.connect(pan);
    pan.connect(bedGain);

    hiss.start(ctx.currentTime, Math.random() * 0.6);
    bedVoices.push(registerVoice(ctx, hiss, hissAmp, [hiss, filter, hissAmp, pan]));

    const scheduleNextPop = () => {
      if (stopped || globalMuted || ctx.state !== 'running') return;
      const delayMs = 240 + Math.random() * 520;
      crackleTimer = window.setTimeout(() => {
        if (stopped || globalMuted || ctx.state !== 'running') return;
        const popPan = -0.38 + Math.random() * 0.24;
        const popFreq = 2200 + Math.random() * 2400;
        const popGain = (0.011 + Math.random() * 0.01) * vol;
        scheduleFireCrackleBurst(bus, ctx.currentTime + 0.005, popGain, popPan, bedVoices, popFreq, bedGain);
        scheduleNextPop();
      }, delayMs);
    };

    scheduleNextPop();
  } catch {
    // Fail silently.
  }

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (crackleTimer !== null) {
      window.clearTimeout(crackleTimer);
      crackleTimer = null;
    }
    try {
      const now = ctx.currentTime;
      bedGain.gain.cancelScheduledValues(now);
      bedGain.gain.setValueAtTime(Math.max(0.0001, bedGain.gain.value), now);
      bedGain.gain.linearRampToValueAtTime(0.0001, now + 0.2);
    } catch {
      // Ignore errors.
    }
    for (const v of bedVoices) {
      v.stop(0.08);
    }
    window.setTimeout(() => {
      try {
        bedGain.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 260);
    if (emberBedStopper === stop) {
      emberBedStopper = null;
    }
  };

  emberBedStopper = stop;
  return stop;
}

export function stopEmberAmbientBed(): void {
  if (emberBedStopper) {
    const fn = emberBedStopper;
    emberBedStopper = null;
    fn();
  }
}

/**
 * F. Tactile 2-layer 3D mechanical button press:
 *  - Down-thud on press (warm damped low body)
 *  - Snappy crisp tick on release
 */
export function playButtonDown(options?: SoundOptions): void {
  const bus = shouldPlay(options);
  if (!bus) return;

  const ctx = bus.ctx;
  const vol = Math.max(0, Math.min(1, options?.volume ?? 1));
  const t0 = ctx.currentTime + 0.002;
  const voices: ActiveVoice[] = [];

  try {
    const thud = ctx.createOscillator();
    const thudAmp = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(210, t0);
    thud.frequency.exponentialRampToValueAtTime(84, t0 + 0.036);

    thudAmp.gain.setValueAtTime(0.0001, t0);
    thudAmp.gain.exponentialRampToValueAtTime(0.18 * vol, t0 + 0.003);
    thudAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.044);

    thud.connect(thudAmp);
    const routed = routeVoice(bus, thudAmp, 0, 0.08);
    thud.start(t0);
    thud.stop(t0 + 0.052);
    voices.push(registerVoice(ctx, thud, thudAmp, [thud, thudAmp, ...routed.cleanupNodes]));
  } catch {
    // Fail silently.
  }
}

export function playButtonUp(options?: SoundOptions): void {
  const bus = shouldPlay(options);
  if (!bus) return;

  const ctx = bus.ctx;
  const vol = Math.max(0, Math.min(1, options?.volume ?? 1));
  const t0 = ctx.currentTime + 0.002;
  const voices: ActiveVoice[] = [];

  try {
    const tick = ctx.createOscillator();
    const tickAmp = ctx.createGain();
    tick.type = 'sine';
    tick.frequency.setValueAtTime(1420, t0);
    tick.frequency.exponentialRampToValueAtTime(680, t0 + 0.018);

    tickAmp.gain.setValueAtTime(0.0001, t0);
    tickAmp.gain.exponentialRampToValueAtTime(0.11 * vol, t0 + 0.002);
    tickAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.024);

    tick.connect(tickAmp);
    const routed = routeVoice(bus, tickAmp, 0, 0.12);
    tick.start(t0);
    tick.stop(t0 + 0.03);
    voices.push(registerVoice(ctx, tick, tickAmp, [tick, tickAmp, ...routed.cleanupNodes]));
  } catch {
    // Fail silently.
  }
}

/**
 * Complete tactile 2-layer 3D click (down-thud followed 52ms later by crisp release tick).
 */
export function playButtonClick(options?: SoundOptions): void {
  const bus = shouldPlay(options);
  if (!bus) return;

  playButtonDown(options);
  trackTimer(() => {
    playButtonUp(options);
  }, 52);
}

/**
 * Quick, clean ascending two-note glassy blip for the Share button (C6 -> G6).
 */
export function playShareChime(options?: SoundOptions): () => void {
  const bus = shouldPlay(options);
  if (!bus) return () => {};

  const vol = Math.max(0, Math.min(1, options?.volume ?? 1));
  const t0 = bus.ctx.currentTime + 0.004;
  const voices: ActiveVoice[] = [];

  try {
    scheduleFMChime(bus, 1046.5, t0, 0.24, 0.11 * vol, -0.18, 0.45, voices, {
      carrierType: 'sine',
      modRatio: 2,
      modIndex: 0.75,
      attack: 0.005,
    });
    scheduleFMChime(bus, 1567.98, t0 + 0.068, 0.34, 0.12 * vol, 0.18, 0.52, voices, {
      carrierType: 'sine',
      modRatio: 2,
      modIndex: 0.85,
      attack: 0.005,
    });
  } catch {
    // Fail silently.
  }

  return () => {
    for (const v of voices) v.stop();
  };
}
