import { lazy, Suspense, useMemo, useState } from 'react';
import type { MacFamily, RecommendationProfile, SocSpec } from '@/schemas';
import type {
  LandscapePoint,
  RecommendationResult,
  WorkloadSimulationResult,
  WorkspaceView,
} from '@/types';
import type { UpgradeImpactSummary } from '@/engine';
import { formatStorageLabel } from '@/engine';
import { TRANSLATIONS } from '@/i18n/translations';
import { useLabStore } from '@/stores/useLabStore';
import { useDocumentVisible, useReducedMotion } from '@/hooks/useEnvironment';
import { Fallback2DWorkspace } from '@/scene/Fallback2DWorkspace';
import { MemoryBreakdownChart, ParetoScatter2DChart } from '@/charts/TelemetryCharts';
import { formatPrice, formatPriceDelta } from '@/utils/formatters';
import {
  Activity,
  BarChart3,
  Box,
  Cpu,
  Eye,
  Info,
  Layers,
  Lock,
  RotateCcw,
  ScatterChart as ScatterIcon,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const SiliconWorkspace3D = lazy(() => import('@/scene/SiliconWorkspace3D'));

const PROFILES: RecommendationProfile[] = [
  'minimum_cost',
  'best_value',
  'balanced',
  'performance',
  'headroom',
  'portable',
  'desktop',
];

const WORKSPACE_VIEWS: WorkspaceView[] = [
  'mac3d',
  'memory3d',
  'flow3d',
  'landscape3d',
  'charts2d',
];

interface Props {
  simulation: WorkloadSimulationResult;
  recommendations: Record<RecommendationProfile, RecommendationResult | null>;
  landscape: LandscapePoint[];
  macs: MacFamily[];
  socsById: Map<string, SocSpec>;
  webglSupported: boolean;
  upgradeImpact: UpgradeImpactSummary | null;
}

export function SiliconWorkspacePane({
  simulation,
  recommendations,
  landscape,
  macs,
  socsById,
  webglSupported,
  upgradeImpact,
}: Props) {
  const locale = useLabStore((s) => s.locale);
  const currency = useLabStore((s) => s.currency);
  const theme = useLabStore((s) => s.theme);
  const workspaceView = useLabStore((s) => s.workspaceView);
  const explodedView = useLabStore((s) => s.explodedView);
  const force2D = useLabStore((s) => s.force2D);
  const activeProfile = useLabStore((s) => s.activeProfile);
  const customConfig = useLabStore((s) => s.customConfig);
  const includeLegacy = useLabStore((s) => s.includeLegacyInConfigurator);

  const setWorkspaceView = useLabStore((s) => s.setWorkspaceView);
  const setExplodedView = useLabStore((s) => s.setExplodedView);
  const setForce2D = useLabStore((s) => s.setForce2D);
  const selectRecommendationProfile = useLabStore((s) => s.selectRecommendationProfile);
  const setCustomMacConfig = useLabStore((s) => s.setCustomMacConfig);
  const setIncludeLegacy = useLabStore((s) => s.setIncludeLegacyInConfigurator);

  const reducedMotion = useReducedMotion();
  const documentVisible = useDocumentVisible();
  const [webglFailed, setWebglFailed] = useState(false);
  const [landscapeMetricScope, setLandscapeMetricScope] = useState<string | 'overall'>('overall');

  const t = TRANSLATIONS[locale];
  const use3D = webglSupported && !force2D && !webglFailed && workspaceView !== 'charts2d';

  const availableMacs = useMemo(
    () => macs.filter((m) => includeLegacy || m.status === 'current' || m.id === simulation.macFamily.id),
    [macs, includeLegacy, simulation.macFamily.id],
  );

  const activeBto = useMemo(
    () =>
      simulation.macFamily.btoOptions.find((b) => b.socId === simulation.soc.id) ??
      simulation.macFamily.btoOptions[0]!,
    [simulation.macFamily, simulation.soc.id],
  );

  const handleSelectFamily = (macFamilyId: string) => {
    const fam = macs.find((m) => m.id === macFamilyId);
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
    const nextMem = bto.allowedMemoryGiB.includes(simulation.config.memoryGiB)
      ? simulation.config.memoryGiB
      : bto.baseMemoryGiB;
    const nextStorage = bto.allowedStorageGB.includes(simulation.config.storageGB)
      ? simulation.config.storageGB
      : bto.baseStorageGB;
    setCustomMacConfig({
      macFamilyId: simulation.macFamily.id,
      socId: bto.socId,
      memoryGiB: nextMem,
      storageGB: nextStorage,
    });
  };

  const handleSelectMemory = (memoryGiB: number) => {
    setCustomMacConfig({
      macFamilyId: simulation.macFamily.id,
      socId: simulation.soc.id,
      memoryGiB,
      storageGB: simulation.config.storageGB,
    });
  };

  const handleSelectStorage = (storageGB: number) => {
    setCustomMacConfig({
      macFamilyId: simulation.macFamily.id,
      socId: simulation.soc.id,
      memoryGiB: simulation.config.memoryGiB,
      storageGB,
    });
  };

  const handleLandscapePick = (point: LandscapePoint) => {
    setCustomMacConfig({
      macFamilyId: point.config.macFamilyId,
      socId: point.config.socId,
      memoryGiB: point.config.memoryGiB,
      storageGB: point.config.storageGB,
    });
  };

  return (
    <section aria-label="Silicon Workspace" className="flex h-full flex-col gap-3">
      {/* 3D / 2D Interactive Stage */}
      <div className="surface-card relative flex flex-col overflow-hidden rounded-3xl">
        {/* Top Stage Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/70 px-3 py-2 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Workspace visualization mode">
            {WORKSPACE_VIEWS.map((view) => {
              const Icon =
                view === 'mac3d'
                  ? Box
                  : view === 'memory3d'
                    ? Layers
                    : view === 'flow3d'
                      ? Activity
                      : view === 'landscape3d'
                        ? ScatterIcon
                        : BarChart3;
              const active = workspaceView === view;
              return (
                <button
                  key={view}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`view-tab-${view}`}
                  onClick={() => setWorkspaceView(view)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition',
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-white/10',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.views[view]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {workspaceView === 'mac3d' && (
              <button
                type="button"
                data-testid="toggle-exploded"
                onClick={() => setExplodedView(!explodedView)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition',
                  explodedView
                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                    : 'border-zinc-300/70 text-zinc-600 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/5',
                )}
              >
                <Eye className="h-3 w-3" />
                {t.configurator.explodedView}
              </button>
            )}

            {workspaceView === 'landscape3d' && simulation.models.length > 0 && (
              <select
                value={landscapeMetricScope}
                onChange={(e) => setLandscapeMetricScope(e.target.value)}
                aria-label="Landscape metric scope"
                className="rounded-lg border border-zinc-300/70 bg-white px-2 py-1 text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
              >
                <option value="overall">
                  {locale === 'ja' ? '総合ワークロード指数' : 'Overall Workload Index'}
                </option>
                {simulation.models.map((m) => (
                  <option key={m.instanceId} value={m.instanceId}>
                    {m.modelName} ({m.performance.primaryMetricUnit || m.category})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              data-testid="toggle-2d-mode"
              onClick={() => setForce2D(!force2D)}
              className="rounded-lg border border-zinc-300/70 px-2 py-1 font-mono text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/5"
            >
              {force2D || !webglSupported ? t.nav.enable3D : t.nav.force2D}
            </button>
          </div>
        </div>

        {/* Canvas Viewport */}
        <div className="relative h-[320px] w-full sm:h-[360px] xl:h-[395px]">
          {workspaceView === 'charts2d' ? (
            <div className="grid h-full grid-cols-1 gap-3 overflow-y-auto p-3 md:grid-cols-2">
              <div className="rounded-xl border border-zinc-200/70 p-2.5 dark:border-white/10">
                <div className="mb-1 text-xs font-semibold">
                  {locale === 'ja' ? 'ユニファイドメモリ内訳 & GPU上限' : 'Unified Memory Breakdown & GPU Limit'}
                </div>
                <MemoryBreakdownChart simulation={simulation} locale={locale} theme={theme} />
              </div>
              <div className="rounded-xl border border-zinc-200/70 p-2.5 dark:border-white/10">
                <div className="mb-1 text-xs font-semibold">
                  {locale === 'ja' ? '価格 vs 推定性能 (Pareto Frontier)' : 'Price vs Performance (Pareto Frontier)'}
                </div>
                <div className="h-44">
                  <ParetoScatter2DChart
                    landscape={landscape}
                    selectedConfigId={simulation.config.id}
                    onSelectConfig={handleLandscapePick}
                    currency={currency}
                    locale={locale}
                    theme={theme}
                  />
                </div>
              </div>
            </div>
          ) : use3D ? (
            <Suspense
              fallback={
                <div className="flex h-full w-full items-center justify-center text-xs text-zinc-400">
                  Loading 3D Silicon Engine…
                </div>
              }
            >
              <SiliconWorkspace3D
                view={workspaceView}
                simulation={simulation}
                landscape={landscape}
                onSelectLandscapeConfig={handleLandscapePick}
                exploded={explodedView}
                reducedMotion={reducedMotion}
                documentVisible={documentVisible}
                theme={theme}
                locale={locale}
                currency={currency}
                metricScopeModelId={landscapeMetricScope}
                onWebGLError={() => setWebglFailed(true)}
              />
            </Suspense>
          ) : (
            <Fallback2DWorkspace
              view={workspaceView}
              simulation={simulation}
              landscape={landscape}
              onSelectLandscapeConfig={handleLandscapePick}
              exploded={explodedView}
              currency={currency}
              locale={locale}
              theme={theme}
            />
          )}

          {/* Contextual Scientific Honesty Overlays */}
          <div className="pointer-events-none absolute right-3 bottom-2.5 left-3 flex flex-wrap items-end justify-between gap-2">
            <div className="rounded-lg border border-white/10 bg-zinc-950/75 px-2.5 py-1 text-xs font-mono text-zinc-200 backdrop-blur">
              {locale === 'ja' ? simulation.config.labelJa : simulation.config.label}
              <span className="ml-2 text-cyan-400">{simulation.soc.memoryBandwidthGBs} GB/s</span>
            </div>

            {workspaceView === 'mac3d' && explodedView && (
              <div className="rounded-lg border border-amber-400/30 bg-zinc-950/85 px-2 py-1 text-xs text-amber-200 backdrop-blur">
                {t.configurator.schematicBadge}
              </div>
            )}
            {workspaceView === 'flow3d' && (
              <div className="rounded-lg border border-cyan-400/30 bg-zinc-950/85 px-2 py-1 text-xs text-cyan-200 backdrop-blur">
                {t.configurator.conceptualFlowBadge}
              </div>
            )}
            {!webglSupported && workspaceView !== 'charts2d' && (
              <div className="rounded-lg border border-zinc-500/40 bg-zinc-950/85 px-2 py-1 text-xs text-zinc-300">
                WebGL Unavailable — 2D Interactive Fallback Active
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Auto-Recommendation Profile Switcher */}
      <div className="surface-card rounded-2xl p-4">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100">
            <Sparkles className="h-3.5 w-3.5 text-cyan-500" />
            <span>{t.configurator.recommendationsTitle}</span>
          </div>
          {customConfig && (
            <button
              type="button"
              onClick={() => selectRecommendationProfile(activeProfile)}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-500 hover:underline"
            >
              <RotateCcw className="h-3 w-3" />
              {t.configurator.resetToRecommended}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 2xl:grid-cols-7">
          {PROFILES.map((profile) => {
            const rec = recommendations[profile];
            const isSelected = !customConfig && activeProfile === profile;
            const socLabel = rec
              ? rec.simulation.soc.shortName.replace(/\s*\([^)]*\)/, '').trim()
              : '';
            return (
              <button
                key={profile}
                type="button"
                data-testid={`rec-profile-${profile}`}
                disabled={!rec}
                onClick={() => selectRecommendationProfile(profile)}
                className={cn(
                  'flex flex-col rounded-lg border p-2 text-left transition-all',
                  isSelected
                    ? 'border-blue-500 bg-blue-500/12 shadow-sm'
                    : 'border-zinc-200/80 hover:border-zinc-400 dark:border-white/10 dark:hover:border-white/25',
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold leading-tight text-zinc-700 dark:text-zinc-200">
                    {t.profiles[profile]}
                  </span>
                  {rec?.isParetoOptimal && (
                    <span title={t.configurator.paretoFrontier} className="shrink-0 text-xs text-cyan-500">
                      ★
                    </span>
                  )}
                </div>
                {rec ? (
                  <>
                    <div className="mt-1 truncate font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {socLabel} · {rec.config.memoryGiB}G
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-zinc-900 tabular-nums dark:text-white">
                      {formatPrice(rec.config.priceUsd, rec.config.priceJpy, currency, locale)}
                    </div>
                  </>
                ) : (
                  <div className="mt-1 text-xs text-zinc-400">—</div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mac BTO Configurator */}
      <div className="surface-card rounded-2xl p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100">
            <Cpu className="h-3.5 w-3.5 text-blue-500" />
            <span>{t.configurator.title}</span>
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            <input
              type="checkbox"
              checked={includeLegacy}
              onChange={(e) => setIncludeLegacy(e.target.checked)}
              className="accent-blue-500"
            />
            {t.configurator.includeLegacy}
          </label>
        </div>

        {/* Non-upgradeable BTO Disclaimer */}
        <div className="mb-3 flex items-center gap-1.5 rounded-lg border border-blue-500/20 bg-blue-500/5 px-2.5 py-1.5 text-xs text-blue-700 dark:text-blue-300">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>{t.configurator.btoNotice}</span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {/* Mac Family Selector */}
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {t.configurator.macFamily}
            </span>
            <select
              data-testid="select-mac-family"
              value={simulation.macFamily.id}
              onChange={(e) => handleSelectFamily(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
            >
              <optgroup label={t.configurator.currentLineup}>
                {availableMacs
                  .filter((m) => m.status === 'current')
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {locale === 'ja' ? m.nameJa : m.name}
                    </option>
                  ))}
              </optgroup>
              {availableMacs.some((m) => m.status === 'discontinued') && (
                <optgroup label={t.configurator.legacyOwned}>
                  {availableMacs
                    .filter((m) => m.status === 'discontinued')
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {locale === 'ja' ? m.nameJa : m.name}
                      </option>
                    ))}
                </optgroup>
              )}
            </select>
          </label>

          {/* SoC / Core Bin Selector */}
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {t.configurator.socBin}
            </span>
            <select
              data-testid="select-mac-soc"
              value={simulation.soc.id}
              onChange={(e) => handleSelectSoc(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
            >
              {simulation.macFamily.btoOptions.map((bto) => {
                const s = socsById.get(bto.socId);
                if (!s) return null;
                return (
                  <option key={bto.socId} value={bto.socId}>
                    {s.shortName} · {s.memoryBandwidthGBs} GB/s
                  </option>
                );
              })}
            </select>
          </label>
        </div>

        {/* Valid Unified Memory Tiers */}
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>{t.configurator.unifiedMemory}</span>
              <span className="font-mono text-xs text-cyan-500">
                {simulation.soc.memoryBandwidthGBs} GB/s
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeBto.allowedMemoryGiB.map((mem) => {
                const active = simulation.config.memoryGiB === mem;
                return (
                  <button
                    key={mem}
                    type="button"
                    data-testid={`select-mem-${mem}`}
                    onClick={() => handleSelectMemory(mem)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition',
                      active
                        ? 'border-blue-500 bg-blue-600 text-white shadow-sm'
                        : 'border-zinc-300/70 bg-transparent text-zinc-700 hover:border-blue-400 dark:border-white/15 dark:text-zinc-200',
                    )}
                  >
                    {mem} GB
                  </button>
                );
              })}
            </div>
          </div>

          {/* Valid SSD Storage Tiers */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>{t.configurator.ssdStorage}</span>
              <span className="font-mono text-xs text-zinc-400">
                {locale === 'ja' ? 'モデル要' : 'Models'}: {simulation.memory.storageRequiredGB.toFixed(0)} GB
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeBto.allowedStorageGB.map((sto) => {
                const active = simulation.config.storageGB === sto;
                return (
                  <button
                    key={sto}
                    type="button"
                    data-testid={`select-ssd-${sto}`}
                    onClick={() => handleSelectStorage(sto)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition',
                      active
                        ? 'border-blue-500 bg-blue-600 text-white shadow-sm'
                        : 'border-zinc-300/70 bg-transparent text-zinc-700 hover:border-blue-400 dark:border-white/15 dark:text-zinc-200',
                    )}
                  >
                    {formatStorageLabel(sto)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live Delta & Newly Unlocked Models Impact */}
        {upgradeImpact && customConfig && (
          <div className="mt-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 text-xs dark:border-white/10 dark:bg-white/[0.02]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1 font-semibold text-zinc-700 dark:text-zinc-200">
                <Info className="h-3.5 w-3.5 text-cyan-500" />
                {t.configurator.upgradeImpactTitle}
              </span>
              <div className="flex items-center gap-2 font-mono text-xs">
                <span className="text-zinc-500">
                  {formatPriceDelta(upgradeImpact.priceDeltaUsd, upgradeImpact.priceDeltaJpy, currency)}
                </span>
                <span
                  className={
                    upgradeImpact.memoryDeltaGiB >= 0 ? 'text-emerald-500' : 'text-rose-500'
                  }
                >
                  {upgradeImpact.memoryDeltaGiB >= 0 ? '+' : ''}
                  {upgradeImpact.memoryDeltaGiB} GB RAM
                </span>
                <span className="text-cyan-500">
                  {upgradeImpact.bandwidthDeltaGBs >= 0 ? '+' : ''}
                  {upgradeImpact.bandwidthDeltaGBs} GB/s
                </span>
              </div>
            </div>

            {upgradeImpact.newlyRunnableModels.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1 text-xs">
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  +{t.configurator.newlyUnlocked}:
                </span>
                {upgradeImpact.newlyRunnableModels.slice(0, 6).map((m) => (
                  <span
                    key={m.id}
                    className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-xs text-emerald-700 dark:text-emerald-300"
                  >
                    {m.shortName}
                  </span>
                ))}
              </div>
            )}

            {upgradeImpact.newlyUnrunnableModels.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1 text-xs">
                <span className="font-medium text-rose-600 dark:text-rose-400">
                  -{t.configurator.newlyBlocked}:
                </span>
                {upgradeImpact.newlyUnrunnableModels.slice(0, 6).map((m) => (
                  <span
                    key={m.id}
                    className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-xs text-rose-700 dark:text-rose-300"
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
  );
}
