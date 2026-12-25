import { useEffect, useRef } from 'react';
import type { SimulationTimeline, TelemetrySnapshot } from '@/sim';
import type { Locale } from '@/types';
import { cn } from '@/utils/cn';

interface Props {
  timeline: SimulationTimeline;
  snapshot: TelemetrySnapshot;
  streamText: string;
  isPlaying: boolean;
  locale: Locale;
  heightClass?: string;
  emptyPrompt?: string;
}

function classifyLineColor(line: string, inCodeFence: boolean): string {
  const trimmed = line.trim();
  if (trimmed.startsWith('```')) return 'text-zinc-500';
  if (trimmed.startsWith('$ ') || trimmed.startsWith('pnpm ')) return 'text-amber-300';
  if (trimmed.startsWith('+') || trimmed.includes('PASS') || trimmed.includes('✓')) {
    return 'text-emerald-300';
  }
  if (trimmed.startsWith('-') || trimmed.includes('FAIL') || trimmed.includes('✗') || trimmed.includes('Error')) {
    return 'text-rose-300';
  }
  if (inCodeFence) {
    if (trimmed.startsWith('//') || trimmed.startsWith('#')) return 'text-zinc-500';
    if (/^(export|import|const|let|var|function|return|if|for|while|class|async|await|type|interface)\b/.test(trimmed)) {
      return 'text-sky-300';
    }
    if (/['"`]/.test(trimmed)) return 'text-violet-300';
    return 'text-cyan-100';
  }
  return 'text-zinc-100';
}

/**
 * Syntax-highlighted, auto-scrolling simulated agent stream console.
 * Renders recent completed agent step checkmarks + active phase/code stream + blinking cursor.
 */
export function SyntaxStreamBox({
  timeline,
  snapshot,
  streamText,
  isPlaying,
  locale,
  heightClass = 'max-h-[165px]',
  emptyPrompt,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const isJa = locale === 'ja';
  const activeStep = timeline.agentSteps[snapshot.activeStepIndex];

  // Auto-scroll smoothly as tokens stream in
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [streamText, snapshot.activeStepIndex, snapshot.phase]);

  const completedHistory = timeline.agentSteps.slice(
    Math.max(0, snapshot.activeStepIndex - 2),
    snapshot.activeStepIndex,
  );

  const rawLines = streamText ? streamText.split('\n') : [];
  let inCodeFence = false;
  const styledLines = rawLines.map((line) => {
    if (line.trim().startsWith('```')) {
      inCodeFence = !inCodeFence;
      return { line, color: 'text-zinc-500' };
    }
    return { line, color: classifyLineColor(line, inCodeFence) };
  });

  const fallbackMessage =
    snapshot.phase === 'model_load'
      ? isJa
        ? `[NVMe SSD からウェイト読込中… (${timeline.summary.modelLoadSec.toFixed(1)}s)]`
        : `[Loading model weights from NVMe SSD… (${timeline.summary.modelLoadSec.toFixed(1)}s)]`
      : snapshot.phase === 'prefill' || snapshot.phase === 'input_processing'
        ? isJa
          ? `[Prefill 処理中 — コンテキスト ${snapshot.contextTokens.toLocaleString()} tok · KV ${snapshot.memoryBreakdown.kvCacheGiB.toFixed(2)} GiB]`
          : `[Prefill — ${snapshot.contextTokens.toLocaleString()} ctx tok · KV ${snapshot.memoryBreakdown.kvCacheGiB.toFixed(2)} GiB]`
        : snapshot.phase === 'tool_execution'
          ? isJa
            ? `[ローカルツール実行中: ${activeStep?.toolName ?? 'tool'} — CPU/SSD 処理（LLM推論とは分離）]`
            : `[Executing local tool: ${activeStep?.toolName ?? 'tool'} — CPU/SSD runtime separate from LLM]`
          : emptyPrompt ??
            (isJa
              ? '「実行」を押すと仮想Mac上のストリーミング推論を開始します。'
              : 'Press Run to start live simulated token streaming.');

  const showCursor =
    isPlaying &&
    (snapshot.phase === 'decode' ||
      snapshot.phase === 'prefill' ||
      snapshot.phase === 'tool_execution');

  return (
    <div
      ref={scrollRef}
      className={cn(
        'flex-1 overflow-y-auto font-mono text-xs leading-relaxed',
        heightClass,
      )}
    >
      {completedHistory.length > 0 && (
        <div className="mb-1.5 space-y-0.5 border-b border-white/8 pb-1.5">
          {completedHistory.map((st, idx) => {
            const realIndex = Math.max(0, snapshot.activeStepIndex - 2) + idx;
            return (
              <div key={st.id} className="truncate text-emerald-400/85">
                ✓ [{realIndex + 1}/{timeline.agentSteps.length}]{' '}
                {isJa ? st.titleJa : st.title}
              </div>
            );
          })}
        </div>
      )}

      {styledLines.length > 0 ? (
        <div className="space-y-0.5 whitespace-pre-wrap break-words">
          {styledLines.map((item, idx) => (
            <div key={idx} className={item.color}>
              {item.line || '\u00A0'}
              {idx === styledLines.length - 1 && showCursor && (
                <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-sky-400 align-middle" />
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-zinc-400">
          {fallbackMessage}
          {showCursor && (
            <span className="ml-1 inline-block h-3.5 w-1.5 animate-pulse bg-sky-400 align-middle" />
          )}
        </div>
      )}
    </div>
  );
}
