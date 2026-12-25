import { useEffect, useMemo, useRef, useState } from 'react';
import type { MacFamily, SocSpec } from '@/schemas';
import type { LoadedDatasets, WorkloadSimulationResult } from '@/types';
import { buildRaceSimulation, buildSimulationTimeline, getStateAtTime } from '@/sim';
import { BGM_TRACKS, type BgmTrackId } from '@/audio/assetLoader';
import {
  buildVideoStoryboard,
  detectVideoCapabilities,
  evaluateStoryboardAtTime,
  exportSimulationVideo,
  getRecommendedBgmForTemplate,
  OffscreenVideo3DStage,
  renderCompositeVideoFrame,
  resolveVideoDimensions,
  type BrowserVideoCapabilities,
  type VideoAspectRatio,
  type VideoBackgroundStyle,
  type VideoCameraMotion,
  type VideoExportResult,
  type VideoFormat,
  type VideoRenderProgress,
  type VideoResolutionTier,
  type VideoTemplateId,
} from '@/video';
import { buildConfigFromSelection, useLabStore } from '@/stores/useLabStore';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  Film,
  Flame,
  HardDrive,
  Layers,
  Mic,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { cn } from '@/utils/cn';

interface Props {
  datasets: LoadedDatasets;
  activeSimulation: WorkloadSimulationResult;
  macsById: Map<string, MacFamily>;
  socsById: Map<string, SocSpec>;
}

const TEMPLATES: Array<{
  id: VideoTemplateId;
  name: string;
  nameJa: string;
  desc: string;
  descJa: string;
  icon: typeof Film;
  prefersDual: boolean;
}> = [
  {
    id: 'hardware_race',
    name: 'Hardware Race',
    nameJa: 'ハードウェア性能対決',
    desc: 'Dual-Mac synchronized AI speed, streaming & value showdown.',
    descJa: '2台のMacの同期ストリーミング速度・メモリ・価格対決動画。',
    icon: Film,
    prefersDual: true,
  },
  {
    id: 'memory_stress',
    name: 'Memory Stress Test',
    nameJa: 'メモリ圧迫・OOM検証',
    desc: 'Context expansion, KV cache growth, SSD swap & OOM ceiling.',
    descJa: 'コンテキスト増加に伴うKVキャッシュ・スワップ・OOMを解説。',
    icon: HardDrive,
    prefersDual: true,
  },
  {
    id: 'thermal_endurance',
    name: 'Thermal Endurance',
    nameJa: '長時間熱耐久・冷却比較',
    desc: 'Conceptual passive vs active cooling curves & fan acoustics.',
    descJa: 'ファンレス vs アクティブ冷却の概念温度・ファン推移を比較。',
    icon: Flame,
    prefersDual: true,
  },
  {
    id: 'local_ai_agent',
    name: 'Local AI Agent',
    nameJa: 'ローカルAIエージェント実演',
    desc: '10-stage offline coding agent stream, diffs & hardware load.',
    descJa: '10工程コーディングエージェントの動作とMac負荷を紹介。',
    icon: Terminal,
    prefersDual: false,
  },
  {
    id: 'cinematic_comparison',
    name: 'Cinematic Hardware',
    nameJa: 'シネマティック構成紹介',
    desc: '3D product showcase, official specs, pricing & value verdict.',
    descJa: '3Dプロダクト造形・正規BTOスペック・費用対性能を映像化。',
    icon: Sparkles,
    prefersDual: true,
  },
];

export function VideoStudioWorkspace({
  datasets,
  activeSimulation,
  macsById,
  socsById,
}: Props) {
  const locale = useLabStore((s) => s.locale);
  const items = useLabStore((s) => s.items);
  const operationalMode = useLabStore((s) => s.operationalMode);
  const systemMemory = useLabStore((s) => s.systemMemory);
  const thresholds = useLabStore((s) => s.thresholds);
  const simScenarioId = useLabStore((s) => s.simScenarioId);
  const simAmbientTempC = useLabStore((s) => s.simAmbientTempC);
  const simAcConnected = useLabStore((s) => s.simAcConnected);
  const simInitialBatteryPct = useLabStore((s) => s.simInitialBatteryPct);
  const simEnduranceLoops = useLabStore((s) => s.simEnduranceLoops);
  const simSeed = useLabStore((s) => s.simSeed);
  const raceMachineA = useLabStore((s) => s.raceMachineA);
  const raceMachineB = useLabStore((s) => s.raceMachineB);
  const videoSettings = useLabStore((s) => s.videoSettings);
  const videoSourceMode = useLabStore((s) => s.videoSourceMode);

  const updateVideoSettings = useLabStore((s) => s.updateVideoSettings);
  const setVideoSourceMode = useLabStore((s) => s.setVideoSourceMode);

  const isJa = locale === 'ja';
  const modelsById = useMemo(
    () => new Map(datasets.models.map((m) => [m.id, m])),
    [datasets.models],
  );

  const [caps, setCaps] = useState<BrowserVideoCapabilities | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewTimeSec, setPreviewTimeSec] = useState(11.5); // Start on dynamic live_exec preview!
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);
  const [captionOverrides, setCaptionOverrides] = useState<
    Record<string, { title?: string; caption?: string }>
  >({});

  const [exportProgress, setExportProgress] = useState<VideoRenderProgress | null>(null);
  const [exportResult, setExportResult] = useState<VideoExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Probe real runtime browser WebCodecs / Mediabunny capabilities
  useEffect(() => {
    let active = true;
    void detectVideoCapabilities().then((detected) => {
      if (!active) return;
      setCaps(detected);
      // Automatically align default format to one genuinely supported by this browser
      if (videoSettings.format === 'mp4' && !detected.mp4Supported && detected.webmSupported) {
        updateVideoSettings({ format: 'webm' });
      } else if (videoSettings.format === 'webm' && !detected.webmSupported && detected.mp4Supported) {
        updateVideoSettings({ format: 'mp4' });
      }
    });
    return () => {
      active = false;
    };
  }, [videoSettings.format, updateVideoSettings]);

  // Revoke previous Blob URLs cleanly on unmount or re-export (zero memory leaks!)
  useEffect(() => {
    return () => {
      if (exportResult?.url) URL.revokeObjectURL(exportResult.url);
    };
  }, [exportResult]);

  // Compute deterministic simulation timeline(s) directly from current shared workload state
  const { timelineA, timelineB } = useMemo(() => {
    const effectiveScenario =
      videoSettings.templateId === 'memory_stress'
        ? 'memory_stress'
        : videoSettings.templateId === 'local_ai_agent'
          ? 'coding_agent'
          : simScenarioId;
    const effectiveLoops =
      videoSettings.templateId === 'thermal_endurance' ? Math.max(2, simEnduranceLoops) : simEnduranceLoops;

    if (videoSourceMode === 'race') {
      const cfgA = buildConfigFromSelection(raceMachineA, macsById, socsById);
      const cfgB = buildConfigFromSelection(raceMachineB, macsById, socsById);
      if (cfgA && cfgB) {
        const res = buildRaceSimulation({
          machineA: { config: cfgA, macFamily: macsById.get(cfgA.macFamilyId)!, soc: socsById.get(cfgA.socId)! },
          machineB: { config: cfgB, macFamily: macsById.get(cfgB.macFamilyId)!, soc: socsById.get(cfgB.socId)! },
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
            scenarioId: effectiveScenario,
            enduranceLoops: effectiveLoops,
          },
        });
        return { timelineA: res.timelineA, timelineB: res.timelineB };
      }
    }

    const single = buildSimulationTimeline({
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
        scenarioId: effectiveScenario,
        enduranceLoops: effectiveLoops,
      },
    });
    return { timelineA: single, timelineB: null };
  }, [
    videoSourceMode,
    videoSettings.templateId,
    raceMachineA,
    raceMachineB,
    activeSimulation,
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

  const storyboard = useMemo(
    () =>
      buildVideoStoryboard({
        templateId: videoSettings.templateId,
        durationSec: videoSettings.durationSec,
        timelineA,
        timelineB,
        captionOverrides,
      }),
    [videoSettings.templateId, videoSettings.durationSec, timelineA, timelineB, captionOverrides],
  );

  // Clamp preview time if duration changes
  useEffect(() => {
    setPreviewTimeSec((prev) => Math.min(prev, storyboard.durationSec));
  }, [storyboard.durationSec]);

  // Preview playback loop
  const lastRafRef = useRef<number | null>(null);
  useEffect(() => {
    if (!previewPlaying) {
      lastRafRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (now: number) => {
      if (lastRafRef.current !== null) {
        const dt = Math.min(0.1, (now - lastRafRef.current) / 1000);
        setPreviewTimeSec((prev) => {
          const next = prev + dt;
          if (next >= storyboard.durationSec) {
            setPreviewPlaying(false);
            return storyboard.durationSec;
          }
          return next;
        });
      }
      lastRafRef.current = now;
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [previewPlaying, storyboard.durationSec]);

  // Dedicated lightweight preview canvas + offscreen 3D preview rig
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const preview3DRef = useRef<OffscreenVideo3DStage | null>(null);
  const previewDims = useMemo(() => {
    // Crisp 720p-class monitor preview resolution matching exact aspect ratio
    return resolveVideoDimensions(videoSettings.aspectRatio, '720p');
  }, [videoSettings.aspectRatio]);

  useEffect(() => {
    const stage = new OffscreenVideo3DStage({
      width: previewDims.width,
      height: previewDims.height,
      aspectRatio: videoSettings.aspectRatio,
      durationSec: storyboard.durationSec,
      cameraMotion: videoSettings.cameraMotion,
      background: videoSettings.background,
      macFamilyA: timelineA.macFamily,
      socA: timelineA.soc,
      macFamilyB: timelineB?.macFamily ?? null,
      socB: timelineB?.soc ?? null,
      storyboard,
    });
    preview3DRef.current = stage;
    return () => {
      stage.dispose();
      preview3DRef.current = null;
    };
  }, [
    previewDims.width,
    previewDims.height,
    videoSettings.aspectRatio,
    storyboard,
    videoSettings.cameraMotion,
    videoSettings.background,
    timelineA.macFamily,
    timelineA.soc,
    timelineB?.macFamily,
    timelineB?.soc,
  ]);

  const siteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${import.meta.env.BASE_URL || '/'}`
      : 'silicon-lab.local';

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { segment, simTimeSec } = evaluateStoryboardAtTime(storyboard, previewTimeSec);
    const snapA = getStateAtTime(timelineA, simTimeSec);
    const snapB = timelineB ? getStateAtTime(timelineB, simTimeSec) : null;
    const stage3D = preview3DRef.current;
    if (stage3D?.hasWebGL) {
      stage3D.renderAtTime(
        previewTimeSec,
        snapA,
        snapB,
        segment.kind,
        segment.insideFocus ?? storyboard.dominantFocus,
      );
    }

    renderCompositeVideoFrame({
      ctx,
      width: previewDims.width,
      height: previewDims.height,
      videoSec: previewTimeSec,
      settings: videoSettings,
      storyboard,
      timelineA,
      timelineB,
      canvas3D: stage3D?.hasWebGL ? stage3D.canvas : null,
      siteUrl,
    });
  }, [previewTimeSec, previewDims, videoSettings, storyboard, timelineA, timelineB, siteUrl]);

  const isRendering =
    exportProgress !== null &&
    (exportProgress.phase === 'preparing' ||
      exportProgress.phase === 'rendering_audio' ||
      exportProgress.phase === 'encoding_frames' ||
      exportProgress.phase === 'finalizing');

  const handleStartExport = async () => {
    if (isRendering) return;
    setPreviewPlaying(false);
    setExportError(null);
    if (exportResult?.url) {
      URL.revokeObjectURL(exportResult.url);
      setExportResult(null);
    }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await exportSimulationVideo(
        {
          settings: videoSettings,
          storyboard,
          timelineA,
          timelineB,
          siteUrl,
        },
        (p) => setExportProgress(p),
        controller.signal,
      );
      setExportResult(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setExportProgress({
          phase: 'canceled',
          currentFrame: 0,
          totalFrames: 0,
          progressPct: 0,
          elapsedSec: 0,
          etaSec: null,
          message: isJa ? 'レンダリングをキャンセルしました' : 'Export canceled',
        });
      } else {
        setExportError(err instanceof Error ? err.message : 'Video export failed.');
        setExportProgress(null);
      }
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancelExport = () => {
    abortRef.current?.abort();
  };

  const handleDownload = () => {
    if (!exportResult) return;
    const a = document.createElement('a');
    a.href = exportResult.url;
    a.download = exportResult.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const activeSegment =
    storyboard.segments.find((s) => s.id === selectedSceneId) ??
    evaluateStoryboardAtTime(storyboard, previewTimeSec).segment;
  const exportDims = resolveVideoDimensions(videoSettings.aspectRatio, videoSettings.resolution);
  const canExportAny = Boolean(caps && (caps.mp4Supported || caps.webmSupported));

  return (
    <div
      data-testid="video-studio-workspace"
      className="mx-auto flex w-full max-w-[1680px] flex-col gap-3 p-3 sm:p-4"
    >
      {/* TOP VIDEO STUDIO BAR */}
      <div className="lab-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 text-violet-500" />
            <h1 className="text-sm font-bold tracking-wide text-zinc-900 uppercase dark:text-white">
              Video Studio
            </h1>
          </div>

          <div className="lab-inset inline-flex items-center p-0.5 text-xs">
            <button
              type="button"
              data-testid="video-source-race"
              onClick={() => setVideoSourceMode('race')}
              className={cn(
                'rounded px-2.5 py-1 font-semibold transition',
                videoSourceMode === 'race'
                  ? 'bg-sky-500 text-zinc-950'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white',
              )}
            >
              {isJa ? '2台比較 (Race)' : 'Dual Race'}
            </button>
            <button
              type="button"
              data-testid="video-source-single"
              onClick={() => setVideoSourceMode('single')}
              className={cn(
                'rounded px-2.5 py-1 font-semibold transition',
                videoSourceMode === 'single'
                  ? 'bg-sky-500 text-zinc-950'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white',
              )}
            >
              {isJa ? '単体Mac (Simulate)' : 'Single Mac'}
            </button>
          </div>

          <span className="font-mono text-xs text-zinc-500">
            {exportDims.width}×{exportDims.height} · {videoSettings.fps}fps · {videoSettings.durationSec}s ·{' '}
            {storyboard.timeScaleFactor.toFixed(1)}× {isJa ? '均一時間倍率' : 'Uniform Scale'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            data-testid="video-engine-badge"
            className="lab-inset px-2.5 py-1 font-mono text-xs text-emerald-600 dark:text-emerald-400"
          >
            {caps?.engineLabel ?? 'Detecting WebCodecs…'}
          </span>
        </div>
      </div>

      {/* 3-ZONE VIDEO EDITOR LAYOUT */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* LEFT DOCK (3 COLS): VIDEO TEMPLATES */}
        <div className="lab-panel flex flex-col gap-2.5 p-3.5 lg:col-span-3">
          <div className="flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-zinc-500">
            <Layers className="h-3.5 w-3.5 text-violet-500" />
            <span>{isJa ? '動画テンプレート' : 'Video Templates'}</span>
          </div>

          <div className="space-y-2">
            {TEMPLATES.map((tpl) => {
              const Icon = tpl.icon;
              const active = videoSettings.templateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  data-testid={`video-template-${tpl.id}`}
                  onClick={() => {
                    updateVideoSettings({
                      templateId: tpl.id,
                      bgmTrack: getRecommendedBgmForTemplate(tpl.id),
                    });
                    if (tpl.id === 'local_ai_agent') setVideoSourceMode('single');
                    else if (tpl.prefersDual) setVideoSourceMode('race');
                  }}
                  className={cn(
                    'w-full rounded-lg border p-3 text-left transition',
                    active
                      ? 'border-violet-500 bg-violet-500/12'
                      : 'border-zinc-200/80 hover:border-zinc-400 dark:border-white/10 dark:hover:border-white/25',
                  )}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-zinc-900 dark:text-white">
                    <Icon className="h-4 w-4 text-violet-500" />
                    <span>{isJa ? tpl.nameJa : tpl.name}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                    {isJa ? tpl.descJa : tpl.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Scene Title/Caption Quick Editor */}
          <div className="mt-auto space-y-2 border-t border-zinc-200/70 pt-3 dark:border-white/10">
            <div className="font-mono text-xs font-bold uppercase text-zinc-500">
              {isJa ? '選択シーンのテロップ編集' : 'Selected Scene Caption'}
            </div>
            <div className="font-mono text-xs text-violet-500">
              #{activeSegment.index + 1} · {activeSegment.startSec}s–{activeSegment.endSec}s
            </div>
            <input
              type="text"
              value={
                captionOverrides[activeSegment.id]?.title ??
                (isJa ? activeSegment.titleJa : activeSegment.title)
              }
              onChange={(e) =>
                setCaptionOverrides((prev) => ({
                  ...prev,
                  [activeSegment.id]: { ...prev[activeSegment.id], title: e.target.value },
                }))
              }
              placeholder="Scene title"
              className="lab-inset w-full px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white"
            />
            <textarea
              rows={2}
              value={
                captionOverrides[activeSegment.id]?.caption ??
                (isJa ? activeSegment.captionJa : activeSegment.caption)
              }
              onChange={(e) =>
                setCaptionOverrides((prev) => ({
                  ...prev,
                  [activeSegment.id]: { ...prev[activeSegment.id], caption: e.target.value },
                }))
              }
              placeholder="Scene subtitle"
              className="lab-inset w-full px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white"
            />
          </div>
        </div>

        {/* CENTER MONITOR + STORYBOARD TIMELINE (6 COLS) */}
        <div className="flex flex-col gap-3 lg:col-span-6">
          {/* Broadcast Preview Monitor */}
          <div className="lab-panel flex flex-col items-center justify-center gap-3 p-4">
            <div
              className={cn(
                'relative flex w-full items-center justify-center overflow-hidden rounded-lg bg-[#05070D] p-2',
                videoSettings.aspectRatio === '9:16' ? 'h-[430px]' : 'aspect-video max-h-[420px]',
              )}
            >
              <canvas
                ref={previewCanvasRef}
                width={previewDims.width}
                height={previewDims.height}
                data-testid="video-preview-canvas"
                className="max-h-full max-w-full rounded shadow-2xl"
              />
            </div>

            {/* Transport + Aspect Ratio Quick Switch */}
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="video-preview-play"
                  onClick={() => {
                    if (previewTimeSec >= storyboard.durationSec - 0.05) setPreviewTimeSec(0);
                    setPreviewPlaying((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 hover:bg-sky-400"
                >
                  {previewPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {previewPlaying ? (isJa ? '停止' : 'Pause') : (isJa ? 'プレビュー再生' : 'Preview')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewPlaying(false);
                    setPreviewTimeSec(0);
                  }}
                  className="lab-inset p-1.5 text-zinc-600 dark:text-zinc-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono text-xs font-bold tabular-nums">
                  {previewTimeSec.toFixed(1)}s / {storyboard.durationSec.toFixed(0)}s
                </span>
              </div>

              <div className="lab-inset inline-flex items-center p-0.5 font-mono text-xs">
                {(['16:9', '9:16', '1:1'] as VideoAspectRatio[]).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    data-testid={`video-aspect-${ar.replace(':', 'x')}`}
                    onClick={() => updateVideoSettings({ aspectRatio: ar })}
                    className={cn(
                      'rounded px-2.5 py-1 font-semibold transition',
                      videoSettings.aspectRatio === ar
                        ? 'bg-violet-600 text-white'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white',
                    )}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            </div>

            {/* Master Video Seek Scrubber */}
            <input
              type="range"
              data-testid="video-preview-seek"
              min={0}
              max={storyboard.durationSec}
              step={0.05}
              value={previewTimeSec}
              onChange={(e) => {
                setPreviewPlaying(false);
                setPreviewTimeSec(Number(e.target.value));
              }}
              aria-label="Video Preview Seek Bar"
              className="w-full accent-violet-500"
            />
          </div>

          {/* Visual Multi-Track Storyboard Timeline */}
          <div className="lab-panel space-y-2.5 p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500">
                {isJa ? '自動構成タイムライン（シーン & イベント）' : 'Auto-Directed Storyboard Timeline'}
              </span>
              <span className="font-mono text-xs text-zinc-500">
                {storyboard.segments.length} {isJa ? 'シーン' : 'scenes'} ·{' '}
                {storyboard.extractedEvents.length} {isJa ? '抽出イベント' : 'events'}
              </span>
            </div>

            {/* Scene Track */}
            <div className="flex h-12 w-full gap-1 overflow-hidden rounded-lg bg-zinc-900/10 p-1 dark:bg-black/40">
              {storyboard.segments.map((seg) => {
                const widthPct = ((seg.endSec - seg.startSec) / storyboard.durationSec) * 100;
                const active = activeSegment.id === seg.id;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => {
                      setSelectedSceneId(seg.id);
                      setPreviewPlaying(false);
                      setPreviewTimeSec(seg.startSec + 0.2);
                    }}
                    style={{ width: `${widthPct}%` }}
                    title={`${isJa ? seg.titleJa : seg.title} (${seg.startSec}s–${seg.endSec}s)`}
                    className={cn(
                      'flex flex-col justify-center overflow-hidden rounded px-1.5 text-left font-mono text-xs transition',
                      active
                        ? 'bg-violet-600 text-white ring-1 ring-white/40'
                        : seg.kind === 'live_exec'
                          ? 'bg-sky-500/25 text-sky-700 hover:bg-sky-500/40 dark:text-sky-200'
                          : 'bg-zinc-200/80 text-zinc-700 hover:bg-zinc-300 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/20',
                    )}
                  >
                    <span className="truncate font-bold">{seg.kind.replace('_', ' ')}</span>
                    <span className="truncate opacity-75">
                      {seg.startSec}–{seg.endSec}s
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Extracted Simulation Event Pins Track */}
            {storyboard.extractedEvents.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {storyboard.extractedEvents.slice(0, 8).map((ev, idx) => (
                  <button
                    key={`${ev.event.id}-${idx}`}
                    type="button"
                    onClick={() => {
                      setPreviewPlaying(false);
                      setPreviewTimeSec(ev.videoTimestampSec);
                    }}
                    className={cn(
                      'rounded border px-2 py-0.5 font-mono text-xs transition hover:opacity-100',
                      ev.event.severity === 'error'
                        ? 'border-rose-500/50 bg-rose-500/15 text-rose-500'
                        : ev.event.severity === 'warning'
                          ? 'border-amber-500/50 bg-amber-500/15 text-amber-500'
                          : 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-300',
                    )}
                  >
                    {ev.videoTimestampSec.toFixed(1)}s · {isJa ? ev.event.titleJa : ev.event.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Exported Playable Video Verification Card */}
          {exportResult && (
            <div
              data-testid="video-export-result"
              className="lab-panel space-y-3 border-emerald-500/50 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-5 w-5" />
                  <span className="text-sm font-bold">
                    {isJa ? '動画レンダリング完了（ブラウザ内生成）' : 'Video Rendered in Browser'}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="video-download-btn"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-4 py-2 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400"
                >
                  <Download className="h-4 w-4" />
                  {isJa ? `${exportResult.format.toUpperCase()} をダウンロード` : `Download ${exportResult.format.toUpperCase()}`}
                </button>
              </div>

              <video
                data-testid="exported-video-player"
                src={exportResult.url}
                controls
                playsInline
                className="max-h-[300px] w-full rounded-lg bg-black"
              />

              <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-zinc-500">
                <span>{exportResult.fileName}</span>
                <span>
                  {exportResult.width}×{exportResult.height} @ {exportResult.fps}fps
                </span>
                <span>{exportResult.durationSec}s ({exportResult.totalFrames} frames)</span>
                <span>{(exportResult.byteSize / (1024 * 1024)).toFixed(2)} MB</span>
                <span>{exportResult.hasAudio ? 'Stereo Audio ✓' : 'Video Only'}</span>
                <span>Engine: {exportResult.engine}</span>
                <span>Rendered in {exportResult.renderElapsedSec}s</span>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT INSPECTOR (3 COLS): QUICK EXPORT + ADVANCED SETTINGS */}
        <div className="lab-panel flex flex-col gap-3 p-3.5 lg:col-span-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-zinc-500">
              <Sliders className="h-3.5 w-3.5 text-sky-500" />
              <span>{isJa ? 'クイック出力設定' : 'Quick Export'}</span>
            </div>
            <span className="font-mono text-xs text-sky-500">
              {storyboard.dominantFocus.toUpperCase()} FOCUS
            </span>
          </div>

          {/* Core Quick Settings (Resolution, Duration, BGM Track, Narration) */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="flex flex-col gap-1">
              <span className="text-zinc-500">{isJa ? '解像度' : 'Resolution'}</span>
              <select
                data-testid="video-resolution-select"
                value={videoSettings.resolution}
                onChange={(e) =>
                  updateVideoSettings({ resolution: e.target.value as VideoResolutionTier })
                }
                className="lab-inset px-2 py-1.5 font-mono text-xs text-zinc-900 dark:text-white"
              >
                {(['720p', '1080p', '1440p', '4k'] as VideoResolutionTier[]).map((res) => {
                  const supported = !caps || caps.supportedResolutions.includes(res);
                  return (
                    <option key={res} value={res} disabled={!supported}>
                      {res.toUpperCase()}
                      {!supported ? ' (N/A)' : ''}
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-zinc-500">{isJa ? '動画尺' : 'Duration'}</span>
              <select
                data-testid="video-duration-select"
                value={[15, 30, 60].includes(videoSettings.durationSec) ? videoSettings.durationSec : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    updateVideoSettings({ durationSec: Number(e.target.value) });
                  }
                }}
                className="lab-inset px-2 py-1.5 font-mono text-xs text-zinc-900 dark:text-white"
              >
                <option value={15}>15s (Shorts)</option>
                <option value={30}>30s (Default)</option>
                <option value={60}>60s (Full)</option>
                <option value="custom">{videoSettings.durationSec}s (Custom)</option>
              </select>
            </label>
          </div>

          {/* Original AI BGM Track Selector */}
          <label className="flex flex-col gap-1 text-xs">
            <span className="flex items-center gap-1.5 text-zinc-500">
              <Music className="h-3.5 w-3.5 text-violet-400" />
              {isJa ? 'オリジナルBGM (ACE Music)' : 'Original BGM Track'}
            </span>
            <select
              data-testid="video-bgm-select"
              value={videoSettings.enableBgm ? videoSettings.bgmTrack : 'none'}
              onChange={(e) => {
                const v = e.target.value as BgmTrackId;
                updateVideoSettings({
                  bgmTrack: v,
                  enableBgm: v !== 'none',
                });
              }}
              className="lab-inset px-2 py-1.5 text-xs text-zinc-900 dark:text-white"
            >
              {BGM_TRACKS.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {isJa ? tr.labelJa : tr.label}
                </option>
              ))}
            </select>
          </label>

          {/* Studio Narration + Core Audio Toggles */}
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <label
              className={cn(
                'lab-inset col-span-2 flex cursor-pointer items-center justify-between gap-2 px-2.5 py-2',
                videoSettings.enableNarration && 'border-violet-500/60 bg-violet-500/10',
              )}
            >
              <span className="flex items-center gap-1.5 font-medium">
                <Mic className="h-3.5 w-3.5 text-violet-400" />
                {isJa
                  ? '日本語ナレーション（自動ダッキング）'
                  : 'JA Studio Narration (Auto-Ducking)'}
              </span>
              <input
                type="checkbox"
                data-testid="video-narration-toggle"
                checked={videoSettings.enableNarration}
                onChange={(e) => updateVideoSettings({ enableNarration: e.target.checked })}
                className="accent-violet-500"
              />
            </label>
            <label className="lab-inset flex cursor-pointer items-center gap-2 px-2 py-1.5">
              <input
                type="checkbox"
                checked={videoSettings.enableFanAudio}
                onChange={(e) => updateVideoSettings({ enableFanAudio: e.target.checked })}
                className="accent-sky-500"
              />
              <span className="truncate">{isJa ? '疑似ファン音' : 'Fan Acoustics'}</span>
            </label>
            <label className="lab-inset flex cursor-pointer items-center gap-2 px-2 py-1.5">
              <input
                type="checkbox"
                checked={videoSettings.enableSfx}
                onChange={(e) => updateVideoSettings({ enableSfx: e.target.checked })}
                className="accent-sky-500"
              />
              <span className="truncate">{isJa ? 'シネマ効果音' : 'Cinematic SFX'}</span>
            </label>
          </div>

          {/* Collapsible Advanced Settings */}
          <button
            type="button"
            data-testid="video-advanced-toggle"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex items-center justify-between rounded border border-zinc-200/80 px-2.5 py-1.5 text-xs font-semibold text-zinc-600 transition hover:text-zinc-900 dark:border-white/10 dark:text-zinc-300 dark:hover:text-white"
          >
            <span>{isJa ? '詳細設定（FPS・画質・音量バランス）' : 'Advanced Settings (FPS, Mix, Camera)'}</span>
            {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {showAdvanced && (
            <div className="space-y-2.5 rounded-lg border border-zinc-200/70 p-2.5 text-xs dark:border-white/10">
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-zinc-500">FPS</span>
                  <select
                    data-testid="video-fps-select"
                    value={videoSettings.fps}
                    onChange={(e) => updateVideoSettings({ fps: Number(e.target.value) as 30 | 60 })}
                    className="lab-inset px-2 py-1.5 font-mono text-xs text-zinc-900 dark:text-white"
                  >
                    <option value={30}>30 fps</option>
                    <option value={60}>60 fps</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-zinc-500">{isJa ? 'フォーマット' : 'Format'}</span>
                  <select
                    data-testid="video-format-select"
                    value={videoSettings.format}
                    onChange={(e) => updateVideoSettings({ format: e.target.value as VideoFormat })}
                    className="lab-inset px-2 py-1.5 font-mono text-xs text-zinc-900 dark:text-white"
                  >
                    <option value="mp4" disabled={Boolean(caps && !caps.mp4Supported)}>
                      MP4 {caps && !caps.mp4Supported ? '(Unsupported)' : ''}
                    </option>
                    <option value="webm" disabled={Boolean(caps && !caps.webmSupported)}>
                      WebM {caps && !caps.webmSupported ? '(Unsupported)' : ''}
                    </option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-zinc-500">{isJa ? '背景スタイル' : 'Studio'}</span>
                  <select
                    value={videoSettings.background}
                    onChange={(e) =>
                      updateVideoSettings({ background: e.target.value as VideoBackgroundStyle })
                    }
                    className="lab-inset px-2 py-1.5 text-xs text-zinc-900 dark:text-white"
                  >
                    <option value="obsidian_studio">Obsidian Studio</option>
                    <option value="graphite_lab">Graphite Lab</option>
                    <option value="silver_gallery">Silver Gallery</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-zinc-500">{isJa ? 'カメラ演出' : 'Camera'}</span>
                  <select
                    value={videoSettings.cameraMotion}
                    onChange={(e) =>
                      updateVideoSettings({ cameraMotion: e.target.value as VideoCameraMotion })
                    }
                    className="lab-inset px-2 py-1.5 text-xs text-zinc-900 dark:text-white"
                  >
                    <option value="dynamic">Dynamic Director</option>
                    <option value="subtle">Subtle Drift</option>
                    <option value="static">Static Frame</option>
                  </select>
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="flex flex-col gap-0.5">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{isJa ? 'カスタム秒数' : 'Custom Length'}</span>
                    <span className="font-mono font-bold">{videoSettings.durationSec}s</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={90}
                    step={1}
                    value={videoSettings.durationSec}
                    onChange={(e) => updateVideoSettings({ durationSec: Number(e.target.value) })}
                    className="accent-violet-500"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{isJa ? 'ビットレート' : 'Bitrate'}</span>
                    <span className="font-mono font-bold">{videoSettings.bitrateMbps} Mbps</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={24}
                    step={1}
                    value={videoSettings.bitrateMbps}
                    onChange={(e) => updateVideoSettings({ bitrateMbps: Number(e.target.value) })}
                    className="accent-sky-500"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{isJa ? 'BGM 音量' : 'BGM Mix'}</span>
                    <span className="font-mono">{Math.round(videoSettings.bgmVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.8}
                    step={0.05}
                    value={videoSettings.bgmVolume}
                    onChange={(e) => updateVideoSettings({ bgmVolume: Number(e.target.value) })}
                    className="accent-violet-500"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['showCaptions', isJa ? 'テロップ' : 'Captions'],
                    ['showThermalMetrics', isJa ? '熱/ファン' : 'Thermal/Fan'],
                    ['showPowerMetrics', isJa ? '消費電力' : 'Power Watts'],
                    ['showWatermark', isJa ? 'ロゴ表記' : 'Brand Logo'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="lab-inset flex cursor-pointer items-center gap-1.5 px-2 py-1"
                  >
                    <input
                      type="checkbox"
                      checked={videoSettings[key]}
                      onChange={(e) => updateVideoSettings({ [key]: e.target.checked })}
                      className="accent-violet-500"
                    />
                    <span className="truncate">{label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Scientific Honesty Disclosure Reminder */}
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/8 p-2.5 text-xs leading-relaxed text-sky-700 dark:text-sky-200">
            <Cpu className="mb-1 inline h-3.5 w-3.5" />{' '}
            {isJa
              ? '生成動画には「SIMULATED PERFORMANCE・実機計測ではない旨・構成・時間倍率・データ更新日」が自動刻印されます。'
              : 'Exported video automatically embeds SIMULATED PERFORMANCE, hardware configs, model/quant, uniform time-scale & data version.'}
          </div>

          {exportError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-500">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{exportError}</span>
            </div>
          )}

          {/* Render Progress & Export / Cancel Button */}
          {exportProgress && isRendering && (
            <div data-testid="video-render-progress" className="lab-inset space-y-1.5 p-3 font-mono text-xs">
              <div className="flex justify-between font-bold text-violet-500">
                <span>{exportProgress.progressPct.toFixed(0)}%</span>
                <span>
                  {exportProgress.currentFrame} / {exportProgress.totalFrames} f
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded bg-zinc-300 dark:bg-zinc-800">
                <div
                  style={{ width: `${exportProgress.progressPct}%` }}
                  className="h-full bg-violet-500 transition-all duration-150"
                />
              </div>
              <div className="flex justify-between text-zinc-500">
                <span>{exportProgress.elapsedSec.toFixed(1)}s</span>
                <span>
                  {exportProgress.etaSec !== null ? `ETA ${exportProgress.etaSec.toFixed(1)}s` : '…'}
                </span>
              </div>
              <div className="truncate text-zinc-400">{exportProgress.message}</div>
            </div>
          )}

          <div className="mt-auto flex gap-2">
            {isRendering ? (
              <button
                type="button"
                data-testid="video-cancel-btn"
                onClick={handleCancelExport}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-500"
              >
                <X className="h-4 w-4" />
                {isJa ? 'レンダリングを中止' : 'Cancel Render'}
              </button>
            ) : (
              <button
                type="button"
                data-testid="video-export-btn"
                disabled={!canExportAny}
                onClick={handleStartExport}
                className="flex flex-1 items-center justify-center gap-2 rounded-md bg-violet-600 px-4 py-2.5 text-xs font-extrabold tracking-wide text-white uppercase shadow hover:bg-violet-500 disabled:opacity-45"
              >
                <Film className="h-4 w-4" />
                {isJa
                  ? `${videoSettings.format.toUpperCase()} をレンダリング出力`
                  : `Render & Export ${videoSettings.format.toUpperCase()}`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
