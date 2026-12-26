import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { MacFamily, SocSpec } from '@/schemas';
import type { LandscapePoint, LoadedDatasets } from '@/types';
import {
  buildRaceSimulation,
  getStateAtTime,
  RACE_PRESETS,
  sliceStreamedTextByTokens,
  type SimulationScenarioId,
  type SimulationTimeline,
  type TelemetrySnapshot,
} from '@/sim';
import { LiveAcousticController } from '@/audio/acousticEngine';
import { buildConfigFromSelection, useLabStore } from '@/stores/useLabStore';
import { useDocumentVisible, useReducedMotion } from '@/hooks/useEnvironment';
import type { HardwareViewMode } from '@/scene/MacProductViewer';
import { Fallback2DWorkspace } from '@/scene/Fallback2DWorkspace';
import { MacQuickSelector } from '@/features/simulate/MacQuickSelector';
import { MultimodalPreviewCanvas } from '@/features/simulate/MultimodalPreviewCanvas';
import { SyntaxStreamBox } from '@/features/simulate/SyntaxStreamBox';
import { StatusBadge } from '@/components/common/Badges';
import { formatPrice } from '@/utils/formatters';
import {
  Activity,
  AlertTriangle,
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
  Thermometer,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const SiliconWorkspace3D = lazy(() => import('@/scene/SiliconWorkspace3D'));

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10, 60] as const;
type Race3DView = 'product' | 'xray' | 'thermal' | 'airflow' | 'memory' | 'flow';

interface Props {
  datasets: LoadedDatasets;
  landscape: LandscapePoint[];
  macsById: Map<string, MacFamily>;
  socsById: Map<string, SocSpec>;
  webglSupported: boolean;
}

function getStreamText(tl: SimulationTimeline, snap: TelemetrySnapshot, locale: 'ja' | 'en'): string {
  const step = tl.agentSteps[snap.activeStepIndex];
  if (!step) return '';
  if (step.isToolStep) {
    return step.terminalLines?.join('\n') ?? `[Tool: ${step.toolName ?? 'exec'}]`;
  }
  let prior = 0;
  for (let i = 0; i < snap.activeStepIndex; i++) {
    prior += tl.agentSteps[i]?.outputTokens ?? 0;
  }
  const cur = Math.max(0, snap.tokensGenerated - prior);
  return sliceStreamedTextByTokens(
    locale === 'ja' ? step.streamTextJa : step.streamTextEn,
    cur,
    Math.max(1, step.outputTokens),
    locale,
  );
}

export function RaceWorkspace({
  datasets,
  landscape,
  macsById,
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

  const racePresetId = useLabStore((s) => s.racePresetId);
  const raceMachineA = useLabStore((s) => s.raceMachineA);
  const raceMachineB = useLabStore((s) => s.raceMachineB);
  const simScenarioId = useLabStore((s) => s.simScenarioId);
  const simAmbientTempC = useLabStore((s) => s.simAmbientTempC);
  const simAcConnected = useLabStore((s) => s.simAcConnected);
  const simInitialBatteryPct = useLabStore((s) => s.simInitialBatteryPct);
  const simEnduranceLoops = useLabStore((s) => s.simEnduranceLoops);
  const simSeed = useLabStore((s) => s.simSeed);
  const simAudioMuted = useLabStore((s) => s.simAudioMuted);
  const simAudioVolume = useLabStore((s) => s.simAudioVolume);

  const applyRacePreset = useLabStore((s) => s.applyRacePreset);
  const setRaceMachineA = useLabStore((s) => s.setRaceMachineA);
  const setRaceMachineB = useLabStore((s) => s.setRaceMachineB);
  const setSimScenarioId = useLabStore((s) => s.setSimScenarioId);
  const setSimAudioMuted = useLabStore((s) => s.setSimAudioMuted);
  const setSimAudioVolume = useLabStore((s) => s.setSimAudioVolume);
  const setForce2D = useLabStore((s) => s.setForce2D);
  const saveSimulationRun = useLabStore((s) => s.saveSimulationRun);
  const openVideoStudioFrom = useLabStore((s) => s.openVideoStudioFrom);

  const isJa = locale === 'ja';
  const reducedMotion = useReducedMotion();
  const documentVisible = useDocumentVisible();

  const [isPlaying, setIsPlaying] = useState(false);
  const [raceTimeSec, setRaceTimeSec] = useState(0);
  const [timeScale, setTimeScale] = useState<number>(2);
  const [view3D, setView3D] = useState<Race3DView>('product');
  const [webglFailed, setWebglFailed] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const modelsById = useMemo(
    () => new Map(datasets.models.map((m) => [m.id, m])),
    [datasets.models],
  );

  // Build synchronized dual-Mac race simulation
  const race = useMemo(() => {
    const cfgA = buildConfigFromSelection(raceMachineA, macsById, socsById);
    const cfgB = buildConfigFromSelection(raceMachineB, macsById, socsById);
    if (!cfgA || !cfgB) return null;
    const famA = macsById.get(cfgA.macFamilyId)!;
    const socA = socsById.get(cfgA.socId)!;
    const famB = macsById.get(cfgB.macFamilyId)!;
    const socB = socsById.get(cfgB.socId)!;

    return buildRaceSimulation({
      machineA: { config: cfgA, macFamily: famA, soc: socA },
      machineB: { config: cfgB, macFamily: famB, soc: socB },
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
    raceMachineA,
    raceMachineB,
    macsById,
    socsById,
    items,
    operationalMode,
    modelsById,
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

  // Reset clock when race matchup changes
  useEffect(() => {
    setRaceTimeSec(0);
    setIsPlaying(false);
  }, [race?.raceId, simScenarioId, items.length]);

  // Synchronized master simulation clock
  const lastFrameRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isPlaying || !race) {
      lastFrameRef.current = null;
      return;
    }
    let rafId = 0;
    const tick = (now: number) => {
      if (lastFrameRef.current !== null) {
        const dtWall = Math.min(0.1, (now - lastFrameRef.current) / 1000);
        setRaceTimeSec((prev) => {
          const next = prev + dtWall * timeScale;
          if (next >= race.totalDurationSec) {
            setIsPlaying(false);
            return race.totalDurationSec;
          }
          return next;
        });
      }
      lastFrameRef.current = now;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, timeScale, race]);

  const snapA = useMemo(
    () => (race ? getStateAtTime(race.timelineA, raceTimeSec) : null),
    [race, raceTimeSec],
  );
  const snapB = useMemo(
    () => (race ? getStateAtTime(race.timelineB, raceTimeSec) : null),
    [race, raceTimeSec],
  );

  // Stereo-panned procedural fan audio (Left = Machine A, Right = Machine B, strictly silent for fanless!)
  const audioRef = useRef<LiveAcousticController | null>(null);
  const lastEvARef = useRef(0);
  const lastEvBRef = useRef(0);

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
    if (!ctrl || !race || !snapA || !snapB) return;
    ctrl.updateMachine('race-a', race.timelineA.macFamily.hasFan, snapA, isPlaying, -0.72);
    ctrl.updateMachine('race-b', race.timelineB.macFamily.hasFan, snapB, isPlaying, 0.72);

    if (isPlaying && snapA.eventsUpToNow > lastEvARef.current) {
      const ev = race.timelineA.events[snapA.eventsUpToNow - 1];
      if (ev) ctrl.playEventSfx(ev.type, -0.6);
    }
    if (isPlaying && snapB.eventsUpToNow > lastEvBRef.current) {
      const ev = race.timelineB.events[snapB.eventsUpToNow - 1];
      if (ev) ctrl.playEventSfx(ev.type, 0.6);
    }
    lastEvARef.current = snapA.eventsUpToNow;
    lastEvBRef.current = snapB.eventsUpToNow;
  }, [race, snapA, snapB, isPlaying, simAudioMuted]);

  if (!race || !snapA || !snapB) return null;

  const use3D = webglSupported && !force2D && !webglFailed;
  const workspace3DView =
    view3D === 'memory' ? 'memory3d' : view3D === 'flow' ? 'flow3d' : 'mac3d';
  const hwMode: HardwareViewMode =
    view3D === 'xray' || view3D === 'thermal' || view3D === 'airflow' ? view3D : 'product';

  const modelSummary = race.timelineA.workloadResult.models
    .map((m) => m.modelName)
    .join(' + ');
  const firstItem = race.timelineA.workloadItems[0];

  const handleSaveRace = () => {
    saveSimulationRun({
      id: `race-${Date.now().toString(36)}`,
      savedAt: new Date().toLocaleTimeString(),
      mode: 'race',
      scenarioId: simScenarioId,
      machineALabel: isJa ? race.timelineA.config.labelJa : race.timelineA.config.label,
      machineBLabel: isJa ? race.timelineB.config.labelJa : race.timelineB.config.label,
      modelSummary,
      durationASec: race.timelineA.totalDurationSec,
      durationBSec: race.timelineB.totalDurationSec,
      peakMemAGiB: race.timelineA.summary.peakMemoryGiB,
      peakMemBGiB: race.timelineB.summary.peakMemoryGiB,
      completedA: race.timelineA.summary.completedNormally,
      completedB: race.timelineB.summary.completedNormally,
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const renderMachineLane = (
    side: 'A' | 'B',
    tl: SimulationTimeline,
    snap: TelemetrySnapshot,
    accentHex: string,
    accentText: string,
    selection: typeof raceMachineA,
    onChangeSelection: (sel: typeof raceMachineA) => void,
  ) => {
    const isFinished = snap.phase === 'completed';
    const isFailed = snap.phase === 'oom_failed' || snap.phase === 'unsupported';
    const isWinner =
      (side === 'A' && race.winnerMachineId === 'mac-a') ||
      (side === 'B' && race.winnerMachineId === 'mac-b');
    const stream = getStreamText(tl, snap, locale);
    const memPct = Math.min(100, (snap.memoryUsageGiB / Math.max(1, snap.physicalMemoryGiB)) * 100);

    return (
      <div
        data-testid={`race-lane-${side.toLowerCase()}`}
        className={cn(
          'lab-panel flex flex-col overflow-hidden',
          isFailed && 'border-rose-500/60',
          isFinished && isWinner && 'border-emerald-500/60',
        )}
      >
        {/* Machine Config Selector Header */}
        <div className="border-b border-zinc-200/70 p-3 dark:border-white/10">
          <MacQuickSelector
            label={side === 'A' ? (isJa ? 'MAC A（左チャンネル）' : 'MAC A (LEFT)') : isJa ? 'MAC B（右チャンネル）' : 'MAC B (RIGHT)'}
            accentClass={accentText}
            selection={selection}
            onChange={onChangeSelection}
            macs={datasets.macs}
            socsById={socsById}
            locale={locale}
            currency={currency}
            testIdPrefix={`race-mac-${side.toLowerCase()}`}
          />
        </div>

        {/* Synchronized 3D Virtual Mac Viewport */}
        <div className="relative h-[220px] w-full bg-[#F2F4F8] sm:h-[250px] dark:bg-[#0B0F17]">
          {use3D ? (
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center font-mono text-xs text-zinc-400">
                  Loading 3D Mac {side}…
                </div>
              }
            >
              <SiliconWorkspace3D
                view={workspace3DView}
                simulation={tl.workloadResult}
                landscape={landscape}
                onSelectLandscapeConfig={() => undefined}
                exploded={false}
                hardwareViewMode={hwMode}
                liveSnapshot={snap}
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
              simulation={tl.workloadResult}
              landscape={landscape}
              onSelectLandscapeConfig={() => undefined}
              exploded={view3D === 'xray'}
              currency={currency}
              locale={locale}
              theme={theme}
            />
          )}

          {/* Top-left live phase & speed readout */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-zinc-950/85 px-2 py-0.5 font-mono text-xs font-bold text-white backdrop-blur">
              {isJa ? snap.phaseLabelJa : snap.phaseLabel}
            </span>
            {snap.currentDecodeTokSec ? (
              <span
                style={{ color: accentHex }}
                className="rounded bg-zinc-950/85 px-2 py-0.5 font-mono text-xs font-bold backdrop-blur"
              >
                {snap.currentDecodeTokSec.toFixed(1)} tok/s
              </span>
            ) : null}
          </div>

          {/* Winner / OOM Stamp */}
          {isFinished && (
            <div className="pointer-events-none absolute top-2.5 right-2.5 flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 font-mono text-xs font-extrabold text-zinc-950 shadow">
              {isWinner && <Trophy className="h-3.5 w-3.5" />}
              <span>
                {isJa ? '完了' : 'FINISHED'} {tl.totalDurationSec.toFixed(1)}s
              </span>
            </div>
          )}
          {isFailed && (
            <div className="pointer-events-none absolute top-2.5 right-2.5 flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 font-mono text-xs font-extrabold text-white shadow">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>{snap.phase === 'oom_failed' ? 'OOM FAILED' : 'UNSUPPORTED'}</span>
            </div>
          )}
        </div>

        {/* Live Task Progress Bar + Agent / Multimodal Stream */}
        <div className="flex flex-1 flex-col gap-2.5 p-3.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                {isJa ? 'タスク進捗' : 'Progress'}: {Math.round(snap.taskProgress * 100)}%
                <span className="ml-2 text-zinc-500">
                  ({snap.tokensGenerated}/{snap.targetOutputTokens} tok)
                </span>
              </span>
              <span className="font-bold tabular-nums" style={{ color: accentHex }}>
                TTFT {snap.ttftSec !== null ? `${snap.ttftSec.toFixed(2)}s` : '—'}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded bg-zinc-200 dark:bg-zinc-800">
              <div
                style={{
                  width: `${Math.round(snap.taskProgress * 100)}%`,
                  backgroundColor: isFailed ? '#EF4444' : isFinished ? '#10B981' : accentHex,
                }}
                className="h-full transition-all duration-100"
              />
            </div>
          </div>

          {/* Live Execution Output Panel */}
          {isFailed ? (
            <div className="flex flex-1 items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
              <div>
                <div className="font-bold">
                  {isJa ? '実行失敗（無理に完了させません）' : 'Execution Halted'}
                </div>
                <p className="mt-1 leading-relaxed">
                  {isJa ? tl.summary.failedReasonJa : tl.summary.failedReason}
                </p>
              </div>
            </div>
          ) : snap.multimodal ? (
            <MultimodalPreviewCanvas multimodal={snap.multimodal} locale={locale} />
          ) : (
            <div className="lab-terminal flex h-[145px] flex-col p-2.5">
              <div className="mb-1 flex items-center justify-between border-b border-white/10 pb-1 font-mono text-xs text-zinc-400">
                <span className="truncate">
                  {tl.agentSteps[snap.activeStepIndex]
                    ? `${snap.activeStepIndex + 1}/${tl.agentSteps.length} · ${
                        isJa
                          ? tl.agentSteps[snap.activeStepIndex]!.titleJa
                          : tl.agentSteps[snap.activeStepIndex]!.title
                      }`
                    : 'Ready'}
                </span>
                <span className="shrink-0 text-zinc-500">Ctx {snap.contextTokens.toLocaleString()}</span>
              </div>
              <SyntaxStreamBox
                timeline={tl}
                snapshot={snap}
                streamText={stream}
                isPlaying={isPlaying}
                locale={locale}
                heightClass="h-[112px]"
                emptyPrompt={
                  isJa
                    ? '「レース開始」で同時ストリーミングを開始'
                    : 'Press Start Race for synchronized streaming'
                }
              />
            </div>
          )}

          {/* Compact Live Hardware Telemetry Grid (event-guided visual alerts) */}
          <div className="grid grid-cols-4 gap-1.5 font-mono text-xs">
            <div
              className={cn(
                'lab-inset p-2 transition-colors',
                snap.memoryPressure === 'oom'
                  ? 'border-rose-500/70 bg-rose-500/10'
                  : snap.swapUsageGiB > 0
                    ? 'border-amber-500/60 bg-amber-500/10'
                    : '',
              )}
            >
              <div className="text-zinc-500">RAM</div>
              <div className="font-bold tabular-nums">
                {snap.memoryUsageGiB.toFixed(1)}/{snap.physicalMemoryGiB}G
              </div>
              <div className="mt-0.5 h-1 w-full overflow-hidden rounded bg-zinc-300 dark:bg-zinc-700">
                <div
                  style={{ width: `${memPct}%` }}
                  className={cn(
                    'h-full',
                    snap.memoryPressure === 'oom'
                      ? 'bg-rose-500'
                      : snap.swapUsageGiB > 0
                        ? 'bg-amber-500'
                        : 'bg-sky-500',
                  )}
                />
              </div>
            </div>

            <div
              className={cn(
                'lab-inset p-2 transition-colors',
                snap.thermalThrottleFactor < 0.98 && 'border-amber-500/60 bg-amber-500/10',
              )}
            >
              <div className="flex items-center gap-1 text-zinc-500">
                <Thermometer className="h-3 w-3 text-amber-500" />
                <span>Temp*</span>
              </div>
              <div className="font-bold tabular-nums">
                {snap.temperatureC !== null ? `${snap.temperatureC.toFixed(0)}°C` : '—'}
              </div>
              <div className="text-zinc-500">
                {snap.swapUsageGiB > 0 ? `Swap ${snap.swapUsageGiB.toFixed(1)}G` : `GPU ${snap.gpuUtilization}%`}
              </div>
            </div>

            <div className="lab-inset p-2">
              <div className="flex items-center gap-1 text-zinc-500">
                <Fan className="h-3 w-3 text-sky-500" />
                <span>Fan*</span>
              </div>
              <div className="font-bold tabular-nums">
                {tl.macFamily.hasFan ? `${snap.fanRpm ?? 0}` : '0'}
              </div>
              <div className="text-zinc-500">{tl.macFamily.hasFan ? 'RPM' : 'Silent'}</div>
            </div>

            <div className="lab-inset p-2">
              <div className="flex items-center gap-1 text-zinc-500">
                <Zap className="h-3 w-3 text-emerald-500" />
                <span>Power*</span>
              </div>
              <div className="font-bold tabular-nums">
                {snap.powerWatts !== null ? `${snap.powerWatts.toFixed(0)}W` : '—'}
              </div>
              <div className="text-zinc-500">{snap.energyWh.toFixed(2)}Wh</div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="race-workspace"
      className="mx-auto flex w-full max-w-[1680px] flex-col gap-3 p-3 sm:p-4"
    >
      {/* TOP RACE CONTROL BAR — IMMEDIATE ACTION FROM FRAME 1 (NO LP HERO!) */}
      <div className="lab-panel flex flex-col gap-2.5 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Transport + Preset Matchup */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="race-play-btn"
              onClick={() => {
                if (raceTimeSec >= race.totalDurationSec - 0.05) setRaceTimeSec(0);
                setIsPlaying((v) => !v);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-extrabold tracking-wide uppercase transition',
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
                : raceTimeSec > 0 && raceTimeSec < race.totalDurationSec
                  ? isJa
                    ? '再開'
                    : 'Resume'
                  : isJa
                    ? 'レース開始'
                    : 'Start Race'}
            </button>

            <button
              type="button"
              data-testid="race-reset-btn"
              onClick={() => {
                setIsPlaying(false);
                setRaceTimeSec(0);
                audioRef.current?.silenceAll();
              }}
              aria-label="Reset Race"
              className="lab-inset p-2 text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            {/* Time Scale (0.5x .. 60x) */}
            <div className="lab-inset inline-flex items-center p-0.5">
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  data-testid={`race-speed-${spd}`}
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

            {/* Official BTO Race Matchup Preset Selector */}
            <select
              aria-label="Race Comparison Preset"
              data-testid="race-preset-select"
              value={racePresetId ?? ''}
              onChange={(e) => {
                if (e.target.value) applyRacePreset(e.target.value);
              }}
              className="lab-inset max-w-[290px] px-2.5 py-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100"
            >
              <option value="" disabled>
                {isJa ? 'カスタム比較構成' : 'Custom Matchup'}
              </option>
              {RACE_PRESETS.map((rp) => (
                <option key={rp.id} value={rp.id}>
                  {isJa ? rp.nameJa : rp.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Task Scenario"
              value={simScenarioId}
              onChange={(e) => setSimScenarioId(e.target.value as SimulationScenarioId)}
              className="lab-inset px-2.5 py-1.5 text-xs font-medium text-zinc-900 dark:text-zinc-100"
            >
              <option value="coding_agent">{isJa ? 'コーディングエージェント' : 'Coding Agent'}</option>
              <option value="llm_chat">{isJa ? 'LLM ストリーミング' : 'LLM Streaming'}</option>
              <option value="memory_stress">{isJa ? 'メモリ圧迫 (8K→64K)' : 'Memory Stress'}</option>
              <option value="multimodal_pipeline">{isJa ? 'マルチモーダル連携' : 'Multimodal Pipeline'}</option>
            </select>
          </div>

          {/* Right Controls: Stereo Fan Audio + 3D View + Save + Video Studio */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="lab-inset inline-flex items-center gap-1.5 px-2.5 py-1">
              <button
                type="button"
                data-testid="race-audio-toggle"
                onClick={() => {
                  const nextMuted = !simAudioMuted;
                  audioRef.current?.setMuted(nextMuted);
                  setSimAudioMuted(nextMuted);
                }}
                className={cn(
                  'inline-flex items-center gap-1 text-xs font-semibold',
                  simAudioMuted ? 'text-zinc-500' : 'text-emerald-500',
                )}
              >
                {simAudioMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <span>{simAudioMuted ? (isJa ? 'ステレオ音OFF' : 'Audio Muted') : (isJa ? 'L/R 疑似ファン音ON' : 'Stereo Audio ON')}</span>
              </button>
              {!simAudioMuted && (
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={simAudioVolume}
                  onChange={(e) => setSimAudioVolume(Number(e.target.value))}
                  aria-label="Stereo Volume"
                  className="w-14 accent-emerald-500"
                />
              )}
            </div>

            <button
              type="button"
              onClick={handleSaveRace}
              className="lab-inset inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              {savedToast ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Bookmark className="h-3.5 w-3.5" />}
              <span className="hidden xl:inline">{savedToast ? (isJa ? '保存済み' : 'Saved') : (isJa ? '保存' : 'Save')}</span>
            </button>

            <button
              type="button"
              data-testid="race-to-video-btn"
              onClick={() =>
                openVideoStudioFrom(
                  'race',
                  simScenarioId === 'memory_stress' ? 'memory_stress' : 'hardware_race',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-violet-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-violet-500"
            >
              <Film className="h-4 w-4" />
              {isJa ? '比較動画を自動生成 →' : 'Generate Race Video →'}
            </button>
          </div>
        </div>

        {/* Synchronized Master Scrubber + 6-View 3D Switch + Identical Conditions Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/70 pt-2 dark:border-white/10">
          <div className="flex min-w-[240px] flex-1 items-center gap-3">
            <span className="w-24 shrink-0 font-mono text-xs font-bold text-sky-500 tabular-nums">
              {raceTimeSec.toFixed(1)}s / {race.totalDurationSec.toFixed(1)}s
            </span>
            <input
              type="range"
              data-testid="race-seek-bar"
              min={0}
              max={race.totalDurationSec}
              step={0.05}
              value={raceTimeSec}
              onChange={(e) => {
                setIsPlaying(false);
                setRaceTimeSec(Number(e.target.value));
              }}
              aria-label="Synchronized Race Seek Bar"
              className="w-full accent-sky-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'product', label: isJa ? '製品' : 'Product', icon: Cpu },
                { id: 'xray', label: 'X-Ray', icon: Layers },
                { id: 'thermal', label: isJa ? '熱分布' : 'Thermal', icon: Flame },
                { id: 'airflow', label: isJa ? '気流' : 'Airflow', icon: Wind },
                { id: 'memory', label: isJa ? 'メモリ' : 'Memory', icon: HardDrive },
                { id: 'flow', label: isJa ? '推論フロー' : 'Flow', icon: Activity },
              ] as const
            ).map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setView3D(v.id)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold transition',
                    view3D === v.id
                      ? 'bg-sky-500 text-zinc-950'
                      : 'text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-white/10',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{v.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setForce2D(!force2D)}
              className="lab-inset ml-1 px-2 py-1 font-mono text-xs text-zinc-500"
            >
              {force2D ? '3D' : '2D'}
            </button>
          </div>
        </div>

        {/* Shared-Condition Verification Ribbon */}
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-zinc-500 dark:text-zinc-400">
          <span>
            {isJa ? '同一比較条件' : 'LOCKED PARITY'}: <strong className="text-zinc-800 dark:text-zinc-200">{modelSummary}</strong> ·{' '}
            {firstItem?.params.quantization.toUpperCase()} · {firstItem?.params.backend.toUpperCase()} ·{' '}
            {isJa ? `周囲温度 ${simAmbientTempC}°C` : `Ambient ${simAmbientTempC}°C`} · t=0.0s Sync
          </span>
          <span className="text-amber-600 dark:text-amber-400">
            {isJa
              ? '※ 温度・ファン回転・疑似音・電力は概念モデルによるシミュレーションです'
              : '*Temp, fan RPM, procedural fan sound & watts are conceptual simulations'}
          </span>
        </div>
      </div>

      {/* DUAL SYNCHRONIZED MAC ARENA */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {renderMachineLane(
          'A',
          race.timelineA,
          snapA,
          '#38BDF8',
          'text-sky-500',
          raceMachineA,
          setRaceMachineA,
        )}
        {renderMachineLane(
          'B',
          race.timelineB,
          snapB,
          '#A78BFA',
          'text-violet-500',
          raceMachineB,
          setRaceMachineB,
        )}
      </div>

      {/* HEAD-TO-HEAD COMPARISON TELEMETRY MATRIX */}
      <div className="lab-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              {isJa ? '対決サマリー（同期シミュレーション結果）' : 'Head-to-Head Verdict & Cost Efficiency'}
            </h2>
          </div>
          {race.speedupRatio && race.speedupRatio > 1.02 && (
            <span
              data-testid="race-speedup-badge"
              className="rounded bg-emerald-500/15 px-3 py-1 font-mono text-xs font-bold text-emerald-600 dark:text-emerald-300"
            >
              {race.winnerMachineId === 'mac-a' ? 'MAC A' : 'MAC B'} {race.speedupRatio}×{' '}
              {isJa ? `高速（${race.timeSavedSec}秒短縮）` : `FASTER (${race.timeSavedSec}s saved)`}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-zinc-200/80 text-zinc-500 dark:border-white/10">
                <th className="py-2 pr-3 font-sans font-semibold">{isJa ? '比較指標' : 'Metric'}</th>
                <th className="py-2 px-3 text-sky-500">
                  MAC A · {race.timelineA.soc.shortName} ({race.timelineA.config.memoryGiB}GB)
                </th>
                <th className="py-2 px-3 text-violet-500">
                  MAC B · {race.timelineB.soc.shortName} ({race.timelineB.config.memoryGiB}GB)
                </th>
                <th className="py-2 pl-3 font-sans font-semibold">{isJa ? '信頼性区分' : 'Basis'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/60 dark:divide-white/5">
              <tr>
                <td className="py-2 pr-3 font-sans text-zinc-500">{isJa ? 'タスク完了時間' : 'Completion Time'}</td>
                <td className="py-2 px-3 font-bold">
                  {race.timelineA.summary.completedNormally
                    ? `${race.timelineA.totalDurationSec.toFixed(1)} s`
                    : 'OOM / FAILED'}
                </td>
                <td className="py-2 px-3 font-bold">
                  {race.timelineB.summary.completedNormally
                    ? `${race.timelineB.totalDurationSec.toFixed(1)} s`
                    : 'OOM / FAILED'}
                </td>
                <td className="py-2 pl-3 text-zinc-500 uppercase">{race.timelineA.summary.confidence}</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-sans text-zinc-500">{isJa ? '平均生成速度 / TTFT' : 'Avg Decode / TTFT'}</td>
                <td className="py-2 px-3">
                  {race.timelineA.summary.avgDecodeTokSec ?? '—'} tok/s · TTFT{' '}
                  {race.timelineA.summary.ttftSec !== null ? `${race.timelineA.summary.ttftSec}s` : '—'}
                </td>
                <td className="py-2 px-3">
                  {race.timelineB.summary.avgDecodeTokSec ?? '—'} tok/s · TTFT{' '}
                  {race.timelineB.summary.ttftSec !== null ? `${race.timelineB.summary.ttftSec}s` : '—'}
                </td>
                <td className="py-2 pl-3 text-zinc-500 uppercase">{race.timelineA.summary.confidence}</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-sans text-zinc-500">{isJa ? 'モデルロード / ピークメモリ / スワップ' : 'Load / Peak RAM / Swap'}</td>
                <td className="py-2 px-3">
                  {race.timelineA.summary.modelLoadSec}s · {race.timelineA.summary.peakMemoryGiB}G · Swap{' '}
                  {race.timelineA.summary.peakSwapGiB}G
                </td>
                <td className="py-2 px-3">
                  {race.timelineB.summary.modelLoadSec}s · {race.timelineB.summary.peakMemoryGiB}G · Swap{' '}
                  {race.timelineB.summary.peakSwapGiB}G
                </td>
                <td className="py-2 pl-3 text-zinc-500">ESTIMATED / CONCEPTUAL</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-sans text-zinc-500">{isJa ? 'ピーク温度 / ファン / 積算電力' : 'Peak Temp / Fan / Energy'}</td>
                <td className="py-2 px-3">
                  {race.timelineA.summary.peakTempC}°C · {race.timelineA.summary.peakFanRpm} RPM ·{' '}
                  {race.timelineA.summary.totalEnergyWh.toFixed(3)} Wh
                </td>
                <td className="py-2 px-3">
                  {race.timelineB.summary.peakTempC}°C · {race.timelineB.summary.peakFanRpm} RPM ·{' '}
                  {race.timelineB.summary.totalEnergyWh.toFixed(3)} Wh
                </td>
                <td className="py-2 pl-3 text-amber-500">CONCEPTUAL</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-sans text-zinc-500">{isJa ? '本体価格 / 動作判定' : 'Official Price / Status'}</td>
                <td className="py-2 px-3">
                  <span className="mr-2 font-bold">
                    {formatPrice(race.timelineA.config.priceUsd, race.timelineA.config.priceJpy, currency, locale)}
                  </span>
                  <StatusBadge status={race.timelineA.summary.status} locale={locale} compact />
                </td>
                <td className="py-2 px-3">
                  <span className="mr-2 font-bold">
                    {formatPrice(race.timelineB.config.priceUsd, race.timelineB.config.priceJpy, currency, locale)}
                  </span>
                  <StatusBadge status={race.timelineB.summary.status} locale={locale} compact />
                </td>
                <td className="py-2 pl-3 text-emerald-500">OFFICIAL BTO</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
