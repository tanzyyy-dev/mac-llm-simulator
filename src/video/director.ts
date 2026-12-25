import type { SimulationTimeline } from '@/sim';
import type {
  InsideMachineFocus,
  VideoCameraPreset,
  VideoExtractedEvent,
  VideoSceneKind,
  VideoSceneSegment,
  VideoStoryboard,
  VideoTemplateId,
} from './types';

interface SceneBlueprint {
  kind: VideoSceneKind;
  weight: number;
  title: string;
  titleJa: string;
  caption: string;
  captionJa: string;
  cameraPreset: VideoCameraPreset;
}

/**
 * Automatic Video Director — inspects REAL simulation timelines and selects
 * the genuine physical differentiator to spotlight in Scene 6 ("Inside the Machine").
 * Never fabricates swap or thermal drama when neither occurred!
 */
function detectDominantFocus(
  templateId: VideoTemplateId,
  tlA: SimulationTimeline,
  tlB?: SimulationTimeline | null,
): InsideMachineFocus {
  if (templateId === 'memory_stress') return 'memory';
  if (templateId === 'thermal_endurance') return 'thermal';

  const hadOomOrSwap =
    !tlA.summary.completedNormally ||
    tlA.summary.peakSwapGiB > 0.1 ||
    (tlB ? !tlB.summary.completedNormally || tlB.summary.peakSwapGiB > 0.1 : false);
  if (hadOomOrSwap) return 'memory';

  const hadThrottle =
    tlA.events.some((e) => e.type === 'thermal_throttle') ||
    Boolean(tlB?.events.some((e) => e.type === 'thermal_throttle'));
  if (hadThrottle) return 'thermal';

  const coolingMismatch = tlB ? tlA.macFamily.hasFan !== tlB.macFamily.hasFan : false;
  const tempA = tlA.summary.peakTempC ?? 40;
  const tempB = tlB?.summary.peakTempC ?? 40;
  const maxTempDiff = tlB ? Math.abs(tempA - tempB) : Math.max(0, tempA - 40);
  if (coolingMismatch || maxTempDiff >= 10) return 'airflow';

  return 'bandwidth';
}

function getInsideCopy(focus: InsideMachineFocus): {
  title: string;
  titleJa: string;
  caption: string;
  captionJa: string;
  cameraPreset: VideoCameraPreset;
} {
  switch (focus) {
    case 'memory':
      return {
        title: 'Inside the Machine · Unified Memory & Swap Wall',
        titleJa: '内部構造解析 · ユニファイドメモリとスワップ境界',
        caption: 'Growing KV cache & Metal working-set limits observed in X-Ray view',
        captionJa: 'KVキャッシュ膨張と Metal GPU 上限・スワップ発生をX-Ray視点で解析',
        cameraPreset: 'xray_flythrough',
      };
    case 'thermal':
      return {
        title: 'Inside the Machine · Thermal Accumulation',
        titleJa: '内部構造解析 · 熱蓄積とサーマル挙動（概念モデル）',
        caption: 'Sustained SoC die heat transfer & cooling dissipation comparison',
        captionJa: '連続負荷によるSoCダイ発熱とヒートシンク放熱の違いを可視化',
        cameraPreset: 'thermal_closeup',
      };
    case 'airflow':
      return {
        title: 'Inside the Machine · Passive vs Active Cooling',
        titleJa: '内部構造解析 · 冷却構造・メモリ帯域・電力',
        caption: 'Fanless 0 RPM silence vs active blower airflow & unified memory headroom',
        captionJa: 'ファンレス0 RPM静音構造とアクティブ冷却ファン・メモリ余力の対比',
        cameraPreset: 'xray_flythrough',
      };
    case 'bandwidth':
    default:
      return {
        title: 'Inside the Machine · Bandwidth & Memory Headroom',
        titleJa: '内部構造解析 · メモリ帯域幅とSoC負荷',
        caption: 'Unified memory bandwidth governs local LLM token generation speed',
        captionJa: 'ユニファイドメモリ帯域幅の差がローカルLLMの生成速度に直結',
        cameraPreset: 'xray_flythrough',
      };
  }
}

function buildBlueprints(
  templateId: VideoTemplateId,
  focus: InsideMachineFocus,
  tlA: SimulationTimeline,
  tlB?: SimulationTimeline | null,
): SceneBlueprint[] {
  const inside = getInsideCopy(focus);
  const nameA = tlA.macFamily.name.replace(/\s*\(.*?\)/g, '');
  const nameB = tlB ? tlB.macFamily.name.replace(/\s*\(.*?\)/g, '') : null;
  const heroTitleEn = nameB ? `${nameA} vs ${nameB}` : `${nameA} · Local AI`;
  const heroTitleJa = nameB ? `${nameA} vs ${nameB}` : `${nameA} ローカルAI検証`;

  if (templateId === 'hardware_race') {
    // 9-Scene Cinematic Hardware Race Architecture
    return [
      {
        kind: 'intro',
        weight: 0.08, // 0.0s – 2.4s: Immediate sculpted hardware reveal
        title: heroTitleEn,
        titleJa: heroTitleJa,
        caption: 'Apple Silicon Local AI Hardware Race · Synchronized Simulation',
        captionJa: 'Apple Silicon ローカルAI 性能対決 · 同一条件シミュレーション',
        cameraPreset: 'product_reveal',
      },
      {
        kind: 'specs',
        weight: 0.09, // 2.4s – 5.1s: Clean contender specs
        title: 'The Contenders',
        titleJa: '対決マシン構成（Apple正規BTO）',
        caption: 'Comparing SoC memory bandwidth, unified RAM capacity & cooling',
        captionJa: 'SoCメモリ帯域幅・ユニファイドメモリ容量・冷却構造・公式価格',
        cameraPreset: 'contenders_orbit',
      },
      {
        kind: 'workload',
        weight: 0.08, // 5.1s – 7.5s: Shared workload lock
        title: 'Locked Identical Workload',
        titleJa: '完全同一のAIワークロード条件',
        caption: 'Same model, quantization, backend, prompt & ambient temperature',
        captionJa: 'モデル・量子化・バックエンド・プロンプト・周囲温度を完全統一',
        cameraPreset: 'workload_dolly',
      },
      {
        kind: 'start',
        weight: 0.05, // 7.5s – 9.0s: Crisp synchronized launch cue
        title: 'Synchronized Launch · t = 0.0s',
        titleJa: '同時実行スタート · t = 0.0s',
        caption: 'Both Macs begin loading weights onto unified memory at the exact same instant',
        captionJa: '2台のMacが同時刻にモデルロードと推論を開始',
        cameraPreset: 'start_lock',
      },
      {
        kind: 'live_exec',
        weight: 0.30, // 9.0s – 18.0s: Side-by-side live token streaming race
        title: 'Live Execution Race',
        titleJa: 'リアルタイム実行スピード対決',
        caption: 'Uniform simulation speed applied equally to both contenders',
        captionJa: '両機種に同一時間倍率を適用 — 文字生成速度とタスク進捗の差',
        cameraPreset: 'race_side_by_side',
      },
      {
        kind: 'inside',
        weight: 0.14, // 18.0s – 22.2s: Event-driven X-Ray / Thermal / Memory fly-through
        title: inside.title,
        titleJa: inside.titleJa,
        caption: inside.caption,
        captionJa: inside.captionJa,
        cameraPreset: inside.cameraPreset,
      },
      {
        kind: 'finish',
        weight: 0.08, // 22.2s – 24.6s: Finish crossing while slower Mac keeps running
        title: 'Finish Line & Trailing Progress',
        titleJa: 'タスク完了の瞬間と継続実行',
        caption: 'Observing completion gap while the trailing contender finishes its run',
        captionJa: '先着機の完了後も、後続機が完走または停止するまで同一クロックで追跡',
        cameraPreset: 'finish_punch',
      },
      {
        kind: 'verdict',
        weight: 0.11, // 24.6s – 27.9s: Smartphone-legible hero result numbers
        title: 'Final Result',
        titleJa: '最終結果 · 完了時間と性能差',
        caption: 'End-to-end completion time, speedup ratio, peak memory & energy',
        captionJa: 'タスク完了時間・速度倍率・ピークメモリ・消費電力量の比較',
        cameraPreset: 'verdict_sweep',
      },
      {
        kind: 'outro',
        weight: 0.07, // 27.9s – 30.0s: Clean brand lockup & honesty statement
        title: 'SILICON LAB',
        titleJa: 'SILICON LAB',
        caption: 'Simulated performance based on public specs & conceptual physics',
        captionJa: '公開仕様と物理モデルによるシミュレーション（実機計測ではありません）',
        cameraPreset: 'outro_pull',
      },
    ];
  }

  if (templateId === 'memory_stress') {
    return [
      {
        kind: 'intro',
        weight: 0.09,
        title: 'Unified Memory Stress Test',
        titleJa: 'ユニファイドメモリ極限負荷テスト',
        caption: 'Tracking KV cache growth, compression, SSD swap & Metal GPU limits',
        captionJa: 'コンテキスト拡大に伴うKVキャッシュ膨張とMetal GPU上限の検証',
        cameraPreset: 'product_reveal',
      },
      {
        kind: 'specs',
        weight: 0.11,
        title: 'Physical RAM vs Metal GPU Limit',
        titleJa: '物理メモリ容量と Metal GPU 上限',
        caption: 'macOS reserves wired kernel space; GPU working set defines the ceiling',
        captionJa: '物理RAM全体ではなく Metal 推奨ワーキングセット上限が実行境界になります',
        cameraPreset: 'contenders_orbit',
      },
      {
        kind: 'live_exec',
        weight: 0.36,
        title: 'Context Ramp: 8K → 64K Tokens',
        titleJa: 'コンテキスト連続拡大（8K → 64K）',
        caption: 'Watch KV cache allocate gigabytes in real time across unified memory',
        captionJa: 'トークン蓄積に伴うKVキャッシュ膨張・圧縮・スワップをリアルタイム観測',
        cameraPreset: 'race_side_by_side',
      },
      {
        kind: 'inside',
        weight: 0.22,
        title: 'Inside Unified Memory & Swap Boundary',
        titleJa: 'メモリ内部構造とスワップ／OOM境界',
        caption: 'SSD swap cannot indefinitely substitute for Apple Silicon GPU memory',
        captionJa: 'SSDスワップはGPUメモリの代替にならず、速度低下や割り当て失敗を招きます',
        cameraPreset: 'xray_flythrough',
      },
      {
        kind: 'verdict',
        weight: 0.14,
        title: 'Memory Capacity Verdict',
        titleJa: 'メモリ容量選択の結論',
        caption: 'Unified memory is configured at purchase — size for tomorrow’s context',
        captionJa: 'Apple Siliconのメモリは購入後増設不可 — 長文・複数モデルを見据えた余力設計',
        cameraPreset: 'verdict_sweep',
      },
      {
        kind: 'outro',
        weight: 0.08,
        title: 'SILICON LAB',
        titleJa: 'SILICON LAB',
        caption: 'Unified Memory Physics Simulator · Simulated Performance',
        captionJa: '公開仕様に基づくメモリ物理シミュレーション',
        cameraPreset: 'outro_pull',
      },
    ];
  }

  if (templateId === 'thermal_endurance') {
    return [
      {
        kind: 'intro',
        weight: 0.09,
        title: 'Thermal Endurance · Passive vs Active',
        titleJa: '長時間熱耐久比較：ファンレス vs アクティブ冷却',
        caption: 'Conceptual RC thermal & airflow response under sustained AI compute',
        captionJa: '連続AI推論における概念熱モデルと冷却構造の違いを可視化',
        cameraPreset: 'product_reveal',
      },
      {
        kind: 'specs',
        weight: 0.11,
        title: 'Cooling Architecture & Thermal Mass',
        titleJa: '冷却アーキテクチャと筐体熱容量',
        caption: 'Silent passive aluminum chassis vs active blower dissipation',
        captionJa: '静音ファンレス筐体とアクティブブロワー冷却の放熱特性',
        cameraPreset: 'contenders_orbit',
      },
      {
        kind: 'live_exec',
        weight: 0.34,
        title: 'Sustained Multi-Pass Inference Load',
        titleJa: '連続周回推論における持続性能',
        caption: 'Observing conceptual die temperature rise & sustained token rate',
        captionJa: '長時間の推論ループにおける概念温度推移と生成速度の維持',
        cameraPreset: 'race_side_by_side',
      },
      {
        kind: 'inside',
        weight: 0.24,
        title: 'Thermal Distribution & Cooling Acoustics',
        titleJa: '熱拡散・ファン回転・推定消費電力',
        caption: 'Conceptual thermal model & procedural acoustics (fanless stays 0 RPM)',
        captionJa: '概念熱モデルと疑似ファン音（ファンレス機は常時 0 RPM・無音）',
        cameraPreset: 'thermal_closeup',
      },
      {
        kind: 'verdict',
        weight: 0.14,
        title: 'Endurance Summary',
        titleJa: '長時間運用まとめ',
        caption: 'Active cooling sustains peak compute across extended generation sessions',
        captionJa: '長時間の連続エージェント・動画生成ではアクティブ冷却が安定',
        cameraPreset: 'verdict_sweep',
      },
      {
        kind: 'outro',
        weight: 0.08,
        title: 'SILICON LAB',
        titleJa: 'SILICON LAB',
        caption: 'Conceptual thermal model — not a physical thermocouple recording',
        captionJa: '※ 温度・ファン音は概念モデルによるシミュレーションです',
        cameraPreset: 'outro_pull',
      },
    ];
  }

  if (templateId === 'local_ai_agent') {
    return [
      {
        kind: 'intro',
        weight: 0.09,
        title: 'Local Coding Agent on Apple Silicon',
        titleJa: 'Mac上で動くローカルAIコーディングエージェント',
        caption: 'Repository scan, code patch, test failure detection & fix — 100% local',
        captionJa: '調査・コード生成・テスト実行・エラー修正までを完全ローカルで再現',
        cameraPreset: 'product_reveal',
      },
      {
        kind: 'workload',
        weight: 0.11,
        title: 'Model & Tool Pipeline Architecture',
        titleJa: 'モデル構成とツール実行パイプライン',
        caption: 'Separating LLM decode speed from local CPU/SSD tool runtime',
        captionJa: 'LLM推論時間とローカルCPU/SSDツール実行時間を厳密に分離',
        cameraPreset: 'workload_dolly',
      },
      {
        kind: 'live_exec',
        weight: 0.44,
        title: '10-Stage Autonomous Coding Workflow',
        titleJa: '10工程 自律コーディング実行',
        caption: 'Simulated token streaming, syntax-highlighted diffs & terminal tests',
        captionJa: 'トークンストリーミング・差分パッチ生成・テスト再実行を一貫可視化',
        cameraPreset: 'race_side_by_side',
      },
      {
        kind: 'inside',
        weight: 0.14,
        title: 'Unified Memory, KV Cache & Power Load',
        titleJa: 'コンテキスト増加とハードウェア負荷',
        caption: 'Tracking GPU bandwidth saturation & KV cache footprint across turns',
        captionJa: 'ステップ進行に伴うGPU帯域使用率・KVキャッシュ・消費電力の推移',
        cameraPreset: 'xray_flythrough',
      },
      {
        kind: 'verdict',
        weight: 0.14,
        title: 'Agent Task Summary',
        titleJa: 'エージェント完了サマリー',
        caption: 'End-to-end wall-clock duration, TTFT, decode speed & peak RAM',
        captionJa: '総完了時間・TTFT・平均生成速度・ピークメモリ使用量',
        cameraPreset: 'verdict_sweep',
      },
      {
        kind: 'outro',
        weight: 0.08,
        title: 'SILICON LAB',
        titleJa: 'SILICON LAB',
        caption: 'Simulated coding agent execution — zero cloud APIs required',
        captionJa: 'クラウドAPI不要のローカルAI体験をブラウザ内でシミュレーション',
        cameraPreset: 'outro_pull',
      },
    ];
  }

  // cinematic_comparison
  return [
    {
      kind: 'intro',
      weight: 0.16,
      title: heroTitleEn,
      titleJa: heroTitleJa,
      caption: 'Apple Silicon Hardware Showcase · Official BTO Specs & AI Performance',
      captionJa: 'Apple Silicon 3Dハードウェア構成比較 · 正規BTOスペック＆AI性能',
      cameraPreset: 'product_reveal',
    },
    {
      kind: 'specs',
      weight: 0.22,
      title: 'Silicon, Memory & Pricing',
      titleJa: 'チップ・ユニファイドメモリ・公式価格',
      caption: 'Bandwidth architecture, unified memory headroom & cooling design',
      captionJa: 'メモリ帯域幅・ユニファイドメモリ余力・冷却設計の精密比較',
      cameraPreset: 'contenders_orbit',
    },
    {
      kind: 'live_exec',
      weight: 0.26,
      title: 'Synchronized Local AI Preview',
      titleJa: '実ワークロード推定スピード比較',
      caption: 'Identical model settings across both candidate configurations',
      captionJa: '同一モデル・同一条件でのリアルタイム推論スピード比較',
      cameraPreset: 'race_side_by_side',
    },
    {
      kind: 'verdict',
      weight: 0.26,
      title: 'Performance, Headroom & Value',
      titleJa: '速度・メモリ余力・費用対性能の結論',
      caption: 'Clear decision metrics before committing to a factory BTO Mac',
      captionJa: '購入前検討のための速度倍率・余力・価格差の総評',
      cameraPreset: 'verdict_sweep',
    },
    {
      kind: 'outro',
      weight: 0.1,
      title: 'SILICON LAB',
      titleJa: 'SILICON LAB',
      caption: 'Your Mac. Your AI. Your Possibilities. — Simulated Performance',
      captionJa: '購入前にローカルAI性能を体験できる非公式シミュレーター',
      cameraPreset: 'outro_pull',
    },
  ];
}

/**
 * Automatically directs a VideoStoryboard from one or two deterministic SimulationTimelines.
 * Guarantees uniform time-scale across compared Macs during live execution (no unfair distortion!).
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
  const dominantFocus = detectDominantFocus(params.templateId, params.timelineA, params.timelineB);
  const blueprints = buildBlueprints(
    params.templateId,
    dominantFocus,
    params.timelineA,
    params.timelineB,
  );

  let cursor = 0;
  const segments: VideoSceneSegment[] = [];

  // Calculate total active simulation span (live_exec + inside + finish) so time flows smoothly
  const hasFinishScene = blueprints.some((b) => b.kind === 'finish');
  const liveSpanWeight = blueprints
    .filter((b) => b.kind === 'live_exec' || b.kind === 'inside' || b.kind === 'finish')
    .reduce((acc, b) => acc + b.weight, 0);
  const liveVideoSpan = Math.max(1, durationSec * liveSpanWeight);

  // Winner completion time for accurate Scene 7 ("Finish") alignment
  const minDoneSec = params.timelineB
    ? Math.min(params.timelineA.totalDurationSec, params.timelineB.totalDurationSec)
    : params.timelineA.totalDurationSec;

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

    if (bp.kind === 'intro' || bp.kind === 'specs' || bp.kind === 'workload' || bp.kind === 'start') {
      simStartSec = 0;
      simEndSec = bp.kind === 'start' ? Math.min(simDurationSec * 0.03, 0.8) : 0;
    } else if (bp.kind === 'live_exec') {
      simStartSec = 0;
      // Flow smoothly through main execution up to ~68% (or right past winner finish)
      simEndSec = hasFinishScene
        ? Math.max(minDoneSec * 0.92, simDurationSec * 0.62)
        : simDurationSec;
    } else if (bp.kind === 'inside' || bp.kind === 'telemetry') {
      simStartSec = hasFinishScene
        ? Math.max(minDoneSec * 0.55, simDurationSec * 0.45)
        : simDurationSec * 0.3;
      simEndSec = hasFinishScene ? simDurationSec * 0.86 : simDurationSec;
    } else if (bp.kind === 'finish') {
      // Cross the faster finish line smoothly and track the slower machine to 100%
      simStartSec = Math.max(0, Math.min(minDoneSec * 0.96, simDurationSec * 0.82));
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
      insideFocus: bp.kind === 'inside' || bp.kind === 'telemetry' ? dominantFocus : undefined,
    });
  });

  const timeScaleFactor = Number(Math.max(0.25, simDurationSec / liveVideoSpan).toFixed(2));

  // Extract notable simulation events and map them onto the exact video timestamp where simTime crosses them
  const liveSegs = segments.filter(
    (s) => s.kind === 'live_exec' || s.kind === 'inside' || s.kind === 'finish',
  );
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

  const mapSimToVideoSec = (simT: number): number => {
    for (const seg of liveSegs) {
      if (simT >= seg.simStartSec && simT <= seg.simEndSec && seg.simEndSec > seg.simStartSec) {
        const alpha = (simT - seg.simStartSec) / (seg.simEndSec - seg.simStartSec);
        return Number((seg.startSec + alpha * (seg.endSec - seg.startSec)).toFixed(2));
      }
    }
    const primary = liveSegs[0] ?? segments[0]!;
    const frac = Math.min(1, Math.max(0, simT / Math.max(0.1, simDurationSec)));
    return Number((primary.startSec + frac * (primary.endSec - primary.startSec)).toFixed(2));
  };

  const extractedEvents: VideoExtractedEvent[] = [];
  const collectEvents = (tl: SimulationTimeline, label: string) => {
    for (const ev of tl.events) {
      if (!notableTypes.has(ev.type)) continue;
      extractedEvents.push({
        event: ev,
        machineLabel: label,
        videoTimestampSec: mapSimToVideoSec(ev.timestampSec),
      });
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
    dominantFocus,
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
