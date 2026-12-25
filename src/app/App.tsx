import { useEffect, useMemo, useState } from 'react';
import {
  computeLandscapeAndRecommendations,
  computeUpgradeImpact,
  simulateWorkload,
} from '@/engine';
import { buildConfigFromSelection, useLabStore } from '@/stores/useLabStore';
import { TRANSLATIONS } from '@/i18n/translations';
import { detectWebGLSupport, useIsMobile } from '@/hooks/useEnvironment';
import { encodeShareableState } from '@/utils/urlState';
import { triggerFileDownload } from '@/utils/formatters';
import { WorkloadStudio } from '@/features/workloads/WorkloadStudio';
import { SiliconWorkspacePane } from '@/features/configurator/SiliconWorkspacePane';
import { SimulationInspector } from '@/features/simulation/SimulationInspector';
import { CompareMacsView } from '@/features/comparison/CompareMacsView';
import { ModelExplorerView } from '@/features/model-explorer/ModelExplorerView';
import { ExploreMyMacMatrix } from '@/features/configurator/ExploreMyMacMatrix';
import { MemoryBreakdownChart } from '@/charts/TelemetryCharts';
import { AppModals } from './Modals';
import type { AppMode } from '@/types';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Download,
  GitCompare,
  HelpCircle,
  Layers,
  Moon,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const APP_MODES: AppMode[] = ['build', 'explore', 'compare', 'models'];

export function App() {
  const initDatasets = useLabStore((s) => s.initDatasets);
  const loading = useLabStore((s) => s.loading);
  const loadError = useLabStore((s) => s.loadError);
  const datasets = useLabStore((s) => s.datasets);

  const locale = useLabStore((s) => s.locale);
  const currency = useLabStore((s) => s.currency);
  const theme = useLabStore((s) => s.theme);
  const appMode = useLabStore((s) => s.appMode);
  const operationalMode = useLabStore((s) => s.operationalMode);
  const activePresetId = useLabStore((s) => s.activePresetId);
  const activeProfile = useLabStore((s) => s.activeProfile);
  const customConfig = useLabStore((s) => s.customConfig);
  const items = useLabStore((s) => s.items);
  const systemMemory = useLabStore((s) => s.systemMemory);
  const thresholds = useLabStore((s) => s.thresholds);
  const maxBudgetUsd = useLabStore((s) => s.maxBudgetUsd);
  const compareCount = useLabStore((s) => s.compareConfigs.length);

  const setLocale = useLabStore((s) => s.setLocale);
  const setCurrency = useLabStore((s) => s.setCurrency);
  const setTheme = useLabStore((s) => s.setTheme);
  const setAppMode = useLabStore((s) => s.setAppMode);
  const applyPreset = useLabStore((s) => s.applyPreset);
  const setShowGuideModal = useLabStore((s) => s.setShowGuideModal);
  const setShowSourcesModal = useLabStore((s) => s.setShowSourcesModal);

  const isMobile = useIsMobile();
  const [webglSupported] = useState(() => detectWebGLSupport());
  const [mobileTab, setMobileTab] = useState<'workload' | 'workspace' | 'inspector'>('workspace');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    void initDatasets();
  }, [initDatasets]);

  const t = TRANSLATIONS[locale];

  const { socsById, macsById, modelsById } = useMemo(() => {
    if (!datasets) {
      return { socsById: new Map(), macsById: new Map(), modelsById: new Map() };
    }
    return {
      socsById: new Map(datasets.socs.map((s) => [s.id, s])),
      macsById: new Map(datasets.macs.map((m) => [m.id, m])),
      modelsById: new Map(datasets.models.map((m) => [m.id, m])),
    };
  }, [datasets]);

  // Run Pareto optimization & 7 auto-recommendations reactively
  const { landscape, recommendations } = useMemo(() => {
    if (!datasets) {
      return {
        landscape: [],
        recommendations: {
          minimum_cost: null,
          best_value: null,
          balanced: null,
          performance: null,
          headroom: null,
          portable: null,
          desktop: null,
        },
      };
    }
    return computeLandscapeAndRecommendations({
      macs: datasets.macs,
      socsById,
      modelsById,
      benchmarks: datasets.benchmarks,
      items,
      mode: operationalMode,
      systemMemory,
      thresholds,
      maxBudgetUsd,
    });
  }, [datasets, socsById, modelsById, items, operationalMode, systemMemory, thresholds, maxBudgetUsd]);

  const recommendedBaseline =
    recommendations[activeProfile] ?? recommendations.balanced ?? recommendations.minimum_cost;

  // Resolve currently active Mac simulation (custom BTO override OR active recommendation)
  const activeSimulation = useMemo(() => {
    if (!datasets) return null;
    if (customConfig) {
      const cfg = buildConfigFromSelection(customConfig, macsById, socsById);
      if (cfg) {
        const macFamily = macsById.get(cfg.macFamilyId)!;
        const soc = socsById.get(cfg.socId)!;
        return simulateWorkload({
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
        });
      }
    }
    return recommendedBaseline?.simulation ?? landscape[0]?.simulation ?? null;
  }, [
    datasets,
    customConfig,
    macsById,
    socsById,
    modelsById,
    items,
    operationalMode,
    systemMemory,
    thresholds,
    recommendedBaseline,
    landscape,
  ]);

  const upgradeImpact = useMemo(() => {
    if (!datasets || !activeSimulation || !recommendedBaseline || !customConfig) return null;
    if (activeSimulation.config.id === recommendedBaseline.config.id) return null;
    return computeUpgradeImpact({
      baselineSim: recommendedBaseline.simulation,
      targetSim: activeSimulation,
      allModels: datasets.models,
      socsById,
      benchmarks: datasets.benchmarks,
      systemMemory,
      thresholds,
    });
  }, [datasets, activeSimulation, recommendedBaseline, customConfig, socsById, systemMemory, thresholds]);

  const handleShareUrl = async () => {
    if (!activeSimulation) return;
    const encoded = encodeShareableState({
      appMode,
      opMode: operationalMode,
      activePresetId,
      selectedMac: {
        macFamilyId: activeSimulation.config.macFamilyId,
        socId: activeSimulation.config.socId,
        memoryGiB: activeSimulation.config.memoryGiB,
        storageGB: activeSimulation.config.storageGB,
      },
      items,
      systemMemory,
      currency,
      locale,
    });
    const url = new URL(window.location.href);
    url.searchParams.set('s', encoded);
    window.history.replaceState(null, '', url.toString());
    try {
      await navigator.clipboard.writeText(url.toString());
    } catch {
      // Clipboard may be restricted in non-HTTPS/headless tests
    }
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2200);
  };

  const handleExportJson = () => {
    if (!activeSimulation) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      simulator: 'Silicon Lab',
      operationalMode,
      macConfiguration: activeSimulation.config,
      memorySummary: activeSimulation.memory,
      overallStatus: activeSimulation.overallStatus,
      overallConfidence: activeSimulation.overallConfidence,
      models: activeSimulation.models,
    };
    triggerFileDownload(
      `silicon-lab-config-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
    );
  };

  if (loading || !datasets || !activeSimulation) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#07090d] text-zinc-200">
        <Cpu className="h-8 w-8 animate-pulse text-blue-500" />
        <div className="font-mono text-sm">
          {loadError ? `Error: ${loadError}` : 'Initializing Silicon Lab Simulation Engine…'}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Navigation Cockpit Header */}
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#07090D]/88">
        <div className="mx-auto flex max-w-[1720px] flex-wrap items-center justify-between gap-2 px-3 py-2 xl:flex-nowrap sm:px-4">
          {/* Brand */}
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 via-cyan-500 to-violet-600 text-white shadow-md shadow-blue-500/20">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight text-zinc-900 dark:text-white">
                  Silicon Lab
                </span>
                <span className="hidden rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-600 2xl:inline dark:text-cyan-300">
                  APPLE SILICON AI
                </span>
              </div>
              <div className="hidden text-[10px] text-zinc-500 2xl:block dark:text-zinc-400">
                {t.appTagline}
              </div>
            </div>
          </div>

          {/* 4 Main Application Modes */}
          <nav aria-label="Application Modes" className="flex shrink-0 items-center gap-0.5 rounded-xl border border-zinc-200/80 bg-zinc-100/70 p-0.5 dark:border-white/10 dark:bg-white/[0.04]">
            {APP_MODES.map((m) => {
              const Icon =
                m === 'build'
                  ? SlidersHorizontal
                  : m === 'explore'
                    ? Sparkles
                    : m === 'compare'
                      ? GitCompare
                      : Search;
              const active = appMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  data-testid={`nav-mode-${m}`}
                  onClick={() => setAppMode(m)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition',
                    active
                      ? 'bg-white text-blue-600 shadow-sm dark:bg-blue-600 dark:text-white'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.modes[m]}</span>
                  {m === 'compare' && compareCount > 0 && (
                    <span className="rounded-full bg-cyan-500/20 px-1.5 font-mono text-[10px] text-cyan-600 dark:text-cyan-200">
                      {compareCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Utility Controls: Presets, Currency, Locale, Theme, Share, Sources */}
          <div className="flex flex-wrap items-center gap-1">
            <select
              aria-label={t.nav.presets}
              data-testid="preset-selector"
              value={activePresetId ?? ''}
              onChange={(e) => {
                if (e.target.value) applyPreset(e.target.value);
              }}
              className="max-w-[155px] rounded-lg border border-zinc-300/80 bg-white px-2 py-1.5 text-xs font-medium text-zinc-800 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
            >
              <option value="" disabled>
                {t.nav.presets}…
              </option>
              {datasets.presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {locale === 'ja' ? p.nameJa : p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              data-testid="toggle-currency"
              onClick={() => setCurrency(currency === 'JPY' ? 'USD' : 'JPY')}
              className="rounded-lg border border-zinc-300/80 px-2 py-1.5 font-mono text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              {currency === 'JPY' ? '¥ JPY' : '$ USD'}
            </button>

            <button
              type="button"
              data-testid="toggle-locale"
              onClick={() => setLocale(locale === 'ja' ? 'en' : 'ja')}
              className="rounded-lg border border-zinc-300/80 px-2 py-1.5 font-mono text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              {locale === 'ja' ? 'EN' : '日本語'}
            </button>

            <button
              type="button"
              data-testid="toggle-theme"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={t.nav.toggleTheme}
              className="rounded-lg border border-zinc-300/80 p-1.5 text-zinc-700 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              data-testid="share-url-btn"
              onClick={handleShareUrl}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-500/40 bg-blue-500/10 px-2.5 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-500 hover:text-white dark:text-blue-300"
            >
              {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
              <span className="hidden xl:inline">{copiedUrl ? t.nav.copied : t.nav.share}</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              title={t.nav.exportJson}
              className="rounded-lg border border-zinc-300/80 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowSourcesModal(true)}
              className="hidden items-center gap-1 rounded-lg border border-zinc-300/80 px-2 py-1.5 font-mono text-[10px] text-zinc-600 hover:bg-zinc-100 lg:inline-flex dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/10"
            >
              <Database className="h-3 w-3 text-cyan-500" />
              <span>{datasets.metadata.lastUpdatedAt}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGuideModal(true)}
              aria-label={t.nav.guide}
              className="rounded-lg border border-zinc-300/80 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/10"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto flex w-full max-w-[1720px] flex-1 flex-col gap-3 p-3 sm:p-4">
        {appMode === 'compare' && (
          <CompareMacsView datasets={datasets} currentSimulation={activeSimulation} />
        )}

        {appMode === 'models' && (
          <ModelExplorerView datasets={datasets} currentSimulation={activeSimulation} />
        )}

        {(appMode === 'build' || appMode === 'explore') && (
          <>
            {appMode === 'explore' && (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/8 px-4 py-2.5 text-xs">
                <div className="font-semibold text-cyan-700 dark:text-cyan-300">
                  {t.exploreMyMac.bannerTitle}
                </div>
                <p className="mt-0.5 text-zinc-600 dark:text-zinc-300">
                  {t.exploreMyMac.bannerDesc}
                </p>
              </div>
            )}

            {/* Mobile Step/Tab Switcher (< lg) */}
            {isMobile && (
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-200 bg-zinc-100 p-1 dark:border-white/10 dark:bg-white/[0.04]">
                {(['workload', 'workspace', 'inspector'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    data-testid={`mobile-tab-${tab}`}
                    onClick={() => setMobileTab(tab)}
                    className={cn(
                      'rounded-lg py-2 text-xs font-semibold transition',
                      mobileTab === tab
                        ? 'bg-blue-600 text-white shadow'
                        : 'text-zinc-600 dark:text-zinc-300',
                    )}
                  >
                    {t.mobileTabs[tab]}
                  </button>
                ))}
              </div>
            )}

            {/* Desktop 3-Pane Cockpit / Mobile Active Tab */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              {(!isMobile || mobileTab === 'workload') && (
                <div className="lg:col-span-3">
                  <WorkloadStudio models={datasets.models} />
                </div>
              )}

              {(!isMobile || mobileTab === 'workspace') && (
                <div className="lg:col-span-6">
                  <SiliconWorkspacePane
                    simulation={activeSimulation}
                    recommendations={recommendations}
                    landscape={landscape}
                    macs={datasets.macs}
                    socsById={socsById}
                    webglSupported={webglSupported}
                    upgradeImpact={upgradeImpact}
                  />
                </div>
              )}

              {(!isMobile || mobileTab === 'inspector') && (
                <div className="lg:col-span-3">
                  <SimulationInspector
                    simulation={activeSimulation}
                    recommendedBaseline={recommendedBaseline}
                  />
                </div>
              )}
            </div>

            {/* Explore My Mac: Full 25-Model Compatibility Matrix */}
            {appMode === 'explore' && (
              <ExploreMyMacMatrix datasets={datasets} simulation={activeSimulation} />
            )}

            {/* Collapsible Bottom Telemetry & Analytics Drawer */}
            <div className="glass-panel rounded-2xl">
              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-zinc-700 hover:text-blue-500 dark:text-zinc-200"
              >
                <span className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-cyan-500" />
                  {t.inspector.analyticsDrawer}
                </span>
                {drawerOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
              </button>

              {drawerOpen && (
                <div className="grid grid-cols-1 gap-4 border-t border-zinc-200/80 p-4 lg:grid-cols-2 dark:border-white/10">
                  <div>
                    <div className="mb-1 text-xs font-semibold">
                      {locale === 'ja' ? 'ユニファイドメモリ成分分解 (GiB)' : 'Unified Memory Component Breakdown (GiB)'}
                    </div>
                    <MemoryBreakdownChart
                      simulation={activeSimulation}
                      locale={locale}
                      theme={theme}
                    />
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="font-semibold">
                      {locale === 'ja' ? 'SoCアーキテクチャ・Neural Engine注記' : 'SoC Architecture & Neural Engine Note'}
                    </div>
                    <p className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 text-[11px] leading-relaxed text-zinc-600 dark:border-white/10 dark:bg-white/[0.02] dark:text-zinc-300">
                      {activeSimulation.soc.aneUsageNote}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowSourcesModal(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-[11px] font-medium hover:bg-zinc-100 dark:border-white/15 dark:hover:bg-white/5"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-cyan-500" />
                        {t.nav.dataSources}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAppMode('compare')}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600/15 px-2.5 py-1.5 text-[11px] font-semibold text-blue-600 hover:bg-blue-600 hover:text-white dark:text-blue-300"
                      >
                        <GitCompare className="h-3.5 w-3.5" />
                        {t.modes.compare} ({compareCount})
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-200/70 py-3 text-center text-[11px] text-zinc-500 dark:border-white/10 dark:text-zinc-400">
        <div className="mx-auto flex max-w-[1720px] flex-wrap items-center justify-between gap-2 px-4">
          <span>
            Silicon Lab — Unofficial Local AI Hardware Simulator (Not affiliated with Apple Inc. or model authors).
          </span>
          <span className="font-mono">
            {t.nav.updated}: {datasets.metadata.lastUpdatedAt} · MIT License
          </span>
        </div>
      </footer>

      <AppModals datasets={datasets} />
    </div>
  );
}

export default App;
