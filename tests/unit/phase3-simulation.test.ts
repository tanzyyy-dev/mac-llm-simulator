import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BenchmarkCatalogSchema,
  MacCatalogSchema,
  MetadataSchema,
  ModelCatalogSchema,
  SocCatalogSchema,
} from '@/schemas';
import {
  createDefaultWorkloadParams,
  DEFAULT_SYSTEM_MEMORY,
  DEFAULT_THRESHOLDS,
  generateValidMacConfigurations,
  simulateWorkload,
} from '@/engine';
import {
  buildRaceSimulation,
  buildSimulationTimeline,
  getStateAtTime,
  RACE_PRESETS,
} from '@/sim';
import { computeFanAcousticParams, LiveAcousticController } from '@/audio/acousticEngine';
import { buildVideoStoryboard, evaluateStoryboardAtTime } from '@/video/director';
import { resolveVideoDimensions } from '@/video/types';
import type { WorkloadItem } from '@/types';

const DATA_DIR = path.resolve(process.cwd(), 'public/data');
const readJson = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));

const metadata = MetadataSchema.parse(readJson('metadata.json'));
const socs = SocCatalogSchema.parse(readJson('socs.json')).socs;
const macs = MacCatalogSchema.parse(readJson('macs.json')).macs;
const models = ModelCatalogSchema.parse(readJson('models.json')).models;
const benchmarks = BenchmarkCatalogSchema.parse(readJson('benchmarks.json')).benchmarks;

const socsById = new Map(socs.map((s) => [s.id, s]));
const macsById = new Map(macs.map((m) => [m.id, m]));
const modelsById = new Map(models.map((m) => [m.id, m]));

function getConfig(macFamilyId: string, socId: string, memoryGiB: number, storageGB: number) {
  const mac = macsById.get(macFamilyId)!;
  const cfg = generateValidMacConfigurations([mac], socsById).find(
    (c) => c.socId === socId && c.memoryGiB === memoryGiB && c.storageGB === storageGB,
  );
  expect(cfg, `Expected valid BTO ${macFamilyId}/${socId}/${memoryGiB}GB/${storageGB}GB`).toBeDefined();
  return { config: cfg!, macFamily: mac, soc: socsById.get(socId)! };
}

function makeItem(modelId: string, overrides?: Partial<WorkloadItem['params']>): WorkloadItem {
  const m = modelsById.get(modelId)!;
  return {
    instanceId: `${modelId}-1`,
    modelId,
    enabled: true,
    keepLoadedAfterStep: true,
    color: '#38BDF8',
    params: { ...createDefaultWorkloadParams(m), ...(overrides ?? {}) },
  };
}

describe('Phase 3 Deterministic Simulation Engine', () => {
  it('generates bit-identical timelines from identical inputs, dataVersion, and seed', () => {
    const air = getConfig('macbook-air-13-m5', 'm5-10-10', 24, 512);
    const items = [makeItem('phi-4-14b', { quantization: 'mlx_4bit', backend: 'mlx' })];

    const t1 = buildSimulationTimeline({
      machineId: 'mac-a',
      ...air,
      items,
      mode: 'resident',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
      dataVersion: metadata.lastUpdatedAt,
      simConfig: { seed: 99123, scenarioId: 'coding_agent' },
    });

    const t2 = buildSimulationTimeline({
      machineId: 'mac-a',
      ...air,
      items,
      mode: 'resident',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
      dataVersion: metadata.lastUpdatedAt,
      simConfig: { seed: 99123, scenarioId: 'coding_agent' },
    });

    expect(t1.totalDurationSec).toBe(t2.totalDurationSec);
    expect(t1.summary).toEqual(t2.summary);
    expect(t1.snapshots.length).toBe(t2.snapshots.length);
    expect(getStateAtTime(t1, t1.totalDurationSec * 0.5)).toEqual(
      getStateAtTime(t2, t2.totalDurationSec * 0.5),
    );
  });

  it('restores exact monotonic state on seek and keeps all memory breakdown components non-negative', () => {
    const studio = getConfig('mac-studio-current', 'm5-max-18-40', 64, 1000);
    const items = [makeItem('phi-4-14b', { quantization: 'mlx_4bit', backend: 'mlx' })];

    const tl = buildSimulationTimeline({
      machineId: 'studio',
      ...studio,
      items,
      mode: 'resident',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
      dataVersion: metadata.lastUpdatedAt,
      simConfig: { seed: 42026, scenarioId: 'coding_agent' },
    });

    expect(tl.summary.completedNormally).toBe(true);
    const early = getStateAtTime(tl, tl.totalDurationSec * 0.25);
    const late = getStateAtTime(tl, tl.totalDurationSec * 0.8);
    expect(late.taskProgress).toBeGreaterThan(early.taskProgress);
    expect(late.tokensGenerated).toBeGreaterThanOrEqual(early.tokensGenerated);

    // Seeking backwards restores exact prior state deterministically
    expect(getStateAtTime(tl, tl.totalDurationSec * 0.25)).toEqual(early);

    for (const s of tl.snapshots) {
      expect(s.memoryUsageGiB).toBeGreaterThanOrEqual(0);
      expect(s.memoryBreakdown.freeGiB).toBeGreaterThanOrEqual(0);
      expect(s.memoryBreakdown.modelWeightsGiB).toBeGreaterThanOrEqual(0);
      expect(s.memoryBreakdown.kvCacheGiB).toBeGreaterThanOrEqual(0);
      expect(s.swapUsageGiB).toBeGreaterThanOrEqual(0);
    }
  });

  it('aligns simulated decode speed with the core performance estimation engine', () => {
    const studio = getConfig('mac-studio-current', 'm5-max-18-40', 64, 1000);
    const items = [makeItem('phi-4-14b', { quantization: 'mlx_4bit', backend: 'mlx' })];

    const staticSim = simulateWorkload({
      ...studio,
      items,
      mode: 'resident',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    const expectedMid = staticSim.models[0]!.performance.decodeTokSec!.mid;

    const tl = buildSimulationTimeline({
      machineId: 'studio',
      ...studio,
      items,
      mode: 'resident',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
      dataVersion: metadata.lastUpdatedAt,
      simConfig: { seed: 42026, scenarioId: 'llm_chat' },
    });

    expect(tl.summary.avgDecodeTokSec).not.toBeNull();
    // Should be close to static engine decode mid (within KV-length & thermal modulation band)
    expect(tl.summary.avgDecodeTokSec!).toBeGreaterThan(expectedMid * 0.6);
    expect(tl.summary.avgDecodeTokSec!).toBeLessThan(expectedMid * 1.15);
  });

  it('never marks OOM workloads as completedNormally and never fabricates speed for unverified models', () => {
    const air16 = getConfig('macbook-air-13-m5', 'm5-10-8', 16, 512);
    const hugeItems = [makeItem('llama-3.3-70b', { quantization: 'mlx_4bit', backend: 'mlx' })];

    const oomTimeline = buildSimulationTimeline({
      machineId: 'air16',
      ...air16,
      items: hugeItems,
      mode: 'resident',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
      dataVersion: metadata.lastUpdatedAt,
      simConfig: { seed: 1, scenarioId: 'coding_agent' },
    });

    expect(oomTimeline.summary.completedNormally).toBe(false);
    expect(oomTimeline.snapshots[oomTimeline.snapshots.length - 1]!.phase).toBe('oom_failed');
    expect(oomTimeline.summary.failedReason).toBeTruthy();

    // Unverified model (HunyuanVideo 13B) must NOT produce fabricated decode speed or completion
    const studio96 = getConfig('mac-studio-current', 'm5-ultra-30-64', 96, 1000);
    const unverifiedTimeline = buildSimulationTimeline({
      machineId: 'studio96',
      ...studio96,
      items: [makeItem('hunyuan-video-13b')],
      mode: 'resident',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
      dataVersion: metadata.lastUpdatedAt,
      simConfig: { seed: 1, scenarioId: 'multimodal_pipeline' },
    });

    expect(unverifiedTimeline.summary.completedNormally).toBe(false);
    expect(unverifiedTimeline.summary.avgDecodeTokSec).toBeNull();
    expect(unverifiedTimeline.snapshots[unverifiedTimeline.snapshots.length - 1]!.phase).toBe(
      'unsupported',
    );
  });

  it('produces strictly 0 RPM and 0 acoustic gain on fanless MacBook Air', () => {
    const air24 = getConfig('macbook-air-13-m5', 'm5-10-10', 24, 512);
    const items = [makeItem('phi-4-14b', { quantization: 'mlx_4bit', backend: 'mlx' })];

    const tl = buildSimulationTimeline({
      machineId: 'air',
      ...air24,
      items,
      mode: 'resident',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
      dataVersion: metadata.lastUpdatedAt,
      simConfig: { seed: 42026, scenarioId: 'coding_agent', enduranceLoops: 2 },
    });

    expect(tl.macFamily.hasFan).toBe(false);
    expect(tl.summary.peakFanRpm).toBe(0);
    for (const s of tl.snapshots) {
      expect(s.fanRpm).toBe(0);
      expect(s.fanDutyPct).toBe(0);
      expect(computeFanAcousticParams(false, s.fanDutyPct, s.fanRpm).gain).toBe(0);
    }
  });
});

describe('Phase 3 Race Mode & Video Storyboard Integrity', () => {
  it('validates all 8 curated Race Presets against official BTO configs in public/data', () => {
    for (const rp of RACE_PRESETS) {
      getConfig(
        rp.machineA.macFamilyId,
        rp.machineA.socId,
        rp.machineA.memoryGiB,
        rp.machineA.storageGB,
      );
      getConfig(
        rp.machineB.macFamilyId,
        rp.machineB.socId,
        rp.machineB.memoryGiB,
        rp.machineB.storageGB,
      );
      for (const it of rp.items) {
        expect(modelsById.has(it.modelId)).toBe(true);
      }
    }
  });

  it('synchronizes Race at t=0 and continues running slower Mac after winner finishes', () => {
    const air = getConfig('macbook-air-13-m5', 'm5-10-10', 24, 512);
    const studio = getConfig('mac-studio-current', 'm5-max-18-40', 64, 1000);
    const items = [makeItem('phi-4-14b', { quantization: 'mlx_4bit', backend: 'mlx' })];

    const race = buildRaceSimulation({
      machineA: air,
      machineB: studio,
      items,
      mode: 'resident',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
      dataVersion: metadata.lastUpdatedAt,
      simConfig: { seed: 42026, scenarioId: 'coding_agent' },
    });

    expect(race.winnerMachineId).toBe('mac-b');
    expect(race.speedupRatio).toBeGreaterThan(1.5);
    expect(race.totalDurationSec).toBe(
      Math.max(race.timelineA.totalDurationSec, race.timelineB.totalDurationSec),
    );

    // Right after Mac B finishes, Mac A must still be in progress (< 100%)
    const midTime = race.timelineB.totalDurationSec + 0.5;
    const snapA = getStateAtTime(race.timelineA, midTime);
    const snapB = getStateAtTime(race.timelineB, midTime);
    expect(snapB.phase).toBe('completed');
    expect(snapA.taskProgress).toBeLessThan(1);
    expect(snapA.phase).not.toBe('completed');
  });

  it('builds contiguous video storyboards with uniform timeScale and even pixel dimensions', () => {
    const air = getConfig('macbook-air-13-m5', 'm5-10-10', 24, 512);
    const studio = getConfig('mac-studio-current', 'm5-max-18-40', 64, 1000);
    const items = [makeItem('phi-4-14b', { quantization: 'mlx_4bit', backend: 'mlx' })];

    const race = buildRaceSimulation({
      machineA: air,
      machineB: studio,
      items,
      mode: 'resident',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
      dataVersion: metadata.lastUpdatedAt,
    });

    const sb = buildVideoStoryboard({
      templateId: 'hardware_race',
      durationSec: 30,
      timelineA: race.timelineA,
      timelineB: race.timelineB,
    });

    expect(sb.durationSec).toBe(30);
    expect(sb.segments[0]!.startSec).toBe(0);
    expect(sb.segments[sb.segments.length - 1]!.endSec).toBe(30);
    expect(sb.extractedEvents.length).toBeGreaterThan(0);

    // Uniform simTime mapping at mid-video
    const mid = evaluateStoryboardAtTime(sb, 15);
    expect(mid.simTimeSec).toBeGreaterThan(0);
    expect(mid.simTimeSec).toBeLessThanOrEqual(sb.simDurationSec);

    // Even pixel dimensions for H.264/AVC compatibility across all aspect ratios & resolutions
    for (const ar of ['16:9', '9:16', '1:1'] as const) {
      for (const res of ['720p', '1080p', '1440p', '4k'] as const) {
        const d = resolveVideoDimensions(ar, res);
        expect(d.width % 2).toBe(0);
        expect(d.height % 2).toBe(0);
      }
    }

    // Phase 4: Hardware Race directs 9 choreographed scenes & detects airflow focus (Air vs Studio)
    expect(sb.segments.length).toBe(9);
    expect(sb.segments.map((s) => s.kind)).toEqual([
      'intro',
      'specs',
      'workload',
      'start',
      'live_exec',
      'inside',
      'finish',
      'verdict',
      'outro',
    ]);
    expect(sb.dominantFocus).toBe('airflow');
  });

  it('validates all 23 Phase 4 static audio assets exist and fan dual-layer crossfade stays silent on fanless', () => {
    const manifestPath = path.resolve(process.cwd(), 'public/assets/audio/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      assets: Array<{ path: string; redistributable: boolean }>;
    };
    expect(manifest.assets.length).toBe(23);
    for (const a of manifest.assets) {
      expect(a.redistributable).toBe(true);
      const fullPath = path.resolve(process.cwd(), 'public/assets/audio', a.path);
      expect(fs.existsSync(fullPath), `Missing audio asset ${a.path}`).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(4096);
    }

    // Active fan low->high crossfade check
    const low = computeFanAcousticParams(true, 20, 1200);
    const high = computeFanAcousticParams(true, 90, 4200);
    expect(high.highMix).toBeGreaterThan(low.highMix);
    expect(high.gain).toBeGreaterThan(low.gain);
    expect(computeFanAcousticParams(false, 90, 4200).gain).toBe(0);
  });

  it('hot-swaps active fan voices once without infinite loop when unmuted mid-simulation', async () => {
    let bufferSourcesCreated = 0;
    const makeParam = (initial = 0) => ({
      value: initial,
      setValueAtTime: () => undefined,
      setTargetAtTime: () => undefined,
    });
    const fakeAudioBuffer = {
      duration: 2,
      sampleRate: 48000,
      getChannelData: () => new Float32Array(256),
    } as unknown as AudioBuffer;

    class MockAudioContext {
      public sampleRate = 48000;
      public currentTime = 0;
      public state = 'running';
      public destination = {};
      public resume = async () => undefined;
      public close = async () => undefined;
      public createGain = () => ({ gain: makeParam(1), connect: () => undefined, disconnect: () => undefined });
      public createDynamicsCompressor = () => ({
        threshold: makeParam(-5),
        knee: makeParam(9),
        ratio: makeParam(10),
        attack: makeParam(0.003),
        release: makeParam(0.14),
        connect: () => undefined,
      });
      public createBiquadFilter = () => ({
        type: 'lowpass',
        frequency: makeParam(2400),
        connect: () => undefined,
      });
      public createStereoPanner = () => ({
        pan: makeParam(0),
        connect: () => undefined,
        disconnect: () => undefined,
      });
      public createBuffer = () => fakeAudioBuffer;
      public createBufferSource = () => {
        bufferSourcesCreated += 1;
        return {
          buffer: null,
          loop: false,
          playbackRate: makeParam(1),
          connect: () => undefined,
          disconnect: () => undefined,
          start: () => undefined,
          stop: () => undefined,
        };
      };
      public decodeAudioData = async () => fakeAudioBuffer;
    }

    const origWindow = (globalThis as Record<string, unknown>).window;
    const origFetch = globalThis.fetch;
    (globalThis as Record<string, unknown>).window = { AudioContext: MockAudioContext };
    let resolveFetch!: () => void;
    const fetchGate = new Promise<void>((r) => {
      resolveFetch = r;
    });
    globalThis.fetch = (async () => {
      await fetchGate;
      return {
        ok: true,
        arrayBuffer: async () => new Uint8Array(128).buffer,
      } as unknown as Response;
    }) as typeof fetch;

    try {
      const studio = getConfig('mac-studio-current', 'm5-max-18-40', 64, 1000);
      const tl = buildSimulationTimeline({
        machineId: 'studio',
        ...studio,
        items: [makeItem('phi-4-14b', { quantization: 'mlx_4bit', backend: 'mlx' })],
        mode: 'resident',
        modelsById,
        socsById,
        benchmarks,
        systemMemory: DEFAULT_SYSTEM_MEMORY,
        thresholds: DEFAULT_THRESHOLDS,
        dataVersion: metadata.lastUpdatedAt,
        simConfig: { seed: 1, scenarioId: 'coding_agent' },
      });
      const midSnap = getStateAtTime(tl, tl.totalDurationSec * 0.5);

      const ctrl = new LiveAcousticController();
      // Unmute mid-playback: preloadLiveAssets starts fetching asynchronously
      ctrl.setMuted(false);
      // Playback tick registers voices BEFORE MP3 buffers resolve
      ctrl.updateMachine('race-a', false, midSnap, true, -0.72); // fanless -> 0 voices created
      ctrl.updateMachine('race-b', true, midSnap, true, 0.72); // active fan -> 1 dual-layer voice (2 sources)
      expect(bufferSourcesCreated).toBe(2);

      // Now MP3 fetch/decode resolves: must hot-swap 'race-b' ONCE (2 new sources -> total 4), never infinite loop!
      resolveFetch();
      await new Promise((r) => setTimeout(r, 20));
      expect(bufferSourcesCreated).toBe(4);

      ctrl.dispose();
    } finally {
      (globalThis as Record<string, unknown>).window = origWindow;
      globalThis.fetch = origFetch;
    }
  });
});
