import { useMemo, useState } from 'react';
import type { LoadedDatasets, WorkloadSimulationResult } from '@/types';
import {
  createDefaultWorkloadParams,
  isRunnableStatus,
  simulateWorkload,
} from '@/engine';
import { useLabStore } from '@/stores/useLabStore';
import { TRANSLATIONS } from '@/i18n/translations';
import { CategoryBadge, ConfidenceBadge, StatusBadge } from '@/components/common/Badges';
import { formatGiB, formatRange } from '@/utils/formatters';
import { Plus } from 'lucide-react';

export function ExploreMyMacMatrix({
  datasets,
  simulation,
}: {
  datasets: LoadedDatasets;
  simulation: WorkloadSimulationResult;
}) {
  const locale = useLabStore((s) => s.locale);
  const systemMemory = useLabStore((s) => s.systemMemory);
  const thresholds = useLabStore((s) => s.thresholds);
  const addModel = useLabStore((s) => s.addModel);
  const [onlyRunnable, setOnlyRunnable] = useState(false);

  const t = TRANSLATIONS[locale];
  const socsById = useMemo(() => new Map(datasets.socs.map((s) => [s.id, s])), [datasets.socs]);
  const modelsById = useMemo(() => new Map(datasets.models.map((m) => [m.id, m])), [datasets.models]);

  const evaluated = useMemo(() => {
    return datasets.models
      .map((model) => {
        const res = simulateWorkload({
          config: simulation.config,
          macFamily: simulation.macFamily,
          soc: simulation.soc,
          items: [
            {
              instanceId: `probe-${model.id}`,
              modelId: model.id,
              enabled: true,
              keepLoadedAfterStep: true,
              color: '#3B82F6',
              params: createDefaultWorkloadParams(model),
            },
          ],
          mode: 'sequential',
          modelsById,
          socsById,
          benchmarks: datasets.benchmarks,
          systemMemory,
          thresholds,
        });
        return { model, res };
      })
      .filter((entry) => (!onlyRunnable ? true : isRunnableStatus(entry.res.overallStatus)));
  }, [datasets, simulation.config, simulation.macFamily, simulation.soc, modelsById, socsById, systemMemory, thresholds, onlyRunnable]);

  return (
    <div className="surface-card rounded-3xl p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
            {t.exploreMyMac.compatibilityMatrix}
          </h2>
          <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
            {locale === 'ja' ? simulation.config.labelJa : simulation.config.label} ({simulation.soc.memoryBandwidthGBs} GB/s)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyRunnable(false)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${!onlyRunnable ? 'bg-blue-600 text-white' : 'surface-soft text-zinc-700 dark:text-zinc-300'}`}
          >
            {t.exploreMyMac.showAll} ({datasets.models.length})
          </button>
          <button
            type="button"
            onClick={() => setOnlyRunnable(true)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${onlyRunnable ? 'bg-emerald-600 text-white' : 'surface-soft text-zinc-700 dark:text-zinc-300'}`}
          >
            {t.exploreMyMac.filterFits}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {evaluated.map(({ model, res }) => {
          const perf = res.models[0]?.performance;
          return (
            <div
              key={model.id}
              className="surface-soft flex items-center justify-between gap-3 rounded-2xl p-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                    {model.shortName}
                  </span>
                  <CategoryBadge category={model.primaryCategory} locale={locale} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={res.overallStatus} locale={locale} compact />
                  {perf && <ConfidenceBadge confidence={perf.confidence} locale={locale} />}
                </div>
                <div className="mt-2 font-mono text-xs text-zinc-600 dark:text-zinc-300">
                  {formatGiB(res.models[0]!.memory.totalModelGiB)} ·{' '}
                  {perf?.primaryMetricValue
                    ? formatRange(perf.primaryMetricValue, perf.primaryMetricUnit)
                    : 'Unknown'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => addModel(model.id)}
                title={t.exploreMyMac.addToSimulator}
                className="shrink-0 rounded-full bg-blue-600/12 p-2.5 text-blue-600 hover:bg-blue-600 hover:text-white dark:text-blue-300"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
