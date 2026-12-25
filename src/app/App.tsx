import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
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
import { LiveSimulateWorkspace } from '@/features/simulate/LiveSimulateWorkspace';
import { RaceWorkspace } from '@/features/race/RaceWorkspace';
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
  Film,
  Flag,
  GitCompare,
  HelpCircle,
  Layers,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const VideoStudioWorkspace = lazy(() =>
  import('@/features/video-studio/VideoStudioWorkspace').then((m) => ({
    default: m.VideoStudioWorkspace,
  })),
);

const PRIMARY_MODES: AppMode[] = ['build', 'simulate', 'race', 'create'];
const SECONDARY_MODES: AppMode[] = ['explore', 'compare', 'models'];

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
  const [leftPaneCollapsed, setLeftPaneCollapsed] = useState(false);
  const [rightPaneCollapsed, setRightPaneCollapsed] = useState(false);

  useEffect(() => {
    void initDatasets();
  }, [initDatasets]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [appMode]);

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
  }, [
    datasets,
    activeSimulation,
    recommendedBaseline,
    customConfig,
    socsById,
    systemMemory,
    thresholds,
  ]);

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
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#07090e] text-zinc-200">
        <Cpu className="h-8 w-8 animate-pulse text-sky-500" />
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

  const modeIcon = (m: AppMode) => {
    if (m === 'build') return SlidersHorizontal;
    if (m === 'simulate') return Play;
    if (m === 'race') return Flag;
    if (m === 'create') return Film;
    if (m === 'explore') return Sparkles;
    if (m === 'compare') return GitCompare;
    return Search;
  };

  return (
    <div className="flex min-h-screen flex-col">
      {/* PRECISION HARDWARE STUDIO NAVIGATION BAR */}
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/92 backdrop-blur-xl dark:border-white/10 dark:bg-[#07090E]/92">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2 px-3 py-2 lg:flex-nowrap sm:px-5">
          {/* Brand */}
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAppMode('race')}
              className="flex shrink-0 items-center gap-2 text-left whitespace-nowrap"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sky-500 text-zinc-950">
                <Cpu className="h-4 w-4" />
              </div>
              <span className="font-mono text-sm font-extrabold tracking-wider whitespace-nowrap text-zinc-900 uppercase dark:text-white">
                SILICON LAB
              </span>
            </button>

            {/* Build Standard/Expert Switch (only when in Build mode) */}
            {appMode === 'build' && (
              <div
                role="group"
                aria-label="Build Layout Mode"
                className="lab-inset inline-flex shrink-0 items-center p-0.5"
              >
                <button
                  type="button"
                  data-testid="ui-mode-standard"
                  onClick={() => setUiExperience('standard')}
                  className={cn(
                    'rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap transition',
                    uiExperience === 'standard'
                      ? 'bg-sky-500 text-zinc-950'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white',
                  )}
                >
                  Standard
                </button>
                <button
                  type="button"
                  data-testid="ui-mode-expert"
                  onClick={() => setUiExperience('expert')}
                  className={cn(
                    'rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap transition',
                    uiExperience === 'expert'
                      ? 'bg-sky-500 text-zinc-950'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white',
                  )}
                >
                  Expert
                </button>
              </div>
            )}
          </div>

          {/* Primary 4 Studio Modes + Secondary Catalog Tabs */}
          <nav
            aria-label="Application Modes"
            className="flex min-w-0 items-center gap-1 overflow-x-auto sm:overflow-visible"
          >
            <div className="lab-inset inline-flex shrink-0 items-center p-0.5">
              {PRIMARY_MODES.map((m) => {
                const Icon = modeIcon(m);
                const active = appMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    data-testid={`nav-mode-${m}`}
                    onClick={() => setAppMode(m)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-bold whitespace-nowrap transition',
                      active
                        ? m === 'create'
                          ? 'bg-violet-600 text-white'
                          : 'bg-sky-500 text-zinc-950'
                        : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{t.modes[m]}</span>
                  </button>
                );
              })}
            </div>

            <span className="mx-1 hidden h-4 w-px bg-zinc-300 dark:bg-white/15 md:inline-block" />

            <div className="flex shrink-0 items-center gap-0.5">
              {SECONDARY_MODES.map((m) => {
                const Icon = modeIcon(m);
                const active = appMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    data-testid={`nav-mode-${m}`}
                    onClick={() => setAppMode(m)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-xs font-semibold whitespace-nowrap transition',
                      active
                        ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950'
                        : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden xl:inline">{t.modes[m]}</span>
                    {m === 'compare' && compareCount > 0 && (
                      <span className="rounded bg-sky-500/20 px-1 font-mono text-xs text-sky-600 dark:text-sky-300">
                        {compareCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Right Utility Strip */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              data-testid="toggle-currency"
              onClick={() => setCurrency(currency === 'JPY' ? 'USD' : 'JPY')}
              className="lab-inset px-2 py-1 font-mono text-xs font-semibold whitespace-nowrap text-zinc-800 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              {currency === 'JPY' ? '¥ JPY' : '$ USD'}
            </button>

            <button
              type="button"
              data-testid="toggle-locale"
              onClick={() => setLocale(locale === 'ja' ? 'en' : 'ja')}
              className="lab-inset px-2 py-1 text-xs font-semibold whitespace-nowrap text-zinc-800 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              {locale === 'ja' ? 'EN' : '日本語'}
            </button>

            <button
              type="button"
              data-testid="toggle-theme"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={t.nav.toggleTheme}
              className="lab-inset p-1.5 text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              data-testid="share-url-btn"
              onClick={handleShareUrl}
              title={t.nav.share}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/12 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-sky-600 hover:bg-sky-500 hover:text-zinc-950 dark:text-sky-300"
            >
              {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
              <span className="hidden 2xl:inline">{copiedUrl ? t.nav.copied : t.nav.share}</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              title={t.nav.exportJson}
              className="lab-inset hidden p-1.5 text-zinc-700 hover:bg-zinc-200 sm:inline-flex dark:text-zinc-200 dark:hover:bg-white/15"
            >
              <Download className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowSourcesModal(true)}
              title={`${t.nav.dataSources} (${datasets.metadata.lastUpdatedAt})`}
              className="lab-inset hidden items-center gap-1 px-2 py-1 font-mono text-xs whitespace-nowrap text-zinc-600 hover:bg-zinc-200 lg:inline-flex dark:text-zinc-300 dark:hover:bg-white/15"
            >
              <Database className="h-3.5 w-3.5 text-sky-500" />
              <span className="hidden 2xl:inline">{datasets.metadata.lastUpdatedAt}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGuideModal(true)}
              aria-label={t.nav.guide}
              className="lab-inset p-1.5 text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN INTERACTIVE STAGE */}
      <main className="flex-1">
        {appMode === 'race' && (
          <RaceWorkspace
            datasets={datasets}
            landscape={landscape}
            macsById={macsById}
            socsById={socsById}
            webglSupported={webglSupported}
          />
        )}

        {appMode === 'simulate' && (
          <LiveSimulateWorkspace
            datasets={datasets}
            activeSimulation={activeSimulation}
            landscape={landscape}
            macsById={macsById}
            socsById={socsById}
            webglSupported={webglSupported}
          />
        )}

        {appMode === 'create' && (
          <Suspense
            fallback={
              <div className="flex h-[65vh] items-center justify-center font-mono text-sm text-zinc-400">
                Loading Video Studio (Mediabunny + GSAP + WebCodecs)…
              </div>
            }
          >
            <VideoStudioWorkspace
              datasets={datasets}
              activeSimulation={activeSimulation}
              macsById={macsById}
              socsById={socsById}
            />
          </Suspense>
        )}

        {appMode === 'compare' && (
          <CompareMacsView datasets={datasets} currentSimulation={activeSimulation} />
        )}

        {appMode === 'models' && (
          <ModelExplorerView datasets={datasets} currentSimulation={activeSimulation} />
        )}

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

        {(appMode === 'explore' || (appMode === 'build' && uiExperience === 'expert')) && (
          <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-4 p-4 sm:p-5">
            {appMode === 'explore' && (
              <div className="lab-panel bg-sky-500/8 px-5 py-4 text-sm">
                <div className="font-semibold text-sky-700 dark:text-sky-300">
                  {t.exploreMyMac.bannerTitle}
                </div>
                <p className="mt-1 text-zinc-600 dark:text-zinc-300">
                  {t.exploreMyMac.bannerDesc}
                </p>
              </div>
            )}

            {!isMobile && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="collapse-left-pane"
                  onClick={() => setLeftPaneCollapsed((v) => !v)}
                  className="lab-inset inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
                >
                  {leftPaneCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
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
                  className="lab-inset inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/15"
                >
                  {rightPaneCollapsed ? (
                    <PanelRightOpen className="h-4 w-4" />
                  ) : (
                    <PanelRightClose className="h-4 w-4" />
                  )}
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

            {isMobile && (
              <div className="lab-inset grid grid-cols-3 gap-1 p-1">
                {(['workload', 'workspace', 'inspector'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    data-testid={`mobile-tab-${tab}`}
                    onClick={() => setMobileTab(tab)}
                    className={cn(
                      'rounded py-2 text-xs font-semibold transition',
                      mobileTab === tab
                        ? 'bg-sky-500 text-zinc-950'
                        : 'text-zinc-600 dark:text-zinc-300',
                    )}
                  >
                    {t.mobileTabs[tab]}
                  </button>
                ))}
              </div>
            )}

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

            <div className="lab-panel">
              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-zinc-800 hover:text-sky-500 dark:text-zinc-200"
              >
                <span className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-sky-500" />
                  {t.inspector.analyticsDrawer}
                </span>
                {drawerOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
              </button>

              {drawerOpen && (
                <div className="grid grid-cols-1 gap-6 border-t border-zinc-200/70 p-5 lg:grid-cols-2 dark:border-white/10">
                  <div>
                    <div className="mb-2 text-sm font-semibold">
                      {locale === 'ja'
                        ? 'ユニファイドメモリ成分分解 (GiB)'
                        : 'Unified Memory Breakdown (GiB)'}
                    </div>
                    <MemoryBreakdownChart
                      simulation={activeSimulation}
                      locale={locale}
                      theme={theme}
                    />
                  </div>
                  <div className="space-y-3 text-sm">
                    <div className="font-semibold">
                      {locale === 'ja'
                        ? 'SoCアーキテクチャ・Neural Engine注記'
                        : 'SoC Architecture & Neural Engine Note'}
                    </div>
                    <p className="lab-inset p-3.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {activeSimulation.soc.aneUsageNote}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSourcesModal(true)}
                        className="lab-inset inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-200 dark:hover:bg-white/15"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-sky-500" />
                        {t.nav.dataSources}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAppMode('compare')}
                        className="inline-flex items-center gap-1.5 rounded-md bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-600 hover:bg-sky-500 hover:text-zinc-950 dark:text-sky-300"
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

      {/* COMPACT ATTRIBUTION FOOTER */}
      <footer className="mt-6 border-t border-zinc-200/70 py-4 text-xs text-zinc-500 dark:border-white/8 dark:text-zinc-400">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2 px-4 sm:px-5">
          <span>
            Silicon Lab — Unofficial Local AI Hardware Simulator · SIMULATED PERFORMANCE (Not affiliated with Apple Inc. or model developers).
          </span>
          <span className="font-mono">
            {t.nav.updated}: {datasets.metadata.lastUpdatedAt} · MIT (App) / MPL-2.0 (Mediabunny)
          </span>
        </div>
      </footer>

      <AppModals datasets={datasets} />
    </div>
  );
}

export default App;
