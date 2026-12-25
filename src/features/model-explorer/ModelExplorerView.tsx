import { useMemo, useState } from 'react';
import type { LoadedDatasets, WorkloadSimulationResult } from '@/types';
import type { ModelCategory } from '@/schemas';
import {
  calculateModelMemory,
  createDefaultWorkloadParams,
  simulateWorkload,
} from '@/engine';
import { useLabStore } from '@/stores/useLabStore';
import { TRANSLATIONS } from '@/i18n/translations';
import { CategoryBadge, StatusBadge } from '@/components/common/Badges';
import { formatGiB, formatRange } from '@/utils/formatters';
import { Check, ExternalLink, Plus, Search } from 'lucide-react';
import { cn } from '@/utils/cn';

const CATEGORIES: Array<ModelCategory | 'all'> = [
  'all',
  'language',
  'vision_multimodal',
  'image_generation',
  'video_generation',
  'music_generation',
  'audio_speech',
  'embedding_reranking',
];

export function ModelExplorerView({
  datasets,
  currentSimulation,
}: {
  datasets: LoadedDatasets;
  currentSimulation: WorkloadSimulationResult;
}) {
  const locale = useLabStore((s) => s.locale);
  const items = useLabStore((s) => s.items);
  const systemMemory = useLabStore((s) => s.systemMemory);
  const thresholds = useLabStore((s) => s.thresholds);
  const addModel = useLabStore((s) => s.addModel);
  const setAppMode = useLabStore((s) => s.setAppMode);

  const [category, setCategory] = useState<ModelCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [query, setQuery] = useState('');

  const t = TRANSLATIONS[locale];
  const socsById = useMemo(() => new Map(datasets.socs.map((s) => [s.id, s])), [datasets.socs]);
  const modelsById = useMemo(() => new Map(datasets.models.map((m) => [m.id, m])), [datasets.models]);

  const selectedModelIds = useMemo(() => new Set(items.map((i) => i.modelId)), [items]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return datasets.models
      .filter((m) => {
        if (category !== 'all' && !m.categories.includes(category)) return false;
        if (statusFilter === 'verified' && m.appleSiliconStatus !== 'verified') return false;
        if (statusFilter === 'unverified' && m.appleSiliconStatus !== 'unverified') return false;
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.developer.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.descriptionJa.toLowerCase().includes(q) ||
          m.tasks.some((tk) => tk.toLowerCase().includes(q))
        );
      })
      .map((model) => {
        const defaultParams = createDefaultWorkloadParams(model);
        const mem = calculateModelMemory(model, defaultParams);
        const sim = simulateWorkload({
          config: currentSimulation.config,
          macFamily: currentSimulation.macFamily,
          soc: currentSimulation.soc,
          items: [
            {
              instanceId: `exp-${model.id}`,
              modelId: model.id,
              enabled: true,
              keepLoadedAfterStep: true,
              color: '#3B82F6',
              params: defaultParams,
            },
          ],
          mode: 'sequential',
          modelsById,
          socsById,
          benchmarks: datasets.benchmarks,
          systemMemory,
          thresholds,
        });
        return { model, mem, sim };
      });
  }, [datasets, category, statusFilter, query, currentSimulation, modelsById, socsById, systemMemory, thresholds]);

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4">
      <div className="glass-panel rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold text-zinc-900 dark:text-white">{t.explorer.title}</h1>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{t.explorer.subtitle}</p>
          </div>
          <div className="rounded-lg border border-blue-500/25 bg-blue-500/10 px-3 py-1.5 font-mono text-[11px] text-blue-600 dark:text-blue-300">
            {locale === 'ja' ? '評価中のMac: ' : 'Evaluated on: '}
            {locale === 'ja' ? currentSimulation.config.labelJa : currentSimulation.config.label}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.workloadStudio.searchPlaceholder}
              className="w-full rounded-lg border border-zinc-300 bg-white py-2 pr-3 pl-9 text-xs dark:border-white/15 dark:bg-zinc-900"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'verified' | 'unverified')}
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs dark:border-white/15 dark:bg-zinc-900"
          >
            <option value="all">{t.explorer.allStatuses}</option>
            <option value="verified">Apple Silicon Verified</option>
            <option value="unverified">Unverified</option>
          </select>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={cn(
                'rounded-lg px-2.5 py-1 text-xs font-medium transition',
                category === c
                  ? 'bg-blue-600 text-white'
                  : 'bg-zinc-200/70 text-zinc-700 hover:bg-zinc-300 dark:bg-white/5 dark:text-zinc-300 dark:hover:bg-white/10',
              )}
            >
              {c === 'all' ? t.explorer.allCategories : t.categories[c]}
            </button>
          ))}
        </div>
      </div>

      {/* Model Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ model, mem, sim }) => {
          const inWorkload = selectedModelIds.has(model.id);
          const perf = sim.models[0]?.performance;
          return (
            <article
              key={model.id}
              className="glass-panel flex flex-col justify-between rounded-xl p-4 transition hover:border-blue-500/40"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-zinc-900 dark:text-white">{model.name}</h2>
                    <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {model.developer} · {model.releaseDate} · {model.license}
                    </div>
                  </div>
                  <StatusBadge status={sim.overallStatus} locale={locale} compact />
                </div>

                <div className="mt-2 flex flex-wrap gap-1">
                  {model.categories.map((cat) => (
                    <CategoryBadge key={cat} category={cat} locale={locale} />
                  ))}
                  {model.isMoE && (
                    <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] text-violet-600 dark:text-violet-300">
                      MoE ({model.activeParamsB}B active / {model.totalParamsB}B total)
                    </span>
                  )}
                </div>

                <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {locale === 'ja' ? model.descriptionJa : model.description}
                </p>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-zinc-100/80 p-2.5 font-mono text-[11px] dark:bg-white/[0.03]">
                  <div>
                    <div className="text-[9px] text-zinc-500">{t.explorer.params}</div>
                    <div className="font-semibold">
                      {model.totalParamsB >= 1 ? `${model.totalParamsB}B` : `${Math.round(model.totalParamsB * 1000)}M`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-zinc-500">Default RAM</div>
                    <div className="font-semibold text-blue-500">{formatGiB(mem.totalModelGiB)}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-zinc-500">Est. Speed</div>
                    <div className="font-semibold text-cyan-500">
                      {perf?.primaryMetricValue
                        ? formatRange(perf.primaryMetricValue, perf.primaryMetricUnit)
                        : 'Unknown'}
                    </div>
                  </div>
                </div>

                <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {locale === 'ja' ? model.appleSiliconNotesJa : model.appleSiliconNotes}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-200/70 pt-3 dark:border-white/10">
                <a
                  href={model.provenance.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-blue-500"
                >
                  <ExternalLink className="h-3 w-3" />
                  {t.explorer.source}
                </a>
                <button
                  type="button"
                  onClick={() => {
                    if (!inWorkload) addModel(model.id);
                    setAppMode('build');
                  }}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                    inWorkload
                      ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'bg-blue-600 text-white hover:bg-blue-500',
                  )}
                >
                  {inWorkload ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  {inWorkload ? t.explorer.inWorkload : t.explorer.addToWorkload}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
