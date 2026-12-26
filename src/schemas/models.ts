import { z } from 'zod';
import {
  AppleSiliconCompatibilityTierSchema,
  BackendIdSchema,
  CapabilityTagSchema,
  ModelCategorySchema,
  OperationalModeSchema,
  ProvenanceSchema,
  QuantizationIdSchema,
  SimulationSupportTierSchema,
} from './common';

export const ModelArchitectureTypeSchema = z.enum([
  'dense_transformer',
  'moe_transformer',
  'moe_mla_transformer',
  'hybrid_linear_moe_transformer',
  'vlm_transformer',
  'ocr_vlm',
  'dit_image',
  'unet_image',
  'diffusion_upscaler',
  'dit_video',
  'omni_av_dit',
  'flow_music',
  'staged_music_lm_dit',
  'dit_sfx',
  'autoregressive_music',
  'asr_encoder_decoder',
  'tts_lightweight',
  'rf_dit_tts',
  'voice_conversion',
  'audio_source_separation',
  'dense_embedding',
  'cross_encoder_reranker',
]);
export type ModelArchitectureType = z.infer<typeof ModelArchitectureTypeSchema>;

export const TransformerConfigSchema = z.object({
  numHiddenLayers: z.number().int().positive(),
  /** For hybrid linear/sparse architectures (e.g. Qwen4 Gated DeltaNet), number of full KV attention layers */
  fullAttentionLayers: z.number().int().positive().optional(),
  hiddenSize: z.number().int().positive(),
  numAttentionHeads: z.number().int().positive(),
  numKeyValueHeads: z.number().int().positive(),
  headDim: z.number().int().positive(),
  maxContextLength: z.number().int().positive(),
  defaultContextLength: z.number().int().positive(),
  isMLA: z.boolean().default(false),
  kvLoraRank: z.number().int().positive().optional(),
  qkRopeHeadDim: z.number().int().positive().optional(),
  visionTokensPerImage: z.number().int().positive().optional(),
});

export const ImageGenConfigSchema = z.object({
  subtype: z.enum(['generation', 'editing', 'upscaling']).default('generation'),
  defaultWidth: z.number().int().positive(),
  defaultHeight: z.number().int().positive(),
  defaultSteps: z.number().int().positive(),
  minResolution: z.number().int().positive(),
  maxResolution: z.number().int().positive(),
  baseSecAt500GBs1024PerStep: z.number().positive(),
  activationBaseGiBAt1024: z.number().positive(),
});

export const VideoGenConfigSchema = z.object({
  supportsAudio: z.boolean().default(false),
  isComputeBound: z.boolean().default(false),
  defaultWidth: z.number().int().positive(),
  defaultHeight: z.number().int().positive(),
  defaultDurationSec: z.number().positive(),
  defaultFps: z.number().int().positive(),
  defaultSteps: z.number().int().positive(),
  maxPracticalFramesRef: z.number().int().positive(),
  baseSecAt500GBs480p81fPerStep: z.number().positive(),
  activationBaseGiBAt480p81f: z.number().positive(),
});

export const MusicGenConfigSchema = z.object({
  subtype: z.enum(['music', 'sfx', 'ambient']).default('music'),
  defaultDurationSec: z.number().positive(),
  defaultSampleRateHz: z.number().int().positive(),
  maxDurationSec: z.number().positive(),
  baseRtfAt500GBs: z.number().positive(),
  activationBaseGiB: z.number().positive(),
});

export const AudioSpeechConfigSchema = z.object({
  subtype: z.enum(['asr', 'tts', 'voice_conversion', 'source_separation']),
  defaultDurationSec: z.number().positive(),
  supportsStreaming: z.boolean(),
  streamingMode: z.enum(['native', 'chunked', 'none']),
  baseRtfAt500GBs: z.number().positive(),
  activationBaseGiB: z.number().positive(),
});

export const ComponentEntrySchema = z.object({
  name: z.string().min(1),
  role: z.enum([
    'backbone',
    'text_encoder',
    'vision_encoder',
    'video_vae',
    'audio_vae',
    'audio_codec',
    'drafter',
    'watermark',
    'adaln_cache',
  ]),
  diskSizeGB: z.number().nonnegative(),
  residentAtPeak: z.boolean(),
  notes: z.string().optional(),
});

export const ModelComponentProfileSchema = z.object({
  loadingStrategy: z.enum(['monolithic', 'staged_offload', 'resident_multi']),
  /** Exact verified on-disk footprint (decimal GB) per quantization when known */
  diskSizeGBByQuant: z.record(z.string(), z.number().positive()).optional(),
  /** Exact peak resident model weights (binary GiB) during generation when staged/precomputed */
  residentPeakWeightsGiBByQuant: z.record(z.string(), z.number().positive()).optional(),
  /** Effective resident DiT params (B) when projections like AdaLN are precomputed and dropped */
  residentDiTParamsB: z.number().positive().optional(),
  components: z.array(ComponentEntrySchema).min(1),
  notes: z.string().optional(),
});

export const PriorityEvaluationSchema = z.object({
  compatibility: z.number().min(0).max(25).nullable(),
  practicality: z.number().min(0).max(20).nullable(),
  community: z.number().min(0).max(15).nullable(),
  freshness: z.number().min(0).max(15).nullable(),
  efficiency: z.number().min(0).max(10).nullable(),
  japaneseUtility: z.number().min(0).max(10).nullable(),
  documentation: z.number().min(0).max(5).nullable(),
  overrideReason: z.string().optional(),
  rationale: z.string().min(1),
});

export const EmbeddingConfigSchema = z.object({
  subtype: z.enum(['embedding', 'reranking']),
  embeddingDim: z.number().int().positive().nullable(),
  maxInputTokens: z.number().int().positive(),
  defaultInputTokens: z.number().int().positive(),
  defaultBatchSize: z.number().int().positive(),
  defaultDocCount: z.number().int().positive(),
  baseTokSecAt500GBs: z.number().positive(),
  activationBaseGiB: z.number().positive(),
});

export const AIModelSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  shortName: z.string().min(1),
  modelFamily: z.string().min(1).optional(),
  developer: z.string().min(1),
  releaseDate: z.string().regex(/^\d{4}-\d{2}$/),
  deploymentType: z.enum(['local', 'cloud_only']).default('local'),
  primaryCategory: ModelCategorySchema,
  categories: z.array(ModelCategorySchema).min(1),
  capabilityTags: z.array(CapabilityTagSchema).optional(),
  tasks: z.array(z.string().min(1)).min(1),
  architectureType: ModelArchitectureTypeSchema,
  isMoE: z.boolean(),
  totalParamsB: z.number().positive(),
  activeParamsB: z.number().positive(),
  auxiliaryWeightsGiBFp16: z.number().nonnegative().default(0),
  componentProfile: ModelComponentProfileSchema.optional(),
  transformerConfig: TransformerConfigSchema.optional(),
  imageConfig: ImageGenConfigSchema.optional(),
  videoConfig: VideoGenConfigSchema.optional(),
  musicConfig: MusicGenConfigSchema.optional(),
  audioConfig: AudioSpeechConfigSchema.optional(),
  embeddingConfig: EmbeddingConfigSchema.optional(),
  supportedQuantizations: z.array(QuantizationIdSchema).min(1),
  defaultQuantization: QuantizationIdSchema,
  supportedBackends: z.array(BackendIdSchema).min(1),
  defaultBackend: BackendIdSchema,
  appleSiliconStatus: z.enum(['verified', 'partial', 'unverified', 'unsupported']),
  /** Granular 6-state compatibility tier separating catalog registration from verified execution */
  compatibilityStatus: AppleSiliconCompatibilityTierSchema.optional(),
  /** Distinguishes measured / estimated / memory-only-unknown / metadata-only simulation coverage */
  simulationSupport: SimulationSupportTierSchema.optional(),
  runtimeCompatibility: z.record(z.string(), AppleSiliconCompatibilityTierSchema).optional(),
  priorityEvaluation: PriorityEvaluationSchema.optional(),
  appleSiliconNotes: z.string().min(1),
  appleSiliconNotesJa: z.string().min(1),
  description: z.string().min(1),
  descriptionJa: z.string().min(1),
  huggingfaceRepo: z.string().optional(),
  license: z.string().min(1),
  provenance: ProvenanceSchema,
});
export type AIModelSpec = z.infer<typeof AIModelSchema>;

export const ModelCatalogSchema = z.object({
  schemaVersion: z.string(),
  updatedAt: z.string(),
  models: z.array(AIModelSchema).min(1),
});

export const BenchmarkRecordSchema = z.object({
  id: z.string().min(1),
  modelId: z.string().min(1),
  socId: z.string().min(1),
  backend: BackendIdSchema,
  quantization: QuantizationIdSchema,
  contextLength: z.number().int().positive().optional(),
  resolution: z.string().optional(),
  steps: z.number().int().positive().optional(),
  durationSec: z.number().positive().optional(),
  metrics: z.object({
    prefillTokSec: z.number().positive().optional(),
    decodeTokSec: z.number().positive().optional(),
    generationSeconds: z.number().positive().optional(),
    rtf: z.number().positive().optional(),
    throughputTokSec: z.number().positive().optional(),
    memoryPeakGiB: z.number().positive().optional(),
  }),
  provenance: ProvenanceSchema,
});
export type BenchmarkRecord = z.infer<typeof BenchmarkRecordSchema>;

export const BenchmarkCatalogSchema = z.object({
  schemaVersion: z.string(),
  updatedAt: z.string(),
  benchmarks: z.array(BenchmarkRecordSchema),
});

export const PresetItemSchema = z.object({
  modelId: z.string().min(1),
  quantization: QuantizationIdSchema.optional(),
  backend: BackendIdSchema.optional(),
  contextLength: z.number().int().positive().optional(),
  keepLoadedAfterStep: z.boolean().optional(),
  stageLabel: z.string().optional(),
  stageLabelJa: z.string().optional(),
});

export const WorkloadPresetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  nameJa: z.string().min(1),
  description: z.string().min(1),
  descriptionJa: z.string().min(1),
  category: z.string().min(1),
  mode: OperationalModeSchema,
  items: z.array(PresetItemSchema).min(1),
});
export type WorkloadPreset = z.infer<typeof WorkloadPresetSchema>;

export const PresetCatalogSchema = z.object({
  schemaVersion: z.string(),
  updatedAt: z.string(),
  presets: z.array(WorkloadPresetSchema).min(1),
});

export const MetadataSchema = z.object({
  schemaVersion: z.string(),
  lastUpdatedAt: z.string(),
  jpyPerUsdReference: z.number().positive(),
  disclaimer: z.string(),
  disclaimerJa: z.string(),
  sources: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      url: z.string().url(),
      license: z.string(),
      scope: z.string(),
      retrievedAt: z.string(),
    }),
  ),
});
export type DatasetMetadata = z.infer<typeof MetadataSchema>;
