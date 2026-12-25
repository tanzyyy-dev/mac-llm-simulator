import type { SimulationTimeline } from '@/sim';
import type {
  VideoExtractedEvent,
  VideoSceneSegment,
  VideoStoryboard,
  VideoTemplateId,
} from './types';

interface SceneBlueprint {
  kind: VideoSceneSegment['kind'];
  weight: number;
  title: string;
  titleJa: string;
  caption: string;
  captionJa: string;
  cameraPreset: VideoSceneSegment['cameraPreset'];
}

const TEMPLATE_BLUEPRINTS: Record<VideoTemplateId, SceneBlueprint[]> = {
  hardware_race: [
    {
      kind: 'intro',
      weight: 0.1,
      title: 'Apple Silicon Local AI Showdown',
      titleJa: 'Apple Silicon ローカルAI 性能対決',
      caption: 'Two real Apple BTO Macs · Identical AI workload · Synchronized clock',
      captionJa: 'Apple正規BTO構成 2台で同一AIワークロードを同時実行',
      cameraPreset: 'hero_orbit',
    },
    {
      kind: 'specs',
      weight: 0.1,
      title: 'Hardware & Unified Memory Specs',
      titleJa: 'ハードウェア・メモリ・価格スペック',
      caption: 'Comparing SoC bandwidth, unified memory capacity, cooling & official pricing',
      captionJa: 'SoC帯域幅・ユニファイドメモリ容量・冷却方式・公式価格の比較',
      cameraPreset: 'specs_side',
    },
    {
      kind: 'workload',
      weight: 0.1,
      title: 'Shared AI Workload & Agent Task',
      titleJa: '共通AIモデル・タスク条件',
      caption: 'Identical quantization, backend, prompt, and output length',
      captionJa: '同一モデル・同一量子化・同一プロンプト・同一開始時刻で検証',
      cameraPreset: 'work_push',
    },
    {
      kind: 'live_exec',
      weight: 0.37,
      title: 'Live Synchronized Execution',
      titleJa: '同期リアルタイム実行比較',
      caption: 'Equal time-scale applied to both Macs — observing streaming & progress',
      captionJa: '両機種に同一時間倍率を適用し、文字生成速度と進捗差を可視化',
      cameraPreset: 'race_wide',
    },
    {
      kind: 'telemetry',
      weight: 0.16,
      title: 'Memory, Thermal, Fan & Power Telemetry',
      titleJa: 'メモリ・熱・冷却ファン・消費電力比較',
      caption: 'Tracking unified memory headroom, swap activity & conceptual thermal behavior',
      captionJa: 'メモリ余力・スワップ・概念熱モデル・ファン回転・推定消費電力の推移',
      cameraPreset: 'thermal_close',
    },
    {
      kind: 'verdict',
      weight: 0.1,
      title: 'Final Result & Value Verdict',
      titleJa: '最終結果・完了時間と費用対性能',
      caption: 'Task completion time, memory safety margin, and cost efficiency',
      captionJa: 'タスク完了時間・メモリ余力・価格差に対する性能インパクト',
      cameraPreset: 'verdict_sweep',
    },
    {
      kind: 'outro',
      weight: 0.07,
      title: 'Silicon Lab — Interactive Simulator',
      titleJa: 'Silicon Lab — ローカルAIハードウェアシミュレーター',
      caption: 'Simulated performance based on verified specs & physical models',
      captionJa: '公開仕様と物理モデルに基づくシミュレーション結果です',
      cameraPreset: 'outro_pull',
    },
  ],
  memory_stress: [
    {
      kind: 'intro',
      weight: 0.1,
      title: 'Unified Memory Stress Test',
      titleJa: 'ユニファイドメモリ極限負荷テスト',
      caption: 'How growing context & KV cache push unified memory to its limit',
      captionJa: 'コンテキスト拡大によるKVキャッシュ膨張とメモリ限界の可視化',
      cameraPreset: 'hero_orbit',
    },
    {
      kind: 'specs',
      weight: 0.12,
      title: 'Physical RAM vs Metal GPU Limit',
      titleJa: '物理メモリ容量と Metal GPU 上限',
      caption: 'macOS reserves kernel memory; GPU working set defines the real wall',
      captionJa: '物理メモリ全体ではなく Metal 推奨ワーキングセット上限が実行境界になります',
      cameraPreset: 'specs_side',
    },
    {
      kind: 'live_exec',
      weight: 0.44,
      title: 'Context Ramp: 8K → 64K Tokens',
      titleJa: 'コンテキスト連続拡大（8K → 64K）',
      caption: 'Watch KV cache growth, macOS compression, SSD swap & OOM threshold',
      captionJa: 'KVキャッシュ増加・メモリ圧縮・SSDスワップ・OOM発生瞬間を観測',
      cameraPreset: 'race_wide',
    },
    {
      kind: 'telemetry',
      weight: 0.16,
      title: 'Memory Pressure & Swap Breakdown',
      titleJa: 'メモリプレッシャー・スワップ詳細解析',
      caption: 'SSD swap cannot indefinitely replace unified GPU memory',
      captionJa: 'SSDスワップはGPUメモリの代替にはならず、速度低下や割り当て失敗を招きます',
      cameraPreset: 'thermal_close',
    },
    {
      kind: 'verdict',
      weight: 0.11,
      title: 'Memory Capacity Recommendation',
      titleJa: 'メモリ容量選択の結論',
      caption: 'Unified memory cannot be upgraded after purchase (factory BTO)',
      captionJa: 'Apple Siliconのメモリは購入後に増設できないため、余力設計が重要です',
      cameraPreset: 'verdict_sweep',
    },
    {
      kind: 'outro',
      weight: 0.07,
      title: 'Silicon Lab — Memory Physics',
      titleJa: 'Silicon Lab — メモリ余力シミュレーター',
      caption: 'Simulated unified memory model — verify your workload before buying',
      captionJa: '購入前に自身のAIワークロードのメモリ要件を検証できます',
      cameraPreset: 'outro_pull',
    },
  ],
  thermal_endurance: [
    {
      kind: 'intro',
      weight: 0.1,
      title: 'Thermal Endurance · Passive vs Active',
      titleJa: '長時間熱耐久比較：ファンレス vs アクティブ冷却',
      caption: 'Conceptual RC thermal & cooling comparison under sustained AI load',
      captionJa: '長時間AI負荷における概念熱モデルと冷却方式の違いを可視化',
      cameraPreset: 'hero_orbit',
    },
    {
      kind: 'specs',
      weight: 0.12,
      title: 'Cooling Architecture Comparison',
      titleJa: '冷却構造・熱容量の違い',
      caption: 'Fanless silent chassis vs active blower airflow',
      captionJa: '静音ファンレス筐体とアクティブ冷却ファン搭載機の放熱特性',
      cameraPreset: 'specs_side',
    },
    {
      kind: 'live_exec',
      weight: 0.42,
      title: 'Sustained Inference Thermal Curve',
      titleJa: '連続推論時の温度・ファン回転推移',
      caption: 'Conceptual die heat buildup, fan ramp & sustained throughput stability',
      captionJa: '時間経過に伴う概念温度・ファン回転数・持続性能の変化',
      cameraPreset: 'thermal_close',
    },
    {
      kind: 'telemetry',
      weight: 0.18,
      title: 'Power, Energy & Acoustic Profile',
      titleJa: '推定消費電力・積算電力量・冷却音',
      caption: 'Procedural fan acoustics (fanless stays 0 RPM silent)',
      captionJa: '疑似ファン音は概念合成（ファンレス機は常に0 RPM・無音）',
      cameraPreset: 'race_wide',
    },
    {
      kind: 'verdict',
      weight: 0.11,
      title: 'Endurance Summary',
      titleJa: '長時間運用まとめ',
      caption: 'Active cooling protects throughput on extended coding & generation jobs',
      captionJa: '長時間の生成・エージェント運用ではアクティブ冷却が有利になります',
      cameraPreset: 'verdict_sweep',
    },
    {
      kind: 'outro',
      weight: 0.07,
      title: 'Silicon Lab — Thermal Model',
      titleJa: 'Silicon Lab — 概念熱シミュレーター',
      caption: 'Conceptual thermal model — not a physical thermocouple measurement',
      captionJa: '※ 温度・ファン音は概念モデルによるシミュレーションです',
      cameraPreset: 'outro_pull',
    },
  ],
  local_ai_agent: [
    {
      kind: 'intro',
      weight: 0.1,
      title: 'Local Coding Agent on Apple Silicon',
      titleJa: 'Mac上で動くローカルAIコーディングエージェント',
      caption: 'Private repository scan, code generation, test execution & bug fix — 100% offline',
      captionJa: 'リポジトリ調査・コード生成・テスト実行・エラー修正を完全ローカルで再現',
      cameraPreset: 'hero_orbit',
    },
    {
      kind: 'workload',
      weight: 0.12,
      title: 'Agent Model & Hardware Setup',
      titleJa: '使用モデルと仮想Mac構成',
      caption: 'Separating LLM inference speed from local CPU/SSD tool runtime',
      captionJa: 'LLM推論時間とローカルツール実行時間（CPU/SSD）を分離してシミュレーション',
      cameraPreset: 'specs_side',
    },
    {
      kind: 'live_exec',
      weight: 0.48,
      title: '10-Stage Autonomous Agent Execution',
      titleJa: '10工程エージェント自律実行',
      caption: 'Live simulated token streaming, patch diffs, test failure detection & fix',
      captionJa: 'トークン生成・コード差分・テスト失敗検知・修正・再テストまでを一貫再現',
      cameraPreset: 'work_push',
    },
    {
      kind: 'telemetry',
      weight: 0.13,
      title: 'Context Growth & Hardware Load',
      titleJa: 'コンテキスト増加とハードウェア負荷',
      caption: 'GPU bandwidth, KV cache expansion & energy consumption',
      captionJa: 'GPUメモリ帯域・KVキャッシュ推移・推定消費電力量の記録',
      cameraPreset: 'thermal_close',
    },
    {
      kind: 'verdict',
      weight: 0.1,
      title: 'Agent Completion Summary',
      titleJa: 'エージェント完了サマリー',
      caption: 'End-to-end wall-clock duration, TTFT, and average decode speed',
      captionJa: '総完了時間・TTFT・平均生成速度・ピークメモリ使用量',
      cameraPreset: 'verdict_sweep',
    },
    {
      kind: 'outro',
      weight: 0.07,
      title: 'Silicon Lab — Local Agent Studio',
      titleJa: 'Silicon Lab — ローカルAIエージェント体験',
      caption: 'Simulated coding agent telemetry — zero cloud APIs required',
      captionJa: 'クラウドAPI不要のローカルAI体験をブラウザ内でシミュレーション',
      cameraPreset: 'outro_pull',
    },
  ],
  cinematic_comparison: [
    {
      kind: 'intro',
      weight: 0.16,
      title: 'Apple Silicon · Hardware Showcase',
      titleJa: 'Apple Silicon ハードウェア構成比較',
      caption: 'Precision hardware rendering, real official BTO specs & AI throughput',
      captionJa: '3Dハードウェア造形と正規BTOスペック・ローカルAI性能の比較',
      cameraPreset: 'hero_orbit',
    },
    {
      kind: 'specs',
      weight: 0.22,
      title: 'Architecture, Memory & Pricing',
      titleJa: 'チップ・ユニファイドメモリ・価格',
      caption: 'Memory bandwidth & unified RAM headroom side by side',
      captionJa: 'メモリ帯域幅・ユニファイドメモリ余力・公式価格の対比',
      cameraPreset: 'specs_side',
    },
    {
      kind: 'live_exec',
      weight: 0.26,
      title: 'Real-World AI Throughput Preview',
      titleJa: '実ワークロード推定性能プレビュー',
      caption: 'Synchronized execution comparison across identical model settings',
      captionJa: '同一モデル・同一条件での実行スピード比較',
      cameraPreset: 'race_wide',
    },
    {
      kind: 'verdict',
      weight: 0.26,
      title: 'Performance per Cost & Headroom Verdict',
      titleJa: '費用対性能と将来余力の結論',
      caption: 'Balanced evaluation of speed, memory headroom, cooling & portability',
      captionJa: '速度・メモリ余力・冷却性能・携帯性の総合評価',
      cameraPreset: 'verdict_sweep',
    },
    {
      kind: 'outro',
      weight: 0.1,
      title: 'Silicon Lab',
      titleJa: 'Silicon Lab',
      caption: 'Your Mac. Your AI. Your Possibilities. — Simulated Performance',
      captionJa: '購入前にローカルAI性能を検証できる非公式シミュレーター',
      cameraPreset: 'outro_pull',
    },
  ],
};

/**
 * Automatically directs a VideoStoryboard from one or two deterministic SimulationTimelines.
 * Guarantees uniform time-scale across compared Macs during live execution (no distortion!).
 */
export function buildVideoStoryboard(params: {
  templateId: VideoTemplateId;
  durationSec: number;
  timelineA: SimulationTimeline;
  timelineB?: SimulationTimeline | null;
  captionOverrides?: Record<string, { title?: string; caption?: string }>;
}): VideoStoryboard {
  const durationSec = Math.max(8, Math.min(180, params.durationSec));
  const simDurationSec = Math.max(
    1,
    params.timelineA.totalDurationSec,
    params.timelineB?.totalDurationSec ?? 0,
  );
  const blueprints = TEMPLATE_BLUEPRINTS[params.templateId];

  let cursor = 0;
  const segments: VideoSceneSegment[] = [];
  let liveVideoSpan = 1;

  blueprints.forEach((bp, idx) => {
    const segDur =
      idx === blueprints.length - 1
        ? Math.max(0.5, durationSec - cursor)
        : Number((durationSec * bp.weight).toFixed(2));
    const startSec = Number(cursor.toFixed(2));
    const endSec = Number(Math.min(durationSec, cursor + segDur).toFixed(2));
    cursor = endSec;

    let simStartSec = 0;
    let simEndSec = 0;
    if (bp.kind === 'intro' || bp.kind === 'specs' || bp.kind === 'workload') {
      simStartSec = 0;
      simEndSec = Math.min(simDurationSec * 0.04, 1.0);
    } else if (bp.kind === 'live_exec') {
      simStartSec = 0;
      simEndSec = simDurationSec;
      liveVideoSpan = Math.max(0.5, endSec - startSec);
    } else if (bp.kind === 'telemetry') {
      simStartSec = simDurationSec * 0.25;
      simEndSec = simDurationSec;
    } else {
      simStartSec = simDurationSec;
      simEndSec = simDurationSec;
    }

    const id = `scene-${idx}-${bp.kind}`;
    const ov = params.captionOverrides?.[id];
    segments.push({
      id,
      index: idx,
      kind: bp.kind,
      startSec,
      endSec,
      simStartSec,
      simEndSec,
      title: ov?.title || bp.title,
      titleJa: ov?.title || bp.titleJa,
      caption: ov?.caption || bp.caption,
      captionJa: ov?.caption || bp.captionJa,
      cameraPreset: bp.cameraPreset,
    });
  });

  const timeScaleFactor = Number(Math.max(0.25, simDurationSec / liveVideoSpan).toFixed(2));

  // Extract notable simulation events and map them onto the live_exec segment timestamps
  const liveSeg = segments.find((s) => s.kind === 'live_exec') ?? segments[0]!;
  const notableTypes = new Set([
    'model_loaded',
    'first_token',
    'memory_pressure_high',
    'swap_active',
    'fan_ramp',
    'thermal_throttle',
    'task_completed',
    'oom_failure',
  ]);

  const extractedEvents: VideoExtractedEvent[] = [];
  const collectEvents = (tl: SimulationTimeline, label: string) => {
    for (const ev of tl.events) {
      if (!notableTypes.has(ev.type)) continue;
      const frac = Math.min(1, Math.max(0, ev.timestampSec / Math.max(0.1, simDurationSec)));
      const videoTimestampSec = Number(
        (liveSeg.startSec + frac * (liveSeg.endSec - liveSeg.startSec)).toFixed(2),
      );
      extractedEvents.push({ event: ev, machineLabel: label, videoTimestampSec });
    }
  };

  collectEvents(params.timelineA, params.timelineA.config.label.split('·')[0]?.trim() || 'Mac A');
  if (params.timelineB) {
    collectEvents(params.timelineB, params.timelineB.config.label.split('·')[0]?.trim() || 'Mac B');
  }
  extractedEvents.sort((a, b) => a.videoTimestampSec - b.videoTimestampSec);

  return {
    templateId: params.templateId,
    durationSec,
    simDurationSec,
    timeScaleFactor,
    segments,
    extractedEvents,
  };
}

/** Finds the active storyboard segment and simulation timestamp for any video timestamp `videoSec`. */
export function evaluateStoryboardAtTime(
  storyboard: VideoStoryboard,
  videoSec: number,
): {
  segment: VideoSceneSegment;
  segmentProgress: number;
  simTimeSec: number;
} {
  const t = Math.max(0, Math.min(storyboard.durationSec, videoSec));
  const segment =
    storyboard.segments.find((s) => t >= s.startSec && t < s.endSec) ??
    storyboard.segments[storyboard.segments.length - 1]!;
  const span = Math.max(1e-4, segment.endSec - segment.startSec);
  const segmentProgress = Math.min(1, Math.max(0, (t - segment.startSec) / span));
  const simTimeSec = segment.simStartSec + (segment.simEndSec - segment.simStartSec) * segmentProgress;
  return { segment, segmentProgress, simTimeSec };
}
