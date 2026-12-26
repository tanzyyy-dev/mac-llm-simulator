import type { SimulationEvent, SimulationTimeline, TelemetrySnapshot } from '@/sim';
import { getStateAtTime } from '@/sim';
import type { VideoStoryboard } from '@/video/types';
import {
  getBgmAssetPath,
  getFanLoopAssetPath,
  getNarrationAssetPath,
  getSfxAssetPath,
  loadDecodedAudio,
  type BgmTrackId,
  type SfxId,
} from './assetLoader';

export * from './assetLoader';

export interface AudioChannelLevels {
  master: number;
  bgm: number;
  narration: number;
  uiSfx: number;
  cinematicSfx: number;
  fan: number;
  ambient: number;
}

export const DEFAULT_AUDIO_LEVELS: AudioChannelLevels = {
  master: 0.9,
  bgm: 0.42,
  narration: 0.96,
  uiSfx: 0.38,
  cinematicSfx: 0.68,
  fan: 0.72,
  ambient: 0.25,
};

/**
 * Generates smooth brown/pink procedural fallback noise when static fan textures
 * are unavailable (e.g., unit tests or offline edge cases).
 */
function createSmoothAirflowFallbackBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x51a7c0de;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  for (let i = 0; i < length; i++) {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const white = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
    b0 = 0.996 * b0 + white * 0.045;
    b1 = 0.982 * b1 + white * 0.075;
    b2 = 0.945 * b2 + white * 0.11;
    b3 = 0.85 * b3 + white * 0.06;
    data[i] = (b0 + b1 + b2 + b3) * 0.22;
  }
  return buffer;
}

/**
 * Computes fan acoustic crossfade & spectral filter parameters.
 * Strictly returns 0 gain for fanless Macs (e.g., MacBook Air) or stopped fans.
 */
export function computeFanAcousticParams(hasFan: boolean, fanDutyPct: number, fanRpm: number | null) {
  if (!hasFan || !fanRpm || fanRpm <= 50 || fanDutyPct <= 1) {
    return {
      gain: 0,
      lowMix: 0,
      highMix: 0,
      playbackRateLow: 0.9,
      playbackRateHigh: 0.85,
      bandpassHz: 240,
      airHz: 1400,
      humHz: 60,
      humGain: 0,
    };
  }
  const d = Math.min(1, Math.max(0, fanDutyPct / 100));
  // Smooth equal-power-like crossfade between low-RPM laminar air & high-RPM exhaust blower
  const lowMix = Math.cos(d * Math.PI * 0.48);
  const highMix = Math.pow(d, 1.25);
  return {
    gain: Number((0.06 + Math.pow(d, 1.4) * 0.42).toFixed(4)),
    lowMix: Number(lowMix.toFixed(4)),
    highMix: Number(highMix.toFixed(4)),
    playbackRateLow: Number((0.86 + d * 0.34).toFixed(3)),
    playbackRateHigh: Number((0.82 + d * 0.42).toFixed(3)),
    bandpassHz: Math.round(220 + d * 780),
    airHz: Math.round(1350 + d * 2850),
    humHz: Math.round(58 + (fanRpm / 60) * 1.15),
    humGain: Number((0.004 + d * 0.016).toFixed(4)),
  };
}

function createMasterBus(ctx: BaseAudioContext, masterLevel: number): {
  input: GainNode;
  limiter: DynamicsCompressorNode;
  masterGain: GainNode;
} {
  const input = ctx.createGain();
  input.gain.value = 1.0;

  // Broadcast soft limiter preventing digital clipping when BGM + Narration + SFX + Fan overlap
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.setValueAtTime(-5.5, 0);
  limiter.knee.setValueAtTime(9, 0);
  limiter.ratio.setValueAtTime(10, 0);
  limiter.attack.setValueAtTime(0.003, 0);
  limiter.release.setValueAtTime(0.14, 0);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(masterLevel, 0);

  input.connect(limiter);
  limiter.connect(masterGain);
  masterGain.connect(ctx.destination);
  return { input, limiter, masterGain };
}

function mapSimEventToSfxId(type: SimulationEvent['type']): SfxId | null {
  switch (type) {
    case 'model_loaded':
      return 'model_loaded';
    case 'first_token':
      return 'tool_tick';
    case 'tool_start':
      return 'tool_tick';
    case 'memory_pressure_high':
    case 'swap_active':
    case 'thermal_throttle':
      return 'pressure_warn';
    case 'oom_failure':
    case 'unsupported_failure':
      return 'oom_alert';
    case 'task_completed':
      return 'task_complete';
    default:
      return null;
  }
}

function scheduleProceduralSfxFallback(
  ctx: BaseAudioContext,
  dest: AudioNode,
  sfxId: SfxId,
  when: number,
  pan: number,
  gainLevel: number,
): void {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(pan, when);

  let freqA = 540;
  let freqB = 720;
  let dur = 0.14;
  osc.type = 'sine';

  if (sfxId === 'ui_tap' || sfxId === 'tool_tick') {
    freqA = 920;
    freqB = 640;
    dur = 0.06;
  } else if (sfxId === 'task_complete' || sfxId === 'cine_verdict') {
    freqA = 523.25;
    freqB = 1046.5;
    dur = 0.32;
    osc.type = 'triangle';
  } else if (sfxId === 'oom_alert') {
    freqA = 220;
    freqB = 110;
    dur = 0.36;
    osc.type = 'triangle';
  } else if (sfxId === 'pressure_warn') {
    freqA = 392;
    freqB = 330;
    dur = 0.22;
  } else if (sfxId === 'cine_reveal') {
    freqA = 98;
    freqB = 146.83;
    dur = 0.6;
  }

  osc.frequency.setValueAtTime(freqA, when);
  osc.frequency.exponentialRampToValueAtTime(Math.max(48, freqB), when + dur * 0.8);

  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(gainLevel, when + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

  osc.connect(env);
  env.connect(panner);
  panner.connect(dest);
  osc.start(when);
  osc.stop(when + dur + 0.02);
}

function scheduleBufferOneShot(
  ctx: BaseAudioContext,
  dest: AudioNode,
  buffer: AudioBuffer,
  when: number,
  gainLevel: number,
  pan = 0,
  maxDurationSec?: number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainLevel, when);
  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(pan, when);
  src.connect(g);
  g.connect(panner);
  panner.connect(dest);
  const dur = maxDurationSec ? Math.min(buffer.duration, maxDurationSec) : buffer.duration;
  src.start(when, 0, dur);
}

interface DualLayerFanVoice {
  lowSource: AudioBufferSourceNode;
  highSource: AudioBufferSourceNode;
  lowGain: GainNode;
  highGain: GainNode;
  filter: BiquadFilterNode;
  voiceGain: GainNode;
  panner: StereoPannerNode;
}

/**
 * Unified Live Audio Engine for Simulate, Race, and UI interactions.
 * - Multi-bus architecture (Master + Soft Limiter, Fan, UI/Sim SFX).
 * - Starts MUTED by default (respects browser autoplay policy).
 * - Crossfades real SA3-SFX mastered low/high airflow loops dynamically by RPM.
 * - Strictly 0 gain (complete silence) on fanless Macs (e.g., MacBook Air).
 */
export class LiveAcousticController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private busInput: GainNode | null = null;
  private fanBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private voices = new Map<string, DualLayerFanVoice>();
  private lastMachineState = new Map<
    string,
    { hasFan: boolean; snapshot: TelemetrySnapshot | null; isPlaying: boolean; pan: number }
  >();
  private fanBuffersLoaded = false;
  private fanLowBuf: AudioBuffer | null = null;
  private fanHighBuf: AudioBuffer | null = null;
  private fallbackBuf: AudioBuffer | null = null;
  private disposed = false;
  private muted = true;
  private volume = 0.65;

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(muted: boolean): void {
    if (this.disposed) return;
    this.muted = muted;
    if (!muted) {
      this.ensureContext();
      void this.preloadLiveAssets();
    } else {
      this.silenceAll();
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
    if (this.disposed || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      const bus = createMasterBus(this.ctx, this.muted ? 0 : this.volume);
      this.busInput = bus.input;
      this.masterGain = bus.masterGain;

      this.fanBus = this.ctx.createGain();
      this.fanBus.gain.value = DEFAULT_AUDIO_LEVELS.fan;
      this.fanBus.connect(this.busInput);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = DEFAULT_AUDIO_LEVELS.cinematicSfx;
      this.sfxBus.connect(this.busInput);
    }
    if (this.ctx.state === 'suspended' && !this.muted) {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private async preloadLiveAssets(): Promise<void> {
    if (this.fanBuffersLoaded || this.disposed) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.fanBuffersLoaded = true;
    const [low, high] = await Promise.all([
      loadDecodedAudio(ctx, getFanLoopAssetPath('fan_low_loop')),
      loadDecodedAudio(ctx, getFanLoopAssetPath('fan_high_loop')),
    ]);
    if (this.disposed || this.ctx !== ctx) return;
    this.fanLowBuf = low;
    this.fanHighBuf = high;

    // Hot-swap already-created voices onto real mastered fan loops if loaded after first tick.
    // Snapshot entries first: deleting & re-inserting keys during live Map iteration causes an infinite loop!
    if (low || high) {
      const existingVoices = Array.from(this.voices.entries());
      for (const [id, oldVoice] of existingVoices) {
        const currentPan = oldVoice.panner.pan.value;
        this.destroyVoice(oldVoice);
        this.voices.delete(id);
        this.getOrCreateVoice(id, currentPan);
        const prev = this.lastMachineState.get(id);
        if (prev && !this.muted) {
          this.updateMachine(id, prev.hasFan, prev.snapshot, prev.isPlaying, prev.pan);
        }
      }
    }
  }

  private destroyVoice(v: DualLayerFanVoice): void {
    try {
      v.lowSource.stop();
      v.highSource.stop();
      v.lowSource.disconnect();
      v.highSource.disconnect();
      v.voiceGain.disconnect();
      v.panner.disconnect();
    } catch {
      // Ignore already-stopped nodes
    }
  }

  private getOrCreateVoice(id: string, pan: number): DualLayerFanVoice | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.fanBus) return null;
    const existing = this.voices.get(id);
    if (existing) {
      existing.panner.pan.setTargetAtTime(pan, ctx.currentTime, 0.08);
      return existing;
    }

    const needFallback = !this.fanLowBuf || !this.fanHighBuf;
    if (needFallback && !this.fallbackBuf) {
      this.fallbackBuf = createSmoothAirflowFallbackBuffer(ctx, 2.5);
    }

    const lowSource = ctx.createBufferSource();
    lowSource.buffer = this.fanLowBuf ?? this.fallbackBuf!;
    lowSource.loop = true;

    const highSource = ctx.createBufferSource();
    highSource.buffer = this.fanHighBuf ?? this.fallbackBuf!;
    highSource.loop = true;

    const lowGain = ctx.createGain();
    lowGain.gain.value = 0;

    const highGain = ctx.createGain();
    highGain.gain.value = 0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2400;

    const voiceGain = ctx.createGain();
    voiceGain.gain.value = 0;

    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;

    lowSource.connect(lowGain);
    highSource.connect(highGain);
    lowGain.connect(filter);
    highGain.connect(filter);
    filter.connect(voiceGain);
    voiceGain.connect(panner);
    panner.connect(this.fanBus);

    lowSource.start();
    highSource.start();

    const voice: DualLayerFanVoice = {
      lowSource,
      highSource,
      lowGain,
      highGain,
      filter,
      voiceGain,
      panner,
    };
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
    this.lastMachineState.set(id, { hasFan, snapshot, isPlaying, pan });
    if (this.disposed || this.muted || !this.ctx) return;

    // Never allocate audio voices for fanless Macs (strictly silent)
    if (!hasFan) {
      const existing = this.voices.get(id);
      if (existing) {
        const now = this.ctx.currentTime;
        existing.voiceGain.gain.setTargetAtTime(0, now, 0.06);
        existing.lowGain.gain.setTargetAtTime(0, now, 0.06);
        existing.highGain.gain.setTargetAtTime(0, now, 0.06);
      }
      return;
    }

    const voice = this.getOrCreateVoice(id, pan);
    if (!voice) return;
    const now = this.ctx.currentTime;
    if (!isPlaying || !snapshot) {
      voice.voiceGain.gain.setTargetAtTime(0, now, 0.08);
      voice.lowGain.gain.setTargetAtTime(0, now, 0.08);
      voice.highGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const p = computeFanAcousticParams(hasFan, snapshot.fanDutyPct, snapshot.fanRpm);
    voice.voiceGain.gain.setTargetAtTime(p.gain, now, 0.14);
    voice.lowGain.gain.setTargetAtTime(p.lowMix, now, 0.16);
    voice.highGain.gain.setTargetAtTime(p.highMix, now, 0.16);
    voice.lowSource.playbackRate.setTargetAtTime(p.playbackRateLow, now, 0.18);
    voice.highSource.playbackRate.setTargetAtTime(p.playbackRateHigh, now, 0.18);
    voice.filter.frequency.setTargetAtTime(p.airHz, now, 0.16);
  }

  public playSfx(sfxId: SfxId, pan = 0, gainScale = 0.5): void {
    if (this.disposed || this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const sfxBus = this.sfxBus;
    void loadDecodedAudio(ctx, getSfxAssetPath(sfxId)).then((buf) => {
      if (this.disposed || this.muted || this.ctx !== ctx) return;
      if (buf) {
        scheduleBufferOneShot(ctx, sfxBus, buf, ctx.currentTime + 0.01, gainScale, pan);
      } else {
        scheduleProceduralSfxFallback(ctx, sfxBus, sfxId, ctx.currentTime + 0.01, pan, gainScale * 0.35);
      }
    });
  }

  public playEventSfx(type: SimulationEvent['type'], pan = 0): void {
    const sfxId = mapSimEventToSfxId(type);
    if (!sfxId) return;
    this.playSfx(sfxId, pan, type === 'task_completed' || type === 'oom_failure' ? 0.65 : 0.42);
  }

  public silenceAll(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const v of this.voices.values()) {
      v.voiceGain.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const v of this.voices.values()) {
      this.destroyVoice(v);
    }
    this.voices.clear();
    this.lastMachineState.clear();
    this.fallbackBuf = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.busInput = null;
      this.fanBus = null;
      this.sfxBus = null;
    }
  }
}

export interface OfflineSoundtrackOptions {
  durationSec: number;
  sampleRate?: number;
  timelineA: SimulationTimeline;
  timelineB?: SimulationTimeline | null;
  storyboard?: VideoStoryboard;
  /** Maps video timestamp (0..durationSec) -> simulation timestamp (sec) */
  mapVideoTimeToSimTime: (videoSec: number) => number;
  enableFanAudio: boolean;
  enableSfx: boolean;
  enableBgm: boolean;
  bgmTrack?: BgmTrackId;
  enableNarration?: boolean;
  locale?: 'ja' | 'en';
  levels?: Partial<AudioChannelLevels>;
}

/**
 * Deterministic Broadcast-Mastered OfflineAudioContext Soundtrack Renderer.
 * Unifies:
 *  - Original ACE Music V1 Flash BGM with musical fade-in/out & automatic ducking
 *  - Irodori-TTS v5 Japanese studio narration aligned to storyboard scenes/events
 *  - Stable Audio 3 Small-SFX cinematic hits, camera whooshes & hardware event cues
 *  - Dual-layer crossfaded stereo cooling fan loops (strictly silent on fanless Macs)
 *  - Broadcast DynamicsCompressor limiter targeting clean non-clipping peaks (<-1.0 dBFS)
 */
export async function renderOfflineSoundtrack(
  opts: OfflineSoundtrackOptions,
): Promise<AudioBuffer> {
  const sampleRate = opts.sampleRate ?? 48000;
  const durationSec = Math.max(1, opts.durationSec);
  const totalSamples = Math.max(1, Math.round(durationSec * sampleRate));
  const ctx = new OfflineAudioContext(2, totalSamples, sampleRate);

  const levels: AudioChannelLevels = { ...DEFAULT_AUDIO_LEVELS, ...(opts.levels ?? {}) };
  const masterBus = createMasterBus(ctx, levels.master);

  // Smooth master tail fade-out (0.35s) ensuring zero end-of-file click
  if (durationSec > 0.6) {
    masterBus.masterGain.gain.setValueAtTime(levels.master, durationSec - 0.35);
    masterBus.masterGain.gain.linearRampToValueAtTime(0.0001, durationSec);
  }

  // Dedicated mixer channels
  const bgmBus = ctx.createGain();
  bgmBus.gain.setValueAtTime(levels.bgm, 0);
  bgmBus.connect(masterBus.input);

  const narrationBus = ctx.createGain();
  narrationBus.gain.setValueAtTime(levels.narration, 0);
  narrationBus.connect(masterBus.input);

  const sfxBus = ctx.createGain();
  sfxBus.gain.setValueAtTime(levels.cinematicSfx, 0);
  sfxBus.connect(masterBus.input);

  const fanBus = ctx.createGain();
  fanBus.gain.setValueAtTime(levels.fan, 0);
  fanBus.connect(masterBus.input);

  // Track ducking windows ([startSec, endSec, duckFactor]) so BGM yields smoothly to Narration & Fan Focus
  const duckWindows: Array<{ start: number; end: number; factor: number }> = [];

  const locale = opts.locale ?? 'ja';
  const bgmTrack: BgmTrackId = opts.bgmTrack ?? (opts.enableBgm ? 'hardware_race' : 'none');

  // Preload all required decoded audio assets in parallel
  const [
    bgmBuf,
    fanLowBuf,
    fanHighBuf,
    sfxReveal,
    sfxWhoosh,
    sfxStart,
    sfxLoaded,
    sfxWarn,
    sfxOom,
    sfxComplete,
    sfxVerdict,
    narIntro,
    narStart,
    narPressure,
    narThermal,
    narFinish,
    narDisclaimer,
  ] = await Promise.all([
    opts.enableBgm && bgmTrack !== 'none'
      ? loadDecodedAudio(ctx, getBgmAssetPath(bgmTrack))
      : Promise.resolve(null),
    opts.enableFanAudio
      ? loadDecodedAudio(ctx, getFanLoopAssetPath('fan_low_loop'))
      : Promise.resolve(null),
    opts.enableFanAudio
      ? loadDecodedAudio(ctx, getFanLoopAssetPath('fan_high_loop'))
      : Promise.resolve(null),
    opts.enableSfx ? loadDecodedAudio(ctx, getSfxAssetPath('cine_reveal')) : Promise.resolve(null),
    opts.enableSfx ? loadDecodedAudio(ctx, getSfxAssetPath('cine_whoosh')) : Promise.resolve(null),
    opts.enableSfx ? loadDecodedAudio(ctx, getSfxAssetPath('sim_start')) : Promise.resolve(null),
    opts.enableSfx ? loadDecodedAudio(ctx, getSfxAssetPath('model_loaded')) : Promise.resolve(null),
    opts.enableSfx ? loadDecodedAudio(ctx, getSfxAssetPath('pressure_warn')) : Promise.resolve(null),
    opts.enableSfx ? loadDecodedAudio(ctx, getSfxAssetPath('oom_alert')) : Promise.resolve(null),
    opts.enableSfx ? loadDecodedAudio(ctx, getSfxAssetPath('task_complete')) : Promise.resolve(null),
    opts.enableSfx ? loadDecodedAudio(ctx, getSfxAssetPath('cine_verdict')) : Promise.resolve(null),
    opts.enableNarration
      ? loadDecodedAudio(ctx, getNarrationAssetPath(locale, 'intro'))
      : Promise.resolve(null),
    opts.enableNarration
      ? loadDecodedAudio(ctx, getNarrationAssetPath(locale, 'start'))
      : Promise.resolve(null),
    opts.enableNarration
      ? loadDecodedAudio(ctx, getNarrationAssetPath(locale, 'pressure'))
      : Promise.resolve(null),
    opts.enableNarration
      ? loadDecodedAudio(ctx, getNarrationAssetPath(locale, 'thermal'))
      : Promise.resolve(null),
    opts.enableNarration
      ? loadDecodedAudio(ctx, getNarrationAssetPath(locale, 'finish'))
      : Promise.resolve(null),
    opts.enableNarration
      ? loadDecodedAudio(ctx, getNarrationAssetPath(locale, 'disclaimer'))
      : Promise.resolve(null),
  ]);

  const sfxLookup: Partial<Record<SfxId, AudioBuffer | null>> = {
    cine_reveal: sfxReveal,
    cine_whoosh: sfxWhoosh,
    sim_start: sfxStart,
    model_loaded: sfxLoaded,
    pressure_warn: sfxWarn,
    oom_alert: sfxOom,
    task_complete: sfxComplete,
    cine_verdict: sfxVerdict,
  };

  const triggerSfx = (id: SfxId, when: number, gain: number, pan = 0) => {
    if (!opts.enableSfx || when < 0 || when > durationSec - 0.15) return;
    const buf = sfxLookup[id];
    if (buf) {
      scheduleBufferOneShot(ctx, sfxBus, buf, when, gain, pan, durationSec - when);
    } else {
      scheduleProceduralSfxFallback(ctx, sfxBus, id, when, pan, gain * 0.28);
    }
  };

  // 1. Schedule Japanese Studio Narration (Irodori-TTS v5) with Zero Overlap & Auto-Ducking
  if (opts.enableNarration && locale === 'ja' && opts.storyboard) {
    let lastNarEnd = 0;
    const tryScheduleCue = (buf: AudioBuffer | null, targetTime: number, maxEnd: number) => {
      if (!buf) return;
      const start = Math.max(targetTime, lastNarEnd + 0.45);
      if (start + Math.min(buf.duration, 2.2) > Math.min(maxEnd, durationSec - 0.15)) return;
      const playDur = Math.min(buf.duration, durationSec - start - 0.1);
      if (playDur < 1.2) return;
      scheduleBufferOneShot(ctx, narrationBus, buf, start, 1.0, 0, playDur);
      duckWindows.push({ start: Math.max(0, start - 0.2), end: start + playDur + 0.25, factor: 0.34 });
      lastNarEnd = start + playDur;
    };

    const segs = opts.storyboard.segments;
    const introSeg = segs.find((s) => s.kind === 'intro');
    const startSeg = segs.find((s) => s.kind === 'start') ?? segs.find((s) => s.kind === 'live_exec');
    const insideSeg = segs.find((s) => s.kind === 'inside' || s.kind === 'telemetry');
    const finishSeg = segs.find((s) => s.kind === 'finish' || s.kind === 'verdict');
    const outroSeg = segs.find((s) => s.kind === 'outro');

    if (introSeg && durationSec >= 20) {
      tryScheduleCue(narIntro, introSeg.startSec + 0.25, (startSeg?.startSec ?? durationSec) - 0.2);
    }
    if (startSeg) {
      tryScheduleCue(narStart, startSeg.startSec + 0.1, (insideSeg?.startSec ?? durationSec) - 0.3);
    }
    if (insideSeg) {
      const hasPressure =
        opts.timelineA.summary.peakSwapGiB > 0.1 ||
        !opts.timelineA.summary.completedNormally ||
        (opts.timelineB ? opts.timelineB.summary.peakSwapGiB > 0.1 || !opts.timelineB.summary.completedNormally : false);
      tryScheduleCue(
        hasPressure ? narPressure : narThermal,
        insideSeg.startSec + 0.15,
        (finishSeg?.startSec ?? durationSec) - 0.2,
      );
    }
    if (finishSeg && durationSec >= 24) {
      // Reserve clean space at the end so disclaimer narration NEVER clips at t=durationSec!
      const disclaimerReserve = narDisclaimer ? narDisclaimer.duration + 0.65 : 0;
      const finishMaxEnd = Math.min(
        outroSeg?.startSec ?? durationSec,
        durationSec - disclaimerReserve - 0.25,
      );
      tryScheduleCue(narFinish, Math.max(finishSeg.startSec - 0.8, lastNarEnd + 0.35), finishMaxEnd);
    }
    // Always end cleanly with full disclaimer sentence finishing >= 0.45s before video end!
    if (narDisclaimer && durationSec >= 24) {
      const disclaimerEndTarget = durationSec - 0.45;
      const idealStart = Math.max(
        lastNarEnd + 0.25,
        disclaimerEndTarget - narDisclaimer.duration,
      );
      if (idealStart + narDisclaimer.duration <= durationSec - 0.15) {
        scheduleBufferOneShot(ctx, narrationBus, narDisclaimer, idealStart, 1.0, 0, narDisclaimer.duration);
        duckWindows.push({
          start: Math.max(0, idealStart - 0.2),
          end: Math.min(durationSec, idealStart + narDisclaimer.duration + 0.25),
          factor: 0.34,
        });
        lastNarEnd = idealStart + narDisclaimer.duration;
      }
    }
  }

  // 2. Schedule Scene-Choreographed Cinematic SFX & Simulation Event SFX
  if (opts.enableSfx) {
    if (opts.storyboard) {
      for (const seg of opts.storyboard.segments) {
        if (seg.kind === 'intro') {
          triggerSfx('cine_reveal', Math.max(0.02, seg.startSec), 0.72, 0);
        } else if (seg.kind === 'start') {
          triggerSfx('sim_start', seg.startSec, 0.75, 0);
        } else if (seg.kind === 'inside' || seg.kind === 'telemetry') {
          triggerSfx('cine_whoosh', seg.startSec, 0.52, 0);
          // Gently duck BGM during Inside-the-Machine showcase so acoustic fan comparison stands out
          duckWindows.push({ start: seg.startSec, end: seg.endSec, factor: 0.58 });
        } else if (seg.kind === 'finish') {
          triggerSfx('task_complete', seg.startSec, 0.72, 0);
        } else if (seg.kind === 'verdict') {
          triggerSfx('cine_verdict', seg.startSec, 0.8, 0);
        } else if (seg.kind === 'specs' || seg.kind === 'workload') {
          triggerSfx('cine_whoosh', seg.startSec, 0.36, 0);
        }
      }

      // Extracted simulation milestone cues (stereo-panned L/R!)
      let lastEvTime = -1;
      for (const ex of opts.storyboard.extractedEvents) {
        const sfxId = mapSimEventToSfxId(ex.event.type);
        if (!sfxId || ex.videoTimestampSec - lastEvTime < 0.75) continue;
        const isA =
          ex.machineLabel === (opts.timelineA.config.label.split('·')[0]?.trim() || 'Mac A');
        const pan = opts.timelineB ? (isA ? -0.58 : 0.58) : 0;
        triggerSfx(sfxId, ex.videoTimestampSec, sfxId === 'oom_alert' ? 0.75 : 0.45, pan);
        lastEvTime = ex.videoTimestampSec;
      }
    } else {
      // Fallback event extraction when no storyboard provided
      triggerSfx('cine_reveal', 0.05, 0.6, 0);
      triggerSfx('cine_verdict', Math.max(0.5, durationSec - 4.0), 0.65, 0);
    }
  }

  // 3. Schedule Dual-Layer Stereo Cooling Fan Acoustic Tracks (strictly silent on fanless Macs!)
  if (opts.enableFanAudio) {
    const fallbackNoise = createSmoothAirflowFallbackBuffer(ctx, 4.0);
    const lowBuf = fanLowBuf ?? fallbackNoise;
    const highBuf = fanHighBuf ?? fallbackNoise;

    const machines: Array<{ tl: SimulationTimeline; pan: number }> = opts.timelineB
      ? [
          { tl: opts.timelineA, pan: -0.72 },
          { tl: opts.timelineB, pan: 0.72 },
        ]
      : [{ tl: opts.timelineA, pan: 0 }];

    for (const { tl, pan } of machines) {
      if (!tl.macFamily.hasFan) continue; // Fanless Macs stay 100% silent (0 RPM)!

      const lowSrc = ctx.createBufferSource();
      lowSrc.buffer = lowBuf;
      lowSrc.loop = true;

      const highSrc = ctx.createBufferSource();
      highSrc.buffer = highBuf;
      highSrc.loop = true;

      const lowGain = ctx.createGain();
      const highGain = ctx.createGain();
      const voiceGain = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, 0);

      const step = 0.25;
      for (let vt = 0; vt <= durationSec; vt += step) {
        const simT = opts.mapVideoTimeToSimTime(vt);
        const snap = getStateAtTime(tl, simT);
        const p = computeFanAcousticParams(tl.macFamily.hasFan, snap.fanDutyPct, snap.fanRpm);
        // Emphasize fan acoustics slightly during inside/telemetry segments
        const inInside =
          opts.storyboard?.segments.some(
            (s) =>
              (s.kind === 'inside' || s.kind === 'telemetry') &&
              vt >= s.startSec &&
              vt <= s.endSec,
          ) ?? false;
        const boost = inInside ? 1.38 : 0.92;
        const t = Math.min(durationSec, vt);
        if (vt === 0) {
          voiceGain.gain.setValueAtTime(p.gain * boost, 0);
          lowGain.gain.setValueAtTime(p.lowMix, 0);
          highGain.gain.setValueAtTime(p.highMix, 0);
          lowSrc.playbackRate.setValueAtTime(p.playbackRateLow, 0);
          highSrc.playbackRate.setValueAtTime(p.playbackRateHigh, 0);
          lp.frequency.setValueAtTime(p.airHz, 0);
        } else {
          voiceGain.gain.linearRampToValueAtTime(p.gain * boost, t);
          lowGain.gain.linearRampToValueAtTime(p.lowMix, t);
          highGain.gain.linearRampToValueAtTime(p.highMix, t);
          lowSrc.playbackRate.linearRampToValueAtTime(p.playbackRateLow, t);
          highSrc.playbackRate.linearRampToValueAtTime(p.playbackRateHigh, t);
          lp.frequency.linearRampToValueAtTime(p.airHz, t);
        }
      }

      lowSrc.connect(lowGain);
      highSrc.connect(highGain);
      lowGain.connect(lp);
      highGain.connect(lp);
      lp.connect(voiceGain);
      voiceGain.connect(panner);
      panner.connect(fanBus);

      lowSrc.start(0);
      highSrc.start(0);
      lowSrc.stop(durationSec);
      highSrc.stop(durationSec);
    }
  }

  // 4. Schedule Original ACE-Music BGM with Natural Musical Ending & Automatic Ducking Envelope
  if (opts.enableBgm && bgmTrack !== 'none') {
    if (bgmBuf) {
      const bgmSrc = ctx.createBufferSource();
      bgmSrc.buffer = bgmBuf;
      bgmSrc.loop = durationSec > bgmBuf.duration;

      // Phrase-aligned end fade: start smoothly at 0, build naturally, and gracefully resolve over final 2.2s
      const fadeInSec = Math.min(1.1, durationSec * 0.08);
      const fadeOutSec = Math.min(2.4, durationSec * 0.12);
      const envGain = ctx.createGain();
      envGain.gain.setValueAtTime(0.0001, 0);
      envGain.gain.linearRampToValueAtTime(1.0, fadeInSec);
      envGain.gain.setValueAtTime(1.0, Math.max(fadeInSec, durationSec - fadeOutSec));
      envGain.gain.exponentialRampToValueAtTime(0.0001, durationSec);

      // Apply smooth ducking automation onto bgmBus at 0.1s resolution
      const duckStep = 0.1;
      for (let t = 0; t <= durationSec; t += duckStep) {
        let factor = 1.0;
        for (const w of duckWindows) {
          if (t >= w.start && t <= w.end) {
            factor = Math.min(factor, w.factor);
          }
        }
        const target = levels.bgm * factor;
        if (t === 0) {
          bgmBus.gain.setValueAtTime(target, 0);
        } else {
          bgmBus.gain.linearRampToValueAtTime(target, Math.min(durationSec, t));
        }
      }

      bgmSrc.connect(envGain);
      envGain.connect(bgmBus);
      bgmSrc.start(0);
      bgmSrc.stop(durationSec);
    } else {
      // Lightweight warm ambient synth fallback when offline asset isn't available (e.g. JSDOM tests)
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(640, 0);
      const padGain = ctx.createGain();
      padGain.gain.setValueAtTime(0.0001, 0);
      padGain.gain.linearRampToValueAtTime(0.18, Math.min(1.2, durationSec * 0.15));
      padGain.gain.setValueAtTime(0.18, Math.max(0.2, durationSec - 1.6));
      padGain.gain.linearRampToValueAtTime(0.0001, durationSec);
      padGain.connect(lp);
      lp.connect(bgmBus);
      for (const f of [65.41, 98.0, 146.83, 196.0]) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, 0);
        const vg = ctx.createGain();
        vg.gain.setValueAtTime(0.22, 0);
        osc.connect(vg);
        vg.connect(padGain);
        osc.start(0);
        osc.stop(durationSec);
      }
    }
  }

  return await ctx.startRendering();
}
