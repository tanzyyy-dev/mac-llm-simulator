import { useMemo, useState } from 'react';
import type { AIModelSpec, BackendId, KvCachePrecision, ModelCategory, OperationalMode, QuantizationId } from '@/schemas';
import { BACKEND_PROFILES, QUANTIZATION_SPECS } from '@/engine';
import { TRANSLATIONS } from '@/i18n/translations';
import { useLabStore } from '@/stores/useLabStore';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Cpu,
  Layers,
  Plus,
  Search,
  Settings2,
  Sliders,
  Trash2,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const ALL_CATEGORIES: Array<ModelCategory | 'all'> = [
  'all',
  'language',
  'vision_multimodal',
  'image_generation',
  'video_generation',
  'music_generation',
  'audio_speech',
  'embedding_reranking',
];

const OP_MODES: OperationalMode[] = ['sequential', 'resident', 'concurrent', 'pipeline'];

export function WorkloadStudio({ models }: { models: AIModelSpec[] }) {
  const locale = useLabStore((s) => s.locale);
  const currency = useLabStore((s) => s.currency);
  const datasets = useLabStore((s) => s.datasets);
  const activePresetId = useLabStore((s) => s.activePresetId);
  const items = useLabStore((s) => s.items);
  const operationalMode = useLabStore((s) => s.operationalMode);
  const systemMemory = useLabStore((s) => s.systemMemory);
  const maxBudgetUsd = useLabStore((s) => s.maxBudgetUsd);

  const applyPreset = useLabStore((s) => s.applyPreset);
  const addModel = useLabStore((s) => s.addModel);
  const removeWorkloadItem = useLabStore((s) => s.removeWorkloadItem);
  const updateWorkloadParams = useLabStore((s) => s.updateWorkloadParams);
  const setOperationalMode = useLabStore((s) => s.setOperationalMode);
  const toggleKeepLoaded = useLabStore((s) => s.toggleKeepLoaded);
  const moveWorkloadItem = useLabStore((s) => s.moveWorkloadItem);
  const updateSystemMemory = useLabStore((s) => s.updateSystemMemory);
  const setMaxBudgetUsd = useLabStore((s) => s.setMaxBudgetUsd);

  const t = TRANSLATIONS[locale];
  const [selectedCat, setSelectedCat] = useState<ModelCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [showSystemControls, setShowSystemControls] = useState(false);

  const modelsById = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter((m) => {
      if (selectedCat !== 'all' && !m.categories.includes(selectedCat)) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.developer.toLowerCase().includes(q) ||
        m.tasks.some((tk) => tk.toLowerCase().includes(q)) ||
        m.descriptionJa.toLowerCase().includes(q)
      );
    });
  }, [models, selectedCat, query]);

  const budgetDisplay =
    maxBudgetUsd === null
      ? t.workloadStudio.noBudgetLimit
      : currency === 'JPY'
        ? `¥${Math.round(maxBudgetUsd * 165).toLocaleString('ja-JP')}`
        : `$${maxBudgetUsd.toLocaleString('en-US')}`;

  return (
    <aside
      aria-label="Workload Studio"
      className="flex h-full flex-col gap-3 overflow-y-auto pr-0.5"
    >
      {/* Header */}
      <div className="surface-card rounded-2xl p-4">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-500 dark:text-blue-400">
            <Layers className="h-3.5 w-3.5" />
            <span>{t.workloadStudio.title}</span>
          </div>
          <span className="rounded-full bg-blue-500/15 px-2 py-0.5 font-mono text-xs font-medium text-blue-600 dark:text-blue-300">
            {items.length} {locale === 'ja' ? 'モデル' : 'models'}
          </span>
        </div>

        {/* Scenario Preset Selector (kept inside Workload Studio so top header stays clean & single-row) */}
        {datasets && datasets.presets.length > 0 && (
          <div className="mb-3">
            <label className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {t.nav.presets}
            </label>
            <select
              aria-label={t.nav.presets}
              data-testid="preset-selector"
              value={activePresetId ?? ''}
              onChange={(e) => {
                if (e.target.value) applyPreset(e.target.value);
              }}
              className="surface-soft w-full rounded-xl px-3 py-2 text-xs font-medium text-zinc-900 dark:text-zinc-100"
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
          </div>
        )}

        {/* Operational Mode Selector */}
        <div className="mb-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {t.workloadStudio.operationalMode}
        </div>
        <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t.workloadStudio.operationalMode}>
          {OP_MODES.map((m) => {
            const active = operationalMode === m;
            return (
              <button
                key={m}
                type="button"
                data-testid={`op-mode-${m}`}
                onClick={() => setOperationalMode(m)}
                className={cn(
                  'rounded-lg border px-2 py-1.5 text-left text-xs font-medium transition-all',
                  active
                    ? 'border-blue-500 bg-blue-500/15 text-blue-700 shadow-sm dark:text-blue-200'
                    : 'border-zinc-300/60 bg-transparent text-zinc-600 hover:border-zinc-400 dark:border-white/10 dark:text-zinc-300 dark:hover:border-white/20',
                )}
              >
                {t.opModes[m].label}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          {t.opModes[operationalMode].desc}
        </p>
      </div>

      {/* Active Workload Stack */}
      <div className="surface-card rounded-2xl p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
            {t.workloadStudio.activeModels}
          </h2>
          {operationalMode === 'pipeline' && (
            <span className="font-mono text-xs text-cyan-500">
              {locale === 'ja' ? '順序・保持設定可' : 'Ordered Stages'}
            </span>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-400/30 p-4 text-center text-xs text-zinc-500">
            {t.workloadStudio.emptyModels}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {items.map((item, index) => {
              const model = modelsById.get(item.modelId);
              if (!model) return null;
              const expanded = expandedItemId === item.instanceId;
              const quantSpec = QUANTIZATION_SPECS[item.params.quantization];
              const backendSpec = BACKEND_PROFILES[item.params.backend];

              return (
                <div
                  key={item.instanceId}
                  data-testid={`active-model-${model.id}`}
                  className="rounded-lg border border-zinc-300/60 bg-zinc-50/70 transition-colors dark:border-white/10 dark:bg-white/[0.025]"
                >
                  <div className="flex items-start gap-2 p-2.5">
                    <span
                      className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {operationalMode === 'pipeline' && (
                          <span className="rounded bg-cyan-500/20 px-1 font-mono text-xs font-bold text-cyan-600 dark:text-cyan-300">
                            #{index + 1}
                          </span>
                        )}
                        <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {model.shortName}
                        </span>
                        {model.isMoE && (
                          <span className="rounded bg-violet-500/15 px-1 font-mono text-xs text-violet-600 dark:text-violet-300">
                            MoE
                          </span>
                        )}
                        {model.appleSiliconStatus === 'unverified' && (
                          <span className="rounded bg-amber-500/20 px-1 font-mono text-xs text-amber-600 dark:text-amber-300">
                            Unverified
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        <span>{quantSpec.label}</span>
                        <span>·</span>
                        <span>{backendSpec.label}</span>
                        {(model.primaryCategory === 'language' ||
                          model.primaryCategory === 'vision_multimodal') && (
                          <>
                            <span>·</span>
                            <span>{(item.params.contextLength / 1024).toFixed(0)}K ctx</span>
                          </>
                        )}
                        {model.primaryCategory === 'image_generation' && (
                          <>
                            <span>·</span>
                            <span>
                              {item.params.imageWidth}×{item.params.imageHeight} ({item.params.inferenceSteps}st)
                            </span>
                          </>
                        )}
                        {model.primaryCategory === 'video_generation' && (
                          <>
                            <span>·</span>
                            <span>
                              {item.params.videoDurationSec}s @ {item.params.videoFps}fps
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {operationalMode === 'pipeline' && (
                        <>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => moveWorkloadItem(item.instanceId, -1)}
                            aria-label="Move stage up"
                            className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-100 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={index === items.length - 1}
                            onClick={() => moveWorkloadItem(item.instanceId, 1)}
                            aria-label="Move stage down"
                            className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-100 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedItemId(expanded ? null : item.instanceId)}
                        aria-label="Configure model parameters"
                        className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <Settings2 className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeWorkloadItem(item.instanceId)}
                        aria-label={`Remove ${model.name}`}
                        className="rounded p-1 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Pipeline keep-loaded toggle */}
                  {operationalMode === 'pipeline' && (
                    <div className="border-t border-zinc-200/70 px-2.5 py-1.5 dark:border-white/5">
                      <button
                        type="button"
                        onClick={() => toggleKeepLoaded(item.instanceId)}
                        className={cn(
                          'w-full rounded px-2 py-1 text-left font-mono text-xs transition',
                          item.keepLoadedAfterStep
                            ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                            : 'bg-zinc-500/10 text-zinc-500 dark:text-zinc-400',
                        )}
                      >
                        {item.keepLoadedAfterStep
                          ? `● ${t.workloadStudio.keepLoaded}`
                          : `○ ${t.workloadStudio.unloadAfter}`}
                      </button>
                    </div>
                  )}

                  {/* Category-Specific Parameter Editor */}
                  {expanded && (
                    <div className="space-y-2.5 border-t border-zinc-200/80 p-2.5 text-xs dark:border-white/10">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-zinc-500 dark:text-zinc-400">{t.workloadStudio.quantization}</span>
                          <select
                            value={item.params.quantization}
                            onChange={(e) =>
                              updateWorkloadParams(item.instanceId, {
                                quantization: e.target.value as QuantizationId,
                              })
                            }
                            className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                          >
                            {model.supportedQuantizations.map((q) => (
                              <option key={q} value={q}>
                                {QUANTIZATION_SPECS[q].label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-zinc-500 dark:text-zinc-400">{t.workloadStudio.backend}</span>
                          <select
                            value={item.params.backend}
                            onChange={(e) =>
                              updateWorkloadParams(item.instanceId, {
                                backend: e.target.value as BackendId,
                              })
                            }
                            className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                          >
                            {model.supportedBackends.map((b) => (
                              <option key={b} value={b}>
                                {BACKEND_PROFILES[b].label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      {/* Language & Vision/Multimodal controls */}
                      {(model.primaryCategory === 'language' ||
                        model.primaryCategory === 'vision_multimodal') && (
                        <>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="flex flex-col gap-1">
                              <span className="text-zinc-500 dark:text-zinc-400">
                                {t.workloadStudio.contextLength}
                              </span>
                              <select
                                value={item.params.contextLength}
                                onChange={(e) =>
                                  updateWorkloadParams(item.instanceId, {
                                    contextLength: Number(e.target.value),
                                  })
                                }
                                className="rounded-md border border-zinc-300 bg-white px-2 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                              >
                                {[2048, 4096, 8192, 16384, 32768, 65536, 131072]
                                  .filter((c) => c <= (model.transformerConfig?.maxContextLength ?? 131072))
                                  .map((c) => (
                                    <option key={c} value={c}>
                                      {c.toLocaleString()} tok
                                    </option>
                                  ))}
                              </select>
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-zinc-500 dark:text-zinc-400">{t.workloadStudio.kvPrecision}</span>
                              <select
                                value={item.params.kvCachePrecision}
                                onChange={(e) =>
                                  updateWorkloadParams(item.instanceId, {
                                    kvCachePrecision: e.target.value as KvCachePrecision,
                                  })
                                }
                                className="rounded-md border border-zinc-300 bg-white px-2 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                              >
                                <option value="fp16">FP16 (100%)</option>
                                <option value="q8_0">Q8_0 (~53%)</option>
                                <option value="q4_0">Q4_0 (~28%)</option>
                              </select>
                            </label>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <label className="flex flex-col gap-1">
                              <span className="text-xs text-zinc-500">{t.workloadStudio.inputTokens}</span>
                              <input
                                type="number"
                                min={128}
                                max={65536}
                                step={256}
                                value={item.params.inputTokens}
                                onChange={(e) =>
                                  updateWorkloadParams(item.instanceId, {
                                    inputTokens: Math.max(128, Number(e.target.value) || 512),
                                  })
                                }
                                className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-xs text-zinc-500">{t.workloadStudio.outputTokens}</span>
                              <input
                                type="number"
                                min={32}
                                max={16384}
                                step={64}
                                value={item.params.outputTokens}
                                onChange={(e) =>
                                  updateWorkloadParams(item.instanceId, {
                                    outputTokens: Math.max(32, Number(e.target.value) || 256),
                                  })
                                }
                                className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-xs text-zinc-500">{t.workloadStudio.batchSize}</span>
                              <input
                                type="number"
                                min={1}
                                max={16}
                                value={item.params.batchSize}
                                onChange={(e) =>
                                  updateWorkloadParams(item.instanceId, {
                                    batchSize: Math.max(1, Math.min(16, Number(e.target.value) || 1)),
                                  })
                                }
                                className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                              />
                            </label>
                          </div>
                          {model.categories.includes('vision_multimodal') && (
                            <div className="grid grid-cols-2 gap-2">
                              <label className="flex flex-col gap-1">
                                <span className="text-zinc-500">{t.workloadStudio.imagesAttached}</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={16}
                                  value={item.params.imageCount}
                                  onChange={(e) =>
                                    updateWorkloadParams(item.instanceId, {
                                      imageCount: Math.max(0, Math.min(16, Number(e.target.value) || 0)),
                                    })
                                  }
                                  className="rounded border border-zinc-300 bg-white px-2 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                                />
                              </label>
                              <label className="flex flex-col gap-1">
                                <span className="text-zinc-500">{t.workloadStudio.resolution}</span>
                                <select
                                  value={item.params.imageResolution}
                                  onChange={(e) =>
                                    updateWorkloadParams(item.instanceId, {
                                      imageResolution: e.target.value as '512' | '1024' | 'high',
                                    })
                                  }
                                  className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                                >
                                  <option value="512">512px</option>
                                  <option value="1024">1024px</option>
                                  <option value="high">High-Res</option>
                                </select>
                              </label>
                            </div>
                          )}
                        </>
                      )}

                      {/* Image Generation Controls */}
                      {model.primaryCategory === 'image_generation' && (
                        <div className="grid grid-cols-3 gap-2">
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.resolution}</span>
                            <select
                              value={`${item.params.imageWidth}x${item.params.imageHeight}`}
                              onChange={(e) => {
                                const [w, h] = e.target.value.split('x').map(Number);
                                updateWorkloadParams(item.instanceId, { imageWidth: w!, imageHeight: h! });
                              }}
                              className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            >
                              <option value="512x512">512²</option>
                              <option value="768x768">768²</option>
                              <option value="1024x1024">1024²</option>
                              <option value="1536x1536">1536²</option>
                              <option value="2048x2048">2048²</option>
                            </select>
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.steps}</span>
                            <input
                              type="number"
                              min={1}
                              max={60}
                              value={item.params.inferenceSteps}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  inferenceSteps: Math.max(1, Math.min(60, Number(e.target.value) || 4)),
                                })
                              }
                              className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.batchSize}</span>
                            <input
                              type="number"
                              min={1}
                              max={8}
                              value={item.params.batchSize}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  batchSize: Math.max(1, Math.min(8, Number(e.target.value) || 1)),
                                })
                              }
                              className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                        </div>
                      )}

                      {/* Video Generation Controls */}
                      {model.primaryCategory === 'video_generation' && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.resolution}</span>
                            <select
                              value={`${item.params.videoWidth}x${item.params.videoHeight}`}
                              onChange={(e) => {
                                const [w, h] = e.target.value.split('x').map(Number);
                                updateWorkloadParams(item.instanceId, { videoWidth: w!, videoHeight: h! });
                              }}
                              className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            >
                              <option value="512x320">512×320</option>
                              <option value="768x512">768×512</option>
                              <option value="832x480">832×480 (480p)</option>
                              <option value="1280x720">1280×720 (720p)</option>
                            </select>
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.steps}</span>
                            <input
                              type="number"
                              min={10}
                              max={50}
                              value={item.params.videoSteps}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  videoSteps: Math.max(10, Math.min(50, Number(e.target.value) || 30)),
                                })
                              }
                              className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.durationSec}</span>
                            <input
                              type="number"
                              min={2}
                              max={12}
                              value={item.params.videoDurationSec}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  videoDurationSec: Math.max(2, Math.min(12, Number(e.target.value) || 4)),
                                })
                              }
                              className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.fps}</span>
                            <select
                              value={item.params.videoFps}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, { videoFps: Number(e.target.value) })
                              }
                              className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            >
                              <option value={16}>16 fps</option>
                              <option value={24}>24 fps</option>
                              <option value={30}>30 fps</option>
                            </select>
                          </label>
                        </div>
                      )}

                      {/* Music Generation Controls */}
                      {model.primaryCategory === 'music_generation' && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.durationSec}</span>
                            <input
                              type="number"
                              min={10}
                              max={240}
                              step={10}
                              value={item.params.musicDurationSec}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  musicDurationSec: Math.max(10, Math.min(240, Number(e.target.value) || 60)),
                                })
                              }
                              className="rounded border border-zinc-300 bg-white px-2 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.sampleRate}</span>
                            <select
                              value={item.params.musicSampleRateHz}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  musicSampleRateHz: Number(e.target.value),
                                })
                              }
                              className="rounded border border-zinc-300 bg-white px-2 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            >
                              <option value={32000}>32 kHz</option>
                              <option value={44100}>44.1 kHz</option>
                              <option value={48000}>48 kHz</option>
                            </select>
                          </label>
                        </div>
                      )}

                      {/* Audio & Speech Controls */}
                      {model.primaryCategory === 'audio_speech' && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.durationSec}</span>
                            <input
                              type="number"
                              min={5}
                              max={3600}
                              step={15}
                              value={item.params.audioDurationSec}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  audioDurationSec: Math.max(5, Number(e.target.value) || 60),
                                })
                              }
                              className="rounded border border-zinc-300 bg-white px-2 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.batchSize}</span>
                            <input
                              type="number"
                              min={1}
                              max={16}
                              value={item.params.batchSize}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  batchSize: Math.max(1, Math.min(16, Number(e.target.value) || 1)),
                                })
                              }
                              className="rounded border border-zinc-300 bg-white px-2 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                        </div>
                      )}

                      {/* Embedding & Reranking Controls */}
                      {model.primaryCategory === 'embedding_reranking' && (
                        <div className="grid grid-cols-3 gap-2">
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.docCount}</span>
                            <input
                              type="number"
                              min={10}
                              max={50000}
                              step={100}
                              value={item.params.embedDocCount}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  embedDocCount: Math.max(10, Number(e.target.value) || 500),
                                })
                              }
                              className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.inputTokensPerDoc}</span>
                            <input
                              type="number"
                              min={64}
                              max={8192}
                              step={128}
                              value={item.params.embedInputTokens}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  embedInputTokens: Math.max(64, Number(e.target.value) || 512),
                                })
                              }
                              className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-xs text-zinc-500">{t.workloadStudio.batchSize}</span>
                            <input
                              type="number"
                              min={1}
                              max={128}
                              value={item.params.embedBatchSize}
                              onChange={(e) =>
                                updateWorkloadParams(item.instanceId, {
                                  embedBatchSize: Math.max(1, Math.min(128, Number(e.target.value) || 16)),
                                })
                              }
                              className="rounded border border-zinc-300 bg-white px-1.5 py-1 font-mono text-xs dark:border-white/15 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Models Picker */}
      <div className="surface-card flex flex-col gap-3 rounded-2xl p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.workloadStudio.searchPlaceholder}
            className="w-full rounded-lg border border-zinc-300/70 bg-white py-1.5 pr-2.5 pl-8 text-xs focus:border-blue-500 focus:outline-none dark:border-white/10 dark:bg-zinc-900/80"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {ALL_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(cat)}
              className={cn(
                'rounded-md px-2 py-0.5 text-xs font-medium transition',
                selectedCat === cat
                  ? 'bg-blue-600 text-white'
                  : 'bg-zinc-200/70 text-zinc-600 hover:bg-zinc-300/80 dark:bg-white/5 dark:text-zinc-300 dark:hover:bg-white/10',
              )}
            >
              {cat === 'all' ? t.explorer.allCategories : t.categories[cat]}
            </button>
          ))}
        </div>

        <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
          {filteredCatalog.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-transparent px-2 py-1.5 hover:border-zinc-300/70 hover:bg-zinc-100/70 dark:hover:border-white/10 dark:hover:bg-white/[0.04]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-100">
                    {m.shortName}
                  </span>
                  <span className="font-mono text-xs text-zinc-400">
                    {m.totalParamsB >= 1 ? `${m.totalParamsB}B` : `${Math.round(m.totalParamsB * 1000)}M`}
                  </span>
                  {m.appleSiliconStatus === 'unverified' && (
                    <span className="rounded bg-violet-500/20 px-1 text-xs text-violet-400">
                      Unverified
                    </span>
                  )}
                </div>
                <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                  {m.developer} · {t.categories[m.primaryCategory]}
                </div>
              </div>
              <button
                type="button"
                data-testid={`add-model-${m.id}`}
                onClick={() => addModel(m.id)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-500/40 bg-blue-500/10 px-2 py-1 text-xs font-semibold text-blue-600 transition hover:bg-blue-500 hover:text-white dark:text-blue-300"
              >
                <Plus className="h-3 w-3" />
                {t.workloadStudio.addModel}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Budget & System Memory Controls */}
      <div className="surface-card rounded-2xl p-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-medium text-zinc-700 dark:text-zinc-200">{t.workloadStudio.budgetLimit}</span>
          <span className="font-mono font-semibold text-blue-500 dark:text-blue-400">{budgetDisplay}</span>
        </div>
        <input
          type="range"
          min={0}
          max={12000}
          step={250}
          value={maxBudgetUsd ?? 0}
          onChange={(e) => {
            const v = Number(e.target.value);
            setMaxBudgetUsd(v === 0 ? null : v);
          }}
          aria-label={t.workloadStudio.budgetLimit}
          className="w-full accent-blue-500"
        />
        <div className="mt-0.5 flex justify-between font-mono text-xs text-zinc-400">
          <span>{t.workloadStudio.noBudgetLimit}</span>
          <span>$4,000</span>
          <span>$12,000</span>
        </div>

        <button
          type="button"
          onClick={() => setShowSystemControls((v) => !v)}
          className="mt-3 flex w-full items-center justify-between rounded-lg border border-zinc-300/60 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-200 dark:hover:bg-white/5"
        >
          <span className="flex items-center gap-1.5">
            <Sliders className="h-3.5 w-3.5 text-cyan-500" />
            {t.workloadStudio.systemMemory}
          </span>
          {showSystemControls ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        {showSystemControls && (
          <div className="mt-2.5 space-y-2.5 border-t border-zinc-200/70 pt-2.5 text-xs dark:border-white/10">
            <div>
              <div className="flex justify-between">
                <span className="text-zinc-500">{t.workloadStudio.osMemory}</span>
                <span className="font-mono">{systemMemory.osMemoryGiB.toFixed(1)} GiB</span>
              </div>
              <input
                type="range"
                min={2.5}
                max={12}
                step={0.5}
                value={systemMemory.osMemoryGiB}
                onChange={(e) => updateSystemMemory({ osMemoryGiB: Number(e.target.value) })}
                className="w-full accent-cyan-500"
              />
            </div>
            <div>
              <div className="flex justify-between">
                <span className="text-zinc-500">{t.workloadStudio.residentApps}</span>
                <span className="font-mono">{systemMemory.residentAppsGiB.toFixed(1)} GiB</span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={0.5}
                value={systemMemory.residentAppsGiB}
                onChange={(e) => updateSystemMemory({ residentAppsGiB: Number(e.target.value) })}
                className="w-full accent-cyan-500"
              />
            </div>
            <div>
              <div className="flex justify-between">
                <span className="text-zinc-500">{t.workloadStudio.safetyMargin}</span>
                <span className="font-mono">{systemMemory.safetyMarginGiB.toFixed(1)} GiB</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={8}
                step={0.5}
                value={systemMemory.safetyMarginGiB}
                onChange={(e) => updateSystemMemory({ safetyMarginGiB: Number(e.target.value) })}
                className="w-full accent-cyan-500"
              />
            </div>

            <label className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/5 p-2">
              <input
                type="checkbox"
                checked={systemMemory.overrideWiredLimit}
                onChange={(e) => updateSystemMemory({ overrideWiredLimit: e.target.checked })}
                className="mt-0.5 accent-amber-500"
              />
              <div>
                <div className="font-medium text-amber-700 dark:text-amber-300">
                  {t.workloadStudio.wiredLimitOverride}
                </div>
                <p className="mt-0.5 text-xs leading-snug text-zinc-500 dark:text-zinc-400">
                  {t.workloadStudio.wiredLimitHint}
                </p>
              </div>
            </label>

            {systemMemory.overrideWiredLimit && (
              <div>
                <div className="flex justify-between">
                  <span className="flex items-center gap-1 text-zinc-500">
                    <Cpu className="h-3 w-3" /> wired_limit_mb ratio
                  </span>
                  <span className="font-mono">{Math.round(systemMemory.customWiredLimitRatio * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={0.92}
                  step={0.01}
                  value={systemMemory.customWiredLimitRatio}
                  onChange={(e) =>
                    updateSystemMemory({ customWiredLimitRatio: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
