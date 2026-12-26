import type {
  AIModelSpec,
  BenchmarkRecord,
  ConfidenceLevel,
  MacFamily,
  SocSpec,
} from '@/schemas';
import type {
  MemoryBreakdown,
  ModelPerformanceMetrics,
  NumericRange,
  WorkloadItemParams,
} from '@/types';
import { BACKEND_PROFILES, QUANTIZATION_SPECS } from '../constants';
import { calculateMaxPracticalContext, calculateModelWeightsGiB, round3 } from '../memory/calculator';

export interface PerformanceContext {
  model: AIModelSpec;
  params: WorkloadItemParams;
  memory: MemoryBreakdown;
  macFamily: MacFamily;
  soc: SocSpec;
  storageGB: number;
  benchmarks: BenchmarkRecord[];
  socsById: Map<string, SocSpec>;
  availableGpuForModelGiB: number;
  bandwidthShare: number; // 1.0 solo, < 1.0 under concurrent contention
  computeShare: number; // 1.0 solo, < 1.0 under concurrent contention
}

function makeRange(mid: number, spreadRatio: number, invertForDuration = false): NumericRange {
  const safeMid = Math.max(0.001, mid);
  const lowRaw = safeMid * (1 - spreadRatio);
  const highRaw = safeMid * (1 + spreadRatio);
  return invertForDuration
    ? { low: round3(lowRaw), mid: round3(safeMid), high: round3(highRaw) }
    : { low: round3(lowRaw), mid: round3(safeMid), high: round3(highRaw) };
}

function getSsdReadGBs(macFamily: MacFamily, storageGB: number): number {
  const exact = macFamily.ssdReadGBsByStorageGB[String(storageGB)];
  if (exact) return exact;
  const vals = Object.values(macFamily.ssdReadGBsByStorageGB);
  return vals.length > 0 ? vals[Math.floor(vals.length / 2)]! : 4.5;
}

function findBestBenchmark(
  benchmarks: BenchmarkRecord[],
  modelId: string,
  socId: string,
  backend: string,
  quantization: string,
): { record: BenchmarkRecord | null; matchQuality: 'exact' | 'interpolated' | 'none' } {
  const candidates = benchmarks.filter((b) => b.modelId === modelId);
  if (candidates.length === 0) return { record: null, matchQuality: 'none' };

  const exact = candidates.find(
    (b) => b.socId === socId && b.backend === backend && b.quantization === quantization,
  );
  if (exact) return { record: exact, matchQuality: 'exact' };

  const sameBackend = candidates.find((b) => b.backend === backend);
  if (sameBackend) return { record: sameBackend, matchQuality: 'interpolated' };

  return { record: candidates[0]!, matchQuality: 'interpolated' };
}

export function estimateModelPerformance(ctx: PerformanceContext): ModelPerformanceMetrics {
  const {
    model,
    params,
    memory,
    macFamily,
    soc,
    storageGB,
    benchmarks,
    socsById,
    availableGpuForModelGiB,
    bandwidthShare,
    computeShare,
  } = ctx;

  // Check unsupported backend/quantization first
  if (
    model.appleSiliconStatus === 'unsupported' ||
    !model.supportedBackends.includes(params.backend) ||
    !model.supportedQuantizations.includes(params.quantization)
  ) {
    return {
      category: model.primaryCategory,
      confidence: 'unknown',
      estimatedRunSec: null,
      primaryMetricLabel: 'Unsupported configuration',
      primaryMetricLabelJa: '非対応の構成',
      primaryMetricValue: null,
      primaryMetricUnit: '',
      bottleneck: 'unsupported',
      calculationNotes: [
        `Backend "${params.backend}" or quantization "${params.quantization}" is not supported for ${model.name} on Apple Silicon.`,
      ],
      calculationNotesJa: [
        `${model.name}ではApple Silicon上のバックエンド「${params.backend}」または量子化「${params.quantization}」が非対応です。`,
      ],
    };
  }

  // Honest handling for Unverified or Memory-Only-Perf-Unknown models (never fabricate speeds!)
  if (
    model.appleSiliconStatus === 'unverified' ||
    model.simulationSupport === 'memory_only_perf_unknown' ||
    model.simulationSupport === 'unverified_metadata_only'
  ) {
    const isMemoryKnown = model.simulationSupport === 'memory_only_perf_unknown';
    return {
      category: model.primaryCategory,
      confidence: 'unknown',
      estimatedRunSec: null,
      primaryMetricLabel: isMemoryKnown
        ? 'Performance Unknown (Memory Modeled)'
        : 'Unverified on Apple Silicon',
      primaryMetricLabelJa: isMemoryKnown
        ? '速度推定不能（メモリのみ算出）'
        : 'Apple Silicon動作未検証',
      primaryMetricValue: null,
      primaryMetricUnit: '',
      bottleneck: isMemoryKnown ? 'unknown' : 'unverified',
      calculationNotes: [
        model.appleSiliconNotes,
        isMemoryKnown
          ? 'Memory footprint is modeled from verified checkpoint structure, but insufficient Apple Silicon runtime benchmarks exist to claim an inference speed.'
          : 'Performance is explicitly marked Unknown rather than extrapolated from CUDA benchmarks.',
      ],
      calculationNotesJa: [
        model.appleSiliconNotesJa,
        isMemoryKnown
          ? '配布チェックポイント構造から必要メモリは算出していますが、Apple Silicon実測根拠が不足しているため推論速度は推定不能（Unknown）としています。'
          : 'CUDA向けベンチマークから架空のApple Silicon性能を推定せず、推定不能（Unknown）として表示しています。',
      ],
    };
  }

  const backend = BACKEND_PROFILES[params.backend];
  const quant = QUANTIZATION_SPECS[params.quantization];
  const effBandwidthGBs = soc.memoryBandwidthGBs * bandwidthShare;
  const effGpuTflops = soc.gpuFp16Tflops * computeShare;
  const ssdReadGBs = getSsdReadGBs(macFamily, storageGB);

  const notes: string[] = [];
  const notesJa: string[] = [];

  if (bandwidthShare < 0.99) {
    notes.push(`Concurrent resource contention applied: ~${Math.round(bandwidthShare * 100)}% bandwidth share, ~${Math.round(computeShare * 100)}% GPU compute share.`);
    notesJa.push(`同時実行による資源競合を考慮：帯域配分 約${Math.round(bandwidthShare * 100)}%・GPU演算配分 約${Math.round(computeShare * 100)}%。`);
  }

  const { record: bench, matchQuality } = findBestBenchmark(
    benchmarks,
    model.id,
    soc.id,
    params.backend,
    params.quantization,
  );

  switch (model.primaryCategory) {
    case 'language':
    case 'vision_multimodal': {
      // Active weight bytes read per decode token (crucial: uses activeParamsB for MoE!)
      const activeWeightGB = (model.activeParamsB * quant.effectiveBpw) / 8;
      // Average KV read during decode (roughly half of active context / prompt+output)
      const activeSeqFraction = Math.min(
        1.0,
        Math.max(0.15, (params.inputTokens + params.outputTokens * 0.5) / Math.max(1, params.contextLength)),
      );
      const kvReadGBPerStep = memory.kvCacheGiB * 1.07374 * activeSeqFraction;
      const totalBytesReadPerTokenGB = Math.max(0.25, activeWeightGB + kvReadGBPerStep);

      let decodeMid: number;
      let prefillMid: number;
      let confidence: ConfidenceLevel;
      let spread: number;

      if (bench?.metrics.decodeTokSec && matchQuality === 'exact' && bandwidthShare >= 0.99 && params.batchSize === 1) {
        const ctxPenalty =
          bench.contextLength && params.contextLength > bench.contextLength
            ? Math.max(0.65, 1 - (kvReadGBPerStep / (activeWeightGB + kvReadGBPerStep)) * 0.8)
            : 1.0;
        decodeMid = bench.metrics.decodeTokSec * ctxPenalty;
        prefillMid = (bench.metrics.prefillTokSec ?? decodeMid * 10) * (ctxPenalty * 0.95 + 0.05);
        confidence = 'measured';
        spread = 0.08;
        notes.push(`Anchored directly to measured benchmark (${bench.provenance.sourceName}).`);
        notesJa.push(`実測ベンチマーク（${bench.provenance.sourceName}）を直接参照しています。`);
      } else if (bench?.metrics.decodeTokSec && socsById.has(bench.socId)) {
        const refSoc = socsById.get(bench.socId)!;
        const refQuant = QUANTIZATION_SPECS[bench.quantization];
        const refBackend = BACKEND_PROFILES[bench.backend];
        const bwRatio = effBandwidthGBs / refSoc.memoryBandwidthGBs;
        const quantSizeRatio = refQuant.effectiveBpw / quant.effectiveBpw;
        const backendRatio = backend.decodeEfficiency / refBackend.decodeEfficiency;
        const kvFactor = activeWeightGB / Math.max(0.1, activeWeightGB + kvReadGBPerStep * 0.85);
        decodeMid = bench.metrics.decodeTokSec * bwRatio * quantSizeRatio * backendRatio * kvFactor;

        const computeRatio =
          (effGpuTflops * soc.prefillAcceleratorMultiplier) /
          (refSoc.gpuFp16Tflops * refSoc.prefillAcceleratorMultiplier);
        const prefillBackendRatio = backend.prefillEfficiency / refBackend.prefillEfficiency;
        prefillMid =
          (bench.metrics.prefillTokSec ?? bench.metrics.decodeTokSec * 12) *
          (computeRatio * 0.72 + bwRatio * 0.28) *
          prefillBackendRatio;

        confidence = 'interpolated';
        spread = 0.16;
        notes.push(
          `Interpolated from ${refSoc.shortName} benchmark (${bench.metrics.decodeTokSec} tok/s) using bandwidth ratio (${bwRatio.toFixed(2)}x) and GPU compute scaling.`,
        );
        notesJa.push(
          `${refSoc.shortName}での実測値（${bench.metrics.decodeTokSec} tok/s）を基に、メモリ帯域比（${bwRatio.toFixed(2)}倍）とGPU演算比で補間しました。`,
        );
      } else {
        // Roofline analytical estimate
        const rawDecode =
          (effBandwidthGBs * backend.decodeEfficiency * quant.computeSpeedFactor) /
          totalBytesReadPerTokenGB;
        // Small models hit kernel-launch latency ceiling on Apple Silicon
        const kernelLaunchCeiling = model.activeParamsB < 4 ? 320 : 600;
        decodeMid = Math.min(kernelLaunchCeiling, rawDecode);

        // Prefill is compute-bound: ~2 * activeParams FLOPs per token
        const flopsPerTokenGiga = Math.max(0.5, 2 * model.activeParamsB);
        const effectivePrefillTflops =
          effGpuTflops * backend.prefillEfficiency * soc.prefillAcceleratorMultiplier;
        const computeBoundPrefill = (effectivePrefillTflops * 1000) / flopsPerTokenGiga;
        const bwBoundPrefill = (effBandwidthGBs / Math.max(0.1, activeWeightGB)) * 28;
        prefillMid = Math.min(computeBoundPrefill, bwBoundPrefill * 1.6);

        confidence = 'estimated';
        spread = 0.22;
        notes.push(
          `Roofline estimate: ${model.isMoE ? `MoE ${model.activeParamsB}B active / ${model.totalParamsB}B total params` : `${model.totalParamsB}B dense params`} on ${effBandwidthGBs.toFixed(0)} GB/s effective bus.`,
        );
        notesJa.push(
          `Roofline理論推定：${model.isMoE ? `MoE（アクティブ${model.activeParamsB}B / 総${model.totalParamsB}B）` : `Dense ${model.totalParamsB}B`}、実効帯域 ${effBandwidthGBs.toFixed(0)} GB/s。`,
        );
      }

      // Batch size throughput scaling (aggregate tok/s grows sub-linearly; per-stream drops slightly)
      const batchAggMultiplier = params.batchSize > 1 ? Math.pow(params.batchSize, 0.72) : 1.0;
      decodeMid *= batchAggMultiplier;

      // Thermal factor for sustained runs (> 45s estimated)
      const loadSecMid = Math.max(0.4, (memory.storageFootprintGB / ssdReadGBs) * 1.15);
      const visionEncodeSec =
        model.primaryCategory === 'vision_multimodal' && params.imageCount > 0
          ? (0.35 * params.imageCount * (params.imageResolution === 'high' ? 1.8 : 1.0)) /
            Math.max(0.4, effGpuTflops / 10)
          : 0;
      const prefillSecMid = params.inputTokens / Math.max(1, prefillMid);
      const ttftMid = prefillSecMid + visionEncodeSec + 0.08;
      const rawGenSec = (params.outputTokens * params.batchSize) / Math.max(0.5, decodeMid);
      const thermalFactor = rawGenSec + prefillSecMid > 45 ? macFamily.sustainedThermalFactor : 1.0;

      if (thermalFactor < 0.95) {
        decodeMid *= thermalFactor;
        notes.push(`Sustained thermal derating (${Math.round(thermalFactor * 100)}%) applied for ${macFamily.cooling} chassis.`);
        notesJa.push(`長時間負荷に伴う冷却特性係数（${Math.round(thermalFactor * 100)}%、${macFamily.cooling}）を適用しています。`);
      }

      const completionMid = ttftMid + (params.outputTokens * params.batchSize) / Math.max(0.5, decodeMid);
      const { totalWeightsGiB } = calculateModelWeightsGiB(model, params);
      const headroomForKv =
        availableGpuForModelGiB -
        (totalWeightsGiB + memory.activationsGiB + memory.intermediateTensorsGiB + memory.metalBuffersGiB);
      const maxPracticalContext = calculateMaxPracticalContext(model, params, headroomForKv);

      if (soc.hasGpuNeuralAccelerators) {
        notes.push('M5/M6 per-GPU-core Neural Accelerators accelerate prompt prefill; standalone Neural Engine TOPS are NOT added to MLX/llama.cpp.');
        notesJa.push('M5/M6世代のGPU内蔵Neural AcceleratorによるPrefill高速化を考慮。独立Neural EngineのTOPSはMLX/llama.cppへ安易に加算していません。');
      } else {
        notes.push('Neural Engine TOPS are excluded from MLX/llama.cpp GPU inference.');
        notesJa.push('独立Neural EngineのTOPSは非対応推論エンジン（MLX/llama.cpp）には加算していません。');
      }

      const decodeRange = makeRange(decodeMid, spread);
      const prefillRange = makeRange(prefillMid, spread * 1.15);
      const ttftRange = makeRange(ttftMid, spread * 1.15);
      const completionRange = makeRange(completionMid, spread);

      return {
        category: model.primaryCategory,
        confidence,
        benchmarkSourceId: bench?.id,
        benchmarkSourceUrl: bench?.provenance.sourceUrl,
        modelLoadSec: makeRange(loadSecMid, 0.15),
        prefillTokSec: prefillRange,
        decodeTokSec: decodeRange,
        ttftSec: ttftRange,
        maxPracticalContext,
        completionSec: completionRange,
        estimatedRunSec: completionRange,
        primaryMetricLabel: 'Decode Speed',
        primaryMetricLabelJa: '生成速度 (Decode)',
        primaryMetricValue: decodeRange,
        primaryMetricUnit: 'tok/s',
        bottleneck: thermalFactor < 0.9 ? 'thermal' : 'memory_bandwidth',
        calculationNotes: notes,
        calculationNotesJa: notesJa,
      };
    }

    case 'image_generation': {
      const ic = model.imageConfig!;
      const pixelScale = Math.pow((params.imageWidth * params.imageHeight) / (1024 * 1024), 1.16);
      const stepScale = params.inferenceSteps;
      const batch = Math.max(1, params.batchSize);

      // Diffusion is mixed compute + memory-bandwidth bound
      const gpuFactor = (effGpuTflops * (soc.hasGpuNeuralAccelerators ? 1.32 : 1.0)) / 18.4;
      const bwFactor = effBandwidthGBs / 546;
      const combinedSpeedup = Math.max(0.12, gpuFactor * 0.65 + bwFactor * 0.35);

      let secPerImgMid: number;
      let confidence: ConfidenceLevel;
      let spread: number;

      if (
        bench?.metrics.generationSeconds &&
        matchQuality === 'exact' &&
        params.imageWidth === 1024 &&
        params.imageHeight === 1024 &&
        params.batchSize === 1 &&
        bandwidthShare >= 0.99
      ) {
        const refSteps = bench.steps ?? ic.defaultSteps;
        secPerImgMid = bench.metrics.generationSeconds * (params.inferenceSteps / refSteps);
        confidence = 'measured';
        spread = 0.10;
        notes.push(`Anchored to measured mflux/Apple Silicon benchmark (${bench.provenance.sourceName}).`);
        notesJa.push(`実測ベンチマーク（${bench.provenance.sourceName}）を基準としています。`);
      } else if (bench?.metrics.generationSeconds && socsById.has(bench.socId)) {
        const refSoc = socsById.get(bench.socId)!;
        const refSteps = bench.steps ?? ic.defaultSteps;
        const refCompute = (refSoc.gpuFp16Tflops * (refSoc.hasGpuNeuralAccelerators ? 1.32 : 1.0)) / 18.4;
        const refBw = refSoc.memoryBandwidthGBs / 546;
        const refSpeed = refCompute * 0.65 + refBw * 0.35;
        const refBackend = BACKEND_PROFILES[bench.backend];
        const refQuant = QUANTIZATION_SPECS[bench.quantization];
        const quantFactor = quant.effectiveBpw / refQuant.effectiveBpw;
        const backendRatio = refBackend.imageComputeEfficiency / backend.imageComputeEfficiency;
        secPerImgMid =
          bench.metrics.generationSeconds *
          (params.inferenceSteps / refSteps) *
          pixelScale *
          (refSpeed / combinedSpeedup) *
          (0.65 + 0.35 * quantFactor) *
          backendRatio;
        confidence = 'interpolated';
        spread = 0.18;
        notes.push(`Interpolated from ${refSoc.shortName} image benchmark (${bench.metrics.generationSeconds}s) scaling resolution, steps, GPU TFLOPS, and bandwidth.`);
        notesJa.push(`${refSoc.shortName}の実測値（${bench.metrics.generationSeconds}秒）から解像度・ステップ数・GPU演算/帯域比で補間しました。`);
      } else {
        const quantPenalty = quant.effectiveBpw > 10 ? 1.35 : quant.effectiveBpw > 6 ? 1.12 : 1.0;
        const aneBoost = backend.usesNeuralEngine && soc.neuralEngineTops ? 1.15 : 1.0;
        secPerImgMid =
          (ic.baseSecAt500GBs1024PerStep * stepScale * pixelScale * quantPenalty) /
          (combinedSpeedup * backend.imageComputeEfficiency * aneBoost);
        confidence = 'estimated';
        spread = 0.25;
        notes.push(`Diffusion compute+bandwidth Roofline estimate (${params.imageWidth}×${params.imageHeight}, ${params.inferenceSteps} steps).`);
        notesJa.push(`拡散モデル向け演算・帯域複合推定（${params.imageWidth}×${params.imageHeight}、${params.inferenceSteps}ステップ）。`);
      }

      const totalBatchSec = secPerImgMid * batch;
      const thermalFactor = totalBatchSec > 60 ? macFamily.sustainedThermalFactor : 1.0;
      secPerImgMid /= thermalFactor;

      const secRange = makeRange(secPerImgMid, spread);
      const batchRange = makeRange(secPerImgMid * batch, spread);
      const iphRange: NumericRange = {
        low: round3(3600 / secRange.high),
        mid: round3(3600 / secRange.mid),
        high: round3(3600 / secRange.low),
      };

      const headroomForAct = Math.max(0, availableGpuForModelGiB - memory.modelWeightsGiB - memory.metalBuffersGiB);
      const maxRes =
        headroomForAct >= ic.activationBaseGiBAt1024 * 4.5
          ? '2048×2048'
          : headroomForAct >= ic.activationBaseGiBAt1024 * 2.2
            ? '1536×1536'
            : headroomForAct >= ic.activationBaseGiBAt1024 * 1.1
              ? '1024×1024'
              : headroomForAct >= ic.activationBaseGiBAt1024 * 0.45
                ? '768×768'
                : '512×512';

      return {
        category: 'image_generation',
        confidence,
        benchmarkSourceId: bench?.id,
        benchmarkSourceUrl: bench?.provenance.sourceUrl,
        secPerImage: secRange,
        imagesPerHour: iphRange,
        maxPracticalResolution: maxRes,
        estimatedRunSec: batchRange,
        primaryMetricLabel: 'Generation Time',
        primaryMetricLabelJa: '1枚あたり生成時間',
        primaryMetricValue: secRange,
        primaryMetricUnit: 's/img',
        bottleneck: thermalFactor < 0.9 ? 'thermal' : 'gpu_compute',
        calculationNotes: notes,
        calculationNotesJa: notesJa,
      };
    }

    case 'video_generation': {
      const vc = model.videoConfig!;
      const frames = Math.max(17, Math.round(params.videoDurationSec * params.videoFps));
      const pixelRatio = (params.videoWidth * params.videoHeight) / (832 * 480);
      const frameRatio = frames / 81;
      // 3D spatiotemporal attention scales super-linearly with frames and spatial pixels
      const workloadScale = Math.pow(pixelRatio, 1.18) * Math.pow(frameRatio, 1.32);

      // Compute-bound AV DiTs (e.g. MiniMax H3 at 96.8% GPU residency) scale predominantly with GPU TFLOPS
      const gpuWeight = vc.isComputeBound ? 0.88 : 0.72;
      const bwWeight = 1 - gpuWeight;
      const gpuFactor = (effGpuTflops * (soc.hasGpuNeuralAccelerators ? 1.28 : 1.0)) / 18.4;
      const bwFactor = effBandwidthGBs / 546;
      const combinedSpeedup = Math.max(0.08, gpuFactor * gpuWeight + bwFactor * bwWeight);
      const quantPenalty = quant.effectiveBpw > 10 ? 1.38 : quant.effectiveBpw > 6 ? 1.12 : 1.0;

      let finalSec: number;
      let confidence: ConfidenceLevel;
      let spread: number;

      if (bench?.metrics.generationSeconds && socsById.has(bench.socId)) {
        const refSoc = socsById.get(bench.socId)!;
        const refGpu = (refSoc.gpuFp16Tflops * (refSoc.hasGpuNeuralAccelerators ? 1.28 : 1.0)) / 18.4;
        const refBw = refSoc.memoryBandwidthGBs / 546;
        const refSpeed = Math.max(0.08, refGpu * gpuWeight + refBw * bwWeight);
        const refDur = bench.durationSec ?? vc.defaultDurationSec;
        const refFrames = Math.max(17, Math.round(refDur * vc.defaultFps));
        const [refW, refH] = (bench.resolution ?? `${vc.defaultWidth}x${vc.defaultHeight}`)
          .split('x')
          .map(Number);
        const refPix = ((refW || vc.defaultWidth) * (refH || vc.defaultHeight)) / (832 * 480);
        const refScale = Math.pow(refPix, 1.18) * Math.pow(refFrames / 81, 1.32);
        const refSteps = bench.steps ?? vc.defaultSteps;
        const stepRatio = params.videoSteps / Math.max(1, refSteps);
        const relScale = workloadScale / Math.max(0.05, refScale);

        finalSec =
          (bench.metrics.generationSeconds * relScale * stepRatio * (refSpeed / combinedSpeedup)) /
          macFamily.sustainedThermalFactor;

        const isExact =
          matchQuality === 'exact' &&
          Math.abs(relScale - 1) < 0.15 &&
          Math.abs(stepRatio - 1) < 0.15 &&
          bandwidthShare >= 0.99;
        confidence = isExact ? 'measured' : 'interpolated';
        spread = isExact ? 0.1 : 0.22;
        notes.push(
          `${isExact ? 'Anchored directly to measured' : 'Interpolated from'} ${refSoc.shortName} benchmark (${bench.metrics.generationSeconds}s @ ${bench.resolution ?? 'default'}, ${bench.provenance.sourceName}).`,
        );
        notesJa.push(
          `${refSoc.shortName}実測ベンチマーク（${bench.metrics.generationSeconds}秒、${bench.provenance.sourceName}）を${isExact ? '直接参照' : '基準にGPU演算/解像度/フレーム比で補間'}しています。`,
        );
      } else {
        const rawSec =
          (vc.baseSecAt500GBs480p81fPerStep * params.videoSteps * workloadScale * quantPenalty) /
          (combinedSpeedup * backend.imageComputeEfficiency);
        finalSec = rawSec / macFamily.sustainedThermalFactor;
        confidence = 'estimated';
        spread = 0.28;
        notes.push(
          `3D DiT spatiotemporal scaling (${params.videoWidth}×${params.videoHeight}, ${frames} frames @ ${params.videoFps}fps, ${params.videoSteps} steps). Sustained thermal factor ${Math.round(macFamily.sustainedThermalFactor * 100)}%.`,
        );
        notesJa.push(
          `3D DiT時空間スケーリング推定（${params.videoWidth}×${params.videoHeight}、${frames}フレーム@${params.videoFps}fps、${params.videoSteps}ステップ）。持続冷却係数 ${Math.round(macFamily.sustainedThermalFactor * 100)}%。`,
        );
      }

      const genRange = makeRange(finalSec, spread);
      const headroomForAct = Math.max(0, availableGpuForModelGiB - memory.modelWeightsGiB - memory.metalBuffersGiB);
      const maxFrames = Math.max(
        0,
        Math.min(
          vc.maxPracticalFramesRef,
          Math.floor(81 * Math.pow(Math.max(0.01, headroomForAct / (vc.activationBaseGiBAt480p81f + 1.6)), 1 / 1.2)),
        ),
      );
      const maxRes =
        headroomForAct >= vc.activationBaseGiBAt480p81f * 2.6
          ? '1280×720'
          : headroomForAct >= vc.activationBaseGiBAt480p81f * 1.2
            ? '832×480'
            : '512×320';

      return {
        category: 'video_generation',
        confidence,
        benchmarkSourceId: bench?.id,
        benchmarkSourceUrl: bench?.provenance.sourceUrl,
        videoFrames: frames,
        videoGenSec: genRange,
        maxPracticalFrames: maxFrames,
        maxPracticalVideoRes: maxRes,
        estimatedRunSec: genRange,
        primaryMetricLabel: vc.supportsAudio ? 'AV Render Time' : 'Video Render Time',
        primaryMetricLabelJa: vc.supportsAudio ? '映像+音声 生成時間' : '動画生成時間',
        primaryMetricValue: genRange,
        primaryMetricUnit: 's',
        bottleneck: macFamily.sustainedThermalFactor < 0.9 ? 'thermal' : 'gpu_compute',
        calculationNotes: notes,
        calculationNotesJa: notesJa,
      };
    }

    case 'music_generation': {
      const mc = model.musicConfig!;
      const gpuFactor = (effGpuTflops * (soc.hasGpuNeuralAccelerators ? 1.25 : 1.0)) / 18.4;
      const bwFactor = effBandwidthGBs / 546;
      const combinedSpeedup = Math.max(0.15, gpuFactor * 0.55 + bwFactor * 0.45);
      const sampleRateFactor = params.musicSampleRateHz / mc.defaultSampleRateHz;

      let rtfMid: number;
      let confidence: ConfidenceLevel;
      let spread: number;

      if (bench?.metrics.rtf && matchQuality === 'exact' && bandwidthShare >= 0.99) {
        rtfMid = bench.metrics.rtf * Math.sqrt(sampleRateFactor);
        confidence = 'measured';
        spread = 0.1;
        notes.push(`Anchored directly to measured benchmark (${bench.provenance.sourceName}, RTF ${bench.metrics.rtf}×).`);
        notesJa.push(`実測ベンチマーク（${bench.provenance.sourceName}、RTF ${bench.metrics.rtf}×）を直接参照しています。`);
      } else if (bench?.metrics.rtf && socsById.has(bench.socId)) {
        const refSoc = socsById.get(bench.socId)!;
        const refGpu = (refSoc.gpuFp16Tflops * (refSoc.hasGpuNeuralAccelerators ? 1.25 : 1.0)) / 18.4;
        const refBw = refSoc.memoryBandwidthGBs / 546;
        const refSpeed = Math.max(0.15, refGpu * 0.55 + refBw * 0.45);
        rtfMid = (bench.metrics.rtf * (refSpeed / combinedSpeedup) * Math.sqrt(sampleRateFactor)) / macFamily.sustainedThermalFactor;
        confidence = 'interpolated';
        spread = 0.18;
        notes.push(`Interpolated from ${refSoc.shortName} benchmark (RTF ${bench.metrics.rtf}×, ${bench.provenance.sourceName}).`);
        notesJa.push(`${refSoc.shortName}での実測値（RTF ${bench.metrics.rtf}×）からGPU演算・帯域比で補間しています。`);
      } else {
        rtfMid =
          (mc.baseRtfAt500GBs * Math.sqrt(sampleRateFactor)) /
          (combinedSpeedup * backend.imageComputeEfficiency * macFamily.sustainedThermalFactor);
        confidence = 'estimated';
        spread = 0.24;
        notes.push(`Music/SFX generation RTF modeled from audio duration (${params.musicDurationSec}s @ ${params.musicSampleRateHz}Hz) and mixed bandwidth/GPU throughput.`);
        notesJa.push(`生成尺（${params.musicDurationSec}秒・${params.musicSampleRateHz}Hz）と帯域・GPU演算比からReal-time Factorを推定しています。`);
      }

      const genSecMid = rtfMid * params.musicDurationSec;
      const genRange = makeRange(genSecMid, spread);
      const rtfRange = makeRange(rtfMid, spread);
      const headroom = Math.max(0, availableGpuForModelGiB - memory.modelWeightsGiB);
      const maxDur = Math.min(mc.maxDurationSec, Math.max(15, Math.floor((headroom / Math.max(0.5, mc.activationBaseGiB)) * 60)));

      return {
        category: 'music_generation',
        confidence,
        benchmarkSourceId: bench?.id,
        benchmarkSourceUrl: bench?.provenance.sourceUrl,
        musicGenSec: genRange,
        musicRtf: rtfRange,
        maxPracticalMusicSec: maxDur,
        estimatedRunSec: genRange,
        primaryMetricLabel: 'Real-time Factor',
        primaryMetricLabelJa: 'Real-time Factor (低いほど高速)',
        primaryMetricValue: rtfRange,
        primaryMetricUnit: '× RT',
        bottleneck: 'gpu_compute',
        calculationNotes: notes,
        calculationNotesJa: notesJa,
      };
    }

    case 'audio_speech': {
      const ac = model.audioConfig!;
      let rtfMid: number;
      let confidence: ConfidenceLevel;
      let spread: number;

      const gpuFactor = (effGpuTflops * (soc.hasGpuNeuralAccelerators ? 1.2 : 1.0)) / 18.4;
      const bwFactor = effBandwidthGBs / 546;
      const combinedSpeedup = Math.max(0.15, gpuFactor * 0.55 + bwFactor * 0.45);

      if (bench?.metrics.rtf && matchQuality === 'exact' && bandwidthShare >= 0.99 && params.batchSize === 1) {
        rtfMid = bench.metrics.rtf;
        confidence = 'measured';
        spread = 0.1;
        notes.push(`Anchored directly to measured benchmark (${bench.provenance.sourceName}).`);
        notesJa.push(`実測ベンチマーク（${bench.provenance.sourceName}）を直接参照しています。`);
      } else if (bench?.metrics.rtf && socsById.has(bench.socId)) {
        const refSoc = socsById.get(bench.socId)!;
        const refSpeed = (refSoc.gpuFp16Tflops / 18.4) * 0.55 + (refSoc.memoryBandwidthGBs / 546) * 0.45;
        rtfMid = bench.metrics.rtf * (refSpeed / combinedSpeedup);
        confidence = 'interpolated';
        spread = 0.18;
        notes.push(`Interpolated from ${refSoc.shortName} benchmark (RTF ${bench.metrics.rtf}x).`);
        notesJa.push(`${refSoc.shortName}の実測値（RTF ${bench.metrics.rtf}x）から補間しています。`);
      } else {
        rtfMid = ac.baseRtfAt500GBs / (combinedSpeedup * backend.decodeEfficiency * 1.2);
        confidence = 'estimated';
        spread = 0.22;
        notes.push(`Estimated audio ${ac.subtype.toUpperCase()} processing speed across ${params.audioDurationSec}s input.`);
        notesJa.push(`音声長 ${params.audioDurationSec}秒に対する${ac.subtype.toUpperCase()}処理速度を推定しています。`);
      }

      const processSecMid = rtfMid * params.audioDurationSec * Math.pow(Math.max(1, params.batchSize), 0.7);
      const rtfRange = makeRange(rtfMid, spread);
      const procRange = makeRange(processSecMid, spread);

      return {
        category: 'audio_speech',
        confidence,
        benchmarkSourceId: bench?.id,
        benchmarkSourceUrl: bench?.provenance.sourceUrl,
        audioProcessSec: procRange,
        audioRtf: rtfRange,
        streamingSupport: ac.streamingMode,
        estimatedRunSec: procRange,
        primaryMetricLabel: 'Real-time Factor',
        primaryMetricLabelJa: 'Real-time Factor',
        primaryMetricValue: rtfRange,
        primaryMetricUnit: '× RT',
        bottleneck: 'gpu_compute',
        calculationNotes: notes,
        calculationNotesJa: notesJa,
      };
    }

    case 'embedding_reranking': {
      const ec = model.embeddingConfig!;
      const gpuFactor = (effGpuTflops * (soc.hasGpuNeuralAccelerators ? 1.45 : 1.0)) / 18.4;
      const bwFactor = effBandwidthGBs / 546;
      const batchBoost = Math.min(1.4, Math.pow(Math.max(1, params.embedBatchSize) / ec.defaultBatchSize, 0.25));
      const combinedSpeedup = Math.max(0.12, gpuFactor * 0.72 + bwFactor * 0.28) * batchBoost;

      const throughputMid = ec.baseTokSecAt500GBs * combinedSpeedup * (backend.prefillEfficiency / 0.68);
      const totalTokens = params.embedDocCount * params.embedInputTokens;
      const totalSecMid = totalTokens / Math.max(1, throughputMid);

      const tputRange = makeRange(throughputMid, 0.22);
      const secRange = makeRange(totalSecMid, 0.22);

      notes.push(`Batch encoder throughput for ${params.embedDocCount} docs × ${params.embedInputTokens} tokens (batch ${params.embedBatchSize}).`);
      notesJa.push(`${params.embedDocCount}文書 × ${params.embedInputTokens}トークン（バッチ${params.embedBatchSize}）の処理スループットを推定しています。`);

      return {
        category: 'embedding_reranking',
        confidence: 'estimated',
        embedThroughputTokSec: tputRange,
        embedTotalSec: secRange,
        estimatedRunSec: secRange,
        primaryMetricLabel: 'Throughput',
        primaryMetricLabelJa: '処理スループット',
        primaryMetricValue: tputRange,
        primaryMetricUnit: 'tok/s',
        bottleneck: 'gpu_compute',
        calculationNotes: notes,
        calculationNotesJa: notesJa,
      };
    }
  }
}
