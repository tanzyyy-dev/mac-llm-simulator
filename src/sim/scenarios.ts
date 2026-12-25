import type { AgentScriptStep } from './types';

/**
 * Curated, public, non-proprietary sample coding-agent workflow.
 * Explicitly separates CPU/SSD tool execution steps from LLM inference steps.
 * Notice: Shown to users as simulated sample output, never real private chain-of-thought.
 */
export const CODING_AGENT_SCRIPT: AgentScriptStep[] = [
  {
    id: 'step-repo-scan',
    index: 0,
    kind: 'repo_scan',
    title: 'Scan Repository Structure',
    titleJa: 'リポジトリ構造の調査',
    isToolStep: true,
    toolDurationSec: 0.75,
    toolName: 'fs.scan_workspace',
    promptTokens: 0,
    outputTokens: 0,
    streamTextEn: '',
    streamTextJa: '',
    terminalLines: [
      '$ git status -s && ls src/cache tests/',
      'src/cache/lru.ts   src/cache/types.ts   tests/lru.test.ts',
      'Indexed 42 files (3.1 KB cache module)',
    ],
  },
  {
    id: 'step-file-read',
    index: 1,
    kind: 'file_read',
    title: 'Read Cache Implementation & Tests',
    titleJa: 'キャッシュ実装とテストの読み込み',
    isToolStep: true,
    toolDurationSec: 0.55,
    toolName: 'fs.read_file',
    promptTokens: 0,
    outputTokens: 0,
    streamTextEn: '',
    streamTextJa: '',
    terminalLines: [
      'READ src/cache/lru.ts (118 lines)',
      'READ tests/lru.test.ts (64 lines)',
    ],
  },
  {
    id: 'step-plan',
    index: 2,
    kind: 'plan',
    title: 'Draft Implementation Plan',
    titleJa: '実装計画の作成',
    isToolStep: false,
    toolDurationSec: 0,
    promptTokens: 2100,
    outputTokens: 135,
    streamTextEn:
      'Reviewing src/cache/lru.ts: the current eviction path removes the oldest entry even when TTL-expired keys exist, and byte-budget accounting ignores updated values.\n\nPlan:\n1. Add sweepExpired(now) before capacity eviction.\n2. Track per-entry byteSize accurately on overwrites.\n3. Expose hit/miss telemetry counters and add boundary unit tests.',
    streamTextJa:
      'src/cache/lru.ts を確認しました。現在の退避処理ではTTL期限切れキーが残っていても最古エントリを破棄しており、値上書き時のバイト容量加算にも誤差があります。\n\n実装計画：\n1. 容量退避前に sweepExpired(now) を実行する\n2. 上書き時にエントリ単位の byteSize 差分を正確に更新する\n3. ヒット率テレメトリと境界条件テストを追加する',
  },
  {
    id: 'step-code-gen',
    index: 3,
    kind: 'code_gen',
    title: 'Generate TTL & Byte-Budget Patch',
    titleJa: 'TTL・容量制御パッチのコード生成',
    isToolStep: false,
    toolDurationSec: 0,
    promptTokens: 2650,
    outputTokens: 245,
    streamTextEn:
      'Generating patch for WeightedLruCache.set():\n\n```ts\nsweepExpired(now: number): number {\n  let removed = 0;\n  for (const [k, entry] of this.map) {\n    if (entry.expiresAt <= now) {\n      this.currentBytes -= entry.bytes;\n      this.map.delete(k);\n      removed++;\n    }\n  }\n  return removed;\n}\n```\nUpdating overwrite accounting so currentBytes subtracts prior entry size before eviction checks.',
    streamTextJa:
      'WeightedLruCache.set() の修正コードを生成しています：\n\n```ts\nsweepExpired(now: number): number {\n  let removed = 0;\n  for (const [k, entry] of this.map) {\n    if (entry.expiresAt <= now) {\n      this.currentBytes -= entry.bytes;\n      this.map.delete(k);\n      removed++;\n    }\n  }\n  return removed;\n}\n```\n上書き時の既存サイズ減算と期限切れスイープを組み込み、容量上限チェックを厳密化します。',
    codeFilePath: 'src/cache/lru.ts',
    codeDiffLines: [
      { type: 'ctx', text: '  set(key: string, value: Uint8Array, ttlMs = this.defaultTtlMs) {' },
      { type: 'add', text: '    const now = this.clock();' },
      { type: 'add', text: '    this.sweepExpired(now);' },
      { type: 'del', text: '    this.currentBytes += value.byteLength;' },
      { type: 'add', text: '    const prev = this.map.get(key);' },
      { type: 'add', text: '    if (prev) { this.currentBytes -= prev.bytes; this.map.delete(key); }' },
      { type: 'add', text: '    this.currentBytes += value.byteLength;' },
    ],
  },
  {
    id: 'step-file-edit',
    index: 4,
    kind: 'file_edit',
    title: 'Apply Patch to Workspace',
    titleJa: 'ファイル変更の適用',
    isToolStep: true,
    toolDurationSec: 0.45,
    toolName: 'fs.edit_file',
    promptTokens: 0,
    outputTokens: 0,
    streamTextEn: '',
    streamTextJa: '',
    terminalLines: ['PATCHED src/cache/lru.ts (+18 / -4 lines)', 'PATCHED tests/lru.test.ts (+24 lines)'],
    codeFilePath: 'src/cache/lru.ts',
    codeDiffLines: [
      { type: 'add', text: '+ sweepExpired(now: number): number' },
      { type: 'add', text: '+ evictUntilWithinBudget(incomingBytes: number)' },
    ],
  },
  {
    id: 'step-test-run',
    index: 5,
    kind: 'test_run',
    title: 'Run Test Suite (Pass 1)',
    titleJa: 'ユニットテスト実行（1回目）',
    isToolStep: true,
    toolDurationSec: 1.4,
    toolName: 'shell.run_tests',
    promptTokens: 0,
    outputTokens: 0,
    streamTextEn: '',
    streamTextJa: '',
    terminalLines: [
      '$ pnpm test tests/lru.test.ts',
      ' ✓ evicts expired items before LRU head (4ms)',
      ' ✓ updates byte counter accurately on key overwrite (2ms)',
      ' ✗ rejects oversized payload larger than maxBytes (3ms)',
      '   AssertionError: expected currentBytes (4096) <= maxBytes (2048)',
    ],
  },
  {
    id: 'step-error-detect',
    index: 6,
    kind: 'error_detect',
    title: 'Diagnose Failure & Generate Fix',
    titleJa: '失敗テストの解析と修正生成',
    isToolStep: false,
    toolDurationSec: 0,
    promptTokens: 3250,
    outputTokens: 150,
    streamTextEn:
      'Detected edge-case bug: when value.byteLength > this.maxBytes, eviction drains the cache and still inserts the oversized buffer. Guarding at entry of set() so oversized entries clear stale key and return false without exceeding maxBytes.',
    streamTextJa:
      '境界ケースの不具合を検出しました。value.byteLength > this.maxBytes の場合、既存キャッシュを全退避した上で上限超過エントリが挿入されています。set() 先頭でサイズ上限ガードを追加し、超過時は安全に拒否するよう修正します。',
    codeFilePath: 'src/cache/lru.ts',
    codeDiffLines: [
      { type: 'add', text: '    if (value.byteLength > this.maxBytes) {' },
      { type: 'add', text: '      this.delete(key);' },
      { type: 'add', text: '      return false;' },
      { type: 'add', text: '    }' },
    ],
  },
  {
    id: 'step-fix-patch',
    index: 7,
    kind: 'fix_patch',
    title: 'Apply Boundary Guard Patch',
    titleJa: '上限ガード修正の書き込み',
    isToolStep: true,
    toolDurationSec: 0.4,
    toolName: 'fs.edit_file',
    promptTokens: 0,
    outputTokens: 0,
    streamTextEn: '',
    streamTextJa: '',
    terminalLines: ['PATCHED src/cache/lru.ts (+5 lines: oversized payload guard)'],
  },
  {
    id: 'step-retest',
    index: 8,
    kind: 'retest',
    title: 'Re-run Test Suite (Pass 2)',
    titleJa: '再テスト実行（全件検証）',
    isToolStep: true,
    toolDurationSec: 1.35,
    toolName: 'shell.run_tests',
    promptTokens: 0,
    outputTokens: 0,
    streamTextEn: '',
    streamTextJa: '',
    terminalLines: [
      '$ pnpm test tests/lru.test.ts',
      ' ✓ evicts expired items before LRU head (3ms)',
      ' ✓ updates byte counter accurately on key overwrite (2ms)',
      ' ✓ rejects oversized payload larger than maxBytes (1ms)',
      ' Test Files  1 passed (1) | Tests  12 passed (12)',
    ],
  },
  {
    id: 'step-final-report',
    index: 9,
    kind: 'final_report',
    title: 'Write Final Summary Report',
    titleJa: '最終報告の生成',
    isToolStep: false,
    toolDurationSec: 0,
    promptTokens: 3600,
    outputTokens: 110,
    streamTextEn:
      'Done. Added TTL pre-eviction sweep, exact overwrite byte accounting, and an oversized-payload guard in src/cache/lru.ts. All 12 unit tests now pass with zero memory budget drift.',
    streamTextJa:
      '完了しました。src/cache/lru.ts に TTL 事前スイープ・上書き時バイト容量補正・上限超過ガードを実装し、全12件のユニットテストがパスすることを確認しました。',
  },
];

export const LLM_CHAT_SCRIPT: AgentScriptStep[] = [
  {
    id: 'chat-response',
    index: 0,
    kind: 'code_gen',
    title: 'Interactive Technical Explanation',
    titleJa: '技術解説ストリーミング応答',
    isToolStep: false,
    toolDurationSec: 0,
    promptTokens: 1800,
    outputTokens: 320,
    streamTextEn:
      'Apple Silicon uses a Unified Memory Architecture (UMA) where CPU cores, GPU shader clusters, and Media Engines share a single high-bandwidth LPDDR5X pool without PCIe copies.\n\nFor local LLM inference:\n1. Prefill (processing your prompt) is compute-bound, scaling with GPU FP16 throughput and M5/M6 Neural Accelerators.\n2. Decode (generating each output token) reads all active model weights once per token, making unified memory bandwidth (GB/s) the dominant ceiling.\n3. KV Cache grows linearly with sequence length and layer count—choosing GQA or MLA architectures and Q8/Q4 KV quantization preserves headroom for long contexts.',
    streamTextJa:
      'Apple Silicon はユニファイドメモリアーキテクチャ（UMA）を採用しており、CPU・GPU・メディアエンジンが PCIe コピーなしに高帯域な単一メモリ空間を共有します。\n\nローカルLLM推論における挙動：\n1. Prefill（プロンプト処理）はGPU演算性能と M5/M6 世代の Neural Accelerator が効く計算律速フェーズです。\n2. Decode（トークン生成）は1トークンごとにアクティブウェイトを読み出すため、メモリ帯域幅（GB/s）が支配的な上限となります。\n3. KVキャッシュはコンテキスト長に比例して増加するため、GQA/MLA構造やKV量子化により長文時のメモリ余力を確保できます。',
  },
];

export const MEMORY_STRESS_SCRIPT: AgentScriptStep[] = [
  {
    id: 'stress-8k',
    index: 0,
    kind: 'plan',
    title: 'Context Ramp: 8K Tokens',
    titleJa: 'コンテキスト負荷：8K トークン',
    isToolStep: false,
    toolDurationSec: 0,
    promptTokens: 8192,
    outputTokens: 110,
    streamTextEn:
      '[Context 8K] Ingesting repository architecture docs and building initial KV cache pages. Memory allocation remains within nominal headroom.',
    streamTextJa:
      '[コンテキスト 8K] リポジトリ設計文書を読み込み、初期KVキャッシュ領域を確保しています。メモリ使用量は通常範囲内です。',
  },
  {
    id: 'stress-24k',
    index: 1,
    kind: 'code_gen',
    title: 'Context Ramp: 24K Tokens',
    titleJa: 'コンテキスト負荷：24K トークン',
    isToolStep: false,
    toolDurationSec: 0,
    promptTokens: 24576,
    outputTokens: 130,
    streamTextEn:
      '[Context 24K] Multi-file trace appended to active prompt window. KV cache expands substantially; macOS compressor begins reclaiming inactive app pages.',
    streamTextJa:
      '[コンテキスト 24K] 複数ファイルのトレースを追加し、KVキャッシュが急拡大しています。macOSメモリ圧縮が作動し始めます。',
  },
  {
    id: 'stress-48k',
    index: 2,
    kind: 'error_detect',
    title: 'Context Ramp: 48K Tokens (Pressure Zone)',
    titleJa: 'コンテキスト負荷：48K トークン（高圧迫帯）',
    isToolStep: false,
    toolDurationSec: 0,
    promptTokens: 49152,
    outputTokens: 130,
    streamTextEn:
      '[Context 48K] Sustained long-context cross-reference across 30 source files. Smaller unified memory configurations approach Metal working-set ceiling and initiate CPU swap pageouts.',
    streamTextJa:
      '[コンテキスト 48K] 30ファイル横断の長文解析を実行中。メモリ容量が小さい構成ではMetal GPU上限へ接近し、CPU側ページアウトとスワップが発生します。',
  },
  {
    id: 'stress-64k',
    index: 3,
    kind: 'final_report',
    title: 'Context Ramp: 64K Tokens (Peak Stress)',
    titleJa: 'コンテキスト負荷：64K トークン（最大負荷）',
    isToolStep: false,
    toolDurationSec: 0,
    promptTokens: 65536,
    outputTokens: 120,
    streamTextEn:
      '[Context 64K] Peak KV cache allocation reached. High-memory Macs sustain steady decode throughput while memory-starved Macs suffer swap stalls or Metal allocation failure (OOM).',
    streamTextJa:
      '[コンテキスト 64K] 最大KVキャッシュ負荷に到達。大容量メモリ構成は安定した生成速度を維持する一方、メモリ不足構成ではスワップ低下またはMetal割り当て失敗（OOM）となります。',
  },
];

/**
 * Slices a sample text according to tokensGenerated / totalStepTokens while respecting
 * realistic Japanese vs English token density (never equating 1 char == 1 token blindly).
 */
export function sliceStreamedTextByTokens(
  fullText: string,
  tokensGenerated: number,
  targetTokens: number,
  locale: 'ja' | 'en',
): string {
  if (!fullText || tokensGenerated <= 0 || targetTokens <= 0) return '';
  const ratio = Math.min(1, Math.max(0, tokensGenerated / targetTokens));
  if (ratio >= 0.999) return fullText;
  if (locale === 'en') {
    // Group by word-like token chunks (~1.3 tokens per word)
    const chunks = fullText.match(/\S+\s*/g) ?? [fullText];
    const count = Math.max(1, Math.floor(chunks.length * ratio));
    return chunks.slice(0, count).join('');
  }
  // Japanese BPE chunks (~1.5–2.2 chars per token on Qwen/Gemma/Llama tokenizers)
  const chars = Array.from(fullText);
  const count = Math.max(1, Math.floor(chars.length * ratio));
  return chars.slice(0, count).join('');
}
