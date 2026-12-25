import type { SimulationEvent, SimulationTimeline, TelemetrySnapshot } from '@/sim';
import { getStateAtTime } from '@/sim';

/**
 * Generates deterministic pink-ish noise samples into an AudioBuffer (seeded PRNG).
 * Strictly procedural synthesis — never claims to be an actual hardware acoustic recording.
 */
function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  // Deterministic Mulberry32 + Paul Kellet pink filter approximation
  let seed = 0x51a7c0de;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const white = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.07;
    b6 = white * 0.115926;
  }
  return buffer;
}

/** Computes target acoustic parameters from fan state (strictly 0 gain for fanless Macs!) */
export function computeFanAcousticParams(hasFan: boolean, fanDutyPct: number, fanRpm: number | null) {
  if (!hasFan || !fanRpm || fanRpm <= 50 || fanDutyPct <= 1) {
    return { gain: 0, bandpassHz: 240, airHz: 1800, humHz: 60, humGain: 0 };
  }
  const d = Math.min(1, Math.max(0, fanDutyPct / 100));
  return {
    gain: Number((0.025 + Math.pow(d, 1.55) * 0.24).toFixed(4)),
    bandpassHz: Math.round(210 + d * 760),
    airHz: Math.round(1400 + d * 2800),
    humHz: Math.round(55 + (fanRpm / 60) * 1.4),
    humGain: Number((0.004 + d * 0.022).toFixed(4)),
  };
}

interface FanVoice {
  source: AudioBufferSourceNode;
  bandpass: BiquadFilterNode;
  highpass: BiquadFilterNode;
  humOsc: OscillatorNode;
  humGain: GainNode;
  voiceGain: GainNode;
  panner: StereoPannerNode;
}

/**
 * Live procedural Web Audio controller for Simulate & Race modes.
 * - Starts MUTED by default (only creates/resumes AudioContext on user gesture).
 * - Guarantees 0 audio output for fanless Macs (e.g., MacBook Air).
 * - Stereo panning separates Machine A (Left) and Machine B (Right) in Race Mode.
 */
export class LiveAcousticController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private voices = new Map<string, FanVoice>();
  private muted = true;
  private volume = 0.55;

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!muted) {
      this.ensureContext();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.min(1, Math.max(0, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended' && !this.muted) {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private getOrCreateVoice(id: string, pan: number): FanVoice | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;
    const existing = this.voices.get(id);
    if (existing) {
      existing.panner.pan.setTargetAtTime(pan, ctx.currentTime, 0.08);
      return existing;
    }

    const noiseBuffer = createNoiseBuffer(ctx, 2.5);
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 320;
    bandpass.Q.value = 0.85;

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'lowpass';
    highpass.frequency.value = 2200;

    const humOsc = ctx.createOscillator();
    humOsc.type = 'sine';
    humOsc.frequency.value = 80;
    const humGain = ctx.createGain();
    humGain.gain.value = 0;

    const voiceGain = ctx.createGain();
    voiceGain.gain.value = 0;

    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;

    source.connect(bandpass);
    bandpass.connect(highpass);
    highpass.connect(voiceGain);
    humOsc.connect(humGain);
    humGain.connect(voiceGain);
    voiceGain.connect(panner);
    panner.connect(this.masterGain);

    source.start();
    humOsc.start();

    const voice: FanVoice = { source, bandpass, highpass, humOsc, humGain, voiceGain, panner };
    this.voices.set(id, voice);
    return voice;
  }

  public updateMachine(
    id: string,
    hasFan: boolean,
    snapshot: TelemetrySnapshot | null,
    isPlaying: boolean,
    pan = 0,
  ): void {
    if (this.muted || !this.ctx) return;
    const voice = this.getOrCreateVoice(id, pan);
    if (!voice) return;
    const now = this.ctx.currentTime;
    if (!isPlaying || !snapshot || !hasFan) {
      voice.voiceGain.gain.setTargetAtTime(0, now, 0.08);
      voice.humGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const p = computeFanAcousticParams(hasFan, snapshot.fanDutyPct, snapshot.fanRpm);
    voice.voiceGain.gain.setTargetAtTime(p.gain, now, 0.14);
    voice.bandpass.frequency.setTargetAtTime(p.bandpassHz, now, 0.16);
    voice.highpass.frequency.setTargetAtTime(p.airHz, now, 0.16);
    voice.humOsc.frequency.setTargetAtTime(p.humHz, now, 0.16);
    voice.humGain.gain.setTargetAtTime(p.humGain, now, 0.16);
  }

  public playEventSfx(type: SimulationEvent['type'], pan = 0): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    scheduleSfxIntoContext(ctx, this.masterGain, type, ctx.currentTime + 0.01, pan, 0.16);
  }

  public silenceAll(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const v of this.voices.values()) {
      v.voiceGain.gain.setTargetAtTime(0, now, 0.05);
      v.humGain.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  public dispose(): void {
    for (const v of this.voices.values()) {
      try {
        v.source.stop();
        v.humOsc.stop();
        v.source.disconnect();
        v.humOsc.disconnect();
        v.voiceGain.disconnect();
        v.panner.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.voices.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

function scheduleSfxIntoContext(
  ctx: BaseAudioContext,
  dest: AudioNode,
  type: SimulationEvent['type'],
  when: number,
  pan: number,
  gainLevel: number,
): void {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(pan, when);

  let freqA = 520;
  let freqB = 780;
  let dur = 0.14;
  osc.type = 'sine';

  if (type === 'first_token') {
    freqA = 587;
    freqB = 880;
    dur = 0.15;
  } else if (type === 'task_completed') {
    freqA = 523.25;
    freqB = 1046.5;
    dur = 0.28;
    osc.type = 'triangle';
  } else if (type === 'oom_failure' || type === 'unsupported_failure') {
    freqA = 260;
    freqB = 155;
    dur = 0.34;
    osc.type = 'sawtooth';
  } else if (type === 'swap_active' || type === 'thermal_throttle' || type === 'memory_pressure_high') {
    freqA = 420;
    freqB = 340;
    dur = 0.18;
    osc.type = 'triangle';
  } else {
    freqA = 660;
    freqB = 660;
    dur = 0.08;
  }

  osc.frequency.setValueAtTime(freqA, when);
  osc.frequency.exponentialRampToValueAtTime(Math.max(60, freqB), when + dur * 0.75);

  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(gainLevel, when + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

  osc.connect(env);
  env.connect(panner);
  panner.connect(dest);

  osc.start(when);
  osc.stop(when + dur + 0.02);
}

export interface OfflineSoundtrackOptions {
  durationSec: number;
  sampleRate?: number;
  timelineA: SimulationTimeline;
  timelineB?: SimulationTimeline | null;
  /** Maps video timestamp (0..durationSec) -> simulation timestamp (sec) */
  mapVideoTimeToSimTime: (videoSec: number) => number;
  enableFanAudio: boolean;
  enableSfx: boolean;
  enableBgm: boolean;
}

/**
 * Deterministic OfflineAudioContext soundtrack renderer for Video Studio export.
 * Guarantees exact duration match with the video track and stereo fan placement.
 */
export async function renderOfflineSoundtrack(
  opts: OfflineSoundtrackOptions,
): Promise<AudioBuffer> {
  const sampleRate = opts.sampleRate ?? 48000;
  const totalSamples = Math.max(1, Math.round(opts.durationSec * sampleRate));
  const ctx = new OfflineAudioContext(2, totalSamples, sampleRate);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.85, 0);
  // Clean 0.25s fade-out at end of video to prevent clicks
  if (opts.durationSec > 0.5) {
    master.gain.setValueAtTime(0.85, opts.durationSec - 0.25);
    master.gain.linearRampToValueAtTime(0.0001, opts.durationSec);
  }
  master.connect(ctx.destination);

  // 1. Procedural Fan Acoustic Tracks (Left/Right stereo in Race, centered in Single-Mac)
  if (opts.enableFanAudio) {
    const noiseBuffer = createNoiseBuffer(ctx, Math.max(2, opts.durationSec + 0.5));
    const machines: Array<{ tl: SimulationTimeline; pan: number }> = opts.timelineB
      ? [
          { tl: opts.timelineA, pan: -0.68 },
          { tl: opts.timelineB, pan: 0.68 },
        ]
      : [{ tl: opts.timelineA, pan: 0 }];

    for (const { tl, pan } of machines) {
      if (!tl.macFamily.hasFan) continue; // Strictly silent for fanless Macs!
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 0.85;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';

      const gain = ctx.createGain();
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, 0);

      // Automate fan envelope at 4 Hz resolution across the exact video timeline
      const step = 0.25;
      for (let vt = 0; vt <= opts.durationSec; vt += step) {
        const simT = opts.mapVideoTimeToSimTime(vt);
        const snap = getStateAtTime(tl, simT);
        const p = computeFanAcousticParams(tl.macFamily.hasFan, snap.fanDutyPct, snap.fanRpm);
        if (vt === 0) {
          gain.gain.setValueAtTime(p.gain, 0);
          bp.frequency.setValueAtTime(p.bandpassHz, 0);
          lp.frequency.setValueAtTime(p.airHz, 0);
        } else {
          gain.gain.linearRampToValueAtTime(p.gain, Math.min(opts.durationSec, vt));
          bp.frequency.linearRampToValueAtTime(p.bandpassHz, Math.min(opts.durationSec, vt));
          lp.frequency.linearRampToValueAtTime(p.airHz, Math.min(opts.durationSec, vt));
        }
      }

      src.connect(bp);
      bp.connect(lp);
      lp.connect(gain);
      gain.connect(panner);
      panner.connect(master);
      src.start(0);
      src.stop(opts.durationSec);
    }
  }

  // 2. Event-Synchronized SFX Chimes
  if (opts.enableSfx) {
    const machines: Array<{ tl: SimulationTimeline; pan: number }> = opts.timelineB
      ? [
          { tl: opts.timelineA, pan: -0.55 },
          { tl: opts.timelineB, pan: 0.55 },
        ]
      : [{ tl: opts.timelineA, pan: 0 }];

    // Invert mapVideoTimeToSimTime coarsely to find video timestamps for notable events
    const sampleCount = Math.max(60, Math.round(opts.durationSec * 10));
    const samples: Array<{ vt: number; st: number }> = [];
    for (let i = 0; i <= sampleCount; i++) {
      const vt = (i / sampleCount) * opts.durationSec;
      samples.push({ vt, st: opts.mapVideoTimeToSimTime(vt) });
    }
    const findVideoTime = (simT: number): number | null => {
      for (let i = 1; i < samples.length; i++) {
        const prev = samples[i - 1]!;
        const cur = samples[i]!;
        if (simT >= prev.st && simT <= cur.st && cur.st > prev.st) {
          const alpha = (simT - prev.st) / (cur.st - prev.st);
          return prev.vt + alpha * (cur.vt - prev.vt);
        }
      }
      return null;
    };

    const sfxTypes = new Set<SimulationEvent['type']>([
      'first_token',
      'swap_active',
      'thermal_throttle',
      'task_completed',
      'oom_failure',
    ]);

    for (const { tl, pan } of machines) {
      let lastScheduled = -1;
      for (const ev of tl.events) {
        if (!sfxTypes.has(ev.type)) continue;
        const vt = findVideoTime(ev.timestampSec);
        if (vt === null || vt < 0.2 || vt > opts.durationSec - 0.35) continue;
        if (vt - lastScheduled < 0.35) continue;
        lastScheduled = vt;
        scheduleSfxIntoContext(ctx, master, ev.type, vt, pan, 0.14);
      }
    }
  }

  // 3. Subtle Procedural Ambient Synth Bed (Optional BGM — 100% copyright-free Web Audio)
  if (opts.enableBgm) {
    const bgmGain = ctx.createGain();
    bgmGain.gain.setValueAtTime(0.0001, 0);
    bgmGain.gain.linearRampToValueAtTime(0.055, Math.min(1.2, opts.durationSec * 0.15));
    bgmGain.gain.setValueAtTime(0.055, Math.max(0.2, opts.durationSec - 1.2));
    bgmGain.gain.linearRampToValueAtTime(0.0001, opts.durationSec);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, 0);
    bgmGain.connect(lp);
    lp.connect(master);

    // Warm minimal hardware-lab chord pad (C2, G2, D3, E3)
    const freqs = [65.41, 98.0, 146.83, 196.0];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, 0);
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.22, 0);
      osc.connect(voiceGain);
      voiceGain.connect(bgmGain);
      osc.start(0);
      osc.stop(opts.durationSec);
    }
  }

  return await ctx.startRendering();
}
