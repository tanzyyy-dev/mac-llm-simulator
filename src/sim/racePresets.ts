import type { RacePreset } from './types';

/**
 * Curated official Apple BTO Race Presets.
 * Every MacFamily + SoC + Memory + SSD combination is strictly verified against public/data/macs.json.
 */
export const RACE_PRESETS: RacePreset[] = [
  {
    id: 'local-coding-agent-race',
    name: 'Local Coding Agent Race',
    nameJa: 'ローカルコーディングエージェント対決',
    category: 'flagship',
    description:
      'MacBook Air 13" M5 (24GB, Fanless) vs Mac Studio M5 Max (64GB, Active) running an identical Phi-4 14B 10-step coding agent task.',
    descriptionJa:
      'MacBook Air 13" M5 (24GB・ファンレス) vs Mac Studio M5 Max (64GB・アクティブ冷却) で Phi-4 14B の同一10工程コーディングエージェントを実行比較。',
    scenarioId: 'coding_agent',
    operationalMode: 'resident',
    machineA: {
      macFamilyId: 'macbook-air-13-m5',
      socId: 'm5-10-10',
      memoryGiB: 24,
      storageGB: 512,
    },
    machineB: {
      macFamilyId: 'mac-studio-current',
      socId: 'm5-max-18-40',
      memoryGiB: 64,
      storageGB: 1000,
    },
    items: [{ modelId: 'phi-4-14b', quantization: 'mlx_4bit', backend: 'mlx', contextLength: 8192 }],
  },
  {
    id: 'air-vs-pro-portable',
    name: 'MacBook Air vs MacBook Pro',
    nameJa: 'MacBook Air vs MacBook Pro（携帯機対決）',
    category: 'cooling',
    description:
      'Fanless MacBook Air 13" M5 (24GB) vs Dual-Fan MacBook Pro 14" M5 Max (48GB) on Qwen3 8B + coding agent.',
    descriptionJa:
      'ファンレス MacBook Air M5 (24GB) とデュアルファン MacBook Pro 14" M5 Max (48GB) の速度・温度・ファン挙動を比較。',
    scenarioId: 'coding_agent',
    operationalMode: 'resident',
    machineA: {
      macFamilyId: 'macbook-air-13-m5',
      socId: 'm5-10-10',
      memoryGiB: 24,
      storageGB: 512,
    },
    machineB: {
      macFamilyId: 'macbook-pro-14-current',
      socId: 'm5-max-18-40',
      memoryGiB: 48,
      storageGB: 1000,
    },
    items: [{ modelId: 'phi-4-14b', quantization: 'mlx_4bit', backend: 'mlx', contextLength: 8192 }],
  },
  {
    id: 'memory-stress-24-vs-64',
    name: 'Memory Stress: 24GB vs 64GB',
    nameJa: 'メモリ圧迫テスト：24GB vs 64GB',
    category: 'stress',
    description:
      'Context expands 8K → 64K on Phi-4 14B (Q8_0): observe memory pressure, SSD swap degradation, and Metal GPU OOM ceiling.',
    descriptionJa:
      'Phi-4 14B (MLX 8-bit) でコンテキストを 8K→64K へ連続拡大。メモリ圧縮・スワップ・Metal GPU OOM の境界を可視化。',
    scenarioId: 'memory_stress',
    operationalMode: 'resident',
    machineA: {
      macFamilyId: 'macbook-air-13-m5',
      socId: 'm5-10-10',
      memoryGiB: 24,
      storageGB: 512,
    },
    machineB: {
      macFamilyId: 'mac-studio-current',
      socId: 'm5-max-18-40',
      memoryGiB: 64,
      storageGB: 1000,
    },
    items: [{ modelId: 'phi-4-14b', quantization: 'mlx_8bit', backend: 'mlx', contextLength: 65536 }],
  },
  {
    id: 'ram-24-vs-32-air',
    name: '24GB vs 32GB (Same SoC)',
    nameJa: '24GB vs 32GB（同一M5・メモリ増設効果）',
    category: 'memory',
    description:
      'Identical MacBook Air 13" M5 (10c GPU) with 24GB vs 32GB unified memory running gpt-oss-20b MoE under growing context.',
    descriptionJa:
      '同一MacBook Air M5 で 24GB と 32GB を直接比較。gpt-oss-20b (MoE) の長文コンテキスト耐性を検証。',
    scenarioId: 'memory_stress',
    operationalMode: 'resident',
    machineA: {
      macFamilyId: 'macbook-air-13-m5',
      socId: 'm5-10-10',
      memoryGiB: 24,
      storageGB: 512,
    },
    machineB: {
      macFamilyId: 'macbook-air-13-m5',
      socId: 'm5-10-10',
      memoryGiB: 32,
      storageGB: 512,
    },
    items: [{ modelId: 'gpt-oss-20b', quantization: 'mlx_4bit', backend: 'mlx', contextLength: 32768 }],
  },
  {
    id: 'ram-32-vs-64-desktop',
    name: '32GB vs 64GB (Mac mini M6 vs M5 Pro)',
    nameJa: '32GB vs 64GB（Mac mini 構成比較）',
    category: 'memory',
    description:
      'Mac mini M6 32GB vs Mac mini M5 Pro 64GB running Qwen3 32B coding agent.',
    descriptionJa:
      'Mac mini M6 (32GB) vs Mac mini M5 Pro (64GB) で Qwen3 32B コーディングエージェントを比較。',
    scenarioId: 'coding_agent',
    operationalMode: 'resident',
    machineA: {
      macFamilyId: 'mac-mini-current',
      socId: 'm6-12-12',
      memoryGiB: 32,
      storageGB: 512,
    },
    machineB: {
      macFamilyId: 'mac-mini-current',
      socId: 'm5-pro-18-20',
      memoryGiB: 64,
      storageGB: 1000,
    },
    items: [{ modelId: 'qwen3-32b', quantization: 'mlx_4bit', backend: 'mlx', contextLength: 16384 }],
  },
  {
    id: 'same-ram-diff-soc',
    name: 'Same 24GB RAM · M6 vs M5 Pro',
    nameJa: '同一24GB・SoC帯域対決（M6 vs M5 Pro）',
    category: 'value',
    description:
      'Identical 24GB MacBook Pro 14" chassis comparing M6 (170 GB/s) vs M5 Pro (307 GB/s) on Qwen3 8B.',
    descriptionJa:
      '同一の MacBook Pro 14" (24GB) で M6 (170 GB/s) と M5 Pro (307 GB/s) のメモリ帯域差を体感。',
    scenarioId: 'coding_agent',
    operationalMode: 'resident',
    machineA: {
      macFamilyId: 'macbook-pro-14-current',
      socId: 'm6-12-12',
      memoryGiB: 24,
      storageGB: 1000,
    },
    machineB: {
      macFamilyId: 'macbook-pro-14-current',
      socId: 'm5-pro-18-20',
      memoryGiB: 24,
      storageGB: 1000,
    },
    items: [{ modelId: 'qwen3-8b', quantization: 'mlx_4bit', backend: 'mlx', contextLength: 8192 }],
  },
  {
    id: 'multimodal-pipeline-race',
    name: 'Multimodal Pipeline (ASR → LLM → Image → TTS)',
    nameJa: 'マルチモーダルパイプライン（音声→LLM→画像→合成）',
    category: 'multimodal',
    description:
      'Chained Whisper + Qwen3 8B + FLUX.1 schnell + Kokoro TTS pipeline comparing stage load/unload & total latency.',
    descriptionJa:
      'Whisper → Qwen3 8B → FLUX.1 schnell → Kokoro TTS の4段階連携ワークフローを比較。',
    scenarioId: 'multimodal_pipeline',
    operationalMode: 'pipeline',
    machineA: {
      macFamilyId: 'macbook-air-13-m5',
      socId: 'm5-10-10',
      memoryGiB: 24,
      storageGB: 512,
    },
    machineB: {
      macFamilyId: 'mac-studio-current',
      socId: 'm5-max-18-40',
      memoryGiB: 64,
      storageGB: 1000,
    },
    items: [
      { modelId: 'whisper-large-v3-turbo', keepLoadedAfterStep: false },
      { modelId: 'qwen3-8b', quantization: 'mlx_4bit', backend: 'mlx', keepLoadedAfterStep: true },
      { modelId: 'flux-1-schnell', quantization: 'mlx_4bit', backend: 'mlx', keepLoadedAfterStep: false },
      { modelId: 'kokoro-82m', keepLoadedAfterStep: true },
    ],
  },
  {
    id: 'budget-vs-ultra',
    name: 'Budget vs Flagship Workstation',
    nameJa: '予算重視 vs 最上位ワークステーション',
    category: 'value',
    description:
      'Mac mini M6 (24GB, $1,099) vs Mac Studio M5 Ultra (96GB, $5,499) on Qwen3 8B — speed vs price-to-performance.',
    descriptionJa:
      'Mac mini M6 (24GB) vs Mac Studio M5 Ultra (96GB) で絶対性能と価格対性能を直接比較。',
    scenarioId: 'coding_agent',
    operationalMode: 'resident',
    machineA: {
      macFamilyId: 'mac-mini-current',
      socId: 'm6-12-12',
      memoryGiB: 24,
      storageGB: 512,
    },
    machineB: {
      macFamilyId: 'mac-studio-current',
      socId: 'm5-ultra-30-64',
      memoryGiB: 96,
      storageGB: 1000,
    },
    items: [{ modelId: 'qwen3-8b', quantization: 'mlx_4bit', backend: 'mlx', contextLength: 8192 }],
  },
];
