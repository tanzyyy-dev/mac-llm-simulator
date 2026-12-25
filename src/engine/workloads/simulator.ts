import type {
  AIModelSpec,
  BenchmarkRecord,
  ConfidenceLevel,
  MacFamily,
  OperationalMode,
  SocSpec,
} from '@/schemas';
import type {
  MacConfiguration,
  MemoryBreakdown,
  ModelSimulationResult,
  NumericRange,
  PipelineStageSnapshot,
  SimulationThresholds,
  SystemMemorySettings,
  WorkloadItem,
  WorkloadMemorySummary,
  WorkloadSimulationResult,
} from '@/types';
import { evaluateModelCompatibility, worstStatus } from '../compatibility/evaluator';
import {
  calculateMetalWorkingSetLimitGiB,
  calculateModelMemory,
  round3,
} from '../memory/calculator';
import { estimateModelPerformance } from '../performance/estimator';

export interface SimulateWorkloadInput {
  config: MacConfiguration;
  macFamily: MacFamily;
  soc: SocSpec;
  items: WorkloadItem[];
  mode: OperationalMode;
  modelsById: Map<string, AIModelSpec>;
  socsById: Map<string, SocSpec>;
  benchmarks: BenchmarkRecord[];
  systemMemory: SystemMemorySettings;
  thresholds: SimulationThresholds;
}

const CONFIDENCE_RANK: Record<ConfidenceLevel, number> = {
  measured: 0,
  interpolated: 1,
  estimated: 2,
  unknown: 3,
};

function combineRangesSum(ranges: Array<NumericRange | null>): NumericRange | null {
  if (ranges.length === 0 || ranges.some((r) => r === null)) return null;
  let low = 0;
  let mid = 0;
  let high = 0;
  for (const r of ranges) {
    if (!r) return null;
    low += r.low;
    mid += r.mid;
    high += r.high;
  }
  return { low: round3(low), mid: round3(mid), high: round3(high) };
}

function combineRangesMax(ranges: Array<NumericRange | null>): NumericRange | null {
  if (ranges.length === 0 || ranges.some((r) => r === null)) return null;
  let low = 0;
  let mid = 0;
  let high = 0;
  for (const r of ranges) {
    if (!r) return null;
    low = Math.max(low, r.low);
    mid = Math.max(mid, r.mid);
    high = Math.max(high, r.high);
  }
  return { low: round3(low), mid: round3(mid), high: round3(high) };
}

/**
 * Pure simulation entry point evaluating a multi-model workload on a single Mac configuration.
 */
export function simulateWorkload(input: SimulateWorkloadInput): WorkloadSimulationResult {
  const {
    config,
    macFamily,
    soc,
    items,
    mode,
    modelsById,
    socsById,
    benchmarks,
    systemMemory,
    thresholds,
  } = input;

  const activeItems = items.filter((item) => item.enabled && modelsById.has(item.modelId));
  // Official Apple M6 spec: 16GB configurations operate at 153 GB/s; 24GB/32GB at 170 GB/s
  const effectiveSoc: SocSpec =
    soc.generation === 'M6' && config.memoryGiB <= 16
      ? { ...soc, memoryBandwidthGBs: 153 }
      : soc;
  const { limitGiB: gpuLimitGiB, defaultLimitGiB, defaultRatio } = calculateMetalWorkingSetLimitGiB(
    config.memoryGiB,
    systemMemory,
  );

  // Step 1: Per-model memory breakdown
  const itemMemories: Array<{ item: WorkloadItem; model: AIModelSpec; mem: MemoryBreakdown }> =
    activeItems.map((item) => {
      const model = modelsById.get(item.modelId)!;
      return { item, model, mem: calculateModelMemory(model, item.params) };
    });

  // Step 2: Aggregate memory according to OperationalMode
  let modelWeightsGiB = 0;
  let kvCacheGiB = 0;
  let activationsGiB = 0;
  let intermediateTensorsGiB = 0;
  let runtimeOverheadGiB = 0;
  let metalBuffersGiB = 0;

  // Storage is always the sum of unique models stored on SSD
  const uniqueModelStorage = new Map<string, number>();
  for (const entry of itemMemories) {
    const prev = uniqueModelStorage.get(entry.model.id) ?? 0;
    uniqueModelStorage.set(entry.model.id, Math.max(prev, entry.mem.storageFootprintGB));
  }
  const storageRequiredGB = round3(
    Array.from(uniqueModelStorage.values()).reduce((sum, v) => sum + v, 0),
  );

  // Pipeline intermediate snapshot placeholders (filled after performance estimation)
  let pipelinePeakStats: {
    weights: number;
    kv: number;
    act: number;
    inter: number;
    runtime: number;
    metal: number;
  } | null = null;

  if (itemMemories.length > 0) {
    if (mode === 'sequential') {
      // Peak single model loaded at once
      const peak = itemMemories.reduce((best, cur) =>
        cur.mem.totalModelGiB > best.mem.totalModelGiB ? cur : best,
      );
      modelWeightsGiB = peak.mem.modelWeightsGiB;
      kvCacheGiB = peak.mem.kvCacheGiB;
      activationsGiB = peak.mem.activationsGiB;
      intermediateTensorsGiB = peak.mem.intermediateTensorsGiB;
      runtimeOverheadGiB = peak.mem.runtimeOverheadGiB;
      metalBuffersGiB = peak.mem.metalBuffersGiB;
    } else if (mode === 'resident') {
      // All model weights + per-backend runtime remain resident; peak active model KV/activations
      const seenBackends = new Set<string>();
      for (const e of itemMemories) {
        modelWeightsGiB += e.mem.modelWeightsGiB;
        metalBuffersGiB += e.mem.metalBuffersGiB * 0.7;
        if (!seenBackends.has(e.item.params.backend)) {
          seenBackends.add(e.item.params.backend);
          runtimeOverheadGiB += e.mem.runtimeOverheadGiB;
        } else {
          runtimeOverheadGiB += e.mem.runtimeOverheadGiB * 0.25;
        }
      }
      // Active execution scratchpad = max over models + small resident KV reserve for secondary LLMs
      const peakActive = itemMemories.reduce((best, cur) =>
        cur.mem.kvCacheGiB + cur.mem.activationsGiB + cur.mem.intermediateTensorsGiB >
        best.mem.kvCacheGiB + best.mem.activationsGiB + best.mem.intermediateTensorsGiB
          ? cur
          : best,
      );
      kvCacheGiB = peakActive.mem.kvCacheGiB;
      activationsGiB = peakActive.mem.activationsGiB;
      intermediateTensorsGiB = peakActive.mem.intermediateTensorsGiB;
      metalBuffersGiB += peakActive.mem.metalBuffersGiB * 0.3;
    } else if (mode === 'concurrent') {
      // All models executing simultaneously: full weights + full KV + full activations + contention buffers
      for (const e of itemMemories) {
        modelWeightsGiB += e.mem.modelWeightsGiB;
        kvCacheGiB += e.mem.kvCacheGiB;
        activationsGiB += e.mem.activationsGiB;
        intermediateTensorsGiB += e.mem.intermediateTensorsGiB;
        runtimeOverheadGiB += e.mem.runtimeOverheadGiB;
        metalBuffersGiB += e.mem.metalBuffersGiB * 1.15;
      }
    } else if (mode === 'pipeline') {
      // Step-by-step memory simulation respecting keepLoadedAfterStep!
      const residentSet = new Map<string, (typeof itemMemories)[number]>();
      let peakTotal = -1;
      for (const step of itemMemories) {
        residentSet.set(step.item.instanceId, step);
        let w = 0;
        let rt = 0;
        let mb = 0;
        const backends = new Set<string>();
        for (const r of residentSet.values()) {
          w += r.mem.modelWeightsGiB;
          mb += r.mem.metalBuffersGiB * (r.item.instanceId === step.item.instanceId ? 1.0 : 0.55);
          if (!backends.has(r.item.params.backend)) {
            backends.add(r.item.params.backend);
            rt += r.mem.runtimeOverheadGiB;
          } else {
            rt += r.mem.runtimeOverheadGiB * 0.25;
          }
        }
        const kv = step.mem.kvCacheGiB;
        const act = step.mem.activationsGiB;
        const inter = step.mem.intermediateTensorsGiB;
        const stepTotal = w + kv + act + inter + rt + mb;
        if (stepTotal > peakTotal) {
          peakTotal = stepTotal;
          pipelinePeakStats = { weights: w, kv, act, inter, runtime: rt, metal: mb };
        }
        if (!step.item.keepLoadedAfterStep) {
          residentSet.delete(step.item.instanceId);
        }
      }
      if (pipelinePeakStats) {
        modelWeightsGiB = pipelinePeakStats.weights;
        kvCacheGiB = pipelinePeakStats.kv;
        activationsGiB = pipelinePeakStats.act;
        intermediateTensorsGiB = pipelinePeakStats.inter;
        runtimeOverheadGiB = pipelinePeakStats.runtime;
        metalBuffersGiB = pipelinePeakStats.metal;
      }
    }
  }

  modelWeightsGiB = round3(modelWeightsGiB);
  kvCacheGiB = round3(kvCacheGiB);
  activationsGiB = round3(activationsGiB);
  intermediateTensorsGiB = round3(intermediateTensorsGiB);
  runtimeOverheadGiB = round3(runtimeOverheadGiB);
  metalBuffersGiB = round3(metalBuffersGiB);

  const totalAiGpuGiB = round3(
    modelWeightsGiB + kvCacheGiB + activationsGiB + intermediateTensorsGiB + metalBuffersGiB + runtimeOverheadGiB * 0.6,
  );
  const totalAiAllGiB = round3(
    modelWeightsGiB + kvCacheGiB + activationsGiB + intermediateTensorsGiB + runtimeOverheadGiB + metalBuffersGiB,
  );
  const totalAllocatedGiB = round3(
    totalAiAllGiB + systemMemory.osMemoryGiB + systemMemory.residentAppsGiB + systemMemory.safetyMarginGiB,
  );
  const freeMemoryGiB = round3(config.memoryGiB - totalAllocatedGiB);
  const gpuHeadroomGiB = round3(gpuLimitGiB - totalAiGpuGiB);
  const shortfallGiB = round3(Math.max(0, -freeMemoryGiB, -gpuHeadroomGiB));
  const requiresWiredLimitOverride = totalAiGpuGiB > defaultLimitGiB && totalAiGpuGiB <= gpuLimitGiB;

  const memorySummary: WorkloadMemorySummary = {
    physicalMemoryGiB: config.memoryGiB,
    gpuWorkingSetLimitGiB: gpuLimitGiB,
    gpuWorkingSetDefaultRatio: defaultRatio,
    osMemoryGiB: systemMemory.osMemoryGiB,
    residentAppsGiB: systemMemory.residentAppsGiB,
    safetyMarginGiB: systemMemory.safetyMarginGiB,
    modelWeightsGiB,
    kvCacheGiB,
    activationsGiB,
    intermediateTensorsGiB,
    runtimeOverheadGiB,
    metalBuffersGiB,
    totalAiGpuGiB,
    totalAllocatedGiB,
    freeMemoryGiB,
    gpuHeadroomGiB,
    shortfallGiB,
    storageRequiredGB,
    storageFreeGB: round3(config.storageGB - storageRequiredGB - 35), // ~35 GB macOS base footprint
  };

  // Step 3: Per-model performance & compatibility
  const nActive = Math.max(1, itemMemories.length);
  // Concurrent contention: bandwidth and compute are divided with ~8% Metal context-switch overhead
  const concurrentOverhead = nActive > 1 ? Math.max(0.75, 1 - 0.06 * (nActive - 1)) : 1.0;

  const modelResults: ModelSimulationResult[] = itemMemories.map(({ item, model, mem }) => {
    const bwShare = mode === 'concurrent' && nActive > 1 ? (1 / nActive) * concurrentOverhead : 1.0;
    const computeShare = mode === 'concurrent' && nActive > 1 ? (1 / nActive) * concurrentOverhead : 1.0;

    // Available GPU budget for this model's KV/activations scaling
    const otherModelsGpu = Math.max(0, totalAiGpuGiB - mem.gpuEligibleGiB);
    const availableGpuForModelGiB = Math.max(0, gpuLimitGiB - otherModelsGpu);

    const performance = estimateModelPerformance({
      model,
      params: item.params,
      memory: mem,
      macFamily,
      soc: effectiveSoc,
      storageGB: config.storageGB,
      benchmarks,
      socsById,
      availableGpuForModelGiB,
      bandwidthShare: bwShare,
      computeShare,
    });

    const compat = evaluateModelCompatibility({
      model,
      memory: mem,
      performance,
      workloadMemory: memorySummary,
      macFamily,
      thresholds,
      requiresWiredLimitOverride,
    });

    return {
      instanceId: item.instanceId,
      modelId: model.id,
      modelName: model.name,
      category: model.primaryCategory,
      color: item.color,
      memory: mem,
      performance,
      status: compat.status,
      reasons: compat.reasons,
      reasonsJa: compat.reasonsJa,
    };
  });

  // Step 4: Pipeline timeline & total workload duration
  const pipelineTimeline: PipelineStageSnapshot[] = [];
  let totalWorkloadSec: NumericRange | null = null;

  if (mode === 'pipeline') {
    const resident = new Map<string, ModelSimulationResult>();
    const stageDurations: Array<NumericRange | null> = [];
    const ssdReadGBs =
      macFamily.ssdReadGBsByStorageGB[String(config.storageGB)] ??
      Object.values(macFamily.ssdReadGBsByStorageGB)[0] ??
      4.5;

    modelResults.forEach((res, idx) => {
      const item = itemMemories[idx]!.item;
      const alreadyLoaded = resident.has(res.instanceId);
      const loadPenaltySec = alreadyLoaded ? 0 : round3((res.memory.storageFootprintGB / ssdReadGBs) * 1.1);
      resident.set(res.instanceId, res);

      let weightsSum = 0;
      let metalSum = 0;
      for (const r of resident.values()) {
        weightsSum += r.memory.modelWeightsGiB;
        metalSum += r.memory.metalBuffersGiB * (r.instanceId === res.instanceId ? 1.0 : 0.55);
      }
      const activeGpu = round3(
        weightsSum + res.memory.kvCacheGiB + res.memory.activationsGiB + res.memory.intermediateTensorsGiB + metalSum,
      );
      const totalAlloc = round3(
        activeGpu +
          res.memory.runtimeOverheadGiB +
          systemMemory.osMemoryGiB +
          systemMemory.residentAppsGiB +
          systemMemory.safetyMarginGiB,
      );

      const stageDur = res.performance.estimatedRunSec
        ? {
            low: round3(res.performance.estimatedRunSec.low + loadPenaltySec),
            mid: round3(res.performance.estimatedRunSec.mid + loadPenaltySec),
            high: round3(res.performance.estimatedRunSec.high + loadPenaltySec),
          }
        : null;

      stageDurations.push(stageDur);
      pipelineTimeline.push({
        stepIndex: idx,
        instanceId: res.instanceId,
        modelId: res.modelId,
        modelName: res.modelName,
        loadedModelIds: Array.from(resident.values()).map((r) => r.modelId),
        activeGpuGiB: activeGpu,
        totalAllocatedGiB: totalAlloc,
        stageDurationSec: stageDur,
        loadPenaltySec,
        keepLoadedAfterStep: item.keepLoadedAfterStep,
      });

      if (!item.keepLoadedAfterStep) {
        resident.delete(res.instanceId);
      }
    });

    totalWorkloadSec = combineRangesSum(stageDurations);
  } else if (mode === 'concurrent') {
    totalWorkloadSec = combineRangesMax(modelResults.map((r) => r.performance.estimatedRunSec));
  } else if (mode === 'sequential') {
    const ssdReadGBs =
      macFamily.ssdReadGBsByStorageGB[String(config.storageGB)] ?? 4.5;
    const sequentialDurations = modelResults.map((r) => {
      if (!r.performance.estimatedRunSec) return null;
      const loadSec = (r.memory.storageFootprintGB / ssdReadGBs) * 1.1;
      return {
        low: round3(r.performance.estimatedRunSec.low + loadSec),
        mid: round3(r.performance.estimatedRunSec.mid + loadSec),
        high: round3(r.performance.estimatedRunSec.high + loadSec),
      };
    });
    totalWorkloadSec = combineRangesSum(sequentialDurations);
  } else {
    // Resident: no reload penalty when switching between loaded models
    totalWorkloadSec = combineRangesSum(modelResults.map((r) => r.performance.estimatedRunSec));
  }

  // Step 5: Overall status, confidence, normalized workload performance score, bottlenecks & warnings
  const overallStatus =
    modelResults.length === 0 ? 'comfortable' : worstStatus(modelResults.map((r) => r.status));

  let overallConfidence: ConfidenceLevel = 'measured';
  if (modelResults.length === 0) {
    overallConfidence = 'unknown';
  } else {
    for (const r of modelResults) {
      if (CONFIDENCE_RANK[r.performance.confidence] > CONFIDENCE_RANK[overallConfidence]) {
        overallConfidence = r.performance.confidence;
      }
    }
  }

  // Normalized performance score (higher is faster, inversely proportional to totalWorkloadSec.mid)
  // Null when performance is unknown or cannot run!
  const normalizedPerformanceScore =
    totalWorkloadSec && totalWorkloadSec.mid > 0 && overallStatus !== 'unverified' && overallStatus !== 'unsupported'
      ? round3(Math.min(1000, 1000 / Math.pow(totalWorkloadSec.mid + 1, 0.52)))
      : null;

  const warnings: string[] = [];
  const warningsJa: string[] = [];

  if (memorySummary.storageFreeGB < 20) {
    warnings.push(
      `SSD capacity tight: models require ~${memorySummary.storageRequiredGB.toFixed(1)} GB (leaving ${Math.max(0, memorySummary.storageFreeGB).toFixed(0)} GB after macOS).`,
    );
    warningsJa.push(
      `SSD容量が逼迫しています：モデル保存に約 ${memorySummary.storageRequiredGB.toFixed(1)} GB必要（macOS除き残り約 ${Math.max(0, memorySummary.storageFreeGB).toFixed(0)} GB）。`,
    );
  }
  if (requiresWiredLimitOverride) {
    warnings.push(
      `Exceeds default macOS Metal limit (${defaultLimitGiB.toFixed(1)} GiB). Requires sysctl iogpu.wired_limit_mb override.`,
    );
    warningsJa.push(
      `macOS標準のMetal上限（${defaultLimitGiB.toFixed(1)} GiB）を超過しています。sysctl iogpu.wired_limit_mb の引き上げが必要です。`,
    );
  }
  if (!macFamily.hasFan && totalWorkloadSec && totalWorkloadSec.mid > 60) {
    warnings.push('Fanless cooling (MacBook Air) may throttle under extended local AI generation.');
    warningsJa.push('ファンレス設計（MacBook Air）のため、長時間の連続推論ではサーマルスロットリングに注意が必要です。');
  }
  if (mode === 'concurrent' && modelResults.length > 1) {
    warnings.push('Concurrent execution splits unified memory bandwidth and GPU cores across active models.');
    warningsJa.push('同時実行（Concurrent）ではユニファイドメモリ帯域幅とGPU演算資源が複数モデル間で分割されます。');
  }

  let primaryBottleneck = 'Balanced';
  let primaryBottleneckJa = 'バランス良好';
  if (overallStatus === 'insufficient_memory') {
    primaryBottleneck =
      memorySummary.freeMemoryGiB < 0 ? 'Unified Memory Capacity' : 'Metal GPU Working Set Limit';
    primaryBottleneckJa =
      memorySummary.freeMemoryGiB < 0 ? 'ユニファイドメモリ容量不足' : 'Metal GPUワーキングセット上限';
  } else if (overallStatus === 'unverified') {
    primaryBottleneck = 'Unverified Apple Silicon Compatibility';
    primaryBottleneckJa = 'Apple Silicon検証データ不足';
  } else if (overallStatus === 'unsupported') {
    primaryBottleneck = 'Unsupported Backend / Precision';
    primaryBottleneckJa = '推論バックエンド/精度非対応';
  } else if (modelResults.some((r) => r.performance.bottleneck === 'thermal')) {
    primaryBottleneck = 'Sustained Thermal Headroom (Fanless)';
    primaryBottleneckJa = '持続冷却性能（ファンレス制約）';
  } else if (modelResults.some((r) => r.performance.bottleneck === 'gpu_compute')) {
    primaryBottleneck = 'GPU Compute Throughput';
    primaryBottleneckJa = 'GPU演算スループット';
  } else if (modelResults.length > 0) {
    primaryBottleneck = 'Unified Memory Bandwidth';
    primaryBottleneckJa = 'ユニファイドメモリ帯域幅';
  }

  return {
    config,
    macFamily,
    soc: effectiveSoc,
    mode,
    overallStatus,
    overallConfidence,
    memory: memorySummary,
    models: modelResults,
    pipelineTimeline,
    totalWorkloadSec,
    normalizedPerformanceScore,
    primaryBottleneck,
    primaryBottleneckJa,
    warnings,
    warningsJa,
    requiresWiredLimitOverride,
  };
}
