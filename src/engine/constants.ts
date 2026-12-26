import type {
  AIModelSpec,
  BackendId,
  KvCachePrecision,
  QuantizationId,
} from '@/schemas';
import type {
  SimulationThresholds,
  SystemMemorySettings,
  WorkloadItemParams,
} from '@/types';

export interface QuantizationSpec {
  id: QuantizationId;
  label: string;
  effectiveBpw: number;
  metadataOverheadRatio: number;
  computeSpeedFactor: number; // relative throughput adjustment vs 4-bit
  qualityTier: 'full' | 'high' | 'balanced' | 'compact' | 'extreme';
}

export const QUANTIZATION_SPECS: Record<QuantizationId, QuantizationSpec> = {
  fp16: {
    id: 'fp16',
    label: 'FP16',
    effectiveBpw: 16.0,
    metadataOverheadRatio: 0.0,
    computeSpeedFactor: 0.92,
    qualityTier: 'full',
  },
  bf16: {
    id: 'bf16',
    label: 'BF16',
    effectiveBpw: 16.0,
    metadataOverheadRatio: 0.0,
    computeSpeedFactor: 0.92,
    qualityTier: 'full',
  },
  fp8: {
    id: 'fp8',
    label: 'FP8',
    effectiveBpw: 8.15,
    metadataOverheadRatio: 0.02,
    computeSpeedFactor: 0.98,
    qualityTier: 'high',
  },
  q8_0: {
    id: 'q8_0',
    label: 'GGUF Q8_0',
    effectiveBpw: 8.5,
    metadataOverheadRatio: 0.0625,
    computeSpeedFactor: 0.96,
    qualityTier: 'high',
  },
  mlx_8bit: {
    id: 'mlx_8bit',
    label: 'MLX 8-bit',
    effectiveBpw: 8.5,
    metadataOverheadRatio: 0.0625,
    computeSpeedFactor: 1.0,
    qualityTier: 'high',
  },
  q6_k: {
    id: 'q6_k',
    label: 'GGUF Q6_K',
    effectiveBpw: 6.56,
    metadataOverheadRatio: 0.09,
    computeSpeedFactor: 0.95,
    qualityTier: 'high',
  },
  q5_k_m: {
    id: 'q5_k_m',
    label: 'GGUF Q5_K_M',
    effectiveBpw: 5.68,
    metadataOverheadRatio: 0.12,
    computeSpeedFactor: 0.97,
    qualityTier: 'balanced',
  },
  q4_k_m: {
    id: 'q4_k_m',
    label: 'GGUF Q4_K_M',
    effectiveBpw: 4.85,
    metadataOverheadRatio: 0.14,
    computeSpeedFactor: 1.0,
    qualityTier: 'balanced',
  },
  mlx_4bit: {
    id: 'mlx_4bit',
    label: 'MLX 4-bit',
    effectiveBpw: 4.5,
    metadataOverheadRatio: 0.125,
    computeSpeedFactor: 1.05,
    qualityTier: 'balanced',
  },
  int4_awq: {
    id: 'int4_awq',
    label: 'INT4 AWQ',
    effectiveBpw: 4.55,
    metadataOverheadRatio: 0.13,
    computeSpeedFactor: 0.98,
    qualityTier: 'balanced',
  },
  q3_k_m: {
    id: 'q3_k_m',
    label: 'GGUF Q3_K_M',
    effectiveBpw: 3.9,
    metadataOverheadRatio: 0.18,
    computeSpeedFactor: 0.95,
    qualityTier: 'compact',
  },
  iq2_xxs: {
    id: 'iq2_xxs',
    label: 'GGUF IQ2_XXS',
    effectiveBpw: 2.18,
    metadataOverheadRatio: 0.22,
    computeSpeedFactor: 0.88,
    qualityTier: 'extreme',
  },
};

export const KV_CACHE_BYTES_PER_ELEM: Record<KvCachePrecision, number> = {
  fp16: 2.0,
  q8_0: 1.06,
  q4_0: 0.56,
};

export interface BackendProfile {
  id: BackendId;
  label: string;
  decodeEfficiency: number; // fraction of theoretical memory bandwidth realized
  prefillEfficiency: number; // fraction of theoretical GPU FP16 compute realized
  imageComputeEfficiency: number;
  baseRuntimeGiB: number;
  metalBufferRatio: number;
  usesNeuralEngine: boolean;
}

export const BACKEND_PROFILES: Record<BackendId, BackendProfile> = {
  mlx: {
    id: 'mlx',
    label: 'Apple MLX',
    decodeEfficiency: 0.82,
    prefillEfficiency: 0.68,
    imageComputeEfficiency: 1.0,
    baseRuntimeGiB: 0.45,
    metalBufferRatio: 0.045,
    usesNeuralEngine: false,
  },
  mflux: {
    id: 'mflux',
    label: 'MFLUX (Native MLX Diffusion)',
    decodeEfficiency: 0.8,
    prefillEfficiency: 0.7,
    imageComputeEfficiency: 1.06,
    baseRuntimeGiB: 0.42,
    metalBufferRatio: 0.048,
    usesNeuralEngine: false,
  },
  mlx_audio: {
    id: 'mlx_audio',
    label: 'MLX-Audio (Native MLX Speech/Audio)',
    decodeEfficiency: 0.82,
    prefillEfficiency: 0.68,
    imageComputeEfficiency: 1.02,
    baseRuntimeGiB: 0.38,
    metalBufferRatio: 0.045,
    usesNeuralEngine: false,
  },
  llama_cpp: {
    id: 'llama_cpp',
    label: 'llama.cpp (Metal)',
    decodeEfficiency: 0.74,
    prefillEfficiency: 0.60,
    imageComputeEfficiency: 0.9,
    baseRuntimeGiB: 0.35,
    metalBufferRatio: 0.055,
    usesNeuralEngine: false,
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama',
    decodeEfficiency: 0.70,
    prefillEfficiency: 0.56,
    imageComputeEfficiency: 0.85,
    baseRuntimeGiB: 0.55,
    metalBufferRatio: 0.065,
    usesNeuralEngine: false,
  },
  mlc_llm: {
    id: 'mlc_llm',
    label: 'MLC LLM',
    decodeEfficiency: 0.75,
    prefillEfficiency: 0.62,
    imageComputeEfficiency: 0.9,
    baseRuntimeGiB: 0.45,
    metalBufferRatio: 0.055,
    usesNeuralEngine: false,
  },
  pytorch_mps: {
    id: 'pytorch_mps',
    label: 'PyTorch MPS',
    decodeEfficiency: 0.48,
    prefillEfficiency: 0.44,
    imageComputeEfficiency: 0.66,
    baseRuntimeGiB: 1.15,
    metalBufferRatio: 0.095,
    usesNeuralEngine: false,
  },
  core_ml: {
    id: 'core_ml',
    label: 'Core ML (GPU/ANE)',
    decodeEfficiency: 0.72,
    prefillEfficiency: 0.70,
    imageComputeEfficiency: 1.08,
    baseRuntimeGiB: 0.40,
    metalBufferRatio: 0.045,
    usesNeuralEngine: true,
  },
  onnx_runtime: {
    id: 'onnx_runtime',
    label: 'ONNX Runtime',
    decodeEfficiency: 0.58,
    prefillEfficiency: 0.52,
    imageComputeEfficiency: 0.75,
    baseRuntimeGiB: 0.45,
    metalBufferRatio: 0.05,
    usesNeuralEngine: false,
  },
};

export const DEFAULT_SYSTEM_MEMORY: SystemMemorySettings = {
  osMemoryGiB: 4.5,
  residentAppsGiB: 3.5,
  safetyMarginGiB: 1.5,
  overrideWiredLimit: false,
  customWiredLimitRatio: 0.85,
};

export const DEFAULT_THRESHOLDS: SimulationThresholds = {
  comfortableHeadroomRatio: 0.2,
  comfortableHeadroomMinGiB: 6.0,
  tightHeadroomRatio: 0.08,
  llmComfortableDecodeTokSec: 20,
  llmRunnableDecodeTokSec: 8,
  llmConstrainedDecodeTokSec: 5,
  imageConstrainedSec: 90,
  videoConstrainedSec: 900,
  musicConstrainedRtf: 2.5,
  audioConstrainedRtf: 1.0,
};

export const WORKLOAD_MODEL_COLORS = [
  '#3B82F6', // Electric Blue
  '#06B6D4', // Telemetry Cyan
  '#8B5CF6', // Neural Violet
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#EC4899', // Rose Pink
  '#14B8A6', // Teal
  '#6366F1', // Indigo
];

export function createDefaultWorkloadParams(model: AIModelSpec): WorkloadItemParams {
  return {
    quantization: model.defaultQuantization,
    backend: model.defaultBackend,
    contextLength: model.transformerConfig?.defaultContextLength ?? 8192,
    inputTokens: 1024,
    outputTokens: 512,
    batchSize: 1,
    kvCachePrecision: 'fp16',
    imageCount: model.primaryCategory === 'vision_multimodal' ? 2 : 0,
    imageResolution: '1024',
    imageWidth: model.imageConfig?.defaultWidth ?? 1024,
    imageHeight: model.imageConfig?.defaultHeight ?? 1024,
    inferenceSteps: model.imageConfig?.defaultSteps ?? 20,
    videoWidth: model.videoConfig?.defaultWidth ?? 768,
    videoHeight: model.videoConfig?.defaultHeight ?? 512,
    videoDurationSec: model.videoConfig?.defaultDurationSec ?? 4,
    videoFps: model.videoConfig?.defaultFps ?? 24,
    videoSteps: model.videoConfig?.defaultSteps ?? 30,
    musicDurationSec: model.musicConfig?.defaultDurationSec ?? 60,
    musicSampleRateHz: model.musicConfig?.defaultSampleRateHz ?? 48000,
    audioDurationSec: model.audioConfig?.defaultDurationSec ?? 60,
    embedInputTokens: model.embeddingConfig?.defaultInputTokens ?? 512,
    embedDocCount: model.embeddingConfig?.defaultDocCount ?? 500,
    embedBatchSize: model.embeddingConfig?.defaultBatchSize ?? 16,
  };
}
