import type {
  AIModelSpec,
  BenchmarkRecord,
  MacFamily,
  OperationalMode,
  RecommendationProfile,
  SocSpec,
} from '@/schemas';
import type {
  LandscapePoint,
  MacConfiguration,
  RecommendationResult,
  SimulationThresholds,
  SystemMemorySettings,
  WorkloadItem,
  WorkloadSimulationResult,
} from '@/types';
import { isRunnableStatus } from '../compatibility/evaluator';
import { createDefaultWorkloadParams } from '../constants';
import { simulateWorkload } from '../workloads/simulator';

export function buildMacConfigId(
  macFamilyId: string,
  socId: string,
  memoryGiB: number,
  storageGB: number,
): string {
  return `${macFamilyId}__${socId}__${memoryGiB}g__${storageGB}gb`;
}

export function formatStorageLabel(storageGB: number): string {
  return storageGB >= 1000 ? `${storageGB / 1000}TB` : `${storageGB}GB`;
}

/**
 * Generates every officially valid Apple BTO configuration without ever fabricating
 * impossible SoC + Unified Memory + Storage combinations.
 */
export function generateValidMacConfigurations(
  macs: MacFamily[],
  socsById: Map<string, SocSpec>,
  options: { includeDiscontinued?: boolean; minimalStorageOnly?: boolean } = {},
): MacConfiguration[] {
  const { includeDiscontinued = false, minimalStorageOnly = false } = options;
  const configs: MacConfiguration[] = [];

  for (const mac of macs) {
    if (!includeDiscontinued && mac.status !== 'current') continue;
    for (const bto of mac.btoOptions) {
      const soc = socsById.get(bto.socId);
      if (!soc) continue;

      const storageChoices = minimalStorageOnly
        ? [bto.baseStorageGB]
        : bto.allowedStorageGB;

      for (const mem of bto.allowedMemoryGiB) {
        for (const storage of storageChoices) {
          const memUsd = bto.memoryUpgradeUsd[String(mem)] ?? 0;
          const memJpy = bto.memoryUpgradeJpy[String(mem)] ?? 0;
          const stoUsd = bto.storageUpgradeUsd[String(storage)] ?? 0;
          const stoJpy = bto.storageUpgradeJpy[String(storage)] ?? 0;

          const priceUsd = bto.basePriceUsd !== null ? bto.basePriceUsd + memUsd + stoUsd : null;
          const priceJpy = bto.basePriceJpy !== null ? bto.basePriceJpy + memJpy + stoJpy : null;
          const shortBase = mac.name.replace(/\s*\([^)]*\)\s*/g, '').trim();
          const shortBaseJa = mac.nameJa.replace(/\s*\([^)]*\)\s*/g, '').trim();

          configs.push({
            id: buildMacConfigId(mac.id, soc.id, mem, storage),
            macFamilyId: mac.id,
            socId: soc.id,
            memoryGiB: mem,
            storageGB: storage,
            priceUsd,
            priceJpy,
            priceConfidence: bto.priceConfidence,
            isCurrent: mac.status === 'current',
            label: `${shortBase} · ${soc.shortName} · ${mem}GB · ${formatStorageLabel(storage)}`,
            labelJa: `${shortBaseJa} · ${soc.shortName} · ${mem}GB · ${formatStorageLabel(storage)}`,
          });
        }
      }
    }
  }

  return configs;
}

/**
 * Picks the smallest valid SSD storage tier for a BTO option that holds the workload models + OS cleanly.
 */
export function selectAdequateStorage(allowedStorageGB: number[], requiredModelGB: number): number {
  const needed = requiredModelGB + 120; // models + macOS + working scratch headroom
  const sorted = [...allowedStorageGB].sort((a, b) => a - b);
  return sorted.find((s) => s >= needed) ?? sorted[sorted.length - 1]!;
}

/**
 * Computes Pareto-optimal points maximizing Performance & Memory Headroom while minimizing Price.
 */
export function markParetoOptimal(points: LandscapePoint[]): LandscapePoint[] {
  const runnable = points.filter((p) => isRunnableStatus(p.simulation.overallStatus));
  const pool = runnable.length > 0 ? runnable : points;

  for (const p of points) {
    p.isParetoOptimal = false;
  }

  for (const a of pool) {
    let dominated = false;
    for (const b of pool) {
      if (a.config.id === b.config.id) continue;
      const bCheaperOrEq = b.priceUsd <= a.priceUsd;
      const bMoreHeadroomOrEq = b.headroomGiB >= a.headroomGiB;
      const bFasterOrEq =
        a.performanceValue === null || b.performanceValue === null
          ? true
          : b.performanceValue >= a.performanceValue;

      const strictlyBetter =
        b.priceUsd < a.priceUsd ||
        b.headroomGiB > a.headroomGiB + 0.5 ||
        (a.performanceValue !== null &&
          b.performanceValue !== null &&
          b.performanceValue > a.performanceValue + 0.5);

      if (bCheaperOrEq && bMoreHeadroomOrEq && bFasterOrEq && strictlyBetter) {
        dominated = true;
        break;
      }
    }
    if (!dominated) {
      a.isParetoOptimal = true;
    }
  }

  return points;
}

export interface OptimizeArgs {
  macs: MacFamily[];
  socsById: Map<string, SocSpec>;
  modelsById: Map<string, AIModelSpec>;
  benchmarks: BenchmarkRecord[];
  items: WorkloadItem[];
  mode: OperationalMode;
  systemMemory: SystemMemorySettings;
  thresholds: SimulationThresholds;
  maxBudgetUsd?: number | null;
}

/**
 * Evaluates all valid current Mac BTO configs (auto-sizing storage to fit the selected models)
 * and builds both the 3D/2D Performance Landscape and the 7 auto-recommendations.
 */
export function computeLandscapeAndRecommendations(args: OptimizeArgs): {
  landscape: LandscapePoint[];
  recommendations: Record<RecommendationProfile, RecommendationResult | null>;
} {
  const {
    macs,
    socsById,
    modelsById,
    benchmarks,
    items,
    mode,
    systemMemory,
    thresholds,
    maxBudgetUsd,
  } = args;

  // Estimate storage needed across active items so we pick realistic SSD tiers per SoC+RAM combo
  const baseConfigs = generateValidMacConfigurations(macs, socsById, {
    includeDiscontinued: false,
    minimalStorageOnly: true,
  });

  // Compute approximate model storage needed once
  const firstMac = macs.find((m) => m.status === 'current');
  const firstSoc = firstMac ? socsById.get(firstMac.btoOptions[0]!.socId) : undefined;
  let requiredModelGB = 0;
  if (firstMac && firstSoc && baseConfigs[0]) {
    const probe = simulateWorkload({
      config: baseConfigs[0],
      macFamily: firstMac,
      soc: firstSoc,
      items,
      mode,
      modelsById,
      socsById,
      benchmarks,
      systemMemory,
      thresholds,
    });
    requiredModelGB = probe.memory.storageRequiredGB;
  }

  const macById = new Map(macs.map((m) => [m.id, m]));
  const landscape: LandscapePoint[] = [];

  for (const base of baseConfigs) {
    const macFamily = macById.get(base.macFamilyId)!;
    const soc = socsById.get(base.socId)!;
    const bto = macFamily.btoOptions.find((b) => b.socId === soc.id)!;

    const adequateStorage = selectAdequateStorage(bto.allowedStorageGB, requiredModelGB);
    const memUsd = bto.memoryUpgradeUsd[String(base.memoryGiB)] ?? 0;
    const memJpy = bto.memoryUpgradeJpy[String(base.memoryGiB)] ?? 0;
    const stoUsd = bto.storageUpgradeUsd[String(adequateStorage)] ?? 0;
    const stoJpy = bto.storageUpgradeJpy[String(adequateStorage)] ?? 0;

    if (bto.basePriceUsd === null || bto.basePriceJpy === null) continue;
    const priceUsd = bto.basePriceUsd + memUsd + stoUsd;
    const priceJpy = bto.basePriceJpy + memJpy + stoJpy;

    const shortBase = macFamily.name.replace(/\s*\([^)]*\)\s*/g, '').trim();
    const shortBaseJa = macFamily.nameJa.replace(/\s*\([^)]*\)\s*/g, '').trim();

    const config: MacConfiguration = {
      ...base,
      id: buildMacConfigId(macFamily.id, soc.id, base.memoryGiB, adequateStorage),
      storageGB: adequateStorage,
      priceUsd,
      priceJpy,
      label: `${shortBase} · ${soc.shortName} · ${base.memoryGiB}GB · ${formatStorageLabel(adequateStorage)}`,
      labelJa: `${shortBaseJa} · ${soc.shortName} · ${base.memoryGiB}GB · ${formatStorageLabel(adequateStorage)}`,
    };

    const simulation = simulateWorkload({
      config,
      macFamily,
      soc,
      items,
      mode,
      modelsById,
      socsById,
      benchmarks,
      systemMemory,
      thresholds,
    });

    landscape.push({
      config,
      macFamily,
      soc,
      simulation,
      priceUsd,
      priceJpy,
      performanceValue: simulation.normalizedPerformanceScore,
      headroomGiB: simulation.memory.freeMemoryGiB,
      isParetoOptimal: false,
      isRecommendedFor: [],
    });
  }

  markParetoOptimal(landscape);

  const withinBudget =
    maxBudgetUsd && maxBudgetUsd > 0
      ? landscape.filter((p) => p.priceUsd <= maxBudgetUsd)
      : landscape;
  const searchPool = withinBudget.length > 0 ? withinBudget : landscape;

  const runnableAll = searchPool.filter((p) => isRunnableStatus(p.simulation.overallStatus));
  const comfortableOrRunnable = searchPool.filter(
    (p) => p.simulation.overallStatus === 'comfortable' || p.simulation.overallStatus === 'runnable',
  );
  const viablePool =
    comfortableOrRunnable.length > 0
      ? comfortableOrRunnable
      : runnableAll.length > 0
        ? runnableAll
        : searchPool;

  const hasUnknownPerf = viablePool.every((p) => p.performanceValue === null);

  function buildRecommendation(
    profile: RecommendationProfile,
    point: LandscapePoint | undefined,
    extraEn: string[],
    extraJa: string[],
  ): RecommendationResult | null {
    if (!point) return null;
    point.isRecommendedFor.push(profile);

    const sim = point.simulation;
    const rationale: string[] = [...extraEn];
    const rationaleJa: string[] = [...extraJa];
    const caveats: string[] = [];
    const caveatsJa: string[] = [];

    const modeTitle =
      sim.mode === 'sequential'
        ? 'Sequential'
        : sim.mode === 'resident'
          ? 'Resident'
          : sim.mode === 'concurrent'
            ? 'Concurrent'
            : 'Pipeline';

    if (sim.overallStatus === 'comfortable') {
      rationale.push(
        `Runs all selected models comfortably under ${modeTitle} mode with ${sim.memory.freeMemoryGiB.toFixed(1)} GiB free memory.`,
      );
      rationaleJa.push(
        `${modeTitle}運用で選択モデル全体を快適に実行でき、${sim.memory.freeMemoryGiB.toFixed(1)} GiBの空きメモリ余力があります。`,
      );
    } else if (sim.overallStatus === 'runnable') {
      rationale.push(
        `Meets memory and GPU working set requirements (${sim.memory.freeMemoryGiB.toFixed(1)} GiB free).`,
      );
      rationaleJa.push(
        `必要メモリとGPUワーキングセット要件を満たします（空き ${sim.memory.freeMemoryGiB.toFixed(1)} GiB）。`,
      );
    } else if (sim.overallStatus === 'tight') {
      caveats.push(
        `Tight memory headroom (${sim.memory.freeMemoryGiB.toFixed(1)} GiB free); consider stepping up memory if adding future models.`,
      );
      caveatsJa.push(
        `メモリ余力が少なめ（空き ${sim.memory.freeMemoryGiB.toFixed(1)} GiB）です。将来のモデル追加を見込むなら増設を検討してください。`,
      );
    } else if (sim.overallStatus === 'insufficient_memory') {
      caveats.push(
        `Even the highest-capacity candidate in the current filter falls short by ${sim.memory.shortfallGiB.toFixed(1)} GiB — switch to Sequential mode, lower quantization, or raise budget.`,
      );
      caveatsJa.push(
        `現在の条件ではメモリが ${sim.memory.shortfallGiB.toFixed(1)} GiB 不足します。Sequential運用への変更・量子化の引き下げ・予算上限の見直しをご検討ください。`,
      );
    }

    if (hasUnknownPerf) {
      caveats.push(
        'Selected workload includes Unverified/Unknown performance models; performance optimality cannot be asserted with certainty.',
      );
      caveatsJa.push(
        '未検証または性能推定不能なモデルを含むため、性能最適解として断定はできません（メモリ容量と構成妥当性を基準に選定）。',
      );
    }

    if (point.macFamily.hasFan && sim.totalWorkloadSec && sim.totalWorkloadSec.mid > 45) {
      rationale.push(`Active cooling (${point.macFamily.cooling}) sustains peak GPU clocks on extended generations.`);
      rationaleJa.push(`アクティブ冷却（${point.macFamily.cooling}）により長時間の生成処理でも性能低下を抑えます。`);
    }

    if (point.isParetoOptimal) {
      rationale.push('Lies on the Pareto-optimal frontier (Price × Performance × Memory Headroom).');
      rationaleJa.push('価格・性能・メモリ余力のPareto最適フロンティア上に位置する合理的な構成です。');
    }

    return {
      profile,
      config: point.config,
      simulation: sim,
      isParetoOptimal: point.isParetoOptimal,
      rationale,
      rationaleJa,
      caveats,
      caveatsJa,
    };
  }

  // 1. Minimum Cost
  const minCostPool = runnableAll.length > 0 ? runnableAll : searchPool;
  const minCostPoint = [...minCostPool].sort((a, b) => {
    if (runnableAll.length === 0) {
      // Pick least shortfall first if nothing fits
      const sf = a.simulation.memory.shortfallGiB - b.simulation.memory.shortfallGiB;
      if (Math.abs(sf) > 0.1) return sf;
    }
    return a.priceUsd - b.priceUsd || b.headroomGiB - a.headroomGiB;
  })[0];

  // 2. Best Value (Performance per dollar on Pareto / viable pool)
  const bestValuePoint = [...viablePool].sort((a, b) => {
    const scoreA = ((a.performanceValue ?? 100) * (a.isParetoOptimal ? 1.15 : 1.0)) / Math.pow(a.priceUsd, 0.88);
    const scoreB = ((b.performanceValue ?? 100) * (b.isParetoOptimal ? 1.15 : 1.0)) / Math.pow(b.priceUsd, 0.88);
    return scoreB - scoreA;
  })[0];

  // 3. Balanced (Normalized composite of Price, Performance, Headroom, Cooling)
  const prices = viablePool.map((p) => p.priceUsd);
  const perfs = viablePool.map((p) => p.performanceValue ?? 0);
  const minP = Math.min(...prices, 1);
  const maxP = Math.max(...prices, minP + 1);
  const maxPerf = Math.max(...perfs, 1);

  const balancedPoint = [...viablePool].sort((a, b) => {
    const logMinP = Math.log(minP);
    const logMaxP = Math.log(maxP);
    const comp = (p: LandscapePoint) => {
      // Knee-of-the-curve scoring: strongly favors affordability + diminishing returns above 20 GiB headroom
      const priceNorm = 1 - (Math.log(p.priceUsd) - logMinP) / Math.max(0.01, logMaxP - logMinP);
      const perfNorm = Math.pow((p.performanceValue ?? 0) / maxPerf, 0.72);
      const headNorm = Math.min(1, Math.max(0, p.headroomGiB) / 22);
      const thermalBonus = p.macFamily.hasFan ? 0.08 : 0;
      const paretoBonus = p.isParetoOptimal ? 0.10 : 0;
      return priceNorm * 0.56 + perfNorm * 0.26 + headNorm * 0.18 + thermalBonus + paretoBonus;
    };
    return comp(b) - comp(a);
  })[0];

  // 4. Performance
  const performancePoint = [...viablePool].sort((a, b) => {
    const perfDiff = (b.performanceValue ?? 0) - (a.performanceValue ?? 0);
    if (Math.abs(perfDiff) > 0.5) return perfDiff;
    const bwDiff = b.soc.memoryBandwidthGBs - a.soc.memoryBandwidthGBs;
    if (bwDiff !== 0) return bwDiff;
    return a.priceUsd - b.priceUsd;
  })[0];

  // 5. Headroom
  const headroomPoint = [...viablePool].sort((a, b) => {
    const hDiff = b.headroomGiB - a.headroomGiB;
    if (Math.abs(hDiff) > 1) return hDiff;
    return a.priceUsd - b.priceUsd;
  })[0];

  // 6. Portable (MacBook Air / MacBook Pro)
  const portablePool = viablePool.filter(
    (p) => p.macFamily.formFactor === 'macbook-air' || p.macFamily.formFactor === 'macbook-pro',
  );
  const portableFallback = searchPool.filter(
    (p) => p.macFamily.formFactor === 'macbook-air' || p.macFamily.formFactor === 'macbook-pro',
  );
  const portableCandidates = portablePool.length > 0 ? portablePool : portableFallback;
  const portablePoint = [...portableCandidates].sort((a, b) => {
    if (portablePool.length === 0) {
      const sf = a.simulation.memory.shortfallGiB - b.simulation.memory.shortfallGiB;
      if (Math.abs(sf) > 0.1) return sf;
    }
    const score = (p: LandscapePoint) =>
      (p.macFamily.portabilityScore / 100) * 0.35 +
      ((p.performanceValue ?? 50) / Math.max(1, maxPerf)) * 0.35 +
      (1 - (p.priceUsd - minP) / Math.max(1, maxP - minP)) * 0.30;
    return score(b) - score(a);
  })[0];

  // 7. Desktop (Mac mini / iMac / Mac Studio)
  const desktopPool = viablePool.filter(
    (p) =>
      p.macFamily.formFactor === 'mac-mini' ||
      p.macFamily.formFactor === 'mac-studio' ||
      p.macFamily.formFactor === 'imac',
  );
  const desktopFallback = searchPool.filter(
    (p) =>
      p.macFamily.formFactor === 'mac-mini' ||
      p.macFamily.formFactor === 'mac-studio' ||
      p.macFamily.formFactor === 'imac',
  );
  const desktopCandidates = desktopPool.length > 0 ? desktopPool : desktopFallback;
  const desktopPoint = [...desktopCandidates].sort((a, b) => {
    if (desktopPool.length === 0) {
      const sf = a.simulation.memory.shortfallGiB - b.simulation.memory.shortfallGiB;
      if (Math.abs(sf) > 0.1) return sf;
    }
    const score = (p: LandscapePoint) =>
      ((p.performanceValue ?? 50) / Math.max(1, maxPerf)) * 0.42 +
      (1 - (p.priceUsd - minP) / Math.max(1, maxP - minP)) * 0.33 +
      Math.min(1, Math.max(0, p.headroomGiB) / 48) * 0.25;
    return score(b) - score(a);
  })[0];

  const recommendations: Record<RecommendationProfile, RecommendationResult | null> = {
    minimum_cost: buildRecommendation(
      'minimum_cost',
      minCostPoint,
      ['Lowest-cost valid Apple BTO configuration that accommodates this workload.'],
      ['このワークロードを収容できる最安のApple正規BTO構成です。'],
    ),
    best_value: buildRecommendation(
      'best_value',
      bestValuePoint,
      ['Maximizes estimated AI throughput per dollar across valid configurations.'],
      ['購入価格あたりの推定AI処理性能（費用対性能）が最も高い構成です。'],
    ),
    balanced: buildRecommendation(
      'balanced',
      balancedPoint,
      ['Balances purchase cost, memory bandwidth, thermal headroom, and future flexibility.'],
      ['価格・メモリ帯域・冷却性能・余力のバランスに優れた総合推奨構成です。'],
    ),
    performance: buildRecommendation(
      'performance',
      performancePoint,
      ['Maximizes inference speed and memory bandwidth for shortest workload turnaround.'],
      ['推論速度とメモリ帯域幅を最大化し、処理完了時間を最短にする性能重視構成です。'],
    ),
    headroom: buildRecommendation(
      'headroom',
      headroomPoint,
      ['Maximizes free unified memory for future larger models, longer contexts, or resident multi-model growth.'],
      ['将来の大型モデル追加・長コンテキスト化・複数モデル常駐に備えた最大メモリ余力構成です。'],
    ),
    portable: buildRecommendation(
      'portable',
      portablePoint,
      ['Top mobile MacBook option balancing battery/weight portability with local AI capability.'],
      ['携帯性（重量・バッテリー）とローカルAI実行能力を両立するMacBook推奨構成です。'],
    ),
    desktop: buildRecommendation(
      'desktop',
      desktopPoint,
      ['Desktop-class Mac with quiet sustained active cooling and strong price-to-bandwidth efficiency.'],
      ['安定した長時間冷却と高いコストパフォーマンスを備えた据え置きMac推奨構成です。'],
    ),
  };

  return { landscape, recommendations };
}

export interface UpgradeImpactSummary {
  priceDeltaUsd: number | null;
  priceDeltaJpy: number | null;
  memoryDeltaGiB: number;
  bandwidthDeltaGBs: number;
  newlyRunnableModels: AIModelSpec[];
  newlyUnrunnableModels: AIModelSpec[];
}

/**
 * Evaluates which catalog models unlock (or drop out) when moving from baselineConfig to targetConfig.
 */
export function computeUpgradeImpact(args: {
  baselineSim: WorkloadSimulationResult;
  targetSim: WorkloadSimulationResult;
  allModels: AIModelSpec[];
  socsById: Map<string, SocSpec>;
  benchmarks: BenchmarkRecord[];
  systemMemory: SystemMemorySettings;
  thresholds: SimulationThresholds;
}): UpgradeImpactSummary {
  const { baselineSim, targetSim, allModels, socsById, benchmarks, systemMemory, thresholds } = args;
  const modelsById = new Map(allModels.map((m) => [m.id, m]));

  const newlyRunnableModels: AIModelSpec[] = [];
  const newlyUnrunnableModels: AIModelSpec[] = [];

  for (const model of allModels) {
    if (model.appleSiliconStatus === 'unverified' || model.appleSiliconStatus === 'unsupported') {
      continue;
    }
    const soloItem: WorkloadItem = {
      instanceId: `probe-${model.id}`,
      modelId: model.id,
      enabled: true,
      keepLoadedAfterStep: false,
      color: '#3B82F6',
      params: createDefaultWorkloadParams(model),
    };

    const baseRes = simulateWorkload({
      config: baselineSim.config,
      macFamily: baselineSim.macFamily,
      soc: baselineSim.soc,
      items: [soloItem],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory,
      thresholds,
    });
    const targetRes = simulateWorkload({
      config: targetSim.config,
      macFamily: targetSim.macFamily,
      soc: targetSim.soc,
      items: [soloItem],
      mode: 'sequential',
      modelsById,
      socsById,
      benchmarks,
      systemMemory,
      thresholds,
    });

    const baseOk = isRunnableStatus(baseRes.overallStatus);
    const targetOk = isRunnableStatus(targetRes.overallStatus);

    if (!baseOk && targetOk) newlyRunnableModels.push(model);
    if (baseOk && !targetOk) newlyUnrunnableModels.push(model);
  }

  return {
    priceDeltaUsd:
      baselineSim.config.priceUsd !== null && targetSim.config.priceUsd !== null
        ? targetSim.config.priceUsd - baselineSim.config.priceUsd
        : null,
    priceDeltaJpy:
      baselineSim.config.priceJpy !== null && targetSim.config.priceJpy !== null
        ? targetSim.config.priceJpy - baselineSim.config.priceJpy
        : null,
    memoryDeltaGiB: targetSim.config.memoryGiB - baselineSim.config.memoryGiB,
    bandwidthDeltaGBs: targetSim.soc.memoryBandwidthGBs - baselineSim.soc.memoryBandwidthGBs,
    newlyRunnableModels,
    newlyUnrunnableModels,
  };
}
