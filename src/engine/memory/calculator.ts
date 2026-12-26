import type { AIModelSpec } from '@/schemas';
import type { MemoryBreakdown, SystemMemorySettings, WorkloadItemParams } from '@/types';
import {
  BACKEND_PROFILES,
  KV_CACHE_BYTES_PER_ELEM,
  QUANTIZATION_SPECS,
} from '../constants';

const GIB_BYTES = 1024 ** 3;
const GIB_TO_DECIMAL_GB = GIB_BYTES / 1e9; // 1.073741824

/**
 * Computes Apple Metal's default MTLDevice.recommendedMaxWorkingSetSize ratio
 * based on physical unified memory capacity, or applies an explicit
 * sysctl iogpu.wired_limit_mb override when requested.
 */
export function getDefaultMetalWorkingSetRatio(physicalMemoryGiB: number): number {
  if (physicalMemoryGiB <= 16) return 0.667;
  if (physicalMemoryGiB <= 24) return 0.68;
  if (physicalMemoryGiB <= 32) return 0.70;
  return 0.75;
}

export function calculateMetalWorkingSetLimitGiB(
  physicalMemoryGiB: number,
  sys: SystemMemorySettings,
): { limitGiB: number; defaultLimitGiB: number; defaultRatio: number } {
  const defaultRatio = getDefaultMetalWorkingSetRatio(physicalMemoryGiB);
  const defaultLimitGiB = round3(physicalMemoryGiB * defaultRatio);

  if (!sys.overrideWiredLimit) {
    return { limitGiB: defaultLimitGiB, defaultLimitGiB, defaultRatio };
  }

  // Even with sysctl iogpu.wired_limit_mb override, macOS kernel needs a non-zero reserve
  const hardKernelReserve = Math.max(4.0, sys.osMemoryGiB * 0.9);
  const maxSafeOverride = Math.max(defaultLimitGiB, physicalMemoryGiB - hardKernelReserve);
  const requested = physicalMemoryGiB * Math.min(0.92, Math.max(defaultRatio, sys.customWiredLimitRatio));
  const limitGiB = round3(Math.min(maxSafeOverride, requested));
  return { limitGiB, defaultLimitGiB, defaultRatio };
}

/**
 * Calculates effective resident weight memory in GiB and on-disk storage GB.
 * - Uses TOTAL parameters for MoE models (never active parameters alone).
 * - Respects model-specific `componentProfile` staged offload / AdaLN precompute savings
 *   so disk footprint (e.g. MiniMax H3 25.28 GB or ACE Music 12.73 GB) is strictly separated
 *   from peak resident GPU memory!
 */
export function calculateModelWeightsGiB(
  model: AIModelSpec,
  params: WorkloadItemParams,
): { mainWeightsGiB: number; auxWeightsGiB: number; totalWeightsGiB: number; explicitDiskGB?: number } {
  const quant = QUANTIZATION_SPECS[params.quantization];
  const cp = model.componentProfile;
  const explicitDiskGB = cp?.diskSizeGBByQuant?.[params.quantization];
  const explicitResidentGiB = cp?.residentPeakWeightsGiBByQuant?.[params.quantization];

  if (explicitResidentGiB !== undefined) {
    return {
      mainWeightsGiB: round3(explicitResidentGiB),
      auxWeightsGiB: 0,
      totalWeightsGiB: round3(explicitResidentGiB),
      explicitDiskGB,
    };
  }

  const effectiveResidentParamsB = cp?.residentDiTParamsB ?? model.totalParamsB;
  const mainBytes = (effectiveResidentParamsB * 1e9 * quant.effectiveBpw) / 8;
  const mainWeightsGiB = mainBytes / GIB_BYTES;

  // Auxiliary weights (e.g. T5-XXL + CLIP + VAE for Diffusion, or SigLIP ViT for VLMs):
  // In staged offload pipelines (e.g. MiniMax H3, ACE Music, SA3), non-resident stages are unloaded
  // before peak denoising, so only peak-resident auxiliary components count toward concurrent weight RAM.
  let auxScale = 1.0;
  if (model.auxiliaryWeightsGiBFp16 > 0) {
    if (cp?.loadingStrategy === 'staged_offload') {
      auxScale = 0.25;
    } else if (model.primaryCategory === 'image_generation' || model.primaryCategory === 'video_generation') {
      if (quant.effectiveBpw <= 5) auxScale = 0.42;
      else if (quant.effectiveBpw <= 9) auxScale = 0.62;
    } else if (model.primaryCategory === 'vision_multimodal') {
      auxScale = quant.effectiveBpw <= 9 ? 0.9 : 1.0;
    }
  }
  const auxWeightsGiB = model.auxiliaryWeightsGiBFp16 * auxScale;

  return {
    mainWeightsGiB: round3(mainWeightsGiB),
    auxWeightsGiB: round3(auxWeightsGiB),
    totalWeightsGiB: round3(mainWeightsGiB + auxWeightsGiB),
    explicitDiskGB,
  };
}

/**
 * Calculates exact KV cache memory in GiB from transformer architectural geometry.
 * Supports GQA/MHA as well as DeepSeek Multi-head Latent Attention (MLA).
 */
export function calculateKvCacheGiB(model: AIModelSpec, params: WorkloadItemParams): number {
  const tc = model.transformerConfig;
  if (!tc) return 0;

  const kvBytesPerElem = KV_CACHE_BYTES_PER_ELEM[params.kvCachePrecision];
  const resMultiplier =
    params.imageResolution === '512' ? 0.75 : params.imageResolution === 'high' ? 1.75 : 1.0;
  const visionTokens =
    model.categories.includes('vision_multimodal') && params.imageCount > 0
      ? Math.round((tc.visionTokensPerImage ?? 256) * params.imageCount * resMultiplier)
      : 0;

  const effectiveSeqLen = Math.min(tc.maxContextLength, Math.max(params.contextLength, params.inputTokens + params.outputTokens) + visionTokens);
  const batch = Math.max(1, params.batchSize);

  let bytes: number;
  const kvLayers = tc.fullAttentionLayers ?? tc.numHiddenLayers;
  if (tc.isMLA && tc.kvLoraRank && tc.qkRopeHeadDim) {
    // DeepSeek MLA compresses KV into a single latent vector + decoupled RoPE key per layer
    bytes = kvLayers * (tc.kvLoraRank + tc.qkRopeHeadDim) * effectiveSeqLen * batch * kvBytesPerElem;
  } else {
    // Standard MHA/GQA (or full-attention subset in hybrid linear/sparse architectures like Qwen4 DeltaNet)
    bytes = 2 * kvLayers * tc.numKeyValueHeads * tc.headDim * effectiveSeqLen * batch * kvBytesPerElem;
  }

  return round3(bytes / GIB_BYTES);
}

/**
 * Computes full separated memory footprint for a single model under its execution parameters.
 */
export function calculateModelMemory(
  model: AIModelSpec,
  params: WorkloadItemParams,
): MemoryBreakdown {
  const backend = BACKEND_PROFILES[params.backend];
  const { mainWeightsGiB, auxWeightsGiB, totalWeightsGiB, explicitDiskGB } =
    calculateModelWeightsGiB(model, params);
  const kvCacheGiB = calculateKvCacheGiB(model, params);

  let activationsGiB = 0;
  let intermediateTensorsGiB = 0;

  switch (model.primaryCategory) {
    case 'language':
    case 'vision_multimodal': {
      const tc = model.transformerConfig;
      const hidden = tc?.hiddenSize ?? 4096;
      const batch = Math.max(1, params.batchSize);
      const chunkLen = Math.min(2048, Math.max(512, params.inputTokens));
      // Prefill FFN + FlashAttention working buffers (FP16 activations)
      activationsGiB = (chunkLen * hidden * batch * 10 * 2) / GIB_BYTES;
      // MoE routing & expert dispatch buffers add modest scratchpad overhead
      if (model.isMoE) {
        activationsGiB *= 1.25;
      }
      if (model.primaryCategory === 'vision_multimodal' && params.imageCount > 0) {
        const resScale = params.imageResolution === 'high' ? 1.8 : params.imageResolution === '512' ? 0.6 : 1.0;
        intermediateTensorsGiB = 0.32 * params.imageCount * resScale + auxWeightsGiB * 0.15;
      } else {
        intermediateTensorsGiB = Math.max(0.12, mainWeightsGiB * 0.015);
      }
      break;
    }
    case 'image_generation': {
      const ic = model.imageConfig;
      const pixelRatio = (params.imageWidth * params.imageHeight) / (1024 * 1024);
      const batch = Math.max(1, params.batchSize);
      activationsGiB = (ic?.activationBaseGiBAt1024 ?? 2.2) * Math.pow(pixelRatio, 1.12) * batch;
      // VAE spatial decode + text conditioning intermediate tensors
      intermediateTensorsGiB = 0.85 * Math.pow(pixelRatio, 1.05) * batch + auxWeightsGiB * 0.08;
      break;
    }
    case 'video_generation': {
      const vc = model.videoConfig;
      const frames = Math.max(17, Math.round(params.videoDurationSec * params.videoFps));
      const pixelRatio = (params.videoWidth * params.videoHeight) / (832 * 480);
      const frameRatio = frames / 81;
      if (model.architectureType === 'omni_av_dit') {
        // Flash-style MLX attention avoids materializing N×N score matrices (arXiv:2611.00843v2:
        // 73f -> 25.61 GiB, 362f 576×1024 -> 27.47 GiB, 362f 768×1344 -> 29.01 GiB on 21.5 GiB Q8 DiT)
        activationsGiB =
          (vc?.activationBaseGiBAt480p81f ?? 2.2) *
          Math.pow(pixelRatio, 0.45) *
          Math.pow(frameRatio, 0.32);
        intermediateTensorsGiB = 0.85 * Math.pow(pixelRatio, 0.5) * Math.pow(frameRatio, 0.25);
      } else {
        activationsGiB =
          (vc?.activationBaseGiBAt480p81f ?? 5.0) *
          Math.pow(pixelRatio, 1.08) *
          Math.pow(frameRatio, 1.2);
        // 3D temporal VAE decode buffer scales sharply with frame count & resolution
        intermediateTensorsGiB = 1.6 * pixelRatio * frameRatio;
      }
      break;
    }
    case 'music_generation': {
      const mc = model.musicConfig;
      const durRatio = Math.max(0.5, params.musicDurationSec / 60);
      if (model.architectureType === 'staged_music_lm_dit' || model.architectureType === 'dit_sfx') {
        activationsGiB = (mc?.activationBaseGiB ?? 0.5) * Math.pow(durRatio, 0.4);
        intermediateTensorsGiB = 0.22 * Math.pow(durRatio, 0.45);
      } else {
        activationsGiB = (mc?.activationBaseGiB ?? 1.5) * Math.pow(durRatio, 0.75);
        intermediateTensorsGiB = 0.45 * durRatio;
      }
      break;
    }
    case 'audio_speech': {
      const ac = model.audioConfig;
      const batch = Math.max(1, params.batchSize);
      const durRatio = Math.min(4, Math.max(0.5, params.audioDurationSec / 60));
      activationsGiB = (ac?.activationBaseGiB ?? 0.4) * batch * (0.7 + 0.3 * durRatio);
      intermediateTensorsGiB = 0.15 * batch;
      break;
    }
    case 'embedding_reranking': {
      const ec = model.embeddingConfig;
      const batch = Math.max(1, params.embedBatchSize);
      const tokScale = Math.max(0.25, params.embedInputTokens / 512);
      activationsGiB = (ec?.activationBaseGiB ?? 0.5) * Math.pow(batch / 16, 0.85) * tokScale;
      intermediateTensorsGiB = 0.18 * tokScale;
      break;
    }
  }

  activationsGiB = round3(Math.max(0.08, activationsGiB));
  intermediateTensorsGiB = round3(Math.max(0.05, intermediateTensorsGiB));

  const runtimeOverheadGiB = round3(backend.baseRuntimeGiB);
  const metalBuffersGiB = round3(
    Math.max(0.12, (totalWeightsGiB + kvCacheGiB + activationsGiB) * backend.metalBufferRatio),
  );

  const totalModelGiB = round3(
    totalWeightsGiB +
      kvCacheGiB +
      activationsGiB +
      intermediateTensorsGiB +
      runtimeOverheadGiB +
      metalBuffersGiB,
  );

  // Storage footprint is reported in decimal GB (respects explicit verified on-disk size when staged/AdaLN-stripped!)
  const storageFootprintGB = round3(explicitDiskGB ?? totalWeightsGiB * GIB_TO_DECIMAL_GB * 1.04);

  return {
    modelWeightsGiB: totalWeightsGiB,
    kvCacheGiB,
    activationsGiB,
    intermediateTensorsGiB,
    runtimeOverheadGiB,
    metalBuffersGiB,
    totalModelGiB,
    gpuEligibleGiB: round3(totalModelGiB - runtimeOverheadGiB * 0.4),
    storageFootprintGB,
  };
}

/**
 * Solves maximum practical context length for an LLM/VLM given available GPU headroom in GiB.
 */
export function calculateMaxPracticalContext(
  model: AIModelSpec,
  params: WorkloadItemParams,
  availableMemoryForKvGiB: number,
): number | undefined {
  const tc = model.transformerConfig;
  if (!tc) return undefined;
  if (availableMemoryForKvGiB <= 0.05) return 0;

  const kvBytesPerElem = KV_CACHE_BYTES_PER_ELEM[params.kvCachePrecision];
  const batch = Math.max(1, params.batchSize);

  const kvLayers = tc.fullAttentionLayers ?? tc.numHiddenLayers;
  const bytesPerToken =
    tc.isMLA && tc.kvLoraRank && tc.qkRopeHeadDim
      ? kvLayers * (tc.kvLoraRank + tc.qkRopeHeadDim) * batch * kvBytesPerElem
      : 2 * kvLayers * tc.numKeyValueHeads * tc.headDim * batch * kvBytesPerElem;

  if (bytesPerToken <= 0) return tc.maxContextLength;
  const maxTokens = Math.floor((availableMemoryForKvGiB * GIB_BYTES) / bytesPerToken);
  const rounded = Math.floor(maxTokens / 512) * 512;
  return Math.max(0, Math.min(tc.maxContextLength, rounded));
}

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
