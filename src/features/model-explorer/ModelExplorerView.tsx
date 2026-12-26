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
          (m.modelFamily?.toLowerCase().includes(q) ?? false) ||
          m.description.toLowerCase().includes(q) ||
          m.descriptionJa.toLowerCase().includes(q) ||
          m.tasks.some((tk) => tk.toLowerCase().includes(q)) ||
          (m.capabilityTags?.some((tag) => tag.toLowerCase().includes(q)) ?? false)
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
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-8">
      <div className="surface-card rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">{t.explorer.title}</h1>
            <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">{t.explorer.subtitle}</p>
          </div>
          <div className="rounded-full bg-blue-500/12 px-4 py-2 font-mono text-xs font-medium text-blue-600 dark:text-blue-300">
            {locale === 'ja' ? '評価中のMac: ' : 'Evaluated on: '}
            {locale === 'ja' ? currentSimulation.config.labelJa : currentSimulation.config.label}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.workloadStudio.searchPlaceholder}
              className="surface-soft w-full rounded-full py-2.5 pr-4 pl-10 text-sm text-zinc-900 focus:ring-2 focus:ring-blue-500 focus:outline-none dark:text-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'verified' | 'unverified')}
            className="surface-soft rounded-full px-4 py-2.5 text-sm text-zinc-900 dark:text-white"
          >
            <option value="all">{t.explorer.allStatuses}</option>
            <option value="verified">Apple Silicon Verified</option>
            <option value="unverified">Unverified</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={cn(
                'rounded-full px-4 py-1.5 text-sm font-medium transition',
                category === c
                  ? 'bg-blue-600 text-white'
                  : 'surface-soft text-zinc-700 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-white/12',
              )}
            >
              {c === 'all' ? t.explorer.allCategories : t.categories[c]}
            </button>
          ))}
        </div>
      </div>

      {/* Model Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ model, mem, sim }) => {
          const inWorkload = selectedModelIds.has(model.id);
          const perf = sim.models[0]?.performance;
          return (
            <article
              key={model.id}
              className="surface-card flex flex-col justify-between rounded-2xl p-6 transition hover:ring-1 hover:ring-blue-500/40"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-zinc-900 dark:text-white">{model.name}</h2>
                    <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {model.developer} · {model.releaseDate} · {model.license}
                    </div>
                  </div>
                  <StatusBadge status={sim.overallStatus} locale={locale} compact />
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {model.categories.map((cat) => (
                    <CategoryBadge key={cat} category={cat} locale={locale} />
                  ))}
                  {model.isMoE && (
                    <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 font-mono text-xs text-violet-700 dark:text-violet-300">
                      MoE ({model.activeParamsB}B / {model.totalParamsB}B)
                    </span>
                  )}
                </div>

                <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {locale === 'ja' ? model.descriptionJa : model.description}
                </p>

                <div className="surface-soft mt-4 grid grid-cols-3 gap-2 rounded-xl p-3 font-mono text-xs">
                  <div>
                    <div className="text-zinc-500">{t.explorer.params}</div>
                    <div className="mt-0.5 font-semibold text-zinc-900 dark:text-white">
                      {model.totalParamsB >= 1 ? `${model.totalParamsB}B` : `${Math.round(model.totalParamsB * 1000)}M`}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500">Default RAM</div>
                    <div className="mt-0.5 font-semibold text-blue-600 dark:text-blue-400">{formatGiB(mem.totalModelGiB)}</div>
                  </div>
                  <div>
                    <div className="text-zinc-500">Est. Speed</div>
                    <div className="mt-0.5 font-semibold text-cyan-600 dark:text-cyan-400">
                      {perf?.primaryMetricValue
                        ? formatRange(perf.primaryMetricValue, perf.primaryMetricUnit)
                        : 'Unknown'}
                    </div>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {locale === 'ja' ? model.appleSiliconNotesJa : model.appleSiliconNotes}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-200/70 pt-3.5 dark:border-white/10">
                <a
                  href={model.provenance.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-blue-500"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {t.explorer.source}
                </a>
                <button
                  type="button"
                  onClick={() => {
                    if (!inWorkload) addModel(model.id);
                    setAppMode('build');
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition',
                    inWorkload
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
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
