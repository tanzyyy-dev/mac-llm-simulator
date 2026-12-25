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
import { StandardWorkspace } from '@/features/standard/StandardWorkspace';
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
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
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
  const uiExperience = useLabStore((s) => s.uiExperience);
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
  const setUiExperience = useLabStore((s) => s.setUiExperience);
  const setAppMode = useLabStore((s) => s.setAppMode);
  const setShowGuideModal = useLabStore((s) => s.setShowGuideModal);
  const setShowSourcesModal = useLabStore((s) => s.setShowSourcesModal);

  const isMobile = useIsMobile();
  const [webglSupported] = useState(() => detectWebGLSupport());
  const [mobileTab, setMobileTab] = useState<'workload' | 'workspace' | 'inspector'>('workspace');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  // Collapsible Expert Mode side panes
  const [leftPaneCollapsed, setLeftPaneCollapsed] = useState(false);
  const [rightPaneCollapsed, setRightPaneCollapsed] = useState(false);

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
      // Clipboard may be restricted in headless contexts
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
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#090b10] text-zinc-200">
        <Cpu className="h-8 w-8 animate-pulse text-blue-500" />
        <div className="font-mono text-sm">
          {loadError ? `Error: ${loadError}` : 'Initializing Silicon Lab…'}
        </div>
      </div>
    );
  }

  const centerColClass =
    leftPaneCollapsed && rightPaneCollapsed
      ? 'lg:col-span-12'
      : leftPaneCollapsed || rightPaneCollapsed
        ? 'lg:col-span-9'
        : 'lg:col-span-6';

  return (
    <div className="flex min-h-screen flex-col">
      {/* Minimal Apple-Inspired Single-Row Global Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200/70 bg-white/88 backdrop-blur-xl dark:border-white/8 dark:bg-[#090B10]/88">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 lg:flex-nowrap sm:px-6">
          {/* Brand + Standard/Expert Segmented Toggle */}
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAppMode('build')}
              className="flex shrink-0 items-center gap-2 text-left whitespace-nowrap"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-sm">
                <Cpu className="h-4 w-4" />
              </div>
              <span className="text-base font-semibold tracking-tight whitespace-nowrap text-zinc-900 dark:text-white">
                Silicon Lab
              </span>
            </button>

            <div
              role="group"
              aria-label="Interface Mode"
              className="surface-soft inline-flex shrink-0 items-center rounded-full p-0.5"
            >
              <button
                type="button"
                data-testid="ui-mode-standard"
                onClick={() => {
                  setUiExperience('standard');
                  setAppMode('build');
                }}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap transition',
                  uiExperience === 'standard'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-blue-600 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white',
                )}
              >
                Standard
              </button>
              <button
                type="button"
                data-testid="ui-mode-expert"
                onClick={() => setUiExperience('expert')}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap transition',
                  uiExperience === 'expert'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-blue-600 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white',
                )}
              >
                Expert
              </button>
            </div>
          </div>

          {/* 4 Application Modes */}
          <nav aria-label="Application Modes" className="flex shrink-0 items-center gap-1">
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
                    'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition xl:text-sm',
                    active
                      ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950'
                      : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white',
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden md:inline">{t.modes[m]}</span>
                  {m === 'compare' && compareCount > 0 && (
                    <span className="rounded-full bg-blue-500/20 px-1.5 font-mono text-xs text-blue-600 dark:text-blue-300">
                      {compareCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Clean Restrained Utility Controls */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="toggle-currency"
              onClick={() => setCurrency(currency === 'JPY' ? 'USD' : 'JPY')}
              className="surface-soft rounded-full px-2.5 py-1.5 font-mono text-xs font-semibold whitespace-nowrap text-zinc-800 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              {currency === 'JPY' ? '¥ JPY' : '$ USD'}
            </button>

            <button
              type="button"
              data-testid="toggle-locale"
              onClick={() => setLocale(locale === 'ja' ? 'en' : 'ja')}
              className="surface-soft rounded-full px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-zinc-800 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              {locale === 'ja' ? 'EN' : '日本語'}
            </button>

            <button
              type="button"
              data-testid="toggle-theme"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={t.nav.toggleTheme}
              className="surface-soft rounded-full p-2 text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              data-testid="share-url-btn"
              onClick={handleShareUrl}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-blue-600/12 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-blue-600 hover:bg-blue-600 hover:text-white dark:text-blue-300"
            >
              {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
              <span className="hidden xl:inline">{copiedUrl ? t.nav.copied : t.nav.share}</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              title={t.nav.exportJson}
              className="surface-soft hidden rounded-full p-2 text-zinc-700 hover:bg-zinc-200 sm:inline-flex dark:text-zinc-200 dark:hover:bg-white/15"
            >
              <Download className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowSourcesModal(true)}
              title={`${t.nav.dataSources} (${datasets.metadata.lastUpdatedAt})`}
              className="surface-soft hidden items-center gap-1.5 rounded-full px-2.5 py-1.5 font-mono text-xs whitespace-nowrap text-zinc-600 hover:bg-zinc-200 lg:inline-flex dark:text-zinc-300 dark:hover:bg-white/15"
            >
              <Database className="h-3.5 w-3.5 text-blue-500" />
              <span className="hidden 2xl:inline">{datasets.metadata.lastUpdatedAt}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGuideModal(true)}
              aria-label={t.nav.guide}
              className="surface-soft rounded-full p-2 text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {appMode === 'compare' && (
          <CompareMacsView datasets={datasets} currentSimulation={activeSimulation} />
        )}

        {appMode === 'models' && (
          <ModelExplorerView datasets={datasets} currentSimulation={activeSimulation} />
        )}

        {/* STANDARD MODE (Default Build Experience) */}
        {appMode === 'build' && uiExperience === 'standard' && (
          <StandardWorkspace
            datasets={datasets}
            simulation={activeSimulation}
            recommendations={recommendations}
            recommendedBaseline={recommendedBaseline}
            landscape={landscape}
            socsById={socsById}
            webglSupported={webglSupported}
            upgradeImpact={upgradeImpact}
          />
        )}

        {/* EXPERT MODE (Refined 3-Pane Cockpit with Collapsible Panes) OR EXPLORE MY MAC */}
        {(appMode === 'explore' || (appMode === 'build' && uiExperience === 'expert')) && (
          <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-4 p-4 sm:p-5">
            {appMode === 'explore' && (
              <div className="surface-card rounded-2xl bg-blue-500/8 px-5 py-4 text-sm">
                <div className="font-semibold text-blue-700 dark:text-blue-300">
                  {t.exploreMyMac.bannerTitle}
                </div>
                <p className="mt-1 text-zinc-600 dark:text-zinc-300">
                  {t.exploreMyMac.bannerDesc}
                </p>
              </div>
            )}

            {/* Expert Mode Panel Collapse Controls (Desktop) */}
            {!isMobile && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="collapse-left-pane"
                  onClick={() => setLeftPaneCollapsed((v) => !v)}
                  className="surface-soft inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
                >
                  {leftPaneCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
                  {leftPaneCollapsed
                    ? locale === 'ja'
                      ? 'モデル選択パネルを表示'
                      : 'Show Workload Studio'
                    : locale === 'ja'
                      ? '左パネルを折りたたむ'
                      : 'Hide Left Pane'}
                </button>
                <button
                  type="button"
                  data-testid="collapse-right-pane"
                  onClick={() => setRightPaneCollapsed((v) => !v)}
                  className="surface-soft inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
                >
                  {rightPaneCollapsed ? <PanelRightOpen className="h-4 w-4" /> : <PanelRightClose className="h-4 w-4" />}
                  {rightPaneCollapsed
                    ? locale === 'ja'
                      ? '分析インスペクタを表示'
                      : 'Show Inspector'
                    : locale === 'ja'
                      ? '右パネルを折りたたむ'
                      : 'Hide Right Pane'}
                </button>
              </div>
            )}

            {/* Mobile Step/Tab Switcher (< lg) */}
            {isMobile && (
              <div className="surface-soft grid grid-cols-3 gap-1 rounded-2xl p-1">
                {(['workload', 'workspace', 'inspector'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    data-testid={`mobile-tab-${tab}`}
                    onClick={() => setMobileTab(tab)}
                    className={cn(
                      'rounded-xl py-2.5 text-xs font-semibold transition',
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

            {/* Desktop 3-Pane Expert Grid / Mobile Active Tab */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {((!isMobile && !leftPaneCollapsed) || (isMobile && mobileTab === 'workload')) && (
                <div className="lg:col-span-3">
                  <WorkloadStudio models={datasets.models} />
                </div>
              )}

              {(!isMobile || mobileTab === 'workspace') && (
                <div className={centerColClass}>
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

              {((!isMobile && !rightPaneCollapsed) || (isMobile && mobileTab === 'inspector')) && (
                <div className="lg:col-span-3">
                  <SimulationInspector
                    simulation={activeSimulation}
                    recommendedBaseline={recommendedBaseline}
                  />
                </div>
              )}
            </div>

            {appMode === 'explore' && (
              <ExploreMyMacMatrix datasets={datasets} simulation={activeSimulation} />
            )}

            {/* Collapsible Bottom Analytics Drawer */}
            <div className="surface-card rounded-2xl">
              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                className="flex w-full items-center justify-between px-5 py-3.5 text-sm font-semibold text-zinc-800 hover:text-blue-600 dark:text-zinc-200"
              >
                <span className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-blue-500" />
                  {t.inspector.analyticsDrawer}
                </span>
                {drawerOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
              </button>

              {drawerOpen && (
                <div className="grid grid-cols-1 gap-6 border-t border-zinc-200/70 p-5 lg:grid-cols-2 dark:border-white/10">
                  <div>
                    <div className="mb-2 text-sm font-semibold">
                      {locale === 'ja' ? 'ユニファイドメモリ成分分解 (GiB)' : 'Unified Memory Breakdown (GiB)'}
                    </div>
                    <MemoryBreakdownChart
                      simulation={activeSimulation}
                      locale={locale}
                      theme={theme}
                    />
                  </div>
                  <div className="space-y-3 text-sm">
                    <div className="font-semibold">
                      {locale === 'ja' ? 'SoCアーキテクチャ・Neural Engine注記' : 'SoC Architecture & Neural Engine Note'}
                    </div>
                    <p className="surface-soft rounded-xl p-3.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {activeSimulation.soc.aneUsageNote}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSourcesModal(true)}
                        className="surface-soft inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold hover:bg-zinc-200 dark:hover:bg-white/15"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-blue-500" />
                        {t.nav.dataSources}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAppMode('compare')}
                        className="inline-flex items-center gap-1.5 rounded-full bg-blue-600/12 px-3.5 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-600 hover:text-white dark:text-blue-300"
                      >
                        <GitCompare className="h-3.5 w-3.5" />
                        {t.modes.compare} ({compareCount})
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="mt-12 border-t border-zinc-200/70 py-6 text-xs text-zinc-500 dark:border-white/8 dark:text-zinc-400">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-6">
          <span>
            Silicon Lab — Unofficial Local AI Hardware Simulator (Not affiliated with Apple Inc. or model developers).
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
