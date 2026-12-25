import { lazy, Suspense, useState } from 'react';
import type {
  Currency,
  LandscapePoint,
  Locale,
  WorkloadSimulationResult,
  WorkspaceView,
} from '@/types';
import { TRANSLATIONS } from '@/i18n/translations';
import { useLabStore } from '@/stores/useLabStore';
import { useDocumentVisible, useReducedMotion } from '@/hooks/useEnvironment';
import { Fallback2DWorkspace } from '@/scene/Fallback2DWorkspace';
import { MemoryBreakdownChart, ParetoScatter2DChart } from '@/charts/TelemetryCharts';
import { ConfidenceBadge, StatusBadge } from '@/components/common/Badges';
import { formatDuration, formatGiB, formatRange } from '@/utils/formatters';
import {
  Activity,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Cpu,
  ExternalLink,
  Layers,
  ScatterChart as ScatterIcon,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const SiliconWorkspace3D = lazy(() => import('@/scene/SiliconWorkspace3D'));

type DetailTab = 'memory3d' | 'flow3d' | 'landscape3d' | 'models' | 'charts2d';

interface Props {
  simulation: WorkloadSimulationResult;
  landscape: LandscapePoint[];
  onSelectLandscapeConfig: (point: LandscapePoint) => void;
  webglSupported: boolean;
  currency: Currency;
  locale: Locale;
  theme: 'dark' | 'light';
}

export function StandardAnalyticsSection({
  simulation,
  landscape,
  onSelectLandscapeConfig,
  webglSupported,
  currency,
  locale,
  theme,
}: Props) {
  const force2D = useLabStore((s) => s.force2D);
  const setForce2D = useLabStore((s) => s.setForce2D);
  const setShowMethodologyModal = useLabStore((s) => s.setShowMethodologyModal);
  const setShowSourcesModal = useLabStore((s) => s.setShowSourcesModal);

  const reducedMotion = useReducedMotion();
  const documentVisible = useDocumentVisible();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<DetailTab>('memory3d');
  const [webglFailed, setWebglFailed] = useState(false);
  const [metricScope, setMetricScope] = useState<string | 'overall'>('overall');

  const t = TRANSLATIONS[locale];
  const use3D = webglSupported && !force2D && !webglFailed;

  const tabs: Array<{ id: DetailTab; label: string; icon: typeof Layers }> = [
    { id: 'memory3d', label: locale === 'ja' ? '3Dメモリ空間' : '3D Memory Space', icon: Layers },
    { id: 'flow3d', label: locale === 'ja' ? '推論フロー' : 'Inference Flow', icon: Activity },
    { id: 'landscape3d', label: locale === 'ja' ? '性能ランドスケープ' : 'Pareto Landscape', icon: ScatterIcon },
    { id: 'models', label: locale === 'ja' ? 'モデル別詳細・根拠' : 'Per-Model Details', icon: Cpu },
    { id: 'charts2d', label: locale === 'ja' ? '2D分析チャート' : '2D Charts', icon: BarChart3 },
  ];

  return (
    <section aria-label="Detailed Analysis" className="space-y-6">
      <div className="surface-card overflow-hidden rounded-3xl">
        <button
          type="button"
          data-testid="toggle-detailed-analysis"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-4 px-6 py-6 text-left sm:px-8"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
              {locale === 'ja' ? 'Step 7 · 詳細分析' : 'Step 7 · Deep Dive'}
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl dark:text-white">
              {locale === 'ja'
                ? '詳細分析・3Dビジュアライザーを展開する'
                : 'Explore Detailed 3D Analysis & Telemetry'}
            </h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {locale === 'ja'
                ? '立体メモリ空間・推論データフロー・Pareto性能マップ・モデル別の詳細な計算根拠を確認できます。'
                : 'Inspect volumetric unified memory, conceptual inference flow, 3D Pareto frontier, and per-model calculation traces.'}
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-200">
            {open ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </span>
        </button>

        {open && (
          <div className="border-t border-zinc-200/70 px-6 pb-8 pt-6 sm:px-8 dark:border-white/10">
            {/* Tab Bar */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {tabs.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`detail-tab-${item.id}`}
                      onClick={() => setTab(item.id)}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition',
                        active
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-white/8 dark:text-zinc-200 dark:hover:bg-white/15',
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {tab === 'landscape3d' && simulation.models.length > 0 && (
                  <select
                    value={metricScope}
                    onChange={(e) => setMetricScope(e.target.value)}
                    aria-label="Landscape metric scope"
                    className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-900 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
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

                {tab !== 'models' && tab !== 'charts2d' && (
                  <button
                    type="button"
                    onClick={() => setForce2D(!force2D)}
                    className="rounded-full bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-white/10 dark:text-zinc-200"
                  >
                    {force2D || !webglSupported ? t.nav.enable3D : t.nav.force2D}
                  </button>
                )}
              </div>
            </div>

            {/* 3D Analytical Scenes */}
            {(tab === 'memory3d' || tab === 'flow3d' || tab === 'landscape3d') && (
              <div className="space-y-4">
                <div className="relative h-[420px] w-full overflow-hidden rounded-2xl bg-[#0B0F17] dark:bg-[#0B0F17]">
                  {use3D ? (
                    <Suspense
                      fallback={
                        <div className="flex h-full items-center justify-center text-sm text-zinc-400">
                          Loading 3D Visualizer…
                        </div>
                      }
                    >
                      <SiliconWorkspace3D
                        view={tab as Exclude<WorkspaceView, 'charts2d'>}
                        simulation={simulation}
                        landscape={landscape}
                        onSelectLandscapeConfig={onSelectLandscapeConfig}
                        exploded={false}
                        reducedMotion={reducedMotion}
                        documentVisible={documentVisible}
                        theme={theme}
                        locale={locale}
                        currency={currency}
                        metricScopeModelId={metricScope}
                        onWebGLError={() => setWebglFailed(true)}
                      />
                    </Suspense>
                  ) : (
                    <Fallback2DWorkspace
                      view={tab as Exclude<WorkspaceView, 'charts2d'>}
                      simulation={simulation}
                      landscape={landscape}
                      onSelectLandscapeConfig={onSelectLandscapeConfig}
                      exploded={false}
                      currency={currency}
                      locale={locale}
                      theme={theme}
                    />
                  )}
                  {tab === 'flow3d' && (
                    <div className="pointer-events-none absolute right-4 bottom-4 rounded-full bg-zinc-950/85 px-3 py-1 text-xs text-cyan-200 backdrop-blur">
                      {t.configurator.conceptualFlowBadge}
                    </div>
                  )}
                </div>

                {tab === 'memory3d' && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="surface-soft rounded-2xl p-4">
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {locale === 'ja' ? 'モデルウェイト' : 'Model Weights'}
                      </div>
                      <div className="mt-1 font-mono text-lg font-semibold tabular-nums">
                        {formatGiB(simulation.memory.modelWeightsGiB)}
                      </div>
                    </div>
                    <div className="surface-soft rounded-2xl p-4">
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">KV Cache</div>
                      <div className="mt-1 font-mono text-lg font-semibold tabular-nums">
                        {formatGiB(simulation.memory.kvCacheGiB)}
                      </div>
                    </div>
                    <div className="surface-soft rounded-2xl p-4">
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {locale === 'ja' ? 'Metal GPU上限' : 'Metal GPU Limit'}
                      </div>
                      <div className="mt-1 font-mono text-lg font-semibold text-sky-600 tabular-nums dark:text-sky-400">
                        {formatGiB(simulation.memory.gpuWorkingSetLimitGiB)}
                      </div>
                    </div>
                    <div className="surface-soft rounded-2xl p-4">
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {locale === 'ja' ? 'OS + 常駐アプリ' : 'OS + Apps'}
                      </div>
                      <div className="mt-1 font-mono text-lg font-semibold tabular-nums">
                        {formatGiB(simulation.memory.osMemoryGiB + simulation.memory.residentAppsGiB)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Per-Model Detailed Cards */}
            {tab === 'models' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {simulation.models.map((m) => {
                    const p = m.performance;
                    return (
                      <div key={m.instanceId} className="surface-soft rounded-2xl p-5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                className="h-3 w-3 rounded-full"
                                style={{ backgroundColor: m.color }}
                              />
                              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                                {m.modelName}
                              </h3>
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                              <StatusBadge status={m.status} locale={locale} />
                              <ConfidenceBadge confidence={p.confidence} locale={locale} />
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">
                              {locale === 'ja' ? p.primaryMetricLabelJa : p.primaryMetricLabel}
                            </div>
                            <div className="mt-0.5 font-mono text-2xl font-bold text-zinc-900 tabular-nums dark:text-white">
                              {p.primaryMetricValue
                                ? formatRange(p.primaryMetricValue, p.primaryMetricUnit)
                                : locale === 'ja'
                                  ? '推定不能'
                                  : 'Unknown'}
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-white/70 p-3.5 font-mono text-xs sm:grid-cols-3 dark:bg-black/25">
                          <div>
                            <span className="block text-zinc-500">VRAM/RAM</span>
                            <span className="font-semibold">{formatGiB(m.memory.totalModelGiB)}</span>
                          </div>
                          <div>
                            <span className="block text-zinc-500">Weights</span>
                            <span className="font-semibold">{formatGiB(m.memory.modelWeightsGiB)}</span>
                          </div>
                          <div>
                            <span className="block text-zinc-500">KV / Act</span>
                            <span className="font-semibold">
                              {formatGiB(m.memory.kvCacheGiB + m.memory.activationsGiB)}
                            </span>
                          </div>
                          {p.prefillTokSec && (
                            <div>
                              <span className="block text-zinc-500">Prefill</span>
                              <span>{formatRange(p.prefillTokSec, 'tok/s', 0)}</span>
                            </div>
                          )}
                          {p.ttftSec && (
                            <div>
                              <span className="block text-zinc-500">TTFT</span>
                              <span>{formatRange(p.ttftSec, 's')}</span>
                            </div>
                          )}
                          {p.maxPracticalContext !== undefined && (
                            <div>
                              <span className="block text-zinc-500">Max Ctx</span>
                              <span>{p.maxPracticalContext.toLocaleString()}</span>
                            </div>
                          )}
                          {p.secPerImage && (
                            <div>
                              <span className="block text-zinc-500">Per Image</span>
                              <span>{formatRange(p.secPerImage, 's')}</span>
                            </div>
                          )}
                          {p.videoFrames !== undefined && (
                            <div>
                              <span className="block text-zinc-500">Frames</span>
                              <span>{p.videoFrames}f</span>
                            </div>
                          )}
                          {p.musicGenSec && (
                            <div>
                              <span className="block text-zinc-500">Render</span>
                              <span>{formatRange(p.musicGenSec, 's')}</span>
                            </div>
                          )}
                          {p.audioProcessSec && (
                            <div>
                              <span className="block text-zinc-500">Process</span>
                              <span>{formatRange(p.audioProcessSec, 's')}</span>
                            </div>
                          )}
                          {p.embedTotalSec && (
                            <div>
                              <span className="block text-zinc-500">Batch Time</span>
                              <span>{formatRange(p.embedTotalSec, 's')}</span>
                            </div>
                          )}
                        </div>

                        <ul className="mt-3 space-y-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                          {(locale === 'ja' ? p.calculationNotesJa : p.calculationNotes).map(
                            (note, idx) => (
                              <li key={idx}>• {note}</li>
                            ),
                          )}
                        </ul>

                        {p.benchmarkSourceUrl && (
                          <a
                            href={p.benchmarkSourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                          >
                            {locale === 'ja' ? '出典リンクを確認' : 'Verify source'}
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>

                {simulation.mode === 'pipeline' && simulation.pipelineTimeline.length > 0 && (
                  <div className="surface-soft rounded-2xl p-5">
                    <h3 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-white">
                      {t.inspector.pipelineTitle}
                    </h3>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {simulation.pipelineTimeline.map((step) => (
                        <div key={step.instanceId} className="rounded-xl bg-white/80 p-3.5 text-xs dark:bg-black/25">
                          <div className="font-semibold text-zinc-900 dark:text-white">
                            {step.stepIndex + 1}. {step.modelName}
                          </div>
                          <div className="mt-1 font-mono text-zinc-500 dark:text-zinc-400">
                            Peak: {step.totalAllocatedGiB.toFixed(1)} GiB ·{' '}
                            {step.stageDurationSec ? formatDuration(step.stageDurationSec.mid) : '—'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowMethodologyModal(true)}
                    className="rounded-full bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-200 dark:bg-white/10 dark:text-zinc-200"
                  >
                    {t.inspector.methodologyBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSourcesModal(true)}
                    className="rounded-full bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-200 dark:bg-white/10 dark:text-zinc-200"
                  >
                    {t.nav.dataSources}
                  </button>
                </div>
              </div>
            )}

            {/* 2D Charts */}
            {tab === 'charts2d' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="surface-soft rounded-2xl p-5">
                  <h3 className="mb-2 text-sm font-semibold">
                    {locale === 'ja' ? 'ユニファイドメモリ内訳 & GPU上限' : 'Unified Memory Breakdown & GPU Limit'}
                  </h3>
                  <MemoryBreakdownChart simulation={simulation} locale={locale} theme={theme} />
                </div>
                <div className="surface-soft rounded-2xl p-5">
                  <h3 className="mb-2 text-sm font-semibold">
                    {locale === 'ja' ? '価格 vs 推定性能 (Pareto最適)' : 'Price vs Performance (Pareto Frontier)'}
                  </h3>
                  <div className="h-52">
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
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
