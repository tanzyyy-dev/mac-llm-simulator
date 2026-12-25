import { useMemo } from 'react';
import type { LoadedDatasets, WorkloadSimulationResult } from '@/types';
import {
  computeUpgradeImpact,
  simulateWorkload,
} from '@/engine';
import { buildConfigFromSelection, useLabStore } from '@/stores/useLabStore';
import { TRANSLATIONS } from '@/i18n/translations';
import { CompareMetricsChart } from '@/charts/TelemetryCharts';
import { StatusBadge } from '@/components/common/Badges';
import {
  exportComparisonCsv,
  formatDuration,
  formatGiB,
  formatPrice,
  formatPriceDelta,
  formatRange,
  formatStorageGB,
  triggerFileDownload,
} from '@/utils/formatters';
import { Download, Plus, Star, Trash2, X } from 'lucide-react';
import { cn } from '@/utils/cn';

interface Props {
  datasets: LoadedDatasets;
  currentSimulation: WorkloadSimulationResult;
  embedded?: boolean;
}

export function CompareMacsView({ datasets, currentSimulation, embedded = false }: Props) {
  const locale = useLabStore((s) => s.locale);
  const currency = useLabStore((s) => s.currency);
  const theme = useLabStore((s) => s.theme);
  const compareConfigs = useLabStore((s) => s.compareConfigs);
  const compareBaselineId = useLabStore((s) => s.compareBaselineId);
  const items = useLabStore((s) => s.items);
  const operationalMode = useLabStore((s) => s.operationalMode);
  const systemMemory = useLabStore((s) => s.systemMemory);
  const thresholds = useLabStore((s) => s.thresholds);

  const addToCompare = useLabStore((s) => s.addToCompare);
  const removeFromCompare = useLabStore((s) => s.removeFromCompare);
  const setCompareBaseline = useLabStore((s) => s.setCompareBaseline);
  const clearCompare = useLabStore((s) => s.clearCompare);

  const t = TRANSLATIONS[locale];

  const macsById = useMemo(() => new Map(datasets.macs.map((m) => [m.id, m])), [datasets.macs]);
  const socsById = useMemo(() => new Map(datasets.socs.map((s) => [s.id, s])), [datasets.socs]);
  const modelsById = useMemo(() => new Map(datasets.models.map((m) => [m.id, m])), [datasets.models]);

  const simulations = useMemo(() => {
    const out: WorkloadSimulationResult[] = [];
    for (const sel of compareConfigs) {
      const cfg = buildConfigFromSelection(sel, macsById, socsById);
      if (!cfg) continue;
      const macFamily = macsById.get(cfg.macFamilyId)!;
      const soc = socsById.get(cfg.socId)!;
      out.push(
        simulateWorkload({
          config: cfg,
          macFamily,
          soc,
          items,
          mode: operationalMode,
          modelsById,
          socsById,
          benchmarks: datasets.benchmarks,
          systemMemory,
          thresholds,
        }),
      );
    }
    return out;
  }, [compareConfigs, macsById, socsById, modelsById, items, operationalMode, datasets.benchmarks, systemMemory, thresholds]);

  const baselineSim =
    simulations.find((s) => s.config.id === compareBaselineId) ?? simulations[0] ?? null;

  const impactsById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeUpgradeImpact>>();
    if (!baselineSim) return map;
    for (const sim of simulations) {
      if (sim.config.id === baselineSim.config.id) continue;
      map.set(
        sim.config.id,
        computeUpgradeImpact({
          baselineSim,
          targetSim: sim,
          allModels: datasets.models,
          socsById,
          benchmarks: datasets.benchmarks,
          systemMemory,
          thresholds,
        }),
      );
    }
    return map;
  }, [baselineSim, simulations, datasets.models, socsById, datasets.benchmarks, systemMemory, thresholds]);

  const handleExportCsv = () => {
    const csv = exportComparisonCsv(simulations, currency, locale);
    triggerFileDownload(
      `silicon-lab-comparison-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
  };

  return (
    <div className={cn('mx-auto flex w-full flex-col gap-5', embedded ? '' : 'max-w-[1440px] px-4 py-6 sm:px-8')}>
      <div className="surface-card flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5 sm:p-6">
        {!embedded ? (
          <div>
            <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl dark:text-white">{t.compare.title}</h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{t.compare.subtitle}</p>
          </div>
        ) : (
          <p className="text-sm text-zinc-600 dark:text-zinc-300">{t.compare.subtitle}</p>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              addToCompare({
                macFamilyId: currentSimulation.config.macFamilyId,
                socId: currentSimulation.config.socId,
                memoryGiB: currentSimulation.config.memoryGiB,
                storageGB: currentSimulation.config.storageGB,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            {t.compare.addCurrent}
          </button>
          <button
            type="button"
            disabled={simulations.length === 0}
            onClick={handleExportCsv}
            data-testid="export-csv-btn"
            className="surface-soft inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-200 disabled:opacity-40 dark:text-zinc-200 dark:hover:bg-white/15"
          >
            <Download className="h-4 w-4" />
            {t.compare.exportCsv}
          </button>
          {simulations.length > 0 && (
            <button
              type="button"
              onClick={clearCompare}
              className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t.compare.clearAll}
            </button>
          )}
        </div>
      </div>

      {simulations.length === 0 ? (
        <div className="surface-card rounded-3xl p-12 text-center text-base text-zinc-500">
          {t.compare.emptyState}
        </div>
      ) : (
        <>
          {/* Grouped Visual Bar Chart */}
          <div className="surface-card rounded-3xl p-5 sm:p-6">
            <CompareMetricsChart results={simulations} locale={locale} theme={theme} />
          </div>

          {/* Side-by-Side Comparison Matrix */}
          <div className="surface-card overflow-x-auto rounded-3xl">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200/80 dark:border-white/10">
                  <th className="w-44 p-3 font-semibold text-zinc-500 dark:text-zinc-400">
                    {locale === 'ja' ? '評価項目' : 'Metric'}
                  </th>
                  {simulations.map((sim) => {
                    const isBase = baselineSim?.config.id === sim.config.id;
                    return (
                      <th key={sim.config.id} className="p-3 align-top">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-zinc-900 dark:text-white">
                              {locale === 'ja' ? sim.macFamily.nameJa : sim.macFamily.name}
                            </div>
                            <div className="font-mono text-xs text-blue-500 dark:text-blue-400">
                              {sim.soc.shortName} · {sim.config.memoryGiB}GB
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromCompare(sim.config.id)}
                            aria-label={t.compare.remove}
                            className="rounded p-1 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-500"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCompareBaseline(sim.config.id)}
                          className={cn(
                            'mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
                            isBase
                              ? 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-300'
                              : 'bg-zinc-200/70 text-zinc-600 hover:bg-zinc-300 dark:bg-white/10 dark:text-zinc-300',
                          )}
                        >
                          <Star className="h-3 w-3" />
                          {isBase ? t.compare.baseline : t.compare.setAsBaseline}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 dark:divide-white/5">
                <tr>
                  <td className="p-3 font-medium text-zinc-500">{t.compare.metrics.price}</td>
                  {simulations.map((sim) => {
                    const imp = impactsById.get(sim.config.id);
                    return (
                      <td key={sim.config.id} className="p-3 font-mono font-bold tabular-nums">
                        <div>{formatPrice(sim.config.priceUsd, sim.config.priceJpy, currency, locale)}</div>
                        {imp && (
                          <div className="mt-0.5 text-xs font-normal text-zinc-500 dark:text-zinc-400">
                            {formatPriceDelta(imp.priceDeltaUsd, imp.priceDeltaJpy, currency)}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="p-3 font-medium text-zinc-500">{t.compare.metrics.status}</td>
                  {simulations.map((sim) => (
                    <td key={sim.config.id} className="p-3">
                      <StatusBadge status={sim.overallStatus} locale={locale} />
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-medium text-zinc-500">{t.compare.metrics.memory}</td>
                  {simulations.map((sim) => (
                    <td key={sim.config.id} className="p-3 font-mono">
                      {sim.config.memoryGiB} GiB ({sim.soc.memoryBandwidthGBs} GB/s)
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-medium text-zinc-500">{t.compare.metrics.headroom}</td>
                  {simulations.map((sim) => (
                    <td
                      key={sim.config.id}
                      className={cn(
                        'p-3 font-mono font-semibold',
                        sim.memory.freeMemoryGiB < 0
                          ? 'text-rose-500'
                          : sim.memory.freeMemoryGiB < 6
                            ? 'text-amber-500'
                            : 'text-emerald-500',
                      )}
                    >
                      {sim.memory.freeMemoryGiB >= 0 ? '+' : ''}
                      {formatGiB(sim.memory.freeMemoryGiB)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-medium text-zinc-500">{t.compare.metrics.ssd}</td>
                  {simulations.map((sim) => (
                    <td key={sim.config.id} className="p-3 font-mono">
                      {formatStorageGB(sim.config.storageGB)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-medium text-zinc-500">{t.compare.metrics.cooling}</td>
                  {simulations.map((sim) => {
                    const coolingLabel =
                      locale === 'ja'
                        ? sim.macFamily.cooling === 'fanless'
                          ? 'ファンレス'
                          : sim.macFamily.cooling === 'single-fan'
                            ? 'シングルファン'
                            : sim.macFamily.cooling === 'dual-fan'
                              ? 'デュアルファン'
                              : sim.macFamily.cooling === 'workstation-active'
                                ? 'ワークステーション冷却'
                                : 'アクティブ冷却'
                        : sim.macFamily.cooling === 'fanless'
                          ? 'Fanless'
                          : sim.macFamily.cooling === 'single-fan'
                            ? 'Single-Fan'
                            : sim.macFamily.cooling === 'dual-fan'
                              ? 'Dual-Fan'
                              : sim.macFamily.cooling === 'workstation-active'
                                ? 'Workstation Active'
                                : 'Desktop Active';
                    return (
                      <td key={sim.config.id} className="p-3 text-xs">
                        <span>{coolingLabel}</span>{' '}
                        <span className="font-mono text-zinc-500">({sim.macFamily.weightKg} kg)</span>
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="p-3 font-medium text-zinc-500">{t.compare.metrics.workloadTime}</td>
                  {simulations.map((sim) => (
                    <td key={sim.config.id} className="p-3 font-mono">
                      {sim.totalWorkloadSec ? formatDuration(sim.totalWorkloadSec.mid) : 'Unknown'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3 font-medium text-zinc-500">{t.compare.metrics.valueScore}</td>
                  {simulations.map((sim) => {
                    const value =
                      sim.normalizedPerformanceScore && sim.config.priceUsd
                        ? ((sim.normalizedPerformanceScore / sim.config.priceUsd) * 1000).toFixed(1)
                        : '—';
                    return (
                      <td key={sim.config.id} className="p-3 font-mono text-cyan-500">
                        {value}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="p-3 font-medium text-zinc-500">{t.compare.metrics.portability}</td>
                  {simulations.map((sim) => (
                    <td key={sim.config.id} className="p-3 font-mono">
                      {sim.macFamily.portabilityScore} / 100
                    </td>
                  ))}
                </tr>

                {/* Per-Model Breakdown Rows */}
                {currentSimulation.models.map((refModel) => (
                  <tr key={refModel.instanceId} className="bg-zinc-50/40 dark:bg-white/[0.015]">
                    <td className="p-3 font-medium text-zinc-700 dark:text-zinc-200">
                      <span
                        className="mr-1.5 inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: refModel.color }}
                      />
                      {refModel.modelName}
                    </td>
                    {simulations.map((sim) => {
                      const m = sim.models.find((x) => x.instanceId === refModel.instanceId);
                      if (!m) return <td key={sim.config.id} className="p-3">—</td>;
                      return (
                        <td key={sim.config.id} className="p-3">
                          <div className="mb-1">
                            <StatusBadge status={m.status} locale={locale} compact />
                          </div>
                          <div className="font-mono text-xs text-zinc-600 dark:text-zinc-300">
                            {m.performance.primaryMetricValue
                              ? formatRange(m.performance.primaryMetricValue, m.performance.primaryMetricUnit)
                              : 'Unknown'}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {/* Upgrade Impact: Newly Unlocked Models vs Baseline */}
                <tr>
                  <td className="p-3 font-semibold text-emerald-600 dark:text-emerald-400">
                    {t.compare.upgradeDelta}
                  </td>
                  {simulations.map((sim) => {
                    if (baselineSim && sim.config.id === baselineSim.config.id) {
                      return (
                        <td key={sim.config.id} className="p-3 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                          {t.compare.baseline}
                        </td>
                      );
                    }
                    const imp = impactsById.get(sim.config.id);
                    if (!imp) return <td key={sim.config.id} className="p-3">—</td>;
                    return (
                      <td key={sim.config.id} className="p-3 align-top">
                        {imp.newlyRunnableModels.length > 0 && (
                          <div className="mb-1 flex flex-wrap gap-1.5">
                            {imp.newlyRunnableModels.map((m) => (
                              <span
                                key={m.id}
                                className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-xs text-emerald-700 dark:text-emerald-300"
                              >
                                +{m.shortName}
                              </span>
                            ))}
                          </div>
                        )}
                        {imp.newlyUnrunnableModels.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {imp.newlyUnrunnableModels.map((m) => (
                              <span
                                key={m.id}
                                className="rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-xs text-rose-600 dark:text-rose-400"
                              >
                                -{m.shortName}
                              </span>
                            ))}
                          </div>
                        )}
                        {imp.newlyRunnableModels.length === 0 && imp.newlyUnrunnableModels.length === 0 && (
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            {t.configurator.noModelDelta}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

