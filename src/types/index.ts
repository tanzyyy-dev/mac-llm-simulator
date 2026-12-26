import type {
  AIModelSpec,
  BackendId,
  BenchmarkRecord,
  CompatibilityStatus,
  ConfidenceLevel,
  DatasetMetadata,
  KvCachePrecision,
  MacFamily,
  ModelCategory,
  OperationalMode,
  QuantizationId,
  RecommendationProfile,
  SocSpec,
  WorkloadPreset,
} from '@/schemas';

export type Locale = 'ja' | 'en';
export type Currency = 'JPY' | 'USD';
export type ThemeMode = 'dark' | 'light';
export type UiExperience = 'standard' | 'expert';
export type AppMode = 'build' | 'simulate' | 'race' | 'create' | 'explore' | 'compare' | 'models';
export type WorkspaceView = 'mac3d' | 'memory3d' | 'flow3d' | 'landscape3d' | 'charts2d';

export interface MacConfiguration {
  id: string;
  macFamilyId: string;
  socId: string;
  memoryGiB: number;
  storageGB: number;
  priceUsd: number | null;
  priceJpy: number | null;
  priceConfidence: 'official' | 'estimated' | 'unknown';
  isCurrent: boolean;
  label: string;
  labelJa: string;
}

export interface WorkloadItemParams {
  quantization: QuantizationId;
  backend: BackendId;
  // Language / VLM
  contextLength: number;
  inputTokens: number;
  outputTokens: number;
  batchSize: number;
  kvCachePrecision: KvCachePrecision;
  imageCount: number;
  imageResolution: '512' | '1024' | 'high';
  // Image generation
  imageWidth: number;
  imageHeight: number;
  inferenceSteps: number;
  // Video generation
  videoWidth: number;
  videoHeight: number;
  videoDurationSec: number;
  videoFps: number;
  videoSteps: number;
  // Music generation
  musicDurationSec: number;
  musicSampleRateHz: number;
  // Audio & Speech
  audioDurationSec: number;
  // Embedding & Reranking
  embedInputTokens: number;
  embedDocCount: number;
  embedBatchSize: number;
}

export interface WorkloadItem {
  instanceId: string;
  modelId: string;
  enabled: boolean;
  keepLoadedAfterStep: boolean;
  color: string;
  params: WorkloadItemParams;
}

export interface SystemMemorySettings {
  osMemoryGiB: number;
  residentAppsGiB: number;
  safetyMarginGiB: number;
  overrideWiredLimit: boolean;
  customWiredLimitRatio: number; // e.g., 0.85
}

export interface SimulationThresholds {
  comfortableHeadroomRatio: number; // >= 0.20 (or >= 6 GiB)
  comfortableHeadroomMinGiB: number; // 6 GiB
  tightHeadroomRatio: number; // < 0.08
  llmComfortableDecodeTokSec: number; // >= 20
  llmRunnableDecodeTokSec: number; // >= 8
  llmConstrainedDecodeTokSec: number; // < 5
  imageConstrainedSec: number; // > 90s
  videoConstrainedSec: number; // > 900s
  musicConstrainedRtf: number; // > 2.5
  audioConstrainedRtf: number; // > 1.0
}

export interface NumericRange {
  low: number;
  mid: number;
  high: number;
}

export interface MemoryBreakdown {
  modelWeightsGiB: number;
  kvCacheGiB: number;
  activationsGiB: number;
  intermediateTensorsGiB: number;
  runtimeOverheadGiB: number;
  metalBuffersGiB: number;
  totalModelGiB: number;
  gpuEligibleGiB: number;
  storageFootprintGB: number;
}

export interface ModelPerformanceMetrics {
  category: ModelCategory;
  confidence: ConfidenceLevel;
  benchmarkSourceId?: string;
  benchmarkSourceUrl?: string;
  // Language / VLM
  modelLoadSec?: NumericRange;
  prefillTokSec?: NumericRange;
  decodeTokSec?: NumericRange;
  ttftSec?: NumericRange;
  maxPracticalContext?: number;
  completionSec?: NumericRange;
  // Image
  secPerImage?: NumericRange;
  imagesPerHour?: NumericRange;
  maxPracticalResolution?: string;
  // Video
  videoFrames?: number;
  videoGenSec?: NumericRange;
  maxPracticalFrames?: number;
  maxPracticalVideoRes?: string;
  // Music
  musicGenSec?: NumericRange;
  musicRtf?: NumericRange;
  maxPracticalMusicSec?: number;
  // Audio & Speech
  audioProcessSec?: NumericRange;
  audioRtf?: NumericRange;
  streamingSupport?: 'native' | 'chunked' | 'none';
  // Embedding & Reranking
  embedThroughputTokSec?: NumericRange;
  embedTotalSec?: NumericRange;
  // Unified summary
  estimatedRunSec: NumericRange | null;
  primaryMetricLabel: string;
  primaryMetricLabelJa: string;
  primaryMetricValue: NumericRange | null;
  primaryMetricUnit: string;
  bottleneck: 'memory_capacity' | 'gpu_working_set' | 'memory_bandwidth' | 'gpu_compute' | 'thermal' | 'unverified' | 'unsupported' | 'unknown';
  calculationNotes: string[];
  calculationNotesJa: string[];
}

export interface ModelSimulationResult {
  instanceId: string;
  modelId: string;
  modelName: string;
  category: ModelCategory;
  color: string;
  memory: MemoryBreakdown;
  performance: ModelPerformanceMetrics;
  status: CompatibilityStatus;
  reasons: string[];
  reasonsJa: string[];
}

export interface PipelineStageSnapshot {
  stepIndex: number;
  instanceId: string;
  modelId: string;
  modelName: string;
  loadedModelIds: string[];
  activeGpuGiB: number;
  totalAllocatedGiB: number;
  stageDurationSec: NumericRange | null;
  loadPenaltySec: number;
  keepLoadedAfterStep: boolean;
}

export interface WorkloadMemorySummary {
  physicalMemoryGiB: number;
  gpuWorkingSetLimitGiB: number;
  gpuWorkingSetDefaultRatio: number;
  osMemoryGiB: number;
  residentAppsGiB: number;
  safetyMarginGiB: number;
  modelWeightsGiB: number;
  kvCacheGiB: number;
  activationsGiB: number;
  intermediateTensorsGiB: number;
  runtimeOverheadGiB: number;
  metalBuffersGiB: number;
  totalAiGpuGiB: number;
  totalAllocatedGiB: number;
  freeMemoryGiB: number;
  gpuHeadroomGiB: number;
  shortfallGiB: number;
  storageRequiredGB: number;
  storageFreeGB: number;
}

export interface WorkloadSimulationResult {
  config: MacConfiguration;
  macFamily: MacFamily;
  soc: SocSpec;
  mode: OperationalMode;
  overallStatus: CompatibilityStatus;
  overallConfidence: ConfidenceLevel;
  memory: WorkloadMemorySummary;
  models: ModelSimulationResult[];
  pipelineTimeline: PipelineStageSnapshot[];
  totalWorkloadSec: NumericRange | null;
  normalizedPerformanceScore: number | null; // 0..1000 relative index for workload comparison/Pareto
  primaryBottleneck: string;
  primaryBottleneckJa: string;
  warnings: string[];
  warningsJa: string[];
  requiresWiredLimitOverride: boolean;
}

export interface RecommendationResult {
  profile: RecommendationProfile;
  config: MacConfiguration;
  simulation: WorkloadSimulationResult;
  isParetoOptimal: boolean;
  rationale: string[];
  rationaleJa: string[];
  caveats: string[];
  caveatsJa: string[];
}

export interface LandscapePoint {
  config: MacConfiguration;
  macFamily: MacFamily;
  soc: SocSpec;
  simulation: WorkloadSimulationResult;
  priceUsd: number;
  priceJpy: number;
  performanceValue: number | null;
  headroomGiB: number;
  isParetoOptimal: boolean;
  isRecommendedFor: RecommendationProfile[];
}

export interface LoadedDatasets {
  metadata: DatasetMetadata;
  socs: SocSpec[];
  macs: MacFamily[];
  models: AIModelSpec[];
  benchmarks: BenchmarkRecord[];
  presets: WorkloadPreset[];
}
