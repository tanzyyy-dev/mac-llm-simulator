import type { Currency, LandscapePoint, Locale, WorkloadSimulationResult, WorkspaceView } from '@/types';
import { Cpu, Fan, HardDrive, Layers, Monitor, Zap } from 'lucide-react';
import { ParetoScatter2DChart } from '@/charts/TelemetryCharts';

interface Props {
  view: Exclude<WorkspaceView, 'charts2d'>;
  simulation: WorkloadSimulationResult;
  landscape: LandscapePoint[];
  onSelectLandscapeConfig: (point: LandscapePoint) => void;
  exploded: boolean;
  currency: Currency;
  locale: Locale;
  theme: 'dark' | 'light';
}

export function Fallback2DWorkspace({
  view,
  simulation,
  landscape,
  onSelectLandscapeConfig,
  exploded,
  currency,
  locale,
  theme,
}: Props) {
  const { memory, soc, macFamily, models, mode } = simulation;
  const phys = Math.max(1, memory.physicalMemoryGiB);
  const usedPct = Math.min(100, (memory.totalAllocatedGiB / phys) * 100);
  const gpuLimitPct = Math.min(100, (memory.gpuWorkingSetLimitGiB / phys) * 100);

  if (view === 'landscape3d') {
    return (
      <div className="flex h-full w-full flex-col p-3">
        <div className="mb-1 flex items-center justify-between text-xs text-zinc-400">
          <span>{locale === 'ja' ? '2D Pareto 性能ランドスケープ（クリックで構成選択）' : '2D Pareto Performance Landscape (Click node to select)'}</span>
        </div>
        <div className="flex-1">
          <ParetoScatter2DChart
            landscape={landscape}
            selectedConfigId={simulation.config.id}
            onSelectConfig={onSelectLandscapeConfig}
            currency={currency}
            locale={locale}
            theme={theme}
          />
        </div>
      </div>
    );
  }

  if (view === 'memory3d') {
    const segments = [
      { label: locale === 'ja' ? 'OS + 常駐アプリ' : 'OS + Apps', val: memory.osMemoryGiB + memory.residentAppsGiB, color: '#475569' },
      { label: locale === 'ja' ? '安全マージン' : 'Safety Margin', val: memory.safetyMarginGiB, color: '#334155' },
      { label: locale === 'ja' ? 'ランタイム + Metal' : 'Runtime + Metal', val: memory.runtimeOverheadGiB + memory.metalBuffersGiB, color: '#0284C7' },
      { label: locale === 'ja' ? 'モデルウェイト' : 'Model Weights', val: memory.modelWeightsGiB, color: '#3B82F6' },
      { label: locale === 'ja' ? 'KVキャッシュ' : 'KV Cache', val: memory.kvCacheGiB, color: '#22D3EE' },
      { label: locale === 'ja' ? 'アクティベーション' : 'Activations', val: memory.activationsGiB + memory.intermediateTensorsGiB, color: '#8B5CF6' },
    ].filter((s) => s.val > 0.05);

    return (
      <div className="flex h-full w-full flex-col justify-center gap-4 p-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-cyan-400">
              {locale === 'ja' ? 'ユニファイドメモリ空間（2D精密ビュー）' : 'Unified Memory Map (2D Schematic)'}
            </div>
            <div className="mt-0.5 font-mono text-lg font-semibold">
              {memory.totalAllocatedGiB.toFixed(1)} / {memory.physicalMemoryGiB} GiB
              {memory.shortfallGiB > 0 && (
                <span className="ml-2 rounded bg-rose-500/20 px-2 py-0.5 text-xs text-rose-400">
                  +{memory.shortfallGiB.toFixed(1)} GiB {locale === 'ja' ? '不足' : 'shortfall'}
                </span>
              )}
            </div>
          </div>
          <div className="text-right font-mono text-xs text-zinc-400">
            Metal GPU Limit: <span className="text-sky-400">{memory.gpuWorkingSetLimitGiB.toFixed(1)} GiB</span>
          </div>
        </div>

        <div className="relative h-14 w-full overflow-hidden rounded-xl border border-zinc-700/60 bg-zinc-900/60 p-1">
          <div className="flex h-full w-full overflow-hidden rounded-lg">
            {segments.map((seg) => (
              <div
                key={seg.label}
                style={{
                  width: `${Math.min(100, (seg.val / Math.max(phys, memory.totalAllocatedGiB)) * 100)}%`,
                  backgroundColor: seg.color,
                }}
                title={`${seg.label}: ${seg.val.toFixed(1)} GiB`}
                className="h-full border-r border-black/30 transition-all duration-300"
              />
            ))}
          </div>
          {/* Metal GPU Limit Vertical Marker */}
          <div
            style={{ left: `${gpuLimitPct}%` }}
            className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-sky-400 shadow-[0_0_8px_#38BDF8]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {segments.map((seg) => (
            <div key={seg.label} className="flex items-center justify-between rounded-lg border border-white/8 bg-white/[0.02] px-2.5 py-1.5 text-xs">
              <span className="flex items-center gap-1.5 truncate">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                <span className="truncate">{seg.label}</span>
              </span>
              <span className="font-mono font-medium">{seg.val.toFixed(1)} GiB</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (view === 'flow3d') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-5">
        <div className="text-xs font-mono uppercase tracking-wider text-cyan-400">
          {locale === 'ja' ? `概念的推論データフロー (${mode})` : `Conceptual Inference Flow (${mode})`}
        </div>
        <div className="grid w-full max-w-xl grid-cols-3 items-center gap-3">
          <div className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 p-3 text-center">
            <HardDrive className="mx-auto mb-1.5 h-6 w-6 text-zinc-400" />
            <div className="text-xs font-semibold">NVMe SSD</div>
            <div className="font-mono text-[11px] text-zinc-400">
              {memory.storageRequiredGB.toFixed(1)} GB
            </div>
          </div>
          <div className="rounded-xl border border-cyan-500/40 bg-cyan-950/20 p-3 text-center">
            <Layers className="mx-auto mb-1.5 h-6 w-6 text-cyan-400" />
            <div className="text-xs font-semibold">{locale === 'ja' ? 'ユニファイドメモリ' : 'Unified Memory'}</div>
            <div className="font-mono text-[11px] text-cyan-300">
              {usedPct.toFixed(0)}% ({memory.totalAllocatedGiB.toFixed(1)} GiB)
            </div>
          </div>
          <div className="rounded-xl border border-blue-500/40 bg-blue-950/20 p-3 text-center">
            <Cpu className="mx-auto mb-1.5 h-6 w-6 text-blue-400" />
            <div className="text-xs font-semibold">{soc.shortName}</div>
            <div className="font-mono text-[11px] text-blue-300">{soc.memoryBandwidthGBs} GB/s</div>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {models.map((m, i) => (
            <span
              key={m.instanceId}
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-900/70 px-2.5 py-1 font-mono text-[11px]"
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color }} />
              {mode === 'pipeline' ? `${i + 1}. ` : ''}
              {m.modelName}
            </span>
          ))}
        </div>
      </div>
    );
  }

  // Mac 2D Schematic Hardware Card
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-5">
      <div className="relative flex w-full max-w-md flex-col items-center rounded-2xl border border-zinc-700/50 bg-gradient-to-b from-zinc-800/40 to-zinc-950/60 p-6 shadow-inner">
        <Monitor className="h-14 w-14 text-zinc-300" strokeWidth={1.2} />
        <div className="mt-3 text-center text-base font-semibold">
          {locale === 'ja' ? macFamily.nameJa : macFamily.name}
        </div>
        <div className="mt-1 font-mono text-xs text-blue-400">
          {soc.name} · {simulation.config.memoryGiB} GB · {soc.memoryBandwidthGBs} GB/s
        </div>
        {exploded && (
          <div className="mt-4 grid w-full grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center font-mono text-[11px]">
            <div className="rounded-lg bg-white/[0.03] p-2">
              <Cpu className="mx-auto mb-1 h-4 w-4 text-blue-400" />
              <div>{soc.gpuCores}c GPU</div>
            </div>
            <div className="rounded-lg bg-white/[0.03] p-2">
              <Zap className="mx-auto mb-1 h-4 w-4 text-cyan-400" />
              <div>{soc.memoryBandwidthGBs} GB/s</div>
            </div>
            <div className="rounded-lg bg-white/[0.03] p-2">
              <Fan className="mx-auto mb-1 h-4 w-4 text-violet-400" />
              <div>{macFamily.hasFan ? macFamily.cooling : 'Fanless'}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
