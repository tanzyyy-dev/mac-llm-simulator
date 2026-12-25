import type { AIModelSpec, BenchmarkRecord, MacFamily, OperationalMode, SocSpec } from '@/schemas';
import type {
  MacConfiguration,
  SimulationThresholds,
  SystemMemorySettings,
  WorkloadItem,
} from '@/types';
import { calculateModelMemory, simulateWorkload } from '@/engine';
import { createSeededRng, seededJitter } from './prng';
import {
  CODING_AGENT_SCRIPT,
  LLM_CHAT_SCRIPT,
  MEMORY_STRESS_SCRIPT,
} from './scenarios';
import {
  evaluateMemoryPressure,
  getHardwareThermalEnvelope,
  stepThermalModel,
  type ThermalStepState,
} from './physics';
import type {
  AgentScriptStep,
  MultimodalProgressState,
  RaceSimulationResult,
  SimulationConfig,
  SimulationEvent,
  SimulationPhase,
  SimulationTimeline,
  TelemetrySnapshot,
} from './types';

export const DEFAULT_SIM_CONFIG: SimulationConfig = {
  seed: 42026,
  dtSec: 0.25,
  ambientTempC: 22,
  initialBatteryPct: 92,
  acConnected: false,
  scenarioId: 'coding_agent',
  enduranceLoops: 1,
};

export interface BuildTimelineInput {
  machineId: string;
  workloadId?: string;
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
  dataVersion: string;
  simConfig?: Partial<SimulationConfig>;
}

const PHASE_LABELS: Record<SimulationPhase, { en: string; ja: string }> = {
  idle: { en: 'Idle', ja: '待機中' },
  model_load: { en: 'Loading Model from SSD', ja: 'SSDからモデル読込中' },
  input_processing: { en: 'Tokenizing Input', ja: '入力トークン化' },
  prefill: { en: 'Prompt Prefill (GPU Compute)', ja: 'Prefill（プロンプト処理）' },
  ttft: { en: 'First Token Ready (TTFT)', ja: '初回トークン出力（TTFT）' },
  decode: { en: 'Decoding Output Tokens', ja: 'トークン生成中（Decode）' },
  tool_execution: { en: 'Executing Local Tool (CPU/SSD)', ja: 'ツール実行中（CPU/SSD）' },
  diffusion_denoise: { en: 'Diffusion Denoising Steps', ja: '画像ノイズ除去ステップ' },
  video_render: { en: 'Generating Video Frames', ja: '動画フレーム生成中' },
  audio_synth: { en: 'Audio / Music Synthesis', ja: '音声・音楽生成処理' },
  embedding_batch: { en: 'Batch Vector Embedding', ja: 'バッチ埋め込み処理' },
  model_unload: { en: 'Unloading Model Weights', ja: 'モデル解放・メモリ回収' },
  cooling_down: { en: 'Thermal Cooldown', ja: '冷却・温度低下' },
  completed: { en: 'Task Completed', ja: 'タスク完了' },
  oom_failed: { en: 'Out of Memory (Metal Alloc Failed)', ja: 'メモリ不足（実行失敗）' },
  unsupported: { en: 'Unsupported / Unverified', ja: '非対応 / 未検証' },
};

function buildCoreLoads(totalCores: number, cpuUtil: number, rng: () => number): number[] {
  const arr: number[] = [];
  for (let i = 0; i < totalCores; i++) {
    const perfBias = i < Math.ceil(totalCores * 0.6) ? 1.12 : 0.72;
    const v = Math.max(2, Math.min(100, cpuUtil * perfBias + seededJitter(rng, 7)));
    arr.push(Math.round(v));
  }
  return arr;
}

function getScriptForScenario(
  scenarioId: SimulationConfig['scenarioId'],
  enduranceLoops: number,
): AgentScriptStep[] {
  const base =
    scenarioId === 'memory_stress'
      ? MEMORY_STRESS_SCRIPT
      : scenarioId === 'llm_chat'
        ? LLM_CHAT_SCRIPT
        : CODING_AGENT_SCRIPT;
  const loops = Math.max(1, Math.min(5, Math.round(enduranceLoops)));
  if (loops === 1) return base;
  const expanded: AgentScriptStep[] = [];
  for (let l = 0; l < loops; l++) {
    for (const s of base) {
      expanded.push({
        ...s,
        id: `${s.id}-r${l + 1}`,
        index: expanded.length,
        title: l === 0 ? s.title : `[Pass ${l + 1}] ${s.title}`,
        titleJa: l === 0 ? s.titleJa : `[周回 ${l + 1}] ${s.titleJa}`,
      });
    }
  }
  return expanded;
}

/**
 * Deterministic fixed-timestep simulation timeline generator.
 * Driven strictly by the existing Silicon Lab memory & performance engine —
 * never by DOM timers or setInterval counters.
 */
export function buildSimulationTimeline(input: BuildTimelineInput): SimulationTimeline {
  const simConfig: SimulationConfig = { ...DEFAULT_SIM_CONFIG, ...(input.simConfig ?? {}) };
  const rng = createSeededRng(simConfig.seed);
  const workloadId = input.workloadId ?? `wl-${simConfig.scenarioId}`;

  const workloadResult = simulateWorkload({
    config: input.config,
    macFamily: input.macFamily,
    soc: input.soc,
    items: input.items,
    mode: input.mode,
    modelsById: input.modelsById,
    socsById: input.socsById,
    benchmarks: input.benchmarks,
    systemMemory: input.systemMemory,
    thresholds: input.thresholds,
  });

  const effectiveSoc = workloadResult.soc;
  const env = getHardwareThermalEnvelope(input.macFamily, effectiveSoc);
  const ssdSpeedGBs =
    input.macFamily.ssdReadGBsByStorageGB[String(input.config.storageGB)] ??
    Object.values(input.macFamily.ssdReadGBsByStorageGB)[0] ??
    4.5;
  const activeItems = input.items.filter((it) => it.enabled && input.modelsById.has(it.modelId));
  const simModels = workloadResult.models;

  const isMultimodalOrCustom =
    simConfig.scenarioId === 'multimodal_pipeline' ||
    (simConfig.scenarioId === 'custom_workload' &&
      simModels.some((m) => m.category !== 'language' && m.category !== 'vision_multimodal'));

  const agentSteps: AgentScriptStep[] = isMultimodalOrCustom
    ? simModels.map((sm, idx) => ({
        id: `stage-${idx}-${sm.modelId}`,
        index: idx,
        kind: sm.category === 'language' ? 'code_gen' : 'terminal_cmd',
        title: `Run ${sm.modelName}`,
        titleJa: `${sm.modelName} を実行`,
        isToolStep: false,
        toolDurationSec: 0,
        promptTokens: 1200,
        outputTokens: sm.category === 'language' || sm.category === 'vision_multimodal' ? 220 : 0,
        streamTextEn: `Executing ${sm.modelName} (${sm.category}) under ${input.mode} operational mode.`,
        streamTextJa: `${input.mode}運用で ${sm.modelName} を実行しています。`,
      }))
    : getScriptForScenario(simConfig.scenarioId, simConfig.enduranceLoops ?? 1);

  const primarySimModel =
    simModels.find((m) => m.category === 'language' || m.category === 'vision_multimodal') ??
    simModels[0] ??
    null;
  const primaryItem =
    activeItems.find((i) => i.instanceId === primarySimModel?.instanceId) ?? activeItems[0] ?? null;
  const primaryModelSpec = primaryItem ? input.modelsById.get(primaryItem.modelId) ?? null : null;

  const snapshots: TelemetrySnapshot[] = [];
  const events: SimulationEvent[] = [];
  const stepTimings: Array<{ stepIndex: number; startSec: number; endSec: number; failed?: boolean }> =
    [];

  let thermal: ThermalStepState = {
    dieTempC: simConfig.ambientTempC + 10,
    chassisTempC: simConfig.ambientTempC + 4,
    fanDutyPct:
      input.macFamily.hasFan && env.minFanRpm > 0
        ? Number(((env.minFanRpm / Math.max(1, env.maxFanRpm)) * 100).toFixed(1))
        : 0,
    fanRpm: input.macFamily.hasFan ? env.minFanRpm : 0,
    throttleFactor: 1.0,
  };

  let t = 0;
  let totalEnergyWh = 0;
  let powerSum = 0;
  let powerSamples = 0;
  let peakPowerWatts = env.idleWatts;
  let peakMemoryGiB = 0;
  let peakSwapGiB = 0;
  let peakTempC = thermal.dieTempC;
  let peakFanRpm = thermal.fanRpm;
  let ssdReadTotalGB = 0;
  let ssdWriteTotalGB = 0;
  let swapReadTotalGB = 0;
  let swapWriteTotalGB = 0;
  let totalTokensGenerated = 0;
  let firstTtftSec: number | null = null;
  let totalModelLoadSec = 0;
  let decodeWeightedSum = 0;
  let decodeTimeSum = 0;
  let highPressureLogged = false;
  let swapLogged = false;
  let fanRampLogged = false;
  let throttleLogged = false;
  let completedNormally = true;
  let failedReason: string | null = null;
  let failedReasonJa: string | null = null;

  const pushEvent = (
    type: SimulationEvent['type'],
    severity: SimulationEvent['severity'],
    phase: SimulationPhase,
    title: string,
    titleJa: string,
    detail: string,
    detailJa: string,
  ) => {
    events.push({
      id: `${input.machineId}-ev-${events.length + 1}`,
      timestampSec: Number(t.toFixed(2)),
      machineId: input.machineId,
      workloadId,
      type,
      severity,
      title,
      titleJa,
      detail,
      detailJa,
      phase,
    });
  };

  const targetTotalOutputTokens = agentSteps.reduce((sum, s) => sum + s.outputTokens, 0);

  const emitSnapshot = (opts: {
    phase: SimulationPhase;
    activeModelId: string | null;
    activeModelName: string;
    activeCategory: TelemetrySnapshot['activeCategory'];
    currentDecodeTokSec: number | null;
    contextTokens: number;
    taskProgress: number;
    activeStepIndex: number;
    weightsGiB: number;
    kvGiB: number;
    actGiB: number;
    interGiB: number;
    runtimeGiB: number;
    metalGiB: number;
    cpuUtil: number;
    gpuUtil: number;
    bwUsageGBs: number;
    ssdReadMBs: number;
    ssdWriteMBs: number;
    multimodal: MultimodalProgressState | null;
    stepDt: number;
  }) => {
    const osAndApps = input.systemMemory.osMemoryGiB + input.systemMemory.residentAppsGiB;
    const totalAiGpuGiB =
      opts.weightsGiB + opts.kvGiB + opts.actGiB + opts.interGiB + opts.metalGiB + opts.runtimeGiB * 0.6;
    const memPress = evaluateMemoryPressure({
      physicalMemoryGiB: input.config.memoryGiB,
      gpuWorkingSetLimitGiB: workloadResult.memory.gpuWorkingSetLimitGiB,
      totalAiGpuGiB,
      osAndAppsGiB: osAndApps,
      safetyMarginGiB: input.systemMemory.safetyMarginGiB,
    });

    const totalAllocated = Math.max(
      0,
      Number(
        (
          osAndApps +
          input.systemMemory.safetyMarginGiB +
          opts.weightsGiB +
          opts.kvGiB +
          opts.actGiB +
          opts.interGiB +
          opts.runtimeGiB +
          opts.metalGiB -
          memPress.compressedGiB * 0.5
        ).toFixed(2),
      ),
    );
    const freeGiB = Number(Math.max(0, input.config.memoryGiB - totalAllocated).toFixed(2));
    const shortfallGiB = Number(
      Math.max(
        0,
        totalAllocated - input.config.memoryGiB,
        totalAiGpuGiB - workloadResult.memory.gpuWorkingSetLimitGiB,
      ).toFixed(2),
    );

    const swapReadMBs =
      memPress.swapUsageGiB > 0 && (opts.gpuUtil > 10 || opts.cpuUtil > 20)
        ? Math.round(memPress.swapUsageGiB * 185)
        : 0;
    const swapWriteMBs =
      memPress.swapUsageGiB > peakSwapGiB
        ? Math.round((memPress.swapUsageGiB - peakSwapGiB) * 1024 / Math.max(0.25, opts.stepDt))
        : memPress.swapUsageGiB > 0
          ? Math.round(memPress.swapUsageGiB * 48)
          : 0;

    if (opts.stepDt > 0) {
      ssdReadTotalGB += (opts.ssdReadMBs * opts.stepDt) / 1000;
      ssdWriteTotalGB += (opts.ssdWriteMBs * opts.stepDt) / 1000;
      swapReadTotalGB += (swapReadMBs * opts.stepDt) / 1000;
      swapWriteTotalGB += (swapWriteMBs * opts.stepDt) / 1000;
    }

    // Power estimate from CPU + GPU + memory activity
    const loadFrac = Math.min(1, opts.gpuUtil * 0.0078 + opts.cpuUtil * 0.0032);
    const rawPower =
      env.idleWatts + (env.maxSocWatts - env.idleWatts) * loadFrac * thermal.throttleFactor;
    const powerWatts = Number(Math.max(env.idleWatts * 0.9, rawPower).toFixed(1));

    if (opts.stepDt > 0) {
      thermal = stepThermalModel(
        thermal,
        env,
        input.macFamily,
        powerWatts,
        simConfig.ambientTempC,
        opts.stepDt,
      );
      totalEnergyWh += (powerWatts * opts.stepDt) / 3600;
      powerSum += powerWatts;
      powerSamples += 1;
      peakPowerWatts = Math.max(peakPowerWatts, powerWatts);
    }

    peakMemoryGiB = Math.max(peakMemoryGiB, totalAllocated);
    peakSwapGiB = Math.max(peakSwapGiB, memPress.swapUsageGiB);
    peakTempC = Math.max(peakTempC, thermal.dieTempC);
    peakFanRpm = Math.max(peakFanRpm, thermal.fanRpm);

    if (!highPressureLogged && (memPress.pressure === 'high' || memPress.pressure === 'critical')) {
      highPressureLogged = true;
      pushEvent(
        'memory_pressure_high',
        'warning',
        opts.phase,
        'High Memory Pressure',
        'メモリプレッシャー上昇',
        `${totalAllocated.toFixed(1)} / ${input.config.memoryGiB} GiB allocated — macOS compression active`,
        `${totalAllocated.toFixed(1)} / ${input.config.memoryGiB} GiB 使用中（macOSメモリ圧縮作動）`,
      );
    }
    if (!swapLogged && memPress.swapUsageGiB >= 0.4) {
      swapLogged = true;
      pushEvent(
        'swap_active',
        'warning',
        opts.phase,
        'SSD Swap Active',
        'SSDスワップ発生',
        `${memPress.swapUsageGiB.toFixed(1)} GiB paged out — throughput degraded`,
        `${memPress.swapUsageGiB.toFixed(1)} GiB がSSDへスワップ（推論速度に影響）`,
      );
    }
    if (!fanRampLogged && input.macFamily.hasFan && thermal.fanDutyPct >= 42) {
      fanRampLogged = true;
      pushEvent(
        'fan_ramp',
        'info',
        opts.phase,
        'Active Cooling Ramp',
        '冷却ファン回転上昇',
        `Conceptual fan speed ramped to ~${thermal.fanRpm} RPM`,
        `概念モデル上の冷却ファンが約 ${thermal.fanRpm} RPM へ上昇`,
      );
    }
    if (!throttleLogged && thermal.throttleFactor < 0.96) {
      throttleLogged = true;
      pushEvent(
        'thermal_throttle',
        'warning',
        opts.phase,
        'Conceptual Thermal Throttling',
        'サーマルスロットリング（概念モデル）',
        `Sustained heat reduced performance multiplier to ${(thermal.throttleFactor * 100).toFixed(0)}%`,
        `長時間負荷の概念熱モデルにより性能係数が ${(thermal.throttleFactor * 100).toFixed(0)}% へ低下`,
      );
    }

    const batteryLevelPct =
      env.batteryCapacityWh !== null
        ? simConfig.acConnected
          ? simConfig.initialBatteryPct
          : Number(
              Math.max(
                1,
                simConfig.initialBatteryPct - (totalEnergyWh / env.batteryCapacityWh) * 100,
              ).toFixed(2),
            )
        : null;
    const batteryRuntimeHours =
      env.batteryCapacityWh !== null && batteryLevelPct !== null && powerWatts > 1
        ? Number((((batteryLevelPct / 100) * env.batteryCapacityWh) / powerWatts).toFixed(1))
        : null;

    const labels = PHASE_LABELS[opts.phase];
    snapshots.push({
      timestampSec: Number(t.toFixed(3)),
      machineId: input.machineId,
      workloadId,
      activeModelId: opts.activeModelId,
      activeModelName: opts.activeModelName,
      activeCategory: opts.activeCategory,
      phase: opts.phase,
      phaseLabel: labels.en,
      phaseLabelJa: labels.ja,
      tokensGenerated: Math.round(totalTokensGenerated),
      targetOutputTokens: targetTotalOutputTokens,
      currentDecodeTokSec:
        opts.currentDecodeTokSec !== null ? Number(opts.currentDecodeTokSec.toFixed(1)) : null,
      ttftSec: firstTtftSec !== null ? Number(firstTtftSec.toFixed(2)) : null,
      contextTokens: Math.round(opts.contextTokens),
      taskProgress: Number(Math.min(1, Math.max(0, opts.taskProgress)).toFixed(4)),
      activeStepIndex: opts.activeStepIndex,
      totalSteps: agentSteps.length,
      memoryUsageGiB: totalAllocated,
      physicalMemoryGiB: input.config.memoryGiB,
      gpuWorkingSetLimitGiB: workloadResult.memory.gpuWorkingSetLimitGiB,
      memoryBreakdown: {
        osGiB: input.systemMemory.osMemoryGiB,
        residentAppsGiB: input.systemMemory.residentAppsGiB,
        safetyMarginGiB: input.systemMemory.safetyMarginGiB,
        modelWeightsGiB: Number(opts.weightsGiB.toFixed(2)),
        kvCacheGiB: Number(opts.kvGiB.toFixed(2)),
        activationsGiB: Number(opts.actGiB.toFixed(2)),
        intermediateTensorsGiB: Number(opts.interGiB.toFixed(2)),
        runtimeOverheadGiB: Number(opts.runtimeGiB.toFixed(2)),
        metalBuffersGiB: Number(opts.metalGiB.toFixed(2)),
        compressedGiB: memPress.compressedGiB,
        freeGiB,
        shortfallGiB,
      },
      memoryPressure: memPress.pressure,
      swapUsageGiB: memPress.swapUsageGiB,
      swapReadBytesPerSec: swapReadMBs * 1_000_000,
      swapWriteBytesPerSec: swapWriteMBs * 1_000_000,
      swapReadTotalGB: Number(swapReadTotalGB.toFixed(3)),
      swapWriteTotalGB: Number(swapWriteTotalGB.toFixed(3)),
      ssdReadMBs: Math.round(opts.ssdReadMBs),
      ssdWriteMBs: Math.round(opts.ssdWriteMBs),
      ssdReadTotalGB: Number(ssdReadTotalGB.toFixed(3)),
      ssdWriteTotalGB: Number(ssdWriteTotalGB.toFixed(3)),
      cpuUtilization: Math.round(Math.min(100, Math.max(0, opts.cpuUtil))),
      cpuCoreLoads: buildCoreLoads(effectiveSoc.cpuCores.total, opts.cpuUtil, rng),
      gpuUtilization: Math.round(Math.min(100, Math.max(0, opts.gpuUtil))),
      memoryBandwidthUsageGBs: Number(
        Math.min(effectiveSoc.memoryBandwidthGBs, Math.max(0, opts.bwUsageGBs)).toFixed(1),
      ),
      memoryBandwidthCapacityGBs: effectiveSoc.memoryBandwidthGBs,
      temperatureC: thermal.dieTempC,
      chassisTemperatureC: thermal.chassisTempC,
      thermalThrottleFactor: thermal.throttleFactor,
      fanRpm: input.macFamily.hasFan ? thermal.fanRpm : 0,
      fanDutyPct: input.macFamily.hasFan ? thermal.fanDutyPct : 0,
      powerWatts,
      avgPowerWatts: powerSamples > 0 ? Number((powerSum / powerSamples).toFixed(1)) : powerWatts,
      peakPowerWatts: Number(peakPowerWatts.toFixed(1)),
      energyWh: Number(totalEnergyWh.toFixed(4)),
      batteryLevelPct,
      batteryRuntimeHours,
      acConnected: simConfig.acConnected,
      multimodal: opts.multimodal,
      status: memPress.metalOom ? 'insufficient_memory' : workloadResult.overallStatus,
      confidence: workloadResult.overallConfidence,
      telemetryConfidence: 'conceptual',
      eventsUpToNow: events.length,
    });

    return memPress;
  };

  pushEvent(
    'sim_start',
    'info',
    'idle',
    'Simulation Started',
    'シミュレーション開始',
    `${input.config.label} · ${input.mode} mode`,
    `${input.config.labelJa} · ${input.mode}運用`,
  );

  // Initial t=0 snapshot
  emitSnapshot({
    phase: 'idle',
    activeModelId: primarySimModel?.modelId ?? null,
    activeModelName: primarySimModel?.modelName ?? 'No Model',
    activeCategory: primarySimModel?.category ?? 'language',
    currentDecodeTokSec: 0,
    contextTokens: 0,
    taskProgress: 0,
    activeStepIndex: 0,
    weightsGiB: 0,
    kvGiB: 0,
    actGiB: 0,
    interGiB: 0,
    runtimeGiB: 0,
    metalGiB: 0,
    cpuUtil: 6,
    gpuUtil: 2,
    bwUsageGBs: 8,
    ssdReadMBs: 0,
    ssdWriteMBs: 0,
    multimodal: null,
    stepDt: 0,
  });

  // Handle unsupported / unverified workloads honestly
  if (
    simModels.length === 0 ||
    workloadResult.overallStatus === 'unsupported' ||
    workloadResult.overallStatus === 'unverified'
  ) {
    completedNormally = false;
    failedReason =
      workloadResult.overallStatus === 'unverified'
        ? 'Selected workload includes a model unverified on Apple Silicon — live timing cannot be fabricated.'
        : 'Selected workload is unsupported on this runtime configuration.';
    failedReasonJa =
      workloadResult.overallStatus === 'unverified'
        ? 'Apple Silicon 動作未検証モデルを含むため、架空の実行速度・完了時間を生成できません。'
        : '選択されたモデル・バックエンド構成はこの環境では非対応です。';
    t += simConfig.dtSec;
    pushEvent(
      'unsupported_failure',
      'error',
      'unsupported',
      'Execution Blocked (Unverified / Unsupported)',
      '実行不可（未検証 / 非対応）',
      failedReason,
      failedReasonJa,
    );
    emitSnapshot({
      phase: 'unsupported',
      activeModelId: primarySimModel?.modelId ?? null,
      activeModelName: primarySimModel?.modelName ?? 'Unverified',
      activeCategory: primarySimModel?.category ?? 'language',
      currentDecodeTokSec: null,
      contextTokens: 0,
      taskProgress: 0,
      activeStepIndex: 0,
      weightsGiB: 0,
      kvGiB: 0,
      actGiB: 0,
      interGiB: 0,
      runtimeGiB: 0,
      metalGiB: 0,
      cpuUtil: 4,
      gpuUtil: 0,
      bwUsageGBs: 4,
      ssdReadMBs: 0,
      ssdWriteMBs: 0,
      multimodal: null,
      stepDt: simConfig.dtSec,
    });
  } else if (isMultimodalOrCustom) {
    // ------------------------------------------------------------------
    // MULTI-MODEL / MULTIMODAL PIPELINE & CONCURRENT EXECUTION ENGINE
    // ------------------------------------------------------------------
    const residentModels = new Map<string, (typeof simModels)[number]>();
    const totalStages = simModels.length;

    for (let sIdx = 0; sIdx < totalStages; sIdx++) {
      const sm = simModels[sIdx]!;
      const item = activeItems.find((x) => x.instanceId === sm.instanceId);
      const stepStart = t;

      // Load weights from SSD if not already resident
      if (!residentModels.has(sm.instanceId)) {
        const loadDur = Math.max(0.45, sm.memory.storageFootprintGB / Math.max(1.5, ssdSpeedGBs));
        totalModelLoadSec += loadDur;
        pushEvent(
          'model_load_start',
          'info',
          'model_load',
          `Loading ${sm.modelName}`,
          `${sm.modelName} をロード開始`,
          `${sm.memory.modelWeightsGiB.toFixed(1)} GiB weights @ ${ssdSpeedGBs.toFixed(1)} GB/s SSD`,
          `ウェイト ${sm.memory.modelWeightsGiB.toFixed(1)} GiB を SSD (${ssdSpeedGBs.toFixed(1)} GB/s) から読込`,
        );

        const loadSteps = Math.max(2, Math.ceil(loadDur / simConfig.dtSec));
        const subDt = loadDur / loadSteps;
        const baseResidentW = Array.from(residentModels.values()).reduce(
          (sum, r) => sum + r.memory.modelWeightsGiB,
          0,
        );
        const baseResidentRt = Array.from(residentModels.values()).reduce(
          (sum, r) => sum + r.memory.runtimeOverheadGiB * 0.4,
          0,
        );

        for (let i = 1; i <= loadSteps; i++) {
          t += subDt;
          const frac = i / loadSteps;
          const wNow = baseResidentW + sm.memory.modelWeightsGiB * frac;
          const press = emitSnapshot({
            phase: 'model_load',
            activeModelId: sm.modelId,
            activeModelName: sm.modelName,
            activeCategory: sm.category,
            currentDecodeTokSec: 0,
            contextTokens: 0,
            taskProgress: (sIdx + frac * 0.15) / totalStages,
            activeStepIndex: sIdx,
            weightsGiB: wNow,
            kvGiB: 0,
            actGiB: 0,
            interGiB: 0,
            runtimeGiB: baseResidentRt + sm.memory.runtimeOverheadGiB,
            metalGiB: sm.memory.metalBuffersGiB * frac,
            cpuUtil: 38,
            gpuUtil: 12,
            bwUsageGBs: ssdSpeedGBs * 1.4,
            ssdReadMBs: ssdSpeedGBs * 1000,
            ssdWriteMBs: 0,
            multimodal: null,
            stepDt: subDt,
          });
          if (press.metalOom) {
            completedNormally = false;
            failedReason = `Metal GPU Out of Memory while loading ${sm.modelName} (${wNow.toFixed(1)} GiB weights exceeded ${workloadResult.memory.gpuWorkingSetLimitGiB.toFixed(1)} GiB GPU working set).`;
            failedReasonJa = `${sm.modelName} のロード中に Metal GPU メモリ不足（OOM）が発生しました（GPU上限 ${workloadResult.memory.gpuWorkingSetLimitGiB.toFixed(1)} GiB を超過）。`;
            pushEvent('oom_failure', 'error', 'oom_failed', 'Metal OOM Failure', 'メモリ不足で失敗', failedReason, failedReasonJa);
            emitSnapshot({
              phase: 'oom_failed',
              activeModelId: sm.modelId,
              activeModelName: sm.modelName,
              activeCategory: sm.category,
              currentDecodeTokSec: null,
              contextTokens: 0,
              taskProgress: (sIdx + frac * 0.15) / totalStages,
              activeStepIndex: sIdx,
              weightsGiB: wNow,
              kvGiB: 0,
              actGiB: 0,
              interGiB: 0,
              runtimeGiB: baseResidentRt + sm.memory.runtimeOverheadGiB,
              metalGiB: sm.memory.metalBuffersGiB * frac,
              cpuUtil: 15,
              gpuUtil: 0,
              bwUsageGBs: 8,
              ssdReadMBs: 0,
              ssdWriteMBs: 0,
              multimodal: null,
              stepDt: 0,
            });
            stepTimings.push({ stepIndex: sIdx, startSec: stepStart, endSec: t, failed: true });
            break;
          }
        }
        if (!completedNormally) break;
        residentModels.set(sm.instanceId, sm);
        pushEvent(
          'model_loaded',
          'success',
          'model_load',
          `Loaded ${sm.modelName}`,
          `${sm.modelName} ロード完了`,
          `Loaded in ${loadDur.toFixed(2)}s`,
          `${loadDur.toFixed(2)}秒でメモリ常駐完了`,
        );
      }

      // Execute stage according to model category
      const stagePhase: SimulationPhase =
        sm.category === 'image_generation'
          ? 'diffusion_denoise'
          : sm.category === 'video_generation'
            ? 'video_render'
            : sm.category === 'music_generation' || sm.category === 'audio_speech'
              ? 'audio_synth'
              : sm.category === 'embedding_reranking'
                ? 'embedding_batch'
                : 'decode';

      const estSec = Math.max(1.2, Math.min(180, sm.performance.estimatedRunSec?.mid ?? 8.0));
      const runSteps = Math.max(4, Math.ceil(estSec / simConfig.dtSec));
      const subDt = estSec / runSteps;
      const totalResidentW = Array.from(residentModels.values()).reduce(
        (sum, r) => sum + r.memory.modelWeightsGiB,
        0,
      );
      const totalResidentRt = Array.from(residentModels.values()).reduce(
        (sum, r) => sum + r.memory.runtimeOverheadGiB * 0.45,
        0,
      );
      const decodeRate = sm.performance.decodeTokSec?.mid ?? null;
      const stepOutTokens = agentSteps[sIdx]?.outputTokens ?? 0;

      for (let i = 1; i <= runSteps; i++) {
        t += subDt;
        const frac = i / runSteps;
        if (stepOutTokens > 0) {
          totalTokensGenerated += stepOutTokens / runSteps;
          if (firstTtftSec === null && i === 1) firstTtftSec = t;
          if (decodeRate) {
            decodeWeightedSum += decodeRate * thermal.throttleFactor * subDt;
            decodeTimeSum += subDt;
          }
        }
        const mm: MultimodalProgressState = {
          category: sm.category,
          modelName: sm.modelName,
          step: Math.round((item?.params.inferenceSteps ?? item?.params.videoSteps ?? 20) * frac),
          totalSteps: item?.params.inferenceSteps ?? item?.params.videoSteps ?? 20,
          framesDone: Math.round((sm.performance.videoFrames ?? 64) * frac),
          totalFrames: sm.performance.videoFrames ?? 64,
          audioGenSec: Number(
            ((item?.params.musicDurationSec ?? item?.params.audioDurationSec ?? 60) * frac).toFixed(1),
          ),
          audioTargetSec: item?.params.musicDurationSec ?? item?.params.audioDurationSec ?? 60,
          docsDone: Math.round((item?.params.embedDocCount ?? 500) * frac),
          totalDocs: item?.params.embedDocCount ?? 500,
          resolutionLabel:
            sm.category === 'image_generation'
              ? `${item?.params.imageWidth ?? 1024}×${item?.params.imageHeight ?? 1024}`
              : sm.category === 'video_generation'
                ? `${item?.params.videoWidth ?? 832}×${item?.params.videoHeight ?? 480}`
                : undefined,
          rtf: sm.performance.musicRtf?.mid ?? sm.performance.audioRtf?.mid ?? null,
          progress: frac,
        };

        const press = emitSnapshot({
          phase: stagePhase,
          activeModelId: sm.modelId,
          activeModelName: sm.modelName,
          activeCategory: sm.category,
          currentDecodeTokSec: decodeRate ? decodeRate * thermal.throttleFactor : null,
          contextTokens: stagePhase === 'decode' ? Math.round(1200 + stepOutTokens * frac) : 0,
          taskProgress: (sIdx + 0.15 + frac * 0.8) / totalStages,
          activeStepIndex: sIdx,
          weightsGiB: totalResidentW,
          kvGiB: sm.memory.kvCacheGiB * (0.25 + 0.75 * frac),
          actGiB: sm.memory.activationsGiB,
          interGiB: sm.memory.intermediateTensorsGiB,
          runtimeGiB: totalResidentRt + sm.memory.runtimeOverheadGiB * 0.55,
          metalGiB: sm.memory.metalBuffersGiB,
          cpuUtil: 24 + (stagePhase === 'embedding_batch' ? 18 : 0),
          gpuUtil: 88,
          bwUsageGBs: effectiveSoc.memoryBandwidthGBs * 0.74,
          ssdReadMBs: 0,
          ssdWriteMBs: 0,
          multimodal: mm,
          stepDt: subDt,
        });
        if (press.metalOom) {
          completedNormally = false;
          failedReason = `Metal GPU allocation failed during ${sm.modelName} execution (${sm.memory.totalModelGiB.toFixed(1)} GiB active exceeded GPU ceiling).`;
          failedReasonJa = `${sm.modelName} 実行中に Metal GPU メモリ割り当てが失敗しました（OOM）。`;
          pushEvent('oom_failure', 'error', 'oom_failed', 'Metal OOM Failure', 'メモリ不足で失敗', failedReason, failedReasonJa);
          emitSnapshot({
            phase: 'oom_failed',
            activeModelId: sm.modelId,
            activeModelName: sm.modelName,
            activeCategory: sm.category,
            currentDecodeTokSec: null,
            contextTokens: 0,
            taskProgress: (sIdx + 0.15 + frac * 0.8) / totalStages,
            activeStepIndex: sIdx,
            weightsGiB: totalResidentW,
            kvGiB: sm.memory.kvCacheGiB * frac,
            actGiB: sm.memory.activationsGiB,
            interGiB: sm.memory.intermediateTensorsGiB,
            runtimeGiB: totalResidentRt,
            metalGiB: sm.memory.metalBuffersGiB,
            cpuUtil: 10,
            gpuUtil: 0,
            bwUsageGBs: 8,
            ssdReadMBs: 0,
            ssdWriteMBs: 0,
            multimodal: mm,
            stepDt: 0,
          });
          stepTimings.push({ stepIndex: sIdx, startSec: stepStart, endSec: t, failed: true });
          break;
        }
      }
      if (!completedNormally) break;

      // Unload if Sequential or Pipeline with keepLoadedAfterStep === false
      const shouldUnload =
        input.mode === 'sequential' ||
        (input.mode === 'pipeline' && item && !item.keepLoadedAfterStep);
      if (shouldUnload && sIdx < totalStages - 1) {
        t += 0.35;
        residentModels.delete(sm.instanceId);
        pushEvent(
          'model_unloaded',
          'info',
          'model_unload',
          `Unloaded ${sm.modelName}`,
          `${sm.modelName} をメモリ解放`,
          `Released ${sm.memory.modelWeightsGiB.toFixed(1)} GiB weights before next stage`,
          `次ステージ前に ${sm.memory.modelWeightsGiB.toFixed(1)} GiB を解放`,
        );
        emitSnapshot({
          phase: 'model_unload',
          activeModelId: sm.modelId,
          activeModelName: sm.modelName,
          activeCategory: sm.category,
          currentDecodeTokSec: 0,
          contextTokens: 0,
          taskProgress: (sIdx + 0.98) / totalStages,
          activeStepIndex: sIdx,
          weightsGiB: Array.from(residentModels.values()).reduce(
            (sum, r) => sum + r.memory.modelWeightsGiB,
            0,
          ),
          kvGiB: 0,
          actGiB: 0,
          interGiB: 0,
          runtimeGiB: 0.4,
          metalGiB: 0.2,
          cpuUtil: 18,
          gpuUtil: 5,
          bwUsageGBs: 20,
          ssdReadMBs: 0,
          ssdWriteMBs: 0,
          multimodal: null,
          stepDt: 0.35,
        });
      }
      stepTimings.push({ stepIndex: sIdx, startSec: stepStart, endSec: t });
    }
  } else if (primarySimModel && primaryItem && primaryModelSpec) {
    // ------------------------------------------------------------------
    // LLM STREAMING / CODING AGENT / MEMORY STRESS DETERMINISTIC ENGINE
    // ------------------------------------------------------------------
    const baseWeightsGiB = workloadResult.memory.modelWeightsGiB;
    const baseRuntimeGiB = workloadResult.memory.runtimeOverheadGiB;
    const baseMetalGiB = workloadResult.memory.metalBuffersGiB;
    const baseActGiB = workloadResult.memory.activationsGiB;
    const baseInterGiB = workloadResult.memory.intermediateTensorsGiB;

    const loadDurSec = Math.max(
      0.55,
      primarySimModel.performance.modelLoadSec?.mid ??
        workloadResult.memory.storageRequiredGB / Math.max(1.5, ssdSpeedGBs),
    );
    totalModelLoadSec = loadDurSec;

    pushEvent(
      'model_load_start',
      'info',
      'model_load',
      `Loading ${primarySimModel.modelName}`,
      `${primarySimModel.modelName} を読込中`,
      `${baseWeightsGiB.toFixed(1)} GiB unified weights from NVMe SSD (${ssdSpeedGBs.toFixed(1)} GB/s)`,
      `NVMe SSD (${ssdSpeedGBs.toFixed(1)} GB/s) から ${baseWeightsGiB.toFixed(1)} GiB をロード`,
    );

    // Phase 1: Model Load from SSD -> Unified Memory
    const loadSteps = Math.max(3, Math.ceil(loadDurSec / simConfig.dtSec));
    const loadDt = loadDurSec / loadSteps;
    for (let i = 1; i <= loadSteps; i++) {
      t += loadDt;
      const frac = i / loadSteps;
      const press = emitSnapshot({
        phase: 'model_load',
        activeModelId: primarySimModel.modelId,
        activeModelName: primarySimModel.modelName,
        activeCategory: primarySimModel.category,
        currentDecodeTokSec: 0,
        contextTokens: 0,
        taskProgress: frac * 0.08,
        activeStepIndex: 0,
        weightsGiB: baseWeightsGiB * frac,
        kvGiB: 0,
        actGiB: 0,
        interGiB: 0,
        runtimeGiB: baseRuntimeGiB * Math.min(1, frac * 1.4),
        metalGiB: baseMetalGiB * frac,
        cpuUtil: 35,
        gpuUtil: 10,
        bwUsageGBs: ssdSpeedGBs * 1.5,
        ssdReadMBs: ssdSpeedGBs * 1000,
        ssdWriteMBs: 0,
        multimodal: null,
        stepDt: loadDt,
      });

      if (press.metalOom) {
        completedNormally = false;
        failedReason = `Metal GPU Out of Memory while loading ${primarySimModel.modelName} (${(baseWeightsGiB * frac).toFixed(1)} GiB exceeded ${workloadResult.memory.gpuWorkingSetLimitGiB.toFixed(1)} GiB Metal limit).`;
        failedReasonJa = `${primarySimModel.modelName} のロード中に Metal GPU 上限（${workloadResult.memory.gpuWorkingSetLimitGiB.toFixed(1)} GiB）を超過し実行失敗しました。`;
        pushEvent('oom_failure', 'error', 'oom_failed', 'Metal OOM During Load', 'ロード時メモリ不足（OOM）', failedReason, failedReasonJa);
        emitSnapshot({
          phase: 'oom_failed',
          activeModelId: primarySimModel.modelId,
          activeModelName: primarySimModel.modelName,
          activeCategory: primarySimModel.category,
          currentDecodeTokSec: null,
          contextTokens: 0,
          taskProgress: frac * 0.08,
          activeStepIndex: 0,
          weightsGiB: baseWeightsGiB * frac,
          kvGiB: 0,
          actGiB: 0,
          interGiB: 0,
          runtimeGiB: baseRuntimeGiB,
          metalGiB: baseMetalGiB * frac,
          cpuUtil: 8,
          gpuUtil: 0,
          bwUsageGBs: 6,
          ssdReadMBs: 0,
          ssdWriteMBs: 0,
          multimodal: null,
          stepDt: 0,
        });
        break;
      }
    }

    if (completedNormally) {
      pushEvent(
        'model_loaded',
        'success',
        'model_load',
        'Model Resident in Unified Memory',
        'モデルロード完了',
        `${baseWeightsGiB.toFixed(1)} GiB ready in ${loadDurSec.toFixed(2)}s`,
        `${loadDurSec.toFixed(2)}秒で ${baseWeightsGiB.toFixed(1)} GiB をユニファイドメモリへ展開`,
      );

      const basePrefillTokSec = Math.max(40, primarySimModel.performance.prefillTokSec?.mid ?? 450);
      const baseDecodeTokSec = Math.max(2, primarySimModel.performance.decodeTokSec?.mid ?? 25);
      // CPU/SSD scaling factor for local tool steps (strictly separate from LLM tok/s!)
      const cpuToolSpeedFactor = Math.max(
        0.65,
        Math.min(1.45, effectiveSoc.cpuCores.total / 12 * 0.65 + (ssdSpeedGBs / 5.0) * 0.35),
      );

      let runningContextTokens = 0;

      // Helper to calculate accurate KV cache at any dynamic context length using real engine calculator
      const kvAtContext = (ctxTok: number): number => {
        if (ctxTok <= 0) return 0;
        const mem = calculateModelMemory(primaryModelSpec, {
          ...primaryItem.params,
          contextLength: Math.max(256, Math.round(ctxTok)),
        });
        return mem.kvCacheGiB;
      };

      for (let sIdx = 0; sIdx < agentSteps.length; sIdx++) {
        const step = agentSteps[sIdx]!;
        const stepStart = t;
        const progressBase = 0.08 + (sIdx / agentSteps.length) * 0.9;
        const progressSpan = 0.9 / agentSteps.length;

        if (step.isToolStep) {
          pushEvent(
            'tool_start',
            'info',
            'tool_execution',
            step.title,
            step.titleJa,
            `Tool ${step.toolName ?? 'exec'} running on CPU/SSD`,
            `ツール ${step.toolName ?? 'exec'} をCPU/SSDで実行中`,
          );
          const toolDur = Math.max(0.25, step.toolDurationSec / cpuToolSpeedFactor);
          const nSteps = Math.max(2, Math.ceil(toolDur / simConfig.dtSec));
          const subDt = toolDur / nSteps;
          const curKv = kvAtContext(runningContextTokens);
          for (let i = 1; i <= nSteps; i++) {
            t += subDt;
            const frac = i / nSteps;
            emitSnapshot({
              phase: 'tool_execution',
              activeModelId: primarySimModel.modelId,
              activeModelName: primarySimModel.modelName,
              activeCategory: primarySimModel.category,
              currentDecodeTokSec: 0,
              contextTokens: runningContextTokens,
              taskProgress: progressBase + frac * progressSpan,
              activeStepIndex: sIdx,
              weightsGiB: baseWeightsGiB,
              kvGiB: curKv,
              actGiB: baseActGiB * 0.2,
              interGiB: 0,
              runtimeGiB: baseRuntimeGiB,
              metalGiB: baseMetalGiB * 0.7,
              cpuUtil: 68,
              gpuUtil: 6,
              bwUsageGBs: 28,
              ssdReadMBs: step.kind === 'file_read' || step.kind === 'repo_scan' ? 850 : 180,
              ssdWriteMBs: step.kind === 'file_edit' || step.kind === 'fix_patch' ? 140 : 12,
              multimodal: null,
              stepDt: subDt,
            });
          }
          pushEvent(
            'tool_complete',
            'info',
            'tool_execution',
            `${step.title} Complete`,
            `${step.titleJa} 完了`,
            `Completed in ${toolDur.toFixed(2)}s (CPU/SSD)`,
            `${toolDur.toFixed(2)}秒で完了（LLM推論と独立計測）`,
          );
          stepTimings.push({ stepIndex: sIdx, startSec: stepStart, endSec: t });
          continue;
        }

        // LLM Step: Input Processing + Prefill (TTFT) -> Decode Streaming
        const stepPrompt = Math.max(256, step.promptTokens);
        const targetCtxStart = Math.max(runningContextTokens + 300, stepPrompt);
        const prefillTokens = Math.max(256, targetCtxStart - runningContextTokens);
        const kvBeforeDecode = kvAtContext(targetCtxStart);

        // Quick prefill pressure check
        const prePressCheck = evaluateMemoryPressure({
          physicalMemoryGiB: input.config.memoryGiB,
          gpuWorkingSetLimitGiB: workloadResult.memory.gpuWorkingSetLimitGiB,
          totalAiGpuGiB:
            baseWeightsGiB + kvBeforeDecode + baseActGiB + baseInterGiB + baseMetalGiB + baseRuntimeGiB * 0.6,
          osAndAppsGiB: input.systemMemory.osMemoryGiB + input.systemMemory.residentAppsGiB,
          safetyMarginGiB: input.systemMemory.safetyMarginGiB,
        });

        const effectivePrefill = Math.max(
          25,
          basePrefillTokSec * thermal.throttleFactor * Math.max(0.35, prePressCheck.swapSpeedPenalty || 0.35),
        );
        const prefillDur = Math.max(0.2, prefillTokens / effectivePrefill);

        if (sIdx === 0 || simConfig.scenarioId === 'memory_stress') {
          pushEvent(
            'prefill_start',
            'info',
            'prefill',
            `Prefill ${targetCtxStart.toLocaleString()} ctx`,
            `Prefill開始（${targetCtxStart.toLocaleString()} tok）`,
            `KV cache expanding to ${kvBeforeDecode.toFixed(2)} GiB`,
            `KVキャッシュを ${kvBeforeDecode.toFixed(2)} GiB へ拡張`,
          );
        }

        const preSteps = Math.max(2, Math.ceil(prefillDur / simConfig.dtSec));
        const preDt = prefillDur / preSteps;
        for (let i = 1; i <= preSteps; i++) {
          t += preDt;
          const frac = i / preSteps;
          const ctxNow = runningContextTokens + prefillTokens * frac;
          const kvNow = kvAtContext(ctxNow);
          const press = emitSnapshot({
            phase: i === 1 && frac < 0.35 ? 'input_processing' : 'prefill',
            activeModelId: primarySimModel.modelId,
            activeModelName: primarySimModel.modelName,
            activeCategory: primarySimModel.category,
            currentDecodeTokSec: 0,
            contextTokens: ctxNow,
            taskProgress: progressBase + frac * progressSpan * 0.25,
            activeStepIndex: sIdx,
            weightsGiB: baseWeightsGiB,
            kvGiB: kvNow,
            actGiB: baseActGiB * 1.15,
            interGiB: baseInterGiB * 1.2,
            runtimeGiB: baseRuntimeGiB,
            metalGiB: baseMetalGiB,
            cpuUtil: 26,
            gpuUtil: 96,
            bwUsageGBs: effectiveSoc.memoryBandwidthGBs * 0.62,
            ssdReadMBs: 0,
            ssdWriteMBs: 0,
            multimodal: null,
            stepDt: preDt,
          });
          if (press.metalOom) {
            completedNormally = false;
            failedReason = `Metal GPU Out of Memory at ${Math.round(ctxNow).toLocaleString()} context tokens (KV cache ${kvNow.toFixed(1)} GiB + weights ${baseWeightsGiB.toFixed(1)} GiB exceeded ${workloadResult.memory.gpuWorkingSetLimitGiB.toFixed(1)} GiB GPU working set).`;
            failedReasonJa = `コンテキスト ${Math.round(ctxNow).toLocaleString()} tok 到達時に Metal GPU 上限（${workloadResult.memory.gpuWorkingSetLimitGiB.toFixed(1)} GiB）を超過し実行失敗しました（OOM）。`;
            pushEvent('oom_failure', 'error', 'oom_failed', 'Context OOM Failure', 'コンテキスト拡大でOOM失敗', failedReason, failedReasonJa);
            emitSnapshot({
              phase: 'oom_failed',
              activeModelId: primarySimModel.modelId,
              activeModelName: primarySimModel.modelName,
              activeCategory: primarySimModel.category,
              currentDecodeTokSec: null,
              contextTokens: ctxNow,
              taskProgress: progressBase + frac * progressSpan * 0.25,
              activeStepIndex: sIdx,
              weightsGiB: baseWeightsGiB,
              kvGiB: kvNow,
              actGiB: baseActGiB,
              interGiB: baseInterGiB,
              runtimeGiB: baseRuntimeGiB,
              metalGiB: baseMetalGiB,
              cpuUtil: 10,
              gpuUtil: 0,
              bwUsageGBs: 6,
              ssdReadMBs: 0,
              ssdWriteMBs: 0,
              multimodal: null,
              stepDt: 0,
            });
            stepTimings.push({ stepIndex: sIdx, startSec: stepStart, endSec: t, failed: true });
            break;
          }
        }
        if (!completedNormally) break;

        runningContextTokens = targetCtxStart;

        if (firstTtftSec === null) {
          firstTtftSec = t - stepStart;
          pushEvent(
            'first_token',
            'success',
            'ttft',
            `First Token (TTFT ${firstTtftSec.toFixed(2)}s)`,
            `初回トークン到達（TTFT ${firstTtftSec.toFixed(2)}秒）`,
            `Decode streaming begins on ${effectiveSoc.shortName}`,
            `${effectiveSoc.shortName} でトークンストリーミング開始`,
          );
        }

        // Decode phase: advance token count at realistic bandwidth-limited rate * thermal * swap penalty
        let stepTokensRemaining = step.outputTokens;
        let stepTokensDone = 0;
        let safetyCounter = 0;
        while (stepTokensRemaining > 0.01 && safetyCounter < 4000) {
          safetyCounter += 1;
          const kvNow = kvAtContext(runningContextTokens);
          const pressProbe = evaluateMemoryPressure({
            physicalMemoryGiB: input.config.memoryGiB,
            gpuWorkingSetLimitGiB: workloadResult.memory.gpuWorkingSetLimitGiB,
            totalAiGpuGiB:
              baseWeightsGiB + kvNow + baseActGiB * 0.65 + baseMetalGiB + baseRuntimeGiB * 0.6,
            osAndAppsGiB: input.systemMemory.osMemoryGiB + input.systemMemory.residentAppsGiB,
            safetyMarginGiB: input.systemMemory.safetyMarginGiB,
          });
          if (pressProbe.metalOom) {
            completedNormally = false;
            failedReason = `Metal GPU Out of Memory during decode at ${Math.round(runningContextTokens).toLocaleString()} context tokens.`;
            failedReasonJa = `生成中のコンテキスト ${Math.round(runningContextTokens).toLocaleString()} tok で Metal GPU メモリ不足（OOM）が発生しました。`;
            pushEvent('oom_failure', 'error', 'oom_failed', 'Decode OOM Failure', '生成中にOOM失敗', failedReason, failedReasonJa);
            emitSnapshot({
              phase: 'oom_failed',
              activeModelId: primarySimModel.modelId,
              activeModelName: primarySimModel.modelName,
              activeCategory: primarySimModel.category,
              currentDecodeTokSec: null,
              contextTokens: runningContextTokens,
              taskProgress:
                progressBase + progressSpan * (0.25 + 0.75 * (stepTokensDone / Math.max(1, step.outputTokens))),
              activeStepIndex: sIdx,
              weightsGiB: baseWeightsGiB,
              kvGiB: kvNow,
              actGiB: baseActGiB * 0.6,
              interGiB: 0,
              runtimeGiB: baseRuntimeGiB,
              metalGiB: baseMetalGiB,
              cpuUtil: 10,
              gpuUtil: 0,
              bwUsageGBs: 6,
              ssdReadMBs: 0,
              ssdWriteMBs: 0,
              multimodal: null,
              stepDt: 0,
            });
            stepTimings.push({ stepIndex: sIdx, startSec: stepStart, endSec: t, failed: true });
            break;
          }

          // Context-length slight decode slowdown + thermal + swap penalty + tiny deterministic micro-variance
          const ctxPenalty = 1 / (1 + kvNow / Math.max(8, baseWeightsGiB * 1.8));
          const liveTokSec = Math.max(
            1.2,
            baseDecodeTokSec *
              ctxPenalty *
              thermal.throttleFactor *
              pressProbe.swapSpeedPenalty *
              (1 + seededJitter(rng, 0.025)),
          );
          const maxStepDt = stepTokensRemaining / liveTokSec;
          const stepDt = Math.min(simConfig.dtSec, maxStepDt);
          const generatedNow = Math.min(stepTokensRemaining, liveTokSec * stepDt);

          t += stepDt;
          stepTokensRemaining -= generatedNow;
          stepTokensDone += generatedNow;
          totalTokensGenerated += generatedNow;
          runningContextTokens += generatedNow;
          decodeWeightedSum += liveTokSec * stepDt;
          decodeTimeSum += stepDt;

          const frac = stepTokensDone / Math.max(1, step.outputTokens);
          emitSnapshot({
            phase: stepTokensDone <= generatedNow * 1.1 && sIdx === 0 ? 'ttft' : 'decode',
            activeModelId: primarySimModel.modelId,
            activeModelName: primarySimModel.modelName,
            activeCategory: primarySimModel.category,
            currentDecodeTokSec: liveTokSec,
            contextTokens: runningContextTokens,
            taskProgress: progressBase + progressSpan * (0.25 + 0.75 * frac),
            activeStepIndex: sIdx,
            weightsGiB: baseWeightsGiB,
            kvGiB: kvAtContext(runningContextTokens),
            actGiB: baseActGiB * 0.65,
            interGiB: baseInterGiB * 0.35,
            runtimeGiB: baseRuntimeGiB,
            metalGiB: baseMetalGiB,
            cpuUtil: 16,
            gpuUtil: Math.min(99, 76 + Math.min(20, (effectiveSoc.memoryBandwidthGBs / 600) * 16)),
            bwUsageGBs: effectiveSoc.memoryBandwidthGBs * 0.78 * pressProbe.swapSpeedPenalty,
            ssdReadMBs: 0,
            ssdWriteMBs: 0,
            multimodal: null,
            stepDt,
          });
        }
        if (!completedNormally) break;
        stepTimings.push({ stepIndex: sIdx, startSec: stepStart, endSec: t });
      }
    }
  }

  // Final completion state + brief post-run thermal settle
  if (completedNormally) {
    pushEvent(
      'task_completed',
      'success',
      'completed',
      `Completed in ${t.toFixed(1)}s`,
      `${t.toFixed(1)}秒でタスク完了`,
      `${Math.round(totalTokensGenerated)} tokens · peak ${peakMemoryGiB.toFixed(1)} GiB`,
      `${Math.round(totalTokensGenerated)} tok 生成 · ピークメモリ ${peakMemoryGiB.toFixed(1)} GiB`,
    );
    const lastSnap = snapshots[snapshots.length - 1]!;
    emitSnapshot({
      phase: 'completed',
      activeModelId: lastSnap.activeModelId,
      activeModelName: lastSnap.activeModelName,
      activeCategory: lastSnap.activeCategory,
      currentDecodeTokSec: 0,
      contextTokens: lastSnap.contextTokens,
      taskProgress: 1,
      activeStepIndex: Math.max(0, agentSteps.length - 1),
      weightsGiB: input.mode === 'sequential' ? 0 : lastSnap.memoryBreakdown.modelWeightsGiB,
      kvGiB: input.mode === 'sequential' ? 0 : lastSnap.memoryBreakdown.kvCacheGiB,
      actGiB: 0,
      interGiB: 0,
      runtimeGiB: input.mode === 'sequential' ? 0 : lastSnap.memoryBreakdown.runtimeOverheadGiB,
      metalGiB: input.mode === 'sequential' ? 0 : lastSnap.memoryBreakdown.metalBuffersGiB * 0.5,
      cpuUtil: 6,
      gpuUtil: 2,
      bwUsageGBs: 8,
      ssdReadMBs: 0,
      ssdWriteMBs: 0,
      multimodal: lastSnap.multimodal ? { ...lastSnap.multimodal, progress: 1 } : null,
      stepDt: 0,
    });
  }

  const totalDurationSec = Number(Math.max(0.25, t).toFixed(2));
  const avgDecodeTokSec =
    decodeTimeSum > 0 ? Number((decodeWeightedSum / decodeTimeSum).toFixed(1)) : null;
  const lastSnapshot = snapshots[snapshots.length - 1]!;

  return {
    id: `${input.machineId}-${simConfig.scenarioId}-${simConfig.seed}`,
    seed: simConfig.seed,
    dataVersion: input.dataVersion,
    machineId: input.machineId,
    workloadId,
    scenarioId: simConfig.scenarioId,
    config: input.config,
    macFamily: input.macFamily,
    soc: effectiveSoc,
    operationalMode: input.mode,
    systemMemory: input.systemMemory,
    workloadItems: activeItems,
    workloadResult,
    simConfig,
    dtSec: simConfig.dtSec,
    totalDurationSec,
    snapshots,
    events,
    agentSteps,
    stepTimings,
    summary: {
      totalDurationSec,
      modelLoadSec: Number(totalModelLoadSec.toFixed(2)),
      ttftSec: firstTtftSec !== null ? Number(firstTtftSec.toFixed(2)) : null,
      avgDecodeTokSec,
      totalTokensGenerated: Math.round(totalTokensGenerated),
      peakMemoryGiB: Number(peakMemoryGiB.toFixed(2)),
      peakSwapGiB: Number(peakSwapGiB.toFixed(2)),
      peakTempC: Number(peakTempC.toFixed(1)),
      peakFanRpm: input.macFamily.hasFan ? Math.round(peakFanRpm) : 0,
      avgPowerWatts: lastSnapshot.avgPowerWatts,
      totalEnergyWh: Number(totalEnergyWh.toFixed(4)),
      finalBatteryPct: lastSnapshot.batteryLevelPct,
      completedNormally,
      failedReason,
      failedReasonJa,
      status: completedNormally ? workloadResult.overallStatus : lastSnapshot.status,
      confidence: workloadResult.overallConfidence,
    },
  };
}

function lerp(a: number, b: number, alpha: number): number {
  return a + (b - a) * alpha;
}

/**
 * Deterministic O(log N) state lookup at ANY arbitrary simulation timestamp `tSec`.
 * Shared by Live Simulation Player, Race Mode, and Video Studio frame renderer.
 * When `tSec > timeline.totalDurationSec`, cools down / holds final finished state cleanly.
 */
export function getStateAtTime(timeline: SimulationTimeline, tSec: number): TelemetrySnapshot {
  const snaps = timeline.snapshots;
  if (snaps.length === 0) {
    throw new Error('SimulationTimeline contains no snapshots');
  }
  const clamped = Math.max(0, tSec);
  if (clamped <= snaps[0]!.timestampSec) return snaps[0]!;
  const last = snaps[snaps.length - 1]!;
  if (clamped >= last.timestampSec) {
    // Post-finish gentle conceptual cooldown when waiting for a slower Race opponent
    const extraSec = clamped - last.timestampSec;
    if (extraSec <= 0.05 || last.temperatureC === null) return last;
    const ambient = timeline.simConfig.ambientTempC;
    const cooledDie = Number(
      (ambient + 12 + (last.temperatureC - (ambient + 12)) * Math.exp(-extraSec / 18)).toFixed(1),
    );
    const cooledFan =
      timeline.macFamily.hasFan && last.fanRpm !== null
        ? Math.round(last.fanRpm * Math.exp(-extraSec / 12))
        : 0;
    return {
      ...last,
      timestampSec: Number(clamped.toFixed(3)),
      temperatureC: cooledDie,
      fanRpm: cooledFan,
      fanDutyPct: timeline.macFamily.hasFan ? Number((last.fanDutyPct * Math.exp(-extraSec / 12)).toFixed(1)) : 0,
      gpuUtilization: 2,
      cpuUtilization: 5,
      memoryBandwidthUsageGBs: 6,
      currentDecodeTokSec: 0,
    };
  }

  // Binary search bracketing snapshots [lo, hi]
  let lo = 0;
  let hi = snaps.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (snaps[mid]!.timestampSec <= clamped) lo = mid;
    else hi = mid;
  }

  const a = snaps[lo]!;
  const b = snaps[hi]!;
  const span = Math.max(1e-6, b.timestampSec - a.timestampSec);
  const alpha = Math.min(1, Math.max(0, (clamped - a.timestampSec) / span));

  // Do not interpolate across terminal failure/completion boundaries
  if (b.phase === 'oom_failed' || b.phase === 'unsupported') {
    return alpha > 0.98 ? b : a;
  }

  return {
    ...b,
    timestampSec: Number(clamped.toFixed(3)),
    tokensGenerated: Math.round(lerp(a.tokensGenerated, b.tokensGenerated, alpha)),
    contextTokens: Math.round(lerp(a.contextTokens, b.contextTokens, alpha)),
    taskProgress: Number(lerp(a.taskProgress, b.taskProgress, alpha).toFixed(4)),
    memoryUsageGiB: Number(lerp(a.memoryUsageGiB, b.memoryUsageGiB, alpha).toFixed(2)),
    memoryBreakdown: {
      osGiB: a.memoryBreakdown.osGiB,
      residentAppsGiB: a.memoryBreakdown.residentAppsGiB,
      safetyMarginGiB: a.memoryBreakdown.safetyMarginGiB,
      modelWeightsGiB: Number(
        lerp(a.memoryBreakdown.modelWeightsGiB, b.memoryBreakdown.modelWeightsGiB, alpha).toFixed(2),
      ),
      kvCacheGiB: Number(lerp(a.memoryBreakdown.kvCacheGiB, b.memoryBreakdown.kvCacheGiB, alpha).toFixed(2)),
      activationsGiB: Number(
        lerp(a.memoryBreakdown.activationsGiB, b.memoryBreakdown.activationsGiB, alpha).toFixed(2),
      ),
      intermediateTensorsGiB: Number(
        lerp(a.memoryBreakdown.intermediateTensorsGiB, b.memoryBreakdown.intermediateTensorsGiB, alpha).toFixed(2),
      ),
      runtimeOverheadGiB: Number(
        lerp(a.memoryBreakdown.runtimeOverheadGiB, b.memoryBreakdown.runtimeOverheadGiB, alpha).toFixed(2),
      ),
      metalBuffersGiB: Number(
        lerp(a.memoryBreakdown.metalBuffersGiB, b.memoryBreakdown.metalBuffersGiB, alpha).toFixed(2),
      ),
      compressedGiB: Number(
        lerp(a.memoryBreakdown.compressedGiB, b.memoryBreakdown.compressedGiB, alpha).toFixed(2),
      ),
      freeGiB: Number(lerp(a.memoryBreakdown.freeGiB, b.memoryBreakdown.freeGiB, alpha).toFixed(2)),
      shortfallGiB: Number(
        lerp(a.memoryBreakdown.shortfallGiB, b.memoryBreakdown.shortfallGiB, alpha).toFixed(2),
      ),
    },
    swapUsageGiB: Number(lerp(a.swapUsageGiB, b.swapUsageGiB, alpha).toFixed(2)),
    cpuUtilization: Math.round(lerp(a.cpuUtilization, b.cpuUtilization, alpha)),
    gpuUtilization: Math.round(lerp(a.gpuUtilization, b.gpuUtilization, alpha)),
    memoryBandwidthUsageGBs: Number(
      lerp(a.memoryBandwidthUsageGBs, b.memoryBandwidthUsageGBs, alpha).toFixed(1),
    ),
    temperatureC:
      a.temperatureC !== null && b.temperatureC !== null
        ? Number(lerp(a.temperatureC, b.temperatureC, alpha).toFixed(1))
        : b.temperatureC,
    chassisTemperatureC:
      a.chassisTemperatureC !== null && b.chassisTemperatureC !== null
        ? Number(lerp(a.chassisTemperatureC, b.chassisTemperatureC, alpha).toFixed(1))
        : b.chassisTemperatureC,
    fanRpm:
      a.fanRpm !== null && b.fanRpm !== null
        ? Math.round(lerp(a.fanRpm, b.fanRpm, alpha))
        : b.fanRpm,
    fanDutyPct: Number(lerp(a.fanDutyPct, b.fanDutyPct, alpha).toFixed(1)),
    powerWatts:
      a.powerWatts !== null && b.powerWatts !== null
        ? Number(lerp(a.powerWatts, b.powerWatts, alpha).toFixed(1))
        : b.powerWatts,
    energyWh: Number(lerp(a.energyWh, b.energyWh, alpha).toFixed(4)),
    batteryLevelPct:
      a.batteryLevelPct !== null && b.batteryLevelPct !== null
        ? Number(lerp(a.batteryLevelPct, b.batteryLevelPct, alpha).toFixed(2))
        : b.batteryLevelPct,
    multimodal: b.multimodal
      ? {
          ...b.multimodal,
          progress: Number(
            lerp(a.multimodal?.progress ?? 0, b.multimodal.progress, alpha).toFixed(4),
          ),
        }
      : null,
  };
}

/**
 * Synchronized dual-Mac Race builder.
 * Both machines share identical start time (t=0), seed, scenario, workload, and ambient temp.
 * Total race duration spans until BOTH finish (or fail), never prematurely cutting off the slower Mac.
 */
export function buildRaceSimulation(params: {
  machineA: { config: MacConfiguration; macFamily: MacFamily; soc: SocSpec };
  machineB: { config: MacConfiguration; macFamily: MacFamily; soc: SocSpec };
  items: WorkloadItem[];
  mode: OperationalMode;
  modelsById: Map<string, AIModelSpec>;
  socsById: Map<string, SocSpec>;
  benchmarks: BenchmarkRecord[];
  systemMemory: SystemMemorySettings;
  thresholds: SimulationThresholds;
  dataVersion: string;
  simConfig?: Partial<SimulationConfig>;
}): RaceSimulationResult {
  const mergedConfig: SimulationConfig = { ...DEFAULT_SIM_CONFIG, ...(params.simConfig ?? {}) };

  const timelineA = buildSimulationTimeline({
    machineId: 'mac-a',
    workloadId: `race-${mergedConfig.scenarioId}`,
    config: params.machineA.config,
    macFamily: params.machineA.macFamily,
    soc: params.machineA.soc,
    items: params.items,
    mode: params.mode,
    modelsById: params.modelsById,
    socsById: params.socsById,
    benchmarks: params.benchmarks,
    systemMemory: params.systemMemory,
    thresholds: params.thresholds,
    dataVersion: params.dataVersion,
    simConfig: mergedConfig,
  });

  const timelineB = buildSimulationTimeline({
    machineId: 'mac-b',
    workloadId: `race-${mergedConfig.scenarioId}`,
    config: params.machineB.config,
    macFamily: params.machineB.macFamily,
    soc: params.machineB.soc,
    items: params.items,
    mode: params.mode,
    modelsById: params.modelsById,
    socsById: params.socsById,
    benchmarks: params.benchmarks,
    systemMemory: params.systemMemory,
    thresholds: params.thresholds,
    dataVersion: params.dataVersion,
    simConfig: mergedConfig,
  });

  const totalDurationSec = Number(
    Math.max(timelineA.totalDurationSec, timelineB.totalDurationSec).toFixed(2),
  );

  const aOk = timelineA.summary.completedNormally;
  const bOk = timelineB.summary.completedNormally;

  let winnerMachineId: string | 'tie' | null = null;
  let speedupRatio: number | null = null;
  let timeSavedSec: number | null = null;

  if (aOk && !bOk) {
    winnerMachineId = 'mac-a';
  } else if (bOk && !aOk) {
    winnerMachineId = 'mac-b';
  } else if (aOk && bOk) {
    const diff = Math.abs(timelineA.totalDurationSec - timelineB.totalDurationSec);
    if (diff < 0.25) {
      winnerMachineId = 'tie';
      speedupRatio = 1;
      timeSavedSec = 0;
    } else if (timelineA.totalDurationSec < timelineB.totalDurationSec) {
      winnerMachineId = 'mac-a';
      speedupRatio = Number((timelineB.totalDurationSec / Math.max(0.1, timelineA.totalDurationSec)).toFixed(2));
      timeSavedSec = Number(diff.toFixed(1));
    } else {
      winnerMachineId = 'mac-b';
      speedupRatio = Number((timelineA.totalDurationSec / Math.max(0.1, timelineB.totalDurationSec)).toFixed(2));
      timeSavedSec = Number(diff.toFixed(1));
    }
  }

  return {
    raceId: `race-${timelineA.config.id}-vs-${timelineB.config.id}-${mergedConfig.seed}`,
    scenarioId: mergedConfig.scenarioId,
    seed: mergedConfig.seed,
    dataVersion: params.dataVersion,
    timelineA,
    timelineB,
    totalDurationSec,
    winnerMachineId,
    speedupRatio,
    timeSavedSec,
    conditionDiffs: [],
    conditionDiffsJa: [],
  };
}
