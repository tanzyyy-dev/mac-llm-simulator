import { z } from 'zod';

export const ConfidenceLevelSchema = z.enum([
  'measured',
  'interpolated',
  'estimated',
  'unknown',
]);
export type ConfidenceLevel = z.infer<typeof ConfidenceLevelSchema>;

export const DataSourceConfidenceSchema = z.enum([
  'official',
  'measured',
  'interpolated',
  'estimated',
  'unknown',
]);
export type DataSourceConfidence = z.infer<typeof DataSourceConfidenceSchema>;

export const ProvenanceSchema = z.object({
  sourceUrl: z.string().url(),
  sourceName: z.string().min(1),
  retrievedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  measuredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  license: z.string().min(1),
  methodology: z.string().optional(),
  confidence: DataSourceConfidenceSchema,
  notes: z.string().optional(),
});
export type Provenance = z.infer<typeof ProvenanceSchema>;

export const ModelCategorySchema = z.enum([
  'language',
  'vision_multimodal',
  'image_generation',
  'video_generation',
  'music_generation',
  'audio_speech',
  'embedding_reranking',
]);
export type ModelCategory = z.infer<typeof ModelCategorySchema>;

/** Granular 24-use-case capability tags spanning all local AI modalities (Phase 5) */
export const CapabilityTagSchema = z.enum([
  'general_llm',
  'reasoning',
  'coding',
  'agent',
  'translation',
  'vlm',
  'ocr',
  'document_parsing',
  'image_generation',
  'image_editing',
  'image_upscaling',
  'video_generation',
  'video_editing',
  'av_joint_generation',
  'music_generation',
  'sfx_generation',
  'ambient_sound',
  'tts',
  'voice_design',
  'voice_cloning',
  'voice_conversion',
  'asr',
  'source_separation',
  'embedding',
  'reranking',
]);
export type CapabilityTag = z.infer<typeof CapabilityTagSchema>;

/** Explicit 6-state Apple Silicon execution compatibility (decoupled from catalog registration) */
export const AppleSiliconCompatibilityTierSchema = z.enum([
  'verified',
  'supported',
  'community_port',
  'experimental',
  'unsupported',
  'unknown',
]);
export type AppleSiliconCompatibilityTier = z.infer<typeof AppleSiliconCompatibilityTierSchema>;

export const SimulationSupportTierSchema = z.enum([
  'full_measured',
  'full_estimated',
  'memory_only_perf_unknown',
  'unverified_metadata_only',
]);
export type SimulationSupportTier = z.infer<typeof SimulationSupportTierSchema>;

export const QuantizationIdSchema = z.enum([
  'fp16',
  'bf16',
  'fp8',
  'q8_0',
  'mlx_8bit',
  'q6_k',
  'q5_k_m',
  'q4_k_m',
  'mlx_4bit',
  'q3_k_m',
  'iq2_xxs',
  'int4_awq',
]);
export type QuantizationId = z.infer<typeof QuantizationIdSchema>;

export const KvCachePrecisionSchema = z.enum(['fp16', 'q8_0', 'q4_0']);
export type KvCachePrecision = z.infer<typeof KvCachePrecisionSchema>;

export const BackendIdSchema = z.enum([
  'mlx',
  'mflux',
  'mlx_audio',
  'llama_cpp',
  'ollama',
  'mlc_llm',
  'pytorch_mps',
  'core_ml',
  'onnx_runtime',
]);
export type BackendId = z.infer<typeof BackendIdSchema>;

export const OperationalModeSchema = z.enum([
  'sequential',
  'resident',
  'concurrent',
  'pipeline',
]);
export type OperationalMode = z.infer<typeof OperationalModeSchema>;

export const CompatibilityStatusSchema = z.enum([
  'comfortable',
  'runnable',
  'tight',
  'constrained',
  'insufficient_memory',
  'unsupported',
  'unverified',
]);
export type CompatibilityStatus = z.infer<typeof CompatibilityStatusSchema>;

export const RecommendationProfileSchema = z.enum([
  'minimum_cost',
  'best_value',
  'balanced',
  'performance',
  'headroom',
  'portable',
  'desktop',
]);
export type RecommendationProfile = z.infer<typeof RecommendationProfileSchema>;
