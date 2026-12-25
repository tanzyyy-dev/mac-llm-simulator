import { create } from 'zustand';
import {
  BenchmarkCatalogSchema,
  MacCatalogSchema,
  MetadataSchema,
  ModelCatalogSchema,
  PresetCatalogSchema,
  SocCatalogSchema,
  type AIModelSpec,
  type MacFamily,
  type OperationalMode,
  type RecommendationProfile,
  type SocSpec,
} from '@/schemas';
import {
  buildMacConfigId,
  computeLandscapeAndRecommendations,
  createDefaultWorkloadParams,
  DEFAULT_SYSTEM_MEMORY,
  DEFAULT_THRESHOLDS,
  formatStorageLabel,
  WORKLOAD_MODEL_COLORS,
} from '@/engine';
import { RACE_PRESETS, type SimulationScenarioId } from '@/sim';
import { DEFAULT_VIDEO_SETTINGS, type VideoExportSettings } from '@/video/types';
import type {
  AppMode,
  Currency,
  LoadedDatasets,
  Locale,
  MacConfiguration,
  SimulationThresholds,
  SystemMemorySettings,
  ThemeMode,
  UiExperience,
  WorkloadItem,
  WorkloadItemParams,
  WorkspaceView,
} from '@/types';
import { decodeShareableState } from '@/utils/urlState';

const STORAGE_KEY = 'silicon-lab-state-v3';

export interface MacSelection {
  macFamilyId: string;
  socId: string;
  memoryGiB: number;
  storageGB: number;
}

export interface SavedSimulationRun {
  id: string;
  savedAt: string;
  mode: 'simulate' | 'race';
  scenarioId: SimulationScenarioId;
  machineALabel: string;
  machineBLabel?: string;
  modelSummary: string;
  durationASec: number;
  durationBSec?: number;
  peakMemAGiB: number;
  peakMemBGiB?: number;
  completedA: boolean;
  completedB?: boolean;
}

interface PersistedSlice {
  locale: Locale;
  currency: Currency;
  theme: ThemeMode;
  uiExperience: UiExperience;
  appMode: AppMode;
  workspaceView: WorkspaceView;
  operationalMode: OperationalMode;
  activePresetId: string | null;
  activeProfile: RecommendationProfile;
  customConfig: MacSelection | null;
  items: WorkloadItem[];
  systemMemory: SystemMemorySettings;
  maxBudgetUsd: number | null;
  compareConfigs: MacSelection[];
  compareBaselineId: string | null;
  force2D: boolean;
  hasSeenGuide: boolean;
  simScenarioId: SimulationScenarioId;
  simAmbientTempC: number;
  simAcConnected: boolean;
  simInitialBatteryPct: number;
  simEnduranceLoops: number;
  simSeed: number;
  racePresetId: string | null;
  raceMachineA: MacSelection;
  raceMachineB: MacSelection;
  savedRuns: SavedSimulationRun[];
  videoSettings: VideoExportSettings;
  videoSourceMode: 'race' | 'single';
}

export interface LabStoreState {
  // Datasets
  loading: boolean;
  loadError: string | null;
  datasets: LoadedDatasets | null;

  // UI & Preferences
  locale: Locale;
  currency: Currency;
  theme: ThemeMode;
  uiExperience: UiExperience;
  appMode: AppMode;
  workspaceView: WorkspaceView;
  explodedView: boolean;
  force2D: boolean;
  includeLegacyInConfigurator: boolean;
  showGuideModal: boolean;
  showSourcesModal: boolean;
  showMethodologyModal: boolean;
  hasSeenGuide: boolean;

  // Workload State (shared across Build, Simulate, Race, Create)
  activePresetId: string | null;
  operationalMode: OperationalMode;
  items: WorkloadItem[];
  systemMemory: SystemMemorySettings;
  thresholds: SimulationThresholds;
  maxBudgetUsd: number | null;

  // Hardware Selection & Compare
  activeProfile: RecommendationProfile;
  customConfig: MacSelection | null;
  compareConfigs: MacSelection[];
  compareBaselineId: string | null;

  // Phase 3: Live Simulation, Race & Video Studio Shared State
  simScenarioId: SimulationScenarioId;
  simAmbientTempC: number;
  simAcConnected: boolean;
  simInitialBatteryPct: number;
  simEnduranceLoops: number;
  simSeed: number;
  simAudioMuted: boolean; // Always starts muted on load!
  simAudioVolume: number;
  racePresetId: string | null;
  raceMachineA: MacSelection;
  raceMachineB: MacSelection;
  savedRuns: SavedSimulationRun[];
  videoSettings: VideoExportSettings;
  videoSourceMode: 'race' | 'single';

  // Actions
  initDatasets: () => Promise<void>;
  setLocale: (locale: Locale) => void;
  setCurrency: (currency: Currency) => void;
  setTheme: (theme: ThemeMode) => void;
  setUiExperience: (exp: UiExperience) => void;
  setAppMode: (mode: AppMode) => void;
  setWorkspaceView: (view: WorkspaceView) => void;
  setExplodedView: (v: boolean) => void;
  setForce2D: (v: boolean) => void;
  setIncludeLegacyInConfigurator: (v: boolean) => void;
  setShowGuideModal: (v: boolean) => void;
  setShowSourcesModal: (v: boolean) => void;
  setShowMethodologyModal: (v: boolean) => void;

  // Workload Actions
  applyPreset: (presetId: string) => void;
  applyRacePreset: (racePresetId: string) => void;
  setOperationalMode: (mode: OperationalMode) => void;
  addModel: (modelId: string) => void;
  removeWorkloadItem: (instanceId: string) => void;
  toggleWorkloadItem: (instanceId: string) => void;
  updateWorkloadParams: (instanceId: string, patch: Partial<WorkloadItemParams>) => void;
  toggleKeepLoaded: (instanceId: string) => void;
  moveWorkloadItem: (instanceId: string, direction: -1 | 1) => void;
  updateSystemMemory: (patch: Partial<SystemMemorySettings>) => void;
  updateThresholds: (patch: Partial<SimulationThresholds>) => void;
  setMaxBudgetUsd: (budget: number | null) => void;

  // Hardware Actions
  selectRecommendationProfile: (profile: RecommendationProfile) => void;
  setCustomMacConfig: (cfg: MacSelection | null) => void;
  addToCompare: (cfg: MacSelection) => void;
  removeFromCompare: (configId: string) => void;
  setCompareBaseline: (configId: string | null) => void;
  clearCompare: () => void;

  // Phase 3 Actions
  setSimScenarioId: (id: SimulationScenarioId) => void;
  setSimAmbientTempC: (c: number) => void;
  setSimAcConnected: (v: boolean) => void;
  setSimInitialBatteryPct: (pct: number) => void;
  setSimEnduranceLoops: (loops: number) => void;
  setSimAudioMuted: (muted: boolean) => void;
  setSimAudioVolume: (vol: number) => void;
  setRaceMachineA: (sel: MacSelection) => void;
  setRaceMachineB: (sel: MacSelection) => void;
  saveSimulationRun: (run: SavedSimulationRun) => void;
  deleteSavedRun: (id: string) => void;
  updateVideoSettings: (patch: Partial<VideoExportSettings>) => void;
  setVideoSourceMode: (mode: 'race' | 'single') => void;
  openVideoStudioFrom: (source: 'race' | 'single', templateId?: VideoExportSettings['templateId']) => void;
}

const DEFAULT_RACE = RACE_PRESETS[0]!;

function buildConfigFromSelection(
  sel: MacSelection,
  macsById: Map<string, MacFamily>,
  socsById: Map<string, SocSpec>,
): MacConfiguration | null {
  const mac = macsById.get(sel.macFamilyId);
  if (!mac) return null;
  const bto = mac.btoOptions.find((b) => b.socId === sel.socId) ?? mac.btoOptions[0];
  if (!bto) return null;
  const soc = socsById.get(bto.socId);
  if (!soc) return null;

  const memoryGiB = bto.allowedMemoryGiB.includes(sel.memoryGiB)
    ? sel.memoryGiB
    : bto.baseMemoryGiB;
  const storageGB = bto.allowedStorageGB.includes(sel.storageGB)
    ? sel.storageGB
    : bto.baseStorageGB;

  const memUsd = bto.memoryUpgradeUsd[String(memoryGiB)] ?? 0;
  const memJpy = bto.memoryUpgradeJpy[String(memoryGiB)] ?? 0;
  const stoUsd = bto.storageUpgradeUsd[String(storageGB)] ?? 0;
  const stoJpy = bto.storageUpgradeJpy[String(storageGB)] ?? 0;

  const priceUsd = bto.basePriceUsd !== null ? bto.basePriceUsd + memUsd + stoUsd : null;
  const priceJpy = bto.basePriceJpy !== null ? bto.basePriceJpy + memJpy + stoJpy : null;
  const shortBase = mac.name.replace(/\s*\([^)]*\)\s*/g, '').trim();
  const shortBaseJa = mac.nameJa.replace(/\s*\([^)]*\)\s*/g, '').trim();

  return {
    id: buildMacConfigId(mac.id, soc.id, memoryGiB, storageGB),
    macFamilyId: mac.id,
    socId: soc.id,
    memoryGiB,
    storageGB,
    priceUsd,
    priceJpy,
    priceConfidence: bto.priceConfidence,
    isCurrent: mac.status === 'current',
    label: `${shortBase} · ${soc.shortName} · ${memoryGiB}GB · ${formatStorageLabel(storageGB)}`,
    labelJa: `${shortBaseJa} · ${soc.shortName} · ${memoryGiB}GB · ${formatStorageLabel(storageGB)}`,
  };
}

export { buildConfigFromSelection };

function createItemsFromPreset(
  presetId: string,
  datasets: LoadedDatasets,
): { items: WorkloadItem[]; mode: OperationalMode } | null {
  const preset = datasets.presets.find((p) => p.id === presetId);
  if (!preset) return null;
  const modelsById = new Map(datasets.models.map((m) => [m.id, m]));
  const items: WorkloadItem[] = [];
  preset.items.forEach((pi, idx) => {
    const model = modelsById.get(pi.modelId);
    if (!model) return;
    const defaults = createDefaultWorkloadParams(model);
    items.push({
      instanceId: `${model.id}-${idx + 1}`,
      modelId: model.id,
      enabled: true,
      keepLoadedAfterStep: pi.keepLoadedAfterStep ?? true,
      color: WORKLOAD_MODEL_COLORS[idx % WORKLOAD_MODEL_COLORS.length]!,
      params: {
        ...defaults,
        quantization: pi.quantization ?? defaults.quantization,
        backend: pi.backend ?? defaults.backend,
        contextLength: pi.contextLength ?? defaults.contextLength,
      },
    });
  });
  return { items, mode: preset.mode };
}

function createItemsFromRacePreset(
  racePresetId: string,
  datasets: LoadedDatasets,
): {
  items: WorkloadItem[];
  mode: OperationalMode;
  scenarioId: SimulationScenarioId;
  machineA: MacSelection;
  machineB: MacSelection;
} | null {
  const rp = RACE_PRESETS.find((r) => r.id === racePresetId);
  if (!rp) return null;
  const modelsById = new Map(datasets.models.map((m) => [m.id, m]));
  const items: WorkloadItem[] = [];
  rp.items.forEach((ri, idx) => {
    const model = modelsById.get(ri.modelId);
    if (!model) return;
    const defaults = createDefaultWorkloadParams(model);
    items.push({
      instanceId: `${model.id}-r${idx + 1}`,
      modelId: model.id,
      enabled: true,
      keepLoadedAfterStep: ri.keepLoadedAfterStep ?? true,
      color: WORKLOAD_MODEL_COLORS[idx % WORKLOAD_MODEL_COLORS.length]!,
      params: {
        ...defaults,
        quantization: ri.quantization ?? defaults.quantization,
        backend: ri.backend ?? defaults.backend,
        contextLength: ri.contextLength ?? defaults.contextLength,
        outputTokens: ri.outputTokens ?? defaults.outputTokens,
      },
    });
  });
  return {
    items,
    mode: rp.operationalMode,
    scenarioId: rp.scenarioId,
    machineA: rp.machineA,
    machineB: rp.machineB,
  };
}

function saveToStorage(state: LabStoreState): void {
  if (typeof window === 'undefined') return;
  try {
    const slice: PersistedSlice = {
      locale: state.locale,
      currency: state.currency,
      theme: state.theme,
      uiExperience: state.uiExperience,
      appMode: state.appMode,
      workspaceView: state.workspaceView,
      operationalMode: state.operationalMode,
      activePresetId: state.activePresetId,
      activeProfile: state.activeProfile,
      customConfig: state.customConfig,
      items: state.items,
      systemMemory: state.systemMemory,
      maxBudgetUsd: state.maxBudgetUsd,
      compareConfigs: state.compareConfigs,
      compareBaselineId: state.compareBaselineId,
      force2D: state.force2D,
      hasSeenGuide: state.hasSeenGuide,
      simScenarioId: state.simScenarioId,
      simAmbientTempC: state.simAmbientTempC,
      simAcConnected: state.simAcConnected,
      simInitialBatteryPct: state.simInitialBatteryPct,
      simEnduranceLoops: state.simEnduranceLoops,
      simSeed: state.simSeed,
      racePresetId: state.racePresetId,
      raceMachineA: state.raceMachineA,
      raceMachineB: state.raceMachineB,
      savedRuns: state.savedRuns,
      videoSettings: state.videoSettings,
      videoSourceMode: state.videoSourceMode,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slice));
  } catch {
    // Ignore storage quota errors
  }
}

function loadFromStorage(): Partial<PersistedSlice> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PersistedSlice>;
  } catch {
    return null;
  }
}

function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
    root.classList.remove('light');
  } else {
    root.classList.remove('dark');
    root.classList.add('light');
  }
}

function resolveDataUrl(filename: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normBase = base.endsWith('/') ? base : `${base}/`;
  return `${normBase}data/${filename}`;
}

export const useLabStore = create<LabStoreState>((set, get) => ({
  loading: true,
  loadError: null,
  datasets: null,

  locale: 'ja',
  currency: 'JPY',
  theme: 'dark',
  uiExperience: 'standard',
  appMode: 'race',
  workspaceView: 'mac3d',
  explodedView: false,
  force2D: false,
  includeLegacyInConfigurator: false,
  showGuideModal: false,
  showSourcesModal: false,
  showMethodologyModal: false,
  hasSeenGuide: false,

  activePresetId: null,
  operationalMode: DEFAULT_RACE.operationalMode,
  items: [],
  systemMemory: DEFAULT_SYSTEM_MEMORY,
  thresholds: DEFAULT_THRESHOLDS,
  maxBudgetUsd: null,

  activeProfile: 'balanced',
  customConfig: DEFAULT_RACE.machineB,
  compareConfigs: [],
  compareBaselineId: null,

  simScenarioId: DEFAULT_RACE.scenarioId,
  simAmbientTempC: 22,
  simAcConnected: false,
  simInitialBatteryPct: 92,
  simEnduranceLoops: 1,
  simSeed: 42026,
  simAudioMuted: true,
  simAudioVolume: 0.55,
  racePresetId: DEFAULT_RACE.id,
  raceMachineA: DEFAULT_RACE.machineA,
  raceMachineB: DEFAULT_RACE.machineB,
  savedRuns: [],
  videoSettings: DEFAULT_VIDEO_SETTINGS,
  videoSourceMode: 'race',

  initDatasets: async () => {
    set({ loading: true, loadError: null });
    try {
      const [metaRes, socsRes, macsRes, modelsRes, benchRes, presetRes] = await Promise.all([
        fetch(resolveDataUrl('metadata.json')),
        fetch(resolveDataUrl('socs.json')),
        fetch(resolveDataUrl('macs.json')),
        fetch(resolveDataUrl('models.json')),
        fetch(resolveDataUrl('benchmarks.json')),
        fetch(resolveDataUrl('presets.json')),
      ]);

      if (!metaRes.ok || !socsRes.ok || !macsRes.ok || !modelsRes.ok || !benchRes.ok || !presetRes.ok) {
        throw new Error('Failed to load Silicon Lab dataset files.');
      }

      const [metaJson, socsJson, macsJson, modelsJson, benchJson, presetJson] = await Promise.all([
        metaRes.json(),
        socsRes.json(),
        macsRes.json(),
        modelsRes.json(),
        benchRes.json(),
        presetRes.json(),
      ]);

      const metadata = MetadataSchema.parse(metaJson);
      const socs = SocCatalogSchema.parse(socsJson).socs;
      const macs = MacCatalogSchema.parse(macsJson).macs;
      const models = ModelCatalogSchema.parse(modelsJson).models;
      const benchmarks = BenchmarkCatalogSchema.parse(benchJson).benchmarks;
      const presets = PresetCatalogSchema.parse(presetJson).presets;

      const datasets: LoadedDatasets = { metadata, socs, macs, models, benchmarks, presets };
      const modelsById = new Map<string, AIModelSpec>(models.map((m) => [m.id, m]));
      const socsById = new Map<string, SocSpec>(socs.map((s) => [s.id, s]));

      const urlParams =
        typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const encodedUrl = urlParams?.get('s');
      const urlState = encodedUrl ? decodeShareableState(encodedUrl) : null;
      const saved = loadFromStorage();

      const locale: Locale = urlState?.lang ?? saved?.locale ?? 'ja';
      const currency: Currency =
        urlState?.cur ?? saved?.currency ?? (locale === 'ja' ? 'JPY' : 'USD');
      const theme: ThemeMode = saved?.theme ?? 'dark';
      applyThemeToDom(theme);

      // Default to immediately actionable Local Coding Agent Race scenario
      const defaultRaceBuilt = createItemsFromRacePreset(DEFAULT_RACE.id, datasets)!;
      let items: WorkloadItem[] = defaultRaceBuilt.items;
      let operationalMode: OperationalMode = defaultRaceBuilt.mode;
      let activePresetId: string | null = null;
      let customConfig: MacSelection | null = saved?.customConfig ?? DEFAULT_RACE.machineB;
      const appMode: AppMode = urlState?.appMode ?? saved?.appMode ?? 'race';
      const systemMemory: SystemMemorySettings = {
        ...DEFAULT_SYSTEM_MEMORY,
        ...(saved?.systemMemory ?? {}),
        ...(urlState?.sys ?? {}),
      };

      if (urlState && urlState.items.length > 0) {
        const restoredItems: WorkloadItem[] = [];
        urlState.items.forEach((ui, idx) => {
          const model = modelsById.get(ui.m);
          if (!model) return;
          const defaults = createDefaultWorkloadParams(model);
          restoredItems.push({
            instanceId: `${model.id}-u${idx + 1}`,
            modelId: model.id,
            enabled: true,
            keepLoadedAfterStep: ui.keep ?? true,
            color: WORKLOAD_MODEL_COLORS[idx % WORKLOAD_MODEL_COLORS.length]!,
            params: {
              ...defaults,
              quantization: model.supportedQuantizations.includes(ui.q as never)
                ? (ui.q as WorkloadItemParams['quantization'])
                : defaults.quantization,
              backend: model.supportedBackends.includes(ui.b as never)
                ? (ui.b as WorkloadItemParams['backend'])
                : defaults.backend,
              contextLength: ui.ctx ?? defaults.contextLength,
              inputTokens: ui.inTok ?? defaults.inputTokens,
              outputTokens: ui.outTok ?? defaults.outputTokens,
              batchSize: ui.bs ?? defaults.batchSize,
              kvCachePrecision:
                (ui.kv as WorkloadItemParams['kvCachePrecision']) ?? defaults.kvCachePrecision,
              imageWidth: ui.iw ?? defaults.imageWidth,
              imageHeight: ui.ih ?? defaults.imageHeight,
              inferenceSteps: ui.st ?? defaults.inferenceSteps,
              videoWidth: ui.vw ?? defaults.videoWidth,
              videoHeight: ui.vh ?? defaults.videoHeight,
              videoDurationSec: ui.vd ?? defaults.videoDurationSec,
              videoFps: ui.vf ?? defaults.videoFps,
              videoSteps: ui.vs ?? defaults.videoSteps,
              musicDurationSec: ui.md ?? defaults.musicDurationSec,
              audioDurationSec: ui.ad ?? defaults.audioDurationSec,
              embedDocCount: ui.ed ?? defaults.embedDocCount,
            },
          });
        });
        if (restoredItems.length > 0) {
          items = restoredItems;
          operationalMode = urlState.opMode;
          activePresetId = urlState.presetId ?? null;
          if (urlState.mac) customConfig = urlState.mac;
        }
      } else if (saved?.items && saved.items.length > 0) {
        const validSaved = saved.items.filter((i) => modelsById.has(i.modelId));
        if (validSaved.length > 0) {
          items = validSaved;
          operationalMode = saved.operationalMode ?? defaultRaceBuilt.mode;
          activePresetId = saved.activePresetId ?? null;
        }
      }

      let compareConfigs = saved?.compareConfigs ?? [];
      if (compareConfigs.length === 0) {
        const { recommendations } = computeLandscapeAndRecommendations({
          macs,
          socsById,
          modelsById,
          benchmarks,
          items,
          mode: operationalMode,
          systemMemory,
          thresholds: DEFAULT_THRESHOLDS,
        });
        const seeds = [
          DEFAULT_RACE.machineA,
          DEFAULT_RACE.machineB,
          recommendations.minimum_cost?.config,
          recommendations.balanced?.config,
        ].filter(Boolean);
        const seen = new Set<string>();
        compareConfigs = [];
        for (const s of seeds) {
          if (!s) continue;
          const id = buildMacConfigId(s.macFamilyId, s.socId, s.memoryGiB, s.storageGB);
          if (seen.has(id)) continue;
          seen.add(id);
          compareConfigs.push({
            macFamilyId: s.macFamilyId,
            socId: s.socId,
            memoryGiB: s.memoryGiB,
            storageGB: s.storageGB,
          });
        }
      }

      set({
        loading: false,
        datasets,
        locale,
        currency,
        theme,
        uiExperience: saved?.uiExperience ?? 'standard',
        appMode,
        workspaceView: saved?.workspaceView ?? 'mac3d',
        operationalMode,
        activePresetId,
        activeProfile: saved?.activeProfile ?? 'balanced',
        customConfig,
        items,
        systemMemory,
        maxBudgetUsd: saved?.maxBudgetUsd ?? null,
        compareConfigs,
        compareBaselineId: saved?.compareBaselineId ?? null,
        force2D: saved?.force2D ?? false,
        hasSeenGuide: saved?.hasSeenGuide ?? false,
        simScenarioId: saved?.simScenarioId ?? defaultRaceBuilt.scenarioId,
        simAmbientTempC: saved?.simAmbientTempC ?? 22,
        simAcConnected: saved?.simAcConnected ?? false,
        simInitialBatteryPct: saved?.simInitialBatteryPct ?? 92,
        simEnduranceLoops: saved?.simEnduranceLoops ?? 1,
        simSeed: saved?.simSeed ?? 42026,
        simAudioMuted: true, // Always start muted on page load!
        racePresetId: saved?.racePresetId ?? DEFAULT_RACE.id,
        raceMachineA: saved?.raceMachineA ?? DEFAULT_RACE.machineA,
        raceMachineB: saved?.raceMachineB ?? DEFAULT_RACE.machineB,
        savedRuns: saved?.savedRuns ?? [],
        videoSettings: {
          ...DEFAULT_VIDEO_SETTINGS,
          ...(saved?.videoSettings ?? {}),
          locale,
          currency,
        },
        videoSourceMode: saved?.videoSourceMode ?? 'race',
      });
    } catch (err) {
      set({
        loading: false,
        loadError: err instanceof Error ? err.message : 'Unknown error loading datasets',
      });
    }
  },

  setLocale: (locale) => {
    set((s) => ({ locale, videoSettings: { ...s.videoSettings, locale } }));
    saveToStorage(get());
  },
  setCurrency: (currency) => {
    set((s) => ({ currency, videoSettings: { ...s.videoSettings, currency } }));
    saveToStorage(get());
  },
  setTheme: (theme) => {
    applyThemeToDom(theme);
    set({ theme });
    saveToStorage(get());
  },
  setUiExperience: (uiExperience) => {
    set({ uiExperience });
    saveToStorage(get());
  },
  setAppMode: (appMode) => {
    set({
      appMode,
      includeLegacyInConfigurator: appMode === 'explore' ? true : get().includeLegacyInConfigurator,
    });
    saveToStorage(get());
  },
  setWorkspaceView: (workspaceView) => {
    set({ workspaceView });
    saveToStorage(get());
  },
  setExplodedView: (explodedView) => set({ explodedView }),
  setForce2D: (force2D) => {
    set({ force2D });
    saveToStorage(get());
  },
  setIncludeLegacyInConfigurator: (includeLegacyInConfigurator) =>
    set({ includeLegacyInConfigurator }),
  setShowGuideModal: (showGuideModal) => {
    set({ showGuideModal, hasSeenGuide: true });
    saveToStorage(get());
  },
  setShowSourcesModal: (showSourcesModal) => set({ showSourcesModal }),
  setShowMethodologyModal: (showMethodologyModal) => set({ showMethodologyModal }),

  applyPreset: (presetId) => {
    const datasets = get().datasets;
    if (!datasets) return;
    const built = createItemsFromPreset(presetId, datasets);
    if (!built) return;
    const hasNonLlm = built.items.some((it) => {
      const m = datasets.models.find((x) => x.id === it.modelId);
      return m && m.primaryCategory !== 'language' && m.primaryCategory !== 'vision_multimodal';
    });
    set({
      activePresetId: presetId,
      racePresetId: null,
      items: built.items,
      operationalMode: built.mode,
      simScenarioId: hasNonLlm ? 'multimodal_pipeline' : 'coding_agent',
      customConfig: null,
    });
    saveToStorage(get());
  },

  applyRacePreset: (racePresetId) => {
    const datasets = get().datasets;
    if (!datasets) return;
    const built = createItemsFromRacePreset(racePresetId, datasets);
    if (!built) return;
    set({
      racePresetId,
      activePresetId: null,
      items: built.items,
      operationalMode: built.mode,
      simScenarioId: built.scenarioId,
      raceMachineA: built.machineA,
      raceMachineB: built.machineB,
      customConfig: built.machineB,
    });
    saveToStorage(get());
  },

  setOperationalMode: (operationalMode) => {
    set({ operationalMode });
    saveToStorage(get());
  },

  addModel: (modelId) => {
    const { datasets, items } = get();
    if (!datasets) return;
    const model = datasets.models.find((m) => m.id === modelId);
    if (!model) return;
    const nextIdx = items.length;
    const instanceId = `${model.id}-${Date.now().toString(36).slice(-4)}`;
    const newItem: WorkloadItem = {
      instanceId,
      modelId: model.id,
      enabled: true,
      keepLoadedAfterStep: true,
      color: WORKLOAD_MODEL_COLORS[nextIdx % WORKLOAD_MODEL_COLORS.length]!,
      params: createDefaultWorkloadParams(model),
    };
    const nextItems = [...items, newItem];
    const hasNonLlm =
      model.primaryCategory !== 'language' && model.primaryCategory !== 'vision_multimodal';
    set({
      items: nextItems,
      activePresetId: null,
      racePresetId: null,
      simScenarioId: hasNonLlm ? 'multimodal_pipeline' : get().simScenarioId,
    });
    saveToStorage(get());
  },

  removeWorkloadItem: (instanceId) => {
    set({
      items: get().items.filter((i) => i.instanceId !== instanceId),
      activePresetId: null,
      racePresetId: null,
    });
    saveToStorage(get());
  },

  toggleWorkloadItem: (instanceId) => {
    set({
      items: get().items.map((i) =>
        i.instanceId === instanceId ? { ...i, enabled: !i.enabled } : i,
      ),
    });
    saveToStorage(get());
  },

  updateWorkloadParams: (instanceId, patch) => {
    set({
      items: get().items.map((i) =>
        i.instanceId === instanceId ? { ...i, params: { ...i.params, ...patch } } : i,
      ),
      activePresetId: null,
      racePresetId: null,
    });
    saveToStorage(get());
  },

  toggleKeepLoaded: (instanceId) => {
    set({
      items: get().items.map((i) =>
        i.instanceId === instanceId
          ? { ...i, keepLoadedAfterStep: !i.keepLoadedAfterStep }
          : i,
      ),
    });
    saveToStorage(get());
  },

  moveWorkloadItem: (instanceId, direction) => {
    const items = [...get().items];
    const idx = items.findIndex((i) => i.instanceId === instanceId);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= items.length) return;
    const [moved] = items.splice(idx, 1);
    items.splice(target, 0, moved!);
    set({ items });
    saveToStorage(get());
  },

  updateSystemMemory: (patch) => {
    set({ systemMemory: { ...get().systemMemory, ...patch } });
    saveToStorage(get());
  },

  updateThresholds: (patch) => {
    set({ thresholds: { ...get().thresholds, ...patch } });
  },

  setMaxBudgetUsd: (maxBudgetUsd) => {
    set({ maxBudgetUsd });
    saveToStorage(get());
  },

  selectRecommendationProfile: (activeProfile) => {
    set({ activeProfile, customConfig: null });
    saveToStorage(get());
  },

  setCustomMacConfig: (customConfig) => {
    set({ customConfig });
    saveToStorage(get());
  },

  addToCompare: (cfg) => {
    const id = buildMacConfigId(cfg.macFamilyId, cfg.socId, cfg.memoryGiB, cfg.storageGB);
    const existing = get().compareConfigs;
    if (
      existing.some(
        (c) => buildMacConfigId(c.macFamilyId, c.socId, c.memoryGiB, c.storageGB) === id,
      )
    ) {
      return;
    }
    const next = [...existing, cfg].slice(-5);
    set({
      compareConfigs: next,
      compareBaselineId: get().compareBaselineId ?? id,
    });
    saveToStorage(get());
  },

  removeFromCompare: (configId) => {
    const next = get().compareConfigs.filter(
      (c) => buildMacConfigId(c.macFamilyId, c.socId, c.memoryGiB, c.storageGB) !== configId,
    );
    const baseline =
      get().compareBaselineId === configId
        ? next[0]
          ? buildMacConfigId(
              next[0].macFamilyId,
              next[0].socId,
              next[0].memoryGiB,
              next[0].storageGB,
            )
          : null
        : get().compareBaselineId;
    set({ compareConfigs: next, compareBaselineId: baseline });
    saveToStorage(get());
  },

  setCompareBaseline: (compareBaselineId) => {
    set({ compareBaselineId });
    saveToStorage(get());
  },

  clearCompare: () => {
    set({ compareConfigs: [], compareBaselineId: null });
    saveToStorage(get());
  },

  setSimScenarioId: (simScenarioId) => {
    set({ simScenarioId });
    saveToStorage(get());
  },
  setSimAmbientTempC: (simAmbientTempC) => {
    set({ simAmbientTempC });
    saveToStorage(get());
  },
  setSimAcConnected: (simAcConnected) => {
    set({ simAcConnected });
    saveToStorage(get());
  },
  setSimInitialBatteryPct: (simInitialBatteryPct) => {
    set({ simInitialBatteryPct });
    saveToStorage(get());
  },
  setSimEnduranceLoops: (simEnduranceLoops) => {
    set({ simEnduranceLoops });
    saveToStorage(get());
  },
  setSimAudioMuted: (simAudioMuted) => set({ simAudioMuted }),
  setSimAudioVolume: (simAudioVolume) => set({ simAudioVolume }),
  setRaceMachineA: (raceMachineA) => {
    set({ raceMachineA, racePresetId: null });
    saveToStorage(get());
  },
  setRaceMachineB: (raceMachineB) => {
    set({ raceMachineB, racePresetId: null });
    saveToStorage(get());
  },
  saveSimulationRun: (run) => {
    set((s) => ({ savedRuns: [run, ...s.savedRuns].slice(0, 12) }));
    saveToStorage(get());
  },
  deleteSavedRun: (id) => {
    set((s) => ({ savedRuns: s.savedRuns.filter((r) => r.id !== id) }));
    saveToStorage(get());
  },
  updateVideoSettings: (patch) => {
    set((s) => ({ videoSettings: { ...s.videoSettings, ...patch } }));
    saveToStorage(get());
  },
  setVideoSourceMode: (videoSourceMode) => {
    set({ videoSourceMode });
    saveToStorage(get());
  },
  openVideoStudioFrom: (source, templateId) => {
    set((s) => ({
      appMode: 'create',
      videoSourceMode: source,
      videoSettings: {
        ...s.videoSettings,
        templateId: templateId ?? (source === 'race' ? 'hardware_race' : 'local_ai_agent'),
      },
    }));
    saveToStorage(get());
  },
}));
