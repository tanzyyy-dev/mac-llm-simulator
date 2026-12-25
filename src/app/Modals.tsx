import * as Dialog from '@radix-ui/react-dialog';
import type { LoadedDatasets } from '@/types';
import { useLabStore } from '@/stores/useLabStore';
import { TRANSLATIONS } from '@/i18n/translations';
import { BookOpen, Database, ExternalLink, Sparkles, X } from 'lucide-react';

export function AppModals({ datasets }: { datasets: LoadedDatasets }) {
  const locale = useLabStore((s) => s.locale);
  const showGuideModal = useLabStore((s) => s.showGuideModal);
  const showSourcesModal = useLabStore((s) => s.showSourcesModal);
  const showMethodologyModal = useLabStore((s) => s.showMethodologyModal);
  const thresholds = useLabStore((s) => s.thresholds);

  const setShowGuideModal = useLabStore((s) => s.setShowGuideModal);
  const setShowSourcesModal = useLabStore((s) => s.setShowSourcesModal);
  const setShowMethodologyModal = useLabStore((s) => s.setShowMethodologyModal);
  const updateThresholds = useLabStore((s) => s.updateThresholds);

  const t = TRANSLATIONS[locale];

  return (
    <>
      {/* Quick Guide Modal */}
      <Dialog.Root open={showGuideModal} onOpenChange={setShowGuideModal}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/15 bg-white p-6 shadow-2xl dark:bg-[#0D1118]">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-blue-500" />
                <Dialog.Title className="text-base font-bold text-zinc-900 dark:text-white">
                  {t.guide.title}
                </Dialog.Title>
              </div>
              <Dialog.Close className="rounded p-1 text-zinc-400 hover:text-zinc-200">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <Dialog.Description className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              {t.guide.intro}
            </Dialog.Description>
            <div className="mt-4 space-y-3">
              {t.guide.steps.map((st, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-3 dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                    {st.title}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                    {st.body}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                {t.guide.close}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Data Sources & Provenance Modal */}
      <Dialog.Root open={showSourcesModal} onOpenChange={setShowSourcesModal}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[85vh] w-[92vw] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-white/15 bg-white p-6 shadow-2xl dark:bg-[#0D1118]">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-cyan-500" />
                <Dialog.Title className="text-base font-bold text-zinc-900 dark:text-white">
                  {locale === 'ja' ? 'データソース・出典・信頼性' : 'Data Sources & Provenance'}
                </Dialog.Title>
              </div>
              <Dialog.Close className="rounded p-1 text-zinc-400 hover:text-zinc-200">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>

            <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/8 p-3 text-xs text-amber-800 dark:text-amber-200">
              {locale === 'ja' ? datasets.metadata.disclaimerJa : datasets.metadata.disclaimer}
            </div>

            <div className="mt-3 flex flex-wrap gap-2 font-mono text-[11px] text-zinc-500">
              <span>Last Updated: {datasets.metadata.lastUpdatedAt}</span>
              <span>·</span>
              <span>{datasets.socs.length} SoCs</span>
              <span>·</span>
              <span>{datasets.macs.length} Mac Families</span>
              <span>·</span>
              <span>{datasets.models.length} Models</span>
              <span>·</span>
              <span>{datasets.benchmarks.length} Benchmark Anchors</span>
            </div>

            <div className="mt-4 space-y-2.5">
              {datasets.metadata.sources.map((src) => (
                <div
                  key={src.id}
                  className="rounded-xl border border-zinc-200/80 p-3 dark:border-white/10"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                      {src.name}
                    </span>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-blue-500 hover:underline"
                    >
                      Source <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-600 dark:text-zinc-300">{src.scope}</p>
                  <div className="mt-1 font-mono text-[10px] text-zinc-400">
                    License: {src.license} · Retrieved: {src.retrievedAt}
                  </div>
                </div>
              ))}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Methodology & Editable Thresholds Modal */}
      <Dialog.Root open={showMethodologyModal} onOpenChange={setShowMethodologyModal}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[85vh] w-[92vw] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-white/15 bg-white p-6 shadow-2xl dark:bg-[#0D1118]">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-violet-500" />
                <Dialog.Title className="text-base font-bold text-zinc-900 dark:text-white">
                  {locale === 'ja' ? 'シミュレーション計算式と判定閾値' : 'Simulation Methodology & Thresholds'}
                </Dialog.Title>
              </div>
              <Dialog.Close className="rounded p-1 text-zinc-400 hover:text-zinc-200">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              <div className="rounded-xl border border-zinc-200/80 p-3 dark:border-white/10">
                <div className="font-semibold text-zinc-900 dark:text-white">
                  1. {locale === 'ja' ? 'ユニファイドメモリ物理モデル (GiB)' : 'Unified Memory Physics (GiB)'}
                </div>
                <p className="mt-1 font-mono text-[11px]">
                  Weights_GiB = (TotalParams × EffectiveBPW / 8) / 1024³ + AuxEncoders
                </p>
                <p className="mt-1 text-[11px]">
                  {locale === 'ja'
                    ? 'MoEモデルも全パラメータをメモリ常駐として算出します。KVキャッシュは GQA/MHA（2·L·n_kv·d_head·S·B·b）およびDeepSeek MLA低ランク圧縮（L·(d_lora+d_rope)·S·B·b）を区別します。Metal推奨上限は macOS既定（66.7%〜75%）を反映し、SSDスワップをGPUメモリ代替としません。'
                    : 'MoE models allocate 100% of total parameters in unified memory. KV cache separates standard GQA/MHA from DeepSeek MLA compressed latents. Metal GPU working set limits follow macOS defaults (66.7%–75%); SSD swap is never treated as viable GPU RAM.'}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-200/80 p-3 dark:border-white/10">
                <div className="font-semibold text-zinc-900 dark:text-white">
                  2. {locale === 'ja' ? '性能推定の優先順位と信頼性区分' : 'Performance Estimation Hierarchy'}
                </div>
                <p className="mt-1 text-[11px]">
                  {locale === 'ja'
                    ? '実測値（Measured）→ 帯域/演算比補間（Interpolated）→ カテゴリ別Roofline理論推定（Estimated）の順で評価し、検証データがないモデルはUnknown（推定不能）と明示します。数値は統計的信頼区間ではなく物理・実測スプレッドに基づく予測範囲です。'
                    : 'Priority order: Measured benchmark anchor → Bandwidth/compute-ratio Interpolated → Category Roofline Estimated. Unverified models return Unknown without fabricated numbers. Ranges represent model/benchmark spread, not statistical confidence intervals.'}
                </p>
              </div>

              {/* Editable Thresholds */}
              <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-3">
                <div className="mb-2 font-semibold text-zinc-900 dark:text-white">
                  3. {t.inspector.thresholdsTitle}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1">
                    <span className="flex justify-between text-[11px]">
                      <span>Comfortable LLM Decode</span>
                      <span className="font-mono">{thresholds.llmComfortableDecodeTokSec} tok/s</span>
                    </span>
                    <input
                      type="range"
                      min={10}
                      max={40}
                      value={thresholds.llmComfortableDecodeTokSec}
                      onChange={(e) =>
                        updateThresholds({ llmComfortableDecodeTokSec: Number(e.target.value) })
                      }
                      className="accent-blue-500"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="flex justify-between text-[11px]">
                      <span>Constrained LLM Floor</span>
                      <span className="font-mono">{thresholds.llmConstrainedDecodeTokSec} tok/s</span>
                    </span>
                    <input
                      type="range"
                      min={2}
                      max={12}
                      value={thresholds.llmConstrainedDecodeTokSec}
                      onChange={(e) =>
                        updateThresholds({ llmConstrainedDecodeTokSec: Number(e.target.value) })
                      }
                      className="accent-blue-500"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="flex justify-between text-[11px]">
                      <span>Tight Memory Threshold</span>
                      <span className="font-mono">{Math.round(thresholds.tightHeadroomRatio * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0.03}
                      max={0.2}
                      step={0.01}
                      value={thresholds.tightHeadroomRatio}
                      onChange={(e) =>
                        updateThresholds({ tightHeadroomRatio: Number(e.target.value) })
                      }
                      className="accent-blue-500"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="flex justify-between text-[11px]">
                      <span>Image Constrained Max</span>
                      <span className="font-mono">{thresholds.imageConstrainedSec}s</span>
                    </span>
                    <input
                      type="range"
                      min={30}
                      max={240}
                      step={10}
                      value={thresholds.imageConstrainedSec}
                      onChange={(e) =>
                        updateThresholds({ imageConstrainedSec: Number(e.target.value) })
                      }
                      className="accent-blue-500"
                    />
                  </label>
                </div>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
