import { useState } from 'react';
import type { RecommendationResult, WorkloadSimulationResult } from '@/types';
import { buildMacConfigId } from '@/engine';
import { TRANSLATIONS } from '@/i18n/translations';
import { useLabStore } from '@/stores/useLabStore';
import { ConfidenceBadge, StatusBadge } from '@/components/common/Badges';
import {
  formatDuration,
  formatGiB,
  formatPrice,
  formatPriceDelta,
  formatRange,
} from '@/utils/formatters';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Fan,
  GitCompare,
  HardDrive,
  Info,
  Zap,
} from 'lucide-react';
import { cn } from '@/utils/cn';

interface Props {
  simulation: WorkloadSimulationResult;
  recommendedBaseline: RecommendationResult | null;
}

export function SimulationInspector({ simulation, recommendedBaseline }: Props) {
  const locale = useLabStore((s) => s.locale);
  const currency = useLabStore((s) => s.currency);
  const compareConfigs = useLabStore((s) => s.compareConfigs);
  const addToCompare = useLabStore((s) => s.addToCompare);
  const setShowMethodologyModal = useLabStore((s) => s.setShowMethodologyModal);

  const [expandedModelId, setExpandedModelId] = useState<string | null>(null);
  const t = TRANSLATIONS[locale];

  const { config, memory, soc, macFamily, models, mode } = simulation;
  const usedPct = Math.min(100, (memory.totalAllocatedGiB / Math.max(1, memory.physicalMemoryGiB)) * 100);
  const gpuPct = Math.min(100, (memory.gpuWorkingSetLimitGiB / Math.max(1, memory.physicalMemoryGiB)) * 100);

  const priceDeltaUsd =
    recommendedBaseline &&
    config.priceUsd !== null &&
    recommendedBaseline.config.priceUsd !== null
      ? config.priceUsd - recommendedBaseline.config.priceUsd
      : null;
  const priceDeltaJpy =
    recommendedBaseline &&
    config.priceJpy !== null &&
    recommendedBaseline.config.priceJpy !== null
      ? config.priceJpy - recommendedBaseline.config.priceJpy
      : null;

  const isInCompare = compareConfigs.some(
    (c) => buildMacConfigId(c.macFamilyId, c.socId, c.memoryGiB, c.storageGB) === config.id,
  );

  return (
    <aside
      aria-label="Simulation Inspector"
      className="flex h-full flex-col gap-3 overflow-y-auto pl-0.5"
    >
      {/* Hero Summary Card */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {t.inspector.purchasePrice}
            </div>
            <div
              data-testid="inspector-price"
              className="mt-0.5 font-mono text-3xl font-bold tracking-tight text-zinc-900 tabular-nums dark:text-white"
            >
              {formatPrice(config.priceUsd, config.priceJpy, currency, locale)}
            </div>
            {priceDeltaUsd !== null && priceDeltaUsd !== 0 && (
              <div className="mt-0.5 font-mono text-xs text-zinc-500">
                {t.inspector.priceDelta}:{' '}
                <span className={priceDeltaUsd > 0 ? 'text-amber-500' : 'text-emerald-500'}>
                  {formatPriceDelta(priceDeltaUsd, priceDeltaJpy, currency)}
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <StatusBadge
              status={simulation.overallStatus}
              locale={locale}
              data-testid="overall-status-badge"
            />
            <ConfidenceBadge confidence={simulation.overallConfidence} locale={locale} />
          </div>
        </div>

        {/* Memory Utilization Bar */}
        <div className="mt-3.5">
          <div className="mb-1 flex items-baseline justify-between text-xs">
            <span className="font-medium text-zinc-600 dark:text-zinc-300">
              {t.inspector.totalMemory}
            </span>
            <span className="font-mono font-semibold tabular-nums">
              {formatGiB(memory.totalAllocatedGiB)} / {memory.physicalMemoryGiB} GiB
            </span>
          </div>
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div
              style={{ width: `${usedPct}%` }}
              className={cn(
                'h-full rounded-full transition-all duration-300',
                memory.shortfallGiB > 0
                  ? 'bg-gradient-to-r from-rose-600 to-rose-400'
                  : simulation.overallStatus === 'tight'
                    ? 'bg-gradient-to-r from-amber-500 to-amber-400'
                    : 'bg-gradient-to-r from-blue-600 via-cyan-500 to-violet-500',
              )}
            />
            <div
              style={{ left: `${gpuPct}%` }}
              title={`${t.inspector.gpuLimit}: ${memory.gpuWorkingSetLimitGiB.toFixed(1)} GiB`}
              className="absolute top-0 bottom-0 w-0.5 bg-sky-300 shadow-[0_0_6px_#38BDF8]"
            />
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs">
            <div className="rounded-lg bg-zinc-100/80 p-2 dark:bg-white/[0.03]">
              <div className="text-xs text-zinc-500">
                {memory.shortfallGiB > 0 ? t.inspector.shortfall : t.inspector.memoryHeadroom}
              </div>
              <div
                className={cn(
                  'mt-0.5 text-sm font-bold tabular-nums',
                  memory.shortfallGiB > 0
                    ? 'text-rose-500'
                    : memory.freeMemoryGiB < 6
                      ? 'text-amber-500'
                      : 'text-emerald-500',
                )}
              >
                {memory.shortfallGiB > 0
                  ? `-${formatGiB(memory.shortfallGiB)}`
                  : `+${formatGiB(memory.freeMemoryGiB)}`}
              </div>
            </div>
            <div className="rounded-lg bg-zinc-100/80 p-2 dark:bg-white/[0.03]">
              <div className="text-xs text-zinc-500">{t.inspector.gpuLimit}</div>
              <div className="mt-0.5 text-sm font-bold text-sky-600 tabular-nums dark:text-sky-400">
                {formatGiB(memory.gpuWorkingSetLimitGiB)}
              </div>
            </div>
          </div>
        </div>

        {/* Key Hardware Telemetry Strip */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-2.5 font-mono text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
          <div className="flex items-center gap-1 whitespace-nowrap">
            <Zap className="h-3.5 w-3.5 text-cyan-500" />
            <span>{soc.memoryBandwidthGBs} GB/s</span>
          </div>
          <div className="flex items-center gap-1 whitespace-nowrap">
            <Fan className="h-3.5 w-3.5 shrink-0 text-blue-500" />
            <span>
              {locale === 'ja'
                ? macFamily.cooling === 'fanless'
                  ? 'ファンレス'
                  : macFamily.cooling === 'single-fan'
                    ? '1ファン'
                    : macFamily.cooling === 'dual-fan'
                      ? '2ファン'
                      : 'アクティブ冷却'
                : macFamily.cooling === 'fanless'
                  ? 'Fanless'
                  : macFamily.cooling === 'single-fan'
                    ? '1-Fan'
                    : macFamily.cooling === 'dual-fan'
                      ? 'Dual Fan'
                      : 'Active'}
            </span>
          </div>
          <div className="flex items-center gap-1 whitespace-nowrap">
            <HardDrive className="h-3.5 w-3.5 text-violet-500" />
            <span>{memory.storageRequiredGB.toFixed(0)} GB</span>
          </div>
        </div>

        {/* Primary Bottleneck */}
        <div className="mt-2.5 flex items-center justify-between rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-white/[0.02]">
          <span className="text-zinc-500 dark:text-zinc-400">{t.inspector.bottleneck}</span>
          <span className="font-medium text-zinc-800 dark:text-zinc-100">
            {locale === 'ja' ? simulation.primaryBottleneckJa : simulation.primaryBottleneck}
          </span>
        </div>

        {/* Actions */}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            data-testid="add-to-compare-btn"
            onClick={() =>
              addToCompare({
                macFamilyId: config.macFamilyId,
                socId: config.socId,
                memoryGiB: config.memoryGiB,
                storageGB: config.storageGB,
              })
            }
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition',
              isInCompare
                ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-blue-600 text-white hover:bg-blue-500',
            )}
          >
            {isInCompare ? <Check className="h-3.5 w-3.5" /> : <GitCompare className="h-3.5 w-3.5" />}
            {isInCompare ? t.inspector.inCompare : t.inspector.addToCompare}
          </button>
          <button
            type="button"
            onClick={() => setShowMethodologyModal(true)}
            title={t.inspector.methodologyBtn}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-300/70 px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/5"
          >
            <BookOpen className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Warnings Banner */}
      {simulation.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-3 text-xs text-amber-800 dark:text-amber-200">
          <div className="mb-1 flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{t.inspector.caveats}</span>
          </div>
          <ul className="space-y-1 text-xs leading-relaxed">
            {(locale === 'ja' ? simulation.warningsJa : simulation.warnings).map((w, idx) => (
              <li key={idx}>• {w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Per-Model Predictions */}
      <div className="surface-card rounded-2xl p-4">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {t.inspector.modelPredictions}
          </h2>
          {simulation.totalWorkloadSec && (
            <span className="whitespace-nowrap font-mono text-xs font-semibold text-cyan-600 dark:text-cyan-400">
              {locale === 'ja' ? '合計' : 'Total'}: {formatRange(simulation.totalWorkloadSec, 's')}
            </span>
          )}
        </div>
        <p className="mb-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          {t.inspector.predictedRangeLabel}
        </p>

        <div className="space-y-2">
          {models.map((m) => {
            const perf = m.performance;
            const isExpanded = expandedModelId === m.instanceId;
            return (
              <div
                key={m.instanceId}
                data-testid={`result-model-${m.modelId}`}
                className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-white/10 dark:bg-white/[0.025]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: m.color }}
                      />
                      <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {m.modelName}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={m.status} locale={locale} compact />
                      <ConfidenceBadge confidence={perf.confidence} locale={locale} />
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-xs text-zinc-500">
                      {locale === 'ja' ? perf.primaryMetricLabelJa : perf.primaryMetricLabel}
                    </div>
                    <div className="text-sm font-bold text-zinc-900 tabular-nums dark:text-white">
                      {perf.primaryMetricValue
                        ? formatRange(perf.primaryMetricValue, perf.primaryMetricUnit)
                        : locale === 'ja'
                          ? '推定不能'
                          : 'Unknown'}
                    </div>
                  </div>
                </div>

                {/* Category-Specific Secondary Telemetry Rows (Clean 1-Col Key-Value Alignment) */}
                <div className="mt-2.5 flex flex-col gap-1 border-t border-zinc-200/70 pt-2 font-mono text-xs dark:border-white/10">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-zinc-500">VRAM / RAM</span>
                    <span className="font-semibold whitespace-nowrap">{formatGiB(m.memory.totalModelGiB)}</span>
                  </div>

                  {perf.prefillTokSec && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Prefill</span>
                      <span className="whitespace-nowrap">{formatRange(perf.prefillTokSec, 'tok/s', 0)}</span>
                    </div>
                  )}
                  {perf.ttftSec && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">TTFT</span>
                      <span className="whitespace-nowrap">{formatRange(perf.ttftSec, 's')}</span>
                    </div>
                  )}
                  {perf.modelLoadSec && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Load</span>
                      <span className="whitespace-nowrap">{formatRange(perf.modelLoadSec, 's')}</span>
                    </div>
                  )}
                  {perf.maxPracticalContext !== undefined && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Max Ctx</span>
                      <span className="whitespace-nowrap">{perf.maxPracticalContext.toLocaleString()}</span>
                    </div>
                  )}
                  {perf.imagesPerHour && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Rate</span>
                      <span className="whitespace-nowrap">{formatRange(perf.imagesPerHour, 'img/h', 0)}</span>
                    </div>
                  )}
                  {perf.maxPracticalResolution && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Max Res</span>
                      <span className="whitespace-nowrap">{perf.maxPracticalResolution}</span>
                    </div>
                  )}
                  {perf.videoFrames !== undefined && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Frames</span>
                      <span className="whitespace-nowrap">
                        {perf.videoFrames} (max {perf.maxPracticalFrames ?? '—'})
                      </span>
                    </div>
                  )}
                  {perf.maxPracticalVideoRes && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Max Res</span>
                      <span className="whitespace-nowrap">{perf.maxPracticalVideoRes}</span>
                    </div>
                  )}
                  {perf.musicGenSec && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Gen Time</span>
                      <span className="whitespace-nowrap">{formatRange(perf.musicGenSec, 's')}</span>
                    </div>
                  )}
                  {perf.maxPracticalMusicSec !== undefined && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Max Len</span>
                      <span className="whitespace-nowrap">{perf.maxPracticalMusicSec}s</span>
                    </div>
                  )}
                  {perf.audioProcessSec && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Time</span>
                      <span className="whitespace-nowrap">{formatRange(perf.audioProcessSec, 's')}</span>
                    </div>
                  )}
                  {perf.streamingSupport && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Stream</span>
                      <span className="whitespace-nowrap text-emerald-500">{perf.streamingSupport}</span>
                    </div>
                  )}
                  {perf.embedTotalSec && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-zinc-500">Batch</span>
                      <span className="whitespace-nowrap">{formatRange(perf.embedTotalSec, 's')}</span>
                    </div>
                  )}
                </div>

                {/* Expandable Calculation Notes & Memory Breakdown */}
                <button
                  type="button"
                  onClick={() => setExpandedModelId(isExpanded ? null : m.instanceId)}
                  className="mt-1.5 flex w-full items-center justify-between text-xs font-medium text-blue-500 hover:underline"
                >
                  <span className="flex items-center gap-1">
                    <Info className="h-3 w-3" />
                    {locale === 'ja' ? '計算根拠・メモリ詳細' : 'Calculation trace & memory detail'}
                  </span>
                  {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>

                {isExpanded && (
                  <div className="mt-2 space-y-1.5 border-t border-zinc-200/70 pt-2 text-xs text-zinc-600 dark:border-white/10 dark:text-zinc-300">
                    <div className="grid grid-cols-2 gap-1 font-mono text-xs">
                      <span>Weights: {formatGiB(m.memory.modelWeightsGiB)}</span>
                      <span>KV Cache: {formatGiB(m.memory.kvCacheGiB)}</span>
                      <span>Activations: {formatGiB(m.memory.activationsGiB)}</span>
                      <span>Tensors: {formatGiB(m.memory.intermediateTensorsGiB)}</span>
                      <span>Runtime: {formatGiB(m.memory.runtimeOverheadGiB)}</span>
                      <span>Metal: {formatGiB(m.memory.metalBuffersGiB)}</span>
                    </div>
                    <ul className="space-y-0.5 leading-relaxed">
                      {(locale === 'ja' ? perf.calculationNotesJa : perf.calculationNotes).map(
                        (note, idx) => (
                          <li key={idx}>• {note}</li>
                        ),
                      )}
                    </ul>
                    {perf.benchmarkSourceUrl && (
                      <a
                        href={perf.benchmarkSourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block text-blue-500 underline"
                      >
                        {locale === 'ja' ? 'ベンチマーク出典を確認 ↗' : 'Verify benchmark source ↗'}
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Pipeline Stage Timeline */}
      {mode === 'pipeline' && simulation.pipelineTimeline.length > 0 && (
        <div className="surface-card rounded-2xl p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            <Cpu className="h-3.5 w-3.5" />
            <span>{t.inspector.pipelineTitle}</span>
          </div>
          <div className="space-y-1.5">
            {simulation.pipelineTimeline.map((step) => (
              <div
                key={step.instanceId}
                className="flex items-center justify-between rounded-lg border border-zinc-200/70 px-2.5 py-1.5 font-mono text-xs dark:border-white/10"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-zinc-800 dark:text-zinc-100">
                    {step.stepIndex + 1}. {step.modelName}
                  </div>
                  <div className="text-zinc-500">
                    Peak: {step.totalAllocatedGiB.toFixed(1)} GiB · Load: {formatDuration(step.loadPenaltySec)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-semibold text-cyan-500">
                    {step.stageDurationSec ? formatDuration(step.stageDurationSec.mid) : '—'}
                  </div>
                  <div className="text-xs text-zinc-400">
                    {step.keepLoadedAfterStep ? 'KEEP' : 'UNLOAD'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommendation Rationale */}
      {recommendedBaseline && (
        <div className="surface-card rounded-2xl p-4">
          <div className="mb-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100">
            {t.inspector.rationale} ({t.profiles[recommendedBaseline.profile]})
          </div>
          <ul className="space-y-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
            {(locale === 'ja' ? recommendedBaseline.rationaleJa : recommendedBaseline.rationale).map(
              (line, idx) => (
                <li key={idx}>• {line}</li>
              ),
            )}
          </ul>
          {recommendedBaseline.caveats.length > 0 && (
            <ul className="mt-2 space-y-1 border-t border-zinc-200/70 pt-2 text-xs text-amber-600 dark:border-white/10 dark:text-amber-300">
              {(locale === 'ja' ? recommendedBaseline.caveatsJa : recommendedBaseline.caveats).map(
                (c, idx) => (
                  <li key={idx}>⚠ {c}</li>
                ),
              )}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}
