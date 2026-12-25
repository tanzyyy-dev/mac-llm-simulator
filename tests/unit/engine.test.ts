import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BenchmarkCatalogSchema,
  MacCatalogSchema,
  MetadataSchema,
  ModelCatalogSchema,
  PresetCatalogSchema,
  SocCatalogSchema,
} from '@/schemas';
import {
  buildMacConfigId,
  calculateKvCacheGiB,
  calculateMetalWorkingSetLimitGiB,
  calculateModelMemory,
  computeLandscapeAndRecommendations,
  computeUpgradeImpact,
  createDefaultWorkloadParams,
  DEFAULT_SYSTEM_MEMORY,
  DEFAULT_THRESHOLDS,
  generateValidMacConfigurations,
  simulateWorkload,
} from '@/engine';
import { decodeShareableState, encodeShareableState } from '@/utils/urlState';
import type { MacConfiguration, WorkloadItem } from '@/types';

const DATA_DIR = path.resolve(process.cwd(), 'public/data');
const readJson = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf-8'));

const metadata = MetadataSchema.parse(readJson('metadata.json'));
const socs = SocCatalogSchema.parse(readJson('socs.json')).socs;
const macs = MacCatalogSchema.parse(readJson('macs.json')).macs;
const models = ModelCatalogSchema.parse(readJson('models.json')).models;
const benchmarks = BenchmarkCatalogSchema.parse(readJson('benchmarks.json')).benchmarks;
const presets = PresetCatalogSchema.parse(readJson('presets.json')).presets;

const socsById = new Map(socs.map((s) => [s.id, s]));
const modelsById = new Map(models.map((m) => [m.id, m]));
const macsById = new Map(macs.map((m) => [m.id, m]));

function makeItem(modelId: string, overrides: Partial<WorkloadItem> = {}): WorkloadItem {
  const model = modelsById.get(modelId)!;
  return {
    instanceId: `item-${modelId}`,
    modelId,
    enabled: true,
    keepLoadedAfterStep: true,
    color: '#3B82F6',
    params: createDefaultWorkloadParams(model),
    ...overrides,
  };
}

function makeConfig(macFamilyId: string, socId: string, memoryGiB: number, storageGB: number): MacConfiguration {
  const all = generateValidMacConfigurations(macs, socsById, { includeDiscontinued: true });
  const id = buildMacConfigId(macFamilyId, socId, memoryGiB, storageGB);
  const found = all.find((c) => c.id === id);
  if (!found) throw new Error(`Config not found: ${id}`);
  return found;
}

describe('Dataset Schema & Integrity', () => {
  it('loads all verified datasets with provenance and valid BTO options', () => {
    expect(metadata.sources.length).toBeGreaterThanOrEqual(4);
    expect(socs.length).toBeGreaterThanOrEqual(18);
    expect(macs.length).toBeGreaterThanOrEqual(10);
    expect(models.length).toBeGreaterThanOrEqual(20);
    expect(benchmarks.length).toBeGreaterThanOrEqual(3);
    expect(presets.length).toBeGreaterThanOrEqual(9);
  });

  it('never generates invalid SoC + Memory BTO combinations (verified against apple.com specs)', () => {
    const configs = generateValidMacConfigurations(macs, socsById, { includeDiscontinued: false });
    const invalidM5Max32 = configs.filter((c) => c.socId === 'm5-max-18-32' && c.memoryGiB !== 36);
    expect(invalidM5Max32).toHaveLength(0);

    // MacBook Pro 14" M5 Pro 16-core GPU supports 24GB/48GB only (no 64GB)
    const invalidMbpM5Pro16 = configs.filter(
      (c) => c.macFamilyId === 'macbook-pro-14-current' && c.socId === 'm5-pro-15-16' && c.memoryGiB === 64,
    );
    expect(invalidMbpM5Pro16).toHaveLength(0);

    // Mac Studio M5 Ultra 64-core GPU supports 96GB only (256GB & 512GB require 80-core GPU)
    const invalidM5Ultra64 = configs.filter((c) => c.socId === 'm5-ultra-30-64' && c.memoryGiB !== 96);
    expect(invalidM5Ultra64).toHaveLength(0);

    const configs512 = configs.filter((c) => c.memoryGiB === 512);
    expect(configs512.length).toBeGreaterThan(0);
    expect(configs512.every((c) => c.socId === 'm5-ultra-36-80')).toBe(true);
  });
});

describe('Memory Calculation Engine', () => {
  it('uses TOTAL parameters (not active parameters) for MoE model weights', () => {
    const moe = modelsById.get('qwen3-30b-a3b')!;
    const mem = calculateModelMemory(moe, createDefaultWorkloadParams(moe));
    // 30.5B * 4.5 bpw / 8 / 1.07374 ≈ 15.98 GiB (if active 3.3B were wrongly used, it would be ~1.7 GiB!)
    expect(mem.modelWeightsGiB).toBeGreaterThan(14.5);
    expect(mem.modelWeightsGiB).toBeLessThan(18.5);
  });

  it('calculates compact MLA KV cache for DeepSeek-R1 vs standard GQA', () => {
    const deepseek = modelsById.get('deepseek-r1-671b')!;
    const llama70 = modelsById.get('llama-3.3-70b')!;
    const pDs = { ...createDefaultWorkloadParams(deepseek), contextLength: 32768 };
    const pLl = { ...createDefaultWorkloadParams(llama70), contextLength: 32768 };
    const kvDs = calculateKvCacheGiB(deepseek, pDs);
    const kvLl = calculateKvCacheGiB(llama70, pLl);
    // DeepSeek MLA compresses KV dramatically compared to 80-layer GQA at 32K context
    expect(kvDs).toBeGreaterThan(1.5);
    expect(kvDs).toBeLessThan(kvLl);
  });

  it('respects Metal recommendedMaxWorkingSetSize default limits and wired_limit_mb override', () => {
    const def128 = calculateMetalWorkingSetLimitGiB(128, DEFAULT_SYSTEM_MEMORY);
    expect(def128.limitGiB).toBeCloseTo(96, 1);

    const ov128 = calculateMetalWorkingSetLimitGiB(128, {
      ...DEFAULT_SYSTEM_MEMORY,
      overrideWiredLimit: true,
      customWiredLimitRatio: 0.88,
    });
    expect(ov128.limitGiB).toBeGreaterThan(105);
    expect(ov128.limitGiB).toBeLessThan(128);
  });
});

describe('Multi-Model Operational Modes & Category Performance', () => {
  it('differentiates memory and speed across Sequential, Resident, Concurrent, and Pipeline modes', () => {
    const cfg = makeConfig('mac-studio-current', 'm5-max-18-40', 64, 1000);
    const items = [makeItem('qwen3-32b'), makeItem('flux-1-schnell'), makeItem('whisper-large-v3-turbo')];
    const baseInput = {
      config: cfg,
      macFamily: macsById.get(cfg.macFamilyId)!,
      soc: socsById.get(cfg.socId)!,
      items,
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    };

    const seq = simulateWorkload({ ...baseInput, mode: 'sequential' });
    const res = simulateWorkload({ ...baseInput, mode: 'resident' });
    const con = simulateWorkload({ ...baseInput, mode: 'concurrent' });
    const pipeKeep = simulateWorkload({ ...baseInput, mode: 'pipeline' });
    const pipeUnload = simulateWorkload({
      ...baseInput,
      mode: 'pipeline',
      items: items.map((i) => ({ ...i, keepLoadedAfterStep: false })),
    });

    // Sequential peak weights < Resident weights <= Concurrent allocated
    expect(seq.memory.modelWeightsGiB).toBeLessThan(res.memory.modelWeightsGiB);
    expect(res.memory.totalAllocatedGiB).toBeLessThan(con.memory.totalAllocatedGiB);

    // Concurrent contention reduces LLM decode speed compared to Sequential
    const seqLlm = seq.models.find((m) => m.modelId === 'qwen3-32b')!.performance.decodeTokSec!.mid;
    const conLlm = con.models.find((m) => m.modelId === 'qwen3-32b')!.performance.decodeTokSec!.mid;
    expect(conLlm).toBeLessThan(seqLlm * 0.5);

    // Pipeline with unload uses less peak memory than Pipeline keeping all models loaded
    expect(pipeUnload.memory.modelWeightsGiB).toBeLessThan(pipeKeep.memory.modelWeightsGiB);
    expect(pipeUnload.pipelineTimeline).toHaveLength(3);
  });

  it('flags Insufficient Memory honestly when workload exceeds physical RAM or GPU limit', () => {
    const cfg16 = makeConfig('macbook-air-13-m5', 'm5-10-10', 16, 512);
    const sim = simulateWorkload({
      config: cfg16,
      macFamily: macsById.get(cfg16.macFamilyId)!,
      soc: socsById.get(cfg16.socId)!,
      items: [makeItem('llama-3.3-70b')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(sim.overallStatus).toBe('insufficient_memory');
    expect(sim.memory.shortfallGiB).toBeGreaterThan(20);
  });

  it('marks unverified models honestly as Unverified with Unknown performance (zero fabrication)', () => {
    const cfg128 = makeConfig('mac-studio-current', 'm5-max-18-40', 128, 2000);
    const sim = simulateWorkload({
      config: cfg128,
      macFamily: macsById.get(cfg128.macFamilyId)!,
      soc: socsById.get(cfg128.socId)!,
      items: [makeItem('hunyuan-video-13b')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(sim.overallStatus).toBe('unverified');
    expect(sim.overallConfidence).toBe('unknown');
    expect(sim.models[0]!.performance.primaryMetricValue).toBeNull();
    expect(sim.totalWorkloadSec).toBeNull();
  });

  it('reflects official M6 memory-dependent bandwidth (153 GB/s at 16GB vs 170 GB/s at 24GB+) and honest Estimated confidence when no verbatim tok/s anchor exists', () => {
    const cfgM6_16 = makeConfig('mac-mini-current', 'm6-12-12', 16, 512);
    const cfgM6_24 = makeConfig('mac-mini-current', 'm6-12-12', 24, 512);
    const sim16 = simulateWorkload({
      config: cfgM6_16,
      macFamily: macsById.get(cfgM6_16.macFamilyId)!,
      soc: socsById.get(cfgM6_16.socId)!,
      items: [makeItem('qwen3-8b')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    const sim24 = simulateWorkload({
      config: cfgM6_24,
      macFamily: macsById.get(cfgM6_24.macFamilyId)!,
      soc: socsById.get(cfgM6_24.socId)!,
      items: [makeItem('qwen3-8b')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(sim16.soc.memoryBandwidthGBs).toBe(153);
    expect(sim24.soc.memoryBandwidthGBs).toBe(170);
    expect(sim24.models[0]!.performance.decodeTokSec!.mid).toBeGreaterThan(
      sim16.models[0]!.performance.decodeTokSec!.mid,
    );
    expect(sim16.models[0]!.performance.confidence).toBe('estimated');
  });
});

describe('Pareto Optimization, Recommendations & Upgrade Impact', () => {
  it('produces all 7 recommendations with Pareto-optimal markers and rationales', () => {
    const { landscape, recommendations } = computeLandscapeAndRecommendations({
      macs,
      socsById,
      modelsById,
      benchmarks,
      items: [makeItem('qwen3-32b'), makeItem('qwen3-embedding-8b')],
      mode: 'resident',
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });

    expect(landscape.length).toBeGreaterThan(15);
    expect(landscape.some((p) => p.isParetoOptimal)).toBe(true);
    expect(recommendations.minimum_cost).not.toBeNull();
    expect(recommendations.best_value).not.toBeNull();
    expect(recommendations.balanced).not.toBeNull();
    expect(recommendations.performance).not.toBeNull();
    expect(recommendations.headroom).not.toBeNull();
    expect(recommendations.portable).not.toBeNull();
    expect(recommendations.desktop).not.toBeNull();

    expect(recommendations.minimum_cost!.config.priceUsd!).toBeLessThanOrEqual(
      recommendations.performance!.config.priceUsd!,
    );
    expect(recommendations.headroom!.config.memoryGiB).toBeGreaterThanOrEqual(
      recommendations.minimum_cost!.config.memoryGiB,
    );
    expect(recommendations.portable!.simulation.macFamily.formFactor).toMatch(/^macbook-/);
    expect(recommendations.desktop!.simulation.macFamily.formFactor).not.toMatch(/^macbook-/);
  });

  it('produces category-specific metrics across all 7 AI categories', () => {
    const cfg = makeConfig('mac-studio-current', 'm5-max-18-40', 128, 2000);
    const all7 = [
      makeItem('qwen3-8b'),
      makeItem('gemma-3-27b-it'),
      makeItem('flux-1-schnell'),
      makeItem('ltx-video-2b'),
      makeItem('ace-step-v1-3.5b'),
      makeItem('kokoro-82m'),
      makeItem('bge-m3'),
    ];
    const sim = simulateWorkload({
      config: cfg,
      macFamily: macsById.get(cfg.macFamilyId)!,
      soc: socsById.get(cfg.socId)!,
      items: all7,
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(sim.models).toHaveLength(7);
    expect(sim.models[0]!.performance.decodeTokSec!.mid).toBeGreaterThan(30);
    expect(sim.models[1]!.performance.ttftSec!.mid).toBeGreaterThan(0);
    expect(sim.models[2]!.performance.secPerImage!.mid).toBeGreaterThan(0);
    expect(sim.models[3]!.performance.videoFrames).toBeGreaterThan(50);
    expect(sim.models[4]!.performance.musicRtf!.mid).toBeGreaterThan(0);
    expect(sim.models[5]!.performance.streamingSupport).toBe('native');
    expect(sim.models[6]!.performance.embedThroughputTokSec!.mid).toBeGreaterThan(1000);
  });

  it('identifies newly unlocked models when upgrading from 16GB to 64GB', () => {
    const cfg16 = makeConfig('mac-mini-current', 'm6-12-12', 16, 512);
    const cfg64 = makeConfig('mac-studio-current', 'm5-max-18-40', 64, 1000);
    const baseSim = simulateWorkload({
      config: cfg16,
      macFamily: macsById.get(cfg16.macFamilyId)!,
      soc: socsById.get(cfg16.socId)!,
      items: [makeItem('qwen3-8b')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    const targetSim = simulateWorkload({
      config: cfg64,
      macFamily: macsById.get(cfg64.macFamilyId)!,
      soc: socsById.get(cfg64.socId)!,
      items: [makeItem('qwen3-8b')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });

    const impact = computeUpgradeImpact({
      baselineSim: baseSim,
      targetSim,
      allModels: models,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(impact.memoryDeltaGiB).toBe(48);
    expect(impact.newlyRunnableModels.some((m) => m.id === 'qwen3-32b')).toBe(true);
    expect(impact.newlyRunnableModels.some((m) => m.id === 'flux-1-dev')).toBe(true);
  });
});

describe('URL State Serialization', () => {
  it('round-trips multi-model workload, operational mode, and Mac selection losslessly', () => {
    const encoded = encodeShareableState({
      appMode: 'build',
      opMode: 'pipeline',
      activePresetId: null,
      selectedMac: {
        macFamilyId: 'mac-studio-current',
        socId: 'm5-max-18-40',
        memoryGiB: 64,
        storageGB: 2000,
      },
      items: [makeItem('bge-m3'), makeItem('qwen3-30b-a3b')],
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      currency: 'USD',
      locale: 'en',
    });

    const decoded = decodeShareableState(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded!.opMode).toBe('pipeline');
    expect(decoded!.items).toHaveLength(2);
    expect(decoded!.mac?.memoryGiB).toBe(64);
    expect(decoded!.cur).toBe('USD');
    expect(decoded!.lang).toBe('en');
  });
});
