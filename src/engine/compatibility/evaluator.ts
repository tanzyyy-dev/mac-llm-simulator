import type { AIModelSpec, CompatibilityStatus, MacFamily } from '@/schemas';
import type {
  MemoryBreakdown,
  ModelPerformanceMetrics,
  SimulationThresholds,
  WorkloadMemorySummary,
} from '@/types';

const STATUS_SEVERITY: Record<CompatibilityStatus, number> = {
  comfortable: 0,
  runnable: 1,
  tight: 2,
  constrained: 3,
  unverified: 4,
  unsupported: 5,
  insufficient_memory: 6,
};

export function worstStatus(statuses: CompatibilityStatus[]): CompatibilityStatus {
  if (statuses.length === 0) return 'comfortable';
  let worst: CompatibilityStatus = 'comfortable';
  for (const s of statuses) {
    if (STATUS_SEVERITY[s] > STATUS_SEVERITY[worst]) {
      worst = s;
    }
  }
  return worst;
}

export function isRunnableStatus(status: CompatibilityStatus): boolean {
  return status === 'comfortable' || status === 'runnable' || status === 'tight' || status === 'constrained';
}

export function evaluateModelCompatibility(args: {
  model: AIModelSpec;
  memory: MemoryBreakdown;
  performance: ModelPerformanceMetrics;
  workloadMemory: WorkloadMemorySummary;
  macFamily: MacFamily;
  thresholds: SimulationThresholds;
  requiresWiredLimitOverride: boolean;
}): { status: CompatibilityStatus; reasons: string[]; reasonsJa: string[] } {
  const {
    model,
    memory,
    performance,
    workloadMemory,
    macFamily,
    thresholds,
    requiresWiredLimitOverride,
  } = args;

  const reasons: string[] = [];
  const reasonsJa: string[] = [];

  if (performance.bottleneck === 'unsupported') {
    reasons.push('Selected backend or quantization is unsupported on Apple Silicon for this model.');
    reasonsJa.push('選択したバックエンドまたは量子化方式はこのモデル・Apple Siliconで非対応です。');
    return { status: 'unsupported', reasons, reasonsJa };
  }

  // Models with unverified Apple Silicon execution/metadata remain Unverified immediately
  if (model.appleSiliconStatus === 'unverified' || performance.bottleneck === 'unverified') {
    reasons.push('Apple Silicon execution and benchmarks are unverified; treating as Unverified.');
    reasonsJa.push('Apple Silicon上での実測・動作検証データが不足しているため未検証（Unverified）と判定しています。');
    return { status: 'unverified', reasons, reasonsJa };
  }

  // Memory capacity & Metal GPU working set check (strictly never treat SSD swap as GPU RAM).
  // Runs BEFORE memory_only_perf_unknown (bottleneck === 'unknown') so verified-geometry giants (e.g. 763B) fail memory honestly!
  const exceedsPhysical = workloadMemory.freeMemoryGiB < 0;
  const exceedsGpuLimit = workloadMemory.totalAiGpuGiB > workloadMemory.gpuWorkingSetLimitGiB;
  const modelExceedsSoloGpu = memory.gpuEligibleGiB > workloadMemory.gpuWorkingSetLimitGiB;

  if (exceedsPhysical || exceedsGpuLimit || modelExceedsSoloGpu) {
    if (exceedsPhysical) {
      reasons.push(
        `Exceeds physical unified memory by ${Math.abs(workloadMemory.freeMemoryGiB).toFixed(1)} GiB (SSD swap is not viable for GPU inference).`,
      );
      reasonsJa.push(
        `物理ユニファイドメモリを ${Math.abs(workloadMemory.freeMemoryGiB).toFixed(1)} GiB 超過しています（SSDスワップでは実用的なGPU推論不可）。`,
      );
    }
    if (exceedsGpuLimit) {
      reasons.push(
        `Exceeds Metal GPU working set ceiling (${workloadMemory.gpuWorkingSetLimitGiB.toFixed(1)} GiB).`,
      );
      reasonsJa.push(
        `Metal GPU推奨ワーキングセット上限（${workloadMemory.gpuWorkingSetLimitGiB.toFixed(1)} GiB）を超過しています。`,
      );
    }
    return { status: 'insufficient_memory', reasons, reasonsJa };
  }

  if (performance.bottleneck === 'unknown') {
    reasons.push(
      `Fits in unified memory (${workloadMemory.freeMemoryGiB.toFixed(1)} GiB free), but Apple Silicon inference speed is Unknown due to insufficient verified benchmarks.`,
    );
    reasonsJa.push(
      `ユニファイドメモリには収まります（空き ${workloadMemory.freeMemoryGiB.toFixed(1)} GiB）が、Apple Silicon実測根拠が不足しているため推論速度は推定不能（Unknown）としています。`,
    );
    return { status: 'unverified', reasons, reasonsJa };
  }

  // Check severe performance constraints (fits in RAM, but too slow / thermally constrained)
  let constrained = false;
  if (
    (model.primaryCategory === 'language' || model.primaryCategory === 'vision_multimodal') &&
    performance.decodeTokSec
  ) {
    if (performance.decodeTokSec.mid < thresholds.llmConstrainedDecodeTokSec) {
      constrained = true;
      reasons.push(
        `Decode speed (${performance.decodeTokSec.mid.toFixed(1)} tok/s) is below ${thresholds.llmConstrainedDecodeTokSec} tok/s interactive threshold.`,
      );
      reasonsJa.push(
        `生成速度（${performance.decodeTokSec.mid.toFixed(1)} tok/s）が対話の快適下限（${thresholds.llmConstrainedDecodeTokSec} tok/s）を下回ります。`,
      );
    }
  } else if (model.primaryCategory === 'image_generation' && performance.secPerImage) {
    if (performance.secPerImage.mid > thresholds.imageConstrainedSec) {
      constrained = true;
      reasons.push(
        `Image generation takes ~${Math.round(performance.secPerImage.mid)}s per image (> ${thresholds.imageConstrainedSec}s).`,
      );
      reasonsJa.push(
        `1枚あたり約${Math.round(performance.secPerImage.mid)}秒かかり、反復制作には制約が大きいです。`,
      );
    }
  } else if (model.primaryCategory === 'video_generation' && performance.videoGenSec) {
    if (performance.videoGenSec.mid > thresholds.videoConstrainedSec) {
      constrained = true;
      reasons.push(
        `Video generation exceeds ${Math.round(thresholds.videoConstrainedSec / 60)} min per clip (~${(performance.videoGenSec.mid / 60).toFixed(1)} min).`,
      );
      reasonsJa.push(
        `動画生成が1クリップあたり約${(performance.videoGenSec.mid / 60).toFixed(1)}分かかり、大きな時間制約があります。`,
      );
    }
    if (!macFamily.hasFan) {
      constrained = true;
      reasons.push('Fanless chassis will throttle significantly during sustained video diffusion.');
      reasonsJa.push('ファンレス筐体では長時間の動画生成でサーマルスロットリングが発生します。');
    }
  } else if (model.primaryCategory === 'music_generation' && performance.musicRtf) {
    if (performance.musicRtf.mid > thresholds.musicConstrainedRtf) {
      constrained = true;
      reasons.push(`Music generation RTF (${performance.musicRtf.mid.toFixed(2)}×) exceeds ${thresholds.musicConstrainedRtf}× threshold.`);
      reasonsJa.push(`音楽生成RTF（${performance.musicRtf.mid.toFixed(2)}×）が高く、生成に長い待ち時間が発生します。`);
    }
  } else if (model.primaryCategory === 'audio_speech' && performance.audioRtf) {
    if (performance.audioRtf.mid > thresholds.audioConstrainedRtf) {
      constrained = true;
      reasons.push(`Audio processing slower than real-time (RTF ${performance.audioRtf.mid.toFixed(2)}×).`);
      reasonsJa.push(`音声処理がリアルタイム速度（RTF 1.0×）を下回ります。`);
    }
  }

  if (constrained) {
    return { status: 'constrained', reasons, reasonsJa };
  }

  // Headroom evaluation
  const freeRatio = workloadMemory.freeMemoryGiB / Math.max(1, workloadMemory.physicalMemoryGiB);
  const gpuHeadroomRatio = workloadMemory.gpuHeadroomGiB / Math.max(1, workloadMemory.gpuWorkingSetLimitGiB);

  if (
    requiresWiredLimitOverride ||
    freeRatio < thresholds.tightHeadroomRatio ||
    gpuHeadroomRatio < thresholds.tightHeadroomRatio
  ) {
    if (requiresWiredLimitOverride) {
      reasons.push('Requires macOS sysctl iogpu.wired_limit_mb override to fit inside GPU working set.');
      reasonsJa.push('GPUワーキングセット収容のため macOS の sysctl iogpu.wired_limit_mb 変更が必要です。');
    } else {
      reasons.push(
        `Low memory headroom (${workloadMemory.freeMemoryGiB.toFixed(1)} GiB free / ${(freeRatio * 100).toFixed(0)}%).`,
      );
      reasonsJa.push(
        `メモリ余力が少ない状態です（空き ${workloadMemory.freeMemoryGiB.toFixed(1)} GiB / ${(freeRatio * 100).toFixed(0)}%）。`,
      );
    }
    return { status: 'tight', reasons, reasonsJa };
  }

  const meetsComfortableSpeed =
    !(model.primaryCategory === 'language' || model.primaryCategory === 'vision_multimodal') ||
    !performance.decodeTokSec ||
    performance.decodeTokSec.mid >= thresholds.llmComfortableDecodeTokSec;

  if (
    (freeRatio >= thresholds.comfortableHeadroomRatio ||
      workloadMemory.freeMemoryGiB >= thresholds.comfortableHeadroomMinGiB) &&
    gpuHeadroomRatio >= 0.14 &&
    meetsComfortableSpeed
  ) {
    reasons.push('Ample unified memory headroom and responsive throughput.');
    reasonsJa.push('ユニファイドメモリに十分な余力があり、快適な処理速度が期待できます。');
    return { status: 'comfortable', reasons, reasonsJa };
  }

  reasons.push('Fits cleanly in unified memory with practical local performance.');
  reasonsJa.push('ユニファイドメモリ内に収まり、実用的なローカル実行が可能です。');
  return { status: 'runnable', reasons, reasonsJa };
}
