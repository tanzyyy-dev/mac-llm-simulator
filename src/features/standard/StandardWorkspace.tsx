import { lazy, Suspense, useMemo, useState } from 'react';
import type {
  BackendId,
  KvCachePrecision,
  ModelCategory,
  OperationalMode,
  QuantizationId,
  RecommendationProfile,
  SocSpec,
} from '@/schemas';
import type {
  LandscapePoint,
  LoadedDatasets,
  RecommendationResult,
  WorkloadSimulationResult,
} from '@/types';
import {
  BACKEND_PROFILES,
  buildMacConfigId,
  calculateModelMemory,
  createDefaultWorkloadParams,
  formatStorageLabel,
  QUANTIZATION_SPECS,
  type UpgradeImpactSummary,
} from '@/engine';
import { TRANSLATIONS } from '@/i18n/translations';
import { useLabStore } from '@/stores/useLabStore';
import { useDocumentVisible, useReducedMotion } from '@/hooks/useEnvironment';
import { Fallback2DWorkspace } from '@/scene/Fallback2DWorkspace';
import { CompareMacsView } from '@/features/comparison/CompareMacsView';
import { ConfidenceBadge, StatusBadge } from '@/components/common/Badges';
import { StandardAnalyticsSection } from './StandardAnalyticsSection';
import {
  formatGiB,
  formatPrice,
  formatPriceDelta,
  formatRange,
} from '@/utils/formatters';
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Eye,
  Film,
  GitCompare,
  Image as ImageIcon,
  Layers,
  Lock,
  MessageSquare,
  Music,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Sliders,
  Sparkles,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const SiliconWorkspace3D = lazy(() => import('@/scene/SiliconWorkspace3D'));

const CATEGORIES: Array<{ id: ModelCategory | 'all'; icon: typeof Brain; dot: string; pill: string }> = [
  { id: 'all', icon: Sparkles, dot: 'bg-blue-500', pill: 'bg-blue-500/12 text-blue-700 dark:text-blue-300' },
  { id: 'language', icon: MessageSquare, dot: 'bg-blue-500', pill: 'bg-blue-500/12 text-blue-700 dark:text-blue-300' },
  { id: 'vision_multimodal', icon: Eye, dot: 'bg-cyan-500', pill: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300' },
  { id: 'image_generation', icon: ImageIcon, dot: 'bg-violet-500', pill: 'bg-violet-500/12 text-violet-700 dark:text-violet-300' },
  { id: 'video_generation', icon: Film, dot: 'bg-rose-500', pill: 'bg-rose-500/12 text-rose-700 dark:text-rose-300' },
  { id: 'music_generation', icon: Music, dot: 'bg-emerald-500', pill: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' },
  { id: 'audio_speech', icon: AudioLines, dot: 'bg-amber-500', pill: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' },
  { id: 'embedding_reranking', icon: Database, dot: 'bg-indigo-500', pill: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300' },
];

const CATEGORY_STYLE = new Map(CATEGORIES.map((c) => [c.id, c]));

const PROFILES: RecommendationProfile[] = [
  'balanced',
  'minimum_cost',
  'best_value',
  'performance',
  'headroom',
  'portable',
  'desktop',
];

const OP_MODES_META: Record<
  OperationalMode,
  { titleJa: string; titleEn: string; subJa: string; subEn: string; icon: typeof Layers }
> = {
  sequential: {
    titleJa: '順番に切り替えて使う',
    titleEn: 'One at a time',
    subJa: '1つずつ読み込んで実行。最も少ないメモリ容量で運用できます。',
    subEn: 'Load one model at a time. Lowest unified memory requirement.',
    icon: Layers,
  },
  resident: {
    titleJa: 'メモリに常駐させて使う',
    titleEn: 'Keep resident in RAM',
    subJa: '複数モデルを常時ロード。チャットや補完を待ち時間ゼロで切替。',
    subEn: 'Keep all weights loaded in memory for instant switching.',
    icon: Cpu,
  },
  concurrent: {
    titleJa: '同時に並列実行する',
    titleEn: 'Run simultaneously',
    subJa: '複数モデルを同時稼働。全メモリ合算に加え、帯域とGPUを共有。',
    subEn: 'Execute all models at once with shared bandwidth & GPU compute.',
    icon: Zap,
  },
  pipeline: {
    titleJa: '順番に連携して処理する',
    titleEn: 'Chained pipeline',
    subJa: '音声認識→LLM→音声合成などの一連ワークフローを順序通り処理。',
    subEn: 'Run ordered stages with per-step memory retention controls.',
    icon: Workflow,
  },
};

interface Props {
  datasets: LoadedDatasets;
  simulation: WorkloadSimulationResult;
  recommendations: Record<RecommendationProfile, RecommendationResult | null>;
  recommendedBaseline: RecommendationResult | null;
  landscape: LandscapePoint[];
  socsById: Map<string, SocSpec>;
  webglSupported: boolean;
  upgradeImpact: UpgradeImpactSummary | null;
}

export function StandardWorkspace({
  datasets,
  simulation,
  recommendations,
  recommendedBaseline,
  landscape,
  socsById,
  webglSupported,
  upgradeImpact,
}: Props) {
  const locale = useLabStore((s) => s.locale);
  const currency = useLabStore((s) => s.currency);
  const theme = useLabStore((s) => s.theme);
  const activePresetId = useLabStore((s) => s.activePresetId);
  const operationalMode = useLabStore((s) => s.operationalMode);
  const items = useLabStore((s) => s.items);
  const systemMemory = useLabStore((s) => s.systemMemory);
  const maxBudgetUsd = useLabStore((s) => s.maxBudgetUsd);
  const activeProfile = useLabStore((s) => s.activeProfile);
  const customConfig = useLabStore((s) => s.customConfig);
  const explodedView = useLabStore((s) => s.explodedView);
  const force2D = useLabStore((s) => s.force2D);
  const includeLegacy = useLabStore((s) => s.includeLegacyInConfigurator);
  const compareConfigs = useLabStore((s) => s.compareConfigs);

  const applyPreset = useLabStore((s) => s.applyPreset);
  const addModel = useLabStore((s) => s.addModel);
  const removeWorkloadItem = useLabStore((s) => s.removeWorkloadItem);
  const updateWorkloadParams = useLabStore((s) => s.updateWorkloadParams);
  const setOperationalMode = useLabStore((s) => s.setOperationalMode);
  const toggleKeepLoaded = useLabStore((s) => s.toggleKeepLoaded);
  const moveWorkloadItem = useLabStore((s) => s.moveWorkloadItem);
  const updateSystemMemory = useLabStore((s) => s.updateSystemMemory);
  const setMaxBudgetUsd = useLabStore((s) => s.setMaxBudgetUsd);
  const selectRecommendationProfile = useLabStore((s) => s.selectRecommendationProfile);
  const setCustomMacConfig = useLabStore((s) => s.setCustomMacConfig);
  const setExplodedView = useLabStore((s) => s.setExplodedView);
  const setForce2D = useLabStore((s) => s.setForce2D);
  const setIncludeLegacy = useLabStore((s) => s.setIncludeLegacyInConfigurator);
  const addToCompare = useLabStore((s) => s.addToCompare);
  const setAppMode = useLabStore((s) => s.setAppMode);

  const reducedMotion = useReducedMotion();
  const documentVisible = useDocumentVisible();
  const [selectedCat, setSelectedCat] = useState<ModelCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAdvancedModelParams, setShowAdvancedModelParams] = useState(false);
  const [showSystemDrawer, setShowSystemDrawer] = useState(false);
  const [expandAllCatalog, setExpandAllCatalog] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const t = TRANSLATIONS[locale];
  const modelsById = useMemo(
    () => new Map(datasets.models.map((m) => [m.id, m])),
    [datasets.models],
  );
  const selectedModelIds = useMemo(() => new Set(items.map((i) => i.modelId)), [items]);

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return datasets.models.filter((m) => {
      if (selectedCat !== 'all' && !m.categories.includes(selectedCat)) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.developer.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.descriptionJa.toLowerCase().includes(q) ||
        m.tasks.some((tk) => tk.toLowerCase().includes(q))
      );
    });
  }, [datasets.models, selectedCat, searchQuery]);

  const availableMacs = useMemo(
    () =>
      datasets.macs.filter(
        (m) => includeLegacy || m.status === 'current' || m.id === simulation.macFamily.id,
      ),
    [datasets.macs, includeLegacy, simulation.macFamily.id],
  );

  const activeBto = useMemo(
    () =>
      simulation.macFamily.btoOptions.find((b) => b.socId === simulation.soc.id) ??
      simulation.macFamily.btoOptions[0]!,
    [simulation.macFamily, simulation.soc.id],
  );

  const isInCompare = compareConfigs.some(
    (c) =>
      buildMacConfigId(c.macFamilyId, c.socId, c.memoryGiB, c.storageGB) === simulation.config.id,
  );

  const primaryModel = simulation.models[0] ?? null;
  const usedPct = Math.min(
    100,
    (simulation.memory.totalAllocatedGiB / Math.max(1, simulation.memory.physicalMemoryGiB)) * 100,
  );
  const gpuPct = Math.min(
    100,
    (simulation.memory.gpuWorkingSetLimitGiB / Math.max(1, simulation.memory.physicalMemoryGiB)) *
      100,
  );

  const priceDeltaUsd =
    recommendedBaseline &&
    simulation.config.priceUsd !== null &&
    recommendedBaseline.config.priceUsd !== null
      ? simulation.config.priceUsd - recommendedBaseline.config.priceUsd
      : null;
  const priceDeltaJpy =
    recommendedBaseline &&
    simulation.config.priceJpy !== null &&
    recommendedBaseline.config.priceJpy !== null
      ? simulation.config.priceJpy - recommendedBaseline.config.priceJpy
      : null;

  const use3D = webglSupported && !force2D && !webglFailed;

  const handleToggleModel = (modelId: string) => {
    const existing = items.find((i) => i.modelId === modelId);
    if (existing) {
      if (items.length > 1) removeWorkloadItem(existing.instanceId);
    } else {
      addModel(modelId);
    }
  };

  const handleSelectFamily = (macFamilyId: string) => {
    const fam = datasets.macs.find((m) => m.id === macFamilyId);
    if (!fam) return;
    const firstBto = fam.btoOptions[0]!;
    setCustomMacConfig({
      macFamilyId: fam.id,
      socId: firstBto.socId,
      memoryGiB: firstBto.baseMemoryGiB,
      storageGB: firstBto.baseStorageGB,
    });
  };

  const handleSelectSoc = (socId: string) => {
    const bto = simulation.macFamily.btoOptions.find((b) => b.socId === socId);
    if (!bto) return;
    setCustomMacConfig({
      macFamilyId: simulation.macFamily.id,
      socId: bto.socId,
      memoryGiB: bto.allowedMemoryGiB.includes(simulation.config.memoryGiB)
        ? simulation.config.memoryGiB
        : bto.baseMemoryGiB,
      storageGB: bto.allowedStorageGB.includes(simulation.config.storageGB)
        ? simulation.config.storageGB
        : bto.baseStorageGB,
    });
  };

  const handleSelectLandscape = (point: LandscapePoint) => {
    setCustomMacConfig({
      macFamilyId: point.config.macFamilyId,
      socId: point.config.socId,
      memoryGiB: point.config.memoryGiB,
      storageGB: point.config.storageGB,
    });
  };

  const budgetDisplay =
    maxBudgetUsd === null
      ? t.workloadStudio.noBudgetLimit
      : currency === 'JPY'
        ? `約 ¥${Math.round(maxBudgetUsd * 165).toLocaleString('ja-JP')}`
        : `$${maxBudgetUsd.toLocaleString('en-US')}`;

  return (
    <div
      data-testid="standard-workspace"
      className="mx-auto w-full max-w-[1200px] space-y-14 px-4 py-6 sm:space-y-20 sm:px-8 sm:py-10"
    >
      {/* HERO OPENING + CURATED PRESETS + LIVE RECOMMENDATION BAR */}
      <section className="space-y-6">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400">
            SILICON LAB · APPLE SILICON LOCAL AI SIMULATOR
          </p>
          <h1 className="text-[28px] leading-[1.2] font-semibold tracking-tight text-zinc-900 sm:text-5xl sm:leading-[1.12] dark:text-white">
            {locale === 'ja' ? (
              <>
                あなたのAIに、
                <br className="sm:hidden" />
                最適なMacを。
              </>
            ) : (
              'Find the right Mac for your local AI.'
            )}
          </h1>
          <p className="text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-400">
            {locale === 'ja'
              ? '動かしたいローカルAIモデルと使い方を選ぶだけで、ユニファイドメモリ余力・推定性能・Apple正規BTO構成の価格をリアルタイムにシミュレーションします。'
              : 'Select the local AI models you want to run and how you work—simulate unified memory headroom, estimated throughput, and real Apple BTO pricing in real time.'}
          </p>
        </div>

        {/* Curated Quick-Start Scenario Pills (horizontal scroll on mobile, wrap on desktop) */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {locale === 'ja' ? '目的からすぐ試す（プリセット）' : 'Start with a curated scenario'}
          </div>
          <div className="flex max-w-full min-w-0 gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
            {datasets.presets.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`preset-pill-${preset.id}`}
                  onClick={() => applyPreset(preset.id)}
                  className={cn(
                    'shrink-0 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition',
                    active
                      ? 'bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-950'
                      : 'surface-card text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-200 dark:hover:bg-white/10',
                  )}
                >
                  {locale === 'ja' ? preset.nameJa : preset.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Immediate Live Recommendation Preview Strip (ensures real data is visible at y=0) */}
        <div className="surface-card flex flex-col justify-between gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:px-7">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                {locale === 'ja' ? '現在の推奨構成' : 'Active Recommendation'}
              </span>
              <StatusBadge status={simulation.overallStatus} locale={locale} />
            </div>
            <div className="text-lg font-semibold text-zinc-900 sm:text-xl dark:text-white">
              {locale === 'ja' ? simulation.macFamily.nameJa : simulation.macFamily.name}{' '}
              <span className="font-normal text-zinc-500 dark:text-zinc-400">
                · {simulation.soc.shortName} · {simulation.config.memoryGiB}GB
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                {locale === 'ja' ? '構成価格' : 'Price'}
              </div>
              <div className="font-mono text-2xl font-bold tracking-tight text-zinc-900 tabular-nums dark:text-white">
                {formatPrice(simulation.config.priceUsd, simulation.config.priceJpy, currency, locale)}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                {simulation.memory.shortfallGiB > 0
                  ? locale === 'ja'
                    ? '不足メモリ'
                    : 'Shortfall'
                  : locale === 'ja'
                    ? 'メモリ余力'
                    : 'Free RAM'}
              </div>
              <div
                className={cn(
                  'font-mono text-2xl font-bold tabular-nums',
                  simulation.memory.shortfallGiB > 0
                    ? 'text-rose-500'
                    : simulation.memory.freeMemoryGiB < 6
                      ? 'text-amber-500'
                      : 'text-emerald-500',
                )}
              >
                {simulation.memory.shortfallGiB > 0
                  ? `-${formatGiB(simulation.memory.shortfallGiB)}`
                  : `+${formatGiB(simulation.memory.freeMemoryGiB)}`}
              </div>
            </div>
            <a
              href="#recommended-mac"
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500"
            >
              {locale === 'ja' ? '3Dプレビューを見る' : 'Inspect 3D Mac'}
              <ArrowDown className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* STEP 1 — SELECT AI MODELS */}
      <section id="select-models" className="scroll-mt-20 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
              Step 1
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-white">
              {locale === 'ja' ? '動かしたいAIモデルを選ぶ' : 'Choose the AI models you want to run'}
            </h2>
            <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">
              {locale === 'ja'
                ? '言語・画像・動画・音楽・音声・検索モデルを自由に複数選択できます。'
                : 'Combine multiple models across language, vision, image, video, music, speech, and embeddings.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAppMode('models')}
            className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            {locale === 'ja' ? '全25モデルを図鑑で見る →' : 'Browse full model catalog →'}
          </button>
        </div>

        {/* Selected Models Tray */}
        <div className="surface-card rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                {locale === 'ja' ? '選択中のAIモデル' : 'Selected AI Models'}
              </h3>
              <span className="rounded-full bg-blue-600/12 px-2.5 py-0.5 font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                {items.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAdvancedModelParams((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-200 dark:bg-white/10 dark:text-zinc-200"
            >
              <Settings2 className="h-3.5 w-3.5" />
              {locale === 'ja'
                ? '詳細条件（量子化・コンテキスト長など）を調整'
                : 'Tune quantization & parameters'}
              {showAdvancedModelParams ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2.5">
            {items.map((item) => {
              const model = modelsById.get(item.modelId);
              if (!model) return null;
              const simModel = simulation.models.find((m) => m.instanceId === item.instanceId);
              return (
                <div
                  key={item.instanceId}
                  data-testid={`active-model-${model.id}`}
                  className="surface-soft inline-flex items-center gap-2.5 rounded-2xl px-4 py-2.5"
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                      {model.shortName}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      {QUANTIZATION_SPECS[item.params.quantization].label} ·{' '}
                      {simModel ? formatGiB(simModel.memory.totalModelGiB) : ''}
                    </div>
                  </div>
                  {simModel && <StatusBadge status={simModel.status} locale={locale} compact />}
                  <button
                    type="button"
                    onClick={() => removeWorkloadItem(item.instanceId)}
                    aria-label={`Remove ${model.name}`}
                    className="ml-1 rounded-full p-1 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-500"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Collapsible Per-Model Expert Parameters (collapsed by default) */}
          {showAdvancedModelParams && (
            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-zinc-200/70 pt-5 md:grid-cols-2 dark:border-white/10">
              {items.map((item) => {
                const model = modelsById.get(item.modelId);
                if (!model) return null;
                return (
                  <div key={item.instanceId} className="surface-soft space-y-3 rounded-2xl p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {model.name}
                      </span>
                      <span className="text-xs text-zinc-500">
                        {t.categories[model.primaryCategory]}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <label className="flex flex-col gap-1">
                        <span className="text-zinc-500 dark:text-zinc-400">
                          {t.workloadStudio.quantization}
                        </span>
                        <select
                          value={item.params.quantization}
                          onChange={(e) =>
                            updateWorkloadParams(item.instanceId, {
                              quantization: e.target.value as QuantizationId,
                            })
                          }
                          className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                        >
                          {model.supportedQuantizations.map((q) => (
                            <option key={q} value={q}>
                              {QUANTIZATION_SPECS[q].label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-zinc-500 dark:text-zinc-400">
                          {t.workloadStudio.backend}
                        </span>
                        <select
                          value={item.params.backend}
                          onChange={(e) =>
                            updateWorkloadParams(item.instanceId, {
                              backend: e.target.value as BackendId,
                            })
                          }
                          className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                        >
                          {model.supportedBackends.map((b) => (
                            <option key={b} value={b}>
                              {BACKEND_PROFILES[b].label}
                            </option>
                          ))}
                        </select>
                      </label>

                      {(model.primaryCategory === 'language' ||
                        model.primaryCategory === 'vision_multimodal') && (
                        <>
                          <label className="flex flex-col gap-1">
                            <span className="text-zinc-500 dark:text-zinc-400">
                              {t.workloadStudio.contextLength}
                            </span>
                            <select
                              value={item.params.contextLength}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  contextLength: Number(e.target.value),
                                })
                              }
                              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-900 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                            >
                              {[2048, 4096, 8192, 16384, 32768, 40960, 65536, 131072]
                                .filter(
                                  (c) => c <= (model.transformerConfig?.maxContextLength ?? 131072),
                                )
                                .map((c) => (
                                  <option key={c} value={c}>
                                    {c.toLocaleString()} tok
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-zinc-500 dark:text-zinc-400">
                              {t.workloadStudio.kvPrecision}
                            </span>
                            <select
                              value={item.params.kvCachePrecision}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  kvCachePrecision: e.target.value as KvCachePrecision,
                                })
                              }
                              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-900 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                            >
                              <option value="fp16">FP16</option>
                              <option value="q8_0">Q8_0</option>
                              <option value="q4_0">Q4_0</option>
                            </select>
                          </label>
                        </>
                      )}

                      {model.primaryCategory === 'image_generation' && (
                        <>
                          <label className="flex flex-col gap-1">
                            <span className="text-zinc-500">{t.workloadStudio.resolution}</span>
                            <select
                              value={`${item.params.imageWidth}x${item.params.imageHeight}`}
                              onChange={(e) => {
                                const [w, h] = e.target.value.split('x').map(Number);
                                updateWorkloadParams(item.instanceId, {
                                  imageWidth: w!,
                                  imageHeight: h!,
                                });
                              }}
                              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-900 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                            >
                              <option value="512x512">512×512</option>
                              <option value="768x768">768×768</option>
                              <option value="1024x1024">1024×1024</option>
                              <option value="1536x1536">1536×1536</option>
                            </select>
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-zinc-500">{t.workloadStudio.steps}</span>
                            <input
                              type="number"
                              min={1}
                              max={60}
                              value={item.params.inferenceSteps}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  inferenceSteps: Math.max(1, Number(e.target.value) || 4),
                                })
                              }
                              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-900 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                        </>
                      )}

                      {model.primaryCategory === 'video_generation' && (
                        <>
                          <label className="flex flex-col gap-1">
                            <span className="text-zinc-500">{t.workloadStudio.durationSec}</span>
                            <input
                              type="number"
                              min={2}
                              max={12}
                              value={item.params.videoDurationSec}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  videoDurationSec: Math.max(2, Number(e.target.value) || 4),
                                })
                              }
                              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-900 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-zinc-500">{t.workloadStudio.fps}</span>
                            <select
                              value={item.params.videoFps}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  videoFps: Number(e.target.value),
                                })
                              }
                              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-900 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                            >
                              <option value={16}>16 fps</option>
                              <option value={24}>24 fps</option>
                            </select>
                          </label>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Visual Category Tabs + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex max-w-full min-w-0 gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
            {CATEGORIES.map(({ id, icon: Icon, dot }) => {
              const active = selectedCat === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedCat(id)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition',
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'surface-card text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-200 dark:hover:bg-white/10',
                  )}
                >
                  {id !== 'all' && <span className={cn('h-2 w-2 rounded-full', active ? 'bg-white' : dot)} />}
                  <Icon className="h-4 w-4" />
                  <span>{id === 'all' ? t.explorer.allCategories : t.categories[id]}</span>
                </button>
              );
            })}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={locale === 'ja' ? 'モデル名で絞り込む…' : 'Filter models…'}
              className="surface-card w-full rounded-full py-2.5 pr-4 pl-10 text-sm text-zinc-900 focus:ring-2 focus:ring-blue-500 focus:outline-none dark:text-white"
            />
          </div>
        </div>

        {/* Clean Model Selection Gallery (compact scrollable viewport by default with expand toggle) */}
        <div className="space-y-3">
          <div
            className={cn(
              'grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3',
              !expandAllCatalog && filteredModels.length > 6 && 'max-h-[540px] overflow-y-auto pr-1.5',
            )}
          >
            {filteredModels.map((model) => {
              const isSelected = selectedModelIds.has(model.id);
              const soloMem = calculateModelMemory(model, createDefaultWorkloadParams(model));
              const catMeta = CATEGORY_STYLE.get(model.primaryCategory);
              return (
                <div
                  key={model.id}
                  className={cn(
                    'surface-card flex flex-col justify-between rounded-2xl p-5 transition-all',
                    isSelected && 'ring-2 ring-blue-500',
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={cn(
                            'mb-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                            catMeta?.pill ?? 'bg-zinc-200/70 text-zinc-700',
                          )}
                        >
                          <span className={cn('h-1.5 w-1.5 rounded-full', catMeta?.dot ?? 'bg-blue-500')} />
                          {t.categories[model.primaryCategory]}
                        </span>
                        <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                          {model.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                          {model.developer} · {model.license}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 font-mono text-xs font-semibold text-zinc-700 dark:bg-white/10 dark:text-zinc-200">
                        ~{formatGiB(soloMem.totalModelGiB, 0)}
                      </span>
                    </div>

                    <p className="mt-2.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {locale === 'ja' ? model.descriptionJa : model.description}
                    </p>

                    {model.isMoE && (
                      <p className="mt-2 text-xs text-violet-600 dark:text-violet-300">
                        {locale === 'ja'
                          ? `MoE構造：全体${model.totalParamsB}Bをメモリ保持し、推論時は${model.activeParamsB}B稼働`
                          : `MoE: ${model.totalParamsB}B in memory, ${model.activeParamsB}B active/token`}
                      </p>
                    )}
                    {model.appleSiliconStatus === 'unverified' && (
                      <p className="mt-2 text-xs font-medium text-amber-600 dark:text-amber-300">
                        {locale === 'ja'
                          ? '⚠ Apple Silicon動作未検証（性能は推定不能として表示）'
                          : '⚠ Unverified on Apple Silicon (reports Unknown speed)'}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-end pt-1">
                    <button
                      type="button"
                      data-testid={`add-model-${model.id}`}
                      onClick={() => handleToggleModel(model.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition',
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-zinc-100 text-zinc-800 hover:bg-blue-600 hover:text-white dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-blue-600',
                      )}
                    >
                      {isSelected ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      {isSelected
                        ? locale === 'ja'
                          ? '選択中'
                          : 'Selected'
                        : locale === 'ja'
                          ? '追加する'
                          : 'Add'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredModels.length > 6 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setExpandAllCatalog((v) => !v)}
                className="surface-soft inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
              >
                {expandAllCatalog ? (
                  <>
                    <ChevronUp className="h-4 w-4" />
                    {locale === 'ja' ? '一覧をコンパクトに戻す' : 'Compact model grid'}
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-4 w-4" />
                    {locale === 'ja'
                      ? `全${filteredModels.length}モデルをすべて展開する`
                      : `Expand all ${filteredModels.length} models`}
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* STEP 2 — OPERATIONAL MODE & CONDITIONS */}
      <section id="operational-mode" className="scroll-mt-20 space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            Step 2
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-white">
            {locale === 'ja' ? '運用方法と利用条件を選ぶ' : 'How will you run these models?'}
          </h2>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">
            {locale === 'ja'
              ? 'モデルを都度入れ替えるか、常駐させるかによって必要なユニファイドメモリ容量が大きく変わります。'
              : 'Switching between sequential loading, resident memory, concurrent execution, or chained pipelines directly changes memory and speed.'}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(['sequential', 'resident', 'concurrent', 'pipeline'] as OperationalMode[]).map((m) => {
            const meta = OP_MODES_META[m];
            const Icon = meta.icon;
            const active = operationalMode === m;
            return (
              <button
                key={m}
                type="button"
                data-testid={`op-mode-${m}`}
                onClick={() => setOperationalMode(m)}
                className={cn(
                  'surface-card flex flex-col items-start rounded-2xl p-5 text-left transition-all',
                  active ? 'ring-2 ring-blue-500' : 'hover:bg-zinc-50 dark:hover:bg-white/[0.04]',
                )}
              >
                <div
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-xl',
                    active
                      ? 'bg-blue-600 text-white'
                      : 'bg-zinc-100 text-zinc-600 dark:bg-white/10 dark:text-zinc-300',
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="mt-4 font-mono text-xs uppercase tracking-wider text-zinc-500">
                  {t.opModes[m].label}
                </div>
                <div className="mt-0.5 text-base font-semibold text-zinc-900 dark:text-white">
                  {locale === 'ja' ? meta.titleJa : meta.titleEn}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {locale === 'ja' ? meta.subJa : meta.subEn}
                </p>
              </button>
            );
          })}
        </div>

        {operationalMode === 'pipeline' && items.length > 0 && (
          <div className="surface-card rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
              {locale === 'ja'
                ? 'パイプライン処理順序とメモリ保持設定'
                : 'Pipeline Stage Order & Retention'}
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
              {items.map((item, idx) => {
                const model = modelsById.get(item.modelId);
                if (!model) return null;
                return (
                  <div
                    key={item.instanceId}
                    className="surface-soft flex items-center justify-between gap-2 rounded-xl p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs text-blue-500">Stage {idx + 1}</div>
                      <div className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                        {model.shortName}
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleKeepLoaded(item.instanceId)}
                        className="mt-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {item.keepLoadedAfterStep
                          ? t.workloadStudio.keepLoaded
                          : t.workloadStudio.unloadAfter}
                      </button>
                    </div>
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveWorkloadItem(item.instanceId, -1)}
                        className="rounded p-1 text-zinc-500 hover:bg-zinc-200 disabled:opacity-30 dark:hover:bg-white/10"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1}
                        onClick={() => moveWorkloadItem(item.instanceId, 1)}
                        className="rounded p-1 text-zinc-500 hover:bg-zinc-200 disabled:opacity-30 dark:hover:bg-white/10"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Budget & Collapsed System Memory Settings */}
        <div className="surface-card rounded-2xl p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-zinc-900 dark:text-white">
                  {t.workloadStudio.budgetLimit}
                </span>
                <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                  {budgetDisplay}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={12000}
                step={250}
                value={maxBudgetUsd ?? 0}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMaxBudgetUsd(v === 0 ? null : v);
                }}
                aria-label={t.workloadStudio.budgetLimit}
                className="w-full accent-blue-600"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowSystemDrawer((v) => !v)}
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-zinc-100 px-4 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-200 dark:bg-white/10 dark:text-zinc-200"
            >
              <Sliders className="h-4 w-4" />
              {locale === 'ja' ? 'OS・常駐アプリ・Metal設定' : 'OS & Metal Memory Settings'}
              {showSystemDrawer ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          </div>

          {showSystemDrawer && (
            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-zinc-200/70 pt-5 sm:grid-cols-3 dark:border-white/10">
              <label className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500">{t.workloadStudio.osMemory}</span>
                  <span className="font-mono font-semibold">
                    {systemMemory.osMemoryGiB.toFixed(1)} GiB
                  </span>
                </div>
                <input
                  type="range"
                  min={2.5}
                  max={12}
                  step={0.5}
                  value={systemMemory.osMemoryGiB}
                  onChange={(e) => updateSystemMemory({ osMemoryGiB: Number(e.target.value) })}
                  className="w-full accent-blue-600"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500">{t.workloadStudio.residentApps}</span>
                  <span className="font-mono font-semibold">
                    {systemMemory.residentAppsGiB.toFixed(1)} GiB
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={0.5}
                  value={systemMemory.residentAppsGiB}
                  onChange={(e) => updateSystemMemory({ residentAppsGiB: Number(e.target.value) })}
                  className="w-full accent-blue-600"
                />
              </label>
              <label className="flex items-start gap-2.5 rounded-xl bg-amber-500/8 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={systemMemory.overrideWiredLimit}
                  onChange={(e) => updateSystemMemory({ overrideWiredLimit: e.target.checked })}
                  className="mt-0.5 accent-amber-500"
                />
                <span className="text-amber-800 dark:text-amber-200">
                  {t.workloadStudio.wiredLimitOverride}
                </span>
              </label>
            </div>
          )}
        </div>
      </section>

      {/* STEP 3 — RECOMMENDED MAC PRODUCT SHOWCASE */}
      <section id="recommended-mac" className="scroll-mt-20 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
              Step 3
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-white">
              {locale === 'ja' ? '推奨Mac構成を確認する' : 'Review your recommended Mac'}
            </h2>
          </div>

          {/* 7 Recommendation Profile Pills */}
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Recommendation profiles">
            {PROFILES.map((profile) => {
              const rec = recommendations[profile];
              const active = !customConfig && activeProfile === profile;
              return (
                <button
                  key={profile}
                  type="button"
                  data-testid={`rec-profile-${profile}`}
                  disabled={!rec}
                  onClick={() => selectRecommendationProfile(profile)}
                  className={cn(
                    'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'surface-soft text-zinc-700 hover:bg-zinc-300/70 dark:text-zinc-300 dark:hover:bg-white/12',
                  )}
                >
                  {t.profiles[profile]}
                  {rec?.isParetoOptimal ? ' ★' : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Apple Product-Page Style Hero Card */}
        <div className="surface-card overflow-hidden rounded-3xl">
          <div className="grid grid-cols-1 items-center lg:grid-cols-12">
            {/* Left: Studio 3D Product Render */}
            <div className="relative h-[340px] w-full bg-[#F2F4F8] sm:h-[420px] lg:col-span-6 lg:h-[480px] dark:bg-[#0B0F17]">
              {use3D ? (
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center text-sm text-zinc-400">
                      Loading 3D Mac Studio…
                    </div>
                  }
                >
                  <SiliconWorkspace3D
                    view="mac3d"
                    simulation={simulation}
                    landscape={landscape}
                    onSelectLandscapeConfig={handleSelectLandscape}
                    exploded={explodedView}
                    reducedMotion={reducedMotion}
                    documentVisible={documentVisible}
                    theme={theme}
                    locale={locale}
                    currency={currency}
                    metricScopeModelId="overall"
                    onWebGLError={() => setWebglFailed(true)}
                  />
                </Suspense>
              ) : (
                <Fallback2DWorkspace
                  view="mac3d"
                  simulation={simulation}
                  landscape={landscape}
                  onSelectLandscapeConfig={handleSelectLandscape}
                  exploded={explodedView}
                  currency={currency}
                  locale={locale}
                  theme={theme}
                />
              )}

              <div className="absolute top-4 right-4 flex items-center gap-2">
                <button
                  type="button"
                  data-testid="toggle-exploded"
                  onClick={() => setExplodedView(!explodedView)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition',
                    explodedView
                      ? 'bg-blue-600 text-white shadow'
                      : 'bg-zinc-950/75 text-zinc-100 hover:bg-zinc-900',
                  )}
                >
                  <Eye className="h-3.5 w-3.5" />
                  {locale === 'ja' ? '内部構造' : 'Exploded'}
                </button>
                <button
                  type="button"
                  data-testid="toggle-2d-mode"
                  onClick={() => setForce2D(!force2D)}
                  className="rounded-full bg-zinc-950/75 px-3 py-1.5 text-xs font-medium text-zinc-200 backdrop-blur-md hover:bg-zinc-900"
                >
                  {force2D || !webglSupported ? '3D' : '2D'}
                </button>
              </div>

              {explodedView && (
                <div className="pointer-events-none absolute bottom-4 left-4 rounded-full bg-zinc-950/85 px-3 py-1 text-xs text-amber-200 backdrop-blur">
                  {t.configurator.schematicBadge}
                </div>
              )}
            </div>

            {/* Right: Product Name, Big Price, Verdict, Headroom, Speed, Rationale */}
            <div className="flex flex-col justify-between gap-6 p-6 sm:p-10 lg:col-span-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <StatusBadge status={simulation.overallStatus} locale={locale} size="lg" />
                  <ConfidenceBadge confidence={simulation.overallConfidence} locale={locale} />
                  {customConfig && (
                    <button
                      type="button"
                      onClick={() => selectRecommendationProfile(activeProfile)}
                      className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-white/10 dark:text-zinc-200"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {t.configurator.resetToRecommended}
                    </button>
                  )}
                </div>

                <div>
                  <h3 className="text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-white">
                    {locale === 'ja' ? simulation.macFamily.nameJa : simulation.macFamily.name}
                  </h3>
                  <p className="mt-1 text-base text-zinc-600 dark:text-zinc-300">
                    {simulation.soc.shortName} · {simulation.config.memoryGiB}GB
                    {locale === 'ja' ? ' ユニファイドメモリ' : ' Unified Memory'} ·{' '}
                    {formatStorageLabel(simulation.config.storageGB)} SSD
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {locale === 'ja' ? 'メモリ帯域幅' : 'Memory Bandwidth'}{' '}
                    <span className="font-mono font-medium">
                      {simulation.soc.memoryBandwidthGBs} GB/s
                    </span>{' '}
                    ·{' '}
                    {simulation.macFamily.hasFan
                      ? locale === 'ja'
                        ? 'アクティブ冷却（長時間負荷に有利）'
                        : 'Active cooling'
                      : locale === 'ja'
                        ? 'ファンレス静音設計'
                        : 'Fanless silent design'}
                  </p>
                </div>

                {/* Bold Hero Price */}
                <div className="flex flex-wrap items-baseline gap-3 pt-1">
                  <span
                    data-testid="inspector-price"
                    className="font-mono text-4xl font-bold tracking-tight text-zinc-900 tabular-nums sm:text-5xl dark:text-white"
                  >
                    {formatPrice(
                      simulation.config.priceUsd,
                      simulation.config.priceJpy,
                      currency,
                      locale,
                    )}
                  </span>
                  {priceDeltaUsd !== null && priceDeltaUsd !== 0 && (
                    <span
                      className={cn(
                        'font-mono text-sm font-semibold',
                        priceDeltaUsd > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400',
                      )}
                    >
                      ({formatPriceDelta(priceDeltaUsd, priceDeltaJpy, currency)})
                    </span>
                  )}
                </div>

                {/* 2 Key Telemetry Figures */}
                <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                  <div className="surface-soft rounded-2xl p-4">
                    <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      {simulation.memory.shortfallGiB > 0
                        ? locale === 'ja'
                          ? '不足メモリ量'
                          : 'Memory Shortfall'
                        : locale === 'ja'
                          ? '空きメモリ余力'
                          : 'Free Memory Headroom'}
                    </div>
                    <div
                      className={cn(
                        'mt-1 font-mono text-3xl font-bold tracking-tight tabular-nums',
                        simulation.memory.shortfallGiB > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : simulation.memory.freeMemoryGiB < 6
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400',
                      )}
                    >
                      {simulation.memory.shortfallGiB > 0
                        ? `-${formatGiB(simulation.memory.shortfallGiB)}`
                        : `+${formatGiB(simulation.memory.freeMemoryGiB)}`}
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-300/70 dark:bg-zinc-800">
                      <div
                        style={{ width: `${usedPct}%` }}
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          simulation.memory.shortfallGiB > 0 ? 'bg-rose-500' : 'bg-blue-500',
                        )}
                      />
                    </div>
                    <div className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {formatGiB(simulation.memory.totalAllocatedGiB)} /{' '}
                      {simulation.memory.physicalMemoryGiB} GiB （GPU上限{' '}
                      {simulation.memory.gpuWorkingSetLimitGiB.toFixed(0)} GiB）
                    </div>
                  </div>

                  <div className="surface-soft rounded-2xl p-4">
                    <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      {primaryModel
                        ? `${primaryModel.modelName.split(' ')[0]} · ${
                            locale === 'ja'
                              ? primaryModel.performance.primaryMetricLabelJa
                              : primaryModel.performance.primaryMetricLabel
                          }`
                        : locale === 'ja'
                          ? '推定性能'
                          : 'Estimated Speed'}
                    </div>
                    <div className="mt-1 font-mono text-3xl font-bold tracking-tight text-zinc-900 tabular-nums dark:text-white">
                      {primaryModel?.performance.primaryMetricValue
                        ? formatRange(
                            primaryModel.performance.primaryMetricValue,
                            primaryModel.performance.primaryMetricUnit,
                          )
                        : locale === 'ja'
                          ? '推定不能'
                          : 'Unknown'}
                    </div>
                    <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                      {locale === 'ja'
                        ? `全${simulation.models.length}モデル選択中 · ${t.opModes[operationalMode].label}運用`
                        : `${simulation.models.length} models · ${t.opModes[operationalMode].label} mode`}
                    </p>
                  </div>
                </div>

                {/* Plain-Japanese Recommendation Rationale */}
                {recommendedBaseline && (
                  <ul className="space-y-1.5 pt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                    {(locale === 'ja'
                      ? recommendedBaseline.rationaleJa
                      : recommendedBaseline.rationale
                    )
                      .slice(0, 3)
                      .map((line, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="mt-1 h-4 w-4 shrink-0 text-blue-500" />
                          <span>{line}</span>
                        </li>
                      ))}
                  </ul>
                )}

                {simulation.warnings.length > 0 && (
                  <div className="rounded-2xl bg-amber-500/10 p-3.5 text-sm text-amber-800 dark:text-amber-200">
                    {(locale === 'ja' ? simulation.warningsJa : simulation.warnings)[0]}
                  </div>
                )}
              </div>

              {/* Action Row */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="#customize-mac"
                  className="inline-flex items-center justify-center rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
                >
                  {locale === 'ja' ? 'この構成をカスタマイズ' : 'Customize this Mac'}
                </a>
                <button
                  type="button"
                  data-testid="add-to-compare-btn"
                  onClick={() =>
                    addToCompare({
                      macFamilyId: simulation.config.macFamilyId,
                      socId: simulation.config.socId,
                      memoryGiB: simulation.config.memoryGiB,
                      storageGB: simulation.config.storageGB,
                    })
                  }
                  className={cn(
                    'inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition',
                    isInCompare
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'surface-soft text-zinc-800 hover:bg-zinc-200 dark:text-zinc-100 dark:hover:bg-white/15',
                  )}
                >
                  {isInCompare ? <Check className="h-4 w-4" /> : <GitCompare className="h-4 w-4" />}
                  {isInCompare ? t.inspector.inCompare : t.inspector.addToCompare}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* STEP 4 — APPLE STORE-STYLE BTO CUSTOMIZER */}
      <section id="customize-mac" className="scroll-mt-20 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
              Step 4
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-white">
              {locale === 'ja'
                ? 'SoC・メモリ・SSDをカスタマイズする'
                : 'Customize SoC, memory, and storage'}
            </h2>
            <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">
              {locale === 'ja'
                ? 'Apple公式の正規BTO選択肢のみを表示しています。変更は下のStep 5と上の3Dプレビューに即座に反映されます。'
                : 'Only valid official Apple BTO combinations are shown. Changes immediately update Step 5 and the 3D preview.'}
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-600 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={includeLegacy}
              onChange={(e) => setIncludeLegacy(e.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />
            {t.configurator.includeLegacy}
          </label>
        </div>

        <div className="surface-card space-y-8 rounded-3xl p-6 sm:p-8">
          <div className="flex items-center gap-2.5 rounded-2xl bg-blue-500/8 px-4 py-3 text-sm text-blue-800 dark:text-blue-200">
            <Lock className="h-4 w-4 shrink-0" />
            <span>{t.configurator.btoNotice}</span>
          </div>

          {/* 1. Mac Model Selector */}
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
              1. {t.configurator.macFamily}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {availableMacs.map((mac) => {
                const active = mac.id === simulation.macFamily.id;
                const baseOpt = mac.btoOptions[0]!;
                return (
                  <button
                    key={mac.id}
                    type="button"
                    data-testid={`bto-mac-${mac.id}`}
                    onClick={() => handleSelectFamily(mac.id)}
                    className={cn(
                      'surface-soft flex flex-col items-start rounded-2xl p-4 text-left transition',
                      active
                        ? 'bg-blue-500/8 ring-2 ring-blue-500 dark:bg-blue-500/12'
                        : 'hover:bg-zinc-200/70 dark:hover:bg-white/10',
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {locale === 'ja' ? mac.nameJa : mac.name}
                      </span>
                      {mac.status === 'discontinued' && (
                        <span className="rounded-full bg-zinc-500/20 px-2 py-0.5 text-xs text-zinc-500">
                          {locale === 'ja' ? '旧世代' : 'Legacy'}
                        </span>
                      )}
                    </div>
                    <span className="mt-1 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {baseOpt.basePriceUsd !== null
                        ? `${formatPrice(baseOpt.basePriceUsd, baseOpt.basePriceJpy, currency, locale)}〜`
                        : locale === 'ja'
                          ? '所有機種評価用'
                          : 'Owned evaluation'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. SoC / Core Bin Selector */}
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
              2. {t.configurator.socBin}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {simulation.macFamily.btoOptions.map((bto) => {
                const s = socsById.get(bto.socId);
                if (!s) return null;
                const active = s.id === simulation.soc.id;
                return (
                  <button
                    key={bto.socId}
                    type="button"
                    onClick={() => handleSelectSoc(bto.socId)}
                    className={cn(
                      'surface-soft flex items-center justify-between gap-3 rounded-2xl p-4 text-left transition',
                      active
                        ? 'bg-blue-500/8 ring-2 ring-blue-500 dark:bg-blue-500/12'
                        : 'hover:bg-zinc-200/70 dark:hover:bg-white/10',
                    )}
                  >
                    <div>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {s.name}
                      </div>
                      <div className="mt-1 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        {s.memoryBandwidthGBs} GB/s · RAM: {bto.allowedMemoryGiB.join(' / ')} GB
                      </div>
                    </div>
                    <div className="shrink-0 font-mono text-sm font-semibold text-zinc-900 dark:text-white">
                      {formatPrice(bto.basePriceUsd, bto.basePriceJpy, currency, locale)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Unified Memory & 4. SSD Storage */}
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                  3. {t.configurator.unifiedMemory}
                </h3>
                <span className="font-mono text-xs text-zinc-500">
                  {locale === 'ja' ? '必要メモリ' : 'Needed'}:{' '}
                  {formatGiB(simulation.memory.totalAllocatedGiB)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {activeBto.allowedMemoryGiB.map((mem) => {
                  const active = simulation.config.memoryGiB === mem;
                  const deltaUsd =
                    (activeBto.memoryUpgradeUsd[String(mem)] ?? 0) -
                    (activeBto.memoryUpgradeUsd[String(simulation.config.memoryGiB)] ?? 0);
                  const deltaJpy =
                    (activeBto.memoryUpgradeJpy[String(mem)] ?? 0) -
                    (activeBto.memoryUpgradeJpy[String(simulation.config.memoryGiB)] ?? 0);
                  return (
                    <button
                      key={mem}
                      type="button"
                      data-testid={`select-mem-${mem}`}
                      onClick={() =>
                        setCustomMacConfig({
                          macFamilyId: simulation.macFamily.id,
                          socId: simulation.soc.id,
                          memoryGiB: mem,
                          storageGB: simulation.config.storageGB,
                        })
                      }
                      className={cn(
                        'surface-soft flex flex-col items-start rounded-2xl p-4 text-left transition',
                        active
                          ? 'bg-blue-600 text-white ring-2 ring-blue-500'
                          : 'hover:bg-zinc-200/70 dark:hover:bg-white/10',
                      )}
                    >
                      <span className="font-mono text-lg font-bold">{mem} GB</span>
                      <span
                        className={cn(
                          'mt-0.5 font-mono text-xs',
                          active ? 'text-blue-100' : 'text-zinc-500 dark:text-zinc-400',
                        )}
                      >
                        {active
                          ? locale === 'ja'
                            ? '選択中'
                            : 'Selected'
                          : activeBto.basePriceUsd !== null
                            ? formatPriceDelta(deltaUsd, deltaJpy, currency)
                            : '—'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                  4. {t.configurator.ssdStorage}
                </h3>
                <span className="font-mono text-xs text-zinc-500">
                  {locale === 'ja' ? 'モデル保存' : 'Models'}:{' '}
                  {simulation.memory.storageRequiredGB.toFixed(0)} GB
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {activeBto.allowedStorageGB.map((sto) => {
                  const active = simulation.config.storageGB === sto;
                  const deltaUsd =
                    (activeBto.storageUpgradeUsd[String(sto)] ?? 0) -
                    (activeBto.storageUpgradeUsd[String(simulation.config.storageGB)] ?? 0);
                  const deltaJpy =
                    (activeBto.storageUpgradeJpy[String(sto)] ?? 0) -
                    (activeBto.storageUpgradeJpy[String(simulation.config.storageGB)] ?? 0);
                  return (
                    <button
                      key={sto}
                      type="button"
                      data-testid={`select-ssd-${sto}`}
                      onClick={() =>
                        setCustomMacConfig({
                          macFamilyId: simulation.macFamily.id,
                          socId: simulation.soc.id,
                          memoryGiB: simulation.config.memoryGiB,
                          storageGB: sto,
                        })
                      }
                      className={cn(
                        'surface-soft flex flex-col items-start rounded-2xl p-4 text-left transition',
                        active
                          ? 'bg-blue-600 text-white ring-2 ring-blue-500'
                          : 'hover:bg-zinc-200/70 dark:hover:bg-white/10',
                      )}
                    >
                      <span className="font-mono text-lg font-bold">{formatStorageLabel(sto)}</span>
                      <span
                        className={cn(
                          'mt-0.5 font-mono text-xs',
                          active ? 'text-blue-100' : 'text-zinc-500 dark:text-zinc-400',
                        )}
                      >
                        {active
                          ? locale === 'ja'
                            ? '選択中'
                            : 'Selected'
                          : activeBto.basePriceUsd !== null
                            ? formatPriceDelta(deltaUsd, deltaJpy, currency)
                            : '—'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="sr-only">
            <select
              data-testid="select-mac-family"
              aria-label={t.configurator.macFamily}
              value={simulation.macFamily.id}
              onChange={(e) => handleSelectFamily(e.target.value)}
            >
              {datasets.macs.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* STEP 5 — LIVE PRICE, MEMORY HEADROOM & PERFORMANCE IMPACT */}
      <section id="live-impact" className="scroll-mt-20 space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            Step 5
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-white">
            {locale === 'ja'
              ? '価格・メモリ余力・性能の変化を確認する'
              : 'Inspect live price, memory headroom & model performance'}
          </h2>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">
            {locale === 'ja'
              ? '現在の構成における各モデルの推定速度・動作可否・推奨構成からの差分を一覧できます。'
              : 'Review each selected model’s predicted throughput, runnability status, and delta from the baseline recommendation.'}
          </p>
        </div>

        <div className="surface-card space-y-6 rounded-3xl p-6 sm:p-8">
          {/* 3-Column Live KPI Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="surface-soft rounded-2xl p-5">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {locale === 'ja' ? '選択構成の購入価格' : 'Selected Price'}
              </div>
              <div className="mt-1 font-mono text-3xl font-bold text-zinc-900 tabular-nums dark:text-white">
                {formatPrice(simulation.config.priceUsd, simulation.config.priceJpy, currency, locale)}
              </div>
              <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {priceDeltaUsd !== null && priceDeltaUsd !== 0
                  ? `${locale === 'ja' ? '推奨構成との差額' : 'Vs recommended'}: ${formatPriceDelta(priceDeltaUsd, priceDeltaJpy, currency)}`
                  : locale === 'ja'
                    ? '現在の推奨構成そのまま'
                    : 'Matches recommended baseline'}
              </div>
            </div>

            <div className="surface-soft rounded-2xl p-5">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {simulation.memory.shortfallGiB > 0
                  ? locale === 'ja'
                    ? '不足メモリ量'
                    : 'Memory Shortfall'
                  : locale === 'ja'
                    ? '空きメモリ余力'
                    : 'Free Memory Headroom'}
              </div>
              <div
                className={cn(
                  'mt-1 font-mono text-3xl font-bold tabular-nums',
                  simulation.memory.shortfallGiB > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : simulation.memory.freeMemoryGiB < 6
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400',
                )}
              >
                {simulation.memory.shortfallGiB > 0
                  ? `-${formatGiB(simulation.memory.shortfallGiB)}`
                  : `+${formatGiB(simulation.memory.freeMemoryGiB)}`}
              </div>
              <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {formatGiB(simulation.memory.totalAllocatedGiB)} / {simulation.memory.physicalMemoryGiB}{' '}
                GiB · {locale === 'ja' ? '帯域' : 'BW'} {simulation.soc.memoryBandwidthGBs} GB/s
              </div>
            </div>

            <div className="surface-soft rounded-2xl p-5">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {locale === 'ja' ? '主要ボトルネック' : 'Primary Bottleneck'}
              </div>
              <div className="mt-1.5 text-lg font-semibold text-zinc-900 dark:text-white">
                {locale === 'ja' ? simulation.primaryBottleneckJa : simulation.primaryBottleneck}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <StatusBadge status={simulation.overallStatus} locale={locale} />
                <ConfidenceBadge confidence={simulation.overallConfidence} locale={locale} />
              </div>
            </div>
          </div>

          {/* Per-Model Clean Performance Summary Row */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {simulation.models.map((m) => (
              <div
                key={m.instanceId}
                className="surface-soft flex items-center justify-between gap-4 rounded-2xl p-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: m.color }} />
                    <span className="truncate text-base font-semibold text-zinc-900 dark:text-white">
                      {m.modelName}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={m.status} locale={locale} compact />
                    <ConfidenceBadge confidence={m.performance.confidence} locale={locale} />
                    <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {formatGiB(m.memory.totalModelGiB)}
                    </span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    {locale === 'ja'
                      ? m.performance.primaryMetricLabelJa
                      : m.performance.primaryMetricLabel}
                  </div>
                  <div className="font-mono text-xl font-bold text-zinc-900 tabular-nums dark:text-white">
                    {m.performance.primaryMetricValue
                      ? formatRange(
                          m.performance.primaryMetricValue,
                          m.performance.primaryMetricUnit,
                        )
                      : locale === 'ja'
                        ? '推定不能'
                        : 'Unknown'}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Upgrade / Downgrade Delta Impact (shown whenever customized away from recommendation) */}
          {upgradeImpact && customConfig && (
            <div className="rounded-2xl bg-blue-500/8 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                  {t.configurator.upgradeImpactTitle}
                </span>
                <div className="flex flex-wrap items-center gap-3 font-mono text-sm font-semibold">
                  <span>
                    {formatPriceDelta(
                      upgradeImpact.priceDeltaUsd,
                      upgradeImpact.priceDeltaJpy,
                      currency,
                    )}
                  </span>
                  <span
                    className={
                      upgradeImpact.memoryDeltaGiB >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-500'
                    }
                  >
                    {upgradeImpact.memoryDeltaGiB >= 0 ? '+' : ''}
                    {upgradeImpact.memoryDeltaGiB} GB RAM
                  </span>
                  <span className="text-blue-600 dark:text-blue-400">
                    {upgradeImpact.bandwidthDeltaGBs >= 0 ? '+' : ''}
                    {upgradeImpact.bandwidthDeltaGBs} GB/s
                  </span>
                </div>
              </div>
              {upgradeImpact.newlyRunnableModels.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    +{t.configurator.newlyUnlocked}:
                  </span>
                  {upgradeImpact.newlyRunnableModels.map((m) => (
                    <span
                      key={m.id}
                      className="rounded-full bg-emerald-500/14 px-2.5 py-0.5 font-mono text-emerald-700 dark:text-emerald-300"
                    >
                      {m.shortName}
                    </span>
                  ))}
                </div>
              )}
              {upgradeImpact.newlyUnrunnableModels.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    -{t.configurator.newlyBlocked}:
                  </span>
                  {upgradeImpact.newlyUnrunnableModels.map((m) => (
                    <span
                      key={m.id}
                      className="rounded-full bg-rose-500/14 px-2.5 py-0.5 font-mono text-rose-700 dark:text-rose-300"
                    >
                      {m.shortName}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* STEP 6 — INLINE COMPARISON DECK */}
      <section id="compare-section" className="scroll-mt-20 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            Step 6
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-white">
            {locale === 'ja' ? '他のMac構成と並べて比較する' : 'Compare Mac configurations side by side'}
          </h2>
        </div>
        <CompareMacsView datasets={datasets} currentSimulation={simulation} embedded />
      </section>

      {/* STEP 7 — COLLAPSIBLE DETAILED 3D & TELEMETRY ANALYSIS */}
      <StandardAnalyticsSection
        simulation={simulation}
        landscape={landscape}
        onSelectLandscapeConfig={handleSelectLandscape}
        webglSupported={webglSupported}
        currency={currency}
        locale={locale}
        theme={theme}
      />

      <span className="sr-only">{Math.round(gpuPct)}%</span>
    </div>
  );
}
