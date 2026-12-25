import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { MacFamily, SocSpec } from '@/schemas';
import type { LandscapePoint, LoadedDatasets, WorkloadSimulationResult } from '@/types';
import {
  buildSimulationTimeline,
  getStateAtTime,
  sliceStreamedTextByTokens,
  type SimulationScenarioId,
} from '@/sim';
import { LiveAcousticController } from '@/audio/acousticEngine';
import { useLabStore, type MacSelection } from '@/stores/useLabStore';
import { useDocumentVisible, useReducedMotion } from '@/hooks/useEnvironment';
import type { HardwareViewMode } from '@/scene/MacProductViewer';
import { Fallback2DWorkspace } from '@/scene/Fallback2DWorkspace';
import { MultimodalPreviewCanvas } from './MultimodalPreviewCanvas';
import { MacQuickSelector } from './MacQuickSelector';
import { ConfidenceBadge, StatusBadge } from '@/components/common/Badges';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Bookmark,
  Check,
  Cpu,
  Fan,
  Film,
  Flame,
  HardDrive,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Square,
  Terminal,
  Thermometer,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const SiliconWorkspace3D = lazy(() => import('@/scene/SiliconWorkspace3D'));

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10, 60] as const;

type Sim3DView = 'product' | 'xray' | 'thermal' | 'airflow' | 'memory' | 'flow';

interface Props {
  datasets: LoadedDatasets;
  activeSimulation: WorkloadSimulationResult;
  landscape: LandscapePoint[];
  macsById: Map<string, MacFamily>;
  socsById: Map<string, SocSpec>;
  webglSupported: boolean;
}

export function LiveSimulateWorkspace({
  datasets,
  activeSimulation,
  landscape,
  socsById,
  webglSupported,
}: Props) {
  const locale = useLabStore((s) => s.locale);
  const currency = useLabStore((s) => s.currency);
  const theme = useLabStore((s) => s.theme);
  const items = useLabStore((s) => s.items);
  const operationalMode = useLabStore((s) => s.operationalMode);
  const systemMemory = useLabStore((s) => s.systemMemory);
  const thresholds = useLabStore((s) => s.thresholds);
  const force2D = useLabStore((s) => s.force2D);

  const simScenarioId = useLabStore((s) => s.simScenarioId);
  const simAmbientTempC = useLabStore((s) => s.simAmbientTempC);
  const simAcConnected = useLabStore((s) => s.simAcConnected);
  const simInitialBatteryPct = useLabStore((s) => s.simInitialBatteryPct);
  const simEnduranceLoops = useLabStore((s) => s.simEnduranceLoops);
  const simSeed = useLabStore((s) => s.simSeed);
  const simAudioMuted = useLabStore((s) => s.simAudioMuted);
  const simAudioVolume = useLabStore((s) => s.simAudioVolume);
  const savedRuns = useLabStore((s) => s.savedRuns);

  const setSimScenarioId = useLabStore((s) => s.setSimScenarioId);
  const setSimAmbientTempC = useLabStore((s) => s.setSimAmbientTempC);
  const setSimAcConnected = useLabStore((s) => s.setSimAcConnected);
  const setSimEnduranceLoops = useLabStore((s) => s.setSimEnduranceLoops);
  const setSimAudioMuted = useLabStore((s) => s.setSimAudioMuted);
  const setSimAudioVolume = useLabStore((s) => s.setSimAudioVolume);
  const setCustomMacConfig = useLabStore((s) => s.setCustomMacConfig);
  const setForce2D = useLabStore((s) => s.setForce2D);
  const saveSimulationRun = useLabStore((s) => s.saveSimulationRun);
  const deleteSavedRun = useLabStore((s) => s.deleteSavedRun);
  const openVideoStudioFrom = useLabStore((s) => s.openVideoStudioFrom);

  const isJa = locale === 'ja';
  const reducedMotion = useReducedMotion();
  const documentVisible = useDocumentVisible();

  const [isPlaying, setIsPlaying] = useState(false);
  const [simTimeSec, setSimTimeSec] = useState(0);
  const [timeScale, setTimeScale] = useState<number>(2);
  const [view3D, setView3D] = useState<Sim3DView>('product');
  const [restartOnConfigChange, setRestartOnConfigChange] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const modelsById = useMemo(
    () => new Map(datasets.models.map((m) => [m.id, m])),
    [datasets.models],
  );

  // Build deterministic timeline whenever config/workload/scenario changes
  const timeline = useMemo(() => {
    return buildSimulationTimeline({
      machineId: 'single-mac',
      config: activeSimulation.config,
      macFamily: activeSimulation.macFamily,
      soc: activeSimulation.soc,
      items,
      mode: operationalMode,
      modelsById,
      socsById,
      benchmarks: datasets.benchmarks,
      systemMemory,
      thresholds,
      dataVersion: datasets.metadata.lastUpdatedAt,
      simConfig: {
        seed: simSeed,
        ambientTempC: simAmbientTempC,
        acConnected: simAcConnected,
        initialBatteryPct: simInitialBatteryPct,
        scenarioId: simScenarioId,
        enduranceLoops: simEnduranceLoops,
      },
    });
  }, [
    activeSimulation,
    items,
    operationalMode,
    modelsById,
    socsById,
    datasets.benchmarks,
    datasets.metadata.lastUpdatedAt,
    systemMemory,
    thresholds,
    simSeed,
    simAmbientTempC,
    simAcConnected,
    simInitialBatteryPct,
    simScenarioId,
    simEnduranceLoops,
  ]);

  // Reset clock or clamp on config change according to user preference
  useEffect(() => {
    if (restartOnConfigChange) {
      setSimTimeSec(0);
      setIsPlaying(false);
    } else {
      setSimTimeSec((prev) => Math.min(prev, timeline.totalDurationSec));
    }
  }, [timeline.id, timeline.config.id, timeline.totalDurationSec, restartOnConfigChange]);

  // Deterministic clock playback via requestAnimationFrame (never source-of-truth for physics!)
  const lastFrameRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isPlaying) {
      lastFrameRef.current = null;
      return;
    }
    let rafId = 0;
    const tick = (now: number) => {
      if (lastFrameRef.current !== null) {
        const dtWall = Math.min(0.1, (now - lastFrameRef.current) / 1000);
        setSimTimeSec((prev) => {
          const next = prev + dtWall * timeScale;
          if (next >= timeline.totalDurationSec) {
            setIsPlaying(false);
            return timeline.totalDurationSec;
          }
          return next;
        });
      }
      lastFrameRef.current = now;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, timeScale, timeline.totalDurationSec]);

  const snapshot = useMemo(() => getStateAtTime(timeline, simTimeSec), [timeline, simTimeSec]);

  // Live Web Audio procedural fan + SFX controller (starts muted!)
  const audioRef = useRef<LiveAcousticController | null>(null);
  const lastEventCountRef = useRef(0);

  useEffect(() => {
    audioRef.current = new LiveAcousticController();
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setMuted(simAudioMuted);
  }, [simAudioMuted]);

  useEffect(() => {
    audioRef.current?.setVolume(simAudioVolume);
  }, [simAudioVolume]);

  useEffect(() => {
    const ctrl = audioRef.current;
    if (!ctrl) return;
    ctrl.updateMachine('single-mac', timeline.macFamily.hasFan, snapshot, isPlaying, 0);

    if (isPlaying && snapshot.eventsUpToNow > lastEventCountRef.current) {
      const latestEv = timeline.events[snapshot.eventsUpToNow - 1];
      if (latestEv) ctrl.playEventSfx(latestEv.type, 0);
    }
    lastEventCountRef.current = snapshot.eventsUpToNow;
  }, [snapshot, isPlaying, timeline.macFamily.hasFan, timeline.events]);

  // Compute streamed text + active code diff + terminal log up to current step
  const activeStep = timeline.agentSteps[snapshot.activeStepIndex] ?? null;
  const streamedOutput = useMemo(() => {
    if (!activeStep) return '';
    if (activeStep.isToolStep) return '';
    let prior = 0;
    for (let i = 0; i < snapshot.activeStepIndex; i++) {
      prior += timeline.agentSteps[i]?.outputTokens ?? 0;
    }
    const curTokens = Math.max(0, snapshot.tokensGenerated - prior);
    return sliceStreamedTextByTokens(
      isJa ? activeStep.streamTextJa : activeStep.streamTextEn,
      curTokens,
      Math.max(1, activeStep.outputTokens),
      locale,
    );
  }, [activeStep, snapshot.activeStepIndex, snapshot.tokensGenerated, timeline.agentSteps, isJa, locale]);

  const terminalHistory = useMemo(() => {
    const lines: string[] = [];
    for (let i = 0; i <= snapshot.activeStepIndex; i++) {
      const st = timeline.agentSteps[i];
      if (st?.terminalLines) lines.push(...st.terminalLines);
    }
    return lines.slice(-10);
  }, [timeline.agentSteps, snapshot.activeStepIndex]);

  const activeDiff = useMemo(() => {
    for (let i = snapshot.activeStepIndex; i >= 0; i--) {
      const st = timeline.agentSteps[i];
      if (st?.codeDiffLines && st.codeDiffLines.length > 0) return st;
    }
    return null;
  }, [timeline.agentSteps, snapshot.activeStepIndex]);

  const currentSelection: MacSelection = {
    macFamilyId: activeSimulation.config.macFamilyId,
    socId: activeSimulation.config.socId,
    memoryGiB: activeSimulation.config.memoryGiB,
    storageGB: activeSimulation.config.storageGB,
  };

  const handleSaveRun = () => {
    saveSimulationRun({
      id: `sim-${Date.now().toString(36)}`,
      savedAt: new Date().toLocaleTimeString(),
      mode: 'simulate',
      scenarioId: simScenarioId,
      machineALabel: isJa ? timeline.config.labelJa : timeline.config.label,
      modelSummary: timeline.workloadResult.models.map((m) => m.modelName).join(' + '),
      durationASec: timeline.totalDurationSec,
      peakMemAGiB: timeline.summary.peakMemoryGiB,
      completedA: timeline.summary.completedNormally,
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const use3D = webglSupported && !force2D && !webglFailed;
  const workspace3DView =
    view3D === 'memory' ? 'memory3d' : view3D === 'flow' ? 'flow3d' : 'mac3d';
  const hwMode: HardwareViewMode =
    view3D === 'xray' || view3D === 'thermal' || view3D === 'airflow' ? view3D : 'product';

  const mb = snapshot.memoryBreakdown;
  const memDenom = Math.max(snapshot.physicalMemoryGiB, snapshot.memoryUsageGiB);

  return (
    <div
      data-testid="simulate-workspace"
      className="mx-auto flex w-full max-w-[1680px] flex-col gap-3 p-3 sm:p-4"
    >
      {/* TOP INSTRUMENT TRANSPORT & SCENARIO BAR */}
      <div className="lab-panel flex flex-col gap-3 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Play / Pause / Stop / Reset */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="sim-play-btn"
              onClick={() => {
                if (simTimeSec >= timeline.totalDurationSec - 0.05) setSimTimeSec(0);
                setIsPlaying((v) => !v);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold tracking-wide uppercase transition',
                isPlaying
                  ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                  : 'bg-sky-500 text-zinc-950 hover:bg-sky-400',
              )}
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {isPlaying
                ? isJa
                  ? '一時停止'
                  : 'Pause'
                : simTimeSec > 0 && simTimeSec < timeline.totalDurationSec
                  ? isJa
                    ? '再開'
                    : 'Resume'
                  : isJa
                    ? '実行'
                    : 'Run'}
            </button>

            <button
              type="button"
              data-testid="sim-stop-btn"
              onClick={() => {
                setIsPlaying(false);
                setSimTimeSec(0);
                audioRef.current?.silenceAll();
              }}
              title={isJa ? '停止' : 'Stop'}
              className="lab-inset inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              <Square className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isJa ? '停止' : 'Stop'}</span>
            </button>

            <button
              type="button"
              data-testid="sim-reset-btn"
              onClick={() => {
                setIsPlaying(false);
                setSimTimeSec(0);
              }}
              title={isJa ? 'リセット' : 'Reset'}
              className="lab-inset inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            {/* Time Scale Selector (0.5x .. 60x) */}
            <div className="lab-inset ml-1 inline-flex items-center p-0.5">
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  data-testid={`sim-speed-${spd}`}
                  onClick={() => setTimeScale(spd)}
                  className={cn(
                    'rounded px-2 py-1 font-mono text-xs font-semibold transition',
                    timeScale === spd
                      ? 'bg-sky-500 text-zinc-950'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white',
                  )}
                >
                  {spd}×
                </button>
              ))}
            </div>
          </div>

          {/* Scenario + Audio + Save + Create Video */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Simulation Scenario"
              data-testid="sim-scenario-select"
              value={simScenarioId}
              onChange={(e) => setSimScenarioId(e.target.value as SimulationScenarioId)}
              className="lab-inset px-2.5 py-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100"
            >
              <option value="coding_agent">
                {isJa ? 'コーディングエージェント (10工程)' : 'Coding Agent (10 Stages)'}
              </option>
              <option value="llm_chat">
                {isJa ? 'LLM ストリーミング解説' : 'LLM Streaming Chat'}
              </option>
              <option value="memory_stress">
                {isJa ? 'メモリ圧迫 (8K→64K)' : 'Memory Stress (8K→64K)'}
              </option>
              <option value="multimodal_pipeline">
                {isJa ? 'マルチモーダル連携実行' : 'Multimodal Pipeline'}
              </option>
              <option value="custom_workload">
                {isJa ? '現在のワークロード実行' : 'Active Custom Workload'}
              </option>
            </select>

            {/* Acoustic Fan Sound Toggle (Starts Muted!) */}
            <div className="lab-inset inline-flex items-center gap-1.5 px-2.5 py-1">
              <button
                type="button"
                data-testid="sim-audio-toggle"
                onClick={() => setSimAudioMuted(!simAudioMuted)}
                className={cn(
                  'inline-flex items-center gap-1 text-xs font-semibold',
                  simAudioMuted ? 'text-zinc-500' : 'text-emerald-500',
                )}
              >
                {simAudioMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <span>{simAudioMuted ? (isJa ? '無音' : 'Muted') : (isJa ? '疑似音ON' : 'Audio ON')}</span>
              </button>
              {!simAudioMuted && (
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={simAudioVolume}
                  onChange={(e) => setSimAudioVolume(Number(e.target.value))}
                  aria-label="Audio Volume"
                  className="w-16 accent-emerald-500"
                />
              )}
            </div>

            <button
              type="button"
              onClick={handleSaveRun}
              className="lab-inset inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              {savedToast ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Bookmark className="h-3.5 w-3.5" />}
              {savedToast ? (isJa ? '保存済み' : 'Saved') : (isJa ? '結果保存' : 'Save Run')}
            </button>

            <button
              type="button"
              data-testid="sim-to-video-btn"
              onClick={() =>
                openVideoStudioFrom(
                  'single',
                  simScenarioId === 'memory_stress' ? 'memory_stress' : 'local_ai_agent',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-500"
            >
              <Film className="h-3.5 w-3.5" />
              {isJa ? '動画を作成' : 'Create Video'}
            </button>
          </div>
        </div>

        {/* Deterministic Scrub Timeline Bar with Clickable Event Markers */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-3">
            <span className="w-24 shrink-0 font-mono text-xs font-bold text-sky-500 tabular-nums">
              {simTimeSec.toFixed(1)}s / {timeline.totalDurationSec.toFixed(1)}s
            </span>
            <div className="relative flex flex-1 items-center">
              <input
                type="range"
                data-testid="sim-seek-bar"
                min={0}
                max={timeline.totalDurationSec}
                step={0.05}
                value={simTimeSec}
                onChange={(e) => {
                  setIsPlaying(false);
                  setSimTimeSec(Number(e.target.value));
                }}
                aria-label="Simulation Timeline Scrubber"
                className="w-full accent-sky-500"
              />
              {/* Event Pins */}
              <div className="pointer-events-none absolute right-0 left-0 -bottom-1.5 h-1.5">
                {timeline.events.map((ev) => {
                  const leftPct = (ev.timestampSec / Math.max(0.1, timeline.totalDurationSec)) * 100;
                  const dotColor =
                    ev.severity === 'error'
                      ? 'bg-rose-500'
                      : ev.severity === 'warning'
                        ? 'bg-amber-400'
                        : ev.severity === 'success'
                          ? 'bg-emerald-400'
                          : 'bg-sky-400/70';
                  return (
                    <span
                      key={ev.id}
                      style={{ left: `${Math.min(100, leftPct)}%` }}
                      className={`absolute top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full ${dotColor}`}
                    />
                  );
                })}
              </div>
            </div>
            <span className="w-14 shrink-0 text-right font-mono text-xs font-bold tabular-nums">
              {Math.round(snapshot.taskProgress * 100)}%
            </span>
          </div>
        </div>
      </div>

      {/* MAIN 12-COLUMN INSTRUMENT STAGE */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* LEFT + CENTER (8 COLS): VIRTUAL MAC 3D STAGE + LIVE AI EXECUTION CONSOLE */}
        <div className="flex flex-col gap-3 lg:col-span-8">
          {/* Virtual Hardware Switcher + 6-View 3D Viewport */}
          <div className="lab-panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/70 px-3.5 py-2.5 dark:border-white/10">
              <div className="flex-1 min-w-[260px]">
                <MacQuickSelector
                  label={isJa ? '仮想Mac構成（切替で再シミュレーション）' : 'Virtual Mac Configuration'}
                  selection={currentSelection}
                  onChange={(sel) => setCustomMacConfig(sel)}
                  macs={datasets.macs}
                  socsById={socsById}
                  locale={locale}
                  currency={currency}
                  testIdPrefix="sim-mac"
                />
              </div>

              <div className="flex flex-col items-end gap-1.5">
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                  <input
                    type="checkbox"
                    checked={restartOnConfigChange}
                    onChange={(e) => setRestartOnConfigChange(e.target.checked)}
                    className="accent-sky-500"
                  />
                  {isJa ? '構成変更時に t=0 から再実行' : 'Restart from t=0 on change'}
                </label>
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={snapshot.status} locale={locale} />
                  <ConfidenceBadge confidence={snapshot.confidence} locale={locale} />
                </div>
              </div>
            </div>

            {/* 6 Hardware 3D View Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/70 bg-zinc-50/70 px-3 py-2 dark:border-white/10 dark:bg-black/25">
              <div className="flex flex-wrap gap-1" role="tablist" aria-label="3D Hardware Views">
                {(
                  [
                    { id: 'product', label: isJa ? '製品ビュー' : 'Product', icon: Cpu },
                    { id: 'xray', label: 'X-Ray', icon: Layers },
                    { id: 'thermal', label: isJa ? '熱分布 (概念)' : 'Thermal', icon: Flame },
                    { id: 'airflow', label: isJa ? 'エアフロー (概念)' : 'Airflow', icon: Wind },
                    { id: 'memory', label: isJa ? 'メモリ空間 3D' : 'Memory 3D', icon: HardDrive },
                    { id: 'flow', label: isJa ? '推論フロー' : 'Inference Flow', icon: Activity },
                  ] as const
                ).map((v) => {
                  const Icon = v.icon;
                  const active = view3D === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      data-testid={`sim-3d-view-${v.id}`}
                      onClick={() => setView3D(v.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition',
                        active
                          ? 'bg-sky-500 text-zinc-950'
                          : 'text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-white/10',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {v.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setForce2D(!force2D)}
                className="lab-inset px-2.5 py-1 font-mono text-xs font-semibold text-zinc-600 dark:text-zinc-300"
              >
                {force2D || !webglSupported ? '3D ON' : '2D LITE'}
              </button>
            </div>

            {/* 3D Canvas Stage */}
            <div className="relative h-[300px] w-full bg-[#F2F4F8] sm:h-[340px] dark:bg-[#0B0F17]">
              {use3D ? (
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center font-mono text-xs text-zinc-400">
                      Initializing Virtual Hardware Stage…
                    </div>
                  }
                >
                  <SiliconWorkspace3D
                    view={workspace3DView}
                    simulation={activeSimulation}
                    landscape={landscape}
                    onSelectLandscapeConfig={(pt) =>
                      setCustomMacConfig({
                        macFamilyId: pt.config.macFamilyId,
                        socId: pt.config.socId,
                        memoryGiB: pt.config.memoryGiB,
                        storageGB: pt.config.storageGB,
                      })
                    }
                    exploded={false}
                    hardwareViewMode={hwMode}
                    liveSnapshot={snapshot}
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
                  view={workspace3DView}
                  simulation={activeSimulation}
                  landscape={landscape}
                  onSelectLandscapeConfig={() => undefined}
                  exploded={view3D === 'xray'}
                  currency={currency}
                  locale={locale}
                  theme={theme}
                />
              )}

              {/* Live HUD Overlay Pill */}
              <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
                <span className="rounded bg-zinc-950/85 px-2.5 py-1 font-mono text-xs font-bold text-sky-300 backdrop-blur">
                  {isJa ? snapshot.phaseLabelJa : snapshot.phaseLabel}
                </span>
                {snapshot.currentDecodeTokSec ? (
                  <span className="rounded bg-zinc-950/85 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300 backdrop-blur">
                    {snapshot.currentDecodeTokSec.toFixed(1)} tok/s
                  </span>
                ) : null}
              </div>

              {(view3D === 'xray' || view3D === 'thermal' || view3D === 'airflow' || view3D === 'flow') && (
                <div className="pointer-events-none absolute bottom-3 left-3 rounded bg-zinc-950/85 px-2.5 py-1 text-xs text-amber-200 backdrop-blur">
                  {isJa
                    ? '※ 模式的・概念ビジュアライゼーション（実機の内部構造・熱流体解析ではありません）'
                    : 'Schematic / conceptual visualization — not physical CFD or hardware trace'}
                </div>
              )}
            </div>
          </div>

          {/* LIVE AI EXECUTION CONSOLE (Agent Streaming / Code Diff / Terminal / Multimodal) */}
          <div className="lab-panel flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-sky-500" />
                <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                  {snapshot.multimodal
                    ? isJa
                      ? `マルチモーダル生成シミュレーション · ${snapshot.activeModelName}`
                      : `Multimodal Simulation · ${snapshot.activeModelName}`
                    : isJa
                      ? `ローカルAI実行コンソール · ${snapshot.activeModelName}`
                      : `Local AI Execution Console · ${snapshot.activeModelName}`}
                </h2>
              </div>
              <span className="rounded bg-amber-500/12 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                {isJa
                  ? 'サンプル応答によるシミュレーション（実推論ではありません）'
                  : 'Simulated sample output (not live LLM inference)'}
              </span>
            </div>

            {snapshot.phase === 'oom_failed' || snapshot.phase === 'unsupported' ? (
              <div className="flex items-start gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
                <div>
                  <div className="font-bold">
                    {snapshot.phase === 'oom_failed'
                      ? isJa
                        ? 'Metal GPU メモリ割り当て失敗（Out of Memory）'
                        : 'Metal GPU Allocation Failed (Out of Memory)'
                      : isJa
                        ? '実行不可（未検証 / 非対応）'
                        : 'Execution Blocked (Unverified / Unsupported)'}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed">
                    {isJa ? timeline.summary.failedReasonJa : timeline.summary.failedReason}
                  </p>
                </div>
              </div>
            ) : snapshot.multimodal ? (
              <MultimodalPreviewCanvas multimodal={snapshot.multimodal} locale={locale} />
            ) : (
              <>
                {/* Agent Step Pipeline Strip */}
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {timeline.agentSteps.map((st, idx) => {
                    const done = idx < snapshot.activeStepIndex || snapshot.phase === 'completed';
                    const active = idx === snapshot.activeStepIndex && snapshot.phase !== 'completed';
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          const timing = timeline.stepTimings.find((x) => x.stepIndex === idx);
                          if (timing) {
                            setIsPlaying(false);
                            setSimTimeSec(timing.startSec);
                          }
                        }}
                        className={cn(
                          'shrink-0 rounded border px-2.5 py-1 text-left font-mono text-xs transition',
                          active
                            ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                            : done
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-zinc-300/60 text-zinc-500 dark:border-white/10 dark:text-zinc-400',
                        )}
                      >
                        <span className="mr-1 opacity-70">{idx + 1}.</span>
                        {isJa ? st.titleJa : st.title}
                        {st.isToolStep && (
                          <span className="ml-1.5 rounded bg-zinc-500/20 px-1 text-xs">TOOL</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Split: Streamed Agent Response + Code Diff & Local Terminal */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {/* Agent LLM Stream */}
                  <div className="lab-terminal flex min-h-[210px] flex-col justify-between p-3.5">
                    <div>
                      <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5 font-mono text-xs text-zinc-400">
                        <span>{isJa ? 'エージェント応答ストリーム' : 'Agent Token Stream'}</span>
                        <span className="text-sky-400">
                          {snapshot.tokensGenerated} / {snapshot.targetOutputTokens} tok · Ctx{' '}
                          {snapshot.contextTokens.toLocaleString()}
                        </span>
                      </div>
                      <pre className="max-h-[165px] overflow-y-auto font-mono text-xs leading-relaxed whitespace-pre-wrap text-zinc-100">
                        {streamedOutput ||
                          (snapshot.phase === 'model_load'
                            ? isJa
                              ? '[SSDからモデルウェイトをユニファイドメモリへロード中…]'
                              : '[Loading model weights from NVMe SSD into unified memory…]'
                            : snapshot.phase === 'prefill' || snapshot.phase === 'input_processing'
                              ? isJa
                                ? '[プロンプト Prefill 処理中 — TTFT 計測中…]'
                                : '[Processing prompt prefill — measuring TTFT…]'
                              : snapshot.phase === 'tool_execution'
                                ? isJa
                                  ? `[ローカルツール実行中: ${activeStep?.toolName ?? 'tool'} — LLM推論とは独立]`
                                  : `[Running local tool: ${activeStep?.toolName ?? 'tool'} — separate from LLM tok/s]`
                                : isJa
                                  ? '「実行」を押すと仮想Mac上のストリーミング推論を開始します。'
                                  : 'Press Run to start live simulated token streaming.')}
                        {isPlaying && snapshot.phase === 'decode' && (
                          <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-sky-400 align-middle" />
                        )}
                      </pre>
                    </div>
                  </div>

                  {/* Code Editor Diff + Terminal Output */}
                  <div className="flex flex-col gap-2">
                    <div className="lab-terminal flex-1 p-3">
                      <div className="mb-1.5 flex items-center justify-between border-b border-white/10 pb-1 font-mono text-xs text-zinc-400">
                        <span>{activeDiff?.codeFilePath ?? 'src/cache/lru.ts'}</span>
                        <span className="text-emerald-400">DIFF</span>
                      </div>
                      <div className="max-h-[92px] overflow-y-auto font-mono text-xs leading-relaxed">
                        {activeDiff?.codeDiffLines ? (
                          activeDiff.codeDiffLines.map((line, i) => (
                            <div
                              key={i}
                              className={cn(
                                'px-1.5',
                                line.type === 'add'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : line.type === 'del'
                                    ? 'bg-rose-500/15 text-rose-300'
                                    : 'text-zinc-400',
                              )}
                            >
                              {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '} {line.text}
                            </div>
                          ))
                        ) : (
                          <div className="text-zinc-500">
                            {isJa ? 'コード変更待機中…' : 'Awaiting patch generation…'}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="lab-terminal flex-1 p-3">
                      <div className="mb-1.5 flex items-center justify-between border-b border-white/10 pb-1 font-mono text-xs text-zinc-400">
                        <span>{isJa ? 'ローカルターミナル出力' : 'Local Terminal'}</span>
                        <span>CPU / SSD</span>
                      </div>
                      <div className="max-h-[82px] overflow-y-auto font-mono text-xs leading-relaxed text-zinc-300">
                        {terminalHistory.length > 0 ? (
                          terminalHistory.map((l, i) => (
                            <div
                              key={i}
                              className={
                                l.includes('✗')
                                  ? 'text-rose-400'
                                  : l.includes('✓') || l.includes('passed')
                                    ? 'text-emerald-400'
                                    : ''
                              }
                            >
                              {l}
                            </div>
                          ))
                        ) : (
                          <div className="text-zinc-500">$ ready</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* RIGHT (4 COLS): VIRTUAL HARDWARE TELEMETRY RACK */}
        <div className="flex flex-col gap-3 lg:col-span-4">
          {/* CPU + GPU + Memory Bandwidth */}
          <div className="lab-panel space-y-3 p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                {isJa ? '仮想ハードウェアテレメトリ' : 'Virtual Hardware Telemetry'}
              </span>
              <span className="font-mono text-xs text-amber-500">
                {isJa ? '推定 / 概念モデル' : 'Estimated / Conceptual'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="lab-inset p-2.5">
                <div className="text-xs text-zinc-500">GPU Load</div>
                <div className="font-mono text-xl font-bold text-sky-500 tabular-nums">
                  {snapshot.gpuUtilization}%
                </div>
                <div className="font-mono text-xs text-zinc-500">
                  {snapshot.memoryBandwidthUsageGBs.toFixed(0)}/{snapshot.memoryBandwidthCapacityGBs} GB/s
                </div>
              </div>
              <div className="lab-inset p-2.5">
                <div className="text-xs text-zinc-500">CPU Load</div>
                <div className="font-mono text-xl font-bold text-cyan-500 tabular-nums">
                  {snapshot.cpuUtilization}%
                </div>
                <div className="font-mono text-xs text-zinc-500">
                  {timeline.soc.cpuCores.total} cores
                </div>
              </div>
              <div className="lab-inset p-2.5">
                <div className="text-xs text-zinc-500">Decode</div>
                <div className="font-mono text-xl font-bold text-emerald-500 tabular-nums">
                  {snapshot.currentDecodeTokSec ? `${snapshot.currentDecodeTokSec.toFixed(1)}` : '—'}
                </div>
                <div className="font-mono text-xs text-zinc-500">tok/s</div>
              </div>
            </div>

            {/* Per-Core CPU Activity Bar Visualizer */}
            <div>
              <div className="mb-1 flex justify-between font-mono text-xs text-zinc-500">
                <span>{isJa ? 'CPUコア別負荷イメージ' : 'CPU Core Activity'}</span>
                <span>TTFT: {snapshot.ttftSec !== null ? `${snapshot.ttftSec.toFixed(2)}s` : '—'}</span>
              </div>
              <div className="flex h-6 items-end gap-0.5 rounded bg-zinc-900/10 p-1 dark:bg-black/40">
                {snapshot.cpuCoreLoads.slice(0, 24).map((load, i) => (
                  <div
                    key={i}
                    style={{ height: `${Math.max(10, load)}%` }}
                    className="flex-1 rounded-t bg-cyan-500/80 transition-all duration-150"
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Unified Memory + Pressure + SSD Swap */}
          <div className="lab-panel space-y-2.5 p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                {isJa ? 'ユニファイドメモリ & スワップ' : 'Unified Memory & Swap'}
              </span>
              <span
                className={cn(
                  'rounded px-2 py-0.5 font-mono text-xs font-bold uppercase',
                  snapshot.memoryPressure === 'oom'
                    ? 'bg-rose-500/20 text-rose-500'
                    : snapshot.memoryPressure === 'critical' || snapshot.memoryPressure === 'high'
                      ? 'bg-amber-500/20 text-amber-500'
                      : 'bg-emerald-500/15 text-emerald-500',
                )}
              >
                {snapshot.memoryPressure}
              </span>
            </div>

            <div className="flex items-baseline justify-between font-mono text-sm font-bold tabular-nums">
              <span>
                {snapshot.memoryUsageGiB.toFixed(1)} / {snapshot.physicalMemoryGiB} GiB
              </span>
              <span className="text-xs font-normal text-sky-500">
                GPU Limit {snapshot.gpuWorkingSetLimitGiB.toFixed(0)} GiB
              </span>
            </div>

            {/* Stacked Memory Bar */}
            <div className="flex h-3.5 w-full overflow-hidden rounded bg-zinc-200 dark:bg-zinc-800">
              <div
                style={{ width: `${((mb.osGiB + mb.residentAppsGiB) / memDenom) * 100}%` }}
                className="bg-slate-500"
                title="OS + Apps"
              />
              <div
                style={{ width: `${(mb.modelWeightsGiB / memDenom) * 100}%` }}
                className="bg-blue-500"
                title="Weights"
              />
              <div
                style={{ width: `${(mb.kvCacheGiB / memDenom) * 100}%` }}
                className="bg-cyan-400"
                title="KV Cache"
              />
              <div
                style={{
                  width: `${((mb.activationsGiB + mb.intermediateTensorsGiB + mb.runtimeOverheadGiB + mb.metalBuffersGiB) / memDenom) * 100}%`,
                }}
                className="bg-violet-500"
                title="Runtime / Activations"
              />
              {snapshot.swapUsageGiB > 0 && (
                <div
                  style={{ width: `${(snapshot.swapUsageGiB / memDenom) * 100}%` }}
                  className="bg-amber-500"
                  title="SSD Swap"
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-xs text-zinc-600 dark:text-zinc-300">
              <div className="flex justify-between">
                <span className="text-zinc-500">Weights</span>
                <span>{mb.modelWeightsGiB.toFixed(1)}G</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">KV Cache</span>
                <span className="text-cyan-500">{mb.kvCacheGiB.toFixed(2)}G</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">SSD Swap</span>
                <span className={snapshot.swapUsageGiB > 0 ? 'text-amber-500 font-bold' : ''}>
                  {snapshot.swapUsageGiB.toFixed(1)}G
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">SSD Read</span>
                <span>{snapshot.ssdReadTotalGB.toFixed(1)} GB</span>
              </div>
            </div>
          </div>

          {/* Thermal, Fan & Power / Battery (Explicitly Conceptual!) */}
          <div className="lab-panel space-y-2.5 p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                {isJa ? '熱・ファン・電力（概念モデル）' : 'Thermal, Fan & Power (Conceptual)'}
              </span>
              {snapshot.thermalThrottleFactor < 0.99 && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-xs font-bold text-amber-500">
                  THROTTLE {(snapshot.thermalThrottleFactor * 100).toFixed(0)}%
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="lab-inset p-2">
                <div className="flex items-center gap-1 text-xs text-zinc-500">
                  <Thermometer className="h-3.5 w-3.5 text-amber-500" />
                  <span>Die</span>
                </div>
                <div className="font-mono text-lg font-bold tabular-nums">
                  {snapshot.temperatureC !== null ? `${snapshot.temperatureC.toFixed(1)}°C` : '—'}
                </div>
              </div>
              <div className="lab-inset p-2">
                <div className="flex items-center gap-1 text-xs text-zinc-500">
                  <Fan className="h-3.5 w-3.5 text-sky-500" />
                  <span>Fan</span>
                </div>
                <div className="font-mono text-lg font-bold tabular-nums">
                  {timeline.macFamily.hasFan ? `${snapshot.fanRpm ?? 0}` : '0'}
                </div>
                <div className="font-mono text-xs text-zinc-500">
                  {timeline.macFamily.hasFan ? 'RPM' : isJa ? 'ファンレス' : 'Fanless'}
                </div>
              </div>
              <div className="lab-inset p-2">
                <div className="flex items-center gap-1 text-xs text-zinc-500">
                  <Zap className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Power</span>
                </div>
                <div className="font-mono text-lg font-bold tabular-nums">
                  {snapshot.powerWatts !== null ? `${snapshot.powerWatts.toFixed(0)}W` : '—'}
                </div>
                <div className="font-mono text-xs text-zinc-500">{snapshot.energyWh.toFixed(3)} Wh</div>
              </div>
            </div>

            {/* Ambient Temp + Endurance Loop + Notebook Battery Controls */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="lab-inset flex flex-col gap-1 p-2">
                <div className="flex justify-between">
                  <span className="text-zinc-500">{isJa ? '周囲温度' : 'Ambient'}</span>
                  <span className="font-mono font-bold">{simAmbientTempC}°C</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={35}
                  value={simAmbientTempC}
                  onChange={(e) => setSimAmbientTempC(Number(e.target.value))}
                  className="accent-amber-500"
                />
              </label>

              <label className="lab-inset flex flex-col gap-1 p-2">
                <div className="flex justify-between">
                  <span className="text-zinc-500">{isJa ? '連続周回負荷' : 'Endurance'}</span>
                  <span className="font-mono font-bold">{simEnduranceLoops}×</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={4}
                  value={simEnduranceLoops}
                  onChange={(e) => setSimEnduranceLoops(Number(e.target.value))}
                  className="accent-sky-500"
                />
              </label>
            </div>

            {snapshot.batteryLevelPct !== null && (
              <div className="lab-inset flex items-center justify-between px-2.5 py-2 text-xs">
                <span className="flex items-center gap-1.5 font-mono">
                  <BatteryCharging className="h-4 w-4 text-emerald-500" />
                  <span>
                    {snapshot.batteryLevelPct.toFixed(1)}%
                    {snapshot.batteryRuntimeHours ? ` (~${snapshot.batteryRuntimeHours}h)` : ''}
                  </span>
                </span>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={simAcConnected}
                    onChange={(e) => setSimAcConnected(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>{isJa ? 'AC給電中' : 'AC Power'}</span>
                </label>
              </div>
            )}
          </div>

          {/* Clickable Timeline Event Log */}
          <div className="lab-panel flex flex-col gap-2 p-3.5">
            <div className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {isJa ? 'シミュレーションイベント' : 'Simulation Events'} ({timeline.events.length})
            </div>
            <div className="max-h-[175px] space-y-1 overflow-y-auto pr-1">
              {timeline.events.map((ev) => {
                const reached = ev.timestampSec <= simTimeSec + 0.05;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setSimTimeSec(ev.timestampSec);
                    }}
                    className={cn(
                      'flex w-full items-start gap-2 rounded px-2 py-1 text-left font-mono text-xs transition hover:bg-zinc-200/70 dark:hover:bg-white/10',
                      reached ? 'opacity-100' : 'opacity-45',
                    )}
                  >
                    <span className="w-11 shrink-0 text-sky-500">{ev.timestampSec.toFixed(1)}s</span>
                    <span
                      className={cn(
                        'truncate font-semibold',
                        ev.severity === 'error'
                          ? 'text-rose-500'
                          : ev.severity === 'warning'
                            ? 'text-amber-500'
                            : ev.severity === 'success'
                              ? 'text-emerald-500'
                              : 'text-zinc-800 dark:text-zinc-200',
                      )}
                    >
                      {isJa ? ev.titleJa : ev.title}
                    </span>
                  </button>
                );
              })}
            </div>

            {savedRuns.length > 0 && (
              <div className="mt-1 border-t border-zinc-200/70 pt-2 dark:border-white/10">
                <div className="mb-1 text-xs font-semibold text-zinc-500">
                  {isJa ? '保存済み実行ログ' : 'Saved Runs'} ({savedRuns.length})
                </div>
                <div className="max-h-24 space-y-1 overflow-y-auto">
                  {savedRuns.slice(0, 4).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 font-mono text-xs text-zinc-500"
                    >
                      <span className="truncate">
                        {r.machineALabel.split('·')[0]} · {r.durationASec.toFixed(1)}s
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteSavedRun(r.id)}
                        className="text-zinc-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
