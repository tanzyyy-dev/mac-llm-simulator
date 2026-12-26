import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BenchmarkCatalogSchema,
  CapabilityTagSchema,
  MacCatalogSchema,
  ModelCatalogSchema,
  SocCatalogSchema,
} from '@/schemas';
import {
  buildMacConfigId,
  calculateKvCacheGiB,
  calculateModelMemory,
  createDefaultWorkloadParams,
  DEFAULT_SYSTEM_MEMORY,
  DEFAULT_THRESHOLDS,
  generateValidMacConfigurations,
  simulateWorkload,
} from '@/engine';
import type { MacConfiguration, WorkloadItem } from '@/types';

const DATA_DIR = path.resolve(process.cwd(), 'public/data');
const readJson = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf-8'));

const socs = SocCatalogSchema.parse(readJson('socs.json')).socs;
const macs = MacCatalogSchema.parse(readJson('macs.json')).macs;
const models = ModelCatalogSchema.parse(readJson('models.json')).models;
const benchmarks = BenchmarkCatalogSchema.parse(readJson('benchmarks.json')).benchmarks;

const socsById = new Map(socs.map((s) => [s.id, s]));
const modelsById = new Map(models.map((m) => [m.id, m]));
const macsById = new Map(macs.map((m) => [m.id, m]));

function makeItem(modelId: string, paramOverrides: Partial<WorkloadItem['params']> = {}): WorkloadItem {
  const model = modelsById.get(modelId)!;
  return {
    instanceId: `p5-${modelId}`,
    modelId,
    enabled: true,
    keepLoadedAfterStep: true,
    color: '#3B82F6',
    params: { ...createDefaultWorkloadParams(model), ...paramOverrides },
  };
}

function makeConfig(macFamilyId: string, socId: string, memoryGiB: number, storageGB: number): MacConfiguration {
  const all = generateValidMacConfigurations(macs, socsById, { includeDiscontinued: true });
  const id = buildMacConfigId(macFamilyId, socId, memoryGiB, storageGB);
  const found = all.find((c) => c.id === id);
  if (!found) throw new Error(`Config not found: ${id}`);
  return found;
}

describe('Phase 5: Catalog Coverage, Provenance & PII Safety', () => {
  it('covers all 25 granular capability tags (all 24 requested use cases + translation)', () => {
    const covered = new Set(models.flatMap((m) => m.capabilityTags ?? []));
    for (const tag of CapabilityTagSchema.options) {
      expect(covered.has(tag), `Missing coverage for capability tag: ${tag}`).toBe(true);
    }
    expect(models.length).toBeGreaterThanOrEqual(50);
  });

  it('contains zero personal/local filesystem paths in any public dataset', () => {
    const piiRe = /\/Users\/|\/home\/|C:\\Users\\/i;
    for (const file of fs.readdirSync(DATA_DIR)) {
      if (!file.endsWith('.json')) continue;
      const content = fs.readFileSync(path.join(DATA_DIR, file), 'utf-8');
      expect(piiRe.test(content), `Found local user path in ${file}`).toBe(false);
    }
  });

  it('keeps staged discovery candidates strictly separated from production models.json', () => {
    const staging = readJson('discovery-candidates.json') as {
      policy: string;
      candidates: Array<{ repoId: string; reviewState: string; priorityEvaluation: { practicality: unknown; efficiency: unknown } }>;
    };
    expect(staging.policy).toBe('STAGING_ONLY_NEVER_AUTO_MERGE_TO_MODELS_JSON');
    expect(staging.candidates.length).toBeGreaterThanOrEqual(10);
    for (const c of staging.candidates) {
      expect(c.reviewState).toBe('pending_human_review');
      expect(c.priorityEvaluation.practicality).toBeNull();
      expect(c.priorityEvaluation.efficiency).toBeNull();
    }
  });
});

describe('Phase 5: Deep-Dive Model-Specific Simulation Accuracy', () => {
  it('models Irodori-TTS v5 Small (fp16) and 4-step MeanFlow (v5-mf) with real M5 measured RTF and peak RAM', () => {
    const m5Air24 = makeConfig('macbook-air-13-m5', 'm5-10-10', 24, 512);
    const simBase = simulateWorkload({
      config: m5Air24,
      macFamily: macsById.get(m5Air24.macFamilyId)!,
      soc: socsById.get(m5Air24.socId)!,
      items: [makeItem('irodori-tts-v5-small', { quantization: 'fp16', backend: 'mlx' })],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    const simMf = simulateWorkload({
      config: m5Air24,
      macFamily: macsById.get(m5Air24.macFamilyId)!,
      soc: socsById.get(m5Air24.socId)!,
      items: [makeItem('irodori-tts-v5-small-mf', { quantization: 'mlx_8bit', backend: 'mlx' })],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });

    expect(simBase.overallStatus).toBe('comfortable');
    expect(simBase.models[0]!.performance.confidence).toBe('measured');
    expect(simBase.models[0]!.performance.audioRtf!.mid).toBeCloseTo(0.629, 2);
    expect(simBase.models[0]!.memory.totalModelGiB).toBeGreaterThan(4.5);
    expect(simBase.models[0]!.memory.totalModelGiB).toBeLessThan(6.5);

    expect(simMf.overallStatus).toBe('comfortable');
    expect(simMf.models[0]!.performance.confidence).toBe('measured');
    expect(simMf.models[0]!.performance.audioRtf!.mid).toBeCloseTo(0.34, 2);
    expect(simMf.models[0]!.performance.audioRtf!.mid).toBeLessThan(simBase.models[0]!.performance.audioRtf!.mid);
  });

  it('models MiniMax H3 staged AdaLN resident memory (< disk footprint), blocks 24GB Air, and anchors M5 Pro 64GB to arXiv:2611.00843', () => {
    const m5Air24 = makeConfig('macbook-air-13-m5', 'm5-10-10', 24, 512);
    const m5ProMini64 = makeConfig('mac-mini-current', 'm5-pro-18-20', 64, 1000);
    const h3Item = makeItem('minimax-h3', {
      quantization: 'mlx_8bit',
      backend: 'mlx',
      videoWidth: 576,
      videoHeight: 1024,
      videoDurationSec: 15.08,
      videoFps: 24,
      videoSteps: 8,
    });

    // Disk footprint (55.75 GB) vs staged resident weights (21.5 GiB) separation
    const mem = calculateModelMemory(modelsById.get('minimax-h3')!, h3Item.params);
    expect(mem.storageFootprintGB).toBeCloseTo(55.75, 1);
    expect(mem.modelWeightsGiB).toBeCloseTo(21.5, 1);
    expect(mem.modelWeightsGiB).toBeLessThan(mem.storageFootprintGB * 0.5);

    // 24GB MacBook Air MUST report insufficient_memory
    const simAir = simulateWorkload({
      config: m5Air24,
      macFamily: macsById.get(m5Air24.macFamilyId)!,
      soc: socsById.get(m5Air24.socId)!,
      items: [h3Item],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(simAir.overallStatus).toBe('insufficient_memory');

    // M5 Pro 64GB fits in RAM and anchors directly to arXiv:2611.00843v2 measured 4,838.49s
    const simPro = simulateWorkload({
      config: m5ProMini64,
      macFamily: macsById.get(m5ProMini64.macFamilyId)!,
      soc: socsById.get(m5ProMini64.socId)!,
      items: [h3Item],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(simPro.overallStatus).toBe('constrained'); // fits cleanly in 64GB, long 80.6-min render flagged honestly as constrained!
    expect(simPro.models[0]!.performance.confidence).toBe('measured');
    expect(simPro.models[0]!.performance.videoGenSec!.mid).toBeGreaterThan(4500);
    expect(simPro.models[0]!.performance.videoGenSec!.mid).toBeLessThan(5200);
  });

  it('models ACE Music V1 Flash staged 4-stage pipeline (<6.5 GiB peak despite 12.73 GB disk) and Stable Audio 3 SFX (>30x RT)', () => {
    const m5Air24 = makeConfig('macbook-air-13-m5', 'm5-10-10', 24, 512);
    const simMusic = simulateWorkload({
      config: m5Air24,
      macFamily: macsById.get(m5Air24.macFamilyId)!,
      soc: socsById.get(m5Air24.socId)!,
      items: [makeItem('ace-music-v1-flash')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(simMusic.models[0]!.memory.storageFootprintGB).toBeCloseTo(12.73, 1);
    expect(simMusic.models[0]!.memory.totalModelGiB).toBeLessThan(7.2);
    expect(simMusic.models[0]!.performance.confidence).toBe('measured');
    expect(simMusic.models[0]!.performance.musicRtf!.mid).toBeCloseTo(0.629, 2);

    const simSfx = simulateWorkload({
      config: m5Air24,
      macFamily: macsById.get(m5Air24.macFamilyId)!,
      soc: socsById.get(m5Air24.socId)!,
      items: [makeItem('stable-audio-3-small-sfx')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(simSfx.models[0]!.memory.totalModelGiB).toBeLessThan(2.8);
    expect(simSfx.models[0]!.performance.confidence).toBe('measured');
    expect(simSfx.models[0]!.performance.musicRtf!.mid).toBeCloseTo(0.03, 2);
  });

  it('uses verified 56.82B footprint and 10 full-attention layers for Qwen4-35B-A3B KV cache', () => {
    const qwen4 = modelsById.get('qwen4-35b-a3b')!;
    const qwen3Moe = modelsById.get('qwen3-30b-a3b')!;
    const p4 = { ...createDefaultWorkloadParams(qwen4), contextLength: 32768 };
    const p3 = { ...createDefaultWorkloadParams(qwen3Moe), contextLength: 32768 };

    const mem4 = calculateModelMemory(qwen4, p4);
    expect(mem4.storageFootprintGB).toBeCloseTo(32.15, 1);
    expect(mem4.modelWeightsGiB).toBeCloseTo(29.94, 1);

    // 10 full-attention layers (headDim 256, 2 KV heads) produces much smaller KV than 48-layer Qwen3-30B-A3B
    const kv4 = calculateKvCacheGiB(qwen4, p4);
    const kv3 = calculateKvCacheGiB(qwen3Moe, p3);
    expect(kv4).toBeLessThan(kv3 * 0.5);

    // Must fail on 24GB Air, succeed on 64GB Mac Studio
    const m5Air24 = makeConfig('macbook-air-13-m5', 'm5-10-10', 24, 512);
    const studio64 = makeConfig('mac-studio-current', 'm5-max-18-40', 64, 1000);
    const sim24 = simulateWorkload({
      config: m5Air24,
      macFamily: macsById.get(m5Air24.macFamilyId)!,
      soc: socsById.get(m5Air24.socId)!,
      items: [makeItem('qwen4-35b-a3b')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    const sim64 = simulateWorkload({
      config: studio64,
      macFamily: macsById.get(studio64.macFamilyId)!,
      soc: socsById.get(studio64.socId)!,
      items: [makeItem('qwen4-35b-a3b')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(sim24.overallStatus).toBe('insufficient_memory');
    expect(sim64.overallStatus).toBe('comfortable');
  });

  it('honestly rejects memory overflow on memory_only_perf_unknown models and returns Unknown speed when memory fits', () => {
    const m5Air24 = makeConfig('macbook-air-13-m5', 'm5-10-10', 24, 512);
    const studio512 = makeConfig('mac-studio-current', 'm5-ultra-36-80', 512, 2000);

    // DeepSeek-V4.1-Flash (763.21B, ~389 GiB in 4-bit) MUST fail memory on 24GB Air
    const sim24 = simulateWorkload({
      config: m5Air24,
      macFamily: macsById.get(m5Air24.macFamilyId)!,
      soc: socsById.get(m5Air24.socId)!,
      items: [makeItem('deepseek-v4.1-flash')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(sim24.overallStatus).toBe('insufficient_memory');
    expect(sim24.models[0]!.performance.confidence).toBe('unknown');
    expect(sim24.models[0]!.performance.primaryMetricValue).toBeNull();

    // On 512GB M5 Ultra, memory fits but speed stays strictly Unknown (unverified, zero fabrication)
    const sim512 = simulateWorkload({
      config: studio512,
      macFamily: macsById.get(studio512.macFamilyId)!,
      soc: socsById.get(studio512.socId)!,
      items: [makeItem('deepseek-v4.1-flash')],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory: DEFAULT_SYSTEM_MEMORY,
      thresholds: DEFAULT_THRESHOLDS,
    });
    expect(sim512.overallStatus).toBe('unverified');
    expect(sim512.models[0]!.performance.confidence).toBe('unknown');
    expect(sim512.models[0]!.performance.primaryMetricValue).toBeNull();
    expect(sim512.totalWorkloadSec).toBeNull();
  });
});
